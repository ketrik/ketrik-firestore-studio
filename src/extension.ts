import * as vscode from "vscode";
import copyPath from "./commands/copyPath";
import init from "./commands/init";
import orderBy from "./commands/orderBy";
import openPath from "./commands/openPath";
import openServiceAccountSettings from "./commands/openServiceAccountSettings";
import {
  addConnectionCommand,
  editConnectionCommand,
  deleteConnectionCommand,
  testConnectionCommand,
  toggleConnectionReadOnlyCommand,
} from "./commands/connectionCommands";
import {
  jumpToDocumentCommand,
  createDocumentCommand,
  deleteDocumentCommand,
  deleteMultipleDocumentsCommand,
  duplicateDocumentCommand,
  copyDocumentCommand,
  copyDocumentIdCommand,
  renameDocumentCommand,
  selectDocumentForCompareCommand,
  compareDocumentWithSelectedCommand,
  compareDocumentWithInstanceCommand,
  openInConsoleCommand,
  pasteDocumentCommand,
  copyDocumentJsonCommand,
  filterCollectionCommand,
  clearCollectionFilterCommand,
  openDocumentAsTableCommand,
} from "./commands/documentCommands";
import {
  openFieldCommand,
  renameFieldCommand,
  deleteFieldCommand,
  deleteMultipleFieldsCommand,
  addFieldCommand,
  addNestedPropertyCommand,
  copyFieldJsonCommand,
  duplicateFieldCommand,
  editArrayItemCommand,
  addArrayItemCommand,
  duplicateArrayItemCommand,
  deleteArrayItemCommand,
} from "./commands/fieldCommands";
import {
  openCollectionAsTableCommand,
  queryCollectionGroupCommand,
  addCollectionCommand,
  openDataGraphCommand,
  deleteCollectionCommand,
  deleteMultipleCollectionsCommand,
  countCollectionDocumentsCommand,
  openCollectionLiveWatchCommand,
} from "./commands/collectionCommands";
import {
  explodeFieldCommand,
  consolidateCollectionCommand,
} from "./commands/migrationCommands";
import { transformCollectionFieldCommand } from "./transformation/transformCommands";
import {
  purgeFieldTombstonesCommand,
  purgeCollectionTombstonesCommand,
} from "./commands/tombstoneCommands";
import {
  openRulesCommand,
  diffRulesCommand,
  deployRulesCommand,
} from "./rules/rulesCommands";
import {
  editAuthUserClaimsCommand,
  createAuthUserProfileCommand,
  openAuthUserProfileCommand,
  manageAuthUsersCommand,
  deleteAuthUserCommand,
  executeBulkDeleteAuthUsersFlow,
  resetAuthUserPasswordCommand,
  cloneAuthUserCommand,
  mintCustomTokenCommand,
  revokeUserSessionsCommand,
  createAuthUserCommand,
  inspectProjectAuthConfigCommand,
  generateEmailVerificationLinkCommand,
  generateSignInWithEmailLinkCommand,
  viewUserMfaCommand,
  importAuthUsersWizardCommand,
} from "./auth/authCommands";
import { generateSchemaCommand, copySchemaCommand } from "./commands/schemaCommands";
import { openSchemaAnalyzer } from "./schema/openSchemaAnalyzer";
import { generateSyntheticDataCommand } from "./commands/syntheticDataCommands";
import { registerIndexCommands } from "./commands/indexCommands";
import { registerStorageCommands } from "./storage/storageCommands";
import { registerSecretCommands } from "./secrets/secretCommands";
import { registerFunctionCommands } from "./commands/functionCommands";
import { CloudFunctionsService } from "./functions/CloudFunctionsService";
import { FunctionLogsService } from "./functions/FunctionLogsService";
import { registerAppHostingCommands } from "./commands/appHostingCommands";
import { AppHostingService } from "./appHosting/AppHostingService";
import { AppHostingLogsService } from "./appHosting/AppHostingLogsService";
import { registerIdentityCommands } from "./commands/identityCommands";
import { IdentityPostureService } from "./identity/IdentityPostureService";
import { exportCollectionCommand, importCollectionCommand } from "./commands/importExportCommands";

