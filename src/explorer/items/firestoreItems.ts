import { DocumentReference, CollectionReference, OrderByDirection } from "firebase-admin/firestore";
import * as vscode from "vscode";
import { RulesService } from "../../rules/RulesService";
import { RulesParser } from "../../rules/RulesParser";
import { isTimestampLike, timestampToDate, formatDateTime, formatRelativeTime } from "../../utils/timestampUtils";
import { isDryDashboard, isRuntimeDashboard } from "../../services/dashboardTranspiler";
import { IndexesService } from "../../indexes/indexesService";
import { CloudFunctionsService } from "../../functions/CloudFunctionsService";
import { getDocumentSizeInfo } from "../../utils/documentSizeUtils";
import { getConnectionMeta, Item } from "./baseItem";

/**
 * A Tree View item representing a Firestore document.
 */
export class DocumentItem extends Item {
  constructor(
    public documentId: string,
    public reference: DocumentReference,
    public connectionId: string,
    docData?: any,
    isExpanded: boolean = false,
    public isMissingDocument: boolean = false
  ) {
    super(documentId, isExpanded ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
    this.command = {
      command: "ketrik-firestore-studio.clickDocument",
      title: "Open Document",
      arguments: [this],
    };

    this.id = `doc:${connectionId}:${reference.path}`;
    this.updateDocMeta(docData, isMissingDocument);
  }

  public updateDocMeta(docData?: any, isMissingDocument: boolean = false): void {
    this.isMissingDocument = isMissingDocument;
    const { substrate, access } = getConnectionMeta(this.connectionId);
    const docState = isMissingDocument ? "missing" : "exists";
    const dashKind =
      !isMissingDocument &&
      docData !== undefined &&
      (isDryDashboard(docData) || isRuntimeDashboard(docData))
        ? "dash"
        : "std";
    this.contextValue = `document:${substrate}:${docState}:${dashKind}:${access}`;

    if (isMissingDocument) {
      this.description = "(missing document)";
      this.iconPath = new vscode.ThemeIcon(
        "file-submodule",
        new vscode.ThemeColor("descriptionForeground")
      );
      this.tooltip =
        `Document: ${this.documentId}\n` +
        `Path: [${this.connectionId}] ${this.reference.path}\n` +
        `Status: Missing document (only exists as parent of subcollections)`;
    } else if (docData !== undefined) {
      const sizeInfo = getDocumentSizeInfo(docData, this.reference.path);
      const isExceeded = sizeInfo.isWarning || sizeInfo.isCritical;

      if (isExceeded) {
        this.description = sizeInfo.isCritical
          ? `⚠️ ${sizeInfo.formatted} (CRITICAL)`
          : `⚠️ ${sizeInfo.formatted}`;
        this.iconPath = new vscode.ThemeIcon("file-code", new vscode.ThemeColor("charts.red"));
      } else {
        this.description = sizeInfo.formatted;
        this.iconPath = new vscode.ThemeIcon("file-code", new vscode.ThemeColor("charts.blue"));
      }

      this.tooltip =
        `Document: ${this.documentId}\n` +
        `Path: [${this.connectionId}] ${this.reference.path}\n` +
        `Size: ${sizeInfo.formatted} (${sizeInfo.bytes.toLocaleString()} bytes)\n` +
        `Limit: ${sizeInfo.percentageOfLimit}% of 1 MB max${
          isExceeded ? `\n⚠️ High Document Size: Exceeds 750 KB quota threshold.` : ""
        }`;
    } else {
      this.description = undefined;
      this.tooltip = `[${this.connectionId}] ${this.reference.path}`;
      this.iconPath = new vscode.ThemeIcon("file-code", new vscode.ThemeColor("charts.blue"));
    }
  }
}

/**
 * A Tree View item representing a field / nested variable inside a document.
 */
export class DocumentFieldItem extends Item {
  reference: DocumentReference;
  public pathSegments: string[];
  public parentFieldItem?: DocumentFieldItem;
  public isArrayElement?: boolean;
  public arrayIndex?: number;
  public parentArrayItem?: DocumentFieldItem;

  get fullFieldPath(): string {
    return this.pathSegments.join(".");
  }

