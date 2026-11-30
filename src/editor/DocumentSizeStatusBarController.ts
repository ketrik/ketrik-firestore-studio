import * as vscode from "vscode";
import { scheme } from "../constants";
import { ConnectionManager } from "../connections/ConnectionManager";
import { getDocumentSizeInfo, DocumentSizeInfo } from "../utils/documentSizeUtils";
import { CloudFunctionsService } from "../functions/CloudFunctionsService";
import { CloudFunctionMetadata } from "../functions/types";
import { SnapshotSyncService } from "../services/SnapshotSyncService";

/**
 * Manages a dynamic Status Bar item that calculates and displays the active Firestore document size
 * whenever a `ketrik-firestore-studio://` document is open and focused in the editor.
 */
export class DocumentSizeStatusBarController implements vscode.Disposable {
  private _statusBarItem: vscode.StatusBarItem;
  private _disposables: vscode.Disposable[] = [];
  private _debounceTimer: NodeJS.Timeout | undefined;
  private _sizeCache = new Map<string, { version: number; sizeInfo: DocumentSizeInfo }>();
  private static readonly MAX_CACHE = 40;

  constructor() {
    this._statusBarItem = vscode.window.createStatusBarItem(
      "ketrik-firestore-studio.documentSize",
      vscode.StatusBarAlignment.Right,
      100
    );
    this._statusBarItem.name = "Firestore Document Size";
    this._disposables.push(this._statusBarItem);

    // Listen to active editor changes
    this._disposables.push(
      vscode.window.onDidChangeActiveTextEditor((editor) => this._updateStatusBar(editor))
    );

    // Listen to text changes within the active editor (debounced with size-aware delay)
    this._disposables.push(
      vscode.workspace.onDidChangeTextDocument((event) => {
        const activeEditor = vscode.window.activeTextEditor;
        if (activeEditor && event.document === activeEditor.document) {
          this._scheduleUpdate(event.document);
        }
      })
    );

    // Free memory when documents are closed
    this._disposables.push(
      vscode.workspace.onDidCloseTextDocument((doc) => {
        this._sizeCache.delete(doc.uri.toString());
      })
    );

    // Refresh trigger count on active tab when Cloud Functions finish background discovery
    this._disposables.push(
      CloudFunctionsService.getInstance().onDidChangeFunctions(() => {
        this._updateStatusBar(vscode.window.activeTextEditor);
      })
    );

    // Initial update
    this._updateStatusBar(vscode.window.activeTextEditor);
  }

  private _scheduleUpdate(document: vscode.TextDocument): void {
    if (this._debounceTimer) {
      clearTimeout(this._debounceTimer);
    }
    const docUriStr = document.uri.toString();
    const isLarge = document.lineCount > 1000;
    const delay = isLarge ? 500 : 250;

    this._debounceTimer = setTimeout(() => {
      this._debounceTimer = undefined;
      const activeEditor = vscode.window.activeTextEditor;
      if (activeEditor && activeEditor.document.uri.toString() === docUriStr) {
        this._updateStatusBar(activeEditor);
      }
    }, delay);
  }

  private _isSupported(document: vscode.TextDocument): boolean {
    if (document.uri.scheme === scheme) {
      // Don't show for security rules
      const path = document.uri.path;
      return !path.endsWith(".rules") && !path.endsWith("/firestore.rules");
    }

    // Support local JSON documents or snapshot bindings matching configured connections
    if (document.uri.scheme === "file" && document.fileName.endsWith(".json")) {
      if (SnapshotSyncService.getInstance().getBinding(document.uri)) {
        return true;
      }
      const connections = ConnectionManager.getInstance().getConnections();
      const filePath = document.uri.fsPath;
      return connections.some((c) => {
        if (!c.isLocalJson || !c.localJsonPath) return false;
        return filePath === c.localJsonPath || filePath.startsWith(c.localJsonPath);
      });
    }

    return false;
  }

