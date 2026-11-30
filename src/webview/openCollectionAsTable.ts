import { QueryDocumentSnapshot, Query, AggregateField, FieldValue, FieldPath, Filter } from "firebase-admin/firestore";
import * as vscode from "vscode";
import { CollectionItem, DocumentFieldItem } from "../explorer/items";
import { ConnectionManager } from "../connections/ConnectionManager";
import { DocumentFileSystemProvider } from "../editor/DocumentFileSystemProvider";
import openPath from "../commands/openPath";
import { QueryClause, sortHeaders, parseFilterValue, sanitizeFirestoreValue, getDefaultExportUri } from "./common/tableUtils";
import { getCollectionTableHtml } from "./collectionTable/collectionTableHtml";
import { openFieldAsTable } from "./openFieldAsTable";
import { LocalJsonService } from "../services/LocalJsonService";
import { CostService } from "../cost/costService";
import ExplorerDataProvider from "../explorer/ExplorerDataProvider";
import { openSchemaAnalyzer } from "../schema/openSchemaAnalyzer";
import { PitrService } from "../pitr/PitrService";
import { restoreDocumentFromHistoryCommand, compareDocumentWithLiveCommand } from "../pitr/pitrCommands";
import { PITR_PRESETS } from "../pitr/types";
import { promptAndCleanupOrphanStorageFiles } from "../storage/storageCommands";
import {
  confirmProductionAction,
  getEnvironmentWarningPrefix,
  recursiveDeleteWithCount,
  isProtectSystemKeysEnabled,
  isSystemFieldPath,
} from "../utils/deleteUtils";
import { handleMissingIndexError } from "../commands/indexCommands";
import { IndexesService } from "../indexes/indexesService";
import { CloudFunctionsService } from "../functions/CloudFunctionsService";

export { QueryClause };

export interface CollectionTableTarget {
  connectionId: string;
  collectionId: string;
  collectionPath?: string;
  reference?: import("firebase-admin/firestore").CollectionReference;
  isCollectionGroup?: boolean;
  readTime?: Date;
  autoStartLiveWatch?: boolean;
}


// Active collection table panels registry to avoid duplicate webview allocation and memory retention
const activeCollectionPanels = new Map<
  string,
  { panel: vscode.WebviewPanel; ensureLiveWatch: () => Promise<void> }
>();

