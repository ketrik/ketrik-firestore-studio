import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import { fetchWithGcpFallback } from "../functions/gcpAuth";
import {
  AppHostingLogEntry,
  AppHostingLogSeverity,
  AppHostingPermissionError,
} from "./types";

const LOGS_ENDPOINT = "https://logging.googleapis.com/v2/entries:list";
const ACTIVE_POLL_INTERVAL_MS = 6000;
const IDLE_POLL_STEPS_MS = [6000, 10000, 15000, 20000];
const SESSION_AUTO_PAUSE_MS = 15 * 60 * 1000;
const FETCH_CACHE_TTL_MS = 4000;
const MAX_FETCH_CACHE = 20;

export interface FetchAppHostingLogsResult {
  entries: AppHostingLogEntry[];
  permissionError?: AppHostingPermissionError;
  rateLimitUntilMs?: number;
  errorMessage?: string;
}

interface ActiveTailSession {
  key: string;
  connectionId: string;
  backendId: string;
  runServiceId: string;
  location: string;
  minSeverity?: AppHostingLogSeverity;
  writeToOutput: boolean;
  lastTimestampIso: string;
  seenIds: Set<string>;
  timer: NodeJS.Timeout | null;
  expireTimer: NodeJS.Timeout;
  inFlight: boolean;
  paused: boolean;
  emptyPolls: number;
  consecutiveRateLimits: number;
  currentIntervalMs: number;
  rateLimitUntilMs?: number;
}

function parseLogSeverity(raw: unknown): AppHostingLogSeverity {
  const s = String(raw || "INFO").toUpperCase();
  const valid: AppHostingLogSeverity[] = [
    "DEFAULT",
    "DEBUG",
    "INFO",
    "NOTICE",
    "WARNING",
    "ERROR",
    "CRITICAL",
    "ALERT",
    "EMERGENCY",
  ];
  return (valid.includes(s as AppHostingLogSeverity) ? s : "INFO") as AppHostingLogSeverity;
}

function parseCloudLoggingEntry(raw: any): AppHostingLogEntry {
  const timestamp = String(raw?.timestamp || raw?.receiveTimestamp || new Date().toISOString());
  const severity = parseLogSeverity(raw?.severity);
  const insertId = String(raw?.insertId || `${timestamp}_${Math.random().toString(36).slice(2, 8)}`);

  let text = "";
  if (typeof raw?.textPayload === "string") {
    text = raw.textPayload;
  } else if (raw?.jsonPayload && typeof raw.jsonPayload === "object") {
    const jp = raw.jsonPayload;
    text =
      typeof jp.message === "string"
        ? jp.message
        : typeof jp.msg === "string"
          ? jp.msg
          : JSON.stringify(jp);
  } else if (raw?.protoPayload && typeof raw.protoPayload === "object") {
    text = raw.protoPayload.status?.message || JSON.stringify(raw.protoPayload);
  } else if (raw?.httpRequest) {
    text = `${raw.httpRequest.requestMethod || "HTTP"} ${raw.httpRequest.requestUrl || "/"} → ${
      raw.httpRequest.status || 200
    }`;
  }

  return {
    timestamp,
    severity,
    text: text.trim() || "(empty log entry)",
    insertId,
    trace: typeof raw?.trace === "string" ? raw.trace : undefined,
    revision: raw?.resource?.labels?.revision_name,
    httpRequest: raw?.httpRequest
      ? {
          requestMethod: raw.httpRequest.requestMethod,
          requestUrl: raw.httpRequest.requestUrl,
          status:
            typeof raw.httpRequest.status === "number" ? raw.httpRequest.status : undefined,
          latency: raw.httpRequest.latency,
        }
      : undefined,
  };
}

function extractBuildIdFromUriOrName(buildLogsUri?: string, buildImage?: string): string | undefined {
  if (buildLogsUri) {
    const match = /\/builds\/(?:details\/)?([0-9a-f-]{8,})/i.exec(buildLogsUri);
    if (match) return match[1];
  }
  if (buildImage) {
    const match = /([0-9a-f]{8}-[0-9a-f-]{27})/i.exec(buildImage);
    if (match) return match[1];
  }
  return undefined;
}

/**
 * Cloud Logging v2 reader & live tailer for Firebase App Hosting backends
 * (Cloud Run runtime logs + Cloud Build logs) with 429 rate-limit backoff.
 */
