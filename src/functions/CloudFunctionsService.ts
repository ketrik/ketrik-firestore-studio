import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import { discoverEmulatorFunctions } from "./emulatorFunctionsDiscovery";
import { invokeCloudFunctionRequest } from "./functionInvoker";
import { fetchFunctionMetrics24h, fetchFunctionResourceUsage24h } from "./functionMetrics";
import { clearGcpAuthCache, fetchWithGcpFallback, getAuthHeadersWithGcpFallback } from "./gcpAuth";
import { fetchSchedulerInfoForFunctions, triggerSchedulerJob } from "./scheduleEnricher";
import {
  filterTriggersForCollection,
  filterTriggersForDocument,
  matchesFirestorePattern,
  parseRawCloudFunction,
} from "./triggerMatcher";
import {
  CloudFunctionComputeUpdate,
  CloudFunctionIngressSettings,
  CloudFunctionMetadata,
  CloudSchedulerInfo,
  FunctionMetricsResult,
  FunctionResourceUsage24h,
  FunctionsDiscoveryResult,
  FunctionSourceLocation,
  InvokeFunctionOptions,
  InvokeFunctionResult,
  PermissionErrorInfo,
} from "./types";
import { scanWorkspaceFunctions, workspaceSymbolToMetadata } from "./workspaceScanner";

const CACHE_TTL_MS = 30_000;
const MAX_CACHE_ENTRIES = 30;

/**
 * Facade service for discovering Google Cloud Functions (2nd Gen / v2 & Emulator),
 * matching Eventarc Firestore triggers to collections/documents, reading 24h metrics,
 * and invoking HTTP/Callable/CloudEvent endpoints.
 */
export class CloudFunctionsService implements vscode.Disposable {
  private static instance: CloudFunctionsService;

  private _cache = new Map<string, { timestamp: number; result: FunctionsDiscoveryResult }>();
  private _inFlight = new Map<string, Promise<FunctionsDiscoveryResult>>();
  private _metricsCache = new Map<string, { timestamp: number; result: FunctionMetricsResult }>();
  private _usageCache = new Map<string, { timestamp: number; data: FunctionResourceUsage24h | undefined }>();
  private _scheduleCache = new Map<string, { timestamp: number; data: Map<string, CloudSchedulerInfo> }>();
  private _silentWarmed = new Set<string>();

  private _onDidChangeFunctions = new vscode.EventEmitter<string | undefined>();
  public readonly onDidChangeFunctions = this._onDidChangeFunctions.event;

  private _connectionListener: vscode.Disposable;

  private constructor() {
    this._connectionListener = ConnectionManager.getInstance().onDidChangeConnections(() => {
      this._cache.clear();
      this._metricsCache.clear();
      this._usageCache.clear();
      this._scheduleCache.clear();
      this._silentWarmed.clear();
      clearGcpAuthCache();
      this._onDidChangeFunctions.fire(undefined);
    });
  }

  public static getInstance(): CloudFunctionsService {
    if (!CloudFunctionsService.instance) {
      CloudFunctionsService.instance = new CloudFunctionsService();
    }
    return CloudFunctionsService.instance;
  }

  public dispose(): void {
    this._connectionListener.dispose();
    this._onDidChangeFunctions.dispose();
    this._cache.clear();
    this._inFlight.clear();
    this._metricsCache.clear();
    this._usageCache.clear();
    this._scheduleCache.clear();
    this._silentWarmed.clear();
    clearGcpAuthCache();
  }

  public clearCache(connectionId?: string): void {
    if (connectionId) {
      this._cache.delete(connectionId);
      this._metricsCache.delete(connectionId);
      for (const k of this._usageCache.keys()) {
        if (k.startsWith(`${connectionId}:`)) {
          this._usageCache.delete(k);
        }
      }
      this._scheduleCache.delete(connectionId);
      this._silentWarmed.delete(connectionId);
      const pid = ConnectionManager.getInstance().getEffectiveProjectId(
        ConnectionManager.getInstance().getConnection(connectionId)
      );
      if (pid) {
        clearGcpAuthCache(pid);
      }
    } else {
      this._cache.clear();
      this._metricsCache.clear();
      this._usageCache.clear();
      this._scheduleCache.clear();
      this._silentWarmed.clear();
      clearGcpAuthCache();
    }
  }

