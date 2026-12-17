import * as vscode from "vscode";
import { AppHostingBackend } from "../../appHosting/types";
import { getConnectionMeta, Item } from "./baseItem";

/**
 * A Tree View item representing the Firebase App Hosting branch of a cloud connection.
 */
export class AppHostingBranchItem extends Item {
  reference = undefined;

  constructor(public connectionId: string) {
    super("App Hosting", vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `appHosting:${connectionId}`;
    const { substrate, access } = getConnectionMeta(connectionId);
    this.contextValue = `appHostingBranch:${substrate}:${access}`;
    this.iconPath = new vscode.ThemeIcon("rocket", new vscode.ThemeColor("charts.orange"));
    this.tooltip = "Firebase App Hosting Backends, Rollouts, Domains, Live Logs & Env/Secrets";
  }
}

/**
 * A Tree View item representing a single Firebase App Hosting Backend.
 */
export class AppHostingBackendItem extends Item {
  reference = undefined;

  constructor(
    public connectionId: string,
    public backend: AppHostingBackend
  ) {
    super(backend.backendId, vscode.TreeItemCollapsibleState.None);
    this.id = `appHostingBackend:${connectionId}:${backend.name}`;
    const { access } = getConnectionMeta(connectionId);
    const hasYaml = backend.localYamlPath ? "hasYaml" : "noYaml";
    this.contextValue = `appHostingBackend:${hasYaml}:${access}`;

    const rolloutState = backend.latestRollout?.state;
    let statusTag = "";
    let iconName = "rocket";
    let iconColor: vscode.ThemeColor = new vscode.ThemeColor("charts.orange");

    if (rolloutState === "PROGRESSING" || rolloutState === "PENDING_BUILD" || rolloutState === "QUEUED") {
      statusTag = "⏳ Deploying";
      iconName = "sync~spin";
      iconColor = new vscode.ThemeColor("charts.yellow");
    } else if (rolloutState === "FAILED") {
      statusTag = "⚠️ Failed";
      iconName = "error";
      iconColor = new vscode.ThemeColor("charts.red");
    } else if (rolloutState === "SUCCEEDED") {
      statusTag = "● Live";
      iconName = "rocket";
      iconColor = new vscode.ThemeColor("charts.green");
    }

    this.description = [backend.location, backend.environment, statusTag].filter(Boolean).join(" • ");
    this.iconPath = new vscode.ThemeIcon(iconName, iconColor);

    const tooltipLines = [
      `Backend: ${backend.backendId}`,
      `Region: ${backend.location}`,
    ];
    if (backend.uri) {
      tooltipLines.push(`URL: https://${backend.uri.replace(/^https?:\/\//i, "")}`);
    }
    if (backend.environment) {
      tooltipLines.push(`Environment: ${backend.environment}`);
    }
    if (backend.codebase?.repository) {
      tooltipLines.push(
        `Repository: ${backend.codebase.repository}${
          backend.codebase.rootDirectory ? ` (${backend.codebase.rootDirectory})` : ""
        }`
      );
    }
    if (backend.runServiceId) {
      tooltipLines.push(`Cloud Run Service: ${backend.runServiceId}`);
    }
    if (rolloutState) {
      tooltipLines.push(`Latest Rollout: ${rolloutState}`);
    }
    if (backend.localYamlPath) {
      tooltipLines.push(`Workspace Config: ${backend.localYamlPath}`);
    }
    this.tooltip = tooltipLines.join("\n");

    this.command = {
      command: "ketrik-firestore-studio.openAppHostingDashboard",
      title: "Open App Hosting Dashboard",
      arguments: [this],
    };
  }
}