export class AppHostingLogsService implements vscode.Disposable {
  private static instance: AppHostingLogsService;

  private _outputChannel: vscode.OutputChannel | null = null;
  private _sessions = new Map<string, ActiveTailSession>();
  private _fetchCache = new Map<string, { timestamp: number; result: FetchAppHostingLogsResult }>();
  private _fetchInFlight = new Map<string, Promise<FetchAppHostingLogsResult>>();

  private _onDidReceiveLogs = new vscode.EventEmitter<{
    sessionKey: string;
    connectionId: string;
    backendId: string;
    entries: AppHostingLogEntry[];
    permissionError?: AppHostingPermissionError;
    rateLimitUntilMs?: number;
    errorMessage?: string;
    autoPausedReason?: string;
  }>();
  public readonly onDidReceiveLogs = this._onDidReceiveLogs.event;

  private constructor() {}

  public static getInstance(): AppHostingLogsService {
    if (!AppHostingLogsService.instance) {
      AppHostingLogsService.instance = new AppHostingLogsService();
    }
    return AppHostingLogsService.instance;
  }

  private getOutputChannel(): vscode.OutputChannel {
    if (!this._outputChannel) {
      this._outputChannel = vscode.window.createOutputChannel(
        "Ketrik Firestore Studio: App Hosting Logs"
      );
    }
    return this._outputChannel;
  }

  public showOutputChannel(preserveFocus = true): void {
    this.getOutputChannel().show(preserveFocus);
  }

  public getSessionStatus(sessionKey: string): {
    listening: boolean;
    paused: boolean;
    intervalMs: number;
    rateLimitUntilMs?: number;
  } {
    const session = this._sessions.get(sessionKey);
    if (!session) {
      return { listening: false, paused: false, intervalMs: ACTIVE_POLL_INTERVAL_MS };
    }
    return {
      listening: true,
      paused: session.paused,
      intervalMs: session.currentIntervalMs,
      rateLimitUntilMs: session.rateLimitUntilMs,
    };
  }

  public stopSession(sessionKey: string): void {
    const s = this._sessions.get(sessionKey);
    if (s) {
      if (s.timer) {
        clearTimeout(s.timer);
        s.timer = null;
      }
      clearTimeout(s.expireTimer);
      this._sessions.delete(sessionKey);
    }
  }

  public stopAll(): void {
    for (const s of this._sessions.values()) {
      if (s.timer) {
        clearTimeout(s.timer);
        s.timer = null;
      }
      clearTimeout(s.expireTimer);
    }
    this._sessions.clear();
  }

  public dispose(): void {
    this.stopAll();
    this._outputChannel?.dispose();
    this._outputChannel = null;
    this._onDidReceiveLogs.dispose();
    this._fetchCache.clear();
    this._fetchInFlight.clear();
  }

  public async fetchRuntimeLogs(
    connectionId: string,
    runServiceId: string,
    location: string,
    options: {
      limit?: number;
      sinceIso?: string;
      minSeverity?: AppHostingLogSeverity;
      bypassCache?: boolean;
    } = {}
  ): Promise<FetchAppHostingLogsResult> {
    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    if (!conn || conn.isLocalJson || conn.isEmulator) {
      return { entries: [] };
    }
    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId || !runServiceId || !location) {
      return { entries: [] };
    }

    const parts = [
      `resource.type="cloud_run_revision"`,
      `resource.labels.service_name="${runServiceId}"`,
      `resource.labels.location="${location}"`,
    ];
    if (options.sinceIso) {
      parts.push(`timestamp > "${options.sinceIso}"`);
    }
    if (options.minSeverity && options.minSeverity !== "DEFAULT") {
      parts.push(`severity >= ${options.minSeverity}`);
    }