  /**
   * Silent background warm-up so Explorer collection trigger badges populate without popups.
   */
  public async ensureFunctionsLoaded(connectionId: string): Promise<void> {
    if (this._silentWarmed.has(connectionId)) {
      return;
    }
    this._silentWarmed.add(connectionId);
    try {
      await this.listFunctions(connectionId, false);
    } catch {
      // Non-fatal background warm-up
    }
  }

  /**
   * Discover all deployed Cloud Functions (v2 API returning GEN_2 + legacy GEN_1),
   * or Emulator functions, merged with local workspace handler discovery.
   */
  public async listFunctions(
    connectionId: string,
    bypassCache = false
  ): Promise<FunctionsDiscoveryResult> {
    if (!bypassCache) {
      const cached = this._cache.get(connectionId);
      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return cached.result;
      }
    }

    const existing = this._inFlight.get(connectionId);
    if (existing) {
      return existing;
    }

    const promise = this._discoverFunctionsInternal(connectionId)
      .then((result) => {
        this._setBoundedCache(this._cache, connectionId, { timestamp: Date.now(), result });
        this._inFlight.delete(connectionId);
        this._onDidChangeFunctions.fire(connectionId);
        return result;
      })
      .catch((err) => {
        this._inFlight.delete(connectionId);
        throw err;
      });

