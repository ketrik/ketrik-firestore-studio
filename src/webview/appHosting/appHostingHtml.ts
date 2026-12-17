import { getAppHostingClientScript } from "./appHostingClientScript";
import { getAppHostingStyles } from "./appHostingStyles";

function escapeHtmlServer(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface AppHostingHtmlMeta {
  connName: string;
  connectionId: string;
  projectId?: string;
}

export function getAppHostingHtml(meta: AppHostingHtmlMeta): string {
  const safeName = escapeHtmlServer(meta.connName);
  const safeProject = escapeHtmlServer(meta.projectId || "");
  const safeConnId = escapeHtmlServer(meta.connectionId);
  const connTitle = `Connection ID: ${safeConnId}${safeProject ? ` • Project: ${safeProject}` : ""}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https:; font-src data:;">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>App Hosting: ${safeName}</title>
  <style>
    ${getAppHostingStyles()}
  </style>
</head>
<body class="mode-fleet">
  <!-- Fleet Mode Toolbar -->
  <div class="toolbar fleet-only">
    <div class="title-area">
      <h1><span>🚀</span> <span>Firebase App Hosting</span></h1>
      <span class="badge" title="${connTitle}">${safeName}</span>
      ${safeProject ? `<span class="badge badge-substrate" title="${connTitle}">${safeProject}</span>` : ""}
      <span id="envBadge" class="badge" style="display:none;"></span>
      <span id="readOnlyBadge" class="badge" style="display:none; background:rgba(241,76,76,0.18); color:#f14c4c; border:1px solid rgba(241,76,76,0.45); font-weight:600;">🔒 READ-ONLY</span>
    </div>
    <div class="toolbar-actions">
      <button id="btnOpenConsoleFleet" class="secondary">↗ Firebase Console</button>
      <button id="btnOpenOutputFleet" class="secondary">📺 Output Panel</button>
      <button id="btnRefreshFleet">🔄 Refresh</button>
    </div>
  </div>

  <!-- Focus Mode Header -->
  <div id="focusHeader" class="focus-header focus-only">
    <div class="title-area" style="flex-wrap:wrap;">
      <button id="btnBackToFleet" class="secondary" title="Back to all App Hosting backends">← All Backends <span id="focusTotalCount" class="badge">0</span></button>
      <select id="focusBackendSwitcher" class="focus-select" title="Switch active App Hosting backend"></select>
      <span id="focusRegionBadge" class="badge"></span>
      <span id="focusStateBadge" class="state-pill state-neutral">UNKNOWN</span>
      <span class="badge" title="${connTitle}">${safeName}</span>
      <span id="focusEnvBadge" class="badge" style="display:none;"></span>
      <span id="focusReadOnlyBadge" class="badge" style="display:none; background:rgba(241,76,76,0.18); color:#f14c4c; border:1px solid rgba(241,76,76,0.45); font-weight:600;">🔒 READ-ONLY</span>
    </div>
    <div class="toolbar-actions">
      <button id="btnFocusOpenUrl" class="secondary" style="display:none;">🌐 Open Live URL</button>
      <button id="btnFocusOpenYaml" class="secondary" style="display:none;">📄 apphosting.yaml</button>
      <button id="btnFocusConsole" class="secondary">↗ Console</button>
      <button id="btnFocusRefresh">🔄 Refresh</button>
    </div>
  </div>

  <!-- Permission / API Disabled Banner -->
  <div id="permBanner" class="perm-banner">
    <div class="perm-banner-head">
      <span id="permMessage">Permission or API activation required</span>
      <button id="btnCopyPermCmd" class="btn-xs secondary">📋 Copy gcloud Command</button>
    </div>
    <div id="permGcloud" class="perm-code"></div>
  </div>

  <!-- Workspace apphosting.yaml Banner -->
  <div id="yamlBanner" class="yaml-banner fleet-only">
    <span id="yamlBannerText"></span>
    <div id="yamlBannerLinks" style="display:flex; gap:6px; flex-wrap:wrap;"></div>
  </div>

  <!-- Fleet Overview Mode -->
  <div class="fleet-only" style="display:flex; flex-direction:column; flex:1; min-height:0;">
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Backends</div>
        <div id="kpiBackends" class="kpi-value">0</div>
        <div class="kpi-sub">Discovered in project</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Live Rollouts</div>
        <div id="kpiLive" class="kpi-value" style="color:#3fb950;">0</div>
        <div class="kpi-sub">Succeeded latest rollout</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">In Progress</div>
        <div id="kpiBuilding" class="kpi-value" style="color:#e3b341;">0</div>
        <div class="kpi-sub">Building / progressing</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Failed Rollouts</div>
        <div id="kpiFailed" class="kpi-value" style="color:#f85149;">0</div>
        <div class="kpi-sub">Latest rollout failed</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Workspace YAML</div>
        <div id="kpiYamlCount" class="kpi-value">0</div>
        <div class="kpi-sub">apphosting*.yaml files</div>
      </div>
    </div>

    <div class="filter-bar">
      <input id="fleetSearch" type="text" placeholder="Filter backends by ID, region, URL, repo, or environment..." />
      <select id="fleetRegionFilter">
        <option value="">All Regions</option>
      </select>
    </div>

    <div class="main-scroll">
      <table>
        <thead>
          <tr>
            <th>Backend ID</th>
            <th>Region</th>
            <th>Latest Rollout</th>
            <th>Live URL</th>
            <th>Repository / Root</th>
            <th>Cloud Run Service</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody id="fleetTableBody">
          <tr><td colspan="7" class="empty-state">Loading Firebase App Hosting backends...</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- Single-Backend Focus Mode -->
  <div class="focus-only" style="display:flex; flex-direction:column; flex:1; min-height:0;">
    <div class="tabs-bar">
      <button class="tab-btn active" data-tab="overview">📋 Overview</button>
      <button class="tab-btn" data-tab="rollouts">🚀 Rollouts & Builds</button>
      <button class="tab-btn" data-tab="domains">🌐 Domains</button>
      <button class="tab-btn" data-tab="logs">📜 Live Logs</button>
      <button class="tab-btn" data-tab="metrics">📈 24h Metrics</button>
      <button class="tab-btn" data-tab="env">🔐 Env & Secrets</button>
    </div>

    <!-- Tab 1: Overview -->
    <div id="tab-overview" class="tab-panel active">
      <div class="card">
        <div class="card-title">
          <span>Backend Configuration</span>
          <span id="overviewUpdated" class="muted" style="font-weight:400; font-size:0.85em;"></span>
        </div>
        <div id="overviewProps" class="prop-grid"></div>
      </div>
      <div class="card">
        <div class="card-title"><span>Traffic Splits</span></div>
        <div id="overviewTraffic" class="muted">Loading traffic configuration...</div>
      </div>
      <div class="card">
        <div class="card-title">
          <span>Cloud Run v2 Compute Spec</span>
          <span id="overviewRevision" class="mono muted" style="font-size:0.85em;"></span>
        </div>
        <div id="overviewRunSpec" class="prop-grid"></div>
      </div>
    </div>

    <!-- Tab 2: Rollouts & Builds -->
    <div id="tab-rollouts" class="tab-panel">
      <div class="card">
        <div class="card-title"><span>Rollout History</span></div>
        <div id="rolloutsWrap">Loading rollouts...</div>
      </div>
      <div class="card">
        <div class="card-title"><span>Builds & 1-Click Rollback</span></div>
        <div id="buildsWrap">Loading builds...</div>
      </div>
      <div id="buildLogsCard" class="card" style="display:none;">
        <div class="card-title">
          <span id="buildLogsTitle">Build Logs</span>
          <button id="btnCloseBuildLogs" class="btn-xs secondary">✕ Close</button>
        </div>
        <div id="buildLogsConsole" class="log-console" style="max-height:280px;"></div>
      </div>
    </div>

    <!-- Tab 3: Domains -->
    <div id="tab-domains" class="tab-panel">
      <div class="card">
        <div class="card-title"><span>Connected Domains & SSL Certificates</span></div>
        <div id="domainsWrap">Loading domains...</div>
      </div>
    </div>

    <!-- Tab 4: Live Logs -->
    <div id="tab-logs" class="tab-panel">
      <div class="log-toolbar">
        <button id="btnToggleTail">▶ Start Live Tail</button>
        <button id="btnFetchLogs" class="secondary">🔄 Fetch Recent</button>
        <button id="btnOpenOutputFocus" class="secondary">📺 Output Panel</button>
        <select id="logSeverityFilter">
          <option value="DEFAULT">All Severities</option>
          <option value="INFO">INFO+</option>
          <option value="WARNING">WARNING+</option>
          <option value="ERROR">ERROR+</option>
        </select>
        <input id="logTextFilter" type="text" placeholder="Filter log text, path, or status..." style="flex:1; min-width:180px;" />
        <button id="btnClearLogs" class="secondary">🧹 Clear</button>
      </div>
      <div id="logQuotaBanner" class="quota-banner"></div>
      <div id="logsConsole" class="log-console">
        <div class="empty-state">Click "Fetch Recent" or "Start Live Tail" to inspect Cloud Run runtime logs.</div>
      </div>
    </div>

    <!-- Tab 5: 24h Metrics -->
    <div id="tab-metrics" class="tab-panel">
      <div id="metricsBanner" class="perm-banner">
        <div class="perm-banner-head">
          <span id="metricsErrMsg"></span>
          <button id="btnCopyMetricsCmd" class="btn-xs secondary">📋 Copy gcloud Command</button>
        </div>
        <div id="metricsGcloud" class="perm-code"></div>
      </div>
      <div id="metricsKpis" class="kpi-grid"></div>
      <div class="card">
        <div class="card-title">
          <span>24-Hour Request & 5xx Error Trend</span>
          <button id="btnRefreshMetrics" class="btn-xs secondary">🔄 Refresh Metrics</button>
        </div>
        <div id="metricsChartWrap" class="spark-wrap">Loading 24h Cloud Monitoring metrics...</div>
      </div>
    </div>

    <!-- Tab 6: Env & Secrets -->
    <div id="tab-env" class="tab-panel">
      <div class="card">
        <div class="card-title">
          <span>Live Cloud Run Environment Variables & Secret Manager Bindings</span>
          <div style="display:flex; gap:6px;">
            <button id="btnAddEnvRow" class="btn-xs secondary">➕ Add Env Var</button>
            <button id="btnSaveEnvVars" class="btn-xs">💾 Save Plain Env Vars</button>
          </div>
        </div>
        <p class="muted" style="font-size:0.84em; margin-top:0;">
          Plain environment variables apply immediately via a new Cloud Run revision. Secret Manager bindings are preserved untouched and can be inspected in Studio Secret Manager. Remember to sync changes into <span class="mono">apphosting.yaml</span> so your next Git rollout keeps them.
        </p>
        <div id="envStatusMsg" class="muted" style="font-size:0.85em; margin-bottom:6px;"></div>
        <div id="envPlainWrap"></div>
        <div id="envSecretsWrap" style="margin-top:12px;"></div>
      </div>
      <div class="card">
        <div class="card-title"><span>Local apphosting*.yaml Comparison</span></div>
        <div id="envYamlCompareWrap" class="muted">No matching apphosting.yaml found in workspace.</div>
      </div>
    </div>
  </div>

  <script>
    ${getAppHostingClientScript()}
  </script>
</body>
</html>`;
}
