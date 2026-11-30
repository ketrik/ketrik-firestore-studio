import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import { DatabaseConfigService } from "./DatabaseConfigService";
import { getDatabaseConfigHtml } from "./databaseConfigHtml";
import { IndexesService } from "../indexes/indexesService";
import { CloudFunctionsService } from "../functions/CloudFunctionsService";

// Registry of active database config webview panels keyed by connectionId
const activeConfigPanels = new Map<string, vscode.WebviewPanel>();

export async function openDatabaseConfiguration(target?: { connectionId?: string; id?: string; config?: { id?: string } } | string) {
  const connectionManager = ConnectionManager.getInstance();
  const connections = connectionManager.getConnections();

  if (connections.length === 0) {
    vscode.window.showWarningMessage("No Firestore connections configured. Add a connection first.");
    return;
  }

  let selectedConnectionId: string | undefined;

  if (typeof target === "string") {
    selectedConnectionId = target;
  } else if (target) {
    if (typeof target.connectionId === "string") {
      selectedConnectionId = target.connectionId;
    } else if (typeof target.id === "string") {
      selectedConnectionId = target.id;
    } else if (target.config && typeof target.config.id === "string") {
      selectedConnectionId = target.config.id;
    }
  }

  if (!selectedConnectionId) {
    if (connections.length === 1) {
      selectedConnectionId = connections[0].id;
    } else {
      const picks = connections.map((c) => ({
        label: c.name,
        description: c.projectId || (c.isEmulator ? "Emulator" : "Local JSON"),
        detail: `Database: ${c.databaseId || "(default)"}`,
        id: c.id,
      }));
      const picked = await vscode.window.showQuickPick(picks, {
        placeHolder: "Select a Firestore connection for Database Configuration & PITR",
      });
      if (!picked) return;
      selectedConnectionId = picked.id;
    }
  }

  const conn = connectionManager.getConnection(selectedConnectionId);
  if (!conn) {
    vscode.window.showErrorMessage(`Connection '${selectedConnectionId}' not found.`);
    return;
  }

  const existingPanel = activeConfigPanels.get(conn.id);
  if (existingPanel) {
    existingPanel.reveal(vscode.ViewColumn.One);
    return;
  }

  const loadIndexSummary = async () => {
    try {
      const idxSvc = IndexesService.getInstance();
      const [composites, overrides] = await Promise.all([
        idxSvc.listCompositeIndexes(conn.id).catch(() => []),
        idxSvc.listFieldOverrides(conn.id).catch(() => []),
      ]);
      return {
        compositeCount: composites.length,
        ttlPolicies: overrides
          .filter((o) => Boolean(o.ttlConfig))
          .map((o) => ({
            collectionGroup: o.collectionGroup,
            fieldPath: o.fieldPath,
            state: o.ttlConfig!.state,
          })),
      };
    } catch {
      return { compositeCount: 0, ttlPolicies: [] };
    }
  };

  const loadFunctionsSummary = async () => {
    try {
      const fnSvc = CloudFunctionsService.getInstance();
      const res = await fnSvc.listFunctions(conn.id).catch(() => ({ functions: [], localOnlyFunctions: [] }));
      const dbId = conn.databaseId || "(default)";
      return {
        totalFunctions: res.functions.length,
        v2Count: res.functions.filter((f) => f.environment !== "GEN_1").length,
        firestoreTriggerCount: res.functions.filter(
          (f) => f.triggerKind === "firestore" && ((f.firestoreTrigger?.database || "(default)") === dbId || f.firestoreTrigger?.database === "*")
        ).length,
      };
    } catch {
      return { totalFunctions: 0, v2Count: 0, firestoreTriggerCount: 0 };
    }
  };

  const configService = DatabaseConfigService.getInstance();
  let initialConfig;
  let currentIndexSummary = { compositeCount: 0, ttlPolicies: [] as Array<{ collectionGroup: string; fieldPath: string; state: string }> };
  let currentFnSummary = { totalFunctions: 0, v2Count: 0, firestoreTriggerCount: 0 };
  try {
    [initialConfig, currentIndexSummary, currentFnSummary] = await Promise.all([
      configService.getDatabaseConfig(conn.id),
      loadIndexSummary(),
      loadFunctionsSummary(),
    ]);
  } catch (err: any) {
    vscode.window.showErrorMessage(`Failed to load database configuration for ${conn.name}: ${err?.message || err}`);
    return;
  }

  const vsConfig = vscode.workspace.getConfiguration("ketrik-firestore-studio");
  const retainContextWhenHidden = vsConfig.get<boolean>("retainWebviewTabs", true);

  const panel = vscode.window.createWebviewPanel(
    "firestoreDatabaseConfig",
    `Database Config: ${conn.name}`,
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden,
    }
  );

  activeConfigPanels.set(conn.id, panel);
  panel.webview.html = getDatabaseConfigHtml(initialConfig, conn.name, currentIndexSummary, currentFnSummary);

  let messageSub: vscode.Disposable | undefined;

  panel.onDidDispose(() => {
    activeConfigPanels.delete(conn.id);
    messageSub?.dispose();
  });

  // Handle messages from the webview
  messageSub = panel.webview.onDidReceiveMessage(async (message) => {
    if (message.command === "refresh") {
      try {
        const [freshConfig, idxSummary, fnSummary] = await Promise.all([
          configService.getDatabaseConfig(conn.id, true),
          loadIndexSummary(),
          loadFunctionsSummary(),
        ]);
        currentIndexSummary = idxSummary;
        currentFnSummary = fnSummary;
        panel.webview.html = getDatabaseConfigHtml(freshConfig, conn.name, currentIndexSummary, currentFnSummary);
        vscode.window.showInformationMessage(`Refreshed database configuration for '${conn.name}'.`);
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to refresh database configuration: ${err?.message || err}`);
      }
    }

    if (message.command === "updateSetting") {
      if (!ConnectionManager.getInstance().ensureWritable(conn.id, "update database configuration")) {
        try {
          const fresh = await configService.getDatabaseConfig(conn.id, true);
          panel.webview.html = getDatabaseConfigHtml(fresh, conn.name, currentIndexSummary, currentFnSummary);
        } catch {}
        return;
      }
      const setting = message.setting;
      const value = message.value;
      try {
        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: `Updating ${setting} on '${conn.name}'...`,
            cancellable: false,
          },
          async () => {
            const updated = await configService.updateDatabaseConfig(conn.id, { [setting]: value });
            panel.webview.html = getDatabaseConfigHtml(updated, conn.name, currentIndexSummary, currentFnSummary);
          }
        );
        vscode.window.showInformationMessage(`Successfully updated ${setting} to ${value}.`);
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to update ${setting}: ${err?.message || err}`);
        // Reload previous config to reset UI toggles
        try {
          const fresh = await configService.getDatabaseConfig(conn.id);
          panel.webview.html = getDatabaseConfigHtml(fresh, conn.name, currentIndexSummary, currentFnSummary);
        } catch {}
      }
    }

    if (message.command === "copyText") {
      if (message.text) {
        await vscode.env.clipboard.writeText(message.text);
        vscode.window.showInformationMessage("Copied gcloud command to clipboard.");
      }
    }

    if (message.command === "openTimeTravel") {
      await vscode.commands.executeCommand("ketrik-firestore-studio.openTimeTravel", { connectionId: conn.id });
    }

    if (message.command === "openIndexesTable") {
      await vscode.commands.executeCommand("ketrik-firestore-studio.openIndexesAsTable", { connectionId: conn.id });
    }

    if (message.command === "openFunctionsTable") {
      await vscode.commands.executeCommand("ketrik-firestore-studio.openFunctionsAsTable", { connectionId: conn.id });
    }
  });
}

