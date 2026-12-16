import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import { DocumentFileSystemProvider } from "../editor/DocumentFileSystemProvider";
import { CloudFunctionsService } from "./CloudFunctionsService";
import { fetchWithGcpFallback } from "./gcpAuth";
import {
  buildLoggingFilter,
  formatLogOutputLine,
  parseCloudLogEntry,
  readEmulatorDebugLogs,
} from "./logParser";
import {
  CloudFunctionMetadata,
  FunctionLogEntry,
  FunctionLogSeverity,
  PermissionErrorInfo,
  RateLimitErrorInfo,
} from "./types";

const MAX_LOG_BUFFER = 1000;
const ACTIVE_POLL_INTERVAL_MS = 6000;
const IDLE_POLL_STEPS_MS = [6000, 10000, 15000, 20000];
const SESSION_AUTO_PAUSE_MS = 15 * 60 * 1000;
const FETCH_CACHE_TTL_MS = 4000;
const MAX_FETCH_CACHE = 20;
const WATCH_AUTO_EXPIRE_MS = 5 * 60 * 1000;

export interface FetchLogsResult {
  entries: FunctionLogEntry[];
  permissionError?: PermissionErrorInfo;
  rateLimitError?: RateLimitErrorInfo;
  errorMessage?: string;
}

interface ActiveTailSession {
  key: string;
  connectionId: string;
  targets: CloudFunctionMetadata[];
  lastTimestampIso: string;
  minSeverity?: FunctionLogSeverity;
  writeToOutput: boolean;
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

interface ActiveTriggerWatch {
  id: string;
  connectionId: string;
  docPath?: string;
  collectionPath?: string;
  tailSessionKey: string;
  unsubscribeSnapshot?: () => void;
  expireTimer: NodeJS.Timeout;
  matchedFunctions: CloudFunctionMetadata[];
}

/**
 * Real-time Cloud Functions (v2 Cloud Run + Emulator) log tailer and
 * dual Firestore onSnapshot <-> Cloud Function trigger watcher.
 */
export class FunctionLogsService implements vscode.Disposable {
  private static instance: FunctionLogsService;

  private _outputChannel: vscode.OutputChannel | null = null;
  private _statusBarItem: vscode.StatusBarItem | null = null;
  private _sessions = new Map<string, ActiveTailSession>();
  private _watches = new Map<string, ActiveTriggerWatch>();
  private _buffer: FunctionLogEntry[] = [];
  private _fetchCache = new Map<string, { timestamp: number; result: FetchLogsResult }>();
  private _fetchInFlight = new Map<string, Promise<FetchLogsResult>>();

  private _onDidReceiveLogs = new vscode.EventEmitter<{
    sessionKey: string;
    connectionId: string;
    entries: FunctionLogEntry[];
    permissionError?: PermissionErrorInfo;
    rateLimitError?: RateLimitErrorInfo;
    errorMessage?: string;
    autoPausedReason?: string;
  }>();
  public readonly onDidReceiveLogs = this._onDidReceiveLogs.event;

  private _onDidChangeListeners = new vscode.EventEmitter<void>();
  public readonly onDidChangeListeners = this._onDidChangeListeners.event;

  private constructor() {}

  public static getInstance(): FunctionLogsService {
    if (!FunctionLogsService.instance) {
      FunctionLogsService.instance = new FunctionLogsService();
    }
    return FunctionLogsService.instance;
  }

  private getOutputChannel(): vscode.OutputChannel {
    if (!this._outputChannel) {
      this._outputChannel = vscode.window.createOutputChannel(
        "Ketrik Firestore Studio: Function Logs"
      );
    }
    return this._outputChannel;
  }

  public showOutputChannel(preserveFocus = true): void {
    this.getOutputChannel().show(preserveFocus);
  }

