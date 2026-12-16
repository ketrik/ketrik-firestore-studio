import { GoogleAuth } from "google-auth-library";
import { ConnectionManager } from "../connections/ConnectionManager";

const MAX_AUTH_CACHE = 20;
const authCache = new Map<string, GoogleAuth>();
const quotaProjectMode = new Map<string, "target" | "default" | "strip">();

export interface GcpFetchResult {
  res: Response;
  usedUserAuth: boolean;
  hasUserAuth: boolean;
  clientEmail?: string;
}

function setQuotaMode(projectId: string, mode: "target" | "default" | "strip"): void {
  quotaProjectMode.delete(projectId);
  while (quotaProjectMode.size >= MAX_AUTH_CACHE) {
    const oldest = quotaProjectMode.keys().next().value;
    if (oldest === undefined) break;
    quotaProjectMode.delete(oldest);
  }
  quotaProjectMode.set(projectId, mode);
}

/**
 * Clear cached GoogleAuth instances (e.g. on connection edits or dispose).
 */
export function clearGcpAuthCache(projectId?: string): void {
  if (projectId) {
    authCache.delete(projectId);
    quotaProjectMode.delete(projectId);
  } else {
    authCache.clear();
    quotaProjectMode.clear();
  }
}

function getCachedGoogleAuth(projectId: string): GoogleAuth {
  let auth = authCache.get(projectId);
  if (auth) {
    return auth;
  }
  while (authCache.size >= MAX_AUTH_CACHE) {
    const oldest = authCache.keys().next().value;
    if (oldest === undefined) break;
    authCache.delete(oldest);
  }
  auth = new GoogleAuth({
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
    projectId,
  });
  authCache.set(projectId, auth);
  return auth;
}

function normalizeHeaders(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object") {
    return out;
  }
  if (typeof (raw as Headers).forEach === "function") {
    (raw as Headers).forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string") {
      out[k] = v;
    }
  }
  return out;
}

function findHeaderKey(headers: Record<string, string>, targetLower: string): string | undefined {
  return Object.keys(headers).find((k) => k.toLowerCase() === targetLower);
}

function mergeInitHeaders(
  initHeaders: RequestInit["headers"] | undefined,
  extraHeaders: Record<string, string>
): Record<string, string> {
  const merged = normalizeHeaders(initHeaders);
  for (const [k, v] of Object.entries(extraHeaders)) {
    const existing = findHeaderKey(merged, k.toLowerCase());
    if (existing && existing !== k) {
      delete merged[existing];
    }
    merged[k] = v;
  }
  return merged;
}

/**
 * Resolve OAuth2 access token and optional client_email from the connection's Service Account.
 */
async function getServiceAccountToken(
  connectionId: string
): Promise<{ accessToken: string | null; clientEmail?: string }> {
  const connMgr = ConnectionManager.getInstance();
  const conn = connMgr.getConnection(connectionId);
  if (!conn || conn.isLocalJson || conn.isEmulator) {
    return { accessToken: null };
  }

  let clientEmail: string | undefined;
  try {
    const sa = await connMgr.resolveServiceAccountJson(conn);
    if (sa && typeof sa.client_email === "string") {
      clientEmail = sa.client_email;
    }
  } catch {
    // Ignore if credentials cannot be read as raw JSON
  }

  try {
    const app = await connMgr.getApp(connectionId);
    const credential = app.options.credential;
    if (!credential || typeof (credential as any).getAccessToken !== "function") {
      return { accessToken: null, clientEmail };
    }
    const tokenObj = await (credential as any).getAccessToken();
    return { accessToken: tokenObj?.access_token || null, clientEmail };
  } catch {
    return { accessToken: null, clientEmail };
  }
}

