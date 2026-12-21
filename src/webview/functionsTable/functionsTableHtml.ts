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

export interface FunctionsTableHtmlMeta {
  connName: string;
  connectionId: string;
  projectId?: string;
  databaseId?: string;
  isEmulator?: boolean;
  isLocalJson?: boolean;
}

export function getFunctionsTableHtml(meta: FunctionsTableHtmlMeta): string {
  const safeName = escapeHtmlServer(meta.connName);
  const safeConnId = escapeHtmlServer(meta.connectionId);
  const safeProject = escapeHtmlServer(meta.projectId || "");

  let substrateLabel = "";
  if (meta.isEmulator) {
    substrateLabel = meta.projectId ? `Emulator • ${meta.projectId}` : "Emulator";
  } else if (meta.isLocalJson) {
    substrateLabel = "Local JSON";
  } else if (meta.projectId && meta.projectId !== meta.connName) {
    substrateLabel = meta.projectId;
  }
  const safeSubstrate = escapeHtmlServer(substrateLabel);
  const connTitle = `Connection ID: ${safeConnId}${safeProject ? ` • Project: ${safeProject}` : ""}${meta.databaseId ? ` • DB: ${escapeHtmlServer(meta.databaseId)}` : ""}`;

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
<body class="mode-fleet">
  <div class="toolbar fleet-only">
    <div class="title-area">
      <h1><span>⚡</span> <span>Cloud Functions (2nd Gen)</span></h1>
      <span class="badge" title="${connTitle}">${safeName}</span>
      ${safeSubstrate ? `<span class="badge badge-substrate" title="${connTitle}">${safeSubstrate}</span>` : ""}
      <span id="envBadge" class="badge" style="display:none;"></span>
      <span id="readOnlyBadge" class="badge" style="display:none; background:rgba(241,76,76,0.18); color:#f14c4c; border:1px solid rgba(241,76,76,0.45); font-weight:600;">🔒 READ-ONLY</span>
    </div>
    <div class="toolbar-actions">
      <button id="btnListenAll" class="secondary">📡 Listen All Logs</button>
      <button id="btnOpenOutput" class="secondary">📺 Output Panel</button>
      <button id="btnRefresh">🔄 Refresh</button>
    </div>
  </div>

  <div id="focusHeader" class="focus-header focus-only">
    <div class="title-area" style="flex-wrap:wrap;">
      <button id="btnBackToFleet" class="secondary" title="Back to all Cloud Functions">← All Functions <span id="focusTotalCount" class="badge">0</span></button>
      <select id="focusFnSwitcher" class="focus-fn-select" title="Switch active Cloud Function"></select>
      <span id="focusGenBadge" class="gen-badge gen-v2">v2</span>
      <span id="focusStateBadge" class="state-pill state-ACTIVE">ACTIVE</span>
      <span class="badge" title="${connTitle}">${safeName}</span>
      <span id="focusEnvBadge" class="badge" style="display:none;"></span>
      <span id="focusReadOnlyBadge" class="badge" style="display:none; background:rgba(241,76,76,0.18); color:#f14c4c; border:1px solid rgba(241,76,76,0.45); font-weight:600;">🔒 READ-ONLY</span>
    </div>
    <div class="toolbar-actions">
      <button id="btnFocusRunSchedule" class="secondary" style="display:none;">⏰ Run Schedule</button>
      <button id="btnFocusSource" class="secondary" style="display:none;">💻 Source</button>
      <button id="btnFocusConsole" class="secondary" style="display:none;">↗ Console</button>
      <button id="btnFocusRefresh">🔄 Refresh</button>
    </div>
  </div>

  <div id="permBanner" class="perm-banner">
    <div class="perm-banner-head">
      <span id="permMessage">Permission required</span>
      <button id="btnCopyPermCmd" class="btn-xs secondary">📋 Copy gcloud Command</button>
    </div>
    <div id="permGcloud" class="perm-code"></div>
  </div>

  <div id="focusKpis" class="kpi-grid focus-kpi-grid focus-only">
    <div class="kpi-card">
      <div class="kpi-label">Trigger &amp; Target</div>
      <div id="focusKpiTrigger" class="focus-kpi-main">—</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">24h Traffic &amp; Health</div>
      <div class="kpi-value"><span id="focusKpiHealth">…</span> <span class="kpi-sub" id="focusKpiHealthSub"></span></div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Latency &amp; Timeout</div>
      <div class="kpi-value"><span id="focusKpiLatency">—</span> <span class="kpi-sub" id="focusKpiTimeout"></span></div>
    </div>
  </div>

  <div class="kpi-grid fleet-only">
    <div class="kpi-card kpi-clickable" data-kpi-action="all" title="Show all deployed functions">
      <div class="kpi-label">Deployed Functions</div>
      <div class="kpi-value"><span id="kpiTotal">0</span> <span class="kpi-sub" id="kpiGenSplit"></span></div>
    </div>
    <div class="kpi-card kpi-clickable" data-kpi-action="firestore" title="Filter Firestore Eventarc triggers">
      <div class="kpi-label">Firestore Triggers</div>
      <div class="kpi-value"><span id="kpiFirestore">0</span> <span class="kpi-sub">Eventarc</span></div>
    </div>
    <div class="kpi-card kpi-clickable" data-kpi-action="http" title="Filter HTTPS &amp; Callable endpoints">
      <div class="kpi-label">HTTPS &amp; Callable</div>
      <div class="kpi-value"><span id="kpiHttp">0</span> <span class="kpi-sub">Endpoints</span></div>
    </div>
    <div class="kpi-card kpi-clickable" data-kpi-action="errors" title="Filter functions with 24h errors (or view metrics status)">
      <div class="kpi-label">24h Invocations</div>
      <div class="kpi-value"><span id="kpiInvocations">…</span> <span class="kpi-sub" id="kpiErrors">loading</span></div>
    </div>
    <div class="kpi-card kpi-clickable" id="kpiCostCard" data-kpi-action="cost" title="Estimated monthly fleet cost after GCP Free Tier — click to sort by highest cost">
      <div class="kpi-label">Est. Monthly Cost</div>
      <div class="kpi-value"><span id="kpiCostVal">—</span> <span class="kpi-sub" id="kpiCostSub"></span></div>
    </div>
    <div class="kpi-card kpi-clickable" id="kpiDriftCard" data-kpi-action="drift" title="Workspace source sync status">
      <div class="kpi-label" id="kpiDriftLabel">Workspace Sync</div>
      <div class="kpi-value"><span id="kpiDriftVal">—</span> <span class="kpi-sub" id="kpiDriftSub">No local dir</span></div>
    </div>
  </div>

  <div class="filter-bar fleet-only">
    <div class="pill-group" id="triggerPills">
      <button class="filter-pill active" data-kind="all">All</button>
      <button class="filter-pill" data-kind="firestore">⚡ Firestore</button>
      <button class="filter-pill" data-kind="http">🌐 HTTPS &amp; Callable</button>
      <button class="filter-pill" data-kind="schedule">⏰ Schedule</button>
      <button class="filter-pill" data-kind="async">📨 Pub/Sub &amp; Eventarc</button>
      <button class="filter-pill" data-kind="authstorage">🔐 Auth &amp; Storage</button>
    </div>
    <div class="pill-group">
      <input id="searchInput" type="text" placeholder="🔍 Search name, trigger, secret..." style="width:215px;" />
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
      <button id="btnClearFilters" class="btn-xs secondary" style="display:none;">✕ Clear</button>
    </div>
  </div>

  <div class="table-container fleet-only">
    <table class="functions-table">
      <thead>
        <tr>
          <th class="sortable sticky-fn" data-sort="name">Function <span class="sort-ind"></span></th>
          <th class="sortable" data-sort="trigger">Trigger &amp; Target <span class="sort-ind"></span></th>
          <th class="sortable" data-sort="region">Region &amp; Runtime <span class="sort-ind"></span></th>
          <th class="sortable" data-sort="compute">Compute &amp; Scaling <span class="sort-ind"></span></th>
          <th>Secrets &amp; Env</th>
          <th class="sortable" data-sort="health">24h Health <span class="sort-ind"></span></th>
          <th class="sortable" data-sort="cost">Est. Cost <span class="sort-ind"></span></th>
          <th class="sticky-actions">Actions</th>
        </tr>
      </thead>
      <tbody id="fnTableBody">
        <tr><td colspan="8" class="empty-msg">⏳ Discovering Cloud Functions (v2)...</td></tr>
      </tbody>
    </table>
  </div>

  <div id="bottomDrawer" class="drawer">
    <div id="drawerResizeHandle" class="drawer-resize-handle fleet-only" title="Drag vertically to resize panel"></div>
    <div class="drawer-header">
      <div class="drawer-tabs">
        <button class="drawer-tab" data-tab="details">⚙️ Overview, Env &amp; Secrets</button>
        <button class="drawer-tab active" data-tab="logs">📜 Logs &amp; Live Tail</button>
        <button class="drawer-tab" data-tab="runner">▶️ Test &amp; Invoke Runner</button>
      </div>
      <div class="fleet-only" style="display:flex; gap:6px; align-items:center;">
        <span id="drawerTargetLabel" class="badge" style="display:none;"></span>
        <button id="btnExpandDrawer" class="btn-xs secondary" title="Expand / Restore Drawer Height">⤢</button>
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
          <select id="logLookback" title="Historical log lookback window">
            <option value="15">Last 15m</option>
            <option value="60" selected>Last 1h</option>
            <option value="360">Last 6h</option>
            <option value="1440">Last 24h</option>
            <option value="10080">Last 7d</option>
          </select>
          <button id="btnFetchLogs" class="btn-xs secondary" title="Fetch historical logs for selected lookback window">🔄 Fetch</button>
          <select id="logSeverity">
            <option value="ALL">All Severities</option>
            <option value="INFO">INFO+</option>
            <option value="WARNING">WARNING+</option>
            <option value="ERROR">ERROR+</option>
          </select>
          <input id="logSearchInput" type="text" placeholder="Filter log text or trace..." style="width:175px; padding:4px 8px; font-size:0.86em;" />
          <label class="chk-label" title="Hide bare Cloud Run HTTP access logs without application log text">
            <input id="chkHideAccessLogs" type="checkbox" /> Hide HTTP Access
          </label>
          <label class="chk-label">
            <input id="chkGroupTrace" type="checkbox" /> Group by Trace
          </label>
          <label class="chk-label">
            <input id="chkAutoScroll" type="checkbox" checked /> Auto-Scroll
          </label>
          <span id="activeTraceChip" class="trace-chip" style="display:none;"></span>
          <button id="btnClearLogs" class="btn-xs secondary">🧹 Clear</button>
          <button id="btnExportLogs" class="btn-xs secondary">⬇ Export .jsonl</button>
          <span id="logCountLabel" style="font-size:0.8em; opacity:0.72;">0 logs</span>
          <span id="tailStatusBadge" class="badge" style="margin-left:auto;">⏸ Idle</span>
        </div>
        <div id="logRateLimitNotice" class="rate-limit-notice" style="display:none;">
          <span id="logRateLimitText"></span>
          <button id="btnDismissRateLimit" class="btn-xs secondary">✕</button>
        </div>
        <div id="logViewport" class="log-viewport">
          <div class="empty-msg">Click <strong>🔄 Fetch</strong> or a row's <strong>📜 Logs</strong> button for a 1-shot fetch, or <strong>📡</strong> to toggle live tailing.</div>
        </div>
      </div>

      <div id="tab-runner" class="tab-panel" style="display:none;">
        <div class="runner-req-bar">
          <select id="runnerFnSelect" class="fleet-only" style="min-width:150px; max-width:220px;"></select>
          <select id="runnerMode" title="Invocation Protocol">
            <option value="https">HTTPS (onRequest)</option>
            <option value="callable">Callable (onCall)</option>
            <option value="cloudevent">Firestore CloudEvent (Emulator)</option>
          </select>
          <select id="runnerMethod" class="method-select method-POST" title="HTTP Method">
            <option value="POST">POST</option>
            <option value="GET">GET</option>
            <option value="PUT">PUT</option>
            <option value="PATCH">PATCH</option>
            <option value="DELETE">DELETE</option>
          </select>
          <div id="runnerUrlCombo" class="runner-url-combo">
            <span id="runnerBaseUrl" class="runner-base-url" title="Click to copy full target URL">—</span>
            <input id="runnerPathSuffix" type="text" class="runner-suffix-input" placeholder="/path?query=1" />
          </div>
          <button id="btnSendInvoke" title="Execute Function (Cmd/Ctrl + Enter)">▶️ Send</button>
          <button id="btnRunScheduleNow" class="secondary" style="display:none;" title="Trigger Cloud Scheduler Job Now">⏰ Run Schedule</button>
          <button id="btnCopyCurl" class="secondary" title="Copy equivalent cURL command">📋 cURL</button>
        </div>

        <div id="runnerContextNote" class="runner-context-note" style="display:none;"></div>

        <div class="runner-split">
          <div class="runner-pane">
            <div class="runner-subtabs">
              <button class="runner-subtab active" data-req-tab="body">Body</button>
              <button class="runner-subtab" data-req-tab="headers">Headers <span id="reqHeadersCount" class="badge">1</span></button>
              <button class="runner-subtab" data-req-tab="auth">Auth <span id="reqAuthBadge" class="badge">None</span></button>
              <button class="runner-subtab" data-req-tab="history">History <span id="reqHistoryCount" class="badge">0</span></button>
            </div>
            <div class="runner-pane-body">
              <div id="req-panel-body" class="runner-subpanel" style="display:flex;">
                <div id="runnerHttpBodyWrap" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0;">
                  <div class="runner-mini-bar">
                    <span id="bodyPayloadLabel" style="font-size:0.8em; opacity:0.75;">JSON Payload</span>
                    <span id="bodyJsonValid" class="json-valid-pill valid">✓ Valid JSON</span>
                    <div style="margin-left:auto; display:flex; gap:5px;">
                      <button id="btnFormatBody" class="btn-xs secondary" title="Format JSON">✨ Format</button>
                      <button id="btnClearBody" class="btn-xs secondary" title="Clear request body">Clear</button>
                    </div>
                  </div>
                  <textarea id="runnerBody" class="runner-editor" spellcheck="false">{"hello": "world"}</textarea>
                </div>
                <div id="runnerCloudEventControls" style="display:none; flex-direction:column; flex:1 1 0; min-height:0; gap:6px;">
                  <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; flex-shrink:0;">
                    <select id="ceOperation">
                      <option value="CREATE">CREATE</option>
                      <option value="UPDATE">UPDATE</option>
                      <option value="DELETE">DELETE</option>
                      <option value="WRITE">WRITE</option>
                    </select>
                    <input id="ceDocPath" type="text" placeholder="orders/order_123" style="flex:1; min-width:140px;" />
                    <button id="btnLoadLiveDoc" class="btn-xs secondary">📄 Load Live Doc</button>
                  </div>
                  <label style="font-size:0.8em; opacity:0.78;">Before Data JSON (optional):</label>
                  <textarea id="ceBefore" class="runner-editor" style="min-height:68px; flex:0 1 38%;" spellcheck="false">{}</textarea>
                  <label style="font-size:0.8em; opacity:0.78;">After Data JSON:</label>
                  <textarea id="ceAfter" class="runner-editor" style="min-height:84px; flex:1 1 62%;" spellcheck="false">{"status": "paid", "total": 49.99}</textarea>
                </div>
              </div>

              <div id="req-panel-headers" class="runner-subpanel" style="display:none;">
                <div class="runner-mini-bar">
                  <button id="btnAddHeader" class="btn-xs secondary">+ Add Header</button>
                  <button id="btnToggleRawHeaders" class="btn-xs secondary" style="margin-left:auto;">Raw JSON</button>
                </div>
                <div id="runnerHeadersKvList" class="kv-list"></div>
                <textarea id="runnerHeaders" class="runner-editor" style="display:none;" spellcheck="false">{"Content-Type": "application/json"}</textarea>
              </div>

              <div id="req-panel-auth" class="runner-subpanel" style="display:none;">
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
                  <label style="font-size:0.84em; font-weight:600;">Authorization Mode:</label>
                  <select id="runnerAuthMode" style="flex:1; min-width:180px;">
                    <option value="none">None (Public / Unauthenticated)</option>
                    <option value="oidc">Service Account OIDC ID Token</option>
                    <option value="firebaseUser">Impersonate Firebase Auth User</option>
                    <option value="customBearer">Custom Bearer Token</option>
                  </select>
                  <button id="btnPickAuthUser" class="btn-xs secondary" style="display:none;">👤 Pick User...</button>
                </div>
                <div id="runnerAuthHint" class="runner-auth-hint">No Authorization header will be sent automatically.</div>
                <div id="runnerCustomBearerWrap" style="display:none; margin-top:10px;">
                  <label style="font-size:0.82em; opacity:0.8; display:block; margin-bottom:4px;">Bearer Token (without <code>Bearer </code> prefix):</label>
                  <input id="runnerCustomBearer" type="text" placeholder="eyJhbGciOiJSUzI1NiIs..." style="width:100%;" />
                </div>
                <input id="runnerSelectedUid" type="hidden" />
                <div id="runnerPickedUserNote" style="font-size:0.84em; margin-top:8px; display:none;"></div>
              </div>

              <div id="req-panel-history" class="runner-subpanel" style="display:none;">
                <div id="runnerHistoryList" class="runner-history-list">
                  <div class="runner-empty-state">No invocations recorded in this session yet.</div>
                </div>
              </div>
            </div>
          </div>

          <div class="runner-pane">
            <div class="runner-subtabs">
              <button class="runner-subtab active" data-res-tab="body">Response Body</button>
              <button class="runner-subtab" data-res-tab="headers">Headers <span id="resHeadersCount" class="badge">0</span></button>
              <div style="margin-left:auto; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <span id="runnerStatus" style="font-size:0.8em; opacity:0.8;"></span>
                <span id="runnerStatusPill" class="status-pill" style="display:none;"></span>
                <span id="runnerMetaLabel" style="font-size:0.78em; opacity:0.75;"></span>
                <button id="btnTogglePrettyRes" class="btn-xs secondary" style="display:none;" title="Toggle Pretty / Raw response">Pretty</button>
                <button id="btnCopyResponse" class="btn-xs secondary" style="display:none;">📋 Copy</button>
              </div>
            </div>
            <div class="runner-pane-body" style="padding:0;">
              <div id="res-panel-body" class="runner-subpanel" style="display:flex;">
                <div id="runnerOutput" class="runner-response-view"><div class="runner-empty-state">Click <strong>▶️ Send</strong> or press <code>⌘/Ctrl + Enter</code> to invoke this function and inspect its status, latency, headers, and body.</div></div>
              </div>
              <div id="res-panel-headers" class="runner-subpanel" style="display:none; padding:8px 10px;">
                <div id="runnerResHeadersTable"><div class="runner-empty-state">No response headers yet.</div></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="tab-details" class="tab-panel" style="display:none;">
        <div id="detailsContent"><div class="empty-msg">Select a function to inspect Cloud Run specs, triggers, Environment Variables, and Secrets.</div></div>
      </div>
    </div>
  </div>

  <script>
    ${getFunctionsTableClientScript()}
  </script>
</body>
</html>`;
}
