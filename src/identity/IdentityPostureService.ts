import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import { fetchWithGcpFallback } from "../functions/gcpAuth";
import {
  analyzeIdentityPosture,
  classifyEnabledServiceCategory,
  classifyServiceAccountKind,
} from "./identityAnalyzer";
import {
  CollectorStatus,
  EnabledGcpService,
  IdentityPostureReport,
  RawIamPolicy,
  RawServiceAccount,
  RawServiceAccountKey,
} from "./types";

const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 20;
const MAX_SERVICE_PAGES = 3;
const MAX_SA_PAGES = 3;
const MAX_KEY_INSPECTION_SAS = 50;
const KEY_BATCH_SIZE = 5;

function extractServiceName(resourceName: string): string {
  const marker = "/services/";
  const idx = resourceName.lastIndexOf(marker);
  return idx >= 0 ? resourceName.slice(idx + marker.length) : resourceName;
}

function buildCollectorError(
  projectId: string,
  requiredRole: string,
  apiName: string,
  statusCode: number,
  rawBody: string,
  usedUserAuth: boolean,
  hasUserAuth: boolean,
  clientEmail?: string
): CollectorStatus {
  if (
    rawBody.includes("SERVICE_DISABLED") ||
    rawBody.includes("has not been used in project") ||
    rawBody.includes("API has not been used")
  ) {
    return {
      status: "api_disabled",
      requiredRole,
      message: `${apiName} is not enabled on project '${projectId}'.`,
      gcloudCommand: `gcloud services enable ${apiName} --project=${projectId}`,
    };
  }

  if (statusCode === 401 || statusCode === 403 || rawBody.includes("PERMISSION_DENIED")) {
    if (usedUserAuth) {
      return {
        status: "permission_denied",
        requiredRole,
        message: `HTTP ${statusCode}: Active Google Cloud account lacks '${requiredRole}' in '${projectId}'.`,
        gcloudCommand: `gcloud projects add-iam-policy-binding ${projectId} --member="user:$(gcloud config get-value account)" --role="${requiredRole}"`,
      };
    }
    if (!hasUserAuth) {
      return {
        status: "auth_required",
        requiredRole,
        message: `HTTP ${statusCode}: ADC is not configured. Run 'gcloud auth application-default login' to inspect GCP identity posture.`,
        gcloudCommand: "gcloud auth application-default login",
      };
    }
    const member = `serviceAccount:${clientEmail || "<SERVICE_ACCOUNT_EMAIL>"}`;
    return {
      status: "permission_denied",
      requiredRole,
      message: `HTTP ${statusCode}: Fallback service account lacks '${requiredRole}' in '${projectId}'.`,
      gcloudCommand: `gcloud projects add-iam-policy-binding ${projectId} --member="${member}" --role="${requiredRole}"`,
    };
  }

  return {
    status: "error",
    requiredRole,
    message: `HTTP ${statusCode} from ${apiName}: ${rawBody.slice(0, 240)}`,
  };
}

function buildThrownCollectorError(err: unknown, requiredRole: string): CollectorStatus {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.toLowerCase().includes("authentication required")) {
    return {
      status: "auth_required",
      requiredRole,
      message: msg,
      gcloudCommand: "gcloud auth application-default login",
    };
  }
  return {
    status: "error",
    requiredRole,
    message: msg.slice(0, 240),
  };
}

export class IdentityPostureService implements vscode.Disposable {
  private static instance: IdentityPostureService;

  private cache = new Map<string, { timestamp: number; report: IdentityPostureReport }>();
  private _connectionListener: vscode.Disposable;

  private constructor() {
    this._connectionListener = ConnectionManager.getInstance().onDidChangeConnections(() => {
      this.invalidate();
    });
  }

  public static getInstance(): IdentityPostureService {
    if (!IdentityPostureService.instance) {
      IdentityPostureService.instance = new IdentityPostureService();
    }
    return IdentityPostureService.instance;
  }

