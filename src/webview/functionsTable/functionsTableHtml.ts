import { getFunctionsTableClientScript } from "./functionsTableClientScript";
import { getFunctionsTableStyles } from "./functionsTableStyles";

function escapeHtmlServer(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getFunctionsTableHtml(connName: string, connectionId: string): string {
  const safeName = escapeHtmlServer(connName);
  const safeConnId = escapeHtmlServer(connectionId);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https:; font-src data:;">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Cloud Functions (v2): ${safeName}</title>
  <style>
    ${getFunctionsTableStyles()}
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="title-area">
      <h1><span>⚡</span> <span>Cloud Functions (2nd Gen)</span></h1>
      <span class="badge">${safeName}</span>
      <span class="badge badge-substrate" title="Connection ID">${safeConnId}</span>
      <span id="envBadge" class="badge" style="display:none;"></span>
      <span id="readOnlyBadge" class="badge" style="display:none; background:rgba(241,76,76,0.18); color:#f14c4c; border:1px solid rgba(241,76,76,0.45); font-weight:600;">🔒 READ-ONLY</span>
    </div>
    <div class="toolbar-actions">
      <button id="btnListenAll" class="secondary">📡 Listen All Logs</button>
      <button id="btnOpenOutput" class="secondary">📺 Output Panel</button>
      <button id="btnRefresh">🔄 Refresh</button>
    </div>
  </div>

  <div id="permBanner" class="perm-banner">
    <div class="perm-banner-head">
      <span id="permMessage">Permission required</span>
      <button id="btnCopyPermCmd" class="btn-xs secondary">📋 Copy gcloud Command</button>
    </div>
    <div id="permGcloud" class="perm-code"></div>
  </div>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">Deployed Functions</div>
      <div class="kpi-value"><span id="kpiTotal">0</span> <span class="kpi-sub" id="kpiGenSplit"></span></div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Firestore Triggers</div>
      <div class="kpi-value"><span id="kpiFirestore">0</span> <span class="kpi-sub">Eventarc</span></div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">HTTPS &amp; Callable</div>
      <div class="kpi-value"><span id="kpiHttp">0</span> <span class="kpi-sub">Endpoints</span></div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">24h Invocations</div>
      <div class="kpi-value"><span id="kpiInvocations">—</span> <span class="kpi-sub" id="kpiErrors"></span></div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Workspace Drift</div>
      <div class="kpi-value"><span id="kpiLocalOnly">0</span> <span class="kpi-sub">Local Only</span></div>
    </div>
  </div>

  <div class="filter-bar">
    <div class="pill-group" id="triggerPills">
      <button class="filter-pill active" data-kind="all">All</button>
      <button class="filter-pill" data-kind="firestore">⚡ Firestore</button>
      <button class="filter-pill" data-kind="http">🌐 HTTPS &amp; Callable</button>
      <button class="filter-pill" data-kind="schedule">⏰ Schedule</button>
      <button class="filter-pill" data-kind="async">📨 Pub/Sub &amp; Eventarc</button>
      <button class="filter-pill" data-kind="authstorage">🔐 Auth &amp; Storage</button>
    </div>
    <div class="pill-group">
      <input id="searchInput" type="text" placeholder="🔍 Filter name, path, runtime, secret..." style="width:220px;" />
      <select id="stateFilter">
        <option value="all">All States</option>
        <option value="ACTIVE">Active Only</option>
        <option value="DEPLOYING">Deploying</option>
        <option value="FAILED">Failed</option>
        <option value="Synced">Synced</option>
        <option value="Cloud Only">Cloud Only</option>
        <option value="Local Only">Local Only</option>
        <option value="ERRORS_24H">Has 24h Errors</option>
      </select>
      <select id="regionFilter">
        <option value="all">All Regions</option>
      </select>
    </div>
  </div>

  <div class="table-container">
    <table>
      <thead>
        <tr>
          <th>Function</th>
          <th>Trigger &amp; Target</th>
          <th>Region &amp; Runtime</th>
          <th>Compute &amp; Scaling (v2)</th>
          <th>Secrets &amp; Env</th>
          <th>24h Health</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody id="fnTableBody">
        <tr><td colspan="7" class="empty-msg">⏳ Discovering Cloud Functions (v2)...</td></tr>
      </tbody>
    </table>
  </div>

  <div id="bottomDrawer" class="drawer">
    <div class="drawer-header">
      <div class="drawer-tabs">
        <button class="drawer-tab active" data-tab="logs">📡 Live Logs &amp; Listener</button>
        <button class="drawer-tab" data-tab="runner">▶️ Test &amp; Invoke Runner</button>
        <button class="drawer-tab" data-tab="details">⚙️ Details, Env &amp; Secrets</button>
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <span id="drawerTargetLabel" class="badge" style="display:none;"></span>
        <button id="btnCloseDrawer" class="btn-xs secondary">✕ Close</button>
      </div>
    </div>

    <div class="drawer-body">
      <div id="tab-logs" class="tab-panel">
        <div class="log-toolbar">
          <button id="btnToggleTail" class="btn-xs">▶ Start Live Listen</button>
          <select id="logFnScope">
            <option value="__all__">All Functions</option>
          </select>
          <select id="logSeverity">
            <option value="ALL">All Severities</option>
            <option value="INFO">INFO+</option>
            <option value="WARNING">WARNING+</option>
            <option value="ERROR">ERROR+</option>
          </select>
          <input id="logSearchInput" type="text" placeholder="Filter log text or trace..." style="width:190px; padding:4px 8px; font-size:0.86em;" />
          <label style="font-size:0.84em; display:inline-flex; align-items:center; gap:4px; cursor:pointer;">
            <input id="chkGroupTrace" type="checkbox" /> Group by Trace
          </label>
          <button id="btnClearLogs" class="btn-xs secondary">🧹 Clear</button>
          <button id="btnExportLogs" class="btn-xs secondary">⬇ Export .jsonl</button>
          <span id="tailStatusBadge" class="badge" style="margin-left:auto;">⏸ Idle</span>
        </div>
        <div id="logViewport" class="log-viewport">
          <div class="empty-msg">Select a function's <strong>📡 Listen</strong> button or click <strong>Start Live Listen</strong> to stream Cloud Run / Emulator logs.</div>
        </div>
      </div>

      <div id="tab-runner" class="tab-panel" style="display:none;">
        <div class="runner-grid">
          <div>
            <div style="display:flex; gap:8px; align-items:center; margin-bottom:8px; flex-wrap:wrap;">
              <select id="runnerFnSelect" style="flex:1; min-width:160px;"></select>
              <select id="runnerMode">
                <option value="https">HTTPS (onRequest)</option>
                <option value="callable">Callable (onCall)</option>
                <option value="cloudevent">Firestore CloudEvent (Emulator)</option>
              </select>
              <select id="runnerMethod">
                <option value="POST">POST</option>
                <option value="GET">GET</option>
                <option value="PUT">PUT</option>
                <option value="DELETE">DELETE</option>
              </select>
            </div>
            <div id="runnerHttpControls">
              <div style="display:flex; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
                <input id="runnerPathSuffix" type="text" placeholder="Optional path suffix e.g. /users/123" style="flex:1;" />
                <select id="runnerAuthMode">
                  <option value="none">Auth: None</option>
                  <option value="oidc">Auth: Service Account OIDC</option>
                  <option value="firebaseUser">Auth: Impersonate Firebase User</option>
                </select>
                <button id="btnPickAuthUser" class="btn-xs secondary" style="display:none;">👤 Pick User...</button>
              </div>
              <input id="runnerSelectedUid" type="hidden" />
              <div id="runnerPickedUserNote" style="font-size:0.82em; opacity:0.8; margin-bottom:6px; display:none;"></div>
              <label style="font-size:0.82em; opacity:0.8;">Request Headers (JSON):</label>
              <textarea id="runnerHeaders" class="code-input" style="min-height:54px; margin-bottom:8px;">{"Content-Type": "application/json"}</textarea>
              <label style="font-size:0.82em; opacity:0.8;">Request Body / Callable <code>data</code> (JSON):</label>
              <textarea id="runnerBody" class="code-input">{"hello": "world"}</textarea>
            </div>
            <div id="runnerCloudEventControls" style="display:none;">
              <div style="display:flex; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
                <select id="ceOperation">
                  <option value="CREATE">CREATE</option>
                  <option value="UPDATE">UPDATE</option>
                  <option value="DELETE">DELETE</option>
                  <option value="WRITE">WRITE</option>
                </select>
                <input id="ceDocPath" type="text" placeholder="orders/order_123" style="flex:1;" />
                <button id="btnLoadLiveDoc" class="btn-xs secondary">📄 Load Live Doc</button>
              </div>
              <label style="font-size:0.82em; opacity:0.8;">Before Data JSON (optional):</label>
              <textarea id="ceBefore" class="code-input" style="min-height:64px; margin-bottom:6px;">{}</textarea>
              <label style="font-size:0.82em; opacity:0.8;">After Data JSON:</label>
              <textarea id="ceAfter" class="code-input" style="min-height:74px;">{"status": "paid", "total": 49.99}</textarea>
            </div>
            <div style="margin-top:8px; display:flex; gap:8px;">
              <button id="btnSendInvoke">▶️ Execute Function</button>
              <span id="runnerStatus" style="font-size:0.86em; align-self:center; opacity:0.85;"></span>
            </div>
          </div>
          <div>
            <div style="font-size:0.84em; font-weight:600; margin-bottom:6px;">Response Output</div>
            <pre id="runnerOutput" class="perm-code" style="min-height:240px; max-height:340px; overflow:auto; margin:0;">Click Execute Function to inspect HTTP status, latency, headers, and response body.</pre>
          </div>
        </div>
      </div>

      <div id="tab-details" class="tab-panel" style="display:none;">
        <div id="detailsContent" class="empty-msg">Click <strong>🔍 Inspect</strong> on any function row to inspect Cloud Run specs, Eventarc filters, Environment Variables, and Secrets.</div>
      </div>
    </div>
  </div>

  <script>
    ${getFunctionsTableClientScript()}
  </script>
</body>
</html>`;
}
