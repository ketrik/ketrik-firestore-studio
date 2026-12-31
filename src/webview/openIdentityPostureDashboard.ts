import * as vscode from "vscode";
import { ConnectionManager } from "../connections/ConnectionManager";
import { IdentityPostureService } from "../identity/IdentityPostureService";
import { IdentityPostureReport } from "../identity/types";
import { getIdentityDashboardHtml } from "./identityDashboard/identityDashboardHtml";

export interface OpenIdentityPostureDashboardOptions {
  connectionId: string;
  focusTab?: "overview" | "accounts" | "services" | "blueprint";
  focusAccountEmail?: string;
  filterMode?: string;
}

const activePanels = new Map<string, vscode.WebviewPanel>();
const ALLOWED_CONSOLE_PREFIX = "https://console.cloud.google.com/";

function generateMarkdownReport(report: IdentityPostureReport): string {
  const s = report.summary;
  const lines: string[] = [
    `# GCP Identity & Keyless Posture Report: ${report.connectionName}`,
    `**Generated:** ${report.generatedAt}  `,
    `**Project ID:** \`${report.projectId}\`  `,
    `**Mode:** Read-Only Audit (no private keys minted locally)`,
    ``,
    `## Summary KPIs`,
    `| Metric | Value |`,
    `| :--- | :--- |`,
    `| Keyless Posture Score | **${s.postureScore}%** |`,
    `| Enabled GCP Services | ${s.enabledServicesCount} |`,
    `| Service Accounts | ${s.totalServiceAccounts} (${s.customServiceAccounts} custom) |`,
    `| Accounts With Static Keys | ${s.accountsWithStaticKeys} |`,
    `| Active User-Managed Keys | ${s.totalUserManagedKeys} (${s.overdueKeysCount} overdue/expired >90d) |`,
    `| Over-Privileged Accounts | ${s.overprivilegedAccountsCount} |`,
    `| Naming & Documentation Issues | ${s.namingIssueAccountsCount} |`,
    ``,
    `## Prioritized Recommendations`,
  ];

  for (const r of report.recommendations) {
    lines.push(
      `### [${r.severity.toUpperCase()}] ${r.title}`,
      `- **Benefits:** ${r.benefits.join(", ")}`,
      `- **Summary:** ${r.summary}`
    );
    if (r.affectedAccounts.length > 0) {
      lines.push(`- **Affected Accounts (${r.affectedAccounts.length}):** ${r.affectedAccounts.map((e) => `\`${e}\``).join(", ")}`);
    }
    if (r.consoleUrl) {
      lines.push(`- **GCP Console:** ${r.consoleUrl}`);
    }
    if (r.gcloudCommand) {
      lines.push("", "```bash", r.gcloudCommand, "```");
    }
    lines.push("");
  }

  lines.push(
    `## Service Account Inventory`,
    `| Account ID | Kind | Active Keys | Privileges | Naming | Roles |`,
    `| :--- | :--- | :--- | :--- | :--- | :--- |`
  );
  for (const sa of report.serviceAccounts) {
    const activeKeys = sa.userManagedKeys.filter((k) => !k.disabled);
    const maxAge = activeKeys.reduce((m, k) => (k.ageDays !== null && k.ageDays > m ? k.ageDays : m), -1);
    const keyDesc = activeKeys.length === 0 ? "Keyless" : `${activeKeys.length}${maxAge >= 0 ? ` (max ${maxAge}d)` : ""}`;
    lines.push(
      `| \`${sa.accountId}\` | ${sa.kind} | ${keyDesc} | ${sa.privilegeAudit.status} | ${sa.namingAudit.status} | ${sa.roles.length} |`
    );
  }

  const flaggedKeys = report.serviceAccounts.flatMap((sa) =>
    sa.userManagedKeys.map((k) => ({ email: sa.email, key: k }))
  );
  if (flaggedKeys.length > 0) {
    lines.push(
      ``,
      `## User-Managed Static Keys`,
      `| Service Account | Key ID | Created | Age (Days) | Status | Console |`,
      `| :--- | :--- | :--- | :--- | :--- | :--- |`
    );
    for (const item of flaggedKeys) {
      lines.push(
        `| \`${item.email}\` | \`${item.key.keyId.slice(0, 12)}…\` | ${item.key.validAfterTime?.slice(0, 10) || "—"} | ${item.key.ageDays ?? "—"} | ${item.key.ageStatus.toUpperCase()} | [Manage Keys](${item.key.consoleUrl}) |`
      );
    }
  }

  const namingIssues = report.serviceAccounts.filter(
    (sa) => sa.namingAudit.status === "poor" || sa.namingAudit.status === "warning"
  );
  if (namingIssues.length > 0) {
    lines.push(``, `## Naming & Documentation Findings`);
    for (const sa of namingIssues) {
      lines.push(
        `- **\`${sa.email}\`** (${sa.namingAudit.status})${
          sa.namingAudit.suggestedName ? ` → suggested replacement ID: \`${sa.namingAudit.suggestedName}\`` : ""
        }`
      );
      for (const issue of sa.namingAudit.issues) {
        lines.push(`  - ${issue}`);
      }
    }
  }

  return lines.join("\n");
}

export async function openIdentityPostureDashboard(
  options: OpenIdentityPostureDashboardOptions
): Promise<void> {
  const { connectionId, focusTab, focusAccountEmail, filterMode } = options;
  const connMgr = ConnectionManager.getInstance();
  const conn = connMgr.getConnection(connectionId);
  if (!conn) {
    vscode.window.showErrorMessage(`Connection '${connectionId}' not found.`);
    return;
  }
  if (conn.isEmulator || conn.isLocalJson) {
    vscode.window.showWarningMessage(
      "GCP Identity & Keyless Posture is only available for cloud Firebase/GCP connections."
    );
    return;
  }

  const projectId = connMgr.getEffectiveProjectId(conn);
  if (!projectId) {
    vscode.window.showWarningMessage(
      `Unable to determine GCP Project ID for connection '${conn.name}'. Set 'projectId' in connection settings.`
    );
    return;
  }

  const existing = activePanels.get(connectionId);
  if (existing) {
    existing.reveal(vscode.ViewColumn.One);
    existing.webview.postMessage({
      type: "navigate",
      focusTab,
      focusAccountEmail,
      filterMode,
    });
    return;
  }

  const retainContextWhenHidden = vscode.workspace
    .getConfiguration("ketrik-firestore-studio")
    .get<boolean>("retainWebviewTabs", true);

  const panel = vscode.window.createWebviewPanel(
    "ketrikIdentityPostureDashboard",
    `Identity Posture: ${conn.name}`,
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden,
    }
  );
  activePanels.set(connectionId, panel);

  let isDisposed = false;
  let lastReport: IdentityPostureReport | undefined;
  const service = IdentityPostureService.getInstance();

  panel.webview.html = getIdentityDashboardHtml({
    connName: conn.name,
    connectionId: conn.id,
    projectId,
  });

  const loadAndSend = async (forceRefresh: boolean, initial: boolean) => {
    try {
      const report = await service.getPostureReport(connectionId, forceRefresh);
      lastReport = report;
      if (isDisposed) return;
      panel.webview.postMessage({
        type: "init",
        report,
        focusTab: initial ? focusTab : undefined,
        focusAccountEmail: initial ? focusAccountEmail : undefined,
        filterMode: initial ? filterMode : undefined,
      });
    } catch (err: any) {
      if (isDisposed) return;
      panel.webview.postMessage({
        type: "error",
        message: err?.message || String(err),
      });
    }
  };

  const msgSub = panel.webview.onDidReceiveMessage(async (msg) => {
    if (!msg || typeof msg.command !== "string") return;

    if (msg.command === "ready") {
      await loadAndSend(false, true);
      return;
    }

    if (msg.command === "refresh") {
      await loadAndSend(true, false);
      return;
    }

    if (msg.command === "copyText" && typeof msg.text === "string") {
      await vscode.env.clipboard.writeText(msg.text);
      return;
    }

    if (msg.command === "openExternal" && typeof msg.url === "string") {
      if (msg.url.startsWith(ALLOWED_CONSOLE_PREFIX)) {
        await vscode.env.openExternal(vscode.Uri.parse(msg.url));
      } else {
        vscode.window.showWarningMessage("Blocked external URL outside Google Cloud Console.");
      }
      return;
    }

    if (msg.command === "exportJson") {
      try {
        const report = lastReport || (await service.getPostureReport(connectionId));
        const doc = await vscode.workspace.openTextDocument({
          content: JSON.stringify(report, null, 2),
          language: "json",
        });
        await vscode.window.showTextDocument(doc, { preview: false });
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to export JSON report: ${err?.message || err}`);
      }
      return;
    }

    if (msg.command === "exportMarkdown") {
      try {
        const report = lastReport || (await service.getPostureReport(connectionId));
        const doc = await vscode.workspace.openTextDocument({
          content: generateMarkdownReport(report),
          language: "markdown",
        });
        await vscode.window.showTextDocument(doc, { preview: false });
      } catch (err: any) {
        vscode.window.showErrorMessage(`Failed to export Markdown report: ${err?.message || err}`);
      }
    }
  });

  panel.onDidDispose(() => {
    isDisposed = true;
    activePanels.delete(connectionId);
    msgSub.dispose();
  });
}
