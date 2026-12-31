import { getIdentityDashboardClientScript } from "./identityDashboardClientScript";
import { getIdentityDashboardStyles } from "./identityDashboardStyles";

function escapeHtmlServer(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface IdentityDashboardHtmlMeta {
  connName: string;
  connectionId: string;
  projectId: string;
}

export function getIdentityDashboardHtml(meta: IdentityDashboardHtmlMeta): string {
  const safeName = escapeHtmlServer(meta.connName);
  const safeProject = escapeHtmlServer(meta.projectId);
  const safeConnId = escapeHtmlServer(meta.connectionId);
  const connTitle = `Connection ID: ${safeConnId} • Project: ${safeProject}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:;">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Identity &amp; Keyless Posture: ${safeName}</title>
  <style>
    ${getIdentityDashboardStyles()}
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="title-area">
      <h1><span>🛡</span> <span>GCP Identity &amp; Keyless Posture</span></h1>
      <span class="badge" title="${connTitle}">${safeName}</span>
      <span class="badge" title="${connTitle}">${safeProject}</span>
      <span class="badge badge-readonly">READ-ONLY AUDIT</span>
    </div>
    <div class="toolbar-actions">
      <button id="btnOpenIamConsole" class="secondary">↗ IAM Console</button>
      <button id="btnOpenWifConsole" class="secondary">↗ WIF Pools</button>
      <button id="btnExportMd" class="secondary">📄 Export MD</button>
      <button id="btnExportJson" class="secondary">{ } Export JSON</button>
      <button id="btnRefresh">🔄 Refresh</button>
    </div>
  </div>

  <div class="container">
    <div id="loadingState" class="loading-state">
      <div class="spinner"></div>
      <div>Scanning enabled GCP services, service accounts, static keys, and IAM policy v3...</div>
    </div>

    <div id="errorState" class="error-banner" style="display:none;"></div>

    <div id="appContent" style="display:none;">
      <div id="collectorBanners" class="collector-banners"></div>

      <div id="kpiGrid" class="kpi-grid"></div>

      <div class="tabs">
        <button class="tab-btn active" data-tab="overview">Overview &amp; Recommendations</button>
        <button class="tab-btn" data-tab="accounts">Service Accounts &amp; Keys (<span id="tabCountAccounts">0</span>)</button>
        <button class="tab-btn" data-tab="services">Enabled GCP Services (<span id="tabCountServices">0</span>)</button>
        <button class="tab-btn" data-tab="blueprint">Minimal-Privilege SA Blueprint</button>
      </div>

      <!-- Tab 1: Overview & Recommendations -->
      <section id="tab-overview" class="tab-panel active">
        <div class="benefits-strip">
          <div class="benefit-card">
            <h3>🔑 Keyless Access to GCP APIs</h3>
            <p>Replace static JSON keys with short-lived STS tokens via Workload Identity Federation or GKE Metadata Server — nothing to leak or manually rotate.</p>
          </div>
          <div class="benefit-card">
            <h3>📜 Auditability via Cloud Audit Logs</h3>
            <p>Federated calls record exact <span class="mono">principalSubject</span> and delegation chains instead of opaque shared service account keys.</p>
          </div>
          <div class="benefit-card">
            <h3>🎯 Attribute-Based Access Control (ABAC)</h3>
            <p>Grant least-privilege IAM roles dynamically using external claims, CEL <span class="mono">attributeCondition</span>, and IAM Policy Conditions.</p>
          </div>
        </div>

        <div id="recommendationsList" class="rec-list"></div>

        <div id="federatedSection" class="federated-box" style="display:none;">
          <h3>Active Federated Principals in Project IAM (<span id="federatedCount">0</span>)</h3>
          <div id="federatedList"></div>
        </div>

        <div class="phase-note">
          <strong>Phase 1 (Read-Only Foundation):</strong> Ketrik Firestore Studio never mints or stores private key material locally. Key rotation, disable, and deletion buttons open the exact GCP Console page. Upcoming phases add WIF/GKE ABAC inspector (Phase 2), cross-GCP resource mapping, unused SA cleanup &amp; VM consolidation (Phase 3), and Cloud Audit Logs traceability (Phase 4).
        </div>
      </section>

      <!-- Tab 2: Service Accounts & Keys -->
      <section id="tab-accounts" class="tab-panel">
        <div class="filter-bar">
          <input type="text" id="saSearch" placeholder="Filter by email, display name, description, or role..." />
          <button class="filter-pill active" data-filter="all">All</button>
          <button class="filter-pill" data-filter="static_keys">Static Keys</button>
          <button class="filter-pill" data-filter="overprivileged">Over-Privileged</button>
          <button class="filter-pill" data-filter="naming">Naming &amp; Docs</button>
          <button class="filter-pill" data-filter="default_managed">Default / Managed</button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Service Account</th>
                <th>Kind</th>
                <th>Static Keys</th>
                <th>Privileges</th>
                <th>Naming &amp; Docs</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="saTableBody"></tbody>
          </table>
        </div>

        <div id="saDetailDrawer" class="detail-drawer"></div>
      </section>

      <!-- Tab 3: Enabled GCP Services -->
      <section id="tab-services" class="tab-panel">
        <div class="filter-bar">
          <input type="text" id="svcSearch" placeholder="Filter enabled GCP services / APIs..." />
          <button class="filter-pill active" data-svc-cat="all">All</button>
          <button class="filter-pill" data-svc-cat="data_firebase">Data &amp; Firebase</button>
          <button class="filter-pill" data-svc-cat="compute_runtime">Compute &amp; Runtime</button>
          <button class="filter-pill" data-svc-cat="security_iam">Security &amp; IAM</button>
          <button class="filter-pill" data-svc-cat="observability">Observability</button>
          <button class="filter-pill" data-svc-cat="networking">Networking</button>
          <button class="filter-pill" data-svc-cat="other">Other</button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Service API</th>
                <th>Title</th>
                <th>Category</th>
              </tr>
            </thead>
            <tbody id="svcTableBody"></tbody>
          </table>
        </div>
      </section>

      <!-- Tab 4: Minimal-Privilege SA Blueprint -->
      <section id="tab-blueprint" class="tab-panel">
        <div class="blueprint-layout">
          <div class="panel-box">
            <h3 style="margin:0 0 8px;">Workload Presets</h3>
            <div class="preset-row">
              <button class="secondary btn-xs preset-btn" data-preset="firestore">Firestore Worker</button>
              <button class="secondary btn-xs preset-btn" data-preset="function">Cloud Function</button>
              <button class="secondary btn-xs preset-btn" data-preset="apphosting">App Hosting</button>
              <button class="secondary btn-xs preset-btn" data-preset="gke">GKE Pod / WIF</button>
              <button class="secondary btn-xs preset-btn" data-preset="analytics">Read-Only Analytics</button>
            </div>

            <div class="form-field">
              <label for="bpWorkload">Workload / Purpose</label>
              <input type="text" id="bpWorkload" value="invoice-worker" placeholder="e.g. invoice-worker, auth-sync" />
            </div>
            <div class="form-field">
              <label for="bpServiceType">Runtime / Service Type</label>
              <select id="bpServiceType">
                <option value="fn">Cloud Function (fn)</option>
                <option value="run">Cloud Run (run)</option>
                <option value="vm">Compute VM (vm)</option>
                <option value="gke">GKE Workload (gke)</option>
                <option value="web">App Hosting (web)</option>
                <option value="ci">CI/CD WIF (ci)</option>
                <option value="job">Batch Job (job)</option>
              </select>
            </div>
            <div class="form-field">
              <label for="bpEnv">Environment</label>
              <select id="bpEnv">
                <option value="prod">prod</option>
                <option value="staging">staging</option>
                <option value="dev">dev</option>
              </select>
            </div>
            <div class="form-field">
              <label for="bpOwner">Owner / Team Email</label>
              <input type="text" id="bpOwner" value="platform-team@example.com" placeholder="team@company.com" />
            </div>
            <div class="form-field">
              <label>Minimal Roles (zero primitive roles)</label>
              <div id="bpRolesList" class="role-checks"></div>
            </div>
          </div>

          <div class="panel-box">
            <h3 style="margin:0 0 6px;">Generated Keyless Service Account Blueprint</h3>
            <div class="muted" style="font-size:12px;margin-bottom:10px;">
              Enforces deterministic <span class="mono">&lt;workload&gt;-&lt;service&gt;-&lt;env&gt;-sa</span> naming (6–30 chars), structured owner/purpose description, minimal IAM roles, and <strong>zero static keys</strong>.
            </div>
            <div>
              <strong>Account ID:</strong> <span id="bpAccountId" class="mono"></span><br/>
              <strong>Email:</strong> <span id="bpEmail" class="mono"></span><br/>
              <strong>Description:</strong> <span id="bpDescription" class="muted"></span>
            </div>

            <div class="snippet-header">
              <strong>gcloud CLI Snippet</strong>
              <button id="btnCopyBpGcloud" class="secondary btn-xs">📋 Copy gcloud</button>
            </div>
            <div id="bpGcloudCode" class="code-box"></div>

            <div class="snippet-header">
              <strong>Terraform HCL Snippet</strong>
              <button id="btnCopyBpTf" class="secondary btn-xs">📋 Copy Terraform</button>
            </div>
            <div id="bpTfCode" class="code-box"></div>
          </div>
        </div>
      </section>
    </div>
  </div>

  <div id="toast" class="toast"></div>

  <script>
    ${getIdentityDashboardClientScript()}
  </script>
</body>
</html>`;
}
