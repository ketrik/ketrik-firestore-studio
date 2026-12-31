export function getIdentityDashboardClientScript(): string {
  return `
  (function () {
    const vscode = acquireVsCodeApi();

    const ROLE_OPTIONS = [
      { role: "roles/datastore.user", label: "roles/datastore.user — Firestore read/write" },
      { role: "roles/datastore.viewer", label: "roles/datastore.viewer — Firestore read-only" },
      { role: "roles/logging.logWriter", label: "roles/logging.logWriter — Write logs" },
      { role: "roles/monitoring.metricWriter", label: "roles/monitoring.metricWriter — Write metrics" },
      { role: "roles/secretmanager.secretAccessor", label: "roles/secretmanager.secretAccessor — Read secrets" },
      { role: "roles/storage.objectViewer", label: "roles/storage.objectViewer — Storage read-only" },
      { role: "roles/storage.objectAdmin", label: "roles/storage.objectAdmin — Storage object CRUD" },
      { role: "roles/pubsub.publisher", label: "roles/pubsub.publisher — Publish Pub/Sub" },
      { role: "roles/pubsub.subscriber", label: "roles/pubsub.subscriber — Subscribe Pub/Sub" },
      { role: "roles/cloudtrace.agent", label: "roles/cloudtrace.agent — Write traces" },
      { role: "roles/run.invoker", label: "roles/run.invoker — Invoke Cloud Run / v2 Fn" },
      { role: "roles/firebaseauth.viewer", label: "roles/firebaseauth.viewer — Read Auth users" },
      { role: "roles/iam.serviceAccountTokenCreator", label: "roles/iam.serviceAccountTokenCreator — Impersonate / signBlob" }
    ];

    const PRESETS = {
      firestore: {
        workload: "data-worker",
        serviceType: "run",
        env: "prod",
        roles: ["roles/datastore.user", "roles/logging.logWriter"]
      },
      function: {
        workload: "order-handler",
        serviceType: "fn",
        env: "prod",
        roles: ["roles/datastore.user", "roles/logging.logWriter", "roles/secretmanager.secretAccessor"]
      },
      apphosting: {
        workload: "storefront",
        serviceType: "web",
        env: "prod",
        roles: ["roles/datastore.user", "roles/logging.logWriter", "roles/secretmanager.secretAccessor", "roles/storage.objectViewer"]
      },
      gke: {
        workload: "checkout-api",
        serviceType: "gke",
        env: "prod",
        roles: ["roles/datastore.user", "roles/logging.logWriter", "roles/monitoring.metricWriter", "roles/cloudtrace.agent"]
      },
      analytics: {
        workload: "report-reader",
        serviceType: "job",
        env: "prod",
        roles: ["roles/datastore.viewer", "roles/logging.logWriter"]
      }
    };

    const BENEFIT_LABELS = {
      keyless_access: "Keyless API Access",
      auditability: "Cloud Audit Logs",
      abac: "ABAC",
      least_privilege: "Least Privilege",
      naming_hygiene: "Naming Hygiene"
    };

    const KIND_LABELS = {
      custom: "Custom",
      default_compute: "Default Compute",
      default_appengine: "Default App Engine",
      firebase_adminsdk: "Firebase Admin SDK",
      google_managed: "Google-managed"
    };

    const CAT_LABELS = {
      data_firebase: "Data & Firebase",
      compute_runtime: "Compute & Runtime",
      security_iam: "Security & IAM",
      observability: "Observability",
      networking: "Networking",
      other: "Other"
    };

    let state = {
      report: null,
      activeTab: "overview",
      saFilter: "all",
      saSearch: "",
      svcCategory: "all",
      svcSearch: "",
      selectedEmail: null,
      bpRoles: new Set(["roles/datastore.user", "roles/logging.logWriter"])
    };

    function esc(val) {
      return String(val == null ? "" : val)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    function showToast(msg) {
      const el = document.getElementById("toast");
      if (!el) return;
      el.textContent = msg;
      el.classList.add("show");
      setTimeout(() => el.classList.remove("show"), 1800);
    }

    function copyText(text, label) {
      vscode.postMessage({ command: "copyText", text: text });
      showToast(label || "Copied to clipboard");
    }

    function openConsole(url) {
      if (!url) return;
      vscode.postMessage({ command: "openExternal", url: url });
    }

    function switchTab(tab) {
      state.activeTab = tab;
      document.querySelectorAll(".tab-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-tab") === tab);
      });
      document.querySelectorAll(".tab-panel").forEach((panel) => {
        panel.classList.toggle("active", panel.id === "tab-" + tab);
      });
    }

    function renderCollectorBanners() {
      const container = document.getElementById("collectorBanners");
      if (!container || !state.report) return;
      const entries = [
        ["Enabled Services", state.report.collectors.services],
        ["Service Accounts", state.report.collectors.serviceAccounts],
        ["Static Keys", state.report.collectors.keys],
        ["IAM Policy v3", state.report.collectors.iamPolicy]
      ];
      const parts = [];
      for (const [label, st] of entries) {
        if (!st || (st.status === "ok" && !st.message)) continue;
        const isInfo = st.status === "ok";
        parts.push(
          '<div class="perm-banner ' + (isInfo ? "perm-banner-info" : "") + '">' +
            '<div class="perm-banner-head">' +
              '<span><strong>' + esc(label) + ':</strong> ' + esc(st.message || st.status) + '</span>' +
              (st.gcloudCommand
                ? '<button class="secondary btn-xs copy-cmd-btn" data-copy="' + esc(st.gcloudCommand) + '">📋 Copy gcloud fix</button>'
                : "") +
            '</div>' +
            (st.gcloudCommand ? '<div class="code-box">' + esc(st.gcloudCommand) + '</div>' : "") +
          '</div>'
        );
      }
      container.innerHTML = parts.join("");
      container.querySelectorAll(".copy-cmd-btn").forEach((btn) => {
        btn.addEventListener("click", () => copyText(btn.getAttribute("data-copy"), "Copied gcloud command"));
      });
    }

    function renderKpis() {
      const el = document.getElementById("kpiGrid");
      if (!el || !state.report) return;
      const s = state.report.summary;
      const scoreClass = s.postureScore >= 80 ? "score-good" : s.postureScore >= 50 ? "score-warn" : "score-bad";
      const cards = [
        {
          label: "Keyless Posture Score",
          value: '<span class="' + scoreClass + '">' + s.postureScore + '%</span>',
          sub: "Keyless 45% • Least-Priv 35% • Naming 20%"
        },
        {
          label: "Enabled GCP Services",
          value: String(s.enabledServicesCount),
          sub: state.report.collectors.services.status === "ok" ? "Active APIs" : "Limited access"
        },
        {
          label: "Service Accounts",
          value: String(s.totalServiceAccounts),
          sub: s.customServiceAccounts + " custom • " + s.accountsWithStaticKeys + " with keys"
        },
        {
          label: "Active Static Keys",
          value: '<span class="' + (s.totalUserManagedKeys > 0 ? (s.overdueKeysCount > 0 ? "score-bad" : "score-warn") : "score-good") + '">' + s.totalUserManagedKeys + '</span>',
          sub: s.overdueKeysCount > 0 ? s.overdueKeysCount + " overdue/expired (>90d)" : "No overdue keys"
        },
        {
          label: "Over-Privileged SAs",
          value: '<span class="' + (s.overprivilegedAccountsCount > 0 ? "score-bad" : "score-good") + '">' + s.overprivilegedAccountsCount + '</span>',
          sub: "Primitive or broad admin roles"
        },
        {
          label: "Naming & Docs Issues",
          value: '<span class="' + (s.namingIssueAccountsCount > 0 ? "score-warn" : "score-good") + '">' + s.namingIssueAccountsCount + '</span>',
          sub: "Custom & Firebase Admin SAs"
        }
      ];
      el.innerHTML = cards.map((c) =>
        '<div class="kpi-card">' +
          '<div class="kpi-label">' + esc(c.label) + '</div>' +
          '<div class="kpi-value">' + c.value + '</div>' +
          '<div class="kpi-sub">' + esc(c.sub) + '</div>' +
        '</div>'
      ).join("");
    }

    function renderRecommendations() {
      const el = document.getElementById("recommendationsList");
      if (!el || !state.report) return;
      const recs = state.report.recommendations || [];
      el.innerHTML = recs.map((r) => {
        const benefitPills = (r.benefits || []).map((b) =>
          '<span class="pill pill-info">' + esc(BENEFIT_LABELS[b] || b) + '</span>'
        ).join("");
        const affectedHtml = r.affectedAccounts && r.affectedAccounts.length > 0
          ? '<div class="affected-list">Affected (' + r.affectedAccounts.length + '): ' +
              esc(r.affectedAccounts.slice(0, 6).join(", ")) +
              (r.affectedAccounts.length > 6 ? " … +" + (r.affectedAccounts.length - 6) + " more" : "") +
            '</div>'
          : "";
        const gcloudHtml = r.gcloudCommand
          ? '<div class="code-box">' + esc(r.gcloudCommand) + '</div>'
          : "";
        return (
          '<div class="rec-card sev-' + esc(r.severity) + '">' +
            '<div class="rec-header">' +
              '<div class="rec-title">' + esc(r.title) + '</div>' +
              '<span class="pill pill-' + esc(r.severity) + '">' + esc(r.severity.toUpperCase()) + '</span>' +
            '</div>' +
            '<div class="muted">' + esc(r.summary) + '</div>' +
            '<div class="rec-meta">' + benefitPills + '</div>' +
            affectedHtml +
            gcloudHtml +
            '<div class="rec-actions">' +
              (r.consoleUrl
                ? '<button class="secondary btn-xs rec-open-url" data-url="' + esc(r.consoleUrl) + '">↗ ' + esc(r.consoleLabel || "Open in Console") + '</button>'
                : "") +
              (r.gcloudCommand
                ? '<button class="secondary btn-xs rec-copy-cmd" data-copy="' + esc(r.gcloudCommand) + '">📋 Copy gcloud</button>'
                : "") +
            '</div>' +
          '</div>'
        );
      }).join("");

      el.querySelectorAll(".rec-open-url").forEach((btn) => {
        btn.addEventListener("click", () => openConsole(btn.getAttribute("data-url")));
      });
      el.querySelectorAll(".rec-copy-cmd").forEach((btn) => {
        btn.addEventListener("click", () => copyText(btn.getAttribute("data-copy"), "Copied gcloud snippet"));
      });

      const fedSec = document.getElementById("federatedSection");
      const fedCount = document.getElementById("federatedCount");
      const fedList = document.getElementById("federatedList");
      const fed = state.report.federatedMembers || [];
      if (fedSec && fedCount && fedList) {
        if (fed.length === 0) {
          fedSec.style.display = "none";
        } else {
          fedSec.style.display = "block";
          fedCount.textContent = String(fed.length);
          fedList.innerHTML = fed.map((m) =>
            '<div style="padding:6px 0;border-bottom:1px solid var(--border);">' +
              '<div class="mono">' + esc(m.member) + '</div>' +
              '<div class="role-chip-list" style="margin-top:4px;">' +
                m.roles.map((r) => '<span class="badge">' + esc(r.role) + (r.hasCondition ? ' • CEL' : '') + '</span>').join("") +
              '</div>' +
            '</div>'
          ).join("");
        }
      }
    }

    function matchesSaFilter(sa) {
      const f = state.saFilter;
      if (f === "static_keys" && !sa.userManagedKeys.some((k) => !k.disabled)) return false;
      if (f === "overprivileged" && sa.privilegeAudit.status !== "overprivileged") return false;
      if (f === "naming" && sa.namingAudit.status !== "poor" && sa.namingAudit.status !== "warning") return false;
      if (f === "default_managed" && sa.kind === "custom") return false;

      const q = state.saSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        sa.email.toLowerCase().includes(q) ||
        sa.displayName.toLowerCase().includes(q) ||
        sa.description.toLowerCase().includes(q) ||
        sa.roles.some((r) => r.role.toLowerCase().includes(q))
      );
    }

    function renderSaTable() {
      const body = document.getElementById("saTableBody");
      if (!body || !state.report) return;
      const rows = (state.report.serviceAccounts || []).filter(matchesSaFilter);
      if (rows.length === 0) {
        body.innerHTML = '<tr><td colspan="6" class="empty-cell">No service accounts match the current filter.</td></tr>';
        return;
      }

      body.innerHTML = rows.map((sa) => {
        const activeKeys = sa.userManagedKeys.filter((k) => !k.disabled);
        const overdue = activeKeys.some((k) => k.ageStatus === "overdue" || k.ageStatus === "expired");
        const maxAge = activeKeys.reduce((m, k) => (k.ageDays != null && k.ageDays > m ? k.ageDays : m), -1);
        const keyCell = activeKeys.length === 0
          ? '<span class="pill pill-good">Keyless</span>'
          : '<span class="pill ' + (overdue ? "pill-overdue" : "pill-aging") + '">' +
              activeKeys.length + ' active' + (maxAge >= 0 ? ' (max ' + maxAge + 'd)' : '') +
            '</span>' + (sa.keyCountWarning ? ' <span class="pill pill-critical">≥8/10</span>' : '');

        const privLabel = sa.privilegeAudit.status === "overprivileged"
          ? "Over-privileged"
          : sa.privilegeAudit.status === "review"
            ? "Review"
            : "Minimal";
        const namingLabel = sa.namingAudit.status === "good"
          ? "Good"
          : sa.namingAudit.status === "warning"
            ? "Docs/Warn"
            : sa.namingAudit.status === "poor"
              ? "Poor"
              : "Exempt";

        const isSelected = state.selectedEmail === sa.email;
        return (
          '<tr class="sa-row ' + (isSelected ? "selected" : "") + '" data-email="' + esc(sa.email) + '">' +
            '<td>' +
              '<div class="mono" style="font-weight:600;">' + esc(sa.accountId) + (sa.disabled ? ' <span class="pill pill-disabled">DISABLED</span>' : '') + '</div>' +
              '<div class="muted" style="font-size:11px;">' + esc(sa.displayName || sa.email) + '</div>' +
            '</td>' +
            '<td><span class="badge">' + esc(KIND_LABELS[sa.kind] || sa.kind) + '</span></td>' +
            '<td>' + keyCell + '</td>' +
            '<td><span class="pill pill-' + esc(sa.privilegeAudit.status) + '">' + esc(privLabel) + '</span>' +
              '<div class="muted" style="font-size:11px;margin-top:2px;">' + sa.roles.length + ' role(s)</div>' +
            '</td>' +
            '<td><span class="pill pill-' + esc(sa.namingAudit.status) + '">' + esc(namingLabel) + '</span></td>' +
            '<td>' +
              '<button class="secondary btn-xs sa-keys-btn" data-url="' + esc(sa.consoleKeysUrl) + '" title="Rotate, disable, or delete keys in GCP Console">↗ Keys</button>' +
            '</td>' +
          '</tr>'
        );
      }).join("");

      body.querySelectorAll(".sa-row").forEach((tr) => {
        tr.addEventListener("click", (ev) => {
          if (ev.target && ev.target.closest && ev.target.closest(".sa-keys-btn")) return;
          state.selectedEmail = tr.getAttribute("data-email");
          renderSaTable();
          renderSaDetail();
        });
      });
      body.querySelectorAll(".sa-keys-btn").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          openConsole(btn.getAttribute("data-url"));
        });
      });
    }

    function renderSaDetail() {
      const drawer = document.getElementById("saDetailDrawer");
      if (!drawer || !state.report) return;
      const sa = (state.report.serviceAccounts || []).find((a) => a.email === state.selectedEmail);
      if (!sa) {
        drawer.classList.remove("open");
        drawer.innerHTML = "";
        return;
      }
      drawer.classList.add("open");

      const keysHtml = sa.userManagedKeys.length === 0
        ? '<div class="muted">No user-managed static keys detected (keyless runtime / federation ready).</div>'
        : '<table style="margin-top:6px;"><thead><tr><th>Key ID</th><th>Created</th><th>Age</th><th>Status</th></tr></thead><tbody>' +
            sa.userManagedKeys.map((k) =>
              '<tr>' +
                '<td class="mono">' + esc(k.keyId.slice(0, 12)) + '…</td>' +
                '<td>' + esc(k.validAfterTime ? k.validAfterTime.slice(0, 10) : "—") + '</td>' +
                '<td>' + esc(k.ageDays != null ? k.ageDays + "d" : "—") + '</td>' +
                '<td><span class="pill pill-' + esc(k.ageStatus) + '">' + esc(k.ageStatus.toUpperCase()) + '</span></td>' +
              '</tr>'
            ).join("") +
          '</tbody></table>';

      const rolesHtml = sa.roles.length === 0
        ? '<div class="muted">No project-level IAM bindings found (may have resource-level bindings inspected in Phase 3).</div>'
        : '<div class="role-chip-list">' + sa.roles.map((r) =>
            '<span class="pill ' +
              (r.severity === "primitive" ? "pill-critical" : r.severity === "broad_admin" ? "pill-high" : r.severity === "sensitive" ? "pill-medium" : "pill-muted") +
            '" title="' + esc(r.conditionExpression || "") + '">' +
              esc(r.role) + (r.hasCondition ? ' • CEL' : '') +
            '</span>'
          ).join("") + '</div>';

      const namingIssuesHtml = sa.namingAudit.issues.length === 0
        ? '<div class="pill pill-good">' + (sa.namingAudit.status === "exempt" ? "Exempt (Google/Default SA)" : "Meets naming & description guidelines") + '</div>'
        : '<ul class="issue-list">' + sa.namingAudit.issues.map((i) => '<li>' + esc(i) + '</li>').join("") + '</ul>' +
          (sa.namingAudit.suggestedName
            ? '<div style="margin-top:6px;font-size:11.5px;"><strong>Suggested Replacement ID:</strong> <span class="mono">' + esc(sa.namingAudit.suggestedName) + '</span> ' +
              '<span class="muted">(SA IDs are immutable — create replacement, migrate, disable old)</span></div>'
            : "") +
          (sa.namingAudit.suggestedDescription
            ? '<div style="margin-top:4px;font-size:11.5px;"><strong>Description Template:</strong> <span class="mono">' + esc(sa.namingAudit.suggestedDescription) + '</span></div>'
            : "");

      const privSuggestionsHtml = sa.privilegeAudit.suggestions.length === 0
        ? '<div class="pill pill-good">Least-privilege baseline looks clean</div>'
        : '<ul class="issue-list">' + sa.privilegeAudit.suggestions.map((i) => '<li>' + esc(i) + '</li>').join("") + '</ul>';

      drawer.innerHTML =
        '<div class="detail-header">' +
          '<div>' +
            '<div class="mono" style="font-size:14px;font-weight:700;">' + esc(sa.email) + '</div>' +
            '<div class="muted" style="font-size:12px;">' + esc(sa.description || "No description provided.") + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button class="secondary btn-xs drawer-ext" data-url="' + esc(sa.consoleKeysUrl) + '">🔑 Rotate / Manage Keys in Console</button>' +
            '<button class="secondary btn-xs drawer-ext" data-url="' + esc(sa.consoleDetailsUrl) + '">↗ SA Details</button>' +
            '<button class="secondary btn-xs drawer-ext" data-url="' + esc(sa.consoleLogsUrl) + '">📜 Audit Logs</button>' +
            '<button class="secondary btn-xs" id="btnCloseDrawer">✕ Close</button>' +
          '</div>' +
        '</div>' +
        '<div class="detail-grid">' +
          '<div class="detail-section"><h4>User-Managed Static Keys (' + sa.userManagedKeys.length + ')</h4>' + keysHtml + '</div>' +
          '<div class="detail-section"><h4>Project-Level IAM Roles (' + sa.roles.length + ')</h4>' + rolesHtml + '</div>' +
          '<div class="detail-section"><h4>Naming &amp; Documentation Audit</h4>' + namingIssuesHtml + '</div>' +
          '<div class="detail-section"><h4>Least-Privilege Recommendations</h4>' + privSuggestionsHtml + '</div>' +
        '</div>';

      drawer.querySelectorAll(".drawer-ext").forEach((btn) => {
        btn.addEventListener("click", () => openConsole(btn.getAttribute("data-url")));
      });
      const closeBtn = document.getElementById("btnCloseDrawer");
      if (closeBtn) {
        closeBtn.addEventListener("click", () => {
          state.selectedEmail = null;
          renderSaTable();
          renderSaDetail();
        });
      }
    }

    function renderServicesTable() {
      const body = document.getElementById("svcTableBody");
      if (!body || !state.report) return;
      const q = state.svcSearch.trim().toLowerCase();
      const rows = (state.report.enabledServices || []).filter((s) => {
        if (state.svcCategory !== "all" && s.category !== state.svcCategory) return false;
        if (!q) return true;
        return s.serviceName.toLowerCase().includes(q) || s.title.toLowerCase().includes(q);
      });
      if (rows.length === 0) {
        body.innerHTML = '<tr><td colspan="3" class="empty-cell">No enabled services match the current filter.</td></tr>';
        return;
      }
      body.innerHTML = rows.map((s) =>
        '<tr>' +
          '<td class="mono">' + esc(s.serviceName) + '</td>' +
          '<td>' + esc(s.title) + '</td>' +
          '<td><span class="badge">' + esc(CAT_LABELS[s.category] || s.category) + '</span></td>' +
        '</tr>'
      ).join("");
    }

    function sanitizeSlug(raw) {
      return String(raw || "")
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
    }

    function renderBlueprintRoles() {
      const el = document.getElementById("bpRolesList");
      if (!el) return;
      el.innerHTML = ROLE_OPTIONS.map((opt) =>
        '<label>' +
          '<input type="checkbox" class="bp-role-cb" value="' + esc(opt.role) + '" ' +
            (state.bpRoles.has(opt.role) ? "checked" : "") + ' />' +
          '<span>' + esc(opt.label) + '</span>' +
        '</label>'
      ).join("");
      el.querySelectorAll(".bp-role-cb").forEach((cb) => {
        cb.addEventListener("change", () => {
          const val = cb.value;
          if (cb.checked) state.bpRoles.add(val);
          else state.bpRoles.delete(val);
          updateBlueprint();
        });
      });
    }

    function updateBlueprint() {
      const projectId = (state.report && state.report.projectId) || "<PROJECT_ID>";
      const workload = (document.getElementById("bpWorkload")?.value || "").trim() || "api";
      const serviceType = (document.getElementById("bpServiceType")?.value || "").trim() || "fn";
      const env = (document.getElementById("bpEnv")?.value || "").trim() || "prod";
      const owner = (document.getElementById("bpOwner")?.value || "").trim() || "<team-email>";
      const roles = Array.from(state.bpRoles);

      const w = sanitizeSlug(workload) || "workload";
      const s = sanitizeSlug(serviceType) || "app";
      const e = sanitizeSlug(env) || "prod";
      const suffix = "-" + s + "-" + e + "-sa";
      let accountId = (w + suffix).replace(/-+/g, "-").replace(/^-+/, "");
      if (accountId.length > 30) {
        const maxW = Math.max(1, 30 - suffix.length);
        accountId = (w.slice(0, maxW).replace(/-+$/g, "") || "app") + suffix;
      }
      if (accountId.length > 30) accountId = accountId.slice(0, 30).replace(/-+$/g, "");
      if (!/^[a-z]/.test(accountId)) accountId = ("sa-" + accountId).slice(0, 30).replace(/-+$/g, "");
      if (accountId.length < 6) accountId = (accountId + "-app-sa").slice(0, 30).padEnd(6, "0");

      const email = accountId + "@" + projectId + ".iam.gserviceaccount.com";
      const displayName = (workload + " " + serviceType + " (" + env + ")").replace(/\\s+/g, " ").trim();
      const description = "Purpose: " + workload + " on " + serviceType + " | Env: " + env + " | Owner: " + owner + " | Auth: Keyless";

      const gcloudLines = [
        "# Create a cleanly named, minimal-privilege, KEYLESS service account",
        "# (Do NOT create static JSON keys; attach to runtime or federate via WIF/GKE WI)",
        'gcloud iam service-accounts create "' + accountId + '" \\\\',
        '  --project="' + projectId + '" \\\\',
        '  --display-name="' + displayName.replace(/"/g, '\\\\"') + '" \\\\',
        '  --description="' + description.replace(/"/g, '\\\\"') + '"'
      ];
      if (roles.length > 0) {
        gcloudLines.push("", "# Grant minimal required roles");
        for (const r of roles) {
          gcloudLines.push(
            'gcloud projects add-iam-policy-binding "' + projectId + '" \\\\',
            '  --member="serviceAccount:' + email + '" \\\\',
            '  --role="' + r + '"'
          );
        }
      }

      const tfName = accountId.replace(/-/g, "_");
      const tfLines = [
        "# Keyless minimal-privilege service account (zero static keys)",
        'resource "google_service_account" "' + tfName + '" {',
        '  project      = "' + projectId + '"',
        '  account_id   = "' + accountId + '"',
        '  display_name = "' + displayName.replace(/"/g, '\\\\"') + '"',
        '  description  = "' + description.replace(/"/g, '\\\\"') + '"',
        "}"
      ];
      for (const r of roles) {
        const rs = sanitizeSlug(r.replace(/^roles\\//, "")).replace(/-/g, "_");
        tfLines.push(
          "",
          'resource "google_project_iam_member" "' + tfName + "_" + rs + '" {',
          '  project = "' + projectId + '"',
          '  role    = "' + r + '"',
          '  member  = "serviceAccount:\${google_service_account.' + tfName + '.email}"',
          "}"
        );
      }

      const accEl = document.getElementById("bpAccountId");
      const emailEl = document.getElementById("bpEmail");
      const descEl = document.getElementById("bpDescription");
      const gEl = document.getElementById("bpGcloudCode");
      const tEl = document.getElementById("bpTfCode");
      if (accEl) accEl.textContent = accountId;
      if (emailEl) emailEl.textContent = email;
      if (descEl) descEl.textContent = description;
      if (gEl) gEl.textContent = gcloudLines.join("\\n");
      if (tEl) tEl.textContent = tfLines.join("\\n");
    }

    function renderAll() {
      if (!state.report) return;
      document.getElementById("loadingState").style.display = "none";
      document.getElementById("errorState").style.display = "none";
      document.getElementById("appContent").style.display = "block";
      document.getElementById("tabCountAccounts").textContent = String(state.report.summary.totalServiceAccounts);
      document.getElementById("tabCountServices").textContent = String(state.report.summary.enabledServicesCount);

      renderCollectorBanners();
      renderKpis();
      renderRecommendations();
      renderSaTable();
      renderSaDetail();
      renderServicesTable();
      updateBlueprint();
    }

    function applyNavigation(focusTab, focusAccountEmail, filterMode) {
      if (filterMode) {
        state.saFilter = filterMode;
        document.querySelectorAll("[data-filter]").forEach((p) => {
          p.classList.toggle("active", p.getAttribute("data-filter") === filterMode);
        });
      }
      if (focusAccountEmail) {
        state.selectedEmail = focusAccountEmail;
      }
      if (focusTab) {
        switchTab(focusTab);
      }
      if (state.report) {
        renderSaTable();
        renderSaDetail();
      }
    }

    // Wire static controls
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
    });

    document.querySelectorAll("[data-filter]").forEach((pill) => {
      pill.addEventListener("click", () => {
        state.saFilter = pill.getAttribute("data-filter") || "all";
        document.querySelectorAll("[data-filter]").forEach((p) => p.classList.toggle("active", p === pill));
        renderSaTable();
      });
    });

    document.getElementById("saSearch")?.addEventListener("input", (ev) => {
      state.saSearch = ev.target.value || "";
      renderSaTable();
    });

    document.querySelectorAll("[data-svc-cat]").forEach((pill) => {
      pill.addEventListener("click", () => {
        state.svcCategory = pill.getAttribute("data-svc-cat") || "all";
        document.querySelectorAll("[data-svc-cat]").forEach((p) => p.classList.toggle("active", p === pill));
        renderServicesTable();
      });
    });

    document.getElementById("svcSearch")?.addEventListener("input", (ev) => {
      state.svcSearch = ev.target.value || "";
      renderServicesTable();
    });

    ["bpWorkload", "bpServiceType", "bpEnv", "bpOwner"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", updateBlueprint);
      document.getElementById(id)?.addEventListener("change", updateBlueprint);
    });

    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-preset");
        const p = PRESETS[key];
        if (!p) return;
        document.getElementById("bpWorkload").value = p.workload;
        document.getElementById("bpServiceType").value = p.serviceType;
        document.getElementById("bpEnv").value = p.env;
        state.bpRoles = new Set(p.roles);
        renderBlueprintRoles();
        updateBlueprint();
      });
    });

    document.getElementById("btnCopyBpGcloud")?.addEventListener("click", () => {
      copyText(document.getElementById("bpGcloudCode")?.textContent || "", "Copied gcloud script");
    });
    document.getElementById("btnCopyBpTf")?.addEventListener("click", () => {
      copyText(document.getElementById("bpTfCode")?.textContent || "", "Copied Terraform HCL");
    });

    document.getElementById("btnRefresh")?.addEventListener("click", () => {
      document.getElementById("loadingState").style.display = "block";
      document.getElementById("appContent").style.display = "none";
      vscode.postMessage({ command: "refresh" });
    });
    document.getElementById("btnExportMd")?.addEventListener("click", () => {
      vscode.postMessage({ command: "exportMarkdown" });
    });
    document.getElementById("btnExportJson")?.addEventListener("click", () => {
      vscode.postMessage({ command: "exportJson" });
    });
    document.getElementById("btnOpenIamConsole")?.addEventListener("click", () => {
      const pid = (state.report && state.report.projectId) || "";
      if (pid) openConsole("https://console.cloud.google.com/iam-admin/serviceaccounts?project=" + encodeURIComponent(pid));
    });
    document.getElementById("btnOpenWifConsole")?.addEventListener("click", () => {
      const pid = (state.report && state.report.projectId) || "";
      if (pid) openConsole("https://console.cloud.google.com/iam-admin/workload-identity-pools?project=" + encodeURIComponent(pid));
    });

    window.addEventListener("message", (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === "init") {
        state.report = msg.report;
        renderBlueprintRoles();
        renderAll();
        applyNavigation(msg.focusTab, msg.focusAccountEmail, msg.filterMode);
      } else if (msg.type === "navigate") {
        applyNavigation(msg.focusTab, msg.focusAccountEmail, msg.filterMode);
      } else if (msg.type === "error") {
        document.getElementById("loadingState").style.display = "none";
        const errEl = document.getElementById("errorState");
        errEl.style.display = "block";
        errEl.textContent = msg.message || "Failed to load identity posture report.";
      }
    });

    renderBlueprintRoles();
    vscode.postMessage({ command: "ready" });
  })();
  `;
}
