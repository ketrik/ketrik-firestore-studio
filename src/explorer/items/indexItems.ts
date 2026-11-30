import * as vscode from "vscode";
import { getConnectionMeta, Item } from "./baseItem";

/**
 * A Tree View item representing the "Composite Indexes" branch of a connection.
 */
export class CompositeIndexesBranchItem extends Item {
  reference = undefined;

  constructor(public connectionId: string) {
    super("Composite Indexes", vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `indexes:${connectionId}`;
    const { access } = getConnectionMeta(connectionId);
    this.contextValue = `compositeIndexesBranch:${access}`;
    this.iconPath = new vscode.ThemeIcon("list-tree", new vscode.ThemeColor("charts.blue"));
    this.tooltip = "Firestore Composite Indexes (Live Cloud / Emulator)";
  }
}

/**
 * A Tree View item grouping Composite Indexes by collectionGroup when a project has many indexes.
 */
export class IndexCollectionGroupItem extends Item {
  reference = undefined;

  constructor(
    public connectionId: string,
    public collectionGroup: string,
    public indexes: import("../../indexes/indexesService").FirestoreCompositeIndex[]
  ) {
    super(collectionGroup, vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `indexGroup:${connectionId}:${collectionGroup}`;
    this.contextValue = "indexCollectionGroup";
    const creatingCount = indexes.filter((i) => i.state === "CREATING").length;
    const repairCount = indexes.filter((i) => i.state === "NEEDS_REPAIR").length;
    const statusParts: string[] = [`${indexes.length} index${indexes.length === 1 ? "" : "es"}`];
    if (creatingCount > 0) statusParts.push(`⏳ ${creatingCount} building`);
    if (repairCount > 0) statusParts.push(`⚠️ ${repairCount} needs repair`);
    this.description = statusParts.join(" • ");
    this.iconPath = new vscode.ThemeIcon("folder", new vscode.ThemeColor("charts.blue"));
    this.tooltip = `${collectionGroup}: ${indexes.length} composite/vector index(es)`;
  }
}

/**
 * A Tree View item representing an individual Composite Index.
 */
export class CompositeIndexItem extends Item {
  reference = undefined;

  constructor(
    public connectionId: string,
    public index: import("../../indexes/indexesService").FirestoreCompositeIndex
  ) {
    const fieldsDesc = index.fields
      .map((f) => {
        if (f.vectorConfig) return `${f.fieldPath} [VECTOR:${f.vectorConfig.dimension}]`;
        if (f.arrayConfig === "CONTAINS") return `${f.fieldPath} ⋲ [CONTAINS]`;
        if (f.order) return `${f.fieldPath} ${f.order === "DESCENDING" ? "DESC" : "ASC"}`;
        return f.fieldPath;
      })
      .join(", ");

    const label = `${index.collectionGroup} (${fieldsDesc})`;
    super(label, vscode.TreeItemCollapsibleState.None);

    this.id = `index:${connectionId}:${index.name}`;
    const { access } = getConnectionMeta(connectionId);
    this.contextValue = `compositeIndex:${access}`;

    const scopeBadge =
      index.queryScope === "COLLECTION_GROUP"
        ? "🌐 Group"
        : index.queryScope === "COLLECTION_RECURSIVE"
          ? "🌲 Recursive"
          : "📁 Collection";
    let stateBadge = "READY";
    let iconName = "check";
    let iconColor: vscode.ThemeColor | undefined = new vscode.ThemeColor("charts.green");

    if (index.state === "CREATING") {
      stateBadge = "⏳ Building";
      iconName = "sync~spin";
      iconColor = new vscode.ThemeColor("charts.yellow");
    } else if (index.state === "NEEDS_REPAIR") {
      stateBadge = "⚠️ Needs Repair";
      iconName = "warning";
      iconColor = new vscode.ThemeColor("charts.red");
    }

    this.description = `${scopeBadge} • ${stateBadge}`;
    this.tooltip = [
      `Collection Group: ${index.collectionGroup}`,
      `Query Scope: ${index.queryScope}`,
      `State: ${index.state}`,
      `Fields:\n${index.fields
        .map(
          (f) =>
            `  - ${f.fieldPath} (${
              f.vectorConfig
                ? `VECTOR:${f.vectorConfig.dimension}`
                : f.arrayConfig === "CONTAINS"
                  ? "ARRAY_CONTAINS"
                  : f.order || "ASCENDING"
            })`
        )
        .join("\n")}`,
      `Resource Name:\n${index.name}`,
    ].join("\n");

    this.iconPath = new vscode.ThemeIcon(iconName, iconColor);
    this.command = {
      command: "ketrik-firestore-studio.inspectIndexDefinition",
      title: "Inspect Index Definition",
      arguments: [this],
    };
  }
}
