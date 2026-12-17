import * as path from "path";
import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import { fetchWithGcpFallback } from "../functions/gcpAuth";
import { scanWorkspaceAppHostingConfigs } from "./appHostingYamlScanner";
import {
  AppHostingBackend,
  AppHostingBackendDetails,
  AppHostingBuild,
  AppHostingDiscoveryResult,
  AppHostingDomain,
  AppHostingEnvVar,
  AppHostingPermissionError,
  AppHostingRollout,
  AppHostingRunSpec,
  AppHostingTraffic,
  AppHostingTrafficSplit,
  AppHostingYamlConfig,
} from "./types";

const APPHOSTING_BASE = "https://firebaseapphosting.googleapis.com/v1beta";
const CLOUD_RUN_BASE = "https://run.googleapis.com/v2";
const CACHE_TTL_MS = 30_000;
const MAX_CACHE_ENTRIES = 30;

function extractLastSegment(resourceName?: string): string {
  if (!resourceName) return "";
  const idx = resourceName.lastIndexOf("/");
  return idx >= 0 ? resourceName.slice(idx + 1) : resourceName;
}

function extractLocationFromName(resourceName?: string): string {
  if (!resourceName) return "";
  const match = /\/locations\/([^/]+)/.exec(resourceName);
  return match ? match[1] : "";
}

function buildAppHostingApiError(
  projectId: string,
  statusCode: number,
  rawBody: string,
  usedUserAuth: boolean,
  hasUserAuth: boolean,
  clientEmail?: string
): AppHostingPermissionError {
  if (
    rawBody.includes("SERVICE_DISABLED") ||
    rawBody.includes("has not been used in project") ||
    rawBody.includes("firebaseapphosting.googleapis.com")
  ) {
    return {
      status: "api_disabled",
      message: `Firebase App Hosting API is not enabled on project '${projectId}'.`,
      gcloudCommand: `gcloud services enable firebaseapphosting.googleapis.com --project=${projectId}`,
    };
  }

  if (statusCode === 401 || statusCode === 403 || rawBody.includes("PERMISSION_DENIED")) {
    if (usedUserAuth) {
      return {
        status: "permission_denied",
        message: `HTTP ${statusCode}: Active Google Cloud account lacks 'roles/firebaseapphosting.viewer' in '${projectId}'.`,
        gcloudCommand: `gcloud projects add-iam-policy-binding ${projectId} --member="user:$(gcloud config get-value account)" --role="roles/firebaseapphosting.viewer"`,
      };
    }
    if (!hasUserAuth) {
      return {
        status: "auth_required",
        message: `HTTP ${statusCode}: ADC is not configured and fallback service account lacks Firebase App Hosting permissions in '${projectId}'.`,
        gcloudCommand: "gcloud auth application-default login",
      };
    }
    const member = `serviceAccount:${clientEmail || "<SERVICE_ACCOUNT_EMAIL>"}`;
    return {
      status: "permission_denied",
      message: `HTTP ${statusCode}: Service account lacks 'roles/firebaseapphosting.viewer' in '${projectId}'.`,
      gcloudCommand: `gcloud projects add-iam-policy-binding ${projectId} --member="${member}" --role="roles/firebaseapphosting.viewer"`,
    };
  }

  return {
    status: "error",
    message: `Firebase App Hosting API returned HTTP ${statusCode}: ${rawBody.slice(0, 300)}`,
  };
}