  private _updateStatusBar(): void {
    const activeCount = this._sessions.size + this._watches.size;
    if (activeCount === 0) {
      this._statusBarItem?.hide();
      return;
    }
    if (!this._statusBarItem) {
      this._statusBarItem = vscode.window.createStatusBarItem(
        "ketrik-firestore-studio.functionListener",
        vscode.StatusBarAlignment.Right,
        98
      );
      this._statusBarItem.name = "Firestore Studio Function Listener";
      this._statusBarItem.command = "ketrik-firestore-studio.stopFunctionListeners";
    }
    const watchCount = this._watches.size;
    const tailCount = this._sessions.size;
    this._statusBarItem.text =
      watchCount > 0
        ? `$(radio-tower) Watching Triggers (${watchCount})`
        : `$(radio-tower) Listening Logs (${tailCount})`;
    this._statusBarItem.tooltip = `Active Function Log Tailers: ${tailCount}\nActive Document Trigger Watchers: ${watchCount}\nClick to stop all listeners`;
    this._statusBarItem.backgroundColor = new vscode.ThemeColor("statusBarItem.warningBackground");
    this._statusBarItem.show();
  }

  public getBufferedLogs(): FunctionLogEntry[] {
    return [...this._buffer];
  }

  public clearBuffer(): void {
    this._buffer = [];
    this._fetchCache.clear();
  }

