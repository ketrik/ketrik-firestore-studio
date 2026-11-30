import { ConnectionManager } from "../connections/ConnectionManager";
import { EmulatorService } from "../emulator/EmulatorService";
import { CloudFunctionMetadata, InvokeFunctionOptions, InvokeFunctionResult } from "./types";

/**
 * Convert a plain JS value into Firestore REST/Eventarc typed Value format.
 */
function toFirestoreRestValue(val: any): Record<string, any> {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === "boolean") {
    return { booleanValue: val };
  }
  if (typeof val === "number") {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === "string") {
    return { stringValue: val };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreRestValue(item)) } };
  }
  if (typeof val === "object") {
    if (typeof val._seconds === "number" && typeof val._nanoseconds === "number") {
      return { timestampValue: new Date(val._seconds * 1000).toISOString() };
    }
    return { mapValue: { fields: toFirestoreRestFields(val) } };
  }
  return { stringValue: String(val) };
}

/**
 * Convert a plain JS object into Firestore Eventarc `fields` map (`Record<string, Value>`).
 */
export function toFirestoreRestFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj || {})) {
    fields[k] = toFirestoreRestValue(v);
  }
  return fields;
}

/**
 * Invoke an HTTPS (`onRequest`), Firebase Callable (`onCall`), or Local Emulator CloudEvent function.
 */
export async function invokeCloudFunctionRequest(
  connectionId: string,
  fn: CloudFunctionMetadata,
  options: InvokeFunctionOptions,
  getOidcHeaders: (connId: string, targetUrl: string) => Promise<Record<string, string>>
): Promise<InvokeFunctionResult> {
  const connMgr = ConnectionManager.getInstance();
  const conn = connMgr.getConnection(connectionId);
  const projectId = connMgr.getEffectiveProjectId(conn) || "demo-project";

  let targetUrl = fn.uri;
  if ((!targetUrl && conn?.isEmulator) || options.cloudEvent) {
    const emuCfg = await EmulatorService.getInstance().getPrimaryConfig();
    const fnHost = (emuCfg?.functionsHost || "127.0.0.1").replace("0.0.0.0", "127.0.0.1");
    const fnPort = emuCfg?.functionsPort || 5001;
    if (!targetUrl || options.cloudEvent) {
      targetUrl = `http://${fnHost}:${fnPort}/${projectId}/${fn.region || "us-central1"}/${fn.shortName}`;
    }
  }

  if (!targetUrl) {
    throw new Error(`Function '${fn.shortName}' does not have an HTTP invocation URI.`);
  }

  if (options.pathSuffix && options.pathSuffix.trim()) {
    const suffix = options.pathSuffix.trim().startsWith("/")
      ? options.pathSuffix.trim()
      : `/${options.pathSuffix.trim()}`;
    targetUrl = `${targetUrl.replace(/\/+$/, "")}${suffix}`;
  }

  const headers: Record<string, string> = { ...(options.headers || {}) };
  let method = (options.method || "POST").toUpperCase();
  let bodyToSend = options.body;

  if (options.cloudEvent) {
    method = "POST";
    headers["Content-Type"] = "application/cloudevents+json";
    const opLower = options.cloudEvent.operation.toLowerCase();
    const db = fn.firestoreTrigger?.database || conn?.databaseId || "(default)";
    const cleanDoc = options.cloudEvent.docPath.replace(/^\/+/, "");
    const docResourceName = `projects/${projectId}/databases/${db}/documents/${cleanDoc}`;
    bodyToSend = JSON.stringify({
      specversion: "1.0",
      id: `studio-sim-${Date.now()}`,
      source: `//firestore.googleapis.com/projects/${projectId}/databases/${db}`,
      type: `google.cloud.firestore.document.v1.${opLower}`,
      subject: `documents/${cleanDoc}`,
      time: new Date().toISOString(),
      data: {
        oldValue: options.cloudEvent.beforeData
          ? { name: docResourceName, fields: toFirestoreRestFields(options.cloudEvent.beforeData) }
          : undefined,
        value: options.cloudEvent.afterData
          ? { name: docResourceName, fields: toFirestoreRestFields(options.cloudEvent.afterData) }
          : undefined,
      },
    });
  } else if (options.isCallable) {
    method = "POST";
    headers["Content-Type"] = "application/json";
    let parsedPayload: any = {};
    if (bodyToSend && bodyToSend.trim()) {
      parsedPayload = JSON.parse(bodyToSend);
    }
    bodyToSend = JSON.stringify(
      parsedPayload && typeof parsedPayload === "object" && "data" in parsedPayload
        ? parsedPayload
        : { data: parsedPayload }
    );
  }

  if (options.customBearerToken) {
    headers["Authorization"] = options.customBearerToken.startsWith("Bearer ")
      ? options.customBearerToken
      : `Bearer ${options.customBearerToken}`;
  } else if (options.authMode === "oidc" && !conn?.isEmulator) {
    const authHeaders = await getOidcHeaders(connectionId, targetUrl);
    Object.assign(headers, authHeaders);
  } else if (options.authMode === "firebaseUser" && options.uid) {
    const customToken = await connMgr.withAuth(connectionId, (auth) =>
      auth.createCustomToken(options.uid!)
    );
    if (conn?.isEmulator) {
      const authHost = conn.authEmulatorHost || "127.0.0.1:9099";
      try {
        const signInRes = await fetch(
          `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake-api-key`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: customToken, returnSecureToken: true }),
            signal: AbortSignal.timeout(5000),
          }
        );
        if (signInRes.ok) {
          const signInData: any = await signInRes.json();
          if (signInData.idToken) {
            headers["Authorization"] = `Bearer ${signInData.idToken}`;
          }
        }
      } catch {
        headers["Authorization"] = `Bearer ${customToken}`;
      }
    } else {
      headers["Authorization"] = `Bearer ${customToken}`;
    }
  }

  const start = Date.now();
  const res = await fetch(targetUrl, {
    method,
    headers,
    body: method === "GET" || method === "HEAD" ? undefined : bodyToSend,
    signal: AbortSignal.timeout(30000),
  });
  const durationMs = Date.now() - start;
  const bodyText = await res.text();
  const responseHeaders: Record<string, string> = {};
  res.headers.forEach((v, k) => {
    responseHeaders[k] = v;
  });

  return {
    status: res.status,
    statusText: res.statusText,
    durationMs,
    responseHeaders,
    bodyText,
    url: targetUrl,
  };
}