import { convertDashboardFormatCommand } from "./commands/dashboardCommands";
import {
  pushLocalCollectionToFirestoreCommand,
  snapshotFirestoreToLocalJsonCommand,
  pushLocalDocumentToFirestoreCommand,
  snapshotDocumentToLocalJsonCommand,
} from "./commands/localSyncCommands";
import {
  openAiScratchpadCommand,
  unpackDocumentFieldsCommand,
  snapshotToWorkspaceCommand,
  diffSnapshotWithFirestoreCommand,
  pushSnapshotToFirestoreCommand,
  pullSnapshotFromFirestoreCommand,
  bindFileToFirestoreCommand,
  unbindFileFromFirestoreCommand,
  snapshotActionsMenuCommand,
  cleanScratchpadsCommand,
} from "./commands/snapshotSyncCommands";
import { SnapshotSyncService } from "./services/SnapshotSyncService";
import { DocumentClipboard } from "./services/DocumentClipboard";
import { DocumentCompareService } from "./services/DocumentCompareService";
import { isDryDashboard, isRuntimeDashboard } from "./services/dashboardTranspiler";
import { copyCollectionToInstanceCommand } from "./commands/copyCollectionCommand";
import { copyMultipleCollectionsCommand } from "./commands/copyMultipleCollectionsCommand";
import { copyDocumentToInstanceCommand } from "./commands/copyDocumentToInstanceCommand";
import {
  startEmulatorCommand,
  stopEmulatorCommand,
  restartEmulatorCommand,
  openEmulatorUiCommand,
  discoverEmulatorsCommand,
  emulatorStatusMenuCommand,
} from "./commands/emulatorCommands";
import { EmulatorService } from "./emulator/EmulatorService";
import { RulesService } from "./rules/RulesService";
import { scheme } from "./constants";
import { DocumentFileSystemProvider } from "./editor/DocumentFileSystemProvider";
import ExplorerDataProvider from "./explorer/ExplorerDataProvider";
import {
  AuthUserItem,
  CollectionItem,
  CompositeIndexItem,
  ConnectionTreeItem,
  DocumentFieldItem,
  DocumentItem,
  Item,
} from "./explorer/items";
import { openFieldAsTable } from "./webview/openFieldAsTable";
import { openAuthUsersAsTable } from "./webview/openAuthUsersAsTable";
import { ConnectionManager } from "./connections/ConnectionManager";
import { TemplateService } from "./services/TemplateService";
import { TimestampInlayHintsProvider, TimestampHoverProvider, createTimestampDocumentCloseListener } from "./editor/TimestampEditorDecorations";
import { DocumentSizeStatusBarController } from "./editor/DocumentSizeStatusBarController";
import { openCostSimulator } from "./webview/openCostSimulator";
import { openOverviewDashboard } from "./webview/openOverviewDashboard";
import { OverviewService } from "./analytics/overviewService";
import { CostStatusBarController } from "./cost/CostStatusBarController";
import { CostService } from "./cost/costService";
import { SecretStorageService } from "./secrets/SecretStorageService";
import { SecretManagerService } from "./secrets/SecretManagerService";
import { openDatabaseConfiguration } from "./databaseConfig/openDatabaseConfiguration";
import {
  openTimeTravelCommand,
  restoreDocumentFromHistoryCommand,
  compareDocumentWithLiveCommand,
} from "./pitr/pitrCommands";

