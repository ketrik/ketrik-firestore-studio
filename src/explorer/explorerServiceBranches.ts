import * as vscode from "vscode";
import { AppHostingService } from "../appHosting/AppHostingService";
import { AuthService } from "../auth/AuthService";
import { CloudFunctionsService } from "../functions/CloudFunctionsService";
import { IdentityPostureService } from "../identity/IdentityPostureService";
import { IndexesService } from "../indexes/indexesService";
import { SecretManagerService } from "../secrets/SecretManagerService";
import { StorageService } from "../storage/storageService";
import {
  AppHostingBackendItem,
  AppHostingBranchItem,
  AuthUserItem,
  AuthUsersBranchItem,
  CloudFunctionGroupItem,
  CloudFunctionItem,
  CloudFunctionsBranchItem,
  CompositeIndexItem,
  CompositeIndexesBranchItem,
  IdentityPostureBranchItem,
  IdentityServiceAccountTreeItem,
  IdentitySummaryNodeItem,
  IndexCollectionGroupItem,
  InfoMessageItem,
  Item,
  SecretManagerBranchItem,
  SecretTreeItem,
  SecretVersionTreeItem,
  ShowMoreAuthUsersItem,
  StorageBucketsBranchItem,
  StorageBucketTreeItem,
  StorageFileTreeItem,
  StorageFolderTreeItem,
} from "./items";

export interface BranchLoaderCallbacks {
  scheduleIndexPoll: (connectionId: string) => void;
  clearIndexPoll: (connectionId: string) => void;
  scheduleFunctionPoll: (connectionId: string) => void;
  clearFunctionPoll: (connectionId: string) => void;
}

export async function loadCompositeIndexesBranch(
  element: CompositeIndexesBranchItem,
  callbacks: BranchLoaderCallbacks
): Promise<Item[]> {
  try {
    const indexesService = IndexesService.getInstance();
    const indexes = await indexesService.listCompositeIndexes(element.connectionId);

    callbacks.clearIndexPoll(element.connectionId);
    if (indexes.some((idx) => idx.state === "CREATING")) {
      callbacks.scheduleIndexPoll(element.connectionId);
    }

    if (indexes.length === 0) {
      return [
        new InfoMessageItem("No composite indexes deployed", "info", "infoMessage", {
          command: "ketrik-firestore-studio.buildCompositeIndex",
          title: "Create Composite Index",
          arguments: [element],
        }),
      ];
    }

    if (indexes.length >= 15) {
      const grouped = new Map<string, typeof indexes>();
      for (const idx of indexes) {
        const arr = grouped.get(idx.collectionGroup) || [];
        arr.push(idx);
        grouped.set(idx.collectionGroup, arr);
      }
      return Array.from(grouped.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([cg, list]) => new IndexCollectionGroupItem(element.connectionId, cg, list));
    }

    return indexes.map((idx) => new CompositeIndexItem(element.connectionId, idx));
  } catch (err: any) {
    vscode.window.showErrorMessage(`Failed to load Firestore composite indexes: ${err.message}`);
    return [];
  }
}