function parseBackend(raw: any): AppHostingBackend {
  const name = String(raw?.name || "");
  const backendId = extractLastSegment(name);
  const location = extractLocationFromName(name);

  let runServiceName: string | undefined;
  const managed: any[] = Array.isArray(raw?.managedResources) ? raw.managedResources : [];
  for (const res of managed) {
    const svc = res?.runService?.service;
    if (typeof svc === "string" && svc) {
      runServiceName = svc;
      break;
    }
  }

  return {
    name,
    backendId,
    location,
    uri: typeof raw?.uri === "string" ? raw.uri : "",
    servingLocality: typeof raw?.servingLocality === "string" ? raw.servingLocality : undefined,
    serviceAccount: typeof raw?.serviceAccount === "string" ? raw.serviceAccount : undefined,
    environment: typeof raw?.environment === "string" ? raw.environment : undefined,
    appId: typeof raw?.appId === "string" ? raw.appId : undefined,
    createTime: typeof raw?.createTime === "string" ? raw.createTime : undefined,
    updateTime: typeof raw?.updateTime === "string" ? raw.updateTime : undefined,
    labels: raw?.labels && typeof raw.labels === "object" ? raw.labels : undefined,
    codebase: raw?.codebase
      ? {
          repository: raw.codebase.repository,
          rootDirectory: raw.codebase.rootDirectory,
        }
      : undefined,
    runServiceName,
    runServiceId: runServiceName ? extractLastSegment(runServiceName) : undefined,
  };
}

function parseBuild(raw: any): AppHostingBuild {
  const name = String(raw?.name || "");
  return {
    name,
    buildId: extractLastSegment(name),
    state: (raw?.state as AppHostingBuild["state"]) || "STATE_UNSPECIFIED",
    displayName: raw?.displayName,
    buildLogsUri: raw?.buildLogsUri,
    image: raw?.image,
    environment: raw?.environment,
    createTime: raw?.createTime,
    updateTime: raw?.updateTime,
    error: raw?.error
      ? {
          code: raw.error.code,
          message: raw.error.message,
        }
      : undefined,
    source: raw?.source?.codebase
      ? {
          codebase: {
            branch: raw.source.codebase.branch,
            commit: raw.source.codebase.commit,
            commitMessage: raw.source.codebase.commitMessage,
            commitTime: raw.source.codebase.commitTime,
            author: raw.source.codebase.author?.email || raw.source.codebase.author?.displayName,
            displayName: raw.source.codebase.displayName,
          },
        }
      : undefined,
  };
}

function parseRollout(raw: any): AppHostingRollout {
  const name = String(raw?.name || "");
  return {
    name,
    rolloutId: extractLastSegment(name),
    state: (raw?.state as AppHostingRollout["state"]) || "STATE_UNSPECIFIED",
    build: raw?.build,
    displayName: raw?.displayName,
    createTime: raw?.createTime,
    updateTime: raw?.updateTime,
    error: raw?.error
      ? {
          code: raw.error.code,
          message: raw.error.message,
        }
      : undefined,
  };
}

function parseDomain(raw: any): AppHostingDomain {
  const name = String(raw?.name || "");
  return {
    name,
    domainId: extractLastSegment(name),
    type: raw?.type === "CUSTOM" ? "CUSTOM" : "DEFAULT",
    disabled: Boolean(raw?.disabled),
    servingState: raw?.servingState,
    customDomainStatus: raw?.customDomainStatus,
    createTime: raw?.createTime,
    updateTime: raw?.updateTime,
  };
}

function parseTrafficSplits(rawSplits: any): AppHostingTrafficSplit[] {
  if (!Array.isArray(rawSplits)) return [];
  return rawSplits.map((s) => ({
    build: String(s?.build || ""),
    percent: Number(s?.percent ?? 0),
  }));
}

function parseTraffic(raw: any): AppHostingTraffic {
  return {
    name: String(raw?.name || ""),
    currentSplits: parseTrafficSplits(raw?.current?.splits),
    targetSplits: parseTrafficSplits(raw?.target?.splits),
    reconciling: Boolean(raw?.reconciling),
  };
}

