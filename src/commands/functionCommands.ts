import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import ExplorerDataProvider from "../explorer/ExplorerDataProvider";
import {
  CloudFunctionGroupItem,
  CloudFunctionItem,
  CloudFunctionsBranchItem,
  CollectionItem,
  DocumentItem,
} from "../explorer/items";
import { CloudFunctionsService } from "../functions/CloudFunctionsService";
import { FunctionLogsService } from "../functions/FunctionLogsService";
import { DocumentFileSystemProvider } from "../editor/DocumentFileSystemProvider";
import { SnapshotSyncService } from "../services/SnapshotSyncService";
import { openFunctionsAsTable } from "../webview/openFunctionsAsTable";

async function resolveConnectionId(target?: any, actionLabel = "Cloud Functions"): Promise<string | undefined> {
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

  const connections = ConnectionManager.getInstance().getConnections();
  if (connections.length === 0) {
    vscode.window.showWarningMessage("No Firestore connections configured.");
    return undefined;
  }
  if (connections.length === 1) {
    return connections[0].id;
  }
  const picked = await vscode.window.showQuickPick(
    connections.map((c) => ({
      label: c.name,
      description: c.projectId || (c.isEmulator ? c.emulatorHost : c.localJsonPath) || c.id,
      connectionId: c.id,
    })),
    { title: `Select Connection (${actionLabel})`, placeHolder: "Choose target Firestore connection" }
  );
  return picked?.connectionId;
}

