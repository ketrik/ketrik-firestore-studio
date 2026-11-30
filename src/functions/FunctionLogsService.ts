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
} from "./types";

const MAX_LOG_BUFFER = 1000;
const POLL_INTERVAL_MS = 2500;
const WATCH_AUTO_EXPIRE_MS = 5 * 60 * 1000;

interface ActiveTailSession {
  key: string;
  connectionId: string;
  targets: CloudFunctionMetadata[];
  lastTimestampIso: string;
  seenIds: Set<string>;
  timer: NodeJS.Timeout;
  inFlight: boolean;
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

  private _onDidReceiveLogs = new vscode.EventEmitter<{
    sessionKey: string;
    connectionId: string;
    entries: FunctionLogEntry[];
    permissionError?: PermissionErrorInfo;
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
  }

  public isListening(sessionKey: string): boolean {
    return this._sessions.has(sessionKey);
  }

  public getActiveListenerCount(): number {
    return this._sessions.size + this._watches.size;
  }

  public stopSession(sessionKey: string): void {
    const session = this._sessions.get(sessionKey);
    if (session) {
      clearInterval(session.timer);
      this._sessions.delete(sessionKey);
      this._updateStatusBar();
      this._onDidChangeListeners.fire();
    }
  }

  public stopAll(): void {
    for (const s of this._sessions.values()) {
      clearInterval(s.timer);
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
    this._buffer = [];
  }

  /**
   * Fetch recent Cloud Logging v2 entries for the given GEN_2 (and fallback GEN_1) functions.
   */
  public async fetchRecentLogs(
    connectionId: string,
    targets: CloudFunctionMetadata[],
    options: {
      limit?: number;
      sinceIso?: string;
      minSeverity?: FunctionLogSeverity;
    } = {}
  ): Promise<{ entries: FunctionLogEntry[]; permissionError?: PermissionErrorInfo }> {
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
            pageSize: Math.min(200, Math.max(10, options.limit || 80)),
          }),
          signal: AbortSignal.timeout(12000),
        }
      );

      if (!res.ok) {
        const text = await res.text().catch(() => res.statusText);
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
        throw new Error(`Cloud Logging API returned ${res.status}: ${text.slice(0, 250)}`);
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
        permissionError: {
          message: err?.message || String(err),
          gcloudCommand: "gcloud auth application-default login",
        },
      };
    }
  }

  /**
   * Start live polling/tailing for one or more Cloud Functions.
   */
  public async startListening(
    sessionKey: string,
    connectionId: string,
    targets: CloudFunctionMetadata[],
    options: { writeToOutputChannel?: boolean; showChannel?: boolean; initialLookbackMinutes?: number } = {}
  ): Promise<void> {
    this.stopSession(sessionKey);

    const lookbackMs = (options.initialLookbackMinutes ?? 15) * 60 * 1000;
    const sinceIso = new Date(Date.now() - lookbackMs).toISOString();

    if (options.writeToOutputChannel) {
      const ch = this.getOutputChannel();
      const names = targets.length > 0 ? targets.map((t) => t.shortName).join(", ") : "All v2 Functions";
      ch.appendLine(`\n[${new Date().toISOString()}] 📡 Listening to Cloud Function logs (${names})...`);
      if (options.showChannel) {
        ch.show(true);
      }
    }

    const session: ActiveTailSession = {
      key: sessionKey,
      connectionId,
      targets,
      lastTimestampIso: sinceIso,
      seenIds: new Set<string>(),
      inFlight: false,
      timer: setInterval(() => {
        void this._pollSession(session, Boolean(options.writeToOutputChannel));
      }, POLL_INTERVAL_MS),
    };
    session.timer.unref?.();
    this._sessions.set(sessionKey, session);
    this._updateStatusBar();
    this._onDidChangeListeners.fire();

    await this._pollSession(session, Boolean(options.writeToOutputChannel));
  }

  private async _pollSession(
    session: ActiveTailSession,
    writeToOutput: boolean
  ): Promise<void> {
    if (session.inFlight || !this._sessions.has(session.key)) {
      return;
    }
    session.inFlight = true;
    try {
      const { entries, permissionError } = await this.fetchRecentLogs(
        session.connectionId,
        session.targets,
        {
          limit: 80,
          sinceIso: session.lastTimestampIso,
        }
      );

      if (permissionError) {
        this._onDidReceiveLogs.fire({
          sessionKey: session.key,
          connectionId: session.connectionId,
          entries: [],
          permissionError,
        });
        if (writeToOutput) {
          this.getOutputChannel().appendLine(`⚠️ ${permissionError.message}`);
          this.getOutputChannel().appendLine(`   Run: ${permissionError.gcloudCommand}`);
        }
        this.stopSession(session.key);
        return;
      }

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
        this._appendToBuffer(freshEntries);
        if (writeToOutput) {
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
      }
    } finally {
      session.inFlight = false;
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