    const filter = parts.join(" AND ");
    const pageSize = Math.min(200, Math.max(10, options.limit || 80));
    return this._queryLoggingApi(connectionId, projectId, filter, pageSize, options.bypassCache);
  }

  public async fetchBuildLogs(
    connectionId: string,
    buildLogsUri?: string,
    buildImage?: string
  ): Promise<FetchAppHostingLogsResult> {
    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    if (!conn || conn.isLocalJson || conn.isEmulator) {
      return { entries: [] };
    }
    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) return { entries: [] };

    const buildId = extractBuildIdFromUriOrName(buildLogsUri, buildImage);
    if (!buildId) {
      return {
        entries: [],
        errorMessage: "Could not resolve Cloud Build ID for this build. Use 'Open Build Logs' link in browser.",
      };
    }

    const filter = `resource.type="build" AND resource.labels.build_id="${buildId}"`;
    const res = await this._queryLoggingApi(connectionId, projectId, filter, 150, true);
    // Reverse build logs into chronological order
    return {
      ...res,
      entries: [...res.entries].reverse(),
    };
  }

  private async _queryLoggingApi(
    connectionId: string,
    projectId: string,
    filter: string,
    pageSize: number,
    bypassCache = false
  ): Promise<FetchAppHostingLogsResult> {
    const cacheKey = `${connectionId}|${filter}|${pageSize}`;
    if (!bypassCache) {
      const cached = this._fetchCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < FETCH_CACHE_TTL_MS) {
        return cached.result;
      }
    }

    const existing = this._fetchInFlight.get(cacheKey);
    if (existing) {
      return existing;
    }

    const promise = this._executeLoggingQuery(connectionId, projectId, filter, pageSize)
      .then((res) => {
        this._fetchCache.delete(cacheKey);
        while (this._fetchCache.size >= MAX_FETCH_CACHE) {
          const oldest = this._fetchCache.keys().next().value;
          if (oldest === undefined) break;
          this._fetchCache.delete(oldest);
        }
        this._fetchCache.set(cacheKey, { timestamp: Date.now(), result: res });
        this._fetchInFlight.delete(cacheKey);
        return res;
      })
      .catch((err) => {
        this._fetchInFlight.delete(cacheKey);
        return {
          entries: [],
          errorMessage: err?.message || String(err),
        };
      });

    this._fetchInFlight.set(cacheKey, promise);
    return promise;
  }

  private async _executeLoggingQuery(
    connectionId: string,
    projectId: string,
    filter: string,
    pageSize: number
  ): Promise<FetchAppHostingLogsResult> {
    const { res, usedUserAuth, hasUserAuth, clientEmail } = await fetchWithGcpFallback(
      connectionId,
      projectId,
      LOGS_ENDPOINT,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          resourceNames: [`projects/${projectId}`],
          filter,
          orderBy: "timestamp desc",
          pageSize,
        }),
        signal: AbortSignal.timeout(12000),
      }
    );

    if (res.status === 429) {
      const retryAfterSec = Number(res.headers.get("retry-after") || "30");
      const cooldownMs = Math.min(120_000, Math.max(15_000, (Number.isFinite(retryAfterSec) ? retryAfterSec : 30) * 1000));
      return {
        entries: [],
        rateLimitUntilMs: Date.now() + cooldownMs,
        errorMessage: "Cloud Logging API quota (429) reached — cooling down automatically.",
      };
    }

    if (!res.ok) {
      const rawBody = await res.text().catch(() => "");
      if (res.status === 401 || res.status === 403) {
        return {
          entries: [],
          permissionError: {
            status: "permission_denied",
            message: usedUserAuth
              ? `HTTP ${res.status}: Active account lacks 'roles/logging.viewer' in '${projectId}'.`
              : !hasUserAuth
                ? `HTTP ${res.status}: ADC missing and service account lacks 'roles/logging.viewer'.`
                : `HTTP ${res.status}: Service account (${clientEmail || "SA"}) lacks 'roles/logging.viewer'.`,
            gcloudCommand: usedUserAuth
              ? `gcloud projects add-iam-policy-binding ${projectId} --member="user:$(gcloud config get-value account)" --role="roles/logging.viewer"`
              : undefined,
          },
        };
      }
      return {
        entries: [],
        errorMessage: `Cloud Logging API returned HTTP ${res.status}: ${rawBody.slice(0, 220)}`,
      };
    }

    const data: any = await res.json();
    const rawEntries: any[] = Array.isArray(data?.entries) ? data.entries : [];
    const entries = rawEntries.map(parseCloudLoggingEntry);
    return { entries };
  }

  public async startListening(
    sessionKey: string,
    connectionId: string,
    backendId: string,
    runServiceId: string,
    location: string,
    options: {
      minSeverity?: AppHostingLogSeverity;
      writeToOutputChannel?: boolean;
    } = {}
  ): Promise<void> {
    this.stopSession(sessionKey);

    const expireTimer = setTimeout(() => {
      const s = this._sessions.get(sessionKey);
      if (s) {
        this.stopSession(sessionKey);
        this._onDidReceiveLogs.fire({
          sessionKey,
          connectionId,
          backendId,
          entries: [],
          autoPausedReason: "Log tailer auto-stopped after 15 minutes to protect quota.",
        });
      }
    }, SESSION_AUTO_PAUSE_MS);
    expireTimer.unref();

    const session: ActiveTailSession = {
      key: sessionKey,
      connectionId,
      backendId,
      runServiceId,
      location,
      minSeverity: options.minSeverity,
      writeToOutput: Boolean(options.writeToOutputChannel),
      lastTimestampIso: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      seenIds: new Set(),
      timer: null,
      expireTimer,
      inFlight: false,
      paused: false,
      emptyPolls: 0,
      consecutiveRateLimits: 0,
      currentIntervalMs: ACTIVE_POLL_INTERVAL_MS,
    };

    this._sessions.set(sessionKey, session);
    if (session.writeToOutput) {
      const ch = this.getOutputChannel();
      ch.appendLine(
        `[${new Date().toISOString()}] Started tailing App Hosting backend '${backendId}' (${location}/${runServiceId})...`
      );
      ch.show(true);
    }

    await this._pollSession(session);
  }

  private _scheduleNextPoll(session: ActiveTailSession, delayMs: number): void {
    if (!this._sessions.has(session.key) || session.paused) {
      return;
    }
    if (session.timer) {
      clearTimeout(session.timer);
    }
    session.currentIntervalMs = delayMs;
    session.timer = setTimeout(() => {
      session.timer = null;
      void this._pollSession(session);
    }, delayMs);
    session.timer.unref();
  }

  private async _pollSession(session: ActiveTailSession): Promise<void> {
    if (!this._sessions.has(session.key) || session.paused || session.inFlight) {
      return;
    }
    session.inFlight = true;
    try {
      const res = await this.fetchRuntimeLogs(
        session.connectionId,
        session.runServiceId,
        session.location,
        {
          limit: 60,
          sinceIso: session.lastTimestampIso,
          minSeverity: session.minSeverity,
          bypassCache: true,
        }
      );

      if (!this._sessions.has(session.key)) return;

      if (res.rateLimitUntilMs) {
        session.consecutiveRateLimits++;
        const backoff = Math.min(120_000, (res.rateLimitUntilMs - Date.now()) * session.consecutiveRateLimits);
        session.rateLimitUntilMs = Date.now() + Math.max(15_000, backoff);
        this._onDidReceiveLogs.fire({
          sessionKey: session.key,
          connectionId: session.connectionId,
          backendId: session.backendId,
          entries: [],
          rateLimitUntilMs: session.rateLimitUntilMs,
          errorMessage: res.errorMessage,
        });
        this._scheduleNextPoll(session, Math.max(15_000, backoff));
        return;
      }

      session.consecutiveRateLimits = 0;
      session.rateLimitUntilMs = undefined;

      const freshEntries: AppHostingLogEntry[] = [];
      for (const entry of [...res.entries].reverse()) {
        if (!session.seenIds.has(entry.insertId)) {
          session.seenIds.add(entry.insertId);
          freshEntries.push(entry);
          if (entry.timestamp > session.lastTimestampIso) {
            session.lastTimestampIso = entry.timestamp;
          }
        }
      }

      // Bound seenIds
      if (session.seenIds.size > 1000) {
        const arr = Array.from(session.seenIds);
        session.seenIds = new Set(arr.slice(arr.length - 500));
      }

      if (freshEntries.length > 0) {
        session.emptyPolls = 0;
        if (session.writeToOutput) {
          const ch = this.getOutputChannel();
          for (const e of freshEntries) {
            const httpPart = e.httpRequest
              ? ` [${e.httpRequest.requestMethod || "HTTP"} ${e.httpRequest.status ?? ""}]`
              : "";
            ch.appendLine(`[${e.timestamp}] [${e.severity}]${httpPart} ${e.text}`);
          }
        }
      } else {
        session.emptyPolls++;
      }

      this._onDidReceiveLogs.fire({
        sessionKey: session.key,
        connectionId: session.connectionId,
        backendId: session.backendId,
        entries: freshEntries,
        permissionError: res.permissionError,
        errorMessage: res.errorMessage,
      });

      const stepIdx = Math.min(IDLE_POLL_STEPS_MS.length - 1, session.emptyPolls);
      this._scheduleNextPoll(session, IDLE_POLL_STEPS_MS[stepIdx]);
    } finally {
      session.inFlight = false;
    }
  }
}