async function tryRetryUserQuotaProject(
  url: string,
  init: RequestInit,
  baseHeaders: Record<string, string>,
  projectId: string,
  res: Response
): Promise<Response> {
  if (res.status !== 403 && res.status !== 429) {
    return res;
  }

  const quotaKey = findHeaderKey(baseHeaders, "x-goog-user-project");
  const prevQuota = quotaKey ? baseHeaders[quotaKey] : undefined;

  if (res.status === 429) {
    if (projectId && prevQuota !== projectId) {
      const withProject = { ...baseHeaders };
      if (quotaKey) delete withProject[quotaKey];
      withProject["x-goog-user-project"] = projectId;
      const retryRes = await fetch(url, { ...init, headers: withProject });
      if (retryRes.ok) {
        setQuotaMode(projectId, "target");
      }
      return retryRes;
    }
    return res;
  }

  const errProbe = await res.clone().text().catch(() => "");
  const mentionsQuota =
    errProbe.includes("USER_PROJECT_DENIED") ||
    errProbe.toLowerCase().includes("quota project") ||
    errProbe.includes("x-goog-user-project");
  if (!mentionsQuota) {
    return res;
  }

  if (projectId && prevQuota !== projectId) {
    const withProject = { ...baseHeaders };
    if (quotaKey) delete withProject[quotaKey];
    withProject["x-goog-user-project"] = projectId;
    const retryRes = await fetch(url, { ...init, headers: withProject });
    if (retryRes.ok) {
      setQuotaMode(projectId, "target");
      return retryRes;
    }
    if (retryRes.status !== 403) {
      return retryRes;
    }
  }

  if (quotaKey) {
    const withoutProject = { ...baseHeaders };
    delete withoutProject[quotaKey];
    const stripRes = await fetch(url, { ...init, headers: withoutProject });
    if (stripRes.ok && projectId) {
      setQuotaMode(projectId, "strip");
    }
    return stripRes;
  }

  return res;
}

/**
 * Execute a Google Cloud REST request using the user's active Google Cloud / ADC
 * credentials FIRST (matching SecretManagerService), automatically falling back
 * to the connection's explicit Service Account only if ADC is missing, denied, or rate-limited.
 */
export async function fetchWithGcpFallback(
  connectionId: string,
  projectId: string,
  url: string,
  init: RequestInit = {}
): Promise<GcpFetchResult> {
  let hasUserAuth = false;
  let userRes: Response | undefined;

  // 1. Primary: Active default GCP / Application Default Credentials (GoogleAuth)
  try {
    const auth = getCachedGoogleAuth(projectId);
    const authClient = await auth.getClient();
    const rawUserHeaders = await authClient.getRequestHeaders(url);
    const userHeaders = normalizeHeaders(rawUserHeaders);
    const authKey = findHeaderKey(userHeaders, "authorization");

    if (authKey && userHeaders[authKey]) {
      hasUserAuth = true;
      const mergedHeaders = mergeInitHeaders(init.headers, userHeaders);
      const existingQuotaKey = findHeaderKey(mergedHeaders, "x-goog-user-project");
      const cachedMode = quotaProjectMode.get(projectId);

      if (cachedMode === "strip" && existingQuotaKey) {
        delete mergedHeaders[existingQuotaKey];
      } else if (projectId && cachedMode !== "strip" && (cachedMode === "target" || !existingQuotaKey)) {
        if (existingQuotaKey && existingQuotaKey !== "x-goog-user-project") {
          delete mergedHeaders[existingQuotaKey];
        }
        mergedHeaders["x-goog-user-project"] = projectId;
      }

      userRes = await fetch(url, { ...init, headers: mergedHeaders });
      userRes = await tryRetryUserQuotaProject(url, init, mergedHeaders, projectId, userRes);

      if (userRes.ok) {
        return { res: userRes, usedUserAuth: true, hasUserAuth: true };
      }
      if (userRes.status !== 401 && userRes.status !== 403 && userRes.status !== 429) {
        return { res: userRes, usedUserAuth: true, hasUserAuth: true };
      }
    }
  } catch {
    // ADC not configured or unavailable — fall back to Service Account below
  }

  // 2. Fallback: Connection's Service Account credentials
  const { accessToken, clientEmail } = await getServiceAccountToken(connectionId);
  if (accessToken) {
    const saHeaders = mergeInitHeaders(init.headers, {
      Authorization: `Bearer ${accessToken}`,
    });
    const saRes = await fetch(url, { ...init, headers: saHeaders });
    if (saRes.ok || !hasUserAuth) {
      return { res: saRes, usedUserAuth: false, hasUserAuth, clientEmail };
    }
    // Both ADC and SA failed — prefer returning the primary ADC response so the user sees
    // the permission error for their active GCP account rather than blaming firebase-adminsdk.
    if (userRes) {
      return { res: userRes, usedUserAuth: true, hasUserAuth: true, clientEmail };
    }
    return { res: saRes, usedUserAuth: false, hasUserAuth, clientEmail };
  }

  if (userRes) {
    return { res: userRes, usedUserAuth: true, hasUserAuth: true, clientEmail };
  }

  throw new Error(
    "Google Cloud authentication required. Run 'gcloud auth application-default login' in your terminal or configure a Service Account key."
  );
}