export async function loadCloudFunctionsBranch(
  element: CloudFunctionsBranchItem,
  callbacks: BranchLoaderCallbacks
): Promise<Item[]> {
  try {
    const fnService = CloudFunctionsService.getInstance();
    const discovery = await fnService.listFunctions(element.connectionId);
    const allFns = [...discovery.functions, ...discovery.localOnlyFunctions];

    callbacks.clearFunctionPoll(element.connectionId);
    if (discovery.functions.some((f) => f.state === "DEPLOYING")) {
      callbacks.scheduleFunctionPoll(element.connectionId);
    }

    if (discovery.permissionError && allFns.length === 0) {
      return [
        new InfoMessageItem(
          "Permission needed (Click to open Functions Explorer & gcloud fix)",
          "lock",
          "cloudFunctionsPermission",
          {
            command: "ketrik-firestore-studio.openFunctionsAsTable",
            title: "Open Cloud Functions Explorer",
            arguments: [element],
          }
        ),
      ];
    }

    if (allFns.length === 0) {
      return [
        new InfoMessageItem("No Cloud Functions (v2) discovered", "info", "infoMessage", {
          command: "ketrik-firestore-studio.openFunctionsAsTable",
          title: "Open Cloud Functions Explorer",
          arguments: [element],
        }),
      ];
    }

    if (allFns.length >= 10) {
      const groupLabelFor = (kind: string): string => {
        if (kind === "firestore") return "⚡ Firestore Triggers";
        if (kind === "callable" || kind === "https") return "🌐 HTTPS & Callable";
        if (kind === "schedule" || kind === "pubsub") return "⏰ Scheduled & Pub/Sub";
        if (kind === "auth" || kind === "storage") return "🔐 Auth & Storage";
        return "📡 Other Eventarc";
      };
      const grouped = new Map<string, typeof allFns>();
      for (const fn of allFns) {
        const label = groupLabelFor(fn.triggerKind);
        const arr = grouped.get(label) || [];
        arr.push(fn);
        grouped.set(label, arr);
      }
      return Array.from(grouped.entries()).map(
        ([label, list]) => new CloudFunctionGroupItem(element.connectionId, label, list)
      );
    }

    return allFns.map((fn) => new CloudFunctionItem(element.connectionId, fn));
  } catch (err: any) {
    return [
      new InfoMessageItem(`Functions error: ${(err?.message || err).slice(0, 80)}`, "warning", "infoMessage"),
    ];
  }
}

export async function loadAppHostingBranch(element: AppHostingBranchItem): Promise<Item[]> {
  try {
    const appHostingService = AppHostingService.getInstance();
    const discovery = await appHostingService.listBackends(element.connectionId);

    if (discovery.permissionError && discovery.backends.length === 0) {
      const label =
        discovery.permissionError.status === "api_disabled"
          ? "App Hosting API disabled (Click to open Dashboard & enable command)"
          : discovery.permissionError.status === "auth_required"
            ? "Authentication required (Click to open Dashboard)"
            : "Permission needed (Click to open App Hosting Dashboard)";
      const icon =
        discovery.permissionError.status === "api_disabled"
          ? "cloud-upload"
          : discovery.permissionError.status === "auth_required"
            ? "key"
            : "lock";
      return [
        new InfoMessageItem(label, icon, "appHostingPermission", {
          command: "ketrik-firestore-studio.openAppHostingDashboard",
          title: "Open App Hosting Dashboard",
          arguments: [element],
        }),
      ];
    }

    if (discovery.backends.length === 0) {
      return [
        new InfoMessageItem("No App Hosting backends discovered", "info", "infoMessage", {
          command: "ketrik-firestore-studio.openAppHostingDashboard",
          title: "Open App Hosting Dashboard",
          arguments: [element],
        }),
      ];
    }

    return discovery.backends.map(
      (backend) => new AppHostingBackendItem(element.connectionId, backend)
    );
  } catch (err: any) {
    return [
      new InfoMessageItem(`App Hosting error: ${(err?.message || err).slice(0, 80)}`, "warning", "infoMessage"),
    ];
  }
}