export async function openCollectionAsTable(
  item: CollectionItem | CollectionTableTarget,
  isCollectionGroup = false,
  explorerDataProvider?: ExplorerDataProvider
) {
  const isGroup = isCollectionGroup || (item as any).isCollectionGroup === true;
  const collectionId = item.collectionId;
  const connectionId = item.connectionId;
  const collectionPath =
    (item as any).reference?.path ||
    (item as any).collectionPath ||
    collectionId;

  const getLiveConn = () => ConnectionManager.getInstance().getConnection(connectionId);

  const panelKey = `${connectionId}:${collectionPath}:${isGroup}`;
  const existing = activeCollectionPanels.get(panelKey);
  if (existing) {
    existing.panel.reveal(vscode.ViewColumn.One);
    if ((item as any).autoStartLiveWatch === true) {
      await existing.ensureLiveWatch();
    }
    return;
  }

  const config = vscode.workspace.getConfiguration("ketrik-firestore-studio");
  const retainContextWhenHidden = config.get<boolean>("retainWebviewTabs", true);

  const panel = vscode.window.createWebviewPanel(
    "firestoreCollectionTable",
    isGroup ? `Collection Group: ${collectionId}` : `Collection: ${collectionPath}`,
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden,
    }
  );
  let pendingAutoLiveWatch = (item as any).autoStartLiveWatch === true;
  activeCollectionPanels.set(panelKey, {
    panel,
    ensureLiveWatch: async () => {
      if (!liveWatchUnsubscribe) {
        await startLiveWatch();
      }
    },
  });
  const limit = (config.get<number>("pagingLimit") as number) || 10;
  const maxRows = Math.max(1, config.get<number>("maxTableRows") ?? 100);

  let loadedDocs: any[] = [];
  let lastDoc: QueryDocumentSnapshot | null = null;
  let headers: string[] = [];
  let activeQueryClauses: QueryClause[] = [];
  let activeMatchMode: "and" | "or" = "and";
  let activeOrderBy: { field: string; direction: "asc" | "desc" } | undefined;
  let isLoading = false;
  let activeReadTime: Date | undefined = (item as any).readTime;

  /**
   * Resolve the collection or collection group query target through the live connection.
   */
  async function getBaseQueryTarget(): Promise<Query> {
    const firestore = await ConnectionManager.getInstance().getFirestore(connectionId);
    if (isGroup) {
      return firestore.collectionGroup(collectionId);
    }
    return firestore.collection(collectionPath);
  }

  /** Build an executable Firestore query applying all active (or provided) where clauses and orderBy. */
  async function buildBaseQuery(
    clausesOverride?: QueryClause[],
    matchModeOverride?: "and" | "or",
    orderByOverride?: { field: string; direction: "asc" | "desc" }
  ): Promise<Query> {
    let q: Query = await getBaseQueryTarget();
    const targetClauses = clausesOverride ?? activeQueryClauses;
    const targetMode = matchModeOverride ?? activeMatchMode;
    const targetOrder = orderByOverride ?? activeOrderBy;

    if (targetClauses.length > 0) {
      const filters: import("firebase-admin/firestore").Filter[] = [];

      for (const clause of targetClauses) {
        if (!clause.field || !clause.op) continue;

        if (clause.op === "starts-with") {
          const prefix = String(clause.value || "");
          const endPrefix = prefix + "\uf8ff";
          filters.push(
            Filter.and(
              Filter.where(clause.field, ">=", prefix),
              Filter.where(clause.field, "<", endPrefix)
            )
          );
        } else {
          const parsedVal = parseFilterValue(clause.value, clause.op);
          filters.push(Filter.where(clause.field, clause.op, parsedVal));
        }
      }

      if (filters.length > 0) {
        if (targetMode === "or") {
          q = q.where(Filter.or(...filters));
        } else {
          q = q.where(Filter.and(...filters));
        }
      }
    }

    if (targetOrder?.field) {
      q = q.orderBy(targetOrder.field, targetOrder.direction);
    }

    return q;
  }

  /** Append the next page of documents from Firestore (supports custom count, capped at maxRows and 1,000 for safety). */
  async function loadMoreDocs(requestedCount?: number): Promise<{ newDocs: any[]; hasMore: boolean }> {
    const effectiveLimit = Math.min(requestedCount && requestedCount > 0 ? requestedCount : limit, 1000);
    // If the user explicitly asks for a larger batch (e.g. 100 or 1000), allow expanding up to 1,000 max
    const effectiveMaxRows = requestedCount && requestedCount > limit ? Math.min(1000, Math.max(maxRows, requestedCount)) : maxRows;
    const liveConn = getLiveConn();
    if (liveConn?.isLocalJson) {
      const rawDocs = LocalJsonService.getInstance().listDocuments(liveConn, collectionPath);
      const offset = loadedDocs.length;
      const targetCount = Math.min(rawDocs.length, effectiveMaxRows);
      const pageSize = Math.min(effectiveLimit, targetCount - offset);

      if (pageSize <= 0) {
        return { newDocs: [], hasMore: false };
      }

      const docs = rawDocs.slice(offset, offset + pageSize).map((d) => ({
        ...sanitizeFirestoreValue(d.data),
        __path: `${collectionPath}/${d.id}`,
        __id: d.id,
        __parentPath: null,
      }));

      if (docs.length > 0) {
        const headerSet = new Set<string>(headers);
        docs.forEach((doc: any) => {
          Object.keys(doc).forEach((k) => {
            if (k !== "__path" && k !== "__id" && k !== "__parentPath") {
              headerSet.add(k);
            }
          });
        });
        headers = sortHeaders(Array.from(headerSet));
      }
      loadedDocs = loadedDocs.concat(docs);
      const hasMore = loadedDocs.length < targetCount && loadedDocs.length < rawDocs.length;
      return { newDocs: docs, hasMore };
    }

    // Reset lastDoc cursor if all loaded docs were deleted so it starts from the beginning
    if (loadedDocs.length === 0) {
      lastDoc = null;
    }

    const pageSize = Math.min(effectiveLimit, effectiveMaxRows - loadedDocs.length);
    if (pageSize <= 0) {
      return { newDocs: [], hasMore: false };
    }

    if (activeReadTime) {
      try {
        const historicalDocs = await PitrService.getInstance().getCollectionAtTimestamp(
          connectionId,
          collectionPath,
          activeReadTime,
          {
            limit: pageSize,
            offset: loadedDocs.length,
          }
        );
        const docs = historicalDocs.map((h) => ({
          ...sanitizeFirestoreValue(h.data),
          __path: h.path,
          __id: h.id,
          __parentPath: null,
          __isHistorical: true,
          __readTime: activeReadTime!.toISOString(),
        }));

        if (docs.length > 0) {
          const headerSet = new Set<string>(headers);
          docs.forEach((doc: any) => {
            Object.keys(doc).forEach((k) => {
              if (k !== "__path" && k !== "__id" && k !== "__parentPath" && k !== "__isHistorical" && k !== "__readTime") {
                headerSet.add(k);
              }
            });
          });
          if (headerSet.size !== headers.length) {
            headers = sortHeaders(Array.from(headerSet));
          }
        }

        loadedDocs = loadedDocs.concat(docs);
        const reachedCap = loadedDocs.length >= effectiveMaxRows;
        const hasMore = docs.length === pageSize && !reachedCap;
        return { newDocs: docs, hasMore };
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to load historical PITR snapshot: ${err?.message || err}`);
        return { newDocs: [], hasMore: false };
      }
    }

    try {
      let query = (await buildBaseQuery()).limit(pageSize);
      if (lastDoc) {
        query = query.startAfter(lastDoc);
      }
      const snapshot = await query.get();
      CostService.getInstance().recordOperation(connectionId, "read", snapshot.docs.length);
      const docs = snapshot.docs.map((doc: QueryDocumentSnapshot) => ({
        ...sanitizeFirestoreValue(doc.data()),
        __path: doc.ref.path,
        __id: doc.id,
        __parentPath: doc.ref.parent && doc.ref.parent.parent ? doc.ref.parent.parent.path : null,
      }));

      if (docs.length > 0) {
        const headerSet = new Set<string>(headers);
        docs.forEach((doc: any) => {
          Object.keys(doc).forEach((k) => {
            if (k !== "__path" && k !== "__id" && k !== "__parentPath") {
              headerSet.add(k);
            }
          });
        });
        if (headerSet.size !== headers.length) {
          headers = sortHeaders(Array.from(headerSet));
        }
      }

      loadedDocs = loadedDocs.concat(docs);
      if (snapshot.docs.length > 0) {
        lastDoc = snapshot.docs[snapshot.docs.length - 1];
      }

      const reachedCap = loadedDocs.length >= effectiveMaxRows;
      if (reachedCap && docs.length === pageSize) {
        vscode.window.showInformationMessage(
          `Table shows ${loadedDocs.length} documents (maximum safety limit: ${effectiveMaxRows}). Use Lookup or Query Builder to narrow results.`
        );
      }
      const hasMore = docs.length === pageSize && !reachedCap;
      return { newDocs: docs, hasMore };
    } catch (err: any) {
      if (
        !handleMissingIndexError(err, {
          connectionId,
          collectionGroup: collectionId,
          isGroup,
          queryClauses: activeQueryClauses,
        })
      ) {
        vscode.window.showErrorMessage(`Failed to load documents for '${collectionId}': ${err.message}`);
      }

      return { newDocs: [], hasMore: false };
    }
  }

  async function getQueriesFileUri(): Promise<vscode.Uri | null> {
    const wsFolder = vscode.workspace.workspaceFolders?.[0];
    if (!wsFolder) return null;
    return vscode.Uri.joinPath(wsFolder.uri, ".vscode", "firestore-queries.json");
  }

  const bookmarkKey = isGroup ? `group:${collectionId}` : collectionId;

  async function loadFieldOverrideHints(): Promise<{ ttlFields: string[]; exemptFields: string[] }> {
    try {
      const overrides = await IndexesService.getInstance().listFieldOverrides(connectionId);
      const ttlFields: string[] = [];
      const exemptFields: string[] = [];
      for (const ov of overrides) {
        if (ov.collectionGroup !== collectionId) continue;
        if (ov.ttlConfig) ttlFields.push(ov.fieldPath);
        if (!ov.usesAncestorConfig && ov.indexes.length === 0) exemptFields.push(ov.fieldPath);
      }
      return { ttlFields, exemptFields };
    } catch {
      return { ttlFields: [], exemptFields: [] };
    }
  }

  async function loadSavedBookmarks(): Promise<Record<string, any>> {
    const uri = await getQueriesFileUri();
    if (!uri) return {};
    try {
      const bytes = await vscode.workspace.fs.readFile(uri);
      const parsed = JSON.parse(Buffer.from(bytes).toString("utf8"));
      return parsed[bookmarkKey] || {};
    } catch {
      return {};
    }
  }

  async function saveBookmark(
    name: string,
    payload:
      | QueryClause[]
      | { clauses: QueryClause[]; matchMode?: "and" | "or"; orderByField?: string; orderByDir?: "asc" | "desc" }
  ) {
    const uri = await getQueriesFileUri();
    if (!uri) {
      vscode.window.showWarningMessage("Open a workspace folder to save query bookmarks to .vscode/firestore-queries.json");
      return;
    }
    let existing: Record<string, any> = {};
    try {
      const bytes = await vscode.workspace.fs.readFile(uri);
      existing = JSON.parse(Buffer.from(bytes).toString("utf8"));
    } catch {}

    if (!existing[bookmarkKey]) {
      existing[bookmarkKey] = {};
    }
    existing[bookmarkKey][name] = payload;

    const content = Buffer.from(JSON.stringify(existing, null, 2), "utf8");
    await vscode.workspace.fs.writeFile(uri, content);
    vscode.window.showInformationMessage(`Saved query bookmark '${name}'!`);
  }

  // ── Data loading & Message handler ─────────────────────────────────────────
  // Start the first data fetch immediately; the webview is seeded once it reports 'ready'.
  let hasMoreState = false;
  let suppressFileDeleteSync = false;
  let externalDeleteTimer: NodeJS.Timeout | undefined;
  const pendingExternalDeletedPaths = new Set<string>();
  let pendingCollectionDeleted = false;
  const initialLoad = loadMoreDocs()
    .then((r) => {
      hasMoreState = r.hasMore;
    })
    .catch((err) => {
      vscode.window.showErrorMessage(`Failed to load initial documents: ${err.message}`);
    });

  // Assign HTML content to render webview and trigger client-side ready handshake
  panel.webview.html = getCollectionTableHtml({ collectionId, connectionId }, isGroup);

  const messageSubscription = panel.webview.onDidReceiveMessage(async (message) => {
    if (activeReadTime && (message.command === "createDoc" || message.command === "updateField" || message.command === "deleteField" || message.command === "promptBatchUpdate" || message.command === "promptBatchDelete")) {
      vscode.window.showWarningMessage("Historical Point-in-Time Recovery snapshots are read-only. Use 'Restore to Live' to roll back changes into the live database.");
      return;
    }

    if (message.command === "setTimeTravel") {
      const preset = message.preset;
      if (preset === "live") {
        activeReadTime = undefined;
      } else if (preset === "custom") {
        if (!message.timestamp) return;
        activeReadTime = new Date(message.timestamp);
      } else {
        const found = PITR_PRESETS.find((p) => p.id === preset);
        if (found) {
          activeReadTime = new Date(Date.now() - found.durationMs);
        } else {
          return;
        }
      }

      loadedDocs = [];
      lastDoc = null;
      headers = [];
      isLoading = true;

      try {
        const { newDocs, hasMore } = await loadMoreDocs();
        hasMoreState = hasMore;
        panel.webview.postMessage({
          type: "queryResult",
          isActive: false,
          headers,
          docs: newDocs,
          hasMore,
          activeReadTime: activeReadTime ? activeReadTime.toISOString() : null,
        });
      } finally {
        isLoading = false;
      }
      return;
    }

    if (message.command === "compareDocWithLive") {
      if (!message.docPath || !activeReadTime) return;
      await compareDocumentWithLiveCommand({
        connectionId,
        docPath: message.docPath,
        readTime: activeReadTime,
      });
      return;
    }

    if (message.command === "restoreDocFromHistory") {
      if (!message.docPath || !activeReadTime) return;
      const liveConn = ConnectionManager.getInstance().getConnection(connectionId);
      if (liveConn?.readOnly) {
        vscode.window.showErrorMessage(
          `Connection '${liveConn.name}' is in Read-Only mode. Unlock it from the connection context menu to restore documents.`
        );
        return;
      }
      await restoreDocumentFromHistoryCommand({
        connectionId,
        docPath: message.docPath,
        readTime: activeReadTime,
        historicalData: message.data,
      });
      return;
    }

    if (message.command === "ready") {
      // Sent on every (re)load of the webview, e.g. when a hidden tab becomes visible again.
      try {
        await initialLoad;
      } catch {}
      const [bookmarks, overrideHints] = await Promise.all([
        loadSavedBookmarks(),
        loadFieldOverrideHints(),
      ]);
      const liveConn = ConnectionManager.getInstance().getConnection(connectionId);
      const matchedTriggers = CloudFunctionsService.getInstance()
        .getCachedTriggersForCollection(connectionId, collectionPath)
        .map((f) => ({
          shortName: f.shortName,
          operation: f.firestoreTrigger?.operation || "WRITE",
          documentPattern: f.firestoreTrigger?.documentPattern || "",
          environment: f.environment,
        }));
      panel.webview.postMessage({
        type: "init",
        headers,
        docs: loadedDocs,
        hasMore: hasMoreState,
        bookmarks,
        ttlFields: overrideHints.ttlFields,
        exemptFields: overrideHints.exemptFields,
        matchedTriggers,
        activeReadTime: activeReadTime ? activeReadTime.toISOString() : null,
        isReadOnly: !!liveConn?.readOnly,
        environment: liveConn?.environment,
      });
      if (pendingAutoLiveWatch) {
        pendingAutoLiveWatch = false;
        await startLiveWatch();
      }
      return;
    }

    if (message.command === "loadMore") {
      if (isLoading) {
        return;
      }
      isLoading = true;
      try {
        const prevHeaders = [...headers];
        const requestedCount = typeof message.count === "number" ? message.count : undefined;
        const { newDocs, hasMore } = await loadMoreDocs(requestedCount);
        hasMoreState = hasMore;
        const headersChanged = headers.length !== prevHeaders.length;

        panel.webview.postMessage({
          type: "appendRows",
          headers,
          headersChanged,
          newDocs,
          allDocs: headersChanged ? loadedDocs : undefined,
          totalCount: loadedDocs.length,
          hasMore,
        });
      } finally {
        isLoading = false;
      }
    }

    if (message.command === "runServerQuery") {
      if (isLoading) return;
      activeQueryClauses = (message.clauses as QueryClause[]) || [];
      activeMatchMode = message.matchMode === "or" ? "or" : "and";
      activeOrderBy =
        typeof message.orderByField === "string" && message.orderByField.trim()
          ? {
              field: message.orderByField.trim(),
              direction: message.orderByDir === "desc" ? "desc" : "asc",
            }
          : undefined;
      loadedDocs = [];
      lastDoc = null;
      headers = [];
      isLoading = true;

      try {
        const { newDocs, hasMore } = await loadMoreDocs();
        hasMoreState = hasMore;
        panel.webview.postMessage({
          type: "queryResult",
          isActive: true,
          headers,
          docs: newDocs,
          hasMore,
        });
      } finally {
        isLoading = false;
      }
    }

    if (message.command === "resetServerQuery") {
      if (isLoading) return;
      activeQueryClauses = [];
      activeMatchMode = "and";
      activeOrderBy = undefined;
      loadedDocs = [];
      lastDoc = null;
      headers = [];
      isLoading = true;

      try {
        const { newDocs, hasMore } = await loadMoreDocs();
        hasMoreState = hasMore;
        panel.webview.postMessage({
          type: "queryResult",
          isActive: false,
          headers,
          docs: newDocs,
          hasMore,
        });
      } finally {
        isLoading = false;
      }
    }

    if (message.command === "openRef" && message.refPath) {
      openPath(message.refPath, connectionId);
      if (explorerDataProvider) {
        explorerDataProvider.revealDocument(message.refPath, connectionId);
      }
      return;
    }

    if (message.command === "refresh") {
      if (isLoading) return;
      loadedDocs = [];
      lastDoc = null;
      headers = [];
      isLoading = true;
      try {
        const { hasMore } = await loadMoreDocs();
        hasMoreState = hasMore;
        const [bookmarks, overrideHints] = await Promise.all([
          loadSavedBookmarks(),
          loadFieldOverrideHints(),
        ]);
        const liveConn = getLiveConn();
        const matchedTriggers = CloudFunctionsService.getInstance()
          .getCachedTriggersForCollection(connectionId, collectionPath)
          .map((f) => ({
            shortName: f.shortName,
            operation: f.firestoreTrigger?.operation || "WRITE",
            documentPattern: f.firestoreTrigger?.documentPattern || "",
            environment: f.environment,
          }));
        panel.webview.postMessage({
          type: "init",
          headers,
          docs: loadedDocs,
          hasMore: hasMoreState,
          bookmarks,
          ttlFields: overrideHints.ttlFields,
          exemptFields: overrideHints.exemptFields,
          matchedTriggers,
          isReadOnly: !!liveConn?.readOnly,
          environment: liveConn?.environment,
        });
      } finally {
        isLoading = false;
      }
      return;
    }

    if (message.command === "createDoc") {
      const liveConn = ConnectionManager.getInstance().getConnection(connectionId);
      if (liveConn?.readOnly) {
        vscode.window.showErrorMessage(
          `Connection '${liveConn.name}' is in Read-Only mode. Unlock it from the connection context menu to create documents.`
        );
        return;
      }
      try {
        const docId = await vscode.window.showInputBox({
          prompt: "Enter Document ID (leave blank for auto-generated ID)",
          placeHolder: "Document ID",
        });
        if (docId === undefined) return;

        const json = await vscode.window.showInputBox({
          prompt: "Enter document data as JSON (press Enter to create empty document)",
          placeHolder: "{}",
          value: "{}",
        });
        if (json === undefined) return;

        let data: any = {};
        const trimmed = (json || "").trim();
        if (trimmed && trimmed !== "{}") {
          try {
            data = JSON.parse(trimmed);
          } catch {
            vscode.window.showErrorMessage("Invalid JSON.");
            return;
          }
        }

        const finalDocId = docId.trim() || `doc_${Date.now()}`;
        const newDocPath = `${collectionPath}/${finalDocId}`;

        const writeConn = getLiveConn();
        if (writeConn?.isLocalJson) {
          LocalJsonService.getInstance().setDocument(writeConn, newDocPath, data);
          DocumentFileSystemProvider.getInstance().invalidateAndNotify(connectionId, newDocPath);
          vscode.window.showInformationMessage(`Local document '${finalDocId}' created!`);
        } else {
          const firestore = await ConnectionManager.getInstance().getFirestore(connectionId);
          const collRef = firestore.collection(collectionPath);
          const docRef = docId.trim() ? collRef.doc(docId.trim()) : collRef.doc();
          await docRef.set(data);
          CostService.getInstance().recordOperation(connectionId, "write", 1);
          DocumentFileSystemProvider.getInstance().invalidateAndNotify(connectionId, docRef.path);
          vscode.window.showInformationMessage(`Document '${docRef.id}' created!`);
        }

        // Reload collection table to show new document
        loadedDocs = [];
        lastDoc = null;
        headers = [];
        const { hasMore } = await loadMoreDocs();
        hasMoreState = hasMore;
        const [bookmarks, overrideHints] = await Promise.all([
          loadSavedBookmarks(),
          loadFieldOverrideHints(),
        ]);
        const liveConn = getLiveConn();
        const matchedTriggers = CloudFunctionsService.getInstance()
          .getCachedTriggersForCollection(connectionId, collectionPath)
          .map((f) => ({
            shortName: f.shortName,
            operation: f.firestoreTrigger?.operation || "WRITE",
            documentPattern: f.firestoreTrigger?.documentPattern || "",
            environment: f.environment,
          }));
        panel.webview.postMessage({
          type: "init",
          headers,
          docs: loadedDocs,
          hasMore: hasMoreState,
          bookmarks,
          ttlFields: overrideHints.ttlFields,
          exemptFields: overrideHints.exemptFields,
          matchedTriggers,
          isReadOnly: !!liveConn?.readOnly,
          environment: liveConn?.environment,
        });
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to create document: ${err.message}`);
      }
      return;
    }

    if (message.command === "openDoc" && message.path) {
      openPath(message.path, connectionId);
      if (explorerDataProvider) {
        explorerDataProvider.revealDocument(message.path, connectionId);
      }
    }

    if (message.command === "updateField" && message.docPath && message.field !== undefined) {
      const liveConn = ConnectionManager.getInstance().getConnection(connectionId);
      if (liveConn?.readOnly) {
        vscode.window.showErrorMessage(
          `Connection '${liveConn.name}' is in Read-Only mode. Unlock it from the connection context menu to edit fields.`
        );
        return;
      }
      const { docPath, field, value } = message;
      try {
        // Sanitize value for write
        let writeVal: any = value;
        if (value && typeof value === "object" && typeof value._seconds === "number" && typeof value._nanoseconds === "number") {
          const { Timestamp } = await import("firebase-admin/firestore");
          writeVal = new Timestamp(value._seconds, value._nanoseconds);
        }

        if (liveConn?.isLocalJson) {
          LocalJsonService.getInstance().updateField(liveConn, docPath, field, writeVal);
        } else {
          const firestore = await ConnectionManager.getInstance().getFirestore(connectionId);
          const docRef = firestore.doc(docPath);
          const segments = field.split(".");
          const fieldPathObj = new FieldPath(...segments);
          try {
            await docRef.update(fieldPathObj, writeVal);
          } catch (updateErr: any) {
            if (updateErr.code === 5 || updateErr.code === "NOT_FOUND" || String(updateErr.message).includes("NOT_FOUND")) {
              if (segments.length === 1) {
                await docRef.set({ [field]: writeVal }, { merge: true });
              } else {
                throw updateErr;
              }
            } else {
              throw updateErr;
            }
          }
          CostService.getInstance().recordOperation(connectionId, "write", 1);
        }

        // Invalidate DocumentFileSystemProvider cache so open JSON editors sync immediately
        DocumentFileSystemProvider.getInstance().invalidateAndNotify(connectionId, docPath);

        // Update local loadedDocs state
        const targetDoc = loadedDocs.find((d) => d.__path === docPath);
        if (targetDoc) {
          targetDoc[field] = sanitizeFirestoreValue(writeVal);
        }

        panel.webview.postMessage({
          type: "fieldUpdated",
          docPath,
          field,
          value: sanitizeFirestoreValue(writeVal),
        });
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to update '${field}': ${err.message}`);
        panel.webview.postMessage({
          type: "fieldUpdateFailed",
          docPath,
          field,
          error: err.message,
        });
      }
      return;
    }

    if (message.command === "openFieldAsTable" && message.docPath && message.field) {
      try {
        let fieldVal: any;
        let parentRef: any;
        const liveConn = getLiveConn();
        if (liveConn?.isLocalJson) {
          const docData = LocalJsonService.getInstance().getDocument(liveConn, message.docPath);
          if (!docData) return;
          fieldVal = docData[message.field];
          if (fieldVal === undefined && typeof message.field === "string" && message.field.includes(".")) {
            let cur: any = docData;
            const segments = message.field.split(".");
            for (const seg of segments) {
              if (cur && typeof cur === "object") {
                cur = cur[seg];
              } else {
                cur = undefined;
                break;
              }
            }
            fieldVal = cur;
          }
          parentRef = { id: message.docPath.split("/").pop(), path: message.docPath } as any;
        } else {
          const firestore = await ConnectionManager.getInstance().getFirestore(connectionId);
          const docSnap = await firestore.doc(message.docPath).get();
          if (!docSnap.exists) return;
          const data = docSnap.data() || {};
          fieldVal = data[message.field];
          if (fieldVal === undefined && typeof message.field === "string" && message.field.includes(".")) {
            let cur: any = data;
            const segments = message.field.split(".");
            for (const seg of segments) {
              if (cur && typeof cur === "object") {
                cur = cur[seg];
              } else {
                cur = undefined;
                break;
              }
            }
            fieldVal = cur;
          }
          parentRef = docSnap.ref;
        }
        const fieldItem = new DocumentFieldItem(
          message.field,
          fieldVal,
          parentRef,
          connectionId
        );
        await openFieldAsTable(fieldItem);
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to open field table: ${err.message}`);
      }
      return;
    }

    if (message.command === "exportJson") {
      const uri = await vscode.window.showSaveDialog({
        defaultUri: getDefaultExportUri(`${isGroup ? "group_" : ""}${collectionId}_export.json`),
        filters: { JSON: ["json"] },
      });
      if (uri) {
        try {
          await vscode.workspace.fs.writeFile(
            uri,
            Buffer.from(JSON.stringify(message.data, null, 2))
          );
          vscode.window.showInformationMessage("Exported JSON successfully!");
        } catch (err: any) {
          vscode.window.showErrorMessage(`Failed to export JSON: ${err.message}`);
        }
      }
    }

    if (message.command === "jumpToId") {
      const docId = (message.docId as string || "").trim();
      if (!docId) {
        return;
      }
      try {
        const liveConn = getLiveConn();
        if (liveConn?.isLocalJson) {
          const fullDocPath = `${collectionPath}/${docId}`;
          const rawData = LocalJsonService.getInstance().getDocument(liveConn, fullDocPath);
          if (!rawData) {
            panel.webview.postMessage({
              type: "lookupNotFound",
              docId,
            });
            return;
          }
          const lastSlash = fullDocPath.lastIndexOf("/");
          const parentCol = lastSlash > 0 ? fullDocPath.substring(0, lastSlash) : "";
          const grandParentSlash = parentCol.lastIndexOf("/");
          const parentDocPath = grandParentSlash > 0 ? parentCol.substring(0, grandParentSlash) : null;

          const docData = {
            ...sanitizeFirestoreValue(rawData),
            __path: fullDocPath,
            __id: docId,
            __parentPath: parentDocPath,
          };

          const docKeys = Object.keys(rawData || {});
          const headerSet = new Set<string>(headers);
          for (const k of docKeys) {
            if (k !== "__path" && k !== "__id" && k !== "__parentPath") {
              headerSet.add(k);
            }
          }
          headers = sortHeaders(Array.from(headerSet));

          panel.webview.postMessage({
            type: "lookupResult",
            headers,
            doc: docData,
          });
          return;
        }

        const firestore = await ConnectionManager.getInstance().getFirestore(connectionId);
        let snapshot: QueryDocumentSnapshot | import("firebase-admin/firestore").DocumentSnapshot | null = null;

        if (isGroup) {
          if (docId.includes("/")) {
            const s = await firestore.doc(docId).get();
            if (s.exists) {
              snapshot = s;
            }
          } else {
            const querySnap = await firestore
              .collectionGroup(collectionId)
              .where(FieldPath.documentId(), "==", docId)
              .limit(1)
              .get();
            if (!querySnap.empty) {
              snapshot = querySnap.docs[0];
            }
          }
        } else {
          const s = await firestore.collection(collectionPath).doc(docId).get();
          if (s.exists) {
            snapshot = s;
          }
        }
        CostService.getInstance().recordOperation(connectionId, "read", 1);

        if (!snapshot || !snapshot.exists) {
          panel.webview.postMessage({
            type: "lookupNotFound",
            docId,
          });
          return;
        }

        const docData = {
          ...sanitizeFirestoreValue(snapshot.data()),
          __path: snapshot.ref.path,
          __id: snapshot.id,
          __parentPath: snapshot.ref.parent && snapshot.ref.parent.parent ? snapshot.ref.parent.parent.path : null,
        };

        const docKeys = Object.keys(snapshot.data() || {});
        const headerSet = new Set<string>(headers);
        for (const k of docKeys) {
          if (k !== "__path" && k !== "__id" && k !== "__parentPath") {
            headerSet.add(k);
          }
        }
        headers = sortHeaders(Array.from(headerSet));

        panel.webview.postMessage({
          type: "lookupResult",
          headers,
          doc: docData,
        });
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to lookup document '${docId}': ${err.message}`);
      }
    }

    if (message.command === "runVectorSearch") {
      const vectorField = (message.vectorField as string || "").trim();
      const rawVector = message.queryVector;
      const distanceMeasure = (message.distanceMeasure as "COSINE" | "EUCLIDEAN" | "DOT_PRODUCT") || "COSINE";
      const topK = Math.max(1, Math.min(Number(message.limit) || 10, 100));
      const distanceThreshold = typeof message.distanceThreshold === "number" ? message.distanceThreshold : undefined;

      if (!vectorField) {
        vscode.window.showErrorMessage("Vector Search: Vector field path is required.");
        return;
      }

      let parsedVector: number[] = [];
      if (Array.isArray(rawVector)) {
        parsedVector = rawVector.map((n) => Number(n)).filter((n) => !isNaN(n));
      } else if (typeof rawVector === "string") {
        try {
          const parsed = JSON.parse(rawVector.trim());
          if (Array.isArray(parsed)) {
            parsedVector = parsed.map((n) => Number(n)).filter((n) => !isNaN(n));
          }
        } catch {
          // Try comma-separated values
          parsedVector = rawVector
            .split(",")
            .map((s) => Number(s.trim()))
            .filter((n) => !isNaN(n));
        }
      }

      if (parsedVector.length === 0) {
        vscode.window.showErrorMessage("Vector Search: Please provide a valid non-empty query vector of numbers.");
        return;
      }

      try {
        const liveConn = getLiveConn();
        if (liveConn?.isLocalJson) {
          // Local JSON Vector Search (in-memory math)
          const allDocs = LocalJsonService.getInstance().listDocuments(liveConn, collectionPath);
          const scoredDocs: { doc: any; distance: number }[] = [];

          const getNestedVal = (obj: any, path: string): any => {
            if (!obj) return undefined;
            const parts = path.split(".");
            let cur = obj;
            for (const p of parts) {
              if (cur === null || cur === undefined) return undefined;
              cur = cur[p];
            }
            return cur;
          };

          for (const d of allDocs) {
            const rawVal = getNestedVal(d.data, vectorField);
            let targetVec: number[] | null = null;
            if (Array.isArray(rawVal)) {
              targetVec = rawVal;
            } else if (rawVal && typeof rawVal === "object" && Array.isArray(rawVal.values)) {
              targetVec = rawVal.values;
            } else if (rawVal && typeof rawVal === "object" && Array.isArray(rawVal._values)) {
              targetVec = rawVal._values;
            }

            if (!targetVec || targetVec.length !== parsedVector.length) {
              continue;
            }

            let dist = 0;
            if (distanceMeasure === "EUCLIDEAN") {
              let sumSq = 0;
              for (let i = 0; i < parsedVector.length; i++) {
                const diff = (targetVec[i] ?? 0) - parsedVector[i];
                sumSq += diff * diff;
              }
              dist = Math.sqrt(sumSq);
            } else if (distanceMeasure === "DOT_PRODUCT") {
              let dot = 0;
              for (let i = 0; i < parsedVector.length; i++) {
                dot += (targetVec[i] ?? 0) * parsedVector[i];
              }
              // Higher dot product is closer, Firestore maps distance to -dot or 1 - dot
              dist = -dot;
            } else {
              // COSINE distance: 1 - cosine_similarity
              let dot = 0;
              let normA = 0;
              let normB = 0;
              for (let i = 0; i < parsedVector.length; i++) {
                const a = targetVec[i] ?? 0;
                const b = parsedVector[i];
                dot += a * b;
                normA += a * a;
                normB += b * b;
              }
              const mag = Math.sqrt(normA) * Math.sqrt(normB);
              dist = mag > 0 ? 1 - (dot / mag) : 1;
            }

            if (distanceThreshold !== undefined && dist > distanceThreshold) {
              continue;
            }

            scoredDocs.push({
              doc: {
                ...sanitizeFirestoreValue(d.data),
                __path: `${collectionId}/${d.id}`,
                __id: d.id,
                __parentPath: null,
                __vector_distance: Number(dist.toFixed(6)),
              },
              distance: dist,
            });
          }

          scoredDocs.sort((a, b) => a.distance - b.distance);
          const topDocs = scoredDocs.slice(0, topK).map((s) => s.doc);

          const headerSet = new Set<string>(headers);
          headerSet.add("__vector_distance");
          topDocs.forEach((d) => {
            Object.keys(d).forEach((k) => {
              if (k !== "__path" && k !== "__id" && k !== "__parentPath") {
                headerSet.add(k);
              }
            });
          });
          const newHeaders = sortHeaders(Array.from(headerSet));

          panel.webview.postMessage({
            type: "vectorSearchResults",
            headers: newHeaders,
            docs: topDocs,
            vectorField,
            distanceMeasure,
            topK,
          });
          return;
        }

        // Live Cloud Firestore / Emulator Vector Search
        const baseQuery = await buildBaseQuery();
        const options: any = {
          limit: topK,
          distanceMeasure,
          distanceResultField: "__vector_distance",
        };
        if (distanceThreshold !== undefined) {
          options.distanceThreshold = distanceThreshold;
        }

        const vectorQuery = (baseQuery as any).findNearest(vectorField, parsedVector, options);
        const snapshot = await vectorQuery.get();
        CostService.getInstance().recordOperation(connectionId, "read", snapshot.docs.length);

        const docs = snapshot.docs.map((doc: any) => {
          const rawData = doc.data() || {};
          const dist = typeof doc.get === "function" ? doc.get("__vector_distance") : rawData.__vector_distance;
          return {
            ...sanitizeFirestoreValue(rawData),
            __path: doc.ref.path,
            __id: doc.id,
            __parentPath: doc.ref.parent && doc.ref.parent.parent ? doc.ref.parent.parent.path : null,
            __vector_distance: dist !== undefined ? Number(Number(dist).toFixed(6)) : undefined,
          };
        });

        const headerSet = new Set<string>(headers);
        headerSet.add("__vector_distance");
        docs.forEach((doc: any) => {
          Object.keys(doc).forEach((k) => {
            if (k !== "__path" && k !== "__id" && k !== "__parentPath") {
              headerSet.add(k);
            }
          });
        });
        const newHeaders = sortHeaders(Array.from(headerSet));

        panel.webview.postMessage({
          type: "vectorSearchResults",
          headers: newHeaders,
          docs,
          vectorField,
          distanceMeasure,
          topK,
        });
      } catch (err: any) {
        if (
          !handleMissingIndexError(err, {
            connectionId,
            collectionGroup: collectionId,
            isGroup,
            queryClauses: activeQueryClauses,
            vectorField,
            vectorDimension: parsedVector.length,
          })
        ) {
          vscode.window.showErrorMessage(`Vector Search failed: ${err.message}`);
        }
      }
      return;
    }

    if (message.command === "clearSearch") {
      panel.webview.postMessage({
        type: "clearSearch",
        headers,
        docs: loadedDocs,
        hasMore: hasMoreState,
      });
    }

    if (message.command === "countCollection") {
      try {
        const liveConn = getLiveConn();
        if (liveConn?.isLocalJson) {
          const docs = LocalJsonService.getInstance().listDocuments(liveConn, collectionPath);
          const count = docs.length;
          panel.webview.postMessage({
            type: "countResult",
            count,
          });
          vscode.window.showInformationMessage(
            `Local Collection '${collectionId}' has ${count.toLocaleString()} document(s).`
          );
          return;
        }

        const query = await buildBaseQuery();
        const countSnapshot = await query.count().get();
        const count = countSnapshot.data().count;
        panel.webview.postMessage({
          type: "countResult",
          count,
        });
        vscode.window.showInformationMessage(
          `${isGroup ? "Collection Group" : "Collection"} '${collectionId}' has ${count.toLocaleString()} document(s).`
        );
      } catch (err: any) {
        if (
          !handleMissingIndexError(err, {
            connectionId,
            collectionGroup: collectionId,
            isGroup,
            queryClauses: activeQueryClauses,
          })
        ) {
          vscode.window.showErrorMessage(`Failed to count collection: ${err.message}`);
        }
      }
    }

    if (message.command === "estimateQueryCost") {
      try {
        const liveConn = getLiveConn();
        if (liveConn?.isLocalJson) {
          const docs = LocalJsonService.getInstance().listDocuments(liveConn, collectionPath);
          const count = docs.length;
          panel.webview.postMessage({
            type: "queryCostEstimateResult",
            count,
            cost: 0,
            warning: undefined,
          });
          vscode.window.showInformationMessage(
            `💰 Estimated Query Cost: $0.00 for ${count.toLocaleString()} local documents (Local JSON mode has no cloud charges).`
          );
          return;
        }

        const query = await buildBaseQuery();
        const countSnapshot = await query.count().get();
        const count = countSnapshot.data().count;
        const estimation = CostService.getInstance().estimateQueryCost(count);
        panel.webview.postMessage({
          type: "queryCostEstimateResult",
          count: estimation.documentCount,
          cost: estimation.estimatedCost,
          warning: estimation.warning,
        });

        const costFormatted = `$${estimation.estimatedCost.toFixed(5)}`;
        if (estimation.warning) {
          vscode.window.showWarningMessage(
            `💰 Estimated Query Cost: ${costFormatted} for ${count.toLocaleString()} document reads. ⚠️ ${estimation.warning}`
          );
        } else {
          vscode.window.showInformationMessage(
            `💰 Estimated Query Cost: ${costFormatted} for ${count.toLocaleString()} document read(s) ($0.06/100K reads).`
          );
        }
      } catch (err: any) {
        if (
          !handleMissingIndexError(err, {
            connectionId,
            collectionGroup: collectionId,
            isGroup,
            queryClauses: activeQueryClauses,
          })
        ) {
          vscode.window.showErrorMessage(`Failed to estimate query cost: ${err.message}`);
        }
      }
    }

    if (message.command === "explainQuery") {
      const clauses = (message.clauses as QueryClause[]) || activeQueryClauses;
      const matchMode = message.matchMode === "or" ? "or" : message.matchMode === "and" ? "and" : activeMatchMode;
      const orderByOverride =
        typeof message.orderByField === "string" && message.orderByField.trim()
          ? {
              field: message.orderByField.trim(),
              direction: (message.orderByDir === "desc" ? "desc" : "asc") as "asc" | "desc",
            }
          : undefined;

      try {
        const liveConn = getLiveConn();
        if (liveConn?.isLocalJson) {
          panel.webview.postMessage({
            type: "explainError",
            message: "Query Explain is only supported on Cloud Firestore (not Local JSON databases).",
          });
          return;
        }
        if (liveConn?.isEmulator) {
          panel.webview.postMessage({
            type: "explainError",
            message: "Query Explain (EXPLAIN ANALYZE) is not supported by the local Firestore Emulator.",
          });
          return;
        }

        const baseQuery = await buildBaseQuery(clauses, matchMode, orderByOverride);
        const explainRes = await (baseQuery.limit(limit) as any).explain({ analyze: true });
        const metrics = explainRes?.metrics;
        const planSummary = metrics?.planSummary;
        const execStats = metrics?.executionStats;

        const indexesUsed = Array.isArray(planSummary?.indexesUsed)
          ? planSummary.indexesUsed
          : [];
        const debugStats = (execStats?.debugStats || {}) as Record<string, any>;
        const indexEntriesScanned =
          debugStats.index_entries_scanned ?? debugStats.indexEntriesScanned ?? null;

        let executionDurationMs: number | null = null;
        if (execStats?.executionDuration) {
          const sec = Number(execStats.executionDuration.seconds || 0);
          const nanos = Number(execStats.executionDuration.nanos || 0);
          executionDurationMs = sec * 1000 + nanos / 1_000_000;
        }

        const readOps = Number(execStats?.readOperations ?? 0);
        if (readOps > 0) {
          CostService.getInstance().recordOperation(connectionId, "read", readOps);
        }

        panel.webview.postMessage({
          type: "explainResult",
          indexesUsed,
          resultsReturned: execStats?.resultsReturned ?? null,
          readOperations: execStats?.readOperations ?? null,
          indexEntriesScanned,
          executionDurationMs,
        });
      } catch (err: any) {
        if (
          !handleMissingIndexError(err, {
            connectionId,
            collectionGroup: collectionId,
            isGroup,
            queryClauses: clauses,
          })
        ) {
          vscode.window.showErrorMessage(`Query Explain failed: ${err?.message || err}`);
        }
        panel.webview.postMessage({
          type: "explainError",
          message: err?.message || String(err),
        });
      }
      return;
    }

    if (message.command === "explainVectorQuery") {
      const vectorField = ((message.vectorField as string) || "").trim();
      const rawVector = message.queryVector;
      const distanceMeasure = (message.distanceMeasure as "COSINE" | "EUCLIDEAN" | "DOT_PRODUCT") || "COSINE";
      const topK = Math.max(1, Math.min(Number(message.limit) || 10, 100));
      const distanceThreshold = typeof message.distanceThreshold === "number" ? message.distanceThreshold : undefined;

      if (!vectorField) {
        panel.webview.postMessage({ type: "explainError", message: "Vector field path is required." });
        return;
      }

      let parsedVector: number[] = [];
      if (Array.isArray(rawVector)) {
        parsedVector = rawVector.map((n) => Number(n)).filter((n) => !isNaN(n));
      } else if (typeof rawVector === "string") {
        try {
          const parsed = JSON.parse(rawVector.trim());
          if (Array.isArray(parsed)) parsedVector = parsed.map((n) => Number(n)).filter((n) => !isNaN(n));
        } catch {
          parsedVector = rawVector.split(",").map((s) => Number(s.trim())).filter((n) => !isNaN(n));
        }
      }

      if (parsedVector.length === 0) {
        panel.webview.postMessage({ type: "explainError", message: "Provide a valid non-empty query vector." });
        return;
      }

      try {
        const liveConn = getLiveConn();
        if (liveConn?.isLocalJson || liveConn?.isEmulator) {
          panel.webview.postMessage({
            type: "explainError",
            message: "Vector Query Explain is only supported on Cloud Firestore.",
          });
          return;
        }

        const baseQuery = await buildBaseQuery();
        const options: any = { limit: topK, distanceMeasure, distanceResultField: "__vector_distance" };
        if (distanceThreshold !== undefined) options.distanceThreshold = distanceThreshold;

        const vectorQuery = (baseQuery as any).findNearest(vectorField, parsedVector, options);
        const explainRes = await vectorQuery.explain({ analyze: true });
        const metrics = explainRes?.metrics;
        const execStats = metrics?.executionStats;
        const debugStats = (execStats?.debugStats || {}) as Record<string, any>;
        let executionDurationMs: number | null = null;
        if (execStats?.executionDuration) {
          executionDurationMs =
            Number(execStats.executionDuration.seconds || 0) * 1000 +
            Number(execStats.executionDuration.nanos || 0) / 1_000_000;
        }
        const readOps = Number(execStats?.readOperations ?? 0);
        if (readOps > 0) CostService.getInstance().recordOperation(connectionId, "read", readOps);

        panel.webview.postMessage({
          type: "explainResult",
          indexesUsed: Array.isArray(metrics?.planSummary?.indexesUsed) ? metrics.planSummary.indexesUsed : [],
          resultsReturned: execStats?.resultsReturned ?? null,
          readOperations: execStats?.readOperations ?? null,
          indexEntriesScanned: debugStats.index_entries_scanned ?? debugStats.indexEntriesScanned ?? null,
          executionDurationMs,
        });
      } catch (err: any) {
        if (
          !handleMissingIndexError(err, {
            connectionId,
            collectionGroup: collectionId,
            isGroup,
            queryClauses: activeQueryClauses,
            vectorField,
            vectorDimension: parsedVector.length,
          })
        ) {
          vscode.window.showErrorMessage(`Vector Query Explain failed: ${err?.message || err}`);
        }
        panel.webview.postMessage({ type: "explainError", message: err?.message || String(err) });
      }
      return;
    }

    if (message.command === "calculateAggregates") {
      let field = message.field;
      const detectedNumericFields: string[] = Array.isArray(message.numericFields)
        ? message.numericFields.filter((f: any) => typeof f === "string" && f.trim().length > 0)
        : [];

      if (!field) {
        if (detectedNumericFields.length > 0) {
          const quickPickItems: vscode.QuickPickItem[] = detectedNumericFields.map((f) => ({
            label: `$(symbol-number) ${f}`,
            description: "Numeric field",
            detail: `Compute Sum and Average for '${f}'`,
          }));
          quickPickItems.push({
            label: "$(edit) Custom Field Path...",
            description: "Manual entry",
            detail: "Enter a custom field or nested dot-notation path to aggregate",
          });

          const selected = await vscode.window.showQuickPick(quickPickItems, {
            title: `Calculate Aggregates for ${isGroup ? "Collection Group" : "Collection"} '${collectionId}'`,
            placeHolder: "Select a numeric field to compute Sum and Average",
          });

          if (!selected) return;

          if (selected.label.startsWith("$(edit)")) {
            field = await vscode.window.showInputBox({
              title: `Calculate Aggregates for ${isGroup ? "Collection Group" : "Collection"} '${collectionId}'`,
              prompt: "Enter numeric field path (e.g. amount, stats.price, score)",
              placeHolder: detectedNumericFields[0] || "amount",
              validateInput: (v) => (v.trim() ? undefined : "Field path is required"),
            });
          } else {
            field = selected.label.replace(/^\$\(symbol-number\)\s*/, "");
          }
        } else {
          field = await vscode.window.showInputBox({
            title: `Calculate Aggregates for ${isGroup ? "Collection Group" : "Collection"} '${collectionId}'`,
            prompt: "Enter numeric field name (e.g. amount, price, score, rating)",
            placeHolder: "amount",
            validateInput: (v) => (v.trim() ? undefined : "Field name is required"),
          });
        }
      }
      if (!field) return;

      try {
        panel.webview.postMessage({ type: "aggregateStart" });

        const liveConn = getLiveConn();
        if (liveConn?.isLocalJson) {
          const docs = LocalJsonService.getInstance().listDocuments(liveConn, collectionPath);
          const cleanField = field.trim();
          let sum = 0;
          let validCount = 0;
          for (const docItem of docs) {
            const doc = docItem.data;
            let val = (doc as any)[cleanField];
            if (val === undefined && cleanField.includes(".")) {
              let cur: any = doc;
              for (const s of cleanField.split(".")) {
                if (cur && typeof cur === "object") cur = cur[s];
                else { cur = undefined; break; }
              }
              val = cur;
            }
            if (typeof val === "number" && !isNaN(val)) {
              sum += val;
              validCount++;
            }
          }
          const avg = validCount > 0 ? sum / validCount : null;
          panel.webview.postMessage({
            type: "aggregateResult",
            field: cleanField,
            count: docs.length,
            sum,
            avg,
          });
          vscode.window.showInformationMessage(
            `Local Aggregates for '${cleanField}': Count = ${docs.length.toLocaleString()}, Sum = ${sum}, Average = ${avg !== null ? Number(avg).toFixed(2) : "N/A"}`
          );
          return;
        }

        const query = await buildBaseQuery();
        const aggSnapshot = await query.aggregate({
          count: AggregateField.count(),
          sum: AggregateField.sum(field.trim()),
          avg: AggregateField.average(field.trim()),
        }).get();
        const data = aggSnapshot.data();
        panel.webview.postMessage({
          type: "aggregateResult",
          field: field.trim(),
          count: data.count,
          sum: data.sum,
          avg: data.avg,
        });
        vscode.window.showInformationMessage(
          `Aggregates for '${field.trim()}': Count = ${data.count.toLocaleString()}, Sum = ${data.sum ?? 0}, Average = ${data.avg !== null && data.avg !== undefined ? Number(data.avg).toFixed(2) : "N/A"}`
        );
      } catch (err: any) {
        panel.webview.postMessage({ type: "aggregateError", error: err.message });
        if (
          !handleMissingIndexError(err, {
            connectionId,
            collectionGroup: collectionId,
            isGroup,
            queryClauses: activeQueryClauses,
          })
        ) {
          vscode.window.showErrorMessage(`Failed to calculate aggregates for '${field}': ${err.message}`);
        }
      }
    }

    if (message.command === "promptBatchUpdate") {
      const liveConn = ConnectionManager.getInstance().getConnection(connectionId);
      if (liveConn?.readOnly) {
        vscode.window.showErrorMessage(
          `Connection '${liveConn.name}' is in Read-Only mode. Unlock it from the connection context menu to perform batch updates.`
        );
        return;
      }

      const docPathMap = new Map<string, string>();
      const loadedDocByPath = new Map<string, any>();
      loadedDocs.forEach((d) => {
        if (d.__path) {
          loadedDocByPath.set(d.__path, d);
          if (d.__id) {
            docPathMap.set(d.__id, d.__path);
          }
        }
      });

      const rawPaths = Array.isArray(message.docPaths) ? (message.docPaths as string[]) : [];
      const rawIds = Array.isArray(message.docIds) ? (message.docIds as string[]) : [];
      const targetPaths = Array.from(
        new Set(
          rawPaths.length > 0
            ? rawPaths
            : rawIds.map((id) => docPathMap.get(id) || `${collectionPath}/${id}`)
        )
      );
      if (targetPaths.length === 0) return;

      const fieldName = await vscode.window.showInputBox({
        title: `Batch Update Field on ${targetPaths.length} Selected Document(s)`,
        prompt: "Enter field name to update or delete",
        placeHolder: "status",
        validateInput: (v) => (v.trim() ? undefined : "Field name is required"),
      });
      if (!fieldName) return;
      const trimmedField = fieldName.trim();

      const operationChoice = await vscode.window.showQuickPick(
        [
          { label: "Set Field Value", detail: "Assign a new value (string, number, boolean, or JSON) to this field across all selected documents", action: "set" },
          { label: "Delete Field (FieldValue.delete)", detail: "Remove this field completely from all selected documents", action: "delete" },
        ],
        { title: `Batch Action for '${trimmedField}'` }
      );
      if (!operationChoice) return;

      const isDeleteField = operationChoice.action === "delete";
      let parsedValue: any = null;

      if (!isDeleteField) {
        const valStr = await vscode.window.showInputBox({
          title: `Set Value for Field '${trimmedField}'`,
          prompt: "Enter value (e.g. true, false, 42, active, {\"tag\": \"vip\"})",
          placeHolder: "active",
        });
        if (valStr === undefined) return;
        parsedValue = parseFilterValue(valStr);
      }

      const envPrefix = isDeleteField ? getEnvironmentWarningPrefix(connectionId) : "";
      const safeModeWarning =
        isDeleteField && isProtectSystemKeysEnabled() && isSystemFieldPath(trimmedField)
          ? `⚠️ Safe Mode Warning: '${trimmedField}' is a System Envelope or Protocol field.\n\n`
          : "";

      const confirm = await vscode.window.showWarningMessage(
        isDeleteField
          ? `${envPrefix}${safeModeWarning}Delete field '${trimmedField}' across ${targetPaths.length} documents?`
          : `Update field '${trimmedField}' to ${JSON.stringify(parsedValue)} across ${targetPaths.length} documents?`,
        { modal: true },
        "Proceed with Batch Update"
      );
      if (confirm !== "Proceed with Batch Update") return;

      if (isDeleteField) {
        const confirmedProd = await confirmProductionAction({
          connectionId,
          actionLabel: "Batch Delete Field",
          targetSummary: `field '${trimmedField}' across ${targetPaths.length} document(s)`,
          expectedInput: trimmedField,
        });
        if (!confirmedProd) return;
      }

      try {
        let succeededPaths: string[] = [];
        let failedDocs: Array<{ path: string; error: string }> = [];

        if (liveConn?.isLocalJson) {
          for (const targetPath of targetPaths) {
            if (isDeleteField) {
              LocalJsonService.getInstance().deleteField(liveConn, targetPath, trimmedField);
            } else {
              LocalJsonService.getInstance().updateField(liveConn, targetPath, trimmedField, parsedValue);
            }
          }
          succeededPaths = [...targetPaths];
        } else {
          const firestore = await ConnectionManager.getInstance().getFirestore(connectionId);
          const bulkWriter = firestore.bulkWriter();
          bulkWriter.onWriteError(() => false);
          try {
            const ops = targetPaths.map((targetPath) => {
              const docRef = firestore.doc(targetPath);
              const existingDoc = loadedDocByPath.get(targetPath);
              const hasLiteral =
                existingDoc && Object.prototype.hasOwnProperty.call(existingDoc, trimmedField);
              const fieldPathObj =
                hasLiteral || !trimmedField.includes(".")
                  ? new FieldPath(trimmedField)
                  : new FieldPath(...trimmedField.split("."));

              const writePromise = isDeleteField
                ? bulkWriter.update(docRef, fieldPathObj, FieldValue.delete())
                : bulkWriter.update(docRef, fieldPathObj, parsedValue);

              return writePromise
                .then(() => {
                  succeededPaths.push(targetPath);
                })
                .catch((err: any) => {
                  failedDocs.push({
                    path: targetPath,
                    error: err?.message || String(err),
                  });
                });
            });
            await Promise.allSettled(ops);
          } finally {
            await bulkWriter.close().catch(() => {});
          }
          if (succeededPaths.length > 0) {
            CostService.getInstance().recordOperation(connectionId, "write", succeededPaths.length);
          }
        }

        if (succeededPaths.length > 0) {
          if (isDeleteField) {
            for (const targetPath of succeededPaths) {
              DocumentFileSystemProvider.getInstance().invalidateAndNotifyFieldDeleted(
                connectionId,
                targetPath,
                trimmedField
              );
            }
          } else {
            DocumentFileSystemProvider.getInstance().invalidateAndNotifyMany(
              succeededPaths.map((docPath) => ({ connectionId, docPath }))
            );
          }

          // Update in-memory loaded docs using O(1) Set lookup on succeeded document paths
          const succeededPathSet = new Set(succeededPaths);
          loadedDocs = loadedDocs.map((doc: any) => {
            if (succeededPathSet.has(doc.__path)) {
              const updated = { ...doc };
              if (Object.prototype.hasOwnProperty.call(updated, trimmedField) || !trimmedField.includes(".")) {
                if (isDeleteField) {
                  delete updated[trimmedField];
                } else {
                  updated[trimmedField] = parsedValue;
                }
              } else {
                const parts = trimmedField.split(".");
                if (isDeleteField) {
                  let cur: any = updated;
                  for (let i = 0; i < parts.length - 1; i++) {
                    if (!cur || typeof cur !== "object") {
                      cur = undefined;
                      break;
                    }
                    cur = cur[parts[i]];
                  }
                  if (cur && typeof cur === "object") {
                    delete cur[parts[parts.length - 1]];
                  }
                } else {
                  let cur: any = updated;
                  for (let i = 0; i < parts.length - 1; i++) {
                    if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") {
                      cur[parts[i]] = {};
                    } else {
                      cur[parts[i]] = Array.isArray(cur[parts[i]])
                        ? [...cur[parts[i]]]
                        : { ...cur[parts[i]] };
                    }
                    cur = cur[parts[i]];
                  }
                  cur[parts[parts.length - 1]] = parsedValue;
                }
              }
              return updated;
            }
            return doc;
          });

          panel.webview.postMessage({
            type: "batchSuccess",
            operation: "update",
            field: trimmedField,
            value: parsedValue,
            isDeleteField,
            docPaths: succeededPaths,
            docs: loadedDocs,
          });
        }

        if (failedDocs.length > 0) {
          vscode.window.showWarningMessage(
            `${isDeleteField ? "Deleted" : "Updated"} field '${trimmedField}' on ${succeededPaths.length} document(s); ${failedDocs.length} failed (first: ${failedDocs[0].path}: ${failedDocs[0].error}).`
          );
        } else {
          vscode.window.showInformationMessage(
            isDeleteField
              ? `Successfully deleted field '${trimmedField}' across ${succeededPaths.length} document(s)!`
              : `Successfully updated field '${trimmedField}' across ${succeededPaths.length} document(s)!`
          );
        }
      } catch (err: any) {
        vscode.window.showErrorMessage(`Batch update failed: ${err.message}`);
      }
    }

    if (message.command === "promptBatchDelete") {
      const liveConn = ConnectionManager.getInstance().getConnection(connectionId);
      if (liveConn?.readOnly) {
        vscode.window.showErrorMessage(
          `Connection '${liveConn.name}' is in Read-Only mode. Unlock it from the connection context menu to delete documents.`
        );
        return;
      }

      const docPathMap = new Map<string, string>();
      loadedDocs.forEach((d) => {
        if (d.__id && d.__path) {
          docPathMap.set(d.__id, d.__path);
        }
      });

      const rawPaths = Array.isArray(message.docPaths) ? (message.docPaths as string[]) : [];
      const rawIds = Array.isArray(message.docIds) ? (message.docIds as string[]) : [];
      const targetPaths = Array.from(
        new Set(
          rawPaths.length > 0
            ? rawPaths
            : rawIds.map((id) => docPathMap.get(id) || `${collectionPath}/${id}`)
        )
      );
      if (targetPaths.length === 0) return;

      const targetPathSet = new Set(targetPaths);
      const deletedDocsData = loadedDocs.filter((d) => targetPathSet.has(d.__path));

      const envPrefix = getEnvironmentWarningPrefix(connectionId);
      let isDeepDelete = false;
      if (liveConn?.isLocalJson) {
        const confirm = await vscode.window.showWarningMessage(
          `${envPrefix}Are you sure you want to permanently delete ${targetPaths.length} document(s)? This action cannot be undone.`,
          { modal: true },
          "Delete Permanently",
          "Cancel"
        );
        if (confirm !== "Delete Permanently") return;
      } else {
        const confirm = await vscode.window.showWarningMessage(
          `${envPrefix}Are you sure you want to permanently delete ${targetPaths.length} document(s)? This action cannot be undone.`,
          { modal: true },
          "Delete Documents Only",
          "Deep Delete (Docs + Subcollections)",
          "Cancel"
        );
        if (!confirm || confirm === "Cancel") return;
        isDeepDelete = confirm === "Deep Delete (Docs + Subcollections)";
      }

      const confirmedProd = await confirmProductionAction({
        connectionId,
        actionLabel: isDeepDelete ? "Batch Deep Delete Documents" : "Batch Delete Documents",
        targetSummary: `${targetPaths.length} document(s) in '${collectionPath || collectionId}'`,
        expectedInput: `DELETE ${targetPaths.length}`,
      });
      if (!confirmedProd) return;

      try {
        let succeededPaths: string[] = [];
        const failedDocs: Array<{ path: string; error: string }> = [];

        suppressFileDeleteSync = true;
        try {
          if (liveConn?.isLocalJson) {
            const grouped = new Map<string, string[]>();
            for (const targetPath of targetPaths) {
              const lastSlash = targetPath.lastIndexOf("/");
              const coll = lastSlash > 0 ? targetPath.substring(0, lastSlash) : collectionPath;
              const id = lastSlash > 0 ? targetPath.substring(lastSlash + 1) : targetPath;
              const list = grouped.get(coll) || [];
              list.push(id);
              grouped.set(coll, list);
            }
            for (const [coll, ids] of grouped.entries()) {
              LocalJsonService.getInstance().deleteDocuments(liveConn, coll, ids);
            }
            for (const targetPath of targetPaths) {
              DocumentFileSystemProvider.getInstance().invalidateAndNotifyDocumentDeleted(
                connectionId,
                targetPath,
                false
              );
            }
            succeededPaths = [...targetPaths];
          } else {
            const firestore = await ConnectionManager.getInstance().getFirestore(connectionId);
            if (isDeepDelete) {
              await vscode.window.withProgress(
                {
                  location: vscode.ProgressLocation.Notification,
                  title: `Deep deleting ${targetPaths.length} document(s) and nested subcollections...`,
                  cancellable: false,
                },
                async (progress) => {
                  for (let i = 0; i < targetPaths.length; i++) {
                    const targetPath = targetPaths[i];
                    progress.report({
                      message: `[${i + 1}/${targetPaths.length}] ${targetPath}`,
                      increment: (1 / targetPaths.length) * 100,
                    });
                    try {
                      await recursiveDeleteWithCount(firestore, firestore.doc(targetPath), connectionId);
                      DocumentFileSystemProvider.getInstance().invalidateAndNotifyDocumentDeleted(
                        connectionId,
                        targetPath,
                        true
                      );
                      succeededPaths.push(targetPath);
                    } catch (err: any) {
                      failedDocs.push({
                        path: targetPath,
                        error: err?.message || String(err),
                      });
                    }
                  }
                }
              );
            } else {
              const bulkWriter = firestore.bulkWriter();
              bulkWriter.onWriteError(() => false);
              try {
                const ops = targetPaths.map((targetPath) =>
                  bulkWriter
                    .delete(firestore.doc(targetPath))
                    .then(() => {
                      succeededPaths.push(targetPath);
                      DocumentFileSystemProvider.getInstance().invalidateAndNotifyDocumentDeleted(
                        connectionId,
                        targetPath,
                        false
                      );
                    })
                    .catch((err: any) => {
                      failedDocs.push({
                        path: targetPath,
                        error: err?.message || String(err),
                      });
                    })
                );
                await Promise.allSettled(ops);
              } finally {
                await bulkWriter.close().catch(() => {});
              }
              if (succeededPaths.length > 0) {
                CostService.getInstance().recordOperation(connectionId, "delete", succeededPaths.length);
              }
            }
          }
        } finally {
          suppressFileDeleteSync = false;
        }

        if (explorerDataProvider && succeededPaths.length > 0) {
          if (isGroup) {
            const parentColPaths = new Set<string>();
            for (const p of succeededPaths) {
              const idx = p.lastIndexOf("/");
              if (idx > 0) {
                parentColPaths.add(p.substring(0, idx));
              }
            }
            if (parentColPaths.size > 0 && parentColPaths.size <= 10) {
              for (const pPath of parentColPaths) {
                const pId = pPath.split("/").pop() || pPath;
                explorerDataProvider.refreshNode(
                  new CollectionItem(pId, { id: pId, path: pPath } as any, connectionId)
                );
              }
            } else {
              explorerDataProvider.refresh();
            }
          } else if (collectionPath) {
            const colId = collectionId || collectionPath.split("/").pop() || collectionPath;
            explorerDataProvider.refreshNode(
              new CollectionItem(colId, { id: colId, path: collectionPath } as any, connectionId)
            );
          } else {
            explorerDataProvider.refresh();
          }
        }

        if (failedDocs.length > 0) {
          vscode.window.showWarningMessage(
            `Deleted ${succeededPaths.length} document(s); ${failedDocs.length} failed (first: ${failedDocs[0].path}: ${failedDocs[0].error}).`
          );
        } else {
          vscode.window.showInformationMessage(`Successfully deleted ${succeededPaths.length} document(s)!`);
        }

        const succeededPathSet = new Set(succeededPaths);
        loadedDocs = loadedDocs.filter((doc: any) => !succeededPathSet.has(doc.__path));

        // When documents are deleted, if more documents exist in Firestore,
        // automatically replenish the table by loading as many documents as were deleted!
        if (hasMoreState && succeededPaths.length > 0) {
          const replenishCount = succeededPaths.length;
          const { newDocs, hasMore } = await loadMoreDocs(replenishCount);
          hasMoreState = hasMore;
          panel.webview.postMessage({
            type: "batchSuccess",
            operation: "delete",
            docPaths: succeededPaths,
            docs: loadedDocs,
            hasMore: hasMoreState,
          });
          if (newDocs.length > 0) {
            panel.webview.postMessage({
              type: "appendRows",
              headers,
              headersChanged: true,
              newDocs,
              allDocs: loadedDocs,
              totalCount: loadedDocs.length,
              hasMore: hasMoreState,
            });
          }
        } else {
          panel.webview.postMessage({
            type: "batchSuccess",
            operation: "delete",
            docPaths: succeededPaths,
            docs: loadedDocs,
            hasMore: hasMoreState,
          });
        }

        const succeededDeletedDocsData = deletedDocsData.filter((d) => succeededPathSet.has(d.__path));
        if (!liveConn?.isLocalJson && succeededDeletedDocsData.length > 0) {
          try {
            await promptAndCleanupOrphanStorageFiles(
              connectionId,
              succeededDeletedDocsData,
              `${succeededPaths.length} deleted document(s)`
            );
          } catch { }
        }
      } catch (err: any) {
        vscode.window.showErrorMessage(`Batch delete failed: ${err.message}`);
      }
    }

    if (message.command === "promptSaveBookmark") {
      const clauses = (message.clauses as QueryClause[]) || [];
      const orderByField = typeof message.orderByField === "string" ? message.orderByField.trim() : "";
      const orderByDir = message.orderByDir === "desc" ? "desc" : "asc";
      const matchMode = message.matchMode === "or" ? "or" : "and";
      if (clauses.length === 0 && !orderByField) {
        vscode.window.showWarningMessage("No query clauses or Order By defined to bookmark.");
        return;
      }
      const bookmarkName = await vscode.window.showInputBox({
        title: "Bookmark Server Query",
        prompt: "Enter a friendly name for this query bookmark",
        placeHolder: "Active Premium Users",
        validateInput: (v) => (v.trim() ? undefined : "Bookmark name cannot be empty"),
      });
      if (!bookmarkName) return;

      await saveBookmark(bookmarkName.trim(), {
        clauses,
        matchMode,
        ...(orderByField ? { orderByField, orderByDir } : {}),
      });
      const updatedBookmarks = await loadSavedBookmarks();
      panel.webview.postMessage({
        type: "bookmarksLoaded",
        bookmarks: updatedBookmarks,
      });
    }

    if (message.command === "loadBookmarks") {
      const bookmarks = await loadSavedBookmarks();
      panel.webview.postMessage({
        type: "bookmarksLoaded",
        bookmarks,
      });
    }

    if (message.command === "toggleLiveWatch") {
      toggleLiveWatch();
    }

    if (message.command === "openSchemaAnalyzer") {
      openSchemaAnalyzer({ connectionId, collectionPath });
    }

    if (message.command === "openCollectionIndexes") {
      await vscode.commands.executeCommand("ketrik-firestore-studio.openIndexesAsTable", {
        connectionId,
        collectionId,
      });
    }

    if (message.command === "openCollectionFunctions") {
      await vscode.commands.executeCommand("ketrik-firestore-studio.openFunctionsAsTable", {
        connectionId,
        initialFilter: collectionPath,
      });
    }

    if (message.command === "openDataGraph") {
      const { openGraphCanvas } = await import("./openGraphCanvas.js");
      openGraphCanvas({ connectionId, rootPath: collectionPath });
    }
  });

  // ── Live Watch Mode (Real-Time onSnapshot & Inactivity Watchdog) ─────────
  let liveWatchUnsubscribe: (() => void) | null = null;
  let liveWatchTimeout: NodeJS.Timeout | null = null;
  let isDisposed = false;
  const LIVE_WATCH_AUTO_PAUSE_MS = 5 * 60 * 1000; // 5 minutes inactivity auto-pause

  function stopLiveWatch(silent = false) {
    if (liveWatchUnsubscribe) {
      liveWatchUnsubscribe();
      liveWatchUnsubscribe = null;
    }
    if (liveWatchTimeout) {
      clearTimeout(liveWatchTimeout);
      liveWatchTimeout = null;
    }
    if (!isDisposed) {
      try {
        panel.webview.postMessage({ type: "liveWatchState", active: false });
      } catch {}
    }
    if (!silent && !isDisposed) {
      vscode.window.showInformationMessage(
        `Live Watch paused for ${isGroup ? "Collection Group" : "Collection"} '${collectionId}'.`
      );
    }
  }

  function resetLiveWatchWatchdog() {
    if (liveWatchTimeout) {
      clearTimeout(liveWatchTimeout);
    }
    liveWatchTimeout = setTimeout(() => {
      if (liveWatchUnsubscribe) {
        stopLiveWatch(true);
        vscode.window.showWarningMessage(
          `Live Watch auto-paused after 5 minutes of inactivity to protect Firestore quota for '${collectionId}'. Click 'Live Watch' to resume.`
        );
      }
    }, LIVE_WATCH_AUTO_PAUSE_MS);
  }

  async function startLiveWatch() {
    const liveConn = getLiveConn();
    if (liveConn?.isLocalJson) {
      vscode.window.showWarningMessage(
        "Live Watch mode is designed for Cloud Firestore and Firebase Emulators. Local JSON databases update synchronously."
      );
      return;
    }

    try {
      const baseQuery = await buildBaseQuery();
      const watchQuery = baseQuery.limit(Math.min(maxRows, 200));

      let isInitialSnapshot = true;
      liveWatchUnsubscribe = watchQuery.onSnapshot(
        (snapshot) => {
          resetLiveWatchWatchdog();

          if (isInitialSnapshot) {
            isInitialSnapshot = false;
            return;
          }

          const docChanges = snapshot.docChanges();
          const changedPaths: string[] = [];

          for (const change of docChanges) {
            const doc = change.doc;
            changedPaths.push(doc.ref.path);
            const docData = {
              ...sanitizeFirestoreValue(doc.data()),
              __path: doc.ref.path,
              __id: doc.id,
              __parentPath: doc.ref.parent && doc.ref.parent.parent ? doc.ref.parent.parent.path : null,
            };

            if (change.type === "added") {
              const headerSet = new Set(headers);
              Object.keys(docData).forEach((k) => {
                if (k !== "__path" && k !== "__id" && k !== "__parentPath") {
                  headerSet.add(k);
                }
              });
              const prevLen = headers.length;
              headers = sortHeaders(Array.from(headerSet));
              const headersChanged = headers.length !== prevLen;

              // Prepend or replace in loadedDocs
              const exIdx = loadedDocs.findIndex((d) => d.__path === doc.ref.path);
              if (exIdx >= 0) {
                loadedDocs[exIdx] = docData;
              } else {
                loadedDocs.unshift(docData);
              }

              panel.webview.postMessage({
                type: "liveWatchEvent",
                changeType: "added",
                doc: docData,
                docId: doc.id,
                docPath: doc.ref.path,
                updatedHeaders: headersChanged ? headers : undefined,
              });
            } else if (change.type === "modified") {
              const headerSet = new Set(headers);
              Object.keys(docData).forEach((k) => {
                if (k !== "__path" && k !== "__id" && k !== "__parentPath") {
                  headerSet.add(k);
                }
              });
              const prevLen = headers.length;
              headers = sortHeaders(Array.from(headerSet));
              const headersChanged = headers.length !== prevLen;

              const idx = loadedDocs.findIndex((d) => d.__path === doc.ref.path);
              if (idx >= 0) {
                loadedDocs[idx] = docData;
              } else {
                loadedDocs.unshift(docData);
              }

              panel.webview.postMessage({
                type: "liveWatchEvent",
                changeType: "modified",
                doc: docData,
                docId: doc.id,
                docPath: doc.ref.path,
                updatedHeaders: headersChanged ? headers : undefined,
              });
            } else if (change.type === "removed") {
              loadedDocs = loadedDocs.filter((d) => d.__path !== doc.ref.path);
              panel.webview.postMessage({
                type: "liveWatchEvent",
                changeType: "removed",
                docId: doc.id,
                docPath: doc.ref.path,
              });
            }
          }

          if (changedPaths.length > 0) {
            DocumentFileSystemProvider.getInstance().invalidateAndNotifyMany(
              changedPaths.map((docPath) => ({ connectionId, docPath }))
            );
          }
        },
        (error) => {
          stopLiveWatch(true);
          if (
            !handleMissingIndexError(error, {
              connectionId,
              collectionGroup: collectionId,
              isGroup,
              queryClauses: activeQueryClauses,
            })
          ) {
            vscode.window.showErrorMessage(`Live Watch subscription error: ${error.message}`);
          }
        }
      );

      resetLiveWatchWatchdog();
      panel.webview.postMessage({ type: "liveWatchState", active: true });
      vscode.window.showInformationMessage(
        `📡 Live Watch active for ${isGroup ? "Collection Group" : "Collection"} '${collectionId}'. Real-time mutations will flash in the table.`
      );
    } catch (err: any) {
      vscode.window.showErrorMessage(`Failed to start Live Watch: ${err.message}`);
    }
  }

  function toggleLiveWatch() {
    if (liveWatchUnsubscribe) {
      stopLiveWatch();
    } else {
      startLiveWatch();
    }
  }

  // Auto-pause Live Watch when backgrounded to prevent burning CPU & Firestore quota
  const viewStateSubscription = panel.onDidChangeViewState((e) => {
    if (!e.webviewPanel.visible && liveWatchUnsubscribe) {
      stopLiveWatch(true);
    }
  });

  // Keep Read-Only & Environment shields synchronized live when connection settings change
  let lastReadOnly = !!getLiveConn()?.readOnly;
  let lastEnv = getLiveConn()?.environment;
  const connSubscription = ConnectionManager.getInstance().onDidChangeConnections(() => {
    if (isDisposed) {
      return;
    }
    const liveConn = getLiveConn();
    const nextReadOnly = !!liveConn?.readOnly;
    const nextEnv = liveConn?.environment;
    if (nextReadOnly !== lastReadOnly || nextEnv !== lastEnv) {
      lastReadOnly = nextReadOnly;
      lastEnv = nextEnv;
      panel.webview.postMessage({
        type: "connectionState",
        isReadOnly: nextReadOnly,
        environment: nextEnv,
      });
    }
  });

  // Synchronize table when documents or parent collection are deleted externally (debounced & coalesced)
  const flushExternalDeletes = () => {
    externalDeleteTimer = undefined;
    if (isDisposed || loadedDocs.length === 0) {
      pendingExternalDeletedPaths.clear();
      pendingCollectionDeleted = false;
      return;
    }

    if (pendingCollectionDeleted) {
      pendingCollectionDeleted = false;
      pendingExternalDeletedPaths.clear();
      loadedDocs = [];
      hasMoreState = false;
      lastDoc = null;
      panel.webview.postMessage({
        type: "batchSuccess",
        operation: "delete",
        docPaths: [],
        docs: [],
        hasMore: false,
      });
      return;
    }

    if (pendingExternalDeletedPaths.size === 0) {
      return;
    }

    const targets = Array.from(pendingExternalDeletedPaths);
    pendingExternalDeletedPaths.clear();

    const matchedPaths: string[] = [];
    const survivingDocs: any[] = [];
    for (const doc of loadedDocs) {
      const docPath = doc.__path;
      const isDeleted =
        !!docPath &&
        targets.some((t) => docPath === t || docPath.startsWith(t + "/"));
      if (isDeleted) {
        matchedPaths.push(docPath);
      } else {
        survivingDocs.push(doc);
      }
    }

    if (matchedPaths.length > 0) {
      loadedDocs = survivingDocs;
      panel.webview.postMessage({
        type: "batchSuccess",
        operation: "delete",
        docPaths: matchedPaths,
        docs: loadedDocs,
        hasMore: hasMoreState,
      });
    }
  };

  const fileDeleteSubscription = DocumentFileSystemProvider.getInstance().onDidChangeFile((events) => {
    if (isDisposed || suppressFileDeleteSync || activeReadTime || loadedDocs.length === 0) {
      return;
    }

    let queued = false;
    for (const ev of events) {
      if (
        ev.type !== vscode.FileChangeType.Deleted ||
        ev.uri.scheme !== "ketrik-firestore-studio" ||
        ev.uri.authority !== connectionId
      ) {
        continue;
      }
      const parsed = DocumentFileSystemProvider.getInstance().parseUri(ev.uri);
      if (parsed.isRules || parsed.fieldPath !== undefined || !parsed.docPath) {
        continue;
      }

      if (
        !isGroup &&
        collectionPath &&
        (parsed.docPath === collectionPath || collectionPath.startsWith(parsed.docPath + "/"))
      ) {
        pendingCollectionDeleted = true;
        queued = true;
        break;
      }

      pendingExternalDeletedPaths.add(parsed.docPath);
      queued = true;
    }

    if (queued && !externalDeleteTimer) {
      externalDeleteTimer = setTimeout(flushExternalDeletes, 80);
    }
  });

  panel.onDidDispose(() => {
    isDisposed = true;
    activeCollectionPanels.delete(panelKey);
    stopLiveWatch(true);
    if (externalDeleteTimer) {
      clearTimeout(externalDeleteTimer);
      externalDeleteTimer = undefined;
    }
    pendingExternalDeletedPaths.clear();
    messageSubscription.dispose();
    viewStateSubscription.dispose();
    connSubscription.dispose();
    fileDeleteSubscription.dispose();
    loadedDocs = [];
    headers = [];
    lastDoc = null;
    activeQueryClauses = [];
  });
}