  public invalidate(connectionId?: string): void {
    if (connectionId) {
      this.cache.delete(connectionId);
    } else {
      this.cache.clear();
    }
  }

  public dispose(): void {
    this._connectionListener.dispose();
    this.cache.clear();
  }

  public async getPostureReport(
    connectionId: string,
    forceRefresh = false
  ): Promise<IdentityPostureReport> {
    if (!forceRefresh) {
      const cached = this.cache.get(connectionId);
      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return cached.report;
      }
    }

    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    if (!conn) {
      throw new Error(`Connection '${connectionId}' not found.`);
    }
    if (conn.isEmulator || conn.isLocalJson) {
      throw new Error(
        `GCP Identity & Keyless Posture is only available for cloud Firebase/GCP connections.`
      );
    }

    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) {
      throw new Error(
        `Unable to determine GCP Project ID for connection '${conn.name}'. Set 'projectId' in connection settings.`
      );
    }

    const [servicesSettled, saSettled, iamSettled] = await Promise.allSettled([
      this.fetchEnabledServices(connectionId, projectId),
      this.fetchServiceAccounts(connectionId, projectId),
      this.fetchIamPolicy(connectionId, projectId),
    ]);

    const servicesResult =
      servicesSettled.status === "fulfilled"
        ? servicesSettled.value
        : {
            services: [] as EnabledGcpService[],
            status: buildThrownCollectorError(
              servicesSettled.reason,
              "roles/serviceusage.serviceUsageViewer"
            ),
          };

    const saResult =
      saSettled.status === "fulfilled"
        ? saSettled.value
        : {
            serviceAccounts: [] as RawServiceAccount[],
            status: buildThrownCollectorError(saSettled.reason, "roles/iam.securityReviewer"),
          };

    const iamResult =
      iamSettled.status === "fulfilled"
        ? iamSettled.value
        : {
            policy: undefined as RawIamPolicy | undefined,
            status: buildThrownCollectorError(iamSettled.reason, "roles/iam.securityReviewer"),
          };

    const keysResult =
      saResult.status.status === "ok" && saResult.serviceAccounts.length > 0
        ? await this.fetchUserManagedKeys(connectionId, projectId, saResult.serviceAccounts)
        : {
            keysByEmail: {} as Record<string, RawServiceAccountKey[]>,
            status:
              saResult.status.status === "ok"
                ? ({ status: "ok" } as CollectorStatus)
                : saResult.status,
          };

    const customNamingPattern = vscode.workspace
      .getConfiguration("ketrik-firestore-studio")
      .get<string>("serviceAccountNamingPattern", "");

    const report = analyzeIdentityPosture({
      connectionId: conn.id,
      connectionName: conn.name,
      projectId,
      customNamingPattern,
      collectors: {
        services: servicesResult.status,
        serviceAccounts: saResult.status,
        keys: keysResult.status,
        iamPolicy: iamResult.status,
      },
      enabledServices: servicesResult.services,
      rawServiceAccounts: saResult.serviceAccounts,
      keysByEmail: keysResult.keysByEmail,
      iamPolicy: iamResult.policy,
    });

    this.cache.delete(connectionId);
    while (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
    this.cache.set(connectionId, { timestamp: Date.now(), report });
    return report;
  }

  private async fetchEnabledServices(
    connectionId: string,
    projectId: string
  ): Promise<{ services: EnabledGcpService[]; status: CollectorStatus }> {
    const services: EnabledGcpService[] = [];
    let pageToken: string | undefined;

    for (let page = 0; page < MAX_SERVICE_PAGES; page++) {
      const query = new URLSearchParams({
        filter: "state:ENABLED",
        pageSize: "200",
      });
      if (pageToken) {
        query.set("pageToken", pageToken);
      }
      const url = `https://serviceusage.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/services?${query.toString()}`;

      const { res, usedUserAuth, hasUserAuth, clientEmail } = await fetchWithGcpFallback(
        connectionId,
        projectId,
        url
      );
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        return {
          services,
          status: buildCollectorError(
            projectId,
            "roles/serviceusage.serviceUsageViewer",
            "serviceusage.googleapis.com",
            res.status,
            body,
            usedUserAuth,
            hasUserAuth,
            clientEmail
          ),
        };
      }

      const json: any = await res.json();
      const rawList: any[] = Array.isArray(json?.services) ? json.services : [];
      for (const item of rawList) {
        const name = String(item?.name || "");
        const serviceName = String(item?.config?.name || extractServiceName(name));
        if (!serviceName) continue;
        const title = String(item?.config?.title || serviceName);
        services.push({
          name,
          serviceName,
          title,
          category: classifyEnabledServiceCategory(serviceName),
        });
      }

      pageToken = typeof json?.nextPageToken === "string" && json.nextPageToken
        ? json.nextPageToken
        : undefined;
      if (!pageToken) {
        break;
      }
    }

    return {
      services,
      status: pageToken
        ? {
            status: "ok",
            message: `Showing first ${services.length} enabled services (project has more).`,
          }
        : { status: "ok" },
    };
  }

  private async fetchServiceAccounts(
    connectionId: string,
    projectId: string
  ): Promise<{ serviceAccounts: RawServiceAccount[]; status: CollectorStatus }> {
    const serviceAccounts: RawServiceAccount[] = [];
    let pageToken: string | undefined;

    for (let page = 0; page < MAX_SA_PAGES; page++) {
      const query = new URLSearchParams({ pageSize: "100" });
      if (pageToken) {
        query.set("pageToken", pageToken);
      }
      const url = `https://iam.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/serviceAccounts?${query.toString()}`;

      const { res, usedUserAuth, hasUserAuth, clientEmail } = await fetchWithGcpFallback(
        connectionId,
        projectId,
        url
      );
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        return {
          serviceAccounts,
          status: buildCollectorError(
            projectId,
            "roles/iam.securityReviewer",
            "iam.googleapis.com",
            res.status,
            body,
            usedUserAuth,
            hasUserAuth,
            clientEmail
          ),
        };
      }

      const json: any = await res.json();
      const rawList: any[] = Array.isArray(json?.accounts) ? json.accounts : [];
      for (const acc of rawList) {
        if (typeof acc?.email !== "string" || !acc.email) continue;
        serviceAccounts.push({
          email: acc.email,
          uniqueId: typeof acc.uniqueId === "string" ? acc.uniqueId : undefined,
          displayName: typeof acc.displayName === "string" ? acc.displayName : undefined,
          description: typeof acc.description === "string" ? acc.description : undefined,
          disabled: Boolean(acc.disabled),
        });
      }

      pageToken = typeof json?.nextPageToken === "string" && json.nextPageToken
        ? json.nextPageToken
        : undefined;
      if (!pageToken) {
        break;
      }
    }

    return {
      serviceAccounts,
      status: pageToken
        ? {
            status: "ok",
            message: `Showing first ${serviceAccounts.length} service accounts (project has more).`,
          }
        : { status: "ok" },
    };
  }

  private async fetchIamPolicy(
    connectionId: string,
    projectId: string
  ): Promise<{ policy?: RawIamPolicy; status: CollectorStatus }> {
    const url = `https://cloudresourcemanager.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}:getIamPolicy`;

    const { res, usedUserAuth, hasUserAuth, clientEmail } = await fetchWithGcpFallback(
      connectionId,
      projectId,
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ options: { requestedPolicyVersion: 3 } }),
      }
    );

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        status: buildCollectorError(
          projectId,
          "roles/iam.securityReviewer",
          "cloudresourcemanager.googleapis.com",
          res.status,
          body,
          usedUserAuth,
          hasUserAuth,
          clientEmail
        ),
      };
    }

    const json: any = await res.json();
    const policy: RawIamPolicy = {
      version: typeof json?.version === "number" ? json.version : undefined,
      bindings: Array.isArray(json?.bindings) ? json.bindings : [],
    };
    return { policy, status: { status: "ok" } };
  }

  private async fetchUserManagedKeys(
    connectionId: string,
    projectId: string,
    serviceAccounts: RawServiceAccount[]
  ): Promise<{ keysByEmail: Record<string, RawServiceAccountKey[]>; status: CollectorStatus }> {
    const keysByEmail: Record<string, RawServiceAccountKey[]> = {};
    const eligible = serviceAccounts.filter(
      (sa) => classifyServiceAccountKind(sa.email, projectId) !== "google_managed"
    );
    const truncated = eligible.length > MAX_KEY_INSPECTION_SAS;
    const targets = eligible.slice(0, MAX_KEY_INSPECTION_SAS);

    if (targets.length === 0) {
      return { keysByEmail, status: { status: "ok" } };
    }

    // Probe the first account first so a 403 short-circuits without spamming IAM requests
    const first = targets[0];
    const firstOutcome = await this.fetchKeysForAccount(connectionId, projectId, first.email);
    if (firstOutcome.error) {
      return { keysByEmail, status: firstOutcome.error };
    }
    keysByEmail[first.email] = firstOutcome.keys;

    let partialError: CollectorStatus | undefined;
    const rest = targets.slice(1);
    for (let i = 0; i < rest.length; i += KEY_BATCH_SIZE) {
      const batch = rest.slice(i, i + KEY_BATCH_SIZE);
      const settled = await Promise.all(
        batch.map((sa) => this.fetchKeysForAccount(connectionId, projectId, sa.email))
      );
      for (let j = 0; j < batch.length; j++) {
        const outcome = settled[j];
        if (outcome.error) {
          if (
            outcome.error.status === "permission_denied" ||
            outcome.error.status === "auth_required"
          ) {
            return { keysByEmail, status: outcome.error };
          }
          partialError = partialError || outcome.error;
        } else {
          keysByEmail[batch[j].email] = outcome.keys;
        }
      }
    }

    if (partialError) {
      return { keysByEmail, status: partialError };
    }

    return {
      keysByEmail,
      status: truncated
        ? {
            status: "ok",
            message: `Inspected keys for first ${MAX_KEY_INSPECTION_SAS} of ${eligible.length} service accounts to stay within IAM rate limits.`,
          }
        : { status: "ok" },
    };
  }

  private async fetchKeysForAccount(
    connectionId: string,
    projectId: string,
    email: string
  ): Promise<{ keys: RawServiceAccountKey[]; error?: CollectorStatus }> {
    const url = `https://iam.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/serviceAccounts/${encodeURIComponent(email)}/keys?keyTypes=USER_MANAGED`;

    try {
      const { res, usedUserAuth, hasUserAuth, clientEmail } = await fetchWithGcpFallback(
        connectionId,
        projectId,
        url
      );
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        return {
          keys: [],
          error: buildCollectorError(
            projectId,
            "roles/iam.securityReviewer",
            "iam.googleapis.com",
            res.status,
            body,
            usedUserAuth,
            hasUserAuth,
            clientEmail
          ),
        };
      }
      const json: any = await res.json();
      const rawKeys: any[] = Array.isArray(json?.keys) ? json.keys : [];
      const keys: RawServiceAccountKey[] = rawKeys
        .filter((k) => typeof k?.name === "string" && k.name)
        .map((k) => ({
          name: k.name,
          validAfterTime: typeof k.validAfterTime === "string" ? k.validAfterTime : undefined,
          validBeforeTime: typeof k.validBeforeTime === "string" ? k.validBeforeTime : undefined,
          disabled: Boolean(k.disabled),
          keyAlgorithm: typeof k.keyAlgorithm === "string" ? k.keyAlgorithm : undefined,
        }));
      return { keys };
    } catch (err) {
      return {
        keys: [],
        error: buildThrownCollectorError(err, "roles/iam.securityReviewer"),
      };
    }
  }
}
