import * as vscode from "vscode";
import { AppHostingLogsService } from "../appHosting/AppHostingLogsService";
import { fetchAppHostingMetrics24h } from "../appHosting/appHostingMetrics";
import { AppHostingService } from "../appHosting/AppHostingService";
import { AppHostingBackend, AppHostingLogSeverity } from "../appHosting/types";
import { ConnectionManager } from "../connections/ConnectionManager";
import { confirmProductionAction } from "../utils/deleteUtils";
import { getAppHostingHtml } from "./appHosting/appHostingHtml";
import { openSecretsAsTable } from "./openSecretsAsTable";

export interface OpenAppHostingDashboardOptions {
  connectionId: string;
  focusBackendId?: string;
  focusTab?: "overview" | "rollouts" | "domains" | "logs" | "metrics" | "env";
}

const activeAppHostingPanels = new Map<string, vscode.WebviewPanel>();

/**
 * Open the Firebase App Hosting Explorer & Dashboard webview (Fleet Overview + Single-Backend Focus Mode).
 */
export async function openAppHostingDashboard(
  options: OpenAppHostingDashboardOptions
): Promise<void> {
  const { connectionId, focusBackendId, focusTab } = options;
  const connMgr = ConnectionManager.getInstance();
  const conn = connMgr.getConnection(connectionId);
  if (!conn) {
    vscode.window.showErrorMessage(`Connection '${connectionId}' not found.`);
    return;
  }

  const projectId = connMgr.getEffectiveProjectId(conn);
  const existing = activeAppHostingPanels.get(connectionId);
  if (existing) {
    existing.reveal(vscode.ViewColumn.One);
    const liveConn = connMgr.getConnection(connectionId);
    const displayName = liveConn?.name || conn.name;
    existing.title = focusBackendId
      ? `🚀 ${focusBackendId} — ${displayName}`
      : `App Hosting: ${displayName}`;
    existing.webview.postMessage({
      type: "navigate",
      focusBackendId,
      focusTab: focusTab || (focusBackendId ? "overview" : undefined),
    });
    return;
  }

  const retainContextWhenHidden = vscode.workspace
    .getConfiguration("ketrik-firestore-studio")
    .get<boolean>("retainWebviewTabs", true);

  const panel = vscode.window.createWebviewPanel(
    "ketrikAppHostingDashboard",
    focusBackendId ? `🚀 ${focusBackendId} — ${conn.name}` : `App Hosting: ${conn.name}`,
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden,
    }
  );
  activeAppHostingPanels.set(connectionId, panel);

  let isDisposed = false;
  const sessionKey = `appHostingWebview:${connectionId}`;
  const service = AppHostingService.getInstance();
  const logsService = AppHostingLogsService.getInstance();
  let currentBackends: AppHostingBackend[] = [];

  const loadAndSendFleet = async (forceRefresh = false, initial = false) => {
    try {
      const res = await service.listBackends(connectionId, forceRefresh);
      currentBackends = res.backends;
      if (isDisposed) return;

      const liveConn = connMgr.getConnection(connectionId);
      const liveProjectId = connMgr.getEffectiveProjectId(liveConn);
      panel.webview.postMessage({
        type: "init",
        backends: res.backends,
        localConfigs: res.localConfigs,
        permissionError: res.permissionError,
        isReadOnly: Boolean(liveConn?.readOnly),
        environment: liveConn?.environment,
        projectId: liveProjectId,
        focusBackendId: initial ? focusBackendId : undefined,
        focusTab: initial ? focusTab : undefined,
      });
    } catch (err: any) {
      if (!isDisposed) {
        vscode.window.showErrorMessage(`Failed to load Firebase App Hosting backends: ${err?.message || err}`);
      }
    }
  };

  const loadAndSendBackendDetails = async (backendId: string, bypassMetricsCache = false) => {
    const backend = currentBackends.find((b) => b.backendId === backendId);
    if (!backend) return;

    const details = await service.getBackendDetails(connectionId, backend);
    if (isDisposed) return;

    panel.webview.postMessage({
      type: "backendDetails",
      backendId,
      details,
    });

    if (backend.runServiceId && backend.location) {
      void fetchAppHostingMetrics24h(
        connectionId,
        backend.runServiceId,
        backend.location,
        bypassMetricsCache
      ).then((metricsResult) => {
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "metricsUpdated",
            backendId,
            metricsResult,
          });
        }
      });

      void logsService
        .fetchRuntimeLogs(connectionId, backend.runServiceId, backend.location, { limit: 80 })
        .then((logRes) => {
          if (!isDisposed) {
            panel.webview.postMessage({
              type: "logsLoaded",
              backendId,
              entries: logRes.entries,
              rateLimitUntilMs: logRes.rateLimitUntilMs,
              errorMessage: logRes.errorMessage,
            });
          }
        });
    }
  };

  panel.webview.html = getAppHostingHtml({
    connName: conn.name,
    connectionId,
    projectId,
  });

  const logSub = logsService.onDidReceiveLogs((evt) => {
    if (isDisposed || evt.sessionKey !== sessionKey) return;
    if (evt.entries.length > 0 || evt.rateLimitUntilMs || evt.errorMessage) {
      panel.webview.postMessage({
        type: "logsAppended",
        backendId: evt.backendId,
        entries: evt.entries,
        rateLimitUntilMs: evt.rateLimitUntilMs,
        errorMessage: evt.errorMessage,
      });
    }
    panel.webview.postMessage({
      type: "tailState",
      ...logsService.getSessionStatus(sessionKey),
    });
  });

  const connSub = connMgr.onDidChangeConnections(() => {
    if (!isDisposed) {
      void loadAndSendFleet(false, false);
    }
  });

  panel.webview.onDidReceiveMessage(async (message) => {
    if (!message || !message.command) return;

    if (message.command === "ready") {
      await loadAndSendFleet(false, true);
      return;
    }

    if (message.command === "refresh") {
      await loadAndSendFleet(true, false);
      if (message.backendId) {
        await loadAndSendBackendDetails(String(message.backendId), true);
      }
      return;
    }

    if (message.command === "selectBackend" && message.backendId) {
      logsService.stopSession(sessionKey);
      const bId = String(message.backendId);
      const liveConn = connMgr.getConnection(connectionId);
      panel.title = `🚀 ${bId} — ${liveConn?.name || conn.name}`;
      await loadAndSendBackendDetails(bId, false);
      return;
    }

    if (message.command === "refreshMetrics" && message.backendId) {
      const backend = currentBackends.find((b) => b.backendId === message.backendId);
      if (backend?.runServiceId && backend.location) {
        const metricsResult = await fetchAppHostingMetrics24h(
          connectionId,
          backend.runServiceId,
          backend.location,
          true
        );
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "metricsUpdated",
            backendId: backend.backendId,
            metricsResult,
          });
        }
      }
      return;
    }

    if (message.command === "loadLogs" && message.backendId) {
      const backend = currentBackends.find((b) => b.backendId === message.backendId);
      if (!backend?.runServiceId || !backend.location) return;
      const res = await logsService.fetchRuntimeLogs(
        connectionId,
        backend.runServiceId,
        backend.location,
        {
          limit: 100,
          minSeverity: message.minSeverity as AppHostingLogSeverity | undefined,
          bypassCache: true,
        }
      );
      if (!isDisposed) {
        panel.webview.postMessage({
          type: "logsLoaded",
          backendId: backend.backendId,
          entries: res.entries,
          rateLimitUntilMs: res.rateLimitUntilMs,
          errorMessage: res.errorMessage,
        });
      }
      return;
    }

    if (message.command === "startLogTail" && message.backendId) {
      const backend = currentBackends.find((b) => b.backendId === message.backendId);
      if (!backend?.runServiceId || !backend.location) {
        vscode.window.showWarningMessage("Cannot tail logs: underlying Cloud Run service ID is missing.");
        return;
      }
      await logsService.startListening(
        sessionKey,
        connectionId,
        backend.backendId,
        backend.runServiceId,
        backend.location,
        {
          minSeverity: message.minSeverity as AppHostingLogSeverity | undefined,
          writeToOutputChannel: true,
        }
      );
      if (!isDisposed) {
        panel.webview.postMessage({
          type: "tailState",
          ...logsService.getSessionStatus(sessionKey),
        });
      }
      return;
    }

    if (message.command === "stopLogTail") {
      logsService.stopSession(sessionKey);
      if (!isDisposed) {
        panel.webview.postMessage({
          type: "tailState",
          ...logsService.getSessionStatus(sessionKey),
        });
      }
      return;
    }

    if (message.command === "loadBuildLogs") {
      const res = await logsService.fetchBuildLogs(
        connectionId,
        message.buildLogsUri ? String(message.buildLogsUri) : undefined,
        message.buildImage ? String(message.buildImage) : undefined
      );
      if (!isDisposed) {
        panel.webview.postMessage({
          type: "buildLogsLoaded",
          entries: res.entries,
          errorMessage: res.errorMessage,
        });
      }
      return;
    }

    if (message.command === "rollbackToBuild" && message.backendId && message.buildResourceName) {
      const backend = currentBackends.find((b) => b.backendId === message.backendId);
      if (!backend) return;

      const liveConn = connMgr.getConnection(connectionId);
      if (liveConn?.readOnly) {
        vscode.window.showErrorMessage(
          `Connection '${liveConn.name}' is Read-Only. Disable Read-Only mode to trigger rollbacks.`
        );
        return;
      }

      const buildId = String(message.buildId || message.buildResourceName);
      if (liveConn?.environment === "production") {
        const ok = await confirmProductionAction({
          connectionId,
          actionLabel: "Rollback App Hosting Backend",
          targetSummary: `Backend '${backend.backendId}' → Build '${buildId}'`,
          expectedInput: backend.backendId,
          inputHint: `Type '${backend.backendId}' to confirm production rollback`,
        });
        if (!ok) return;
      } else {
        const confirm = await vscode.window.showWarningMessage(
          `Roll back App Hosting backend '${backend.backendId}' to build '${buildId}'?`,
          { modal: true },
          "Rollback Now"
        );
        if (confirm !== "Rollback Now") return;
      }

      try {
        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: `Rolling back '${backend.backendId}' to build '${buildId}'...`,
            cancellable: false,
          },
          () =>
            service.createRolloutForBuild(
              connectionId,
              backend.location,
              backend.backendId,
              String(message.buildResourceName)
            )
        );
        vscode.window.showInformationMessage(
          `Created rollback rollout for '${backend.backendId}' targeting build '${buildId}'.`
        );
        await loadAndSendFleet(true, false);
        await loadAndSendBackendDetails(backend.backendId, false);
      } catch (err: any) {
        vscode.window.showErrorMessage(`Rollback failed: ${err?.message || err}`);
      }
      return;
    }

    if (message.command === "saveEnvVars" && message.backendId && message.updates) {
      const backend = currentBackends.find((b) => b.backendId === message.backendId);
      if (!backend?.runServiceName) {
        vscode.window.showErrorMessage("Underlying Cloud Run service is unavailable for this backend.");
        return;
      }

      const liveConn = connMgr.getConnection(connectionId);
      if (liveConn?.readOnly) {
        const errMsg = `Connection '${liveConn.name}' is Read-Only. Disable Read-Only mode to edit environment variables.`;
        vscode.window.showErrorMessage(errMsg);
        if (!isDisposed) {
          panel.webview.postMessage({ type: "envVarsError", backendId: backend.backendId, error: errMsg });
        }
        return;
      }

      if (liveConn?.environment === "production") {
        const ok = await confirmProductionAction({
          connectionId,
          actionLabel: "Update App Hosting Env Vars",
          targetSummary: `Backend '${backend.backendId}' (${backend.runServiceId})`,
          expectedInput: backend.backendId,
          inputHint: `Type '${backend.backendId}' to update live Cloud Run env vars`,
        });
        if (!ok) {
          if (!isDisposed) {
            panel.webview.postMessage({
              type: "envVarsError",
              backendId: backend.backendId,
              error: "Update cancelled by user.",
            });
          }
          return;
        }
      }

      try {
        const updatedSpec = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: `Updating env vars on '${backend.backendId}' (Cloud Run revision)...`,
            cancellable: false,
          },
          () => service.updateRunServiceEnvVars(connectionId, backend.runServiceName!, message.updates)
        );
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "envVarsSaved",
            backendId: backend.backendId,
            runSpec: updatedSpec,
          });
        }
        vscode.window.showInformationMessage(
          `Updated env vars on '${backend.backendId}'. Remember to sync changes into apphosting.yaml so your next deploy keeps them.`
        );
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        vscode.window.showErrorMessage(`Failed to update env vars: ${errMsg}`);
        if (!isDisposed) {
          panel.webview.postMessage({
            type: "envVarsError",
            backendId: backend.backendId,
            error: errMsg,
          });
        }
      }
      return;
    }

    if (message.command === "openUrl" && message.url) {
      await vscode.env.openExternal(vscode.Uri.parse(String(message.url)));
      return;
    }

    if (message.command === "openYaml" && message.filePath) {
      const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(String(message.filePath)));
      await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
      return;
    }

    if (message.command === "openSecretManager") {
      await openSecretsAsTable(connectionId);
      return;
    }

    if (message.command === "openConsole") {
      const livePid = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
      const bId = message.backendId ? String(message.backendId) : undefined;
      const loc = message.location ? String(message.location) : undefined;
      const url = livePid
        ? bId
          ? loc
            ? `https://console.firebase.google.com/project/${encodeURIComponent(livePid)}/apphosting/backends/${encodeURIComponent(bId)}/locations/${encodeURIComponent(loc)}/overview`
            : `https://console.firebase.google.com/project/${encodeURIComponent(livePid)}/apphosting/backends/${encodeURIComponent(bId)}`
          : `https://console.firebase.google.com/project/${encodeURIComponent(livePid)}/apphosting`
        : "https://console.firebase.google.com/";
      await vscode.env.openExternal(vscode.Uri.parse(url));
      return;
    }

    if (message.command === "showOutput") {
      logsService.showOutputChannel(false);
      return;
    }

    if (message.command === "copyText" && message.text) {
      await vscode.env.clipboard.writeText(String(message.text));
      vscode.window.showInformationMessage("Copied command to clipboard.");
    }
  });

  panel.onDidDispose(() => {
    isDisposed = true;
    logsService.stopSession(sessionKey);
    logSub.dispose();
    connSub.dispose();
    activeAppHostingPanels.delete(connectionId);
  });
}