function matchYamlConfigToBackend(
  backend: AppHostingBackend,
  configs: AppHostingYamlConfig[]
): string | undefined {
  if (configs.length === 0) return undefined;
  const rootDir = backend.codebase?.rootDirectory?.replace(/^\/+|\/+$/g, "") || "";
  const envName = backend.environment?.toLowerCase();

  if (envName) {
    const envExact = configs.find((c) => c.environmentTag?.toLowerCase() === envName);
    if (envExact) return envExact.filePath;
  }

  if (rootDir) {
    const dirMatch = configs.find((c) => {
      const normalized = c.filePath.replace(/\\/g, "/");
      return normalized.includes(`/${rootDir}/apphosting`);
    });
    if (dirMatch) return dirMatch.filePath;
  }

  const baseYaml = configs.find((c) => path.basename(c.filePath).toLowerCase() === "apphosting.yaml");
  return baseYaml?.filePath || configs[0].filePath;
}

/**
 * Facade service for discovering and managing Firebase App Hosting backends,
 * builds, rollouts, domains, traffic splits, and underlying Cloud Run v2 specs.
 */
export class AppHostingService implements vscode.Disposable {
  private static instance: AppHostingService;

  private _cache = new Map<string, { timestamp: number; result: AppHostingDiscoveryResult }>();
  private _inFlight = new Map<string, Promise<AppHostingDiscoveryResult>>();
  private _onDidChangeBackends = new vscode.EventEmitter<string | undefined>();
  public readonly onDidChangeBackends = this._onDidChangeBackends.event;
  private _connectionListener: vscode.Disposable;

  private constructor() {
    this._connectionListener = ConnectionManager.getInstance().onDidChangeConnections(() => {
      this.invalidate();
    });
  }

  public static getInstance(): AppHostingService {
    if (!AppHostingService.instance) {
      AppHostingService.instance = new AppHostingService();
    }
    return AppHostingService.instance;
  }

  public dispose(): void {
    this._connectionListener.dispose();
    this._onDidChangeBackends.dispose();
    this._cache.clear();
    this._inFlight.clear();
  }

  public invalidate(connectionId?: string): void {
    if (connectionId) {
      this._cache.delete(connectionId);
      this._inFlight.delete(connectionId);
    } else {
      this._cache.clear();
      this._inFlight.clear();
    }
    this._onDidChangeBackends.fire(connectionId);
  }

  private _setBoundedCache(connectionId: string, result: AppHostingDiscoveryResult): void {
    this._cache.delete(connectionId);
    while (this._cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this._cache.keys().next().value;
      if (oldest === undefined) break;
      this._cache.delete(oldest);
    }
    this._cache.set(connectionId, { timestamp: Date.now(), result });
  }

  /**
   * Discover all Firebase App Hosting backends in a project and match local `apphosting*.yaml` files.
   */
  public async listBackends(
    connectionId: string,
    forceRefresh = false
  ): Promise<AppHostingDiscoveryResult> {
    if (!forceRefresh) {
      const cached = this._cache.get(connectionId);
      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return cached.result;
      }
    }

    const existing = this._inFlight.get(connectionId);
    if (existing) {
      return existing;
    }

    const promise = this._discoverBackendsInternal(connectionId)
      .then((result) => {
        this._setBoundedCache(connectionId, result);
        this._inFlight.delete(connectionId);
        return result;
      })
      .catch((err) => {
        this._inFlight.delete(connectionId);
        throw err;
      });