/**
 * Resolve Authorization header for OIDC/Bearer Cloud Function invocation,
 * generating an audience-scoped OIDC ID token when targeting an HTTPS endpoint,
 * with fallback to OAuth2 Bearer credentials.
 */
export async function getAuthHeadersWithGcpFallback(
  connectionId: string,
  projectId: string,
  targetUrl?: string
): Promise<Record<string, string>> {
  let targetOrigin: string | undefined;
  if (targetUrl) {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        targetOrigin = parsed.origin;
      }
    } catch {
      // Invalid URL; skip ID token audience extraction
    }
  }

  if (targetOrigin) {
    // 1. Connection Service Account OIDC ID token (preferred when SA JSON is configured)
    try {
      const connMgr = ConnectionManager.getInstance();
      const conn = connMgr.getConnection(connectionId);
      if (conn && !conn.isLocalJson && !conn.isEmulator) {
        const sa = await connMgr.resolveServiceAccountJson(conn);
        if (sa && typeof sa.client_email === "string") {
          const saAuth = new GoogleAuth({ credentials: sa });
          const idClient = await saAuth.getIdTokenClient(targetOrigin);
          const rawHeaders = await idClient.getRequestHeaders(targetUrl);
          const normalized = normalizeHeaders(rawHeaders);
          const authKey = findHeaderKey(normalized, "authorization");
          if (authKey && normalized[authKey]) {
            return { Authorization: normalized[authKey] };
          }
        }
      }
    } catch {
      // Fall through to ADC ID token or OAuth2 fallback
    }

    // 2. ADC OIDC ID token (works when ADC is a service account or impersonated SA)
    try {
      const auth = getCachedGoogleAuth(projectId);
      const idClient = await auth.getIdTokenClient(targetOrigin);
      const rawHeaders = await idClient.getRequestHeaders(targetUrl);
      const normalized = normalizeHeaders(rawHeaders);
      const authKey = findHeaderKey(normalized, "authorization");
      if (authKey && normalized[authKey]) {
        return { Authorization: normalized[authKey] };
      }
    } catch {
      // User ADC typically cannot mint ID tokens directly without impersonation; fall back below
    }
  }

  // 3. Fallback: ADC or Service Account OAuth2 Bearer token
  try {
    const auth = getCachedGoogleAuth(projectId);
    const authClient = await auth.getClient();
    const rawHeaders = await authClient.getRequestHeaders(targetUrl);
    const normalized = normalizeHeaders(rawHeaders);
    const authKey = findHeaderKey(normalized, "authorization");
    if (authKey && normalized[authKey]) {
      return { Authorization: normalized[authKey] };
    }
  } catch {
    // Fall back to Service Account token
  }

  const { accessToken } = await getServiceAccountToken(connectionId);
  if (accessToken) {
    return { Authorization: `Bearer ${accessToken}` };
  }
  return {};
}
