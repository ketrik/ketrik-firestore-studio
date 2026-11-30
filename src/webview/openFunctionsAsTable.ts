import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import { CloudFunctionsService } from "../functions/CloudFunctionsService";
import { FunctionLogsService } from "../functions/FunctionLogsService";
import { getFunctionsTableHtml } from "./functionsTable/functionsTableHtml";
import { CloudFunctionMetadata } from "../functions/types";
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

  const existing = activeFunctionsPanels.get(connectionId);
  if (existing) {
    existing.reveal(vscode.ViewColumn.One);
    if (focusFunction || initialFilter) {
      const fnService = CloudFunctionsService.getInstance();
      const discovery = await fnService.listFunctions(connectionId, false);
      existing.webview.postMessage({
        type: "init",
        functions: discovery.functions,
        localOnlyFunctions: discovery.localOnlyFunctions,
        permissionError: discovery.permissionError,
        isReadOnly: !!conn.readOnly,
        environment: conn.environment,
        initialFilter,
        focusFunction,
        focusTab,
      });
      if (autoStartListening) {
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
        existing.webview.postMessage({ type: "tailState", listening: true });
      }
    }
    return;
  }

  const retainContextWhenHidden = vscode.workspace
    .getConfiguration("ketrik-firestore-studio")
    .get<boolean>("retainWebviewTabs", true);

  const panel = vscode.window.createWebviewPanel(
    "ketrikFunctionsTable",
    `Cloud Functions (v2): ${conn.name}`,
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
  };

  const loadAndSend = async (bypassCache = false, initial = false) => {
    try {
      const res = await fnService.listFunctions(connectionId, bypassCache);
      currentDiscovery = {
        functions: res.functions,
        localOnlyFunctions: res.localOnlyFunctions,
        permissionError: res.permissionError,
      };
      if (isDisposed) return;

      const liveConn = connMgr.getConnection(connectionId);
      panel.webview.postMessage({
        type: "init",
        functions: res.functions,
        localOnlyFunctions: res.localOnlyFunctions,
        permissionError: res.permissionError,
        isReadOnly: !!liveConn?.readOnly,
        environment: liveConn?.environment,
        initialFilter: initial ? initialFilter : undefined,
        focusFunction: initial ? focusFunction : undefined,
        focusTab: initial ? focusTab : undefined,
      });

      // Fetch 24h Cloud Run Monitoring metrics asynchronously without blocking table paint
      if (res.functions.length > 0 && !liveConn?.isEmulator && !liveConn?.isLocalJson) {
        void fnService.getFunctionMetrics24h(connectionId).then((metricsMap) => {
          if (isDisposed || metricsMap.size === 0) return;
          const serialized: Record<string, any> = {};
          for (const [k, v] of metricsMap.entries()) {
            serialized[k] = v;
          }
          panel.webview.postMessage({ type: "metricsUpdated", metrics: serialized });
        });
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
          panel.webview.postMessage({ type: "tailState", listening: true });
        }
      }
    } catch (err: any) {
      if (!isDisposed) {
        vscode.window.showErrorMessage(`Failed to load Cloud Functions: ${err?.message || err}`);
      }
    }
  };

  panel.webview.html = getFunctionsTableHtml(conn.name, connectionId);

  const logsSub = logsService.onDidReceiveLogs((ev) => {
    if (isDisposed || ev.connectionId !== connectionId) return;
    panel.webview.postMessage({
      type: "logsBatch",
      entries: ev.entries,
      permissionError: ev.permissionError,
    });
  });

  const listenerStateSub = logsService.onDidChangeListeners(() => {
    if (isDisposed) return;
    panel.webview.postMessage({
      type: "tailState",
      listening: logsService.isListening(sessionKey),
    });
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

    if (message.command === "startListening") {
      const fnName = message.fnName;
      const all = [...currentDiscovery.functions, ...currentDiscovery.localOnlyFunctions];
      const targets =
        fnName && fnName !== "__all__"
          ? all.filter((f) => f.shortName === fnName)
          : currentDiscovery.functions;
      await logsService.startListening(sessionKey, connectionId, targets, {
        writeToOutputChannel: true,
      });
      if (!isDisposed) {
        panel.webview.postMessage({ type: "tailState", listening: true });
      }
      return;
    }

    if (message.command === "stopListening") {
      logsService.stopSession(sessionKey);
      if (!isDisposed) {
        panel.webview.postMessage({ type: "tailState", listening: false });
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
      const projectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
      if (fn && projectId) {
        const url = `https://console.cloud.google.com/functions/details/${encodeURIComponent(fn.region)}/${encodeURIComponent(fn.shortName)}?project=${encodeURIComponent(projectId)}`;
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

    if (message.command === "invokeFunction" && message.fnName) {
      const fn = [...currentDiscovery.functions, ...currentDiscovery.localOnlyFunctions].find(
        (f) => f.shortName === message.fnName
      );
      if (!fn) return;
      try {
        const opts = message.options || {};
        let cloudEvent = opts.cloudEvent;
        if (cloudEvent) {
          let beforeData: any;
          let afterData: any;
          try {
            if (cloudEvent.beforeRaw && cloudEvent.beforeRaw.trim() !== "{}") {
              beforeData = JSON.parse(cloudEvent.beforeRaw);
            }
          } catch {}
          try {
            if (cloudEvent.afterRaw) {
              afterData = JSON.parse(cloudEvent.afterRaw);
            }
          } catch {}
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
    connSub.dispose();
    msgSub.dispose();
  });
}
