import * as vscode from "vscode";
import { CloudFunctionMetadata } from "../../functions/types";
import { getConnectionMeta, Item } from "./baseItem";

/**
 * A Tree View item representing the Cloud Functions (2nd Gen) branch of a connection.
 */
export class CloudFunctionsBranchItem extends Item {
  reference = undefined;

  constructor(public connectionId: string) {
    super("Cloud Functions (v2)", vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `functions:${connectionId}`;
    const { substrate, access } = getConnectionMeta(connectionId);
    this.contextValue = `cloudFunctionsBranch:${substrate}:${access}`;
    this.iconPath = new vscode.ThemeIcon("zap", new vscode.ThemeColor("charts.yellow"));
    this.tooltip = "Google Cloud Functions (2nd Gen / Eventarc & Emulator) + Live Log Listener";
  }
}

/**
 * A Tree View item grouping Cloud Functions by trigger category when a project has many functions.
 */
export class CloudFunctionGroupItem extends Item {
  reference = undefined;

  constructor(
    public connectionId: string,
    public groupLabel: string,
    public functions: CloudFunctionMetadata[]
  ) {
    super(groupLabel, vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `functionGroup:${connectionId}:${groupLabel}`;
    this.contextValue = "cloudFunctionGroup";
    const failedCount = functions.filter((f) => f.state === "FAILED").length;
    const deployingCount = functions.filter((f) => f.state === "DEPLOYING").length;
    const parts = [`${functions.length} fn${functions.length === 1 ? "" : "s"}`];
    if (deployingCount > 0) parts.push(`⏳ ${deployingCount} deploying`);
    if (failedCount > 0) parts.push(`⚠️ ${failedCount} failed`);
    this.description = parts.join(" • ");
    this.iconPath = new vscode.ThemeIcon("folder", new vscode.ThemeColor("charts.yellow"));
    this.tooltip = `${groupLabel}: ${functions.length} Cloud Function(s)`;
  }
}

/**
 * A Tree View item representing an individual Cloud Function (2nd Gen / Emulator).
 */
export class CloudFunctionItem extends Item {
  reference = undefined;

  constructor(
    public connectionId: string,
    public fn: CloudFunctionMetadata
  ) {
    super(fn.shortName, vscode.TreeItemCollapsibleState.None);
    this.id = `function:${connectionId}:${fn.name}`;
    const { access } = getConnectionMeta(connectionId);
    this.contextValue = `cloudFunction:${fn.triggerKind}:${fn.sourceLocation ? "hasSource" : "noSource"}:${access}`;

    const genTag = fn.environment === "GEN_1" ? "[Legacy v1]" : "v2";
    const stateTag =
      fn.state === "DEPLOYING"
        ? "⏳ Deploying"
        : fn.state === "FAILED"
          ? "⚠️ Failed"
          : fn.syncStatus === "Local Only"
            ? "💻 Local Only"
            : "";

    this.description = [genTag, fn.triggerSummary, fn.region, stateTag]
      .filter(Boolean)
      .join(" • ");

    let iconName = "zap";
    let iconColor: vscode.ThemeColor | undefined = new vscode.ThemeColor("charts.yellow");
    if (fn.state === "DEPLOYING") {
      iconName = "sync~spin";
      iconColor = new vscode.ThemeColor("charts.yellow");
    } else if (fn.state === "FAILED") {
      iconName = "error";
      iconColor = new vscode.ThemeColor("charts.red");
    } else if (fn.triggerKind === "callable" || fn.triggerKind === "https") {
      iconName = "globe";
      iconColor = new vscode.ThemeColor("charts.blue");
    } else if (fn.triggerKind === "schedule") {
      iconName = "watch";
      iconColor = new vscode.ThemeColor("charts.purple");
    } else if (fn.triggerKind === "pubsub" || fn.triggerKind === "eventarc") {
      iconName = "pulse";
      iconColor = new vscode.ThemeColor("charts.green");
    } else if (fn.triggerKind === "storage") {
      iconName = "cloud";
      iconColor = new vscode.ThemeColor("charts.purple");
    } else if (fn.triggerKind === "auth") {
      iconName = "shield";
      iconColor = new vscode.ThemeColor("charts.purple");
    }

    this.iconPath = new vscode.ThemeIcon(iconName, iconColor);

    const tooltipLines = [
      `Function: ${fn.shortName} (${fn.environment === "GEN_1" ? "1st Gen Legacy" : "2nd Gen / Cloud Run"})`,
      `State: ${fn.state}`,
      `Region: ${fn.region}`,
      `Trigger: ${fn.triggerSummary}`,
    ];
    if (fn.firestoreTrigger) {
      tooltipLines.push(`Database: ${fn.firestoreTrigger.database}`);
      tooltipLines.push(`Pattern: ${fn.firestoreTrigger.documentPattern}`);
    }
    if (fn.runtime) tooltipLines.push(`Runtime: ${fn.runtime}`);
    if (fn.availableMemory || fn.timeoutSeconds) {
      tooltipLines.push(
        `Compute: ${fn.availableMemory || "default"} RAM • ${fn.timeoutSeconds || 60}s timeout • concurrency ${fn.maxInstanceRequestConcurrency ?? 80}`
      );
    }
    if (fn.uri) tooltipLines.push(`URL: ${fn.uri}`);
    if (fn.secretEnvironmentVariables && fn.secretEnvironmentVariables.length > 0) {
      tooltipLines.push(
        `Secrets: ${fn.secretEnvironmentVariables.map((s) => `${s.key}→${s.secret}`).join(", ")}`
      );
    }
    if (fn.sourceLocation) {
      tooltipLines.push(`Workspace Source: ${fn.sourceLocation.filePath}:${fn.sourceLocation.line}`);
    }
    this.tooltip = tooltipLines.join("\n");

    this.command = {
      command: "ketrik-firestore-studio.inspectCloudFunction",
      title: "Inspect Cloud Function",
      arguments: [this],
    };
  }
}
