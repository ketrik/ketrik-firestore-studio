import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import { CloudFunctionsService } from "../functions/CloudFunctionsService";
import { FunctionLogsService } from "../functions/FunctionLogsService";
import { getFunctionsTableHtml } from "./functionsTable/functionsTableHtml";
import { CloudFunctionMetadata, FunctionLogSeverity } from "../functions/types";
import { pickAuthUser } from "../auth/authCommands";
import { SecretManagerService } from "../secrets/SecretManagerService";
import { copyWithSecurityWipe } from "../secrets/secretCommands";
import { openCollectionAsTable } from "./openCollectionAsTable";
import { openSecretsAsTable } from "./openSecretsAsTable";

export interface OpenFunctionsTableOptions {
  connectionId: string;
  initialFilter?: string;
  focusFunction?: string;
  focusTab?: "logs" | "runner" | "details";
  autoStartListening?: boolean;
}

const activeFunctionsPanels = new Map<string, vscode.WebviewPanel>();

/**
 * Open the Cloud Functions (2nd Gen / Emulator) Explorer, Live Log Listener & Runner webview.
 */
export async function openFunctionsAsTable(
  options: OpenFunctionsTableOptions
): Promise<void> {
  const { connectionId, initialFilter, focusFunction, focusTab, autoStartListening } = options;
  const connMgr = ConnectionManager.getInstance();
  const conn = connMgr.getConnection(connectionId);
  if (!conn) {
    vscode.window.showErrorMessage(`Connection '${connectionId}' not found.`);
    return;
  }

  const projectId = connMgr.getEffectiveProjectId(conn);

  const existing = activeFunctionsPanels.get(connectionId);
  if (existing) {
    existing.reveal(vscode.ViewColumn.One);
    const liveConn = connMgr.getConnection(connectionId);
    const displayConnName = liveConn?.name || conn.name;
    existing.title = focusFunction
      ? `⚡ ${focusFunction} — ${displayConnName}`
      : `Cloud Functions (v2): ${displayConnName}`;

    existing.webview.postMessage({
      type: "navigate",
      viewMode: focusFunction ? "focus" : "fleet",
      focusFunction,
      focusTab: focusTab || (focusFunction ? "details" : undefined),
      initialFilter,
    });

    if (autoStartListening) {
      const fnService = CloudFunctionsService.getInstance();
      const discovery = await fnService.listFunctions(connectionId, false);
      const targets = focusFunction
        ? [...discovery.functions, ...discovery.localOnlyFunctions].filter(
            (f) => f.shortName === focusFunction
          )
        : discovery.functions;
      await FunctionLogsService.getInstance().startListening(
        `webview:${connectionId}`,
        connectionId,
        targets,
        { writeToOutputChannel: true }
      );
      existing.webview.postMessage({
        type: "tailState",
        ...FunctionLogsService.getInstance().getSessionStatus(`webview:${connectionId}`),
      });
    }
    return;
  }

  const retainContextWhenHidden = vscode.workspace
    .getConfiguration("ketrik-firestore-studio")
    .get<boolean>("retainWebviewTabs", true);

  const initialTitle = focusFunction
    ? `⚡ ${focusFunction} — ${conn.name}`
    : `Cloud Functions (v2): ${conn.name}`;

  const panel = vscode.window.createWebviewPanel(
    "ketrikFunctionsTable",
    initialTitle,
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden,
    }
  );
  activeFunctionsPanels.set(connectionId, panel);

  let isDisposed = false;
  const sessionKey = `webview:${connectionId}`;
  const fnService = CloudFunctionsService.getInstance();
  const logsService = FunctionLogsService.getInstance();

  let currentDiscovery = {
    functions: [] as CloudFunctionMetadata[],
    localOnlyFunctions: [] as CloudFunctionMetadata[],
    permissionError: undefined as any,
    sourceDir: undefined as string | undefined,
  };

  const loadAndSend = async (bypassCache = false, initial = false) => {
    try {
      const res = await fnService.listFunctions(connectionId, bypassCache);
      currentDiscovery = {
        functions: res.functions,
        localOnlyFunctions: res.localOnlyFunctions,
        permissionError: res.permissionError,
        sourceDir: res.sourceDir,
      };
      if (isDisposed) return;

      const liveConn = connMgr.getConnection(connectionId);
      const liveProjectId = connMgr.getEffectiveProjectId(liveConn);
      panel.webview.postMessage({
        type: "init",
        functions: res.functions,
        localOnlyFunctions: res.localOnlyFunctions,
        permissionError: res.permissionError,
        isReadOnly: !!liveConn?.readOnly,
        environment: liveConn?.environment,
        isEmulator: !!liveConn?.isEmulator,
        projectId: liveProjectId,
        hasWorkspaceDir: Boolean(res.sourceDir),
        sourceDir: res.sourceDir,
        initialFilter: initial ? initialFilter : undefined,
        focusFunction: initial ? focusFunction : undefined,
        focusTab: initial ? focusTab : undefined,
      });

      // Fetch 24h Cloud Run Monitoring metrics asynchronously without blocking table paint
      if (res.functions.length > 0 && !liveConn?.isEmulator && !liveConn?.isLocalJson) {
        void fnService.getFunctionMetrics24h(connectionId, bypassCache).then((metricsResult) => {
          if (isDisposed) return;
          const serialized: Record<string, any> = {};
          for (const [k, v] of metricsResult.metrics.entries()) {
            serialized[k] = v;
          }
          panel.webview.postMessage({
            type: "metricsUpdated",
            metrics: serialized,
            status: metricsResult.status,
            errorMessage: metricsResult.errorMessage,
            gcloudCommand: metricsResult.gcloudCommand,
          });
        });

        // Enrich scheduled functions with Cloud Scheduler cron/timezone/status
        if (res.functions.some((f) => f.triggerKind === "schedule")) {
          void fnService
            .getScheduleInfo(connectionId, res.functions, bypassCache)
            .then((scheduleMap) => {
              if (isDisposed || scheduleMap.size === 0) return;
              const serialized: Record<string, any> = {};
              for (const [k, v] of scheduleMap.entries()) {
                serialized[k] = v;
              }
              panel.webview.postMessage({
                type: "schedulesUpdated",
                schedules: serialized,
              });
            });
        }
      }

      if (initial && autoStartListening) {
        const targets = focusFunction
          ? [...res.functions, ...res.localOnlyFunctions].filter(
              (f) => f.shortName === focusFunction
            )
          : res.functions;
        await logsService.startListening(sessionKey, connectionId, targets, {
          writeToOutputChannel: true,
        });
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "tailState",
            ...logsService.getSessionStatus(sessionKey),
          });
        }
      }
    } catch (err: any) {
      if (!isDisposed) {
        vscode.window.showErrorMessage(`Failed to load Cloud Functions: ${err?.message || err}`);
      }
    }
  };

  panel.webview.html = getFunctionsTableHtml({
    connName: conn.name,
    connectionId,
    projectId,
    databaseId: conn.databaseId,
    isEmulator: !!conn.isEmulator,
    isLocalJson: !!conn.isLocalJson,
  });

  let isFetchingHistoricalLogs = false;

  const logsSub = logsService.onDidReceiveLogs((ev) => {
    if (isDisposed || ev.connectionId !== connectionId) return;
    panel.webview.postMessage({
      type: "logsBatch",
      entries: ev.entries,
      permissionError: ev.permissionError,
      rateLimitError: ev.rateLimitError,
      errorMessage: ev.errorMessage,
      autoPausedReason: ev.autoPausedReason,
    });
  });

  const listenerStateSub = logsService.onDidChangeListeners(() => {
    if (isDisposed) return;
    panel.webview.postMessage({
      type: "tailState",
      ...logsService.getSessionStatus(sessionKey),
    });
  });

  const viewStateSub = panel.onDidChangeViewState((e) => {
    logsService.setSessionPaused(sessionKey, !e.webviewPanel.visible);
  });

  const connSub = connMgr.onDidChangeConnections(() => {
    if (isDisposed) return;
    const liveConn = connMgr.getConnection(connectionId);
    panel.webview.postMessage({
      type: "connectionState",
      isReadOnly: !!liveConn?.readOnly,
      environment: liveConn?.environment,
    });
  });

  const msgSub = panel.webview.onDidReceiveMessage(async (message) => {
    if (message.command === "ready") {
      await loadAndSend(false, true);
      return;
    }

    if (message.command === "refresh") {
      await loadAndSend(true, false);
      return;
    }

    if (message.command === "openOutputChannel") {
      logsService.showOutputChannel(false);
      return;
    }

    if (message.command === "setPanelTitle") {
      const liveConn = connMgr.getConnection(connectionId);
      const displayConnName = liveConn?.name || conn.name;
      panel.title = message.fnName
        ? `⚡ ${String(message.fnName)} — ${displayConnName}`
        : `Cloud Functions (v2): ${displayConnName}`;
      return;
    }

    if (message.command === "fetchHistoricalLogs") {
      if (isFetchingHistoricalLogs) {
        return;
      }
      isFetchingHistoricalLogs = true;
      try {
        const fnName = message.fnName;
        const all = [...currentDiscovery.functions, ...currentDiscovery.localOnlyFunctions];
        const targets =
          fnName && fnName !== "__all__"
            ? all.filter((f) => f.shortName === fnName)
            : currentDiscovery.functions;
        const lookbackMinutes = Math.max(5, Math.min(7 * 24 * 60, Number(message.lookbackMinutes) || 60));
        const sinceIso = new Date(Date.now() - lookbackMinutes * 60 * 1000).toISOString();
        const rawSev = String(message.minSeverity || "").toUpperCase();
        const minSeverity =
          rawSev && rawSev !== "ALL" ? (rawSev as FunctionLogSeverity) : undefined;
        const limit = Math.max(10, Math.min(200, Number(message.limit) || 120));

        const { entries, permissionError, rateLimitError, errorMessage } =
          await logsService.fetchRecentLogs(connectionId, targets, {
            limit,
            sinceIso,
            minSeverity,
          });
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "historicalLogsLoaded",
            entries,
            permissionError,
            rateLimitError,
            errorMessage,
            fnName,
            lookbackMinutes,
          });
        }
      } finally {
        isFetchingHistoricalLogs = false;
      }
      return;
    }

    if (message.command === "startListening") {
      const fnName = message.fnName;
      const all = [...currentDiscovery.functions, ...currentDiscovery.localOnlyFunctions];
      const targets =
        fnName && fnName !== "__all__"
          ? all.filter((f) => f.shortName === fnName)
          : currentDiscovery.functions;
      const initialLookbackMinutes = Number(message.lookbackMinutes) || 15;
      const rawSev = String(message.minSeverity || "").toUpperCase();
      const minSeverity =
        rawSev && rawSev !== "ALL" ? (rawSev as FunctionLogSeverity) : undefined;

      await logsService.startListening(sessionKey, connectionId, targets, {
        writeToOutputChannel: true,
        initialLookbackMinutes,
        minSeverity,
      });
      if (!isDisposed) {
        panel.webview.postMessage({
          type: "tailState",
          ...logsService.getSessionStatus(sessionKey),
        });
      }
      return;
    }

    if (message.command === "stopListening") {
      logsService.stopSession(sessionKey);
      if (!isDisposed) {
        panel.webview.postMessage({
          type: "tailState",
          ...logsService.getSessionStatus(sessionKey),
        });
      }
      return;
    }

    if (message.command === "clearLogs") {
      logsService.clearBuffer();
      return;
    }

    if (message.command === "exportLogs") {
      const entries = Array.isArray(message.entries) ? message.entries : [];
      const uri = await vscode.window.showSaveDialog({
        defaultUri: vscode.Uri.file(`functions-logs-${connectionId}.jsonl`),
        filters: { "JSON Lines": ["jsonl"], JSON: ["json"] },
      });
      if (uri) {
        const content = entries.map((e: any) => JSON.stringify(e)).join("\n");
        await vscode.workspace.fs.writeFile(uri, Buffer.from(content, "utf8"));
        vscode.window.showInformationMessage(`Exported ${entries.length} log entries.`);
      }
      return;
    }

    if (message.command === "copyText" && message.text) {
      await vscode.env.clipboard.writeText(String(message.text));
      vscode.window.showInformationMessage("Copied to clipboard.");
      return;
    }

    if (message.command === "openCollectionTable" && (message.documentPattern || message.collectionPath)) {
      const rawPattern = String(message.documentPattern || message.collectionPath || "").replace(/^\/+|\/+$/g, "");
      const segs = rawPattern.split("/").filter(Boolean);
      const colSegs = segs.length >= 2 && segs.length % 2 === 0 ? segs.slice(0, -1) : segs;
      const hasWildcardParent = colSegs.some((s) => /^\{.*\}$/.test(s) || s === "*");
      const leafCollectionId = colSegs[colSegs.length - 1] || rawPattern;

      if (hasWildcardParent || colSegs.length > 1) {
        await openCollectionAsTable(
          {
            connectionId,
            collectionId: leafCollectionId,
            isCollectionGroup: true,
          },
          true
        );
      } else {
        await openCollectionAsTable({
          connectionId,
          collectionId: leafCollectionId,
          collectionPath: leafCollectionId,
        });
      }
      return;
    }

    if (message.command === "inspectSecret" && message.secretId) {
      const secretId = String(message.secretId);
      const versionId = String(message.versionId || "latest");
      const choice = await vscode.window.showQuickPick(
        [
          { label: "$(eye) Reveal Secret Payload", description: `Fetch '${secretId}' (${versionId})`, action: "reveal" },
          { label: "$(copy) Copy Secret Payload", description: "Auto-clears clipboard in 20s", action: "copy" },
          { label: "$(table) Open Secrets Manager Table", description: "View all project secrets", action: "table" },
        ],
        { placeHolder: `Secret '${secretId}' (${versionId})` }
      );
      if (!choice) return;
      if (choice.action === "table") {
        await openSecretsAsTable(connectionId);
        return;
      }
      try {
        const payload = await SecretManagerService.getInstance().accessSecretPayload(
          connectionId,
          secretId,
          versionId
        );
        if (choice.action === "copy") {
          await copyWithSecurityWipe(payload, `Secret '${secretId}'`);
        } else {
          await vscode.window.showInformationMessage(
            `Secret: ${secretId} (${versionId})\n\nValue:\n${payload}`,
            { modal: true }
          );
        }
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to inspect secret '${secretId}': ${err?.message || err}`);
      }
      return;
    }

    if (message.command === "openSource" && message.fnName) {
      const fn = [...currentDiscovery.functions, ...currentDiscovery.localOnlyFunctions].find(
        (f) => f.shortName === message.fnName
      );
      if (!fn?.sourceLocation) {
        vscode.window.showWarningMessage(`No local workspace source match found for '${message.fnName}'.`);
        return;
      }
      const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fn.sourceLocation.filePath));
      const editor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
      const pos = new vscode.Position(Math.max(0, fn.sourceLocation.line - 1), 0);
      editor.selection = new vscode.Selection(pos, pos);
      editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
      return;
    }

    if (message.command === "openConsole" && message.fnName) {
      const fn = currentDiscovery.functions.find((f) => f.shortName === message.fnName);
      const liveProjectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
      if (fn && liveProjectId) {
        const url = `https://console.cloud.google.com/functions/details/${encodeURIComponent(fn.region)}/${encodeURIComponent(fn.shortName)}?project=${encodeURIComponent(liveProjectId)}`;
        void vscode.env.openExternal(vscode.Uri.parse(url));
      }
      return;
    }

    if (message.command === "pickAuthUser") {
      try {
        const picked = await pickAuthUser(connectionId);
        if (picked && !isDisposed) {
          panel.webview.postMessage({
            type: "authUserPicked",
            uid: picked.uid,
            label: `${picked.email || picked.displayName || picked.uid} (${picked.uid})`,
          });
        }
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to pick Auth user: ${err?.message || err}`);
      }
      return;
    }

    if (message.command === "loadLiveDocForRunner") {
      try {
        let docPath = String(message.docPath || "").trim();
        if (!docPath) {
          docPath =
            (await vscode.window.showInputBox({
              title: "Load Document into Event Simulator",
              prompt: "Enter Firestore document path (e.g. orders/order_123)",
              placeHolder: "collection/docId",
            })) || "";
        }
        if (!docPath) return;
        const firestore = await connMgr.getFirestore(connectionId);
        const snap = await firestore.doc(docPath).get();
        if (!snap.exists) {
          vscode.window.showWarningMessage(`Document '${docPath}' not found.`);
          return;
        }
        panel.webview.postMessage({
          type: "liveDocLoaded",
          docPath,
          jsonText: JSON.stringify(snap.data() || {}, null, 2),
        });
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to load document: ${err?.message || err}`);
      }
      return;
    }

    if (message.command === "runScheduledJob" && message.jobName) {
      const liveConn = connMgr.getConnection(connectionId);
      const fnName = String(message.fnName || "scheduled function");
      if (liveConn?.readOnly) {
        const errMsg = `Connection '${liveConn.name}' is Read-Only. Disable Read-Only mode to trigger scheduled jobs.`;
        vscode.window.showErrorMessage(errMsg);
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "scheduleRunResult",
            fnName,
            ok: false,
            status: 403,
            statusText: "Read-Only",
            bodyText: errMsg,
          });
        }
        return;
      }
      if (liveConn?.environment === "production") {
        const confirm = await vscode.window.showWarningMessage(
          `Trigger scheduled job for PRODUCTION function '${fnName}' now?`,
          { modal: true },
          "Run Now"
        );
        if (confirm !== "Run Now") {
          if (!isDisposed) {
            panel.webview.postMessage({
              type: "scheduleRunResult",
              fnName,
              ok: false,
              status: 0,
              statusText: "Cancelled",
              bodyText: "Execution cancelled by user.",
            });
          }
          return;
        }
      }

      try {
        const result = await fnService.runScheduledJob(connectionId, String(message.jobName));
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "scheduleRunResult",
            fnName,
            ...result,
          });
        }
        if (result.ok) {
          vscode.window.showInformationMessage(`Triggered Cloud Scheduler job for '${fnName}'.`);
        } else {
          vscode.window.showErrorMessage(
            `Failed to trigger '${fnName}': HTTP ${result.status} ${result.statusText}`
          );
        }
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        vscode.window.showErrorMessage(`Failed to trigger '${fnName}': ${errMsg}`);
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "scheduleRunResult",
            fnName,
            ok: false,
            status: 0,
            statusText: "Error",
            bodyText: errMsg,
          });
        }
      }
      return;
    }

    if (message.command === "updateEnvVars" && message.fnName && message.updates) {
      const fn = currentDiscovery.functions.find((f) => f.shortName === message.fnName);
      if (!fn) return;

      const liveConn = connMgr.getConnection(connectionId);
      if (liveConn?.readOnly) {
        const errMsg = `Connection '${liveConn.name}' is Read-Only. Disable Read-Only mode to modify environment variables.`;
        vscode.window.showErrorMessage(errMsg);
        if (!isDisposed) {
          panel.webview.postMessage({ type: "envVarsError", fnName: fn.shortName, error: errMsg });
        }
        return;
      }

      if (liveConn?.environment === "production") {
        const confirm = await vscode.window.showWarningMessage(
          `Update environment variables on PRODUCTION function '${fn.shortName}'?\n\nThis rolls out a new Cloud Run revision immediately (no rebuild). Remember to also update your deployment .env / CI config so the next deploy does not overwrite this change.`,
          { modal: true },
          "Update Env Vars"
        );
        if (confirm !== "Update Env Vars") {
          if (!isDisposed) {
            panel.webview.postMessage({
              type: "envVarsError",
              fnName: fn.shortName,
              error: "Update cancelled by user.",
            });
          }
          return;
        }
      }

      try {
        const updated = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: `Updating env vars for '${fn.shortName}' (rolling out Cloud Run revision)...`,
            cancellable: false,
          },
          () => fnService.updateFunctionEnvVars(connectionId, fn.name, message.updates)
        );
        fn.environmentVariables = updated.environmentVariables;
        fn.updateTime = updated.updateTime;

        if (!isDisposed) {
          panel.webview.postMessage({
            type: "envVarsUpdated",
            fnName: fn.shortName,
            environmentVariables: updated.environmentVariables || {},
            updateTime: updated.updateTime,
          });
        }
        vscode.window.showInformationMessage(
          `Updated env vars for '${fn.shortName}'. Reminder: update your deployment .env / CI config so the next deploy keeps these changes.`
        );
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        vscode.window.showErrorMessage(`Failed to update env vars: ${errMsg}`);
        if (!isDisposed) {
          panel.webview.postMessage({ type: "envVarsError", fnName: fn.shortName, error: errMsg });
        }
      }
      return;
    }

    if (message.command === "fetchResourceUsage" && message.fnName) {
      const fn = currentDiscovery.functions.find((f) => f.shortName === message.fnName);
      if (!fn) return;
      try {
        const usage = await fnService.getFunctionResourceUsage24h(connectionId, fn);
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "resourceUsageLoaded",
            fnName: fn.shortName,
            usage: usage || null,
          });
        }
      } catch {
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "resourceUsageLoaded",
            fnName: fn.shortName,
            usage: null,
          });
        }
      }
      return;
    }

    if (message.command === "updateComputeConfig" && message.fnName && message.updates) {
      const fn = currentDiscovery.functions.find((f) => f.shortName === message.fnName);
      if (!fn) return;

      const liveConn = connMgr.getConnection(connectionId);
      if (liveConn?.readOnly) {
        const errMsg = `Connection '${liveConn.name}' is Read-Only. Disable Read-Only mode to modify compute & runtime settings.`;
        vscode.window.showErrorMessage(errMsg);
        if (!isDisposed) {
          panel.webview.postMessage({ type: "computeConfigError", fnName: fn.shortName, error: errMsg });
        }
        return;
      }

      const isRuntimeChange = Boolean(
        message.updates.runtime && message.updates.runtime !== fn.runtime
      );

      if (liveConn?.environment === "production") {
        const prodDetail = isRuntimeChange
          ? `This includes a RUNTIME change (${fn.runtime || "?"} → ${message.updates.runtime}), which triggers a full Cloud Build (1–3 min). Remember to update engines.node / runtime in your source config too.`
          : `This rolls out a new Cloud Run revision immediately (no rebuild). Remember to also update your function source (setGlobalOptions / trigger options) so the next deploy does not overwrite this change.`;
        const confirm = await vscode.window.showWarningMessage(
          `Update compute & runtime on PRODUCTION function '${fn.shortName}'?\n\n${prodDetail}`,
          { modal: true },
          "Update Compute Config"
        );
        if (confirm !== "Update Compute Config") {
          if (!isDisposed) {
            panel.webview.postMessage({
              type: "computeConfigError",
              fnName: fn.shortName,
              error: "Update cancelled by user.",
            });
          }
          return;
        }
      }

      try {
        const progressTitle = isRuntimeChange
          ? `Rebuilding & rolling out '${fn.shortName}' with runtime '${message.updates.runtime}' (1–3 min)...`
          : `Updating compute & scaling for '${fn.shortName}' (rolling out Cloud Run revision)...`;
        const updated = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: progressTitle,
            cancellable: false,
          },
          () => fnService.updateFunctionComputeConfig(connectionId, fn.name, message.updates)
        );
        fn.runtime = updated.runtime;
        fn.availableMemory = updated.availableMemory;
        fn.availableCpu = updated.availableCpu;
        fn.timeoutSeconds = updated.timeoutSeconds;
        fn.minInstanceCount = updated.minInstanceCount;
        fn.maxInstanceCount = updated.maxInstanceCount;
        fn.maxInstanceRequestConcurrency = updated.maxInstanceRequestConcurrency;
        fn.ingressSettings = updated.ingressSettings;
        fn.updateTime = updated.updateTime;

        if (!isDisposed) {
          panel.webview.postMessage({
            type: "computeConfigUpdated",
            fnName: fn.shortName,
            updated: {
              runtime: updated.runtime,
              availableMemory: updated.availableMemory,
              availableCpu: updated.availableCpu,
              timeoutSeconds: updated.timeoutSeconds,
              minInstanceCount: updated.minInstanceCount,
              maxInstanceCount: updated.maxInstanceCount,
              maxInstanceRequestConcurrency: updated.maxInstanceRequestConcurrency,
              ingressSettings: updated.ingressSettings,
              updateTime: updated.updateTime,
            },
          });
        }
        vscode.window.showInformationMessage(
          isRuntimeChange
            ? `Updated runtime & compute for '${fn.shortName}'. Reminder: update engines.node / runtime and setGlobalOptions in source so the next deploy keeps these changes.`
            : `Updated compute & scaling for '${fn.shortName}'. Reminder: update your function source (setGlobalOptions / trigger options) so the next deploy keeps these changes.`
        );
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        vscode.window.showErrorMessage(`Failed to update compute & runtime: ${errMsg}`);
        if (!isDisposed) {
          panel.webview.postMessage({ type: "computeConfigError", fnName: fn.shortName, error: errMsg });
        }
      }
      return;
    }

    if (message.command === "invokeFunction" && message.fnName) {
      const fn = [...currentDiscovery.functions, ...currentDiscovery.localOnlyFunctions].find(
        (f) => f.shortName === message.fnName
      );
      if (!fn) return;

      const liveConn = connMgr.getConnection(connectionId);
      if (liveConn?.readOnly) {
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "invokeError",
            error: `Connection '${liveConn.name}' is in Read-Only mode. Function invocation is blocked.`,
          });
        }
        return;
      }

      if (liveConn?.environment === "production") {
        const confirm = await vscode.window.showWarningMessage(
          `Invoke PRODUCTION Cloud Function '${fn.shortName}' (${fn.region})?`,
          { modal: true },
          "Invoke Function"
        );
        if (confirm !== "Invoke Function") {
          if (!isDisposed) {
            panel.webview.postMessage({
              type: "invokeError",
              error: "Invocation cancelled by user.",
            });
          }
          return;
        }
      }

      try {
        const opts = message.options || {};
        let cloudEvent = opts.cloudEvent;
        if (cloudEvent) {
          let beforeData: any;
          let afterData: any;
          if (cloudEvent.beforeRaw && String(cloudEvent.beforeRaw).trim() && String(cloudEvent.beforeRaw).trim() !== "{}") {
            try {
              beforeData = JSON.parse(cloudEvent.beforeRaw);
            } catch (e: any) {
              throw new Error(`Invalid JSON in CloudEvent Before Data: ${e?.message || e}`);
            }
          }
          if (cloudEvent.afterRaw && String(cloudEvent.afterRaw).trim()) {
            try {
              afterData = JSON.parse(cloudEvent.afterRaw);
            } catch (e: any) {
              throw new Error(`Invalid JSON in CloudEvent After Data: ${e?.message || e}`);
            }
          }
          cloudEvent = {
            operation: cloudEvent.operation,
            docPath: cloudEvent.docPath,
            beforeData,
            afterData,
          };
        }
        const res = await fnService.invokeFunction(connectionId, fn, {
          method: opts.method || "POST",
          pathSuffix: opts.pathSuffix,
          headers: opts.headers,
          body: opts.body,
          isCallable: Boolean(opts.isCallable),
          authMode: opts.authMode,
          uid: opts.uid,
          customBearerToken: opts.customBearerToken ? String(opts.customBearerToken) : undefined,
          cloudEvent,
        });
        if (!isDisposed) {
          panel.webview.postMessage({ type: "invokeResult", ...res });
        }
      } catch (err: any) {
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "invokeError",
            error: err?.message || String(err),
          });
        }
      }
    }
  });

  panel.onDidDispose(() => {
    isDisposed = true;
    activeFunctionsPanels.delete(connectionId);
    logsService.stopSession(sessionKey);
    logsSub.dispose();
    listenerStateSub.dispose();
    viewStateSub.dispose();
    connSub.dispose();
    msgSub.dispose();
  });
}