  constructor(
    public fieldName: string,
    public value: any,
    public parentDocRef: DocumentReference,
    public connectionId: string,
    pathSegments?: string[],
    parentFieldItem?: DocumentFieldItem,
    isExpanded: boolean = false,
    isArrayElement?: boolean,
    arrayIndex?: number,
    parentArrayItem?: DocumentFieldItem
  ) {
    const segments = pathSegments && pathSegments.length > 0 ? pathSegments : [fieldName];
    const isTimestamp = value !== null && typeof value === "object" && isTimestampLike(value);
    const isVector =
      value &&
      (value.constructor?.name === "VectorValue" ||
        (Array.isArray(value._values) && typeof value.isEqual === "function") ||
        (value.__type === "VectorValue" && Array.isArray(value.values)));

    const valType = Array.isArray(value)
      ? "array"
      : isVector
        ? "vector"
        : value === null
          ? "null"
          : typeof value;

    const isArray = valType === "array";
    const isMap = valType === "object" && !isTimestamp && !isVector;
    let keyCount = 0;
    if (isMap && value) {
      for (const _k in value) {
        if (Object.prototype.hasOwnProperty.call(value, _k)) {
          keyCount++;
        }
      }
    } else if (isArray && value) {
      keyCount = value.length;
    }
    const isCollapsible = (isMap && keyCount > 0) || (isArray && keyCount > 0);

    super(
      fieldName,
      isCollapsible
        ? isExpanded
          ? vscode.TreeItemCollapsibleState.Expanded
          : vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None
    );

    this.reference = parentDocRef;
    this.pathSegments = segments;
    this.parentFieldItem = parentFieldItem;
    this.isArrayElement = isArrayElement;
    this.arrayIndex = arrayIndex;
    this.parentArrayItem = parentArrayItem;

    let icon = "symbol-variable";
    let iconColor: vscode.ThemeColor | undefined;

    const isProtocol = fieldName.startsWith("__");
    const isEnvelope = fieldName.startsWith("_") && !isProtocol;
    const timestampDate = isTimestamp ? timestampToDate(value) : undefined;

    if (isTimestamp && timestampDate) {
      icon = isProtocol ? "shield" : isEnvelope ? "tag" : "calendar";
      iconColor = isProtocol
        ? new vscode.ThemeColor("charts.red")
        : isEnvelope
          ? new vscode.ThemeColor("charts.purple")
          : new vscode.ThemeColor("charts.blue");
      this.description = `${formatDateTime(timestampDate)} (${formatRelativeTime(timestampDate)})`;
    } else if (isVector) {
      icon = isProtocol ? "shield" : isEnvelope ? "tag" : "zap";
      iconColor = isProtocol
        ? new vscode.ThemeColor("charts.red")
        : isEnvelope
          ? new vscode.ThemeColor("charts.purple")
          : new vscode.ThemeColor("charts.orange");
      const dims =
        value.values?.length ||
        value._values?.length ||
        (typeof value.toArray === "function" ? value.toArray().length : 0);
      this.description = `[Vector: ${dims} dims]`;
    } else if (valType === "object") {
      icon = isProtocol ? "shield" : isEnvelope ? "tag" : "symbol-namespace";
      iconColor = isProtocol
        ? new vscode.ThemeColor("charts.red")
        : isEnvelope
          ? new vscode.ThemeColor("charts.purple")
          : new vscode.ThemeColor("symbolIcon.namespaceForeground");
      this.description = `{${keyCount} keys}`;
    } else if (valType === "array") {
      icon = isProtocol ? "shield" : isEnvelope ? "tag" : "symbol-array";
      iconColor = isProtocol
        ? new vscode.ThemeColor("charts.red")
        : isEnvelope
          ? new vscode.ThemeColor("charts.purple")
          : new vscode.ThemeColor("symbolIcon.arrayForeground");
      this.description = `[${value.length}]`;
    } else if (
      typeof value === "string" &&
      ((value.startsWith("projects/") && value.includes("/secrets/")) || value.startsWith("gcp-secret://"))
    ) {
      icon = "key";
      iconColor = new vscode.ThemeColor("charts.yellow");
      const secretName = value.startsWith("gcp-secret://")
        ? value.replace("gcp-secret://", "").split("#")[0]
        : value.split("/secrets/")[1]?.split("/")[0] || value;
      this.description = `🔐 [Secret: ${secretName}]`;
    } else if (valType === "string") {
      icon = isProtocol ? "shield" : isEnvelope ? "tag" : "symbol-string";
      iconColor = isProtocol
        ? new vscode.ThemeColor("charts.red")
        : isEnvelope
          ? new vscode.ThemeColor("charts.purple")
          : new vscode.ThemeColor("symbolIcon.stringForeground");
      this.description = `"${value.length > 20 ? value.slice(0, 17) + "..." : value}"`;
    } else if (valType === "number") {
      icon = isProtocol ? "shield" : isEnvelope ? "tag" : "symbol-number";
      iconColor = isProtocol
        ? new vscode.ThemeColor("charts.red")
        : isEnvelope
          ? new vscode.ThemeColor("charts.purple")
          : new vscode.ThemeColor("symbolIcon.numberForeground");
      this.description = String(value);
    } else if (valType === "boolean") {
      icon = isProtocol ? "shield" : isEnvelope ? "tag" : "symbol-boolean";
      iconColor = isProtocol
        ? new vscode.ThemeColor("charts.red")
        : isEnvelope
          ? new vscode.ThemeColor("charts.purple")
          : new vscode.ThemeColor("symbolIcon.booleanForeground");
      this.description = String(value);
    } else {
      icon = isProtocol ? "shield" : isEnvelope ? "tag" : "symbol-variable";
      iconColor = isProtocol
        ? new vscode.ThemeColor("charts.red")
        : isEnvelope
          ? new vscode.ThemeColor("charts.purple")
          : undefined;
      this.description = String(value);
    }

    this.id = `field:${connectionId}:${parentDocRef.path}#${this.fullFieldPath}`;

    const isSecretRef =
      typeof value === "string" &&
      ((value.startsWith("projects/") && value.includes("/secrets/")) || value.startsWith("gcp-secret://"));
    const { substrate, access } = getConnectionMeta(connectionId);
    const kind = isSecretRef
      ? "secretRef"
      : isTimestamp
        ? "timestamp"
        : isVector
          ? "vector"
          : valType === "object"
            ? "map"
            : valType === "array"
              ? "array"
              : valType === "null" && this.isArrayElement
                ? "null"
                : "scalar";
    this.contextValue = this.isArrayElement
      ? `documentFieldArrayItem:${kind}:${substrate}:${access}`
      : `documentField:${kind}:${substrate}:${access}`;

    const tierLabel = isProtocol
      ? " [Protocol / Operational]"
      : isEnvelope
        ? " [System Envelope / Index]"
        : "";
    const typeLabel = isTimestamp ? "timestamp" : valType;
    const parentCollId = parentDocRef?.parent?.id || "";
    const fieldOverrideMeta = parentCollId
      ? IndexesService.getInstance().getCachedFieldMeta(connectionId, parentCollId, this.fullFieldPath)
      : undefined;
    const isTtlActive = Boolean(fieldOverrideMeta?.ttlConfig);
    const isExpiredTtl =
      isTtlActive && timestampDate !== undefined && timestampDate.getTime() < Date.now();
    const isExemptField = Boolean(
      fieldOverrideMeta && !fieldOverrideMeta.usesAncestorConfig && fieldOverrideMeta.indexes.length === 0
    );

    if (isTtlActive && this.description) {
      this.description = `${this.description} • ⏳ TTL${isExpiredTtl ? " (⚠️ Expired)" : ""}`;
    } else if (isExemptField && this.description) {
      this.description = `${this.description} • 🚫 Unindexed`;
    }

    if (isSecretRef) {
      this.tooltip = `Field: ${this.fullFieldPath} (Google Secret Link)${tierLabel}\nSecret: ${value}\nDoc: ${parentDocRef.path}`;
    } else if (this.isArrayElement) {
      this.tooltip = `Array Item [${this.arrayIndex}] (${typeLabel})${tierLabel}\nPath: ${this.fullFieldPath}\nDoc: ${parentDocRef.path}`;
    } else if (isTimestamp && timestampDate) {
      const epochSec = Math.floor(timestampDate.getTime() / 1000);
      const ttlNote = isTtlActive
        ? `\nTTL Policy: ⏳ ${fieldOverrideMeta!.ttlConfig!.state}${isExpiredTtl ? " (⚠️ Expired — Pending GC)" : ""}`
        : "";
      this.tooltip = `Field: ${this.fullFieldPath} (timestamp)${tierLabel}\nDate: ${timestampDate.toISOString()}\nLocal: ${formatDateTime(timestampDate)}\nEpoch Seconds: ${epochSec}${ttlNote}\nDoc: ${parentDocRef.path}`;
    } else {
      const idxNote = isExemptField ? `\nSingle-Field Index: 🚫 Exempt (Unindexed)` : "";
      this.tooltip = `Field: ${this.fullFieldPath} (${typeLabel})${tierLabel}${idxNote}\nDoc: ${parentDocRef.path}`;
    }
    this.iconPath = new vscode.ThemeIcon(icon, iconColor);

    this.command = isCollapsible
      ? { command: "ketrik-firestore-studio.clickField", title: "Open Field", arguments: [this] }
      : { command: "ketrik-firestore-studio.openField", title: "Open Field", arguments: [this] };
  }
}

/**
 * A Tree View item representing a Firestore collection.
 */
export class CollectionItem extends Item {
  constructor(
    public collectionId: string,
    public reference: CollectionReference,
    public connectionId: string,
    public orderBy: {
      fieldName: string;
      direction: OrderByDirection;
    } = { fieldName: "id", direction: "asc" },
    public filter?: string,
    public docCount?: number
  ) {
    super(collectionId, vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `col:${connectionId}:${reference.path}`;
    this.iconPath = new vscode.ThemeIcon("folder", new vscode.ThemeColor("charts.orange"));
    this.updateMeta(orderBy, filter, docCount);
  }

  public updateMeta(
    orderBy: { fieldName: string; direction: OrderByDirection } = { fieldName: "id", direction: "asc" },
    filter?: string,
    docCount?: number
  ): void {
    this.orderBy = orderBy;
    this.filter = filter;
    this.docCount = docCount;

    const { substrate, access: writeAccess } = getConnectionMeta(this.connectionId);
    const pathSegments = (this.reference?.path || this.collectionId).split("/").filter(Boolean);
    const scope = pathSegments.length > 1 ? "sub" : "root";
    const filterState = filter ? "filtered" : "all";
    this.contextValue = `collection:${substrate}:${scope}:${filterState}:${writeAccess}`;

    let orderDesc = (orderBy.direction === "asc" ? "↑" : "↓") + orderBy.fieldName;
    if (docCount !== undefined) {
      orderDesc += ` · ${docCount.toLocaleString()} docs`;
    }
    if (filter) {
      orderDesc += `  [🔍 "${filter}"]`;
    }

    const rulesService = RulesService.getInstance();
    const access = rulesService.getAccessForCollection(this.reference.path, this.connectionId);

    const triggers = CloudFunctionsService.getInstance().getCachedTriggersForCollection(
      this.connectionId,
      this.reference.path
    );
    const triggerBadge = triggers.length > 0 ? `⚡${triggers.length}` : "";

    const baseTooltipParts = [`[${this.connectionId}] ${this.reference.path}`];
    if (docCount !== undefined) {
      baseTooltipParts.push(`Documents: ${docCount.toLocaleString()}`);
    }
    if (filter) {
      baseTooltipParts.push(`Active Filter: "${filter}"`);
    }
    if (triggers.length > 0) {
      baseTooltipParts.push(
        `\n⚡ Cloud Functions Triggers (${triggers.length}):\n` +
          triggers
            .map(
              (fn) =>
                `  • ${fn.shortName} (${fn.environment === "GEN_1" ? "v1" : "v2"}) [${fn.firestoreTrigger?.operation || "WRITE"}] → ${fn.firestoreTrigger?.documentPattern}`
            )
            .join("\n")
      );
    }

    if (access) {
      const { badge, tooltip: ruleTooltip } = RulesParser.formatBadge(access);
      this.description = [orderDesc, triggerBadge, badge].filter(Boolean).join("  ");
      this.tooltip = `${baseTooltipParts.join("\n")}\n\n${ruleTooltip}`;
    } else {
      this.description = [orderDesc, triggerBadge].filter(Boolean).join("  ");
      this.tooltip = baseTooltipParts.join("\n");
    }
  }
}

/**
 * A Tree View item representing the "Show more" button.
 */
export class ShowMoreItemsItem extends Item {
  reference: CollectionReference;
  offset: number;
  connectionId: string;

  constructor(
    reference: CollectionReference,
    offset: number,
    connectionId: string,
    pagingLimit: number
  ) {
    super(`Load ${pagingLimit} more`, vscode.TreeItemCollapsibleState.None);
    this.reference = reference;
    this.connectionId = connectionId;
    this.id = `more:${connectionId}:${reference.path}`;
    this.offset = offset;
    this.iconPath = new vscode.ThemeIcon("more");
    this.command = {
      command: "ketrik-firestore-studio.showMoreItems",
      title: "More Items",
      arguments: [reference.path, connectionId],
    };
  }
}