  public isListening(sessionKey: string): boolean {
    return this._sessions.has(sessionKey);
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

  public setSessionPaused(sessionKey: string, paused: boolean): void {
    const session = this._sessions.get(sessionKey);
    if (!session || session.paused === paused) {
      return;
    }
    session.paused = paused;
    if (paused) {
      if (session.timer) {
        clearTimeout(session.timer);
        session.timer = null;
      }
      this._onDidChangeListeners.fire();
      return;
    }

    this._onDidChangeListeners.fire();
    if (!session.inFlight && !session.timer) {
      const cooldownRemaining = session.rateLimitUntilMs
        ? session.rateLimitUntilMs - Date.now()
        : 0;
      if (cooldownRemaining > 500) {
        this._scheduleNextPoll(session, cooldownRemaining);
      } else {
        void this._pollSession(session);
      }
    }
  }

  public getActiveListenerCount(): number {
    return this._sessions.size + this._watches.size;
  }

  public stopSession(sessionKey: string): void {
    const session = this._sessions.get(sessionKey);
    if (session) {
      if (session.timer) {
        clearTimeout(session.timer);
        session.timer = null;
      }
      clearTimeout(session.expireTimer);
      this._sessions.delete(sessionKey);
      this._updateStatusBar();
      this._onDidChangeListeners.fire();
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

    for (const w of this._watches.values()) {
      clearTimeout(w.expireTimer);
      try {
        w.unsubscribeSnapshot?.();
      } catch {}
    }
    this._watches.clear();

    this._updateStatusBar();
    this._onDidChangeListeners.fire();
  }

  public dispose(): void {
    this.stopAll();
    this._statusBarItem?.dispose();
    this._statusBarItem = null;
    this._outputChannel?.dispose();
    this._outputChannel = null;
    this._onDidReceiveLogs.dispose();
    this._onDidChangeListeners.dispose();
    this._fetchCache.clear();
    this._fetchInFlight.clear();
    this._buffer = [];
  }

  /**
   * Fetch recent Cloud Logging v2 entries for the given GEN_2 (and fallback GEN_1) functions.
   * Uses a short 4s cache + in-flight request coalescing to prevent duplicate quota hits.
   */
  public async fetchRecentLogs(
    connectionId: string,
    targets: CloudFunctionMetadata[],
    options: {
      limit?: number;
      sinceIso?: string;
      minSeverity?: FunctionLogSeverity;
    } = {}
  ): Promise<FetchLogsResult> {
    const connMgr = ConnectionManager.getInstance();
    const conn = connMgr.getConnection(connectionId);
    if (!conn || conn.isLocalJson) {
      return { entries: [] };
    }

    if (conn.isEmulator) {
      const entries = await readEmulatorDebugLogs(targets);
      return { entries };
    }

    const projectId = connMgr.getEffectiveProjectId(conn);
    if (!projectId) {
      return { entries: [] };
    }

    const filter = buildLoggingFilter(targets, options.sinceIso, options.minSeverity);
    const pageSize = Math.min(200, Math.max(10, options.limit || 80));
    const cacheKey = `${connectionId}|${filter}|${pageSize}`;

    const cached = this._fetchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < FETCH_CACHE_TTL_MS) {
      return cached.result;
    }

    const existing = this._fetchInFlight.get(cacheKey);
    if (existing) {
      return existing;
    }

    const promise = this._executeFetchRecentLogs(connectionId, projectId, targets, filter, pageSize)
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

  private async _executeFetchRecentLogs(
    connectionId: string,
    projectId: string,
    targets: CloudFunctionMetadata[],
    filter: string,
    pageSize: number
  ): Promise<FetchLogsResult> {
    try {
      const { res, usedUserAuth, hasUserAuth, clientEmail } = await fetchWithGcpFallback(
        connectionId,
        projectId,
        "https://logging.googleapis.com/v2/entries:list",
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

      if (!res.ok) {
        const text = await res.text().catch(() => res.statusText);
        if (
          res.status === 429 ||
          text.includes("RESOURCE_EXHAUSTED") ||
          text.includes("Quota exceeded")
        ) {
          const retryRaw = parseInt(res.headers.get("retry-after") || "", 10);
          const retryAfterSeconds = !isNaN(retryRaw)
            ? Math.min(120, Math.max(15, retryRaw))
            : 35;
          const isSharedGcloudQuota = text.includes("764086051850");
          const message = isSharedGcloudQuota
            ? `Cloud Logging hit Google's shared gcloud OAuth client quota (764086051850). Run 'gcloud auth application-default set-quota-project ${projectId}' to bill quota to '${projectId}'.`
            : "Cloud Logging read quota (60 req/min) temporarily exceeded. Cooling down before retrying.";
          return {
            entries: [],
            rateLimitError: {
              message,
              retryAfterSeconds,
            },
          };
        }

        if (res.status === 403 || res.status === 401 || text.includes("PERMISSION_DENIED")) {
          const message = usedUserAuth
            ? `Active default Google Cloud account lacks permission to read Cloud Logging entries in '${projectId}'.`
            : !hasUserAuth
              ? `Default Google Cloud credentials (ADC) are not configured, and fallback service account lacks 'roles/logging.viewer' in '${projectId}'.`
              : `Service account lacks permission to read Cloud Logging entries in '${projectId}'.`;
          const gcloudCommand = usedUserAuth
            ? `gcloud projects add-iam-policy-binding ${projectId} --member="user:$(gcloud config get-value account)" --role="roles/logging.viewer"`
            : !hasUserAuth
              ? "gcloud auth application-default login"
              : `gcloud projects add-iam-policy-binding ${projectId} --member="serviceAccount:${clientEmail || "<SERVICE_ACCOUNT_EMAIL>"}" --role="roles/logging.viewer"`;
          return {
            entries: [],
            permissionError: { message, gcloudCommand },
          };
        }

        return {
          entries: [],
          errorMessage: `Cloud Logging API returned ${res.status}: ${text.slice(0, 250)}`,
        };
      }

      const data: any = await res.json();
      const rawEntries: any[] = Array.isArray(data.entries) ? data.entries : [];
      const serviceToFnName = new Map<string, string>();
      for (const fn of targets) {
        if (fn.cloudRunService) {
          serviceToFnName.set(fn.cloudRunService, fn.shortName);
        }
      }

      const parsed = rawEntries
        .map((e) => parseCloudLogEntry(e, serviceToFnName))
        .reverse();

      return { entries: parsed };
    } catch (err: any) {
      return {
        entries: [],
        errorMessage: err?.message || String(err),
      };
    }
  }

  /**
   * Start adaptive live polling/tailing for one or more Cloud Functions.
   */
  public async startListening(
    sessionKey: string,
    connectionId: string,
    targets: CloudFunctionMetadata[],
    options: {
      writeToOutputChannel?: boolean;
      showChannel?: boolean;
      initialLookbackMinutes?: number;
      minSeverity?: FunctionLogSeverity;
    } = {}
  ): Promise<void> {
    this.stopSession(sessionKey);

    const lookbackMs = (options.initialLookbackMinutes ?? 15) * 60 * 1000;
    const sinceIso = new Date(Date.now() - lookbackMs).toISOString();
    const writeToOutput = Boolean(options.writeToOutputChannel);

    if (writeToOutput) {
      const ch = this.getOutputChannel();
      const names = targets.length > 0 ? targets.map((t) => t.shortName).join(", ") : "All v2 Functions";
      ch.appendLine(`\n[${new Date().toISOString()}] 📡 Listening to Cloud Function logs (${names})...`);
      if (options.showChannel) {
        ch.show(true);
      }
    }

    const expireTimer = setTimeout(() => {
      const active = this._sessions.get(sessionKey);
      if (active) {
        const reason = "Live log listener auto-stopped after 15 minutes to protect Cloud Logging quota.";
        if (active.writeToOutput) {
          this.getOutputChannel().appendLine(`[${new Date().toISOString()}] ⏱️ ${reason}`);
        }
        this._onDidReceiveLogs.fire({
          sessionKey: active.key,
          connectionId: active.connectionId,
          entries: [],
          autoPausedReason: reason,
        });
        this.stopSession(sessionKey);
      }
    }, SESSION_AUTO_PAUSE_MS);
    expireTimer.unref?.();

    const session: ActiveTailSession = {
      key: sessionKey,
      connectionId,
      targets,
      lastTimestampIso: sinceIso,
      minSeverity: options.minSeverity,
      writeToOutput,
      seenIds: new Set<string>(),
      timer: null,
      expireTimer,
      inFlight: false,
      paused: false,
      emptyPolls: 0,
      consecutiveRateLimits: 0,
      currentIntervalMs: ACTIVE_POLL_INTERVAL_MS,
    };

    this._sessions.set(sessionKey, session);
    this._updateStatusBar();
    this._onDidChangeListeners.fire();

    await this._pollSession(session);
  }

  private _scheduleNextPoll(session: ActiveTailSession, delayMs: number): void {
    if (!this._sessions.has(session.key) || session.paused) {
      return;
    }
    if (session.timer) {
      clearTimeout(session.timer);
    }
    session.timer = setTimeout(() => {
      session.timer = null;
      void this._pollSession(session);
    }, Math.max(1000, delayMs));
    session.timer.unref?.();
  }

  private async _pollSession(session: ActiveTailSession): Promise<void> {
    if (session.inFlight || session.paused || !this._sessions.has(session.key)) {
      return;
    }
    session.inFlight = true;
    let nextDelayMs = session.currentIntervalMs;

    try {
      const { entries, permissionError, rateLimitError, errorMessage } =
        await this.fetchRecentLogs(session.connectionId, session.targets, {
          limit: 80,
          sinceIso: session.lastTimestampIso,
          minSeverity: session.minSeverity,
        });

      if (!this._sessions.has(session.key)) {
        return;
      }

      if (permissionError) {
        this._onDidReceiveLogs.fire({
          sessionKey: session.key,
          connectionId: session.connectionId,
          entries: [],
          permissionError,
        });
        if (session.writeToOutput) {
          this.getOutputChannel().appendLine(`⚠️ ${permissionError.message}`);
          this.getOutputChannel().appendLine(`   Run: ${permissionError.gcloudCommand}`);
        }
        this.stopSession(session.key);
        return;
      }

      if (rateLimitError) {
        session.consecutiveRateLimits++;
        const backoffSec = Math.min(
          120,
          Math.max(rateLimitError.retryAfterSeconds, 30 * session.consecutiveRateLimits)
        );
        const adjustedRateLimit: RateLimitErrorInfo = {
          message: rateLimitError.message,
          retryAfterSeconds: backoffSec,
        };
        session.rateLimitUntilMs = Date.now() + backoffSec * 1000;
        session.currentIntervalMs = backoffSec * 1000;
        nextDelayMs = backoffSec * 1000;

        if (session.consecutiveRateLimits >= 3) {
          const autoPausedReason = "Paused after repeated Cloud Logging 429 rate limits";
          this._onDidReceiveLogs.fire({
            sessionKey: session.key,
            connectionId: session.connectionId,
            entries: [],
            rateLimitError: adjustedRateLimit,
            autoPausedReason,
          });
          if (session.writeToOutput) {
            this.getOutputChannel().appendLine(`⏱️ ${autoPausedReason}`);
          }
          this.stopSession(session.key);
          return;
        }

        this._onDidReceiveLogs.fire({
          sessionKey: session.key,
          connectionId: session.connectionId,
          entries: [],
          rateLimitError: adjustedRateLimit,
        });
        if (session.writeToOutput) {
          this.getOutputChannel().appendLine(
            `⏳ ${adjustedRateLimit.message} Retrying in ${backoffSec}s...`
          );
        }
        this._onDidChangeListeners.fire();
        return;
      }

      if (errorMessage) {
        session.emptyPolls++;
        const stepIdx = Math.min(session.emptyPolls, IDLE_POLL_STEPS_MS.length - 1);
        session.currentIntervalMs = IDLE_POLL_STEPS_MS[stepIdx];
        nextDelayMs = session.currentIntervalMs;
        this._onDidReceiveLogs.fire({
          sessionKey: session.key,
          connectionId: session.connectionId,
          entries: [],
          errorMessage,
        });
        this._onDidChangeListeners.fire();
        return;
      }

      session.consecutiveRateLimits = 0;
      session.rateLimitUntilMs = undefined;

      const freshEntries: FunctionLogEntry[] = [];
      for (const entry of entries) {
        if (session.seenIds.has(entry.insertId)) {
          continue;
        }
        session.seenIds.add(entry.insertId);
        if (session.seenIds.size > 2000) {
          const oldest = session.seenIds.values().next().value;
          if (oldest !== undefined) session.seenIds.delete(oldest);
        }
        freshEntries.push(entry);
        if (entry.timestamp > session.lastTimestampIso) {
          session.lastTimestampIso = entry.timestamp;
        }
      }

      if (freshEntries.length > 0) {
        session.emptyPolls = 0;
        session.currentIntervalMs = ACTIVE_POLL_INTERVAL_MS;
        nextDelayMs = ACTIVE_POLL_INTERVAL_MS;
        this._appendToBuffer(freshEntries);
        if (session.writeToOutput) {
          const ch = this.getOutputChannel();
          for (const e of freshEntries) {
            ch.appendLine(formatLogOutputLine(e));
          }
        }
        this._onDidReceiveLogs.fire({
          sessionKey: session.key,
          connectionId: session.connectionId,
          entries: freshEntries,
        });
      } else {
        session.emptyPolls++;
        const stepIdx = Math.min(session.emptyPolls, IDLE_POLL_STEPS_MS.length - 1);
        session.currentIntervalMs = IDLE_POLL_STEPS_MS[stepIdx];
        nextDelayMs = session.currentIntervalMs;
      }
      this._onDidChangeListeners.fire();
    } finally {
      session.inFlight = false;
      if (this._sessions.has(session.key) && !session.paused) {
        this._scheduleNextPoll(session, nextDelayMs);
      }
    }
  }

  /**
   * Dual Listener ("Edit Doc & Watch Trigger"):
   * Simultaneously tails live logs of matched Firestore trigger functions AND listens
   * to `onSnapshot` on the target document so mutations written back by the function reload live.
   */
  public async watchTriggersForPath(params: {
    connectionId: string;
    docPath?: string;
    collectionPath?: string;
    showOutputChannel?: boolean;
  }): Promise<{ matchedFunctions: CloudFunctionMetadata[]; watchId: string }> {
    const { connectionId, docPath, collectionPath, showOutputChannel = true } = params;
    const fnService = CloudFunctionsService.getInstance();
    await fnService.listFunctions(connectionId, false);

    const matchedFunctions = docPath
      ? fnService.getCachedTriggersForDocument(connectionId, docPath)
      : collectionPath
        ? fnService.getCachedTriggersForCollection(connectionId, collectionPath)
        : [];

    const targetLabel = docPath || collectionPath || "database";
    const watchId = `watch:${connectionId}:${targetLabel}`;
    const existing = this._watches.get(watchId);
    if (existing) {
      clearTimeout(existing.expireTimer);
      try {
        existing.unsubscribeSnapshot?.();
      } catch {}
      this._watches.delete(watchId);
    }

    const tailSessionKey = `watchTail:${connectionId}:${targetLabel}`;
    await this.startListening(tailSessionKey, connectionId, matchedFunctions, {
      writeToOutputChannel: true,
      showChannel: showOutputChannel,
      initialLookbackMinutes: 2,
    });

    const ch = this.getOutputChannel();
    ch.appendLine(
      `[Trigger Watch] Watching '${targetLabel}' (${matchedFunctions.length} matched trigger(s): ${
        matchedFunctions.map((f) => `${f.shortName} [${f.firestoreTrigger?.operation}]`).join(", ") || "all v2 functions"
      })`
    );

    let unsubscribeSnapshot: (() => void) | undefined;
    if (docPath) {
      try {
        const firestore = await ConnectionManager.getInstance().getFirestore(connectionId);
        let isInitial = true;
        unsubscribeSnapshot = firestore.doc(docPath).onSnapshot(
          (snap) => {
            if (isInitial) {
              isInitial = false;
              return;
            }
            const ts = new Date().toISOString();
            const status = snap.exists ? "updated by Firestore/Trigger" : "deleted";
            ch.appendLine(`[${ts}] 📄 Document '${docPath}' ${status} — refreshing Studio view`);
            DocumentFileSystemProvider.getInstance().invalidateAndNotify(connectionId, docPath);
          },
          (err) => {
            ch.appendLine(`[Trigger Watch] Snapshot error on '${docPath}': ${err.message}`);
          }
        );
      } catch {
        // Non-fatal if doc snapshot listener could not be attached
      }
    }

    const expireTimer = setTimeout(() => {
      const active = this._watches.get(watchId);
      if (active) {
        try {
          active.unsubscribeSnapshot?.();
        } catch {}
        this._watches.delete(watchId);
        this.stopSession(active.tailSessionKey);
        this.getOutputChannel().appendLine(
          `[${new Date().toISOString()}] ⏱️ Trigger watch for '${targetLabel}' auto-expired after 5 minutes.`
        );
        this._updateStatusBar();
        this._onDidChangeListeners.fire();
      }
    }, WATCH_AUTO_EXPIRE_MS);
    expireTimer.unref?.();

    this._watches.set(watchId, {
      id: watchId,
      connectionId,
      docPath,
      collectionPath,
      tailSessionKey,
      unsubscribeSnapshot,
      expireTimer,
      matchedFunctions,
    });

    this._updateStatusBar();
    this._onDidChangeListeners.fire();
    return { matchedFunctions, watchId };
  }

  private _appendToBuffer(entries: FunctionLogEntry[]): void {
    this._buffer.push(...entries);
    if (this._buffer.length > MAX_LOG_BUFFER) {
      this._buffer = this._buffer.slice(this._buffer.length - MAX_LOG_BUFFER);
    }
  }
}