export async function loadIdentityPostureBranch(
  element: IdentityPostureBranchItem
): Promise<Item[]> {
  try {
    const report = await IdentityPostureService.getInstance().getPostureReport(element.connectionId);
    const { summary, collectors, serviceAccounts } = report;

    const allFailed =
      collectors.services.status !== "ok" &&
      collectors.serviceAccounts.status !== "ok" &&
      collectors.iamPolicy.status !== "ok";

    if (allFailed) {
      const label =
        collectors.serviceAccounts.status === "auth_required"
          ? "Authentication required (Click to open Posture Dashboard)"
          : "Permission needed (Click to open Posture Dashboard & gcloud fix)";
      const icon = collectors.serviceAccounts.status === "auth_required" ? "key" : "lock";
      return [
        new InfoMessageItem(label, icon, "identityPosturePermission", {
          command: "ketrik-firestore-studio.openIdentityPostureDashboard",
          title: "Open Identity & Keyless Posture Dashboard",
          arguments: [{ connectionId: element.connectionId, focusTab: "overview" }],
        }),
      ];
    }

    const scoreColor =
      summary.postureScore >= 80
        ? "charts.green"
        : summary.postureScore >= 50
          ? "charts.yellow"
          : "charts.red";

    const items: Item[] = [
      new IdentitySummaryNodeItem(
        element.connectionId,
        "score",
        `Keyless Posture Score: ${summary.postureScore}%`,
        `${summary.enabledServicesCount} APIs`,
        "shield",
        scoreColor,
        "overview"
      ),
      new IdentitySummaryNodeItem(
        element.connectionId,
        "keys",
        `Static Keys: ${summary.totalUserManagedKeys} active`,
        summary.overdueKeysCount > 0 ? `${summary.overdueKeysCount} overdue (>90d)` : `${summary.accountsWithStaticKeys} SA(s)`,
        summary.totalUserManagedKeys > 0 ? "key" : "pass",
        summary.overdueKeysCount > 0 ? "charts.red" : summary.totalUserManagedKeys > 0 ? "charts.yellow" : "charts.green",
        "accounts",
        "static_keys"
      ),
      new IdentitySummaryNodeItem(
        element.connectionId,
        "priv",
        `Over-Privileged SAs: ${summary.overprivilegedAccountsCount}`,
        collectors.iamPolicy.status === "ok" ? "IAM v3" : "Limited access",
        summary.overprivilegedAccountsCount > 0 ? "warning" : "pass",
        summary.overprivilegedAccountsCount > 0 ? "charts.orange" : "charts.green",
        "accounts",
        "overprivileged"
      ),
      new IdentitySummaryNodeItem(
        element.connectionId,
        "naming",
        `Naming & Docs Issues: ${summary.namingIssueAccountsCount}`,
        `${summary.customServiceAccounts} custom SA(s)`,
        summary.namingIssueAccountsCount > 0 ? "edit" : "pass",
        summary.namingIssueAccountsCount > 0 ? "charts.yellow" : "charts.green",
        "accounts",
        "naming"
      ),
    ];

    const flagged = serviceAccounts.filter(
      (sa) =>
        sa.userManagedKeys.some((k) => !k.disabled) ||
        sa.privilegeAudit.status === "overprivileged" ||
        sa.namingAudit.status === "poor" ||
        sa.namingAudit.status === "warning"
    );
    const displayList = (flagged.length > 0 ? flagged : serviceAccounts).slice(0, 15);
    for (const sa of displayList) {
      items.push(new IdentityServiceAccountTreeItem(element.connectionId, sa));
    }

    if (serviceAccounts.length > displayList.length || displayList.length === 0) {
      items.push(
        new IdentitySummaryNodeItem(
          element.connectionId,
          "openAll",
          `Open Full Dashboard (${serviceAccounts.length} total SAs)...`,
          "Blueprint & export",
          "link-external",
          "charts.blue",
          "overview"
        )
      );
    }

    return items;
  } catch (err: any) {
    return [
      new InfoMessageItem(
        `Identity posture error: ${(err?.message || err).slice(0, 80)}`,
        "warning",
        "identityPostureError",
        {
          command: "ketrik-firestore-studio.openIdentityPostureDashboard",
          title: "Open Identity & Keyless Posture Dashboard",
          arguments: [{ connectionId: element.connectionId, focusTab: "overview" }],
        }
      ),
    ];
  }
}

export async function loadStorageBucketsBranch(element: StorageBucketsBranchItem): Promise<Item[]> {
  try {
    const buckets = await StorageService.getInstance().listBuckets(element.connectionId);
    return buckets.map((b) => new StorageBucketTreeItem(element.connectionId, b.name));
  } catch (err: any) {
    vscode.window.showErrorMessage(`Failed to load Cloud Storage buckets: ${err.message}`);
    return [];
  }
}

