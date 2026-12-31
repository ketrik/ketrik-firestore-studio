import * as vscode from "vscode";
import { AppHostingLogsService } from "../appHosting/AppHostingLogsService";
import { AppHostingService } from "../appHosting/AppHostingService";
import { ConnectionManager } from "../connections/ConnectionManager";
import ExplorerDataProvider from "../explorer/ExplorerDataProvider";
import { AppHostingBackendItem, AppHostingBranchItem } from "../explorer/items";
import { SnapshotSyncService } from "../services/SnapshotSyncService";
import { openAppHostingDashboard } from "../webview/openAppHostingDashboard";

async function resolveConnectionId(
  target?: any,
  actionLabel = "Firebase App Hosting"
): Promise<string | undefined> {
  if (typeof target === "string" && target.trim()) {
    return target.trim();
  }
  if (target && typeof target === "object") {
    if (typeof target.connectionId === "string" && target.connectionId) {
      return target.connectionId;
    }
    if (target.config && typeof target.config.id === "string") {
      return target.config.id;
    }
  }

  const activeEditor = vscode.window.activeTextEditor;
  if (activeEditor) {
    const uri = activeEditor.document.uri;
    if (uri.scheme === "ketrik-firestore-studio" && uri.authority) {
      return uri.authority;
    }
    const binding = SnapshotSyncService.getInstance().getBinding(uri);
    if (binding?.connectionId) {
      return binding.connectionId;
    }
  }

  const connections = ConnectionManager.getInstance()
    .getConnections()
    .filter((c) => !c.isLocalJson && !c.isEmulator);
  if (connections.length === 0) {
    vscode.window.showWarningMessage("No cloud Firestore connections configured for Firebase App Hosting.");
    return undefined;
  }
  if (connections.length === 1) {
    return connections[0].id;
  }
  const picked = await vscode.window.showQuickPick(
    connections.map((c) => ({
      label: c.name,
      description: c.projectId || c.id,
      connectionId: c.id,
    })),
    {
      title: `Select Connection (${actionLabel})`,
      placeHolder: "Choose target Firebase project connection",
    }
  );
  return picked?.connectionId;
}

export function registerAppHostingCommands(
  context: vscode.ExtensionContext,
  explorerDataProvider: ExplorerDataProvider
): void {
  const service = AppHostingService.getInstance();
  const logsService = AppHostingLogsService.getInstance();

  context.subscriptions.push(
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openAppHostingDashboard",
      async (target?: any) => {
        const connectionId = await resolveConnectionId(target, "Open App Hosting Dashboard");
        if (!connectionId) return;

        let focusBackendId: string | undefined;
        let focusTab: "overview" | "rollouts" | "domains" | "logs" | "metrics" | "env" | undefined;
        if (target instanceof AppHostingBackendItem) {
          focusBackendId = target.backend.backendId;
          focusTab = "overview";
        } else if (target && typeof target.focusBackendId === "string") {
          focusBackendId = target.focusBackendId;
          focusTab = target.focusTab || "overview";
        }

        await openAppHostingDashboard({
          connectionId,
          focusBackendId,
          focusTab,
        });
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.refreshAppHosting",
      async (target?: any) => {
        const connectionId = await resolveConnectionId(target, "Refresh App Hosting");
        if (!connectionId) return;
        explorerDataProvider.refreshAppHosting(
          connectionId,
          target instanceof AppHostingBranchItem ? target : undefined
        );
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openAppHostingUrl",
      async (target?: AppHostingBackendItem) => {
        if (!(target instanceof AppHostingBackendItem) || !target.backend.uri) {
          vscode.window.showWarningMessage("No live URL available for this App Hosting backend.");
          return;
        }
        const url = `https://${target.backend.uri.replace(/^https?:\/\//i, "")}`;
        await vscode.env.openExternal(vscode.Uri.parse(url));
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.streamAppHostingLogs",
      async (target?: AppHostingBackendItem) => {
        if (!(target instanceof AppHostingBackendItem)) {
          vscode.window.showWarningMessage("Select an App Hosting backend in the Explorer to stream logs.");
          return;
        }
        const b = target.backend;
        if (!b.runServiceId || !b.location) {
          await openAppHostingDashboard({
            connectionId: target.connectionId,
            focusBackendId: b.backendId,
            focusTab: "logs",
          });
          return;
        }
        await logsService.startListening(
          `tree:${target.connectionId}:${b.backendId}`,
          target.connectionId,
          b.backendId,
          b.runServiceId,
          b.location,
          { writeToOutputChannel: true }
        );
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openAppHostingYaml",
      async (target?: AppHostingBackendItem) => {
        if (target instanceof AppHostingBackendItem && target.backend.localYamlPath) {
          const doc = await vscode.workspace.openTextDocument(
            vscode.Uri.file(target.backend.localYamlPath)
          );
          await vscode.window.showTextDocument(doc);
          return;
        }
        const connectionId = await resolveConnectionId(target, "Open apphosting.yaml");
        if (!connectionId) return;
        const discovery = await service.listBackends(connectionId);
        if (discovery.localConfigs.length === 0) {
          vscode.window.showInformationMessage("No apphosting*.yaml files found in the open workspace.");
          return;
        }
        const picked =
          discovery.localConfigs.length === 1
            ? discovery.localConfigs[0]
            : await vscode.window.showQuickPick(
                discovery.localConfigs.map((c) => ({
                  label: c.fileName,
                  description: c.filePath,
                  config: c,
                })),
                { title: "Select apphosting.yaml" }
              ).then((p) => p?.config);
        if (picked) {
          const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(picked.filePath));
          await vscode.window.showTextDocument(doc);
        }
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openAppHostingConsole",
      async (target?: any) => {
        const connectionId = await resolveConnectionId(target, "Open App Hosting in Firebase Console");
        if (!connectionId) return;
        const connMgr = ConnectionManager.getInstance();
        const projectId = connMgr.getEffectiveProjectId(connMgr.getConnection(connectionId));
        if (!projectId) return;
        const backend =
          target instanceof AppHostingBackendItem ? target.backend : undefined;
        const url = backend?.backendId
          ? backend.location
            ? `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/apphosting/backends/${encodeURIComponent(backend.backendId)}/locations/${encodeURIComponent(backend.location)}/overview`
            : `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/apphosting/backends/${encodeURIComponent(backend.backendId)}`
          : `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/apphosting`;
        await vscode.env.openExternal(vscode.Uri.parse(url));
      }
    )
  );
}