    this._inFlight.set(connectionId, promise);
    return promise;
  }

  private async _discoverBackendsInternal(
    connectionId: string
  ): Promise<AppHostingDiscoveryResult> {
    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    const localConfigs = await scanWorkspaceAppHostingConfigs();

    if (!conn || conn.isLocalJson || conn.isEmulator) {
      return {
        backends: [],
        localConfigs,
        isLocalOrEmulator: true,
      };
    }

    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) {
      return {
        backends: [],
        localConfigs,
        permissionError: {
          status: "error",
          message: "No Google Cloud Project ID configured for this connection.",
        },
      };
    }

    const backends: AppHostingBackend[] = [];
    let pageToken: string | undefined;

    do {
      const url = new URL(
        `${APPHOSTING_BASE}/projects/${encodeURIComponent(projectId)}/locations/-/backends`
      );
      if (pageToken) {
        url.searchParams.set("pageToken", pageToken);
      }

      try {
        const { res, usedUserAuth, hasUserAuth, clientEmail } = await fetchWithGcpFallback(
          connectionId,
          projectId,
          url.toString(),
          {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(12000),
          }
        );

        if (!res.ok) {
          const rawBody = await res.text().catch(() => "");
          return {
            backends,
            localConfigs,
            permissionError: buildAppHostingApiError(
              projectId,
              res.status,
              rawBody,
              usedUserAuth,
              hasUserAuth,
              clientEmail
            ),
          };
        }

        const data: any = await res.json();
        const rawBackends: any[] = Array.isArray(data?.backends) ? data.backends : [];
        for (const raw of rawBackends) {
          const parsed = parseBackend(raw);
          parsed.localYamlPath = matchYamlConfigToBackend(parsed, localConfigs);
          backends.push(parsed);
        }
        pageToken = typeof data?.nextPageToken === "string" && data.nextPageToken ? data.nextPageToken : undefined;
      } catch (err: any) {
        return {
          backends,
          localConfigs,
          permissionError: {
            status: err?.message?.includes("authentication required") ? "auth_required" : "error",
            message: err?.message || String(err),
            gcloudCommand: err?.message?.includes("authentication required")
              ? "gcloud auth application-default login"
              : undefined,
          },
        };
      }
    } while (pageToken);

    backends.sort((a, b) => a.backendId.localeCompare(b.backendId));

    // Opportunistically enrich each backend with its latest rollout and traffic (bounded, parallel)
    await Promise.all(
      backends.map(async (b) => {
        try {
          const [rollouts, traffic] = await Promise.all([
            this.listRollouts(connectionId, b.location, b.backendId, 3),
            this.getTraffic(connectionId, b.location, b.backendId).catch(() => undefined),
          ]);
          if (rollouts.length > 0) {
            b.latestRollout = rollouts[0];
          }
          if (traffic) {
            b.activeTraffic = traffic;
          }
        } catch {
          // Non-fatal enrichment failure
        }
      })
    );

    return { backends, localConfigs };
  }

  public async listBuilds(
    connectionId: string,
    location: string,
    backendId: string,
    pageSize = 25
  ): Promise<AppHostingBuild[]> {
    const connMgr = ConnectionManager.getInstance();
    const projectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
    if (!projectId) return [];

    const url = `${APPHOSTING_BASE}/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(
      location
    )}/backends/${encodeURIComponent(backendId)}/builds?pageSize=${pageSize}`;

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Failed to list builds (HTTP ${res.status}): ${body.slice(0, 200)}`);
    }
    const data: any = await res.json();
    const list: any[] = Array.isArray(data?.builds) ? data.builds : [];
    return list.map(parseBuild);
  }

  public async listRollouts(
    connectionId: string,
    location: string,
    backendId: string,
    pageSize = 25
  ): Promise<AppHostingRollout[]> {
    const connMgr = ConnectionManager.getInstance();
    const projectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
    if (!projectId) return [];

    const url = `${APPHOSTING_BASE}/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(
      location
    )}/backends/${encodeURIComponent(backendId)}/rollouts?pageSize=${pageSize}`;

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Failed to list rollouts (HTTP ${res.status}): ${body.slice(0, 200)}`);
    }
    const data: any = await res.json();
    const list: any[] = Array.isArray(data?.rollouts) ? data.rollouts : [];
    return list.map(parseRollout);
  }

  public async listDomains(
    connectionId: string,
    location: string,
    backendId: string
  ): Promise<AppHostingDomain[]> {
    const connMgr = ConnectionManager.getInstance();
    const projectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
    if (!projectId) return [];

    const url = `${APPHOSTING_BASE}/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(
      location
    )}/backends/${encodeURIComponent(backendId)}/domains`;

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Failed to list domains (HTTP ${res.status}): ${body.slice(0, 200)}`);
    }
    const data: any = await res.json();
    const list: any[] = Array.isArray(data?.domains) ? data.domains : [];
    return list.map(parseDomain);
  }

  public async getTraffic(
    connectionId: string,
    location: string,
    backendId: string
  ): Promise<AppHostingTraffic | undefined> {
    const connMgr = ConnectionManager.getInstance();
    const projectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
    if (!projectId) return undefined;

    const url = `${APPHOSTING_BASE}/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(
      location
    )}/backends/${encodeURIComponent(backendId)}/traffic`;

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404) {
      return undefined;
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Failed to fetch traffic (HTTP ${res.status}): ${body.slice(0, 200)}`);
    }
    const data: any = await res.json();
    return parseTraffic(data);
  }

  /**
   * Create a new Rollout pointing to an existing Build (used for 1-click Rollback).
   */
  public async createRolloutForBuild(
    connectionId: string,
    location: string,
    backendId: string,
    buildResourceName: string
  ): Promise<any> {
    const connMgr = ConnectionManager.getInstance();
    const projectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
    if (!projectId) {
      throw new Error("Project ID is missing for this connection.");
    }

    const url = `${APPHOSTING_BASE}/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(
      location
    )}/backends/${encodeURIComponent(backendId)}/rollouts`;

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        build: buildResourceName,
        displayName: `Studio Rollback (${extractLastSegment(buildResourceName)})`,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Failed to create rollout (HTTP ${res.status}): ${body.slice(0, 250)}`);
    }

    this.invalidate(connectionId);
    return res.json();
  }

  /**
   * Fetch underlying Cloud Run v2 service compute specs and live environment variables.
   */
  public async getRunServiceSpec(
    connectionId: string,
    runServiceName: string
  ): Promise<AppHostingRunSpec | undefined> {
    const connMgr = ConnectionManager.getInstance();
    const projectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
    if (!projectId || !runServiceName) return undefined;

    const cleanName = runServiceName.replace(/^\/+/, "");
    const url = `${CLOUD_RUN_BASE}/${cleanName}`;
    const { res } = await fetchWithGcpFallback(connectionId, projectId, url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      return undefined;
    }

    const svc: any = await res.json();
    const template = svc?.template || {};
    const container = Array.isArray(template.containers) ? template.containers[0] : undefined;
    const limits = container?.resources?.limits || {};
    const rawEnv: any[] = Array.isArray(container?.env) ? container.env : [];

    const envVars: AppHostingEnvVar[] = rawEnv
      .filter((e) => typeof e?.name === "string" && e.name)
      .map((e) => ({
        name: String(e.name),
        value: typeof e.value === "string" ? e.value : undefined,
        secretRef: e.valueSource?.secretKeyRef
          ? {
              secret: String(e.valueSource.secretKeyRef.secret || ""),
              version: String(e.valueSource.secretKeyRef.version || "latest"),
            }
          : undefined,
      }));

    return {
      serviceName: cleanName,
      latestReadyRevision: svc?.latestReadyRevision
        ? extractLastSegment(svc.latestReadyRevision)
        : undefined,
      cpu: typeof limits.cpu === "string" ? limits.cpu : undefined,
      memory: typeof limits.memory === "string" ? limits.memory : undefined,
      concurrency:
        typeof template.maxInstanceRequestConcurrency === "number"
          ? template.maxInstanceRequestConcurrency
          : undefined,
      minInstances:
        typeof template.scaling?.minInstanceCount === "number"
          ? template.scaling.minInstanceCount
          : undefined,
      maxInstances:
        typeof template.scaling?.maxInstanceCount === "number"
          ? template.scaling.maxInstanceCount
          : undefined,
      timeout: typeof template.timeout === "string" ? template.timeout : undefined,
      envVars,
    };
  }

  /**
   * Update plain environment variables on the backend's underlying Cloud Run v2 service.
   * Preserves all `valueSource.secretKeyRef` Secret Manager bindings untouched.
   */
  public async updateRunServiceEnvVars(
    connectionId: string,
    runServiceName: string,
    plainEnvUpdates: Record<string, string | null>
  ): Promise<AppHostingRunSpec> {
    const connMgr = ConnectionManager.getInstance();
    const projectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
    if (!projectId) {
      throw new Error("Project ID is missing for this connection.");
    }

    const cleanName = runServiceName.replace(/^\/+/, "");
    const url = `${CLOUD_RUN_BASE}/${cleanName}`;

    const getRes = await fetchWithGcpFallback(connectionId, projectId, url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!getRes.res.ok) {
      const body = await getRes.res.text().catch(() => "");
      throw new Error(`Failed to load Cloud Run service (HTTP ${getRes.res.status}): ${body.slice(0, 200)}`);
    }

    const svc: any = await getRes.res.json();
    const template = svc?.template || {};
    const containers: any[] = Array.isArray(template.containers) ? [...template.containers] : [{}];
    const primary = { ...(containers[0] || {}) };
    const existingEnv: any[] = Array.isArray(primary.env) ? primary.env : [];

    // Preserve Secret Manager env vars intact; manage plain env vars in a map
    const secretEntries = existingEnv.filter((e) => Boolean(e?.valueSource?.secretKeyRef));
    const secretNames = new Set(secretEntries.map((e) => String(e.name)));
    const plainMap = new Map<string, string>();
    for (const e of existingEnv) {
      if (e?.name && !e?.valueSource?.secretKeyRef && typeof e.value === "string") {
        plainMap.set(String(e.name), e.value);
      }
    }

    for (const [k, v] of Object.entries(plainEnvUpdates)) {
      const key = k.trim();
      if (!key || secretNames.has(key)) continue;
      if (v === null) {
        plainMap.delete(key);
      } else {
        plainMap.set(key, v);
      }
    }

    const nextEnv = [
      ...Array.from(plainMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, value]) => ({ name, value })),
      ...secretEntries,
    ];

    primary.env = nextEnv;
    containers[0] = primary;

    const patchUrl = `${url}?updateMask=template.containers`;
    const patchRes = await fetchWithGcpFallback(connectionId, projectId, patchUrl, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        template: {
          ...template,
          containers,
        },
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!patchRes.res.ok) {
      const body = await patchRes.res.text().catch(() => "");
      throw new Error(
        `Failed to update Cloud Run env vars (HTTP ${patchRes.res.status}): ${body.slice(0, 250)}`
      );
    }

    const spec = await this.getRunServiceSpec(connectionId, cleanName);
    if (!spec) {
      return {
        serviceName: cleanName,
        envVars: nextEnv.map((e: any) => ({
          name: String(e.name),
          value: typeof e.value === "string" ? e.value : undefined,
          secretRef: e.valueSource?.secretKeyRef,
        })),
      };
    }
    return spec;
  }

  /**
   * Load full details for a single backend in parallel (builds, rollouts, domains, traffic, Cloud Run spec).
   */
  public async getBackendDetails(
    connectionId: string,
    backend: AppHostingBackend
  ): Promise<Omit<AppHostingBackendDetails, "metricsResult">> {
    const [builds, rollouts, domains, traffic, runSpec] = await Promise.all([
      this.listBuilds(connectionId, backend.location, backend.backendId, 25).catch(() => []),
      this.listRollouts(connectionId, backend.location, backend.backendId, 25).catch(() => []),
      this.listDomains(connectionId, backend.location, backend.backendId).catch(() => []),
      this.getTraffic(connectionId, backend.location, backend.backendId).catch(() => undefined),
      backend.runServiceName
        ? this.getRunServiceSpec(connectionId, backend.runServiceName).catch(() => undefined)
        : Promise.resolve(undefined),
    ]);

    return {
      backendId: backend.backendId,
      builds,
      rollouts,
      domains,
      traffic,
      runSpec,
    };
  }
}
