import { DocumentReference, CollectionReference } from "firebase-admin/firestore";
import * as vscode from "vscode";
import { ConnectionManager, FirestoreConnectionConfig } from "../../connections/ConnectionManager";

export function getConnectionMeta(connectionId: string): {
  substrate: "cloud" | "emulator" | "local";
  access: "rw" | "ro";
} {
  const conn = ConnectionManager.getInstance().getConnection(connectionId);
  const substrate = conn?.isLocalJson ? "local" : conn?.isEmulator ? "emulator" : "cloud";
  const access = conn?.readOnly ? "ro" : "rw";
  return { substrate, access };
}

export abstract class Item extends vscode.TreeItem {
  abstract reference?: DocumentReference | CollectionReference;
}

/**
 * A generic informational or action Tree View item (e.g. empty filter, notices).
 */
export class InfoMessageItem extends Item {
  reference = undefined;

  constructor(
    label: string,
    icon: string = "info",
    contextValue: string = "infoMessage",
    command?: vscode.Command
  ) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.iconPath = new vscode.ThemeIcon(icon);
    this.contextValue = contextValue;
    this.command = command;
  }
}

/**
 * A Tree View item representing a Firestore Connection.
 */
export class ConnectionTreeItem extends Item {
  reference = undefined;

  constructor(public config: FirestoreConnectionConfig) {
    super(config.name, vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `connection:${config.id}`;
    const substrate = config.isLocalJson ? "local" : config.isEmulator ? "emulator" : "cloud";
    const access = config.readOnly ? "ro" : "rw";
    this.contextValue = `connection:${substrate}:${access}`;

    const detail = config.isLocalJson
      ? `Local JSON (${config.localJsonPath || ""})`
      : config.isEmulator
        ? `Emulator (${config.emulatorHost || "localhost:8080"})${config.projectId ? ` [${config.projectId}]` : ""}`
        : config.databaseId && config.databaseId !== "(default)"
          ? `${config.projectId || "Project"} [${config.databaseId}]`
          : config.projectId || "Production";

    let envPrefix = "";
    if (config.environment === "production") {
      envPrefix = "🔴 [PROD]";
    } else if (config.environment === "staging") {
      envPrefix = "🟡 [STAGING]";
    } else if (config.environment === "development") {
      envPrefix = "🟢 [DEV]";
    }

    const lockBadge = config.readOnly ? "🔒" : "";
    const badges = [envPrefix, lockBadge].filter(Boolean).join(" ");
    this.description = badges ? `${badges} ${detail}` : detail;

    this.tooltip = `Connection: ${config.name}\nID: ${config.id}\nTarget: ${detail}${
      config.environment ? `\nEnvironment: ${config.environment.toUpperCase()}` : ""
    }${
      config.readOnly
        ? "\nStatus: 🔒 Read-Only Shield Enabled (All writes/mutations blocked)"
        : "\nStatus: Read/Write"
    }${
      config.isLocalJson
        ? `\nType: Local JSON Database\nPath: ${config.localJsonPath}`
        : config.isEmulator
          ? `\nType: Local Emulator Client (Requires running emulator process on ${config.emulatorHost || "localhost:8080"})${
              config.authEmulatorHost ? `\nAuth Emulator: ${config.authEmulatorHost}` : ""
            }`
          : ""
    }`;

    if (config.readOnly) {
      this.iconPath = new vscode.ThemeIcon(
        "lock",
        config.environment === "production" ? new vscode.ThemeColor("errorForeground") : undefined
      );
    } else {
      this.iconPath = new vscode.ThemeIcon(
        config.isLocalJson ? "file-code" : config.isEmulator ? "server-process" : "database",
        config.environment === "production"
          ? new vscode.ThemeColor("errorForeground")
          : config.environment === "staging"
            ? new vscode.ThemeColor("editorWarning.foreground")
            : undefined
      );
    }
  }
}

/**
 * A Tree View item representing the "Cost & Quotas" branch/link of a connection.
 */
export class CostQuotaBranchItem extends Item {
  reference = undefined;

  constructor(public connectionId: string) {
    super("Cost & Quotas", vscode.TreeItemCollapsibleState.None);
    this.id = `costQuota:${connectionId}`;
    this.contextValue = "costQuotaBranch";
    this.iconPath = new vscode.ThemeIcon("graph", new vscode.ThemeColor("charts.green"));
    this.description = "Simulator & Usage";
    this.tooltip = "Firestore Cost Simulator & Quota Usage (Daily free allowance & capacity planning)";
    this.command = {
      command: "ketrik-firestore-studio.openCostSimulator",
      title: "Open Cost Simulator",
      arguments: [{ connectionId }],
    };
  }
}