export async function loadStorageFolderChildren(
  connectionId: string,
  bucketName: string,
  prefix: string,
  kind: "bucket" | "folder"
): Promise<Item[]> {
  try {
    const { folders, files } = await StorageService.getInstance().listFilesAndFolders(
      connectionId,
      bucketName,
      prefix
    );
    const folderItems = folders.map((f) => new StorageFolderTreeItem(connectionId, bucketName, f));
    const fileItems = files.map((f) => new StorageFileTreeItem(connectionId, bucketName, f));
    return [...folderItems, ...fileItems];
  } catch (err: any) {
    vscode.window.showErrorMessage(
      `Failed to load ${kind} contents: ${err.message}`
    );
    return [];
  }
}

export async function loadSecretManagerBranch(element: SecretManagerBranchItem): Promise<Item[]> {
  try {
    const { secrets } = await SecretManagerService.getInstance().listSecrets(element.connectionId);
    if (secrets.length === 0) {
      return [
        new InfoMessageItem("No secrets found in this project", "info", "infoMessage", {
          command: "ketrik-firestore-studio.createSecret",
          title: "Create Secret",
          arguments: [element],
        }),
      ];
    }
    return secrets.map((sec) => new SecretTreeItem(element.connectionId, sec));
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    vscode.window.showErrorMessage(`Failed to load Google Secret Manager secrets: ${errMsg}`);
    let actionItem: InfoMessageItem;
    if (errMsg.includes("PERMISSION_DENIED") || errMsg.includes("Permission")) {
      actionItem = new InfoMessageItem("Permission denied (Grant Secret Manager Secret Accessor / Viewer)", "lock", "secretError");
    } else if (errMsg.includes("Could not load the default credentials") || errMsg.includes("authentication required")) {
      actionItem = new InfoMessageItem("Authentication required (Run 'gcloud auth application-default login')", "key", "secretError");
    } else {
      actionItem = new InfoMessageItem(`Error: ${errMsg.slice(0, 80)}`, "warning", "secretError");
    }
    return [actionItem];
  }
}

export async function loadSecretVersionsBranch(element: SecretTreeItem): Promise<Item[]> {
  try {
    const versions = await SecretManagerService.getInstance().listSecretVersions(
      element.connectionId,
      element.secret.id
    );
    if (versions.length === 0) {
      return [
        new InfoMessageItem("No versions available", "info", "infoMessage", {
          command: "ketrik-firestore-studio.addSecretVersion",
          title: "Add Version",
          arguments: [element],
        }),
      ];
    }
    return versions.map((v) => new SecretVersionTreeItem(element.connectionId, v));
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    vscode.window.showErrorMessage(`Failed to load versions for secret '${element.secret.id}': ${errMsg}`);
    return [new InfoMessageItem(`Error loading versions: ${errMsg.slice(0, 80)}`, "warning", "secretError")];
  }
}

export async function loadAuthUsersBranch(
  element: AuthUsersBranchItem,
  authUsersPaging: Map<string, { items: AuthUserItem[]; nextPageToken?: string }>
): Promise<Item[]> {
  try {
    const authService = AuthService.getInstance();
    const pageSize = 25;
    const state = authUsersPaging.get(element.connectionId);

    if (!state) {
      const profileCollection = authService.getProfileCollection(element.connectionId);
      const { users, pageToken } = await authService.listUsers(element.connectionId, pageSize);
      const uids = users.map((u) => u.uid);
      const existingProfiles = await authService.checkProfilesExist(
        element.connectionId,
        uids,
        profileCollection
      );
      const userItems = users.map(
        (u) => new AuthUserItem(u, element.connectionId, existingProfiles.has(u.uid), profileCollection)
      );

      authUsersPaging.set(element.connectionId, {
        items: userItems,
        nextPageToken: pageToken,
      });

      const result: Item[] = [...userItems];
      if (pageToken) {
        result.push(new ShowMoreAuthUsersItem(element.connectionId, pageToken, pageSize));
      }
      return result;
    }

    const result: Item[] = [...state.items];
    if (state.nextPageToken) {
      result.push(new ShowMoreAuthUsersItem(element.connectionId, state.nextPageToken, pageSize));
    }
    return result;
  } catch (err: any) {
    vscode.window.showErrorMessage(`Failed to load Firebase Auth users: ${err.message}`);
    return [];
  }
}