  private _updateStatusBar(editor: vscode.TextEditor | undefined): void {
    if (!editor || !this._isSupported(editor.document)) {
      this._statusBarItem.hide();
      return;
    }

    const doc = editor.document;
    const uriKey = doc.uri.toString();
    const binding = doc.uri.scheme === "file" ? SnapshotSyncService.getInstance().getBinding(doc.uri) : undefined;
    const docPath = binding ? binding.docPath : doc.uri.path.replace(/^\//, "").replace(/\.json$/, "");
    const connectionId =
      doc.uri.scheme === scheme
        ? doc.uri.authority
        : binding
          ? binding.connectionId
          : undefined;
    const matchedTriggers = connectionId
      ? CloudFunctionsService.getInstance().getCachedTriggersForDocument(connectionId, docPath)
      : [];

    // Fast-path: Reuse cached size if document version has not changed
    const cached = this._sizeCache.get(uriKey);
    if (cached && cached.version === doc.version) {
      this._renderStatusBar(cached.sizeInfo, docPath, matchedTriggers);
      return;
    }

    try {
      const text = doc.getText();
      let parsed: any;
      try {
        parsed = JSON.parse(text);
      } catch {
        // If user is currently typing and JSON is temporarily malformed, estimate from raw string length
        parsed = text;
      }

      const sizeInfo = getDocumentSizeInfo(parsed, docPath);

      // LRU Eviction for cache
      if (this._sizeCache.size >= DocumentSizeStatusBarController.MAX_CACHE) {
        const oldest = this._sizeCache.keys().next().value;
        if (oldest !== undefined) {
          this._sizeCache.delete(oldest);
        }
      }
      this._sizeCache.set(uriKey, { version: doc.version, sizeInfo });

      this._renderStatusBar(sizeInfo, docPath, matchedTriggers);
    } catch {
      this._statusBarItem.hide();
    }
  }

  private _renderStatusBar(
    sizeInfo: DocumentSizeInfo,
    docPath: string,
    matchedTriggers: CloudFunctionMetadata[] = []
  ): void {
    const percent = sizeInfo.percentageOfLimit;
    const formatted = sizeInfo.formatted;
    const triggerSuffix = matchedTriggers.length > 0 ? ` • ⚡ ${matchedTriggers.length}` : "";

    if (sizeInfo.isCritical) {
      this._statusBarItem.text = `$(warning) Firestore Doc: ${formatted} (${percent}%)${triggerSuffix}`;
      this._statusBarItem.backgroundColor = new vscode.ThemeColor("statusBarItem.errorBackground");
    } else if (sizeInfo.isWarning) {
      this._statusBarItem.text = `$(alert) Firestore Doc: ${formatted} (${percent}%)${triggerSuffix}`;
      this._statusBarItem.backgroundColor = new vscode.ThemeColor("statusBarItem.warningBackground");
    } else {
      this._statusBarItem.text = `$(database) Firestore Doc: ${formatted}${triggerSuffix}`;
      this._statusBarItem.backgroundColor = undefined;
    }

    const md = new vscode.MarkdownString();
    md.isTrusted = true;
    md.appendMarkdown(`### 📦 Firestore Document Size\n\n`);
    md.appendMarkdown(`- **Current Size:** \`${formatted}\` (\`${sizeInfo.bytes.toLocaleString()}\` bytes)\n`);
    md.appendMarkdown(`- **Maximum Allowed:** \`1,048,576\` bytes (1 MiB)\n`);
    md.appendMarkdown(`- **Capacity Used:** \`${percent}%\`\n`);
    md.appendMarkdown(`- **Est. Index Entries:** \`~${sizeInfo.indexEntries.toLocaleString()}\` / \`40,000\` max (\`${sizeInfo.indexEntryPercentage}%\`)\n`);
    if (sizeInfo.largeIndexedStrings > 0) {
      md.appendMarkdown(`- **Large String Fields (>1.5 KB):** \`${sizeInfo.largeIndexedStrings}\` *(consider exempting from single-field indexing)*\n`);
    }
    md.appendMarkdown(`- **Document Path:** \`${docPath}\`\n\n`);

    if (matchedTriggers.length > 0) {
      md.appendMarkdown(`### ⚡ Attached Cloud Functions (${matchedTriggers.length})\n`);
      for (const fn of matchedTriggers) {
        md.appendMarkdown(`- \`${fn.shortName}\` (${fn.environment === "GEN_1" ? "v1" : "v2"}) — **${fn.firestoreTrigger?.operation || "WRITE"}** on \`${fn.firestoreTrigger?.documentPattern}\`\n`);
      }
      md.appendMarkdown(`\n*Run **Watch Firestore Triggers** from the editor toolbar to stream live execution logs on save.*\n\n`);
    }

    if (sizeInfo.isCritical) {
      md.appendMarkdown(`> ⚠️ **CRITICAL**: Document is very close to or exceeds Firestore's 1MB size or 40,000 index-entry limit. Writes may fail.\n`);
    } else if (sizeInfo.isWarning) {
      md.appendMarkdown(`> ⚠️ **WARNING**: Document exceeds 750 KB or 20,000 index entries. Consider exempting large fields from indexing or splitting into subcollections.\n`);
    } else {
      md.appendMarkdown(`*Calculated per Google Cloud Firestore storage size & single-field index specs.*`);
    }

    this._statusBarItem.tooltip = md;
    this._statusBarItem.show();
  }

  public dispose(): void {
    if (this._debounceTimer) {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = undefined;
    }
    this._sizeCache.clear();
    this._disposables.forEach((d) => d.dispose());
    this._disposables = [];
  }
}
