import * as vscode from "vscode";
import { ServiceAccountAuditItem } from "../../identity/types";
import { getConnectionMeta, Item } from "./baseItem";

/**
 * A Tree View item representing the GCP Identity & Keyless Posture branch of a cloud connection.
 */
export class IdentityPostureBranchItem extends Item {
  reference = undefined;

  constructor(public connectionId: string) {
    super("Identity & Keyless Posture", vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `identityPosture:${connectionId}`;
    const { substrate, access } = getConnectionMeta(connectionId);
    this.contextValue = `identityPostureBranch:${substrate}:${access}`;
    this.iconPath = new vscode.ThemeIcon("shield", new vscode.ThemeColor("charts.blue"));
    this.tooltip =
      "Read-only GCP Identity, Service Accounts, Static Keys, Naming, Least-Privilege & Keyless Posture audit";
  }
}

/**
 * Summary leaf node rendered inside the Identity & Keyless Posture branch.
 */
export class IdentitySummaryNodeItem extends Item {
  reference = undefined;

  constructor(
    public connectionId: string,
    idSuffix: string,
    label: string,
    description: string,
    iconName: string,
    iconColor: string,
    focusTab: "overview" | "accounts" | "services" | "blueprint",
    filterMode?: string
  ) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.id = `identitySummary:${connectionId}:${idSuffix}`;
    this.description = description;
    this.contextValue = "identitySummaryNode";
    this.iconPath = new vscode.ThemeIcon(iconName, new vscode.ThemeColor(iconColor));
    this.tooltip = `${label}${description ? ` — ${description}` : ""}\nClick to open Identity & Keyless Posture Dashboard`;
    this.command = {
      command: "ketrik-firestore-studio.openIdentityPostureDashboard",
      title: "Open Identity & Keyless Posture Dashboard",
      arguments: [{ connectionId, focusTab, filterMode }],
    };
  }
}

/**
 * Tree View item representing a single audited Service Account.
 */
export class IdentityServiceAccountTreeItem extends Item {
  reference = undefined;

  constructor(
    public connectionId: string,
    public account: ServiceAccountAuditItem
  ) {
    super(account.accountId, vscode.TreeItemCollapsibleState.None);
    this.id = `identitySA:${connectionId}:${account.email}`;
    const activeKeys = account.userManagedKeys.filter((k) => !k.disabled);
    const hasOverdue = activeKeys.some(
      (k) => k.ageStatus === "overdue" || k.ageStatus === "expired"
    );
    const { access } = getConnectionMeta(connectionId);
    this.contextValue = `identityServiceAccount:${activeKeys.length > 0 ? "hasKeys" : "keyless"}:${access}`;

    const badges: string[] = [];
    if (activeKeys.length > 0) {
      badges.push(hasOverdue ? `⚠ ${activeKeys.length} key(s) overdue` : `🔑 ${activeKeys.length} key(s)`);
    }
    if (account.privilegeAudit.status === "overprivileged") {
      badges.push("Over-privileged");
    }
    if (account.namingAudit.status === "poor") {
      badges.push("Poor name");
    } else if (account.namingAudit.status === "warning") {
      badges.push("Docs/name");
    }
    if (badges.length === 0) {
      badges.push(account.kind === "google_managed" ? "Google-managed" : "Keyless");
    }
    this.description = badges.join(" • ");

    let iconName = "shield";
    let iconColor = "charts.green";
    if (hasOverdue) {
      iconName = "warning";
      iconColor = "charts.red";
    } else if (activeKeys.length > 0 || account.privilegeAudit.status === "overprivileged") {
      iconName = "key";
      iconColor = "charts.yellow";
    } else if (account.namingAudit.status === "poor") {
      iconName = "info";
      iconColor = "charts.orange";
    }
    this.iconPath = new vscode.ThemeIcon(iconName, new vscode.ThemeColor(iconColor));

    const lines = [
      `Email: ${account.email}`,
      `Kind: ${account.kind}`,
      `Active static keys: ${activeKeys.length}`,
      `Privilege status: ${account.privilegeAudit.status}`,
      `Naming status: ${account.namingAudit.status}`,
    ];
    if (account.displayName) {
      lines.push(`Display Name: ${account.displayName}`);
    }
    if (account.description) {
      lines.push(`Description: ${account.description}`);
    }
    this.tooltip = lines.join("\n");

    this.command = {
      command: "ketrik-firestore-studio.openIdentityPostureDashboard",
      title: "Inspect Service Account",
      arguments: [
        {
          connectionId,
          focusTab: "accounts",
          focusAccountEmail: account.email,
        },
      ],
    };
  }
}