export function registerFunctionCommands(
  context: vscode.ExtensionContext,
  explorerDataProvider: ExplorerDataProvider
): void {
  const fnService = CloudFunctionsService.getInstance();
  const logsService = FunctionLogsService.getInstance();

  context.subscriptions.push(
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openFunctionsAsTable",
      async (target?: any) => {
        const connectionId = await resolveConnectionId(target, "Open Cloud Functions (v2)");
        if (!connectionId) return;

        let initialFilter: string | undefined;
        let focusFunction: string | undefined;
        if (target instanceof CollectionItem) {
          initialFilter = target.reference.path;
        } else if (target instanceof DocumentItem) {
          initialFilter = target.reference.parent?.id || target.reference.path;
        } else if (target instanceof CloudFunctionItem) {
          focusFunction = target.fn.shortName;
        } else if (target && typeof target.initialFilter === "string") {
          initialFilter = target.initialFilter;
        }

        await openFunctionsAsTable({
          connectionId,
          initialFilter,
          focusFunction,
          focusTab: focusFunction ? "details" : undefined,
        });
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.refreshFunctions",
      async (target?: any) => {
        const connectionId = await resolveConnectionId(target, "Refresh Cloud Functions");
        if (!connectionId) return;
        if (target instanceof CloudFunctionsBranchItem || target instanceof CloudFunctionItem || target instanceof CloudFunctionGroupItem) {
          await explorerDataProvider.refreshNodeWithFeedback(target);
        } else {
          explorerDataProvider.refreshFunctions(connectionId);
        }
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.inspectCloudFunction",
      async (target?: CloudFunctionItem) => {
        if (!(target instanceof CloudFunctionItem)) {
          await vscode.commands.executeCommand("ketrik-firestore-studio.openFunctionsAsTable", target);
          return;
        }
        await openFunctionsAsTable({
          connectionId: target.connectionId,
          focusFunction: target.fn.shortName,
          focusTab: "details",
        });
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.listenFunctionLogs",
      async (target?: any) => {
        const connectionId = await resolveConnectionId(target, "Listen to Cloud Function Logs");
        if (!connectionId) return;

        if (target instanceof CloudFunctionItem) {
          await openFunctionsAsTable({
            connectionId,
            focusFunction: target.fn.shortName,
            focusTab: "logs",
            autoStartListening: true,
          });
          return;
        }

        if (target instanceof CollectionItem) {
          await fnService.listFunctions(connectionId, false);
          const matched = fnService.getCachedTriggersForCollection(connectionId, target.reference.path);
          if (matched.length > 0) {
            await logsService.startListening(
              `collection:${connectionId}:${target.reference.path}`,
              connectionId,
              matched,
              { writeToOutputChannel: true, showChannel: true }
            );
            vscode.window.showInformationMessage(
              `📡 Listening to ${matched.length} Cloud Function trigger(s) for '${target.reference.path}'.`
            );
            return;
          }
        }

        await openFunctionsAsTable({
          connectionId,
          focusTab: "logs",
          autoStartListening: true,
        });
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.watchDocumentTriggers",
      async (target?: any) => {
        let connectionId: string | undefined;
        let docPath: string | undefined;
        let collectionPath: string | undefined;

        if (target instanceof DocumentItem) {
          connectionId = target.connectionId;
          docPath = target.reference.path;
        } else if (target instanceof CollectionItem) {
          connectionId = target.connectionId;
          collectionPath = target.reference.path;
        } else {
          const active = vscode.window.activeTextEditor;
          if (active) {
            const uri = active.document.uri;
            if (uri.scheme === "ketrik-firestore-studio") {
              const parsed = DocumentFileSystemProvider.getInstance().parseUri(uri);
              if (!parsed.isRules && parsed.docPath) {
                connectionId = parsed.connectionId;
                docPath = parsed.docPath;
              }
            } else {
              const binding = SnapshotSyncService.getInstance().getBinding(uri);
              if (binding) {
                connectionId = binding.connectionId;
                docPath = binding.docPath;
              }
            }
          }
        }

        if (!connectionId) {
          connectionId = await resolveConnectionId(target, "Watch Firestore Triggers");
        }
        if (!connectionId) return;

        const { matchedFunctions } = await logsService.watchTriggersForPath({
          connectionId,
          docPath,
          collectionPath,
          showOutputChannel: true,
        });

        const label = docPath || collectionPath || "database";
        if (matchedFunctions.length > 0) {
          vscode.window.showInformationMessage(
            `⚡ Watching ${matchedFunctions.length} Cloud Function trigger(s) on '${label}' (${matchedFunctions.map((f) => f.shortName).join(", ")}). Edit & save to watch live execution!`
          );
        } else {
          vscode.window.showInformationMessage(
            `📡 No specific Firestore triggers matched '${label}' — streaming all v2 function logs for this project.`
          );
        }
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.stopFunctionListeners",
      () => {
        const count = logsService.getActiveListenerCount();
        logsService.stopAll();
        vscode.window.showInformationMessage(
          count > 0
            ? `Stopped ${count} active Cloud Function listener(s).`
            : "No active Cloud Function listeners running."
        );
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.invokeCloudFunction",
      async (target?: CloudFunctionItem) => {
        const connectionId = await resolveConnectionId(target, "Test / Invoke Cloud Function");
        if (!connectionId) return;
        await openFunctionsAsTable({
          connectionId,
          focusFunction: target instanceof CloudFunctionItem ? target.fn.shortName : undefined,
          focusTab: "runner",
        });
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openFunctionSource",
      async (target?: CloudFunctionItem) => {
        if (!(target instanceof CloudFunctionItem) || !target.fn.sourceLocation) {
          vscode.window.showWarningMessage("No matching local workspace function handler found.");
          return;
        }
        const doc = await vscode.workspace.openTextDocument(
          vscode.Uri.file(target.fn.sourceLocation.filePath)
        );
        const editor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
        const pos = new vscode.Position(Math.max(0, target.fn.sourceLocation.line - 1), 0);
        editor.selection = new vscode.Selection(pos, pos);
        editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.copyFunctionUrl",
      async (target?: CloudFunctionItem) => {
        if (!(target instanceof CloudFunctionItem) || !target.fn.uri) {
          vscode.window.showWarningMessage("This Cloud Function does not expose an HTTP URL.");
          return;
        }
        await vscode.env.clipboard.writeText(target.fn.uri);
        vscode.window.showInformationMessage(`Copied URL for '${target.fn.shortName}' to clipboard.`);
      }
    ),

    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openFunctionInConsole",
      async (target?: CloudFunctionItem) => {
        if (!(target instanceof CloudFunctionItem)) return;
        const conn = ConnectionManager.getInstance().getConnection(target.connectionId);
        const projectId = ConnectionManager.getInstance().getEffectiveProjectId(conn);
        if (!projectId) {
          vscode.window.showWarningMessage("Project ID could not be resolved for this connection.");
          return;
        }
        const url = `https://console.cloud.google.com/functions/details/${encodeURIComponent(
          target.fn.region
        )}/${encodeURIComponent(target.fn.shortName)}?project=${encodeURIComponent(projectId)}`;
        await vscode.env.openExternal(vscode.Uri.parse(url));
      }
    )
  );
}
