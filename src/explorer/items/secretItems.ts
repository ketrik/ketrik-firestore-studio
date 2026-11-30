import * as vscode from "vscode";
import { SecretManagerService, SecretMetadata, SecretVersionMetadata } from "../../secrets/SecretManagerService";
import { getConnectionMeta, Item } from "./baseItem";

/**
 * A Tree View item representing the Google Secret Manager branch of a connection.
 */
export class SecretManagerBranchItem extends Item {
  reference = undefined;

  constructor(public connectionId: string) {
    super("Google Secret Manager", vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `secrets:${connectionId}`;
    const { access } = getConnectionMeta(connectionId);
    this.contextValue = `secretManagerBranch:${access}`;
    this.iconPath = new vscode.ThemeIcon("key", new vscode.ThemeColor("charts.yellow"));
    this.tooltip = "Google Cloud Secret Manager — Secrets & Version Management";
  }
}

/**
 * A Tree View item representing an individual Google Secret Manager secret.
 */
export class SecretTreeItem extends Item {
  reference = undefined;

  constructor(
    public connectionId: string,
    public secret: SecretMetadata
  ) {
    super(secret.id, vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `secret:${connectionId}:${secret.id}`;
    const { access } = getConnectionMeta(connectionId);
    this.contextValue = `secretItem:${access}`;
    const isLocked = SecretManagerService.getInstance().isSecretLocked(connectionId, secret.id);
    this.iconPath = new vscode.ThemeIcon(isLocked ? "lock" : "shield-lock", new vscode.ThemeColor("charts.yellow"));
    this.description = `${isLocked ? "🔒 Locked • " : ""}[${secret.replicationType || "automatic"}]`;
    this.tooltip = [
      `Secret: ${secret.id}`,
      `Resource: ${secret.name}`,
      `Project: ${secret.projectId}`,
      `Replication: ${secret.replicationType || "automatic"}`,
      secret.locations?.length ? `Locations: ${secret.locations.join(", ")}` : undefined,
      secret.createTime ? `Created: ${secret.createTime}` : undefined,
    ]
      .filter(Boolean)
      .join("\n");
  }
}

/**
 * A Tree View item representing a specific version of a Google Secret Manager secret.
 */
export class SecretVersionTreeItem extends Item {
  reference = undefined;

  constructor(
    public connectionId: string,
    public version: SecretVersionMetadata
  ) {
    const label = `Version ${version.versionId}`;
    super(label, vscode.TreeItemCollapsibleState.None);
    this.id = `secretVersion:${connectionId}:${version.secretId}:${version.versionId}`;

    const isEnabled = version.state === "ENABLED";
    const isDisabled = version.state === "DISABLED";
    const isDestroyed = version.state === "DESTROYED";

    const { access } = getConnectionMeta(connectionId);
    const baseCtx = isEnabled
      ? "secretVersionEnabled"
      : isDisabled
        ? "secretVersionDisabled"
        : "secretVersionDestroyed";
    this.contextValue = `${baseCtx}:${access}`;

    let icon = "symbol-variable";
    let iconColor: vscode.ThemeColor | undefined;
    if (isEnabled) {
      icon = "pass-filled";
      iconColor = new vscode.ThemeColor("charts.green");
    } else if (isDisabled) {
      icon = "circle-slash";
      iconColor = new vscode.ThemeColor("charts.orange");
    } else if (isDestroyed) {
      icon = "trash";
      iconColor = new vscode.ThemeColor("charts.red");
    }

    this.iconPath = new vscode.ThemeIcon(icon, iconColor);
    this.description = `[${version.state}]`;
    this.tooltip = [
      `Secret: ${version.secretId}`,
      `Version: ${version.versionId}`,
      `State: ${version.state}`,
      `Resource: ${version.name}`,
      version.createTime ? `Created: ${version.createTime}` : undefined,
      version.destroyTime ? `Destroyed: ${version.destroyTime}` : undefined,
    ]
      .filter(Boolean)
      .join("\n");

    if (isEnabled) {
      this.command = {
        command: "ketrik-firestore-studio.inspectSecretPayload",
        title: "Inspect Secret Payload",
        arguments: [this],
      };
    }
  }
}