    this._inFlight.set(connectionId, promise);
    return promise;
  }

  private _setBoundedCache<K, V>(map: Map<K, V>, key: K, val: V): void {
    map.delete(key);
    while (map.size >= MAX_CACHE_ENTRIES) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
    map.set(key, val);
  }

  private async _discoverFunctionsInternal(
    connectionId: string
  ): Promise<FunctionsDiscoveryResult> {
    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    const { functions: workspaceSymbols, sourceDir } = await scanWorkspaceFunctions();

    if (!conn) {
      return { functions: [], localOnlyFunctions: [], sourceDir };
    }

    if (conn.isLocalJson) {
      const pid = connMgr.getEffectiveProjectId(conn) || "local-json";
      return {
        functions: [],
        localOnlyFunctions: workspaceSymbols.map((sym) => workspaceSymbolToMetadata(sym, pid, false)),
        sourceDir,
      };
    }

    if (conn.isEmulator) {
      return discoverEmulatorFunctions(conn, workspaceSymbols, sourceDir);
    }

    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) {
      return {
        functions: [],
        localOnlyFunctions: workspaceSymbols.map((s) =>
          workspaceSymbolToMetadata(s, "unknown", false)
        ),
        sourceDir,
      };
    }

    const cloudFunctions: CloudFunctionMetadata[] = [];
    let pageToken: string | undefined;
    let pageCount = 0;

    try {
      do {
        const url = new URL(
          `https://cloudfunctions.googleapis.com/v2/projects/${encodeURIComponent(projectId)}/locations/-/functions`
        );
        url.searchParams.set("pageSize", "200");
        if (pageToken) {
          url.searchParams.set("pageToken", pageToken);
        }

        const { res, usedUserAuth, hasUserAuth, clientEmail } = await fetchWithGcpFallback(
          connectionId,
          projectId,
          url.toString(),
          {
            headers: {
              Accept: "application/json",
            },
            signal: AbortSignal.timeout(15000),
          }
        );

        if (!res.ok) {
          const text = await res.text().catch(() => res.statusText);
          if (
            res.status === 403 ||
            res.status === 401 ||
            text.includes("PERMISSION_DENIED") ||
            text.includes("SERVICE_DISABLED")
          ) {
            return {
              functions: [],
              localOnlyFunctions: workspaceSymbols.map((s) =>
                workspaceSymbolToMetadata(s, projectId, false)
              ),
              permissionError: this._buildPermissionError(
                projectId,
                clientEmail,
                res.status,
                text,
                usedUserAuth,
                hasUserAuth
              ),
              sourceDir,
            };
          }
          throw new Error(`Cloud Functions v2 API returned ${res.status}: ${text.slice(0, 300)}`);
        }

        const data: any = await res.json();
        const rawList: any[] = Array.isArray(data.functions) ? data.functions : [];
        for (const raw of rawList) {
          cloudFunctions.push(parseRawCloudFunction(raw));
        }
        pageToken = data.nextPageToken;
        pageCount++;
      } while (pageToken && pageCount < 5);
    } catch (err: any) {
      return {
        functions: [],
        localOnlyFunctions: workspaceSymbols.map((s) =>
          workspaceSymbolToMetadata(s, projectId, false)
        ),
        permissionError: {
          message: err?.message || String(err),
          gcloudCommand: "gcloud auth application-default login",
        },
        sourceDir,
      };
    }

    const symbolMap = new Map<string, FunctionSourceLocation>();
    for (const sym of workspaceSymbols) {
      symbolMap.set(sym.exportedName, sym);
    }

    const matchedNames = new Set<string>();
    for (const fn of cloudFunctions) {
      const sym = symbolMap.get(fn.shortName) || symbolMap.get(fn.entryPoint || "");
      if (sym) {
        fn.sourceLocation = sym;
        fn.syncStatus = "Synced";
        matchedNames.add(sym.exportedName);
        if (fn.triggerKind === "https" && sym.triggerHint === "callable") {
          fn.triggerKind = "callable";
          fn.triggerSummary = "Firebase Callable (onCall)";
        }
      } else {
        fn.syncStatus = "Cloud Only";
      }
    }

    const localOnlyFunctions = workspaceSymbols
      .filter((sym) => !matchedNames.has(sym.exportedName))
      .map((sym) => workspaceSymbolToMetadata(sym, projectId, false));

    return {
      functions: cloudFunctions.sort((a, b) => a.shortName.localeCompare(b.shortName)),
      localOnlyFunctions,
      sourceDir,
    };
  }

  private _buildPermissionError(
    projectId: string,
    clientEmail: string | undefined,
    status: number,
    rawBody: string,
    usedUserAuth: boolean,
    hasUserAuth: boolean
  ): PermissionErrorInfo {
    if (rawBody.includes("SERVICE_DISABLED") || rawBody.includes("has not been used in project")) {
      return {
        message: `Cloud Functions v2 API is not enabled on project '${projectId}'.`,
        gcloudCommand: `gcloud services enable cloudfunctions.googleapis.com run.googleapis.com eventarc.googleapis.com logging.googleapis.com --project=${projectId}`,
      };
    }
    if (usedUserAuth) {
      return {
        message: `HTTP ${status}: Active default Google Cloud account lacks permission to list Cloud Functions in '${projectId}'. Grant 'roles/cloudfunctions.viewer' and 'roles/logging.viewer' or switch accounts via 'gcloud auth application-default login'.`,
        gcloudCommand: `gcloud projects add-iam-policy-binding ${projectId} --member="user:$(gcloud config get-value account)" --role="roles/cloudfunctions.viewer" && gcloud projects add-iam-policy-binding ${projectId} --member="user:$(gcloud config get-value account)" --role="roles/logging.viewer"`,
      };
    }
    if (!hasUserAuth) {
      return {
        message: `HTTP ${status}: Default Google Cloud credentials (ADC) are not configured, and fallback service account '${clientEmail || "service account"}' lacks 'roles/cloudfunctions.viewer'. Authenticate your default GCP account with 'gcloud auth application-default login'.`,
        gcloudCommand: `gcloud auth application-default login`,
      };
    }
    const member = `serviceAccount:${clientEmail || "<SERVICE_ACCOUNT_EMAIL>"}`;
    return {
      message: `HTTP ${status}: Service account lacks permission to list Cloud Functions in '${projectId}'. Grant 'roles/cloudfunctions.viewer' and 'roles/logging.viewer'.`,
      gcloudCommand: `gcloud projects add-iam-policy-binding ${projectId} --member="${member}" --role="roles/cloudfunctions.viewer" && gcloud projects add-iam-policy-binding ${projectId} --member="${member}" --role="roles/logging.viewer"`,
    };
  }

  public getCachedTriggersForCollection(
    connectionId: string,
    collectionPath: string
  ): CloudFunctionMetadata[] {
    const cached = this._cache.get(connectionId);
    if (!cached) return [];
    const dbId = ConnectionManager.getInstance().getConnection(connectionId)?.databaseId || "(default)";
    const all = [...cached.result.functions, ...cached.result.localOnlyFunctions];
    return filterTriggersForCollection(all, dbId, collectionPath);
  }

  public getCachedTriggersForDocument(
    connectionId: string,
    docPath: string
  ): CloudFunctionMetadata[] {
    const cached = this._cache.get(connectionId);
    if (!cached) return [];
    const dbId = ConnectionManager.getInstance().getConnection(connectionId)?.databaseId || "(default)";
    const all = [...cached.result.functions, ...cached.result.localOnlyFunctions];
    return filterTriggersForDocument(all, dbId, docPath);
  }

  public matchesFirestorePattern(
    pattern: string,
    targetPath: string,
    mode: "collection" | "document"
  ): boolean {
    return matchesFirestorePattern(pattern, targetPath, mode);
  }

  public async getFunctionMetrics24h(
    connectionId: string,
    bypassCache = false
  ): Promise<FunctionMetricsResult> {
    if (!bypassCache) {
      const cached = this._metricsCache.get(connectionId);
      if (cached && Date.now() - cached.timestamp < 60_000) {
        return cached.result;
      }
    }

    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    if (!conn || conn.isLocalJson || conn.isEmulator) {
      return { metrics: new Map(), status: "ok" };
    }

    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) {
      return { metrics: new Map(), status: "ok" };
    }

    const discovered = this._cache.get(connectionId)?.result;
    const includeGen1 = Boolean(discovered?.functions.some((f) => f.environment === "GEN_1"));

    const result = await fetchFunctionMetrics24h(connectionId, projectId, includeGen1);
    if (result.status === "ok") {
      this._setBoundedCache(this._metricsCache, connectionId, {
        timestamp: Date.now(),
        result,
      });
    }
    return result;
  }

  public async getScheduleInfo(
    connectionId: string,
    functions: CloudFunctionMetadata[],
    bypassCache = false
  ): Promise<Map<string, CloudSchedulerInfo>> {
    if (!bypassCache) {
      const cached = this._scheduleCache.get(connectionId);
      if (cached && Date.now() - cached.timestamp < 60_000) {
        return cached.data;
      }
    }

    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    if (!conn || conn.isLocalJson || conn.isEmulator) {
      return new Map();
    }

    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) {
      return new Map();
    }

    const data = await fetchSchedulerInfoForFunctions(connectionId, projectId, functions);
    this._setBoundedCache(this._scheduleCache, connectionId, {
      timestamp: Date.now(),
      data,
    });
    return data;
  }

  public async runScheduledJob(
    connectionId: string,
    jobName: string
  ): Promise<{ ok: boolean; status: number; statusText: string; bodyText: string }> {
    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) {
      throw new Error("Project ID could not be resolved for this connection.");
    }
    return triggerSchedulerJob(connectionId, projectId, jobName);
  }

  /**
   * Patch `serviceConfig.environmentVariables` on a deployed Cloud Function (v2),
   * polling the Long-Running Operation until the new Cloud Run revision rolls out.
   */
  public async updateFunctionEnvVars(
    connectionId: string,
    functionName: string,
    updates: Record<string, string | null>
  ): Promise<CloudFunctionMetadata> {
    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    if (!conn || conn.isLocalJson || conn.isEmulator) {
      throw new Error("Environment variable patching is only supported for deployed Cloud Functions.");
    }
    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) {
      throw new Error("Project ID could not be resolved for this connection.");
    }

    const reservedKeys = new Set([
      "FIREBASE_CONFIG",
      "GCLOUD_PROJECT",
      "EVENTARC_CLOUD_EVENT_SOURCE",
      "K_SERVICE",
      "K_REVISION",
      "K_CONFIGURATION",
      "PORT",
      "FUNCTION_TARGET",
      "FUNCTION_SIGNATURE_TYPE",
    ]);

    for (const k of Object.keys(updates)) {
      if (reservedKeys.has(k)) {
        throw new Error(`Cannot modify reserved system environment variable '${k}'.`);
      }
    }

    const cleanName = functionName.replace(/^\/+/, "");
    const fnUrl = `https://cloudfunctions.googleapis.com/v2/${cleanName}`;

    const getRes = await fetchWithGcpFallback(connectionId, projectId, fnUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!getRes.res.ok) {
      const errText = await getRes.res.text().catch(() => getRes.res.statusText);
      throw new Error(`Failed to fetch current function config (${getRes.res.status}): ${errText.slice(0, 250)}`);
    }

    const currentRaw: any = await getRes.res.json();
    const mergedEnv: Record<string, string> = {
      ...(currentRaw?.serviceConfig?.environmentVariables || {}),
    };

    for (const [k, v] of Object.entries(updates)) {
      if (v === null) {
        delete mergedEnv[k];
      } else {
        mergedEnv[k] = String(v);
      }
    }

    const patchUrl = `${fnUrl}?updateMask=serviceConfig.environmentVariables`;
    const patchRes = await fetchWithGcpFallback(connectionId, projectId, patchUrl, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        serviceConfig: {
          environmentVariables: mergedEnv,
        },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!patchRes.res.ok) {
      const errText = await patchRes.res.text().catch(() => patchRes.res.statusText);
      throw new Error(`Failed to update environment variables (${patchRes.res.status}): ${errText.slice(0, 300)}`);
    }

    const op: any = await patchRes.res.json();
    if (op?.name && !op.done) {
      await this._pollOperation(connectionId, projectId, String(op.name), 60_000);
    }

    const refreshed = await fetchWithGcpFallback(connectionId, projectId, fnUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    this.clearCache(connectionId);
    if (refreshed.res.ok) {
      const freshRaw: any = await refreshed.res.json();
      return parseRawCloudFunction(freshRaw);
    }

    return parseRawCloudFunction({
      ...currentRaw,
      serviceConfig: {
        ...(currentRaw?.serviceConfig || {}),
        environmentVariables: mergedEnv,
      },
    });
  }

  /**
   * Poll a Cloud Functions v2 Long-Running Operation until completion or timeout.
   */
  private async _pollOperation(
    connectionId: string,
    projectId: string,
    operationName: string,
    timeoutMs: number
  ): Promise<void> {
    const opUrl = `https://cloudfunctions.googleapis.com/v2/${operationName.replace(/^\/+/, "")}`;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000));
      const pollRes = await fetchWithGcpFallback(connectionId, projectId, opUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (!pollRes.res.ok) continue;
      const pollData: any = await pollRes.res.json();
      if (pollData?.done) {
        if (pollData.error) {
          throw new Error(pollData.error.message || "Cloud Functions deployment operation failed.");
        }
        return;
      }
    }
  }

  /**
   * Fetch 24h container resource usage (memory p95%, CPU p95%, peak instances) for a Gen 2 function.
   */
  public async getFunctionResourceUsage24h(
    connectionId: string,
    fn: CloudFunctionMetadata,
    bypassCache = false
  ): Promise<FunctionResourceUsage24h | undefined> {
    if (fn.isEmulated || fn.environment === "GEN_1") {
      return undefined;
    }
    const serviceName = fn.cloudRunService || fn.shortName;
    if (!serviceName) {
      return undefined;
    }
    const cacheKey = `${connectionId}:${fn.name}`;
    if (!bypassCache) {
      const cached = this._usageCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < 60_000) {
        return cached.data;
      }
    }
    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    if (!conn || conn.isLocalJson || conn.isEmulator) {
      return undefined;
    }
    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) {
      return undefined;
    }
    const data = await fetchFunctionResourceUsage24h(connectionId, projectId, serviceName, fn.region);
    this._setBoundedCache(this._usageCache, cacheKey, { timestamp: Date.now(), data });
    return data;
  }

  /**
   * Patch compute, scaling, ingress, and runtime fields for a deployed Cloud Function,
   * polling the Long-Running Operation until the new revision rolls out (or Cloud Build finishes).
   */
  public async updateFunctionComputeConfig(
    connectionId: string,
    functionName: string,
    updates: CloudFunctionComputeUpdate
  ): Promise<CloudFunctionMetadata> {
    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    if (!conn || conn.isLocalJson || conn.isEmulator) {
      throw new Error("Compute & scaling updates are only supported for deployed Cloud Functions.");
    }
    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) {
      throw new Error("Project ID could not be resolved for this connection.");
    }

    const cleanName = functionName.replace(/^\/+/, "");
    const fnUrl = `https://cloudfunctions.googleapis.com/v2/${cleanName}`;

    const getRes = await fetchWithGcpFallback(connectionId, projectId, fnUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!getRes.res.ok) {
      const errText = await getRes.res.text().catch(() => getRes.res.statusText);
      throw new Error(`Failed to fetch current function config (${getRes.res.status}): ${errText.slice(0, 250)}`);
    }

    const currentRaw: any = await getRes.res.json();
    const isGen1 = currentRaw?.environment === "GEN_1";

    const serviceConfig: Record<string, unknown> = {};
    let buildConfig: Record<string, unknown> | undefined;
    const maskFields: string[] = [];

    if (updates.runtime !== undefined) {
      const rt = String(updates.runtime).trim();
      if (!rt) {
        throw new Error("Runtime value cannot be empty.");
      }
      if (rt !== currentRaw?.buildConfig?.runtime) {
        buildConfig = { runtime: rt };
        maskFields.push("buildConfig.runtime");
      }
    }

    if (updates.availableMemory !== undefined) {
      const mem = String(updates.availableMemory).trim();
      if (!mem) {
        throw new Error("Memory value cannot be empty.");
      }
      serviceConfig.availableMemory = mem;
      maskFields.push("serviceConfig.availableMemory");
    }

    if (updates.availableCpu !== undefined && !isGen1) {
      const cpu = String(updates.availableCpu).trim();
      serviceConfig.availableCpu = cpu;
      maskFields.push("serviceConfig.availableCpu");
    }

    if (updates.timeoutSeconds !== undefined) {
      const maxTimeout = isGen1 ? 540 : 3600;
      const t = Number(updates.timeoutSeconds);
      if (!Number.isInteger(t) || t < 1 || t > maxTimeout) {
        throw new Error(`Timeout must be an integer between 1 and ${maxTimeout} seconds.`);
      }
      serviceConfig.timeoutSeconds = t;
      maskFields.push("serviceConfig.timeoutSeconds");
    }

    if (updates.minInstanceCount !== undefined) {
      const minInst = Number(updates.minInstanceCount);
      if (!Number.isInteger(minInst) || minInst < 0) {
        throw new Error("Min instances must be an integer >= 0.");
      }
      serviceConfig.minInstanceCount = minInst;
      maskFields.push("serviceConfig.minInstanceCount");
    }

    if (updates.maxInstanceCount !== undefined) {
      const maxInst = Number(updates.maxInstanceCount);
      if (!Number.isInteger(maxInst) || maxInst < 0) {
        throw new Error("Max instances must be an integer >= 0 (0 = auto).");
      }
      if (
        maxInst > 0 &&
        updates.minInstanceCount !== undefined &&
        Number(updates.minInstanceCount) > maxInst
      ) {
        throw new Error("Min instances cannot exceed Max instances.");
      }
      serviceConfig.maxInstanceCount = maxInst;
      maskFields.push("serviceConfig.maxInstanceCount");
    }

    if (updates.maxInstanceRequestConcurrency !== undefined && !isGen1) {
      const conc = Number(updates.maxInstanceRequestConcurrency);
      if (!Number.isInteger(conc) || conc < 1 || conc > 1000) {
        throw new Error("Concurrency must be an integer between 1 and 1000.");
      }
      serviceConfig.maxInstanceRequestConcurrency = conc;
      maskFields.push("serviceConfig.maxInstanceRequestConcurrency");
    }

    if (updates.ingressSettings !== undefined) {
      const allowedIngress: CloudFunctionIngressSettings[] = [
        "ALLOW_ALL",
        "ALLOW_INTERNAL_ONLY",
        "ALLOW_INTERNAL_AND_GCLB",
      ];
      if (!allowedIngress.includes(updates.ingressSettings)) {
        throw new Error(`Invalid ingress setting '${updates.ingressSettings}'.`);
      }
      serviceConfig.ingressSettings = updates.ingressSettings;
      maskFields.push("serviceConfig.ingressSettings");
    }

    if (maskFields.length === 0) {
      throw new Error("No valid compute, scaling, or runtime fields were provided to update.");
    }

    const patchBody: Record<string, unknown> = {};
    if (Object.keys(serviceConfig).length > 0) {
      patchBody.serviceConfig = serviceConfig;
    }
    if (buildConfig) {
      patchBody.buildConfig = buildConfig;
    }

    const patchUrl = `${fnUrl}?updateMask=${encodeURIComponent(maskFields.join(","))}`;
    const patchRes = await fetchWithGcpFallback(connectionId, projectId, patchUrl, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(patchBody),
      signal: AbortSignal.timeout(15000),
    });

    if (!patchRes.res.ok) {
      const errText = await patchRes.res.text().catch(() => patchRes.res.statusText);
      throw new Error(`Failed to update compute & runtime (${patchRes.res.status}): ${errText.slice(0, 300)}`);
    }

    const op: any = await patchRes.res.json();
    if (op?.name && !op.done) {
      const pollTimeout = buildConfig ? 300_000 : 90_000;
      await this._pollOperation(connectionId, projectId, String(op.name), pollTimeout);
    }

    const refreshed = await fetchWithGcpFallback(connectionId, projectId, fnUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    this.clearCache(connectionId);
    if (refreshed.res.ok) {
      const freshRaw: any = await refreshed.res.json();
      return parseRawCloudFunction(freshRaw);
    }

    return parseRawCloudFunction({
      ...currentRaw,
      serviceConfig: {
        ...(currentRaw?.serviceConfig || {}),
        ...serviceConfig,
      },
      buildConfig: {
        ...(currentRaw?.buildConfig || {}),
        ...(buildConfig || {}),
      },
    });
  }

  public async invokeFunction(
    connectionId: string,
    fn: CloudFunctionMetadata,
    options: InvokeFunctionOptions
  ): Promise<InvokeFunctionResult> {
    const connMgr = ConnectionManager.getInstance();
    const projectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId)) || "";
    return invokeCloudFunctionRequest(connectionId, fn, options, async (connId, targetUrl) =>
      getAuthHeadersWithGcpFallback(connId, projectId, targetUrl)
    );
  }
}
