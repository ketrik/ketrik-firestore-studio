import * as vscode from "vscode";
import { getConnectionMeta, Item } from "./baseItem";

/**
 * A Tree View item representing the Authentication & Users branch of a connection.
 */
export class AuthUsersBranchItem extends Item {
  reference = undefined;

  constructor(public connectionId: string) {
    super("Authentication (Users & Claims)", vscode.TreeItemCollapsibleState.Collapsed);
    this.id = `auth:${connectionId}`;
    const { access } = getConnectionMeta(connectionId);
    this.contextValue = `authBranch:${access}`;
    this.iconPath = new vscode.ThemeIcon("shield", new vscode.ThemeColor("charts.purple"));
    this.tooltip = "Firebase Authentication Users & Custom Claims";
  }
}

/**
 * A Tree View item representing an individual Firebase Auth User.
 */
export class AuthUserItem extends Item {
  reference = undefined;

  constructor(
    public user: import("firebase-admin/auth").UserRecord,
    public connectionId: string,
    public hasProfileDoc = false,
    public profileCollection = "users"
  ) {
    const label = user.email || user.displayName || user.phoneNumber || user.uid;
    super(label, vscode.TreeItemCollapsibleState.None);

    this.id = `authUser:${connectionId}:${user.uid}`;
    const { access } = getConnectionMeta(connectionId);
    const profileState = hasProfileDoc ? "hasProfile" : "noProfile";
    this.contextValue = `authUser:${profileState}:${access}`;

    const claims = user.customClaims || {};
    const claimKeys = Object.keys(claims);
    let claimsLabel = "";
    if (claims.admin === true) {
      claimsLabel = "🛡️ admin";
    } else if (claims.role) {
      claimsLabel = `🔑 ${claims.role}`;
    } else if (claimKeys.length > 0) {
      claimsLabel = `⚙️ ${claimKeys.length} claims`;
    }

    const docStatus = hasProfileDoc ? "📄 Profile exists" : "⚠️ No Profile doc";
    this.description = [claimsLabel, docStatus].filter(Boolean).join(" • ");

    this.tooltip = [
      `User: ${label}`,
      `UID: ${user.uid}`,
      user.email ? `Email: ${user.email} (${user.emailVerified ? "Verified" : "Unverified"})` : "",
      user.displayName ? `Name: ${user.displayName}` : "",
      user.disabled ? "Status: ⛔ Disabled" : "Status: Active",
      claimsLabel ? `Custom Claims: ${JSON.stringify(claims)}` : "Custom Claims: (none)",
      `Firestore Profile: ${hasProfileDoc ? `Found in /${profileCollection}` : `Not found in /${profileCollection}`}`,
    ]
      .filter(Boolean)
      .join("\n");

    this.iconPath = new vscode.ThemeIcon(
      user.disabled ? "circle-slash" : "person",
      user.customClaims?.admin
        ? new vscode.ThemeColor("charts.red")
        : hasProfileDoc
          ? new vscode.ThemeColor("charts.green")
          : new vscode.ThemeColor("charts.yellow")
    );

    this.command = {
      command: "ketrik-firestore-studio.openAuthUserClaims",
      title: "Edit Custom Claims",
      arguments: [this],
    };
  }
}

/**
 * A Tree View item representing "Load more users" for paginating through thousands of Auth users.
 */
export class ShowMoreAuthUsersItem extends Item {
  reference = undefined;

  constructor(
    public connectionId: string,
    public pageToken: string,
    pageSize: number
  ) {
    super(`Load ${pageSize} more users...`, vscode.TreeItemCollapsibleState.None);
    this.id = `authShowMore:${connectionId}:${pageToken}`;
    this.iconPath = new vscode.ThemeIcon("more");
    this.command = {
      command: "ketrik-firestore-studio.showMoreAuthUsers",
      title: "Load More Users",
      arguments: [connectionId],
    };
  }
}
