import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import ExplorerDataProvider from "../explorer/ExplorerDataProvider";
import {
  IdentityPostureBranchItem,
  IdentityServiceAccountTreeItem,
} from "../explorer/items";
import { SnapshotSyncService } from "../services/SnapshotSyncService";
import { openIdentityPostureDashboard } from "../webview/openIdentityPostureDashboard";

async function resolveCloudConnectionId(
  target?: any,
  actionLabel = "Identity & Keyless Posture"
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
    vscode.window.showWarningMessage(
      "No cloud Firebase/GCP connections configured for Identity & Keyless Posture."
    );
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
      placeHolder: "Choose target GCP / Firebase project connection",
    }
  );
  return picked?.connectionId;
}

export function registerIdentityCommands(
  context: vscode.ExtensionContext,
  explorerDataProvider: ExplorerDataProvider
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openIdentityPostureDashboard",
      async (target?: any) => {
        const connectionId = await resolveCloudConnectionId(
          target,
          "Open Identity & Keyless Posture Dashboard"
        );
        if (!connectionId) return;

        let focusTab: "overview" | "accounts" | "services" | "blueprint" | undefined;
        let focusAccountEmail: string | undefined;
        let filterMode: string | undefined;

        if (target instanceof IdentityServiceAccountTreeItem) {
          focusTab = "accounts";
          focusAccountEmail = target.account.email;
        } else if (target && typeof target === "object") {
          if (
            target.focusTab === "overview" ||
            target.focusTab === "accounts" ||
            target.focusTab === "services" ||
            target.focusTab === "blueprint"
          ) {
            focusTab = target.focusTab;
          }
          if (typeof target.focusAccountEmail === "string") {
            focusAccountEmail = target.focusAccountEmail;
          }
          if (typeof target.filterMode === "string") {
            filterMode = target.filterMode;
          }
        }

        await openIdentityPostureDashboard({
          connectionId,
          focusTab,
          focusAccountEmail,
          filterMode,
        });
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.refreshIdentityPosture",
      async (target?: any) => {
        const connectionId = await resolveCloudConnectionId(
          target,
          "Refresh Identity & Keyless Posture"
        );
        if (!connectionId) return;
        explorerDataProvider.refreshIdentityPosture(
          connectionId,
          target instanceof IdentityPostureBranchItem ? target : undefined
        );
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openIamConsole",
      async (target?: any) => {
        const connectionId = await resolveCloudConnectionId(target, "Open IAM Console");
        if (!connectionId) return;
        const connMgr = ConnectionManager.getInstance();
        const conn = connMgr.getConnection(connectionId);
        const projectId = connMgr.getEffectiveProjectId(conn);
        if (!projectId) {
          vscode.window.showWarningMessage(
            "Unable to determine GCP Project ID for this connection."
          );
          return;
        }
        const url = `https://console.cloud.google.com/iam-admin/serviceaccounts?project=${encodeURIComponent(
          projectId
        )}`;
        await vscode.env.openExternal(vscode.Uri.parse(url));
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openServiceAccountKeysConsole",
      async (target?: IdentityServiceAccountTreeItem) => {
        if (!(target instanceof IdentityServiceAccountTreeItem)) {
          vscode.window.showWarningMessage(
            "Select a Service Account node to open its Keys page in GCP Console."
          );
          return;
        }
        await vscode.env.openExternal(vscode.Uri.parse(target.account.consoleKeysUrl));
      }
    )
  );
}