export async function activate(context: vscode.ExtensionContext) {
  // Initialize SecretStorageService for secure OS Keychain credential management
  SecretStorageService.getInstance().init(context);
  // Initialize ConnectionManager singleton
  const connectionManager = ConnectionManager.getInstance();
  context.subscriptions.push(connectionManager);

  // Initialize and register DocumentFileSystemProvider IMMEDIATELY and synchronously
  // so that restored ketrik-firestore-studio:// editor tabs on IDE reopen never race with async startup tasks.
  const documentFileSystemProvider = DocumentFileSystemProvider.getInstance();
  documentFileSystemProvider.setContext(context);
  context.subscriptions.push(documentFileSystemProvider);
  context.subscriptions.push(
    vscode.workspace.registerFileSystemProvider(
      scheme,
      documentFileSystemProvider,
      { isCaseSensitive: true }
    )
  );

  // Initialize RulesService singleton to watch firestore.rules
  const rulesService = RulesService.getInstance();
  rulesService.setContext(context);
  context.subscriptions.push(rulesService);

  // Initialize SnapshotSyncService singleton early so virtual tab restoration can resolve workspace mirrors
  const snapshotSyncService = SnapshotSyncService.getInstance();
  context.subscriptions.push(snapshotSyncService);

  const explorerDataProvider = new ExplorerDataProvider();
  context.subscriptions.push(explorerDataProvider);

  // Initialize EmulatorService singleton for auto-discovery and lifecycle (non-blocking so startup prompts don't stall activation)
  const emulatorService = EmulatorService.getInstance();
  context.subscriptions.push(emulatorService);
  void emulatorService.init(context);

  // Initialize status bar item for active Firestore document storage size
  const documentSizeStatusBar = new DocumentSizeStatusBarController();
  context.subscriptions.push(documentSizeStatusBar);

  // Initialize status bar item for Firestore Quota & Cost tracking
  const costStatusBar = new CostStatusBarController();
  context.subscriptions.push(costStatusBar);

  // Automatically refresh Explorer Tree whenever a document or sub-field is saved in the editor (granular, debounced)
  context.subscriptions.push(
    documentFileSystemProvider.onDidChangeFile((events) => {
      explorerDataProvider.handleFileChanges(events);
    })
  );

  const explorerView = vscode.window.createTreeView("ketrik-firestore-studio-view", {
    treeDataProvider: explorerDataProvider,
    canSelectMany: true,
  });
  explorerDataProvider.setTreeView(explorerView);
  context.subscriptions.push(explorerView);

  // Initialize OverviewService singleton
  context.subscriptions.push(OverviewService.getInstance());

  // Initialize SecretManagerService singleton
  context.subscriptions.push(SecretManagerService.getInstance());
  context.subscriptions.push(CostService.getInstance());
  context.subscriptions.push(CloudFunctionsService.getInstance());
  context.subscriptions.push(FunctionLogsService.getInstance());

  void vscode.commands.executeCommand(
    "setContext",
    "ketrik-firestore-studio.hasClipboardDoc",
    DocumentClipboard.getInstance().hasItem()
  );
  void vscode.commands.executeCommand(
    "setContext",
    "ketrik-firestore-studio.hasCompareDoc",
    DocumentCompareService.getInstance().hasSelection()
  );

  const updateDashboardContext = (editor?: vscode.TextEditor): void => {
    let isDash = false;
    if (editor) {
      const uri = editor.document.uri;
      const lowerPath = uri.path.toLowerCase();
      if (lowerPath.endsWith(".dash.json") || lowerPath.endsWith(".dry.json")) {
        isDash = true;
      } else if (
        (uri.scheme === scheme || uri.scheme === "file") &&
        lowerPath.endsWith(".json")
      ) {
        const text = editor.document.getText();
        if (text.includes('"groups"') || text.includes('"ketrik-dashboard-dry-v1"')) {
          try {
            const parsed = JSON.parse(text);
            isDash = isDryDashboard(parsed) || isRuntimeDashboard(parsed);
          } catch {
            isDash = false;
          }
        }
      }
    }
    void vscode.commands.executeCommand(
      "setContext",
      "ketrik-firestore-studio.isDashboardDocument",
      isDash
    );
  };

  // Auto-reveal active Firestore document or field in Tree View when switching tabs or opening docs
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      snapshotSyncService.updateContextForEditor(editor);
      updateDashboardContext(editor);
      if (!editor) {
        return;
      }
      const uri = editor.document.uri;
      if (uri.scheme === scheme) {
        const config = vscode.workspace.getConfiguration("ketrik-firestore-studio");
        if (config.get<boolean>("autoRevealDocumentInTree", true)) {
          const parsed = DocumentFileSystemProvider.getInstance().parseUri(uri);
          if (!parsed.isRules && parsed.docPath) {
            explorerDataProvider.revealDocument(
              parsed.docPath,
              parsed.connectionId,
              {
                select: true,
                focus: false,
                expand: true,
              },
              parsed.fieldPath
            );
          }
        }
      } else if (uri.scheme === "file") {
        const binding = snapshotSyncService.getBinding(uri);
        if (binding) {
          const config = vscode.workspace.getConfiguration("ketrik-firestore-studio");
          if (config.get<boolean>("autoRevealDocumentInTree", true)) {
            explorerDataProvider.revealDocument(
              binding.docPath,
              binding.connectionId,
              {
                select: true,
                focus: false,
                expand: true,
              }
            );
          }
        }
      }
    })
  );
  snapshotSyncService.updateContextForEditor(vscode.window.activeTextEditor);
  updateDashboardContext(vscode.window.activeTextEditor);
  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (vscode.window.activeTextEditor?.document === doc) {
        updateDashboardContext(vscode.window.activeTextEditor);
      }
    })
  );

  // Register editor Inlay Hints & Hover providers for Firestore Timestamps
  const jsonSelector: vscode.DocumentSelector = [
    { scheme, language: "json" },
    { scheme, language: "jsonc" },
    { scheme: "file", language: "json" },
    { scheme: "file", language: "jsonc" },
  ];
  context.subscriptions.push(
    createTimestampDocumentCloseListener(),
    vscode.languages.registerInlayHintsProvider(jsonSelector, new TimestampInlayHintsProvider()),
    vscode.languages.registerHoverProvider(jsonSelector, new TimestampHoverProvider())
  );

  // Invalidate template cache when workspace configuration changes
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("ketrik-firestore-studio.documentTemplates")) {
        TemplateService.getInstance().invalidate();
      }
    })
  );

  // ── Connection & Navigation Commands ──────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.refreshExplorer",
      () => explorerDataProvider.refreshWithFeedback(true)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.addConnection",
      addConnectionCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.editConnection",
      editConnectionCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.toggleConnectionReadOnly",
      toggleConnectionReadOnlyCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.deleteConnection",
      deleteConnectionCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openDatabaseConfiguration",
      openDatabaseConfiguration
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openTimeTravel",
      openTimeTravelCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.restoreDocumentFromHistory",
      restoreDocumentFromHistoryCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.compareDocumentWithLive",
      compareDocumentWithLiveCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.testConnection",
      testConnectionCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openSecurityRules",
      openRulesCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.diffSecurityRules",
      diffRulesCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.deploySecurityRules",
      deployRulesCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.setServiceAccountKeyPath",
      openServiceAccountSettings
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openAuthUserClaims",
      (item?: any) => editAuthUserClaimsCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.createAuthUserProfile",
      (item?: any) => createAuthUserProfileCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openAuthUserProfile",
      (item?: any) => openAuthUserProfileCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.manageAuthUsers",
      (item?: any) => manageAuthUsersCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.deleteAuthUser",
      async (item?: any, selectedItems?: unknown[]) => {
        if (
          Array.isArray(selectedItems) &&
          selectedItems.length > 1 &&
          selectedItems.every((s): s is AuthUserItem => s instanceof AuthUserItem)
        ) {
          const connIds = new Set(selectedItems.map((s) => s.connectionId));
          if (connIds.size !== 1) {
            vscode.window.showWarningMessage(
              "Multi-select delete only supports Auth users within the same connection."
            );
            return;
          }
          await executeBulkDeleteAuthUsersFlow({
            connectionId: selectedItems[0].connectionId,
            uids: selectedItems.map((s) => s.user.uid),
            explorerDataProvider,
            fsProvider: documentFileSystemProvider,
          });
          return;
        }
        await deleteAuthUserCommand(item, explorerDataProvider, documentFileSystemProvider);
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.resetAuthUserPassword",
      (item?: any) => resetAuthUserPasswordCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.cloneAuthUser",
      (item?: any) => cloneAuthUserCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.mintCustomToken",
      (item?: any) => mintCustomTokenCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.revokeUserSessions",
      (item?: any) => revokeUserSessionsCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.generateEmailVerificationLink",
      (item?: any) => generateEmailVerificationLinkCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.generateSignInWithEmailLink",
      (item?: any) => generateSignInWithEmailLinkCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.viewUserMfa",
      (item?: any) => viewUserMfaCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.importAuthUsersWizard",
      (item?: any) => importAuthUsersWizardCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openAuthUsersAsTable",
      async (item?: any) => {
        let connId = "default";
        if (typeof item === "string") {
          connId = item;
        } else if (item?.connectionId) {
          connId = item.connectionId;
        } else if (item?.config?.id) {
          connId = item.config.id;
        } else {
          const conns = ConnectionManager.getInstance().getConnections();
          connId = conns[0]?.id || "default";
        }
        await openAuthUsersAsTable(connId, documentFileSystemProvider, explorerDataProvider);
      }
    ),
    vscode.commands.registerCommand("ketrik-firestore-studio.init", init),
    vscode.commands.registerCommand("ketrik-firestore-studio.openPath", openPath),
    vscode.commands.registerCommand("ketrik-firestore-studio.copyPath", copyPath),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.orderBy",
      (item: Item) => orderBy(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.showMoreItems",
      (path: string, connectionId?: string) => {
        explorerDataProvider.showMoreItems(path, connectionId);
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.showMoreAuthUsers",
      (connectionId?: string) => {
        explorerDataProvider.showMoreAuthUsers(connectionId);
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.startEmulator",
      startEmulatorCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.stopEmulator",
      stopEmulatorCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.restartEmulator",
      restartEmulatorCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openEmulatorUi",
      openEmulatorUiCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.discoverEmulators",
      discoverEmulatorsCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.emulatorStatusMenu",
      emulatorStatusMenuCommand
    )
  );

  // ── Collection Commands ───────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openCollectionAsTable",
      (item?: any) => openCollectionAsTableCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.queryCollectionGroup",
      (item?: any) => queryCollectionGroupCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.addCollection",
      (item: ConnectionTreeItem | DocumentItem) =>
        addCollectionCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.generateSchema",
      (item?: CollectionItem | DocumentItem) => generateSchemaCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.copySchema",
      (item?: CollectionItem | DocumentItem | DocumentFieldItem) => copySchemaCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.analyzeCollectionSchema",
      (item?: any) => openSchemaAnalyzer(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.transformCollectionField",
      (item?: any) => transformCollectionFieldCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openDataGraph",
      (item?: any) => openDataGraphCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.exportCollection",
      (item: CollectionItem) => exportCollectionCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.importCollection",
      (item: CollectionItem) => importCollectionCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.createAuthUser",
      (item?: any) => createAuthUserCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.inspectProjectAuthConfig",
      (item?: any) => inspectProjectAuthConfigCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.filterCollection",
      (item: CollectionItem) => filterCollectionCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.clearCollectionFilter",
      (item: CollectionItem) => clearCollectionFilterCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.countCollectionDocuments",
      (item?: CollectionItem) => countCollectionDocumentsCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openCollectionLiveWatch",
      (item?: CollectionItem) => openCollectionLiveWatchCommand(item, explorerDataProvider)
    )
  );

  // ── Document Commands ─────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.revealActiveDocumentInTree",
      async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor || editor.document.uri.scheme !== scheme) {
          vscode.window.showInformationMessage("Active tab is not a Firestore document.");
          return;
        }
        const parsed = DocumentFileSystemProvider.getInstance().parseUri(editor.document.uri);
        if (parsed.isRules || !parsed.docPath) {
          vscode.window.showInformationMessage("Active tab is not a Firestore document.");
          return;
        }
        await explorerDataProvider.revealDocument(
          parsed.docPath,
          parsed.connectionId,
          {
            select: true,
            focus: true,
            expand: true,
          },
          parsed.fieldPath
        );
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.jumpToDocument",
      (item: CollectionItem) => jumpToDocumentCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.createDocument",
      (item: CollectionItem) => createDocumentCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.deleteDocument",
      async (item?: DocumentItem | vscode.Uri, selectedItems?: unknown[]) => {
        if (
          Array.isArray(selectedItems) &&
          selectedItems.length > 1 &&
          selectedItems.every((s): s is DocumentItem => s instanceof DocumentItem)
        ) {
          await deleteMultipleDocumentsCommand([...selectedItems], explorerDataProvider);
          return;
        }
        await deleteDocumentCommand(item, explorerDataProvider);
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.duplicateDocument",
      (item: DocumentItem) => duplicateDocumentCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.copyDocument",
      copyDocumentCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.copyDocumentToInstance",
      (target?: DocumentItem | vscode.Uri) =>
        copyDocumentToInstanceCommand(target, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.pasteDocument",
      (item: CollectionItem | DocumentItem | DocumentFieldItem) =>
        pasteDocumentCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.copyDocumentJson",
      copyDocumentJsonCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.copyDocumentId",
      (item?: DocumentItem) => copyDocumentIdCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.renameDocument",
      (item: DocumentItem) => renameDocumentCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.renameSelectedTreeItem",
      async () => {
        const selected = explorerView.selection[0];
        if (!selected) return;
        if (selected instanceof DocumentFieldItem && !selected.isArrayElement) {
          await renameFieldCommand(selected, explorerDataProvider, documentFileSystemProvider);
        } else if (selected instanceof DocumentItem && !selected.isMissingDocument) {
          await renameDocumentCommand(selected, explorerDataProvider);
        }
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.selectDocumentForCompare",
      (item?: DocumentItem) => selectDocumentForCompareCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.compareDocumentWithSelected",
      (item?: DocumentItem) => compareDocumentWithSelectedCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.compareDocumentWithInstance",
      (target?: DocumentItem | vscode.Uri) => compareDocumentWithInstanceCommand(target)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openInConsole",
      (item?: ConnectionTreeItem | CollectionItem | DocumentItem) => openInConsoleCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openDocumentInEditor",
      async (item?: DocumentItem) => {
        if (!item?.reference?.path) {
          await openPath();
          return;
        }
        await openPath(item.reference.path, item.connectionId);
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.deleteSelectedTreeItem",
      async () => {
        const selection = explorerView.selection;
        if (!selection || selection.length === 0) return;

        if (selection.length > 1) {
          if (selection.every((s): s is DocumentItem => s instanceof DocumentItem)) {
            await deleteMultipleDocumentsCommand([...selection] as DocumentItem[], explorerDataProvider);
            return;
          }
          if (selection.every((s): s is AuthUserItem => s instanceof AuthUserItem)) {
            const connIds = new Set(selection.map((s) => s.connectionId));
            if (connIds.size !== 1) {
              vscode.window.showWarningMessage(
                "Multi-select delete only supports Auth users within the same connection."
              );
              return;
            }
            await executeBulkDeleteAuthUsersFlow({
              connectionId: selection[0].connectionId,
              uids: selection.map((s) => s.user.uid),
              explorerDataProvider,
              fsProvider: documentFileSystemProvider,
            });
            return;
          }
          if (selection.every((s): s is CompositeIndexItem => s instanceof CompositeIndexItem)) {
            const connIds = new Set(selection.map((s) => s.connectionId));
            if (connIds.size !== 1) {
              vscode.window.showWarningMessage(
                "Multi-select delete only supports composite indexes within the same connection."
              );
              return;
            }
            await vscode.commands.executeCommand(
              "ketrik-firestore-studio.deleteIndex",
              selection[0],
              [...selection]
            );
            return;
          }
          vscode.window.showWarningMessage(
            "Multi-select delete currently supports multiple Documents, Auth Users, or Composite Indexes within the same connection."
          );
          return;
        }

        const selected = selection[0];
        if (selected instanceof DocumentFieldItem) {
          if (selected.isArrayElement) {
            await deleteArrayItemCommand(selected, explorerDataProvider);
          } else {
            await deleteFieldCommand(selected, explorerDataProvider, documentFileSystemProvider);
          }
        } else if (selected instanceof DocumentItem) {
          await deleteDocumentCommand(selected, explorerDataProvider);
        } else if (selected instanceof CollectionItem) {
          await deleteCollectionCommand(selected, explorerDataProvider);
        } else if (selected instanceof AuthUserItem) {
          await deleteAuthUserCommand(selected, explorerDataProvider, documentFileSystemProvider);
        } else if (selected instanceof CompositeIndexItem) {
          await vscode.commands.executeCommand("ketrik-firestore-studio.deleteIndex", selected);
        }
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.clickDocument",
      async (item: DocumentItem) => {
        if (!item?.reference?.path) return;
        const isExpanded = explorerDataProvider.isDocumentExpanded(item.connectionId, item.reference.path);
        if (isExpanded) {
          await openPath(item.reference.path, item.connectionId);
        } else {
          await explorerDataProvider.expandItem(item);
        }
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openDocumentAsTable",
      async (itemOrUri?: any) => {
        await openDocumentAsTableCommand(itemOrUri, explorerDataProvider);
      }
    )
  );

  // ── Field Commands ────────────────────────────────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.clickField",
      async (item: DocumentFieldItem) => {
        if (!item?.parentDocRef || !item?.fieldName) return;
        const isMap =
          (item.contextValue?.startsWith("documentField:map") ||
            item.contextValue?.startsWith("documentFieldArrayItem:map")) ??
          false;
        const keyCount =
          isMap && item.value && typeof item.value === "object" ? Object.keys(item.value).length : 0;
        const isArray = Array.isArray(item.value) && item.value.length > 0;
        if ((isMap && keyCount > 0) || isArray) {
          const isExpanded = explorerDataProvider.isFieldExpanded(item.id);
          if (isExpanded) {
            await vscode.commands.executeCommand("ketrik-firestore-studio.openFieldInEditor", item);
          } else {
            await explorerDataProvider.expandItem(item);
          }
          return;
        }
        if (item.isArrayElement) {
          await editArrayItemCommand(item, explorerDataProvider);
          return;
        }
        await openFieldCommand(item, explorerDataProvider);
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.editArrayItem",
      (item: DocumentFieldItem) => editArrayItemCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.addArrayItem",
      (item: DocumentFieldItem) => addArrayItemCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.duplicateArrayItem",
      (item: DocumentFieldItem) => duplicateArrayItemCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.deleteArrayItem",
      (item: DocumentFieldItem) => deleteArrayItemCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openField",
      (item: DocumentFieldItem) => openFieldCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openFieldInEditor",
      async (itemOrPath?: DocumentFieldItem | string, connectionId?: string, fieldPath?: string) => {
        if (typeof itemOrPath === "string") {
          await openPath(itemOrPath, connectionId, fieldPath);
          return;
        }
        const item = itemOrPath as DocumentFieldItem | undefined;
        if (!item?.parentDocRef || !item?.fieldName) {
          return;
        }
        const targetField =
          (typeof item.fullFieldPath === "string" && item.fullFieldPath)
            ? item.fullFieldPath
            : Array.isArray(item.pathSegments) && item.pathSegments.length > 0
            ? item.pathSegments.join(".")
            : item.fieldName;
        await openPath(item.parentDocRef.path, item.connectionId, targetField);
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openFieldAsTable",
      async (item: DocumentFieldItem) => {
        if (!item?.parentDocRef || !item?.fieldName) {
          return;
        }
        await openFieldAsTable(item);
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.renameField",
      (item: DocumentFieldItem) =>
        renameFieldCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.refreshItem",
      async (item: Item) => {
        if (!item) {
          await explorerDataProvider.refreshWithFeedback();
          return;
        }
        if (item instanceof DocumentItem) {
          documentFileSystemProvider.invalidateAndNotify(item.connectionId, item.reference.path);
        } else if (item instanceof DocumentFieldItem) {
          documentFileSystemProvider.invalidateAndNotify(item.connectionId, item.parentDocRef.path);
        }
        await explorerDataProvider.refreshNodeWithFeedback(item);
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.deleteField",
      (item?: DocumentFieldItem) =>
        deleteFieldCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.deleteMultipleFields",
      (item?: any) =>
        deleteMultipleFieldsCommand(
          item ?? explorerView.selection[0],
          explorerDataProvider,
          documentFileSystemProvider
        )
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.addField",
      (item: DocumentItem | DocumentFieldItem) =>
        addFieldCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.addNestedProperty",
      (item: DocumentFieldItem) =>
        addNestedPropertyCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.copyFieldJson",
      (item: DocumentFieldItem) =>
        copyFieldJsonCommand(item)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.duplicateField",
      (item: DocumentFieldItem) =>
        duplicateFieldCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.explodeField",
      (item: DocumentFieldItem) =>
        explodeFieldCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.consolidateCollection",
      (item: CollectionItem) =>
        consolidateCollectionCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.purgeFieldTombstones",
      (item: DocumentFieldItem) =>
        purgeFieldTombstonesCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.purgeCollectionTombstones",
      (item: CollectionItem) =>
        purgeCollectionTombstonesCommand(item, explorerDataProvider, documentFileSystemProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.convertDashboardFormat",
      convertDashboardFormatCommand
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.copyCollectionToInstance",
      (item: CollectionItem) =>
        copyCollectionToInstanceCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.copyMultipleCollections",
      (item?: any) =>
        copyMultipleCollectionsCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.deleteCollection",
      (item: CollectionItem) =>
        deleteCollectionCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.deleteMultipleCollections",
      (item?: any) =>
        deleteMultipleCollectionsCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.pushLocalCollectionToFirestore",
      (item: CollectionItem) =>
        pushLocalCollectionToFirestoreCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.snapshotFirestoreToLocalJson",
      (item: CollectionItem) =>
        snapshotFirestoreToLocalJsonCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.pushLocalDocumentToFirestore",
      (item: DocumentItem) =>
        pushLocalDocumentToFirestoreCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.snapshotDocumentToLocalJson",
      (item: DocumentItem) =>
        snapshotDocumentToLocalJsonCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.generateSyntheticData",
      (item: CollectionItem) =>
        generateSyntheticDataCommand(item, explorerDataProvider)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openCostSimulator",
      (item?: any) => {
        const connectionId = item?.config?.id || item?.connectionId || (typeof item === "string" ? item : undefined);
        return openCostSimulator(connectionId ? { connectionId } : undefined);
      }
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openOverviewDashboard",
      (item?: any) => {
        const connectionId = item?.config?.id || item?.connectionId || (typeof item === "string" ? item : undefined);
        return openOverviewDashboard(connectionId ? { connectionId } : undefined);
      }
    ),
    // ── Snapshot & Workspace Sync Commands ──────────────────────────────────────
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.openAiScratchpad",
      (target?: any) => openAiScratchpadCommand(target)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.unpackDocumentFields",
      (target?: any) => unpackDocumentFieldsCommand(target)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.snapshotToWorkspace",
      (target?: any) => snapshotToWorkspaceCommand(target)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.diffSnapshotWithFirestore",
      (target?: vscode.Uri) => diffSnapshotWithFirestoreCommand(target)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.pushSnapshotToFirestore",
      (target?: vscode.Uri, silent?: boolean) => pushSnapshotToFirestoreCommand(target, explorerDataProvider, silent)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.pullSnapshotFromFirestore",
      (target?: vscode.Uri) => pullSnapshotFromFirestoreCommand(target)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.bindFileToFirestore",
      (target?: vscode.Uri) => bindFileToFirestoreCommand(target)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.unbindFileFromFirestore",
      (target?: vscode.Uri) => unbindFileFromFirestoreCommand(target)
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.snapshotActionsMenu",
      () => snapshotActionsMenuCommand()
    ),
    vscode.commands.registerCommand(
      "ketrik-firestore-studio.cleanScratchpads",
      () => cleanScratchpadsCommand()
    )
  );

  registerIndexCommands(context, explorerDataProvider);
  registerStorageCommands(context, explorerDataProvider);
  registerSecretCommands(context, explorerDataProvider);
  registerFunctionCommands(context, explorerDataProvider);
  registerAppHostingCommands(context, explorerDataProvider);
  registerIdentityCommands(context, explorerDataProvider);

  // Automatically enforce JSON syntax highlighting for all opened Firestore JSON documents
  const ensureVirtualDocLanguage = (document: vscode.TextDocument) => {
    if (document.uri.scheme === scheme) {
      if (
        (document.uri.path.endsWith(".rules") || document.uri.path.endsWith("/firestore.rules")) &&
        document.languageId !== "firestore-rules"
      ) {
        void vscode.languages.setTextDocumentLanguage(document, "firestore-rules");
      } else if (
        !document.uri.path.endsWith(".rules") &&
        !document.uri.path.endsWith("/firestore.rules") &&
        document.languageId !== "json"
      ) {
        void vscode.languages.setTextDocumentLanguage(document, "json");
      }
    }
  };
  for (const doc of vscode.workspace.textDocuments) {
    ensureVirtualDocLanguage(doc);
  }
  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument(ensureVirtualDocLanguage)
  );
}

export async function deactivate(): Promise<void> {
  IdentityPostureService.getInstance().dispose();
  AppHostingLogsService.getInstance().dispose();
  AppHostingService.getInstance().dispose();
  FunctionLogsService.getInstance().dispose();
  CloudFunctionsService.getInstance().dispose();
  SecretManagerService.getInstance().clearAll();
  CostService.getInstance().dispose();
  await ConnectionManager.getInstance().dispose();
}
