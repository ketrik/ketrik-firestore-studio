export function getFunctionsTableClientScript(): string {
  return `
    const vscode = acquireVsCodeApi();
    let allFunctions = [];
    let localOnlyFunctions = [];
    let selectedKind = 'all';
    let selectedFnName = null;
    let viewMode = 'fleet';
    let activeTab = 'logs';
    let isListening = false;
    let activeListenScope = null;
    let isFetchingLogs = false;
    let rateLimitCooldownUntil = 0;
    let listenRestartTimer = null;
    let logEntries = [];
    let currentPermissionGcloud = '';
    let hasWorkspaceDir = false;
    let isEmulator = false;
    let isReadOnly = false;
    let metricsState = 'loading';
    let metricsError = '';
    let metricsGcloud = '';
    let metricsMapCache = {};
    let sortCol = 'name';
    let sortDir = 'asc';
    let activeTraceFilter = '';
    let autoScroll = true;
    let hideAccessLogs = false;
    let revealedEnvKeys = new Set();
    let envSearchQuery = '';
    let editingEnvKey = null;
    let addingEnvVar = false;
    let envSaving = false;
    let envNoticeMsg = '';
    const RESERVED_ENV_KEYS = new Set([
      'FIREBASE_CONFIG', 'GCLOUD_PROJECT', 'EVENTARC_CLOUD_EVENT_SOURCE',
      'K_SERVICE', 'K_REVISION', 'K_CONFIGURATION', 'PORT',
      'FUNCTION_TARGET', 'FUNCTION_SIGNATURE_TYPE'
    ]);
    let lastResponseText = '';
    let lastResponseRawText = '';
    let lastResponsePretty = true;
    let lastResponseIsJson = false;
    let runnerRawHeadersMode = false;
    let runnerHeadersRows = [{ enabled: true, key: 'Content-Type', value: 'application/json' }];
    let runnerHistory = [];
    let pendingRunnerSnapshot = null;

    function esc(v) {
      return String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function formatRelTime(iso) {
      if (!iso) return '';
      const ts = Date.parse(iso);
      if (isNaN(ts)) return '';
      const deltaSec = Math.floor((Date.now() - ts) / 1000);
      const absSec = Math.abs(deltaSec);
      const isFuture = deltaSec < 0;
      let unit;
      if (absSec < 60) unit = isFuture ? 'in <1m' : 'just now';
      else if (absSec < 3600) unit = Math.floor(absSec / 60) + 'm';
      else if (absSec < 86400) unit = Math.floor(absSec / 3600) + 'h';
      else if (absSec < 86400 * 30) unit = Math.floor(absSec / 86400) + 'd';
      else unit = Math.floor(absSec / (86400 * 30)) + 'mo';
      if (unit === 'just now' || unit === 'in <1m') return unit;
      return isFuture ? 'in ' + unit : unit + ' ago';
    }

    function formatHumanTimestamp(iso) {
      if (!iso) return { text: '—', title: '' };
      const ts = Date.parse(iso);
      if (isNaN(ts)) return { text: String(iso), title: String(iso) };
      const d = new Date(ts);
      const stamp = d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
      const rel = formatRelTime(iso);
      return {
        text: rel ? stamp + ' (' + rel + ')' : stamp,
        title: String(iso),
      };
    }

    function resolveMetrics(fn) {
      if (!metricsMapCache) return undefined;
      const reg = (fn.region || '').toLowerCase();
      const svc = (fn.cloudRunService || '').toLowerCase();
      const shortLower = (fn.shortName || '').toLowerCase();
      if (reg && svc && metricsMapCache[reg + '/' + svc]) return metricsMapCache[reg + '/' + svc];
      if (svc && metricsMapCache[svc]) return metricsMapCache[svc];
      if (reg && shortLower && metricsMapCache[reg + '/' + shortLower]) return metricsMapCache[reg + '/' + shortLower];
      if (shortLower && metricsMapCache[shortLower]) return metricsMapCache[shortLower];
      return undefined;
    }

    function applyEnvShields(readOnlyFlag, env) {
      isReadOnly = !!readOnlyFlag;
      ['readOnlyBadge', 'focusReadOnlyBadge'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = isReadOnly ? 'inline-block' : 'none';
      });
      ['envBadge', 'focusEnvBadge'].forEach(id => {
        const envBadge = document.getElementById(id);
        if (!envBadge) return;
        if (env === 'production') {
          envBadge.textContent = '🔴 PROD';
          envBadge.style.display = 'inline-block';
          envBadge.style.background = 'rgba(241,76,76,0.18)';
          envBadge.style.color = '#f48771';
        } else if (env === 'staging') {
          envBadge.textContent = '🟡 STAGING';
          envBadge.style.display = 'inline-block';
          envBadge.style.background = 'rgba(204,167,0,0.18)';
          envBadge.style.color = '#e5c07b';
        } else if (env === 'development') {
          envBadge.textContent = '🟢 DEV';
          envBadge.style.display = 'inline-block';
          envBadge.style.background = 'rgba(78,201,176,0.18)';
          envBadge.style.color = '#4ec9b0';
        } else {
          envBadge.style.display = 'none';
        }
      });
      updateRunnerContextNote();
    }

    function getCombinedFunctions() {
      return [...allFunctions, ...localOnlyFunctions];
    }

    function renderFocusView(fnName) {
      const combined = getCombinedFunctions();
      const totalEl = document.getElementById('focusTotalCount');
      if (totalEl) totalEl.textContent = String(combined.length);

      const switcher = document.getElementById('focusFnSwitcher');
      if (switcher && combined.some(f => f.shortName === fnName)) {
        switcher.value = fnName;
      }

      const fn = combined.find(f => f.shortName === fnName);
      if (!fn) return;

      const genBadge = document.getElementById('focusGenBadge');
      if (genBadge) {
        genBadge.textContent = fn.environment === 'GEN_1' ? 'v1' : 'v2';
        genBadge.className = 'gen-badge ' + (fn.environment === 'GEN_1' ? 'gen-v1' : 'gen-v2');
      }
      const stateBadge = document.getElementById('focusStateBadge');
      if (stateBadge) {
        stateBadge.textContent = fn.state || 'UNKNOWN';
        stateBadge.className = 'state-pill state-' + (fn.state || 'UNKNOWN');
      }

      const schedBtn = document.getElementById('btnFocusRunSchedule');
      if (schedBtn) {
        schedBtn.style.display = fn.triggerKind === 'schedule' && fn.scheduleInfo?.jobName && !isEmulator ? 'inline-flex' : 'none';
      }
      const srcBtn = document.getElementById('btnFocusSource');
      if (srcBtn) {
        srcBtn.style.display = fn.sourceLocation ? 'inline-flex' : 'none';
      }
      const conBtn = document.getElementById('btnFocusConsole');
      if (conBtn) {
        conBtn.style.display = !fn.isEmulated && fn.syncStatus !== 'Local Only' ? 'inline-flex' : 'none';
      }

      const trigEl = document.getElementById('focusKpiTrigger');
      if (trigEl) {
        if (fn.triggerKind === 'firestore' && fn.firestoreTrigger) {
          const pat = fn.firestoreTrigger.documentPattern || '';
          trigEl.innerHTML = '<span class="badge" style="margin-right:4px;">⚡ ' + esc(fn.firestoreTrigger.operation) + '</span>' +
            '<a class="trigger-link" data-action="openCollection" data-pattern="' + esc(pat) + '">' + esc(pat) + '</a>' +
            '<div style="font-size:0.78em; opacity:0.7; font-weight:400; margin-top:2px;">db: ' + esc(fn.firestoreTrigger.database || '(default)') + '</div>';
        } else if (fn.triggerKind === 'schedule') {
          const cronTxt = fn.scheduleInfo
            ? '<code>' + esc(fn.scheduleInfo.schedule) + '</code>' + (fn.scheduleInfo.timeZone ? ' (' + esc(fn.scheduleInfo.timeZone) + ')' : '')
            : esc(fn.triggerSummary);
          trigEl.innerHTML = '<div>⏰ ' + cronTxt + '</div>' +
            (fn.uri ? '<div class="url-inline-row"><span class="url-inline-text" title="' + esc(fn.uri) + '">' + esc(fn.uri) + '</span><button class="icon-copy-btn" data-action="copyText" data-text="' + esc(fn.uri) + '" title="Copy URL">📋</button></div>' : '');
        } else if (fn.uri) {
          trigEl.innerHTML = '<div>' + esc(fn.triggerSummary) + '</div>' +
            '<div class="url-inline-row"><span class="url-inline-text" title="' + esc(fn.uri) + '">' + esc(fn.uri) + '</span><button class="icon-copy-btn" data-action="copyText" data-text="' + esc(fn.uri) + '" title="Copy URL">📋</button></div>';
        } else {
          trigEl.textContent = fn.triggerSummary || '—';
        }
      }

      const healthEl = document.getElementById('focusKpiHealth');
      const healthSub = document.getElementById('focusKpiHealthSub');
      if (healthEl && healthSub) {
        if (fn.isEmulated || fn.syncStatus === 'Local Only') {
          healthEl.textContent = '—';
          healthSub.textContent = fn.isEmulated ? 'Emulator' : 'Local Only';
        } else if (metricsState === 'loading') {
          healthEl.textContent = '…';
          healthSub.textContent = 'loading';
        } else if (metricsState === 'permission_denied' || metricsState === 'api_disabled') {
          healthEl.innerHTML = '<a class="trigger-link" data-action="showMetricsPerm">🔒</a>';
          healthSub.textContent = 'No Monitoring access';
        } else if (metricsState === 'error') {
          healthEl.textContent = '⚠️';
          healthSub.textContent = 'Metrics error';
        } else if (fn.metrics24h) {
          healthEl.textContent = fn.metrics24h.invocations.toLocaleString() + ' reqs';
          healthSub.textContent = fn.metrics24h.errors + ' err (' + fn.metrics24h.errorRatePercent + '%)';
          healthSub.style.color = fn.metrics24h.errors > 0 ? '#f85149' : '#3fb950';
        } else {
          healthEl.textContent = '0 reqs';
          healthSub.textContent = '0% err (24h)';
          healthSub.style.color = '';
        }
      }

      const latEl = document.getElementById('focusKpiLatency');
      const toEl = document.getElementById('focusKpiTimeout');
      if (latEl && toEl) {
        latEl.textContent = fn.metrics24h?.p95LatencyMs !== undefined ? fn.metrics24h.p95LatencyMs + ' ms' : '—';
        toEl.textContent = 'p95 • timeout ' + (fn.timeoutSeconds || 60) + 's';
      }

      const compEl = document.getElementById('focusKpiCompute');
      const rtEl = document.getElementById('focusKpiRuntime');
      if (compEl && rtEl) {
        const mem = fn.availableMemory || '256Mi';
        const cpu = fn.availableCpu ? ' • ' + fn.availableCpu + ' vCPU' : '';
        const conc = fn.maxInstanceRequestConcurrency ?? (fn.environment === 'GEN_1' ? 1 : 80);
        compEl.textContent = mem + cpu + ' • conc ' + conc;
        rtEl.textContent = (fn.runtime || (fn.isEmulated ? 'emulator' : '—')) + ' • ' + fn.region + ' • min ' + (fn.minInstanceCount || 0) + '..' + (fn.maxInstanceCount ?? 'auto');
      }
    }

    function enterFocusMode(fnName, tab) {
      if (selectedFnName !== fnName) {
        envSearchQuery = '';
        editingEnvKey = null;
        addingEnvVar = false;
        envNoticeMsg = '';
      }
      viewMode = 'focus';
      selectedFnName = fnName;
      document.body.classList.remove('mode-fleet');
      document.body.classList.add('mode-focus');
      const drawer = document.getElementById('bottomDrawer');
      drawer.classList.remove('expanded');
      drawer.style.flex = '';

      const scopeSel = document.getElementById('logFnScope');
      if (scopeSel) scopeSel.value = fnName;

      renderFocusView(fnName);
      switchTab(tab || 'details');
      vscode.postMessage({ command: 'setPanelTitle', fnName });
    }

    function enterFleetMode() {
      viewMode = 'fleet';
      document.body.classList.remove('mode-focus');
      document.body.classList.add('mode-fleet');
      const drawer = document.getElementById('bottomDrawer');
      if (isListening && activeListenScope === '__all__') {
        drawer.classList.add('open');
      } else {
        drawer.classList.remove('open');
        drawer.classList.remove('expanded');
        drawer.style.flex = '';
      }
      renderTable();
      vscode.postMessage({ command: 'setPanelTitle', fnName: null });
    }

    function openDrawer(tab, fnName) {
      if (fnName) {
        enterFocusMode(fnName, tab);
        return;
      }
      const drawer = document.getElementById('bottomDrawer');
      drawer.classList.add('open');
      switchTab(tab);
    }

    function switchTab(tab) {
      activeTab = tab;
      document.querySelectorAll('.drawer-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
      });
      document.querySelectorAll('.tab-panel').forEach(p => {
        if (p.id === 'tab-' + tab) {
          p.style.display = (tab === 'logs' || tab === 'runner') ? 'flex' : 'block';
        } else {
          p.style.display = 'none';
        }
      });
      if (tab === 'logs') {
        renderLogs();
      }
      if (tab === 'details' && selectedFnName) {
        renderDetails(selectedFnName);
      }
      if (tab === 'runner') {
        if (selectedFnName) {
          syncRunnerSelection(selectedFnName);
        }
        renderRunnerHeadersKv();
        validateBodyJson();
      }
    }

    function switchReqTab(reqTab) {
      document.querySelectorAll('[data-req-tab]').forEach(b => {
        b.classList.toggle('active', b.dataset.reqTab === reqTab);
      });
      ['body', 'headers', 'auth', 'history'].forEach(id => {
        const panel = document.getElementById('req-panel-' + id);
        if (panel) panel.style.display = id === reqTab ? 'flex' : 'none';
      });
      if (reqTab === 'headers' && !runnerRawHeadersMode) {
        renderRunnerHeadersKv();
      }
      if (reqTab === 'history') {
        renderRunnerHistory();
      }
    }

    function switchResTab(resTab) {
      document.querySelectorAll('[data-res-tab]').forEach(b => {
        b.classList.toggle('active', b.dataset.resTab === resTab);
      });
      ['body', 'headers'].forEach(id => {
        const panel = document.getElementById('res-panel-' + id);
        if (panel) panel.style.display = id === resTab ? 'flex' : 'none';
      });
    }

    function syncHeadersTextareaFromKv() {
      const obj = {};
      for (const r of runnerHeadersRows) {
        const k = String(r.key || '').trim();
        if (r.enabled && k) {
          obj[k] = String(r.value ?? '');
        }
      }
      const ta = document.getElementById('runnerHeaders');
      if (ta) ta.value = JSON.stringify(obj, null, 2);
      const cnt = document.getElementById('reqHeadersCount');
      if (cnt) cnt.textContent = String(Object.keys(obj).length);
    }

    function syncKvFromHeadersTextarea() {
      const ta = document.getElementById('runnerHeaders');
      if (!ta) return;
      try {
        const obj = JSON.parse(ta.value || '{}');
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          runnerHeadersRows = Object.entries(obj).map(([k, v]) => ({
            enabled: true,
            key: k,
            value: String(v ?? ''),
          }));
          if (runnerHeadersRows.length === 0) {
            runnerHeadersRows = [{ enabled: true, key: '', value: '' }];
          }
        }
      } catch {}
      renderRunnerHeadersKv();
    }

    function renderRunnerHeadersKv() {
      const list = document.getElementById('runnerHeadersKvList');
      if (!list) return;
      list.innerHTML = runnerHeadersRows.map((row, idx) =>
        '<div class="kv-row" data-kv-idx="' + idx + '">' +
          '<input type="checkbox" class="kv-enabled" ' + (row.enabled ? 'checked' : '') + ' title="Enable/Disable header" />' +
          '<input type="text" class="kv-key" placeholder="Header name" value="' + esc(row.key) + '" />' +
          '<input type="text" class="kv-val" placeholder="Value" value="' + esc(row.value) + '" />' +
          '<button class="btn-xs secondary kv-del" title="Remove header">✕</button>' +
        '</div>'
      ).join('');
      const activeCount = runnerHeadersRows.filter(r => r.enabled && String(r.key || '').trim()).length;
      const cnt = document.getElementById('reqHeadersCount');
      if (cnt) cnt.textContent = String(activeCount);
    }

    function validateBodyJson() {
      const ta = document.getElementById('runnerBody');
      const pill = document.getElementById('bodyJsonValid');
      if (!ta || !pill) return;
      const raw = ta.value.trim();
      if (!raw) {
        pill.className = 'json-valid-pill valid';
        pill.textContent = 'Empty';
        return;
      }
      try {
        JSON.parse(raw);
        pill.className = 'json-valid-pill valid';
        pill.textContent = '✓ Valid JSON';
      } catch {
        pill.className = 'json-valid-pill invalid';
        pill.textContent = '✕ Invalid JSON';
      }
    }

    function formatBytes(len) {
      if (len < 1024) return len + ' B';
      if (len < 1024 * 1024) return (len / 1024).toFixed(1) + ' KB';
      return (len / (1024 * 1024)).toFixed(2) + ' MB';
    }

    function highlightJsonHtml(jsonStr) {
      return String(jsonStr || '').replace(
        /("(\\\\u[a-zA-Z0-9]{4}|\\\\[^u]|[^\\\\"])*"(\\s*:)?|\\b(true|false|null)\\b|-?\\d+(?:\\.\\d*)?(?:[eE][+\\-]?\\d+)?)/g,
        function (match) {
          let cls = 'json-n';
          if (/^"/.test(match)) {
            cls = /:$/.test(match) ? 'json-k' : 'json-s';
          } else if (/true|false/.test(match)) {
            cls = 'json-b';
          } else if (/null/.test(match)) {
            cls = 'json-null';
          }
          return '<span class="' + cls + '">' + esc(match) + '</span>';
        }
      );
    }

    function renderResponseBodyHtml() {
      const outEl = document.getElementById('runnerOutput');
      const toggleBtn = document.getElementById('btnTogglePrettyRes');
      if (!outEl) return;
      if (toggleBtn) {
        toggleBtn.style.display = lastResponseIsJson ? 'inline-flex' : 'none';
        toggleBtn.textContent = lastResponsePretty ? 'Raw' : 'Pretty';
      }
      if (!lastResponseRawText) {
        outEl.innerHTML = '<div class="runner-empty-state">(empty response body)</div>';
        return;
      }
      if (lastResponseIsJson && lastResponsePretty) {
        outEl.innerHTML = highlightJsonHtml(lastResponseText);
      } else {
        outEl.textContent = lastResponseRawText;
      }
    }

    function renderResponseView(status, statusText, durationMs, responseHeaders, bodyText, url) {
      const pillEl = document.getElementById('runnerStatusPill');
      if (pillEl) {
        pillEl.className = 'status-pill ' + (status >= 500 || status === 0 ? 'status-5xx' : status >= 400 ? 'status-4xx' : 'status-2xx');
        pillEl.textContent = status ? (status + ' ' + (statusText || '')).trim() : (statusText || 'ERROR');
        pillEl.style.display = 'inline-block';
      }
      const rawBody = bodyText || '';
      const metaEl = document.getElementById('runnerMetaLabel');
      if (metaEl) {
        metaEl.textContent = (durationMs !== undefined ? durationMs + ' ms • ' : '') + formatBytes(rawBody.length);
      }

      lastResponseRawText = rawBody;
      lastResponseIsJson = false;
      let prettyBody = rawBody;
      if (rawBody.trim()) {
        try {
          prettyBody = JSON.stringify(JSON.parse(rawBody), null, 2);
          lastResponseIsJson = true;
        } catch {}
      }
      lastResponseText = prettyBody;
      const copyBtn = document.getElementById('btnCopyResponse');
      if (copyBtn) copyBtn.style.display = rawBody ? 'inline-flex' : 'none';

      renderResponseBodyHtml();

      const resHeaders = responseHeaders || {};
      const hdrEntries = Object.entries(resHeaders);
      const hdrCount = document.getElementById('resHeadersCount');
      if (hdrCount) hdrCount.textContent = String(hdrEntries.length);
      const hdrTable = document.getElementById('runnerResHeadersTable');
      if (hdrTable) {
        hdrTable.innerHTML = hdrEntries.length > 0
          ? '<table><thead><tr><th>Header</th><th>Value</th><th></th></tr></thead><tbody>' +
              hdrEntries.map(([k, v]) =>
                '<tr><td><code>' + esc(k) + '</code></td><td><code>' + esc(v) + '</code></td><td style="text-align:right;"><button class="icon-copy-btn" data-action="copyText" data-text="' + esc(String(v)) + '" title="Copy value">📋</button></td></tr>'
              ).join('') +
            '</tbody></table>'
          : '<div class="runner-empty-state">No response headers returned.</div>';
      }
    }

    function pushRunnerHistory(item) {
      runnerHistory.unshift(item);
      if (runnerHistory.length > 15) runnerHistory = runnerHistory.slice(0, 15);
      const cnt = document.getElementById('reqHistoryCount');
      if (cnt) cnt.textContent = String(runnerHistory.length);
      renderRunnerHistory();
    }

    function renderRunnerHistory() {
      const list = document.getElementById('runnerHistoryList');
      if (!list) return;
      if (runnerHistory.length === 0) {
        list.innerHTML = '<div class="runner-empty-state">No invocations recorded in this session yet.</div>';
        return;
      }
      list.innerHTML = runnerHistory.map((h, i) => {
        const cls = h.status >= 500 || h.status === 0 ? 'status-5xx' : h.status >= 400 ? 'status-4xx' : 'status-2xx';
        return '<div class="history-item" data-history-idx="' + i + '" title="Click to restore request &amp; response">' +
          '<span class="badge" style="font-family:var(--mono-font);">' + esc(h.method) + '</span>' +
          '<strong style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(h.fnName) + esc(h.pathSuffix || '') + '</strong>' +
          '<span class="status-pill ' + cls + '">' + esc(h.status || 'ERR') + '</span>' +
          '<span style="opacity:0.7; font-size:0.88em;">' + (h.durationMs ?? 0) + 'ms</span>' +
          '<span style="opacity:0.55; font-size:0.84em;">' + esc(h.ts) + '</span>' +
        '</div>';
      }).join('');
    }

    function syncRunnerSelection(fnName) {
      const sel = document.getElementById('runnerFnSelect');
      if (sel) sel.value = fnName;
      const fn = getCombinedFunctions().find(f => f.shortName === fnName);
      if (!fn) return;
      const modeSel = document.getElementById('runnerMode');
      if (fn.triggerKind === 'callable') modeSel.value = 'callable';
      else if (fn.triggerKind === 'firestore') modeSel.value = 'cloudevent';
      else modeSel.value = 'https';

      if (fn.triggerKind === 'callable' || fn.triggerKind === 'schedule') {
        document.getElementById('runnerMethod').value = 'POST';
      }

      const docIn = document.getElementById('ceDocPath');
      if (fn.firestoreTrigger?.documentPattern) {
        if (!docIn.value || docIn.dataset.autoFilled === '1') {
          docIn.value = fn.firestoreTrigger.documentPattern.replace(/\\{[^}]+\\}/g, 'sample_id');
          docIn.dataset.autoFilled = '1';
        }
        if (fn.firestoreTrigger.operation) {
          document.getElementById('ceOperation').value = fn.firestoreTrigger.operation;
        }
      } else if (docIn.dataset.autoFilled === '1') {
        docIn.value = '';
      }

      updateRunnerModeUi();
      updateRunnerUrlPreview();
      updateRunnerContextNote();
    }

    function updateRunnerModeUi() {
      const mode = document.getElementById('runnerMode').value;
      const httpWrap = document.getElementById('runnerHttpBodyWrap');
      const ceWrap = document.getElementById('runnerCloudEventControls');
      if (httpWrap) httpWrap.style.display = mode === 'cloudevent' ? 'none' : 'flex';
      if (ceWrap) ceWrap.style.display = mode === 'cloudevent' ? 'flex' : 'none';
      document.getElementById('runnerMethod').style.display = mode === 'https' ? 'inline-block' : 'none';
      const urlCombo = document.getElementById('runnerUrlCombo');
      if (urlCombo) urlCombo.style.display = mode === 'cloudevent' ? 'none' : 'flex';
      const lbl = document.getElementById('bodyPayloadLabel');
      if (lbl) lbl.textContent = mode === 'callable' ? 'Callable data (JSON)' : 'JSON Payload';

      const authMode = document.getElementById('runnerAuthMode').value;
      document.getElementById('btnPickAuthUser').style.display = authMode === 'firebaseUser' ? 'inline-block' : 'none';
      document.getElementById('runnerCustomBearerWrap').style.display = authMode === 'customBearer' ? 'block' : 'none';

      const authHint = document.getElementById('runnerAuthHint');
      if (authHint) {
        authHint.textContent = authMode === 'oidc'
          ? 'Generates an audience-scoped OIDC ID token from the connection Service Account or ADC.'
          : authMode === 'firebaseUser'
            ? 'Mints & exchanges a Firebase Auth custom token to impersonate a selected user.'
            : authMode === 'customBearer'
              ? 'Sends your pasted token in the Authorization: Bearer header.'
              : 'No Authorization header will be sent automatically.';
      }
      const authBadge = document.getElementById('reqAuthBadge');
      if (authBadge) {
        authBadge.textContent = authMode === 'oidc' ? 'OIDC' : authMode === 'firebaseUser' ? 'User' : authMode === 'customBearer' ? 'Bearer' : 'None';
      }
      updateRunnerUrlPreview();
      updateRunnerContextNote();
    }

    function getRunnerTargetUrl() {
      const fnName = document.getElementById('runnerFnSelect').value;
      const fn = getCombinedFunctions().find(f => f.shortName === fnName);
      if (!fn) return '';
      let base = fn.uri || '';
      const mode = document.getElementById('runnerMode').value;
      const suffix = document.getElementById('runnerPathSuffix').value.trim();
      if (mode !== 'cloudevent' && base && suffix) {
        base = base.replace(/\\/+$/, '') + (suffix.startsWith('/') ? suffix : '/' + suffix);
      }
      return base;
    }

    function updateRunnerUrlPreview() {
      const fnName = document.getElementById('runnerFnSelect').value;
      const fn = getCombinedFunctions().find(f => f.shortName === fnName);
      const baseEl = document.getElementById('runnerBaseUrl');
      const schedBtn = document.getElementById('btnRunScheduleNow');
      const methodEl = document.getElementById('runnerMethod');

      if (methodEl) {
        methodEl.className = 'method-select method-' + methodEl.value;
      }

      if (schedBtn) {
        schedBtn.style.display = fn && fn.triggerKind === 'schedule' && fn.scheduleInfo && fn.scheduleInfo.jobName && !isEmulator
          ? 'inline-flex'
          : 'none';
      }

      if (baseEl) {
        const baseUri = fn?.uri || '';
        baseEl.textContent = baseUri || 'No HTTP URI (Emulator / Eventarc)';
        baseEl.title = (getRunnerTargetUrl() || baseUri || 'No HTTP URI') + ' (click to copy)';
      }
    }

    function updateRunnerContextNote() {
      const noteEl = document.getElementById('runnerContextNote');
      if (!noteEl) return;
      const fnName = document.getElementById('runnerFnSelect').value;
      const fn = getCombinedFunctions().find(f => f.shortName === fnName);
      const mode = document.getElementById('runnerMode').value;
      const msgs = [];

      if (isReadOnly) {
        msgs.push('🔒 Read-Only connection: invocation is disabled.');
      }
      if (fn) {
        if (mode === 'cloudevent' && !isEmulator) {
          msgs.push('ℹ️ CloudEvent simulation targets the local Firebase Functions Emulator (localhost:5001). For deployed triggers, edit a document or use Watch Triggers.');
        } else if (fn.triggerKind === 'schedule') {
          msgs.push(fn.scheduleInfo
            ? '⏰ Scheduled (' + fn.scheduleInfo.schedule + (fn.scheduleInfo.timeZone ? ' • ' + fn.scheduleInfo.timeZone : '') + '). Use "Run Schedule Now" for Cloud Scheduler, or Execute Function via OIDC.'
            : '⏰ Scheduled functions usually require Service Account OIDC auth when invoked via HTTP.');
        } else if (fn.triggerKind === 'callable') {
          msgs.push('⚡ Firebase Callable (onCall): payload is automatically wrapped in {"data": ...}. Use Impersonate Firebase User or Custom Bearer Token if the function checks context.auth.');
        }
      }

      if (msgs.length > 0) {
        noteEl.textContent = msgs.join(' ');
        noteEl.style.display = 'block';
      } else {
        noteEl.style.display = 'none';
      }
    }

    function updateDropdowns() {
      const combined = getCombinedFunctions();
      const regions = Array.from(new Set(combined.map(f => f.region).filter(Boolean))).sort();
      const regSel = document.getElementById('regionFilter');
      const prevReg = regSel.value;
      regSel.innerHTML = '<option value="all">All Regions</option>' + regions.map(r => '<option value="' + esc(r) + '">' + esc(r) + '</option>').join('');
      if (regions.includes(prevReg)) regSel.value = prevReg;

      const scopeSel = document.getElementById('logFnScope');
      const prevScope = scopeSel.value;
      scopeSel.innerHTML = '<option value="__all__">All Functions</option>' + combined.map(f => '<option value="' + esc(f.shortName) + '">' + esc(f.shortName) + '</option>').join('');
      if (prevScope && (prevScope === '__all__' || combined.some(f => f.shortName === prevScope))) {
        scopeSel.value = prevScope;
      }

      const runnerSel = document.getElementById('runnerFnSelect');
      const prevRunner = runnerSel.value;
      runnerSel.innerHTML = combined.map(f => '<option value="' + esc(f.shortName) + '">' + esc(f.shortName) + ' (' + esc(f.triggerKind) + ')</option>').join('');
      if (prevRunner && combined.some(f => f.shortName === prevRunner)) {
        runnerSel.value = prevRunner;
      } else if (selectedFnName && combined.some(f => f.shortName === selectedFnName)) {
        runnerSel.value = selectedFnName;
      }

      const focusSwitcher = document.getElementById('focusFnSwitcher');
      if (focusSwitcher) {
        focusSwitcher.innerHTML = combined.map(f => '<option value="' + esc(f.shortName) + '">' + esc(f.shortName) + ' (' + esc(f.triggerKind) + ')</option>').join('');
        if (selectedFnName && combined.some(f => f.shortName === selectedFnName)) {
          focusSwitcher.value = selectedFnName;
        }
      }
      updateRunnerUrlPreview();
      updateRunnerContextNote();
    }

    function updateTriggerPillCounts() {
      const combined = getCombinedFunctions();
      const counts = {
        all: combined.length,
        firestore: combined.filter(f => f.triggerKind === 'firestore').length,
        http: combined.filter(f => f.triggerKind === 'https' || f.triggerKind === 'callable').length,
        schedule: combined.filter(f => f.triggerKind === 'schedule').length,
        async: combined.filter(f => f.triggerKind === 'pubsub' || f.triggerKind === 'eventarc').length,
        authstorage: combined.filter(f => f.triggerKind === 'auth' || f.triggerKind === 'storage').length,
      };
      const baseLabels = {
        all: 'All',
        firestore: '⚡ Firestore',
        http: '🌐 HTTPS & Callable',
        schedule: '⏰ Schedule',
        async: '📨 Pub/Sub & Eventarc',
        authstorage: '🔐 Auth & Storage',
      };
      document.querySelectorAll('#triggerPills .filter-pill').forEach(pill => {
        const k = pill.dataset.kind;
        pill.textContent = (baseLabels[k] || k) + ' (' + (counts[k] ?? 0) + ')';
      });
    }

    function updateClearButton() {
      const hasFilter = selectedKind !== 'all' ||
        document.getElementById('stateFilter').value !== 'all' ||
        document.getElementById('regionFilter').value !== 'all' ||
        document.getElementById('searchInput').value.trim() !== '';
      document.getElementById('btnClearFilters').style.display = hasFilter ? 'inline-flex' : 'none';
    }

    function updateKpis() {
      const v2Count = allFunctions.filter(f => f.environment !== 'GEN_1').length;
      const v1Count = allFunctions.filter(f => f.environment === 'GEN_1').length;
      document.getElementById('kpiTotal').textContent = allFunctions.length;
      document.getElementById('kpiGenSplit').textContent = v1Count > 0 ? v2Count + ' v2 • ' + v1Count + ' v1' : v2Count + ' v2';
      document.getElementById('kpiFirestore').textContent = allFunctions.filter(f => f.triggerKind === 'firestore').length;
      document.getElementById('kpiHttp').textContent = allFunctions.filter(f => f.triggerKind === 'https' || f.triggerKind === 'callable').length;

      const driftVal = document.getElementById('kpiDriftVal');
      const driftSub = document.getElementById('kpiDriftSub');
      if (hasWorkspaceDir) {
        const syncedCount = allFunctions.filter(f => f.syncStatus === 'Synced').length;
        driftVal.textContent = localOnlyFunctions.length;
        driftSub.textContent = localOnlyFunctions.length > 0 ? 'Local Only • ' + syncedCount + ' synced' : syncedCount + ' synced';
      } else {
        driftVal.textContent = '—';
        driftSub.textContent = 'No local functions dir';
      }

      const invEl = document.getElementById('kpiInvocations');
      const errEl = document.getElementById('kpiErrors');
      if (isEmulator) {
        invEl.textContent = '—';
        errEl.textContent = 'Emulator';
      } else if (metricsState === 'loading') {
        invEl.textContent = '…';
        errEl.textContent = 'loading';
      } else if (metricsState === 'permission_denied') {
        invEl.textContent = '🔒';
        errEl.textContent = 'No Monitoring role';
      } else if (metricsState === 'api_disabled') {
        invEl.textContent = '⚠️';
        errEl.textContent = 'API disabled';
      } else if (metricsState === 'error') {
        invEl.textContent = '⚠️';
        errEl.textContent = 'Metrics error';
      } else {
        let totalInv = 0;
        let totalErr = 0;
        for (const f of allFunctions) {
          if (f.metrics24h) {
            totalInv += f.metrics24h.invocations || 0;
            totalErr += f.metrics24h.errors || 0;
          }
        }
        invEl.textContent = totalInv.toLocaleString();
        const pct = totalInv > 0 ? ((totalErr / totalInv) * 100).toFixed(1) : '0.0';
        errEl.textContent = totalErr > 0 ? totalErr + ' errs (' + pct + '%)' : '0% err';
      }
    }

    function matchesFilter(fn) {
      if (selectedKind !== 'all') {
        if (selectedKind === 'firestore' && fn.triggerKind !== 'firestore') return false;
        if (selectedKind === 'http' && fn.triggerKind !== 'https' && fn.triggerKind !== 'callable') return false;
        if (selectedKind === 'schedule' && fn.triggerKind !== 'schedule') return false;
        if (selectedKind === 'async' && fn.triggerKind !== 'pubsub' && fn.triggerKind !== 'eventarc') return false;
        if (selectedKind === 'authstorage' && fn.triggerKind !== 'auth' && fn.triggerKind !== 'storage') return false;
      }

      const st = document.getElementById('stateFilter').value;
      if (st !== 'all') {
        if (st === 'ERRORS_24H') {
          if (!fn.metrics24h || fn.metrics24h.errors <= 0) return false;
        } else if (st === 'Synced' || st === 'Cloud Only' || st === 'Local Only') {
          if (fn.syncStatus !== st) return false;
        } else if (fn.state !== st) {
          return false;
        }
      }

      const reg = document.getElementById('regionFilter').value;
      if (reg !== 'all' && fn.region !== reg) return false;

      const q = document.getElementById('searchInput').value.trim().toLowerCase();
      if (q) {
        const secrets = (fn.secretEnvironmentVariables || []).map(s => s.secret + ' ' + s.key).join(' ');
        const hay = [
          fn.shortName,
          fn.region,
          fn.runtime,
          fn.entryPoint,
          fn.triggerSummary,
          fn.firestoreTrigger?.documentPattern,
          fn.firestoreTrigger?.database,
          fn.scheduleInfo?.schedule,
          secrets,
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }

    function parseMemoryMi(mem) {
      if (!mem) return 256;
      const s = String(mem).trim();
      const num = parseFloat(s);
      if (isNaN(num)) return 256;
      if (/g/i.test(s)) return num * 1024;
      return num;
    }

    function sortRows(rows) {
      const mul = sortDir === 'asc' ? 1 : -1;
      return [...rows].sort((a, b) => {
        let va, vb;
        if (sortCol === 'trigger') {
          va = (a.triggerSummary || '').toLowerCase();
          vb = (b.triggerSummary || '').toLowerCase();
        } else if (sortCol === 'region') {
          va = (a.region || '') + ':' + (a.runtime || '');
          vb = (b.region || '') + ':' + (b.runtime || '');
        } else if (sortCol === 'compute') {
          va = parseMemoryMi(a.availableMemory);
          vb = parseMemoryMi(b.availableMemory);
          return (va - vb) * mul;
        } else if (sortCol === 'health') {
          va = a.metrics24h ? a.metrics24h.invocations : -1;
          vb = b.metrics24h ? b.metrics24h.invocations : -1;
          return (va - vb) * mul;
        } else {
          va = (a.shortName || '').toLowerCase();
          vb = (b.shortName || '').toLowerCase();
        }
        return va < vb ? -1 * mul : va > vb ? 1 * mul : 0;
      });
    }

    function updateSortIndicators() {
      document.querySelectorAll('.functions-table th.sortable').forEach(th => {
        const ind = th.querySelector('.sort-ind');
        if (!ind) return;
        if (th.dataset.sort === sortCol) {
          ind.textContent = sortDir === 'asc' ? '▲' : '▼';
        } else {
          ind.textContent = '';
        }
      });
    }

    function renderTable() {
      const tbody = document.getElementById('fnTableBody');
      updateClearButton();
      updateSortIndicators();
      const rows = sortRows(getCombinedFunctions().filter(matchesFilter));

      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-msg">No Cloud Functions match the active filters.</td></tr>';
        return;
      }

      tbody.innerHTML = rows.map(fn => {
        const genCls = fn.environment === 'GEN_1' ? 'gen-v1' : 'gen-v2';
        const genTxt = fn.environment === 'GEN_1' ? 'v1' : 'v2';
        const syncCls = 'sync-' + String(fn.syncStatus || 'Cloud Only').replace(/\\s+/g, '');
        const stateCls = 'state-' + (fn.state || 'UNKNOWN');
        const showSyncPill = hasWorkspaceDir || fn.syncStatus === 'Synced' || fn.syncStatus === 'Local Only';
        const relTime = formatRelTime(fn.updateTime);

        let triggerHtml = esc(fn.triggerSummary);
        if (fn.triggerKind === 'firestore' && fn.firestoreTrigger) {
          const pat = fn.firestoreTrigger.documentPattern || '';
          triggerHtml =
            '<div><span class="badge" style="margin-right:4px;">⚡ ' + esc(fn.firestoreTrigger.operation) + '</span>' +
            '<a class="trigger-link" data-action="openCollection" data-pattern="' + esc(pat) + '" title="Open collection / collection group in Table View">' + esc(pat) + '</a></div>' +
            '<div style="font-size:0.78em; opacity:0.7; margin-top:2px;">db: ' + esc(fn.firestoreTrigger.database || '(default)') +
            (fn.firestoreTrigger.withAuthContext ? ' • AuthCtx' : '') + '</div>';
        } else if (fn.triggerKind === 'schedule') {
          const cronTxt = fn.scheduleInfo
            ? '<code>' + esc(fn.scheduleInfo.schedule) + '</code>' + (fn.scheduleInfo.timeZone ? ' <span style="opacity:0.7;">(' + esc(fn.scheduleInfo.timeZone) + ')</span>' : '')
            : '';
          const pausedBadge = fn.scheduleInfo && fn.scheduleInfo.state === 'PAUSED'
            ? ' <span class="badge" style="background:rgba(210,153,34,0.2); color:#d29922;">PAUSED</span>'
            : '';
          triggerHtml =
            '<div style="font-weight:600;">⏰ ' + esc(fn.triggerSummary) + pausedBadge + '</div>' +
            (cronTxt ? '<div style="font-size:0.8em; margin-top:2px;">' + cronTxt + '</div>' : '') +
            (fn.uri
              ? '<div class="url-inline-row"><span class="url-inline-text" title="' + esc(fn.uri) + '">' + esc(fn.uri) + '</span>' +
                '<button class="icon-copy-btn" data-action="copyText" data-text="' + esc(fn.uri) + '" title="Copy endpoint URL">📋</button></div>'
              : '');
        } else if (fn.uri) {
          triggerHtml = '<div style="font-weight:600;">' + esc(fn.triggerSummary) + '</div>' +
            '<div class="url-inline-row"><span class="url-inline-text" title="' + esc(fn.uri) + '">' + esc(fn.uri) + '</span>' +
            '<button class="icon-copy-btn" data-action="copyText" data-text="' + esc(fn.uri) + '" title="Copy endpoint URL">📋</button></div>';
        }

        const mem = fn.availableMemory || '256Mi';
        const cpu = fn.availableCpu ? fn.availableCpu + ' vCPU' : '';
        const conc = fn.maxInstanceRequestConcurrency ?? (fn.environment === 'GEN_1' ? 1 : 80);
        const minInst = fn.minInstanceCount || 0;
        const maxInst = fn.maxInstanceCount ?? 'auto';
        const timeout = fn.timeoutSeconds ? fn.timeoutSeconds + 's' : '60s';
        const computeHtml = fn.syncStatus === 'Local Only'
          ? '<span style="opacity:0.6;">Local source only</span>'
          : '<div>' + esc(mem) + (cpu ? ' • ' + esc(cpu) : '') + ' • ' + esc(timeout) + '</div>' +
            '<div style="font-size:0.78em; opacity:0.75;">conc: ' + esc(conc) + ' • inst: ' +
            (minInst > 0 ? '<span style="color:#f48771; font-weight:600;">🔥 min ' + minInst + '</span>' : 'min 0') +
            '..' + esc(maxInst) + '</div>';

        const secrets = fn.secretEnvironmentVariables || [];
        const envCount = Object.keys(fn.environmentVariables || {}).length;
        const visibleSecrets = secrets.slice(0, 2);
        const hiddenSecretCount = Math.max(0, secrets.length - visibleSecrets.length);
        const secretsParts = [];
        for (const s of visibleSecrets) {
          secretsParts.push('<span class="secret-chip" data-action="inspectSecret" data-secret="' + esc(s.secret) + '" data-version="' + esc(s.version || 'latest') + '" title="Inspect Secret ' + esc(s.secret) + '">🔐 ' + esc(s.secret) + '</span>');
        }
        if (hiddenSecretCount > 0) {
          secretsParts.push('<span class="badge" data-action="inspect" data-fn="' + esc(fn.shortName) + '" style="cursor:pointer; font-size:0.74em;" title="View all secrets">+' + hiddenSecretCount + ' more</span>');
        }
        if (envCount > 0) {
          secretsParts.push('<span class="badge" data-action="inspect" data-fn="' + esc(fn.shortName) + '" style="cursor:pointer; font-size:0.74em;" title="View environment variables">' + envCount + ' env</span>');
        }
        const secretsHtml = secretsParts.length > 0
          ? '<div class="secrets-wrap">' + secretsParts.join('') + '</div>'
          : '<span style="opacity:0.5;">—</span>';

        let healthHtml = '<span style="opacity:0.55;">—</span>';
        if (!fn.isEmulated && fn.syncStatus !== 'Local Only') {
          if (metricsState === 'loading') {
            healthHtml = '<span style="opacity:0.55;" title="Loading 24h Cloud Monitoring metrics">…</span>';
          } else if (metricsState === 'permission_denied' || metricsState === 'api_disabled') {
            healthHtml = '<a class="trigger-link" data-action="showMetricsPerm" title="' + esc(metricsError || 'Monitoring access required') + '">🔒 No access</a>';
          } else if (metricsState === 'error') {
            healthHtml = '<span style="opacity:0.65;" title="' + esc(metricsError || 'Metrics unavailable') + '">⚠️ Error</span>';
          } else if (fn.metrics24h) {
            const errStyle = fn.metrics24h.errors > 0 ? 'color:#f85149; font-weight:600;' : 'color:#3fb950;';
            const p95Txt = fn.metrics24h.p95LatencyMs !== undefined ? ' • p95 ' + fn.metrics24h.p95LatencyMs + 'ms' : '';
            healthHtml = '<div>' + fn.metrics24h.invocations.toLocaleString() + ' reqs</div>' +
              '<div style="font-size:0.78em; ' + errStyle + '">' + fn.metrics24h.errors + ' err (' + fn.metrics24h.errorRatePercent + '%)' + p95Txt + '</div>';
          } else {
            healthHtml = '<div style="opacity:0.75;">0 reqs</div><div style="font-size:0.78em; opacity:0.55;">0% err</div>';
          }
        }

        const isRowListening = isListening && activeListenScope === fn.shortName;
        const isSelected = selectedFnName === fn.shortName;

        return '<tr class="' + (isSelected ? 'selected-row' : '') + '" data-row-fn="' + esc(fn.shortName) + '">' +
          '<td class="cell-fn sticky-fn">' +
            '<div class="fn-name-row">' +
              '<strong class="fn-name-text" title="' + esc(fn.shortName) + '">' + esc(fn.shortName) + '</strong>' +
              '<span class="gen-badge ' + genCls + '">' + genTxt + '</span>' +
            '</div>' +
            '<div class="fn-meta-row">' +
              '<span class="state-pill ' + stateCls + '">' + esc(fn.state) + '</span>' +
              (showSyncPill ? '<span class="sync-pill ' + syncCls + '">' + esc(fn.syncStatus || 'Cloud Only') + '</span>' : '') +
              (relTime ? '<span class="fn-time-muted" title="Updated: ' + esc(fn.updateTime) + '">' + esc(relTime) + '</span>' : '') +
            '</div>' +
            (fn.sourceLocation ? '<div class="fn-source-row"><a class="trigger-link" data-action="openSource" data-fn="' + esc(fn.shortName) + '">📄 ' + esc(fn.sourceLocation.filePath.split('/').slice(-2).join('/')) + ':' + fn.sourceLocation.line + '</a></div>' : '') +
          '</td>' +
          '<td class="cell-trigger">' + triggerHtml + '</td>' +
          '<td class="cell-region"><div>' + esc(fn.region) + '</div><div style="font-size:0.78em; opacity:0.72;">' + esc(fn.runtime || (fn.isEmulated ? 'emulator' : '—')) + '</div></td>' +
          '<td class="cell-compute">' + computeHtml + '</td>' +
          '<td class="cell-secrets">' + secretsHtml + '</td>' +
          '<td class="cell-health">' + healthHtml + '</td>' +
          '<td class="sticky-actions">' +
            '<div class="row-actions">' +
              '<button class="action-btn secondary" data-action="fetchLogs" data-fn="' + esc(fn.shortName) + '" title="Fetch recent logs (1-shot, quota-safe)">📜 Logs</button>' +
              '<button class="action-btn secondary ' + (isRowListening ? 'listen-active' : '') + '" data-action="toggleListen" data-fn="' + esc(fn.shortName) + '" title="' + (isRowListening ? 'Stop live log tailing' : 'Toggle adaptive live log tailing') + '">' + (isRowListening ? '⏹' : '📡') + '</button>' +
              '<button class="action-btn secondary" data-action="test" data-fn="' + esc(fn.shortName) + '" title="' + (fn.triggerKind === 'schedule' ? 'Trigger or test in Runner' : 'Test / Invoke in Runner') + '">▶️</button>' +
              '<button class="action-btn secondary" data-action="inspect" data-fn="' + esc(fn.shortName) + '" title="Inspect details, env &amp; secrets">⚙️</button>' +
              (fn.sourceLocation ? '<button class="action-btn secondary" data-action="openSource" data-fn="' + esc(fn.shortName) + '" title="Jump to workspace source">💻</button>' : '') +
              (!fn.isEmulated && fn.syncStatus !== 'Local Only' ? '<button class="action-btn secondary" data-action="console" data-fn="' + esc(fn.shortName) + '" title="Open in Google Cloud Console">↗</button>' : '') +
            '</div>' +
          '</td>' +
        '</tr>';
      }).join('');
    }

    function updateActiveTraceChip() {
      const chip = document.getElementById('activeTraceChip');
      if (!chip) return;
      if (activeTraceFilter) {
        chip.innerHTML = 'Trace: ' + esc(activeTraceFilter.slice(0, 10)) + ' ✕';
        chip.title = 'Click to clear trace filter (' + activeTraceFilter + ')';
        chip.style.display = 'inline-flex';
      } else {
        chip.style.display = 'none';
      }
    }

    function renderLogs() {
      const vp = document.getElementById('logViewport');
      const scope = document.getElementById('logFnScope').value;
      const minSev = document.getElementById('logSeverity').value;
      const q = document.getElementById('logSearchInput').value.trim().toLowerCase();
      const groupTrace = document.getElementById('chkGroupTrace').checked;

      const sevOrder = { DEFAULT: 0, DEBUG: 1, INFO: 2, NOTICE: 3, WARNING: 4, ERROR: 5, CRITICAL: 6 };
      const minRank = minSev === 'ALL' ? 0 : (sevOrder[minSev] || 0);

      const filtered = logEntries.filter(e => {
        if (scope !== '__all__' && e.functionName !== scope) return false;
        if ((sevOrder[e.severity] || 0) < minRank) return false;
        if (hideAccessLogs && e.isSystemLog) return false;
        if (activeTraceFilter && (e.traceId || e.executionId || '') !== activeTraceFilter) return false;
        if (q) {
          const hay = (e.functionName + ' ' + e.message + ' ' + (e.traceId || '') + ' ' + (e.executionId || '')).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const countLbl = document.getElementById('logCountLabel');
      if (countLbl) {
        countLbl.textContent = filtered.length === logEntries.length
          ? logEntries.length + ' logs'
          : filtered.length + ' / ' + logEntries.length + ' logs';
      }

      if (filtered.length === 0) {
        vp.innerHTML = '<div class="empty-msg">' + (isListening ? '📡 Listening for new log entries...' : 'No log entries match. Try changing the lookback window and clicking <strong>🔄 Fetch</strong>.') + '</div>';
        return;
      }

      const renderEntry = (e) => {
        const ts = e.timestamp.includes('T') ? e.timestamp.split('T')[1].replace('Z', '') : e.timestamp;
        const badges = [];
        if (e.isColdStart) badges.push('<span class="badge" style="background:rgba(79,193,255,0.18); color:#4fc1ff;">❄️ Cold Start</span>');
        if (e.latencyMs !== undefined) badges.push('<span class="badge">' + e.latencyMs + 'ms</span>');
        if (e.httpStatus !== undefined) badges.push('<span class="badge">HTTP ' + e.httpStatus + '</span>');
        const traceKey = e.traceId || e.executionId;
        if (traceKey) {
          badges.push('<span class="badge" data-action="filterTrace" data-trace="' + esc(traceKey) + '" style="cursor:pointer;" title="Click to filter by this trace/execution">' + esc(String(traceKey).slice(0, 8)) + '</span>');
        }

        const payloadHtml = e.jsonPayload
          ? '<details style="margin-top:3px;"><summary style="cursor:pointer; opacity:0.75;">JSON Payload</summary><pre style="margin:4px 0 0; white-space:pre-wrap; font-size:0.92em;">' + esc(JSON.stringify(e.jsonPayload, null, 2)) + '</pre></details>'
          : '';

        const copyPayload = '[' + e.timestamp + '] [' + e.severity + '] [' + e.functionName + '] ' + e.message + (e.jsonPayload ? '\\n' + JSON.stringify(e.jsonPayload, null, 2) : '');

        return '<div class="log-line">' +
          '<span style="opacity:0.65; white-space:nowrap;">' + esc(ts) + '</span>' +
          '<span class="log-sev sev-' + esc(e.severity) + '">' + esc(e.severity) + '</span>' +
          '<span style="font-weight:600; color:#4fc1ff; white-space:nowrap;">[' + esc(e.functionName) + ']</span>' +
          '<div style="flex:1; min-width:0; word-break:break-word;">' +
            '<span>' + esc(e.message) + '</span> ' + badges.join(' ') + payloadHtml +
          '</div>' +
          '<button class="icon-copy-btn log-copy-btn" data-action="copyText" data-text="' + esc(copyPayload) + '" title="Copy log line">📋</button>' +
        '</div>';
      };

      if (!groupTrace) {
        vp.innerHTML = filtered.slice(-400).map(renderEntry).join('');
      } else {
        const groups = new Map();
        for (const e of filtered.slice(-400)) {
          const gk = e.executionId || e.traceId || e.insertId;
          if (!groups.has(gk)) groups.set(gk, []);
          groups.get(gk).push(e);
        }
        vp.innerHTML = Array.from(groups.entries()).map(([gk, list]) => {
          const first = list[0];
          const hasErr = list.some(x => x.severity === 'ERROR' || x.severity === 'CRITICAL');
          return '<details open style="border-bottom:1px solid rgba(128,128,128,0.2);">' +
            '<summary style="padding:5px 10px; cursor:pointer; background:rgba(128,128,128,0.08); font-weight:600;">' +
              (hasErr ? '🔴 ' : '🟢 ') + esc(first.functionName) + ' — Execution ' + esc(String(gk).slice(0, 12)) + ' (' + list.length + ' log' + (list.length === 1 ? '' : 's') + ')' +
            '</summary>' +
            list.map(renderEntry).join('') +
          '</details>';
        }).join('');
      }
      if (autoScroll) {
        vp.scrollTop = vp.scrollHeight;
      }
    }

    function isSensitiveEnvKey(k) {
      return /key|secret|token|password|pwd|auth|private|credential|api_key/i.test(k);
    }

    function renderPropRow(label, valueHtml, copyValue, titleText) {
      return '<div class="prop-row">' +
        '<span class="prop-k">' + esc(label) + '</span>' +
        '<div class="prop-v">' +
          '<span class="prop-v-text" title="' + esc(titleText || '') + '">' + valueHtml + '</span>' +
          (copyValue ? '<button class="icon-copy-btn" data-action="copyText" data-text="' + esc(copyValue) + '" title="Copy value">📋</button>' : '') +
        '</div>' +
      '</div>';
    }

    function renderDetails(fnName) {
      const fn = getCombinedFunctions().find(f => f.shortName === fnName);
      const container = document.getElementById('detailsContent');
      if (!fn) {
        container.innerHTML = '<div class="empty-msg">Function not found.</div>';
        return;
      }

      const canEditEnv = !isReadOnly && !fn.isEmulated && fn.syncStatus !== 'Local Only';
      const envEntries = Object.entries(fn.environmentVariables || {});
      const envFilterLower = envSearchQuery.trim().toLowerCase();
      const envRows = envEntries.map(([k, v]) => {
        const isReserved = RESERVED_ENV_KEYS.has(k);
        const sensitive = isSensitiveEnvKey(k);
        const revealed = revealedEnvKeys.has(fn.shortName + ':' + k);
        const displayVal = sensitive && !revealed ? '••••••••••••' : String(v ?? '');
        const visible = !envFilterLower || k.toLowerCase().includes(envFilterLower);
        const isEditing = editingEnvKey === k;

        if (isEditing) {
          return '<tr data-env-key="' + esc(k.toLowerCase()) + '" style="' + (visible ? '' : 'display:none;') + '">' +
            '<td><code>' + esc(k) + '</code></td>' +
            '<td><input id="editEnvValInput" type="text" value="' + esc(String(v ?? '')) + '" style="width:100%; font-family:var(--mono-font); font-size:0.9em; padding:3px 6px;" /></td>' +
            '<td style="white-space:nowrap; text-align:right;">' +
              '<button class="btn-xs" data-action="editEnvSave" data-fn="' + esc(fn.shortName) + '" data-key="' + esc(k) + '" ' + (envSaving ? 'disabled' : '') + '>Save</button> ' +
              '<button class="btn-xs secondary" data-action="editEnvCancel" data-fn="' + esc(fn.shortName) + '">Cancel</button>' +
            '</td>' +
          '</tr>';
        }

        return '<tr data-env-key="' + esc(k.toLowerCase()) + '" style="' + (visible ? '' : 'display:none;') + '">' +
          '<td><code>' + esc(k) + '</code>' + (isReserved ? ' <span class="badge" style="font-size:0.72em;" title="Managed by Google Cloud / Firebase">System</span>' : '') + '</td>' +
          '<td><code>' + esc(displayVal) + '</code></td>' +
          '<td style="white-space:nowrap; text-align:right;">' +
            (sensitive ? '<button class="icon-copy-btn" data-action="toggleEnvReveal" data-fn="' + esc(fn.shortName) + '" data-key="' + esc(k) + '" title="' + (revealed ? 'Mask value' : 'Reveal value') + '">' + (revealed ? '🙈' : '👁️') + '</button>' : '') +
            '<button class="icon-copy-btn" data-action="copyText" data-text="' + esc(String(v ?? '')) + '" title="Copy value">📋</button>' +
            (canEditEnv && !isReserved ? '<button class="icon-copy-btn" data-action="editEnvStart" data-fn="' + esc(fn.shortName) + '" data-key="' + esc(k) + '" title="Edit value">✏️</button>' : '') +
            (canEditEnv && !isReserved ? '<button class="icon-copy-btn" data-action="deleteEnvVar" data-fn="' + esc(fn.shortName) + '" data-key="' + esc(k) + '" title="Delete variable">🗑️</button>' : '') +
          '</td>' +
        '</tr>';
      }).join('');

      const addEnvRowHtml = addingEnvVar
        ? '<tr>' +
            '<td><input id="newEnvKeyInput" type="text" placeholder="MY_VAR_NAME" style="width:100%; font-family:var(--mono-font); font-size:0.9em; padding:3px 6px;" /></td>' +
            '<td><input id="newEnvValInput" type="text" placeholder="value" style="width:100%; font-family:var(--mono-font); font-size:0.9em; padding:3px 6px;" /></td>' +
            '<td style="white-space:nowrap; text-align:right;">' +
              '<button class="btn-xs" data-action="addEnvSave" data-fn="' + esc(fn.shortName) + '" ' + (envSaving ? 'disabled' : '') + '>Save</button> ' +
              '<button class="btn-xs secondary" data-action="addEnvCancel" data-fn="' + esc(fn.shortName) + '">Cancel</button>' +
            '</td>' +
          '</tr>'
        : '';

      const envDotText = envEntries.map(([k, v]) => k + '=' + v).join('\\n');
      const secretsList = fn.secretEnvironmentVariables || [];
      const secRows = secretsList
        .map(s => '<tr><td><code>' + esc(s.key) + '</code></td><td><span class="secret-chip" data-action="inspectSecret" data-secret="' + esc(s.secret) + '" data-version="' + esc(s.version || 'latest') + '">🔐 ' + esc(s.secret) + '@' + esc(s.version || 'latest') + '</span></td></tr>')
        .join('');

      const deployedFmt = formatHumanTimestamp(fn.updateTime);
      const configRows = [];
      if (fn.uri) {
        configRows.push(renderPropRow('Endpoint URL', esc(fn.uri), fn.uri, fn.uri));
      }
      if (fn.cloudRunService) {
        configRows.push(renderPropRow('Cloud Run Service', esc(fn.cloudRunService), fn.cloudRunService, fn.cloudRunService));
      }
      const saEmail = fn.serviceAccountEmail || 'Default';
      configRows.push(renderPropRow('Service Account', esc(saEmail), fn.serviceAccountEmail || '', saEmail));
      configRows.push(renderPropRow('Entry Point', esc(fn.entryPoint || fn.shortName), '', fn.entryPoint || fn.shortName));
      const ingressTxt = (fn.ingressSettings || 'ALLOW_ALL') + (fn.vpcConnector ? ' • ' + fn.vpcConnector : '');
      configRows.push(renderPropRow('Ingress / VPC', esc(ingressTxt), '', ingressTxt));
      configRows.push(renderPropRow('Last Deployed', esc(deployedFmt.text), '', deployedFmt.title));
      configRows.push(renderPropRow('Resource Name', esc(fn.name), fn.name, fn.name));

      if (viewMode === 'fleet') {
        const minInst = fn.minInstanceCount || 0;
        const maxInst = fn.maxInstanceCount ?? 'auto';
        const computeTxt = (fn.availableMemory || '256Mi') + ' / ' + (fn.timeoutSeconds || 60) + 's • conc ' + (fn.maxInstanceRequestConcurrency ?? 80) + ' • min ' + minInst + '..' + maxInst;
        configRows.push(renderPropRow('Compute & Scaling', esc(computeTxt), '', computeTxt));
      }

      const leftConfigHtml =
        '<div class="prop-section">' +
          '<div class="prop-section-head"><span>Configuration &amp; Identity</span><span class="badge">' + esc(fn.environment) + ' • ' + esc(fn.runtime || (fn.isEmulated ? 'emulator' : '—')) + '</span></div>' +
          '<div class="prop-list">' + configRows.join('') + '</div>' +
        '</div>';

      const rightSections = [];
      if (fn.scheduleInfo) {
        const lastAttemptFmt = formatHumanTimestamp(fn.scheduleInfo.lastAttemptTime);
        const nextRunFmt = formatHumanTimestamp(fn.scheduleInfo.scheduleTime);
        const schedState = fn.scheduleInfo.state || 'ENABLED';
        const schedStatePill = '<span class="state-pill ' + (schedState === 'PAUSED' ? 'state-DEPLOYING' : 'state-ACTIVE') + '">' + esc(schedState) + '</span>';
        const jobShort = String(fn.scheduleInfo.jobName || '').split('/').pop() || fn.scheduleInfo.jobName;
        rightSections.push(
          '<div class="prop-section">' +
            '<div class="prop-section-head"><span>Cloud Scheduler</span>' + schedStatePill + '</div>' +
            '<div class="prop-list">' +
              renderPropRow('Schedule', '<code>' + esc(fn.scheduleInfo.schedule) + '</code>' + (fn.scheduleInfo.timeZone ? ' • ' + esc(fn.scheduleInfo.timeZone) : ''), fn.scheduleInfo.schedule, fn.scheduleInfo.schedule) +
              renderPropRow('Last Attempt', esc(lastAttemptFmt.text), '', lastAttemptFmt.title) +
              renderPropRow('Next Run', esc(nextRunFmt.text), '', nextRunFmt.title) +
              renderPropRow('Job Name', esc(jobShort), fn.scheduleInfo.jobName, fn.scheduleInfo.jobName) +
            '</div>' +
          '</div>'
        );
      } else if (fn.firestoreTrigger) {
        const pat = fn.firestoreTrigger.documentPattern || '';
        rightSections.push(
          '<div class="prop-section">' +
            '<div class="prop-section-head"><span>Firestore Eventarc Trigger</span><span class="badge">⚡ ' + esc(fn.firestoreTrigger.operation) + '</span></div>' +
            '<div class="prop-list">' +
              renderPropRow('Document Pattern', '<a class="trigger-link" data-action="openCollection" data-pattern="' + esc(pat) + '">' + esc(pat) + '</a>', pat, pat) +
              renderPropRow('Database', esc(fn.firestoreTrigger.database || '(default)'), '', fn.firestoreTrigger.database || '(default)') +
              renderPropRow('Auth Context', fn.firestoreTrigger.withAuthContext ? 'Included' : 'None', '', '') +
            '</div>' +
            (fn.eventTriggerRaw ? '<details style="padding:6px 12px; border-top:1px solid rgba(128,128,128,0.1);"><summary style="cursor:pointer; font-size:0.82em; opacity:0.75;">Raw Eventarc Spec</summary><pre class="perm-code" style="margin-top:6px;">' + esc(JSON.stringify(fn.eventTriggerRaw, null, 2)) + '</pre></details>' : '') +
          '</div>'
        );
      } else if (fn.eventTriggerRaw) {
        rightSections.push(
          '<div class="prop-section">' +
            '<div class="prop-section-head"><span>Eventarc Trigger</span></div>' +
            '<div style="padding:8px 12px;"><pre class="perm-code" style="margin:0;">' + esc(JSON.stringify(fn.eventTriggerRaw, null, 2)) + '</pre></div>' +
          '</div>'
        );
      }

      const labelEntries = Object.entries(fn.labels || {});
      if (labelEntries.length > 0) {
        rightSections.push(
          '<div class="prop-section">' +
            '<div class="prop-section-head"><span>Deployment Labels (' + labelEntries.length + ')</span></div>' +
            '<div style="padding:8px 12px; display:flex; flex-wrap:wrap; gap:5px;">' +
              labelEntries.map(([k, v]) => '<span class="badge">' + esc(k) + ': ' + esc(v) + '</span>').join('') +
            '</div>' +
          '</div>'
        );
      }

      const rightHtml = rightSections.length > 0
        ? '<div style="display:flex; flex-direction:column; gap:12px;">' + rightSections.join('') + '</div>'
        : '';

      const envHeaderControls =
        '<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">' +
          (secretsList.length === 0 ? '<span class="badge" style="text-transform:none; font-weight:500;">Secrets: 0 bound</span>' : '') +
          (envEntries.length >= 6 ? '<input id="envFilterInput" type="text" placeholder="Filter env vars..." value="' + esc(envSearchQuery) + '" style="padding:2px 7px; font-size:0.9em; width:145px; text-transform:none;" />' : '') +
          (canEditEnv && !addingEnvVar ? '<button class="btn-xs secondary" data-action="addEnvStart" data-fn="' + esc(fn.shortName) + '" ' + (envSaving ? 'disabled' : '') + '>+ Add Env</button>' : '') +
          (envEntries.length > 0 ? '<button class="btn-xs secondary" data-action="copyText" data-text="' + esc(envDotText) + '">📋 Copy as .env</button>' : '') +
        '</div>';

      const envCiNoticeHtml = canEditEnv
        ? '<div style="padding:6px 12px; font-size:0.8em; background:rgba(55,148,255,0.08); border-bottom:1px solid rgba(128,128,128,0.14); opacity:0.9;">' +
            'ℹ️ Edits roll out a new Cloud Run revision immediately (no rebuild), but <strong>will be overwritten</strong> on the next <code>firebase deploy</code> unless also updated in your <code>functions/.env</code> / CI pipeline.' +
            (envNoticeMsg ? '<div style="margin-top:4px; font-weight:600; color:#3fb950;">' + esc(envNoticeMsg) + '</div>' : '') +
          '</div>'
        : '';

      const envSectionHtml =
        '<div class="prop-section">' +
          '<div class="prop-section-head"><span>Environment Variables (' + envEntries.length + ')</span>' + envHeaderControls + '</div>' +
          envCiNoticeHtml +
          (envRows || addEnvRowHtml
            ? '<table><thead><tr><th style="width:36%;">Key</th><th>Value</th><th style="width:118px;"></th></tr></thead><tbody>' + addEnvRowHtml + envRows + '</tbody></table>'
            : '<div style="opacity:0.6; padding:12px; font-size:0.86em;">No environment variables configured.</div>') +
        '</div>';

      const secSectionHtml = secretsList.length > 0
        ? '<div class="prop-section">' +
            '<div class="prop-section-head"><span>Secret Manager Bindings (' + secretsList.length + ')</span></div>' +
            '<table><thead><tr><th>Env Key</th><th>Secret</th></tr></thead><tbody>' + secRows + '</tbody></table>' +
          '</div>'
        : '';

      container.innerHTML =
        '<div class="details-action-bar">' +
          '<button class="btn-xs secondary" data-action="fetchLogs" data-fn="' + esc(fn.shortName) + '">📜 View Logs</button>' +
          '<button class="btn-xs secondary" data-action="toggleListen" data-fn="' + esc(fn.shortName) + '">📡 Live Tail</button>' +
          '<button class="btn-xs secondary" data-action="test" data-fn="' + esc(fn.shortName) + '">▶️ Open in Runner</button>' +
          (fn.scheduleInfo && fn.scheduleInfo.jobName && !fn.isEmulated ? '<button class="btn-xs secondary" data-action="runSchedule" data-fn="' + esc(fn.shortName) + '" data-job="' + esc(fn.scheduleInfo.jobName) + '">⏰ Run Schedule Now</button>' : '') +
          (fn.sourceLocation ? '<button class="btn-xs secondary" data-action="openSource" data-fn="' + esc(fn.shortName) + '">💻 Open Source</button>' : '') +
          (!fn.isEmulated && fn.syncStatus !== 'Local Only' ? '<button class="btn-xs secondary" data-action="console" data-fn="' + esc(fn.shortName) + '">↗ Cloud Console</button>' : '') +
        '</div>' +
        '<div class="overview-sections">' +
          '<div class="overview-meta-grid ' + (rightHtml ? '' : 'single-col') + '">' +
            leftConfigHtml +
            rightHtml +
          '</div>' +
          '<div class="env-secrets-grid ' + (secretsList.length > 0 ? '' : 'single-col') + '">' +
            envSectionHtml +
            secSectionHtml +
          '</div>' +
        '</div>';
    }

    function showMetricsBanner() {
      if (!metricsError && !metricsGcloud) return;
      currentPermissionGcloud = metricsGcloud || '';
      document.getElementById('permMessage').textContent = metricsError || 'Cloud Monitoring unavailable';
      document.getElementById('permGcloud').textContent = currentPermissionGcloud;
      document.getElementById('permGcloud').style.display = currentPermissionGcloud ? 'block' : 'none';
      document.getElementById('btnCopyPermCmd').style.display = currentPermissionGcloud ? 'inline-flex' : 'none';
      document.getElementById('permBanner').style.display = 'block';
    }

    function showRateLimitNotice(text) {
      const box = document.getElementById('logRateLimitNotice');
      const lbl = document.getElementById('logRateLimitText');
      if (!box || !lbl) return;
      lbl.textContent = text;
      box.style.display = 'flex';
    }

    function hideRateLimitNotice() {
      const box = document.getElementById('logRateLimitNotice');
      if (box) box.style.display = 'none';
    }

    function updateFetchButtonState() {
      const btn = document.getElementById('btnFetchLogs');
      if (!btn) return;
      const inCooldown = Date.now() < rateLimitCooldownUntil;
      btn.disabled = isFetchingLogs || inCooldown;
      if (isFetchingLogs) {
        btn.textContent = '⏳ Fetching...';
      } else if (inCooldown) {
        const rem = Math.max(1, Math.ceil((rateLimitCooldownUntil - Date.now()) / 1000));
        btn.textContent = '⏳ Cooldown (' + rem + 's)';
      } else {
        btn.textContent = '🔄 Fetch';
      }
    }

    function requestHistoricalFetch(fnName) {
      if (isFetchingLogs || Date.now() < rateLimitCooldownUntil) return;
      isFetchingLogs = true;
      updateFetchButtonState();
      if (!isListening) {
        document.getElementById('tailStatusBadge').textContent = '⏳ Fetching...';
      }
      vscode.postMessage({
        command: 'fetchHistoricalLogs',
        fnName,
        lookbackMinutes: Number(document.getElementById('logLookback').value || 60),
        minSeverity: document.getElementById('logSeverity').value,
        limit: 150,
      });
    }

    function startAdaptiveListening(fnName) {
      activeListenScope = fnName || '__all__';
      hideRateLimitNotice();
      vscode.postMessage({
        command: 'startListening',
        fnName: activeListenScope,
        lookbackMinutes: Number(document.getElementById('logLookback').value || 15),
        minSeverity: document.getElementById('logSeverity').value,
      });
    }

    document.body.addEventListener('click', (e) => {
      const kpiCard = e.target.closest('[data-kpi-action]');
      if (kpiCard) {
        const ka = kpiCard.dataset.kpiAction;
        if (ka === 'all') {
          selectedKind = 'all';
          document.getElementById('stateFilter').value = 'all';
          document.getElementById('regionFilter').value = 'all';
          document.getElementById('searchInput').value = '';
        } else if (ka === 'firestore' || ka === 'http') {
          selectedKind = selectedKind === ka ? 'all' : ka;
        } else if (ka === 'errors') {
          if (metricsState === 'permission_denied' || metricsState === 'api_disabled' || metricsState === 'error') {
            showMetricsBanner();
          } else {
            const sf = document.getElementById('stateFilter');
            sf.value = sf.value === 'ERRORS_24H' ? 'all' : 'ERRORS_24H';
          }
        } else if (ka === 'drift' && hasWorkspaceDir) {
          const sf = document.getElementById('stateFilter');
          const targetState = localOnlyFunctions.length > 0 ? 'Local Only' : 'Synced';
          sf.value = sf.value === targetState ? 'all' : targetState;
        }
        document.querySelectorAll('#triggerPills .filter-pill').forEach(p => {
          p.classList.toggle('active', p.dataset.kind === selectedKind);
        });
        renderTable();
        return;
      }

      const target = e.target.closest('[data-action]');
      if (target) {
        e.stopPropagation();
        const action = target.dataset.action;
        const fnName = target.dataset.fn;

        if (action === 'openCollection') {
          vscode.postMessage({ command: 'openCollectionTable', documentPattern: target.dataset.pattern });
        } else if (action === 'inspectSecret') {
          vscode.postMessage({ command: 'inspectSecret', secretId: target.dataset.secret, versionId: target.dataset.version || 'latest' });
        } else if (action === 'openSource') {
          vscode.postMessage({ command: 'openSource', fnName });
        } else if (action === 'console') {
          vscode.postMessage({ command: 'openConsole', fnName });
        } else if (action === 'copyText') {
          vscode.postMessage({ command: 'copyText', text: target.dataset.text });
        } else if (action === 'inspect') {
          openDrawer('details', fnName);
        } else if (action === 'test') {
          openDrawer('runner', fnName);
        } else if (action === 'fetchLogs') {
          document.getElementById('logFnScope').value = fnName;
          openDrawer('logs', fnName);
          requestHistoricalFetch(fnName);
        } else if (action === 'toggleListen' || action === 'listen') {
          if (isListening && activeListenScope === fnName) {
            vscode.postMessage({ command: 'stopListening' });
          } else {
            document.getElementById('logFnScope').value = fnName;
            openDrawer('logs', fnName);
            startAdaptiveListening(fnName);
          }
        } else if (action === 'showMetricsPerm') {
          showMetricsBanner();
        } else if (action === 'filterTrace') {
          activeTraceFilter = target.dataset.trace || '';
          updateActiveTraceChip();
          renderLogs();
        } else if (action === 'toggleEnvReveal') {
          const keyId = fnName + ':' + target.dataset.key;
          if (revealedEnvKeys.has(keyId)) revealedEnvKeys.delete(keyId);
          else revealedEnvKeys.add(keyId);
          renderDetails(fnName);
        } else if (action === 'addEnvStart') {
          addingEnvVar = true;
          editingEnvKey = null;
          envNoticeMsg = '';
          renderDetails(fnName);
          const inp = document.getElementById('newEnvKeyInput');
          if (inp) inp.focus();
        } else if (action === 'addEnvCancel') {
          addingEnvVar = false;
          renderDetails(fnName);
        } else if (action === 'addEnvSave') {
          const keyInp = document.getElementById('newEnvKeyInput');
          const valInp = document.getElementById('newEnvValInput');
          const newKey = (keyInp ? keyInp.value : '').trim();
          const newVal = valInp ? valInp.value : '';
          if (!newKey || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(newKey)) {
            if (keyInp) keyInp.focus();
            return;
          }
          if (RESERVED_ENV_KEYS.has(newKey)) return;
          envSaving = true;
          renderDetails(fnName);
          vscode.postMessage({ command: 'updateEnvVars', fnName, updates: { [newKey]: newVal } });
        } else if (action === 'editEnvStart') {
          editingEnvKey = target.dataset.key || null;
          addingEnvVar = false;
          envNoticeMsg = '';
          renderDetails(fnName);
          const inp = document.getElementById('editEnvValInput');
          if (inp) inp.focus();
        } else if (action === 'editEnvCancel') {
          editingEnvKey = null;
          renderDetails(fnName);
        } else if (action === 'editEnvSave') {
          const key = target.dataset.key;
          const valInp = document.getElementById('editEnvValInput');
          const newVal = valInp ? valInp.value : '';
          if (!key) return;
          envSaving = true;
          renderDetails(fnName);
          vscode.postMessage({ command: 'updateEnvVars', fnName, updates: { [key]: newVal } });
        } else if (action === 'deleteEnvVar') {
          const key = target.dataset.key;
          if (!key || RESERVED_ENV_KEYS.has(key)) return;
          envSaving = true;
          envNoticeMsg = '';
          renderDetails(fnName);
          vscode.postMessage({ command: 'updateEnvVars', fnName, updates: { [key]: null } });
        } else if (action === 'runSchedule') {
          vscode.postMessage({
            command: 'runScheduledJob',
            fnName,
            jobName: target.dataset.job,
          });
        }
        return;
      }

      const row = e.target.closest('tr[data-row-fn]');
      if (row) {
        const fnName = row.dataset.rowFn;
        enterFocusMode(fnName, 'details');
      }
    });

    document.getElementById('detailsContent').addEventListener('input', (e) => {
      if (e.target && e.target.id === 'envFilterInput') {
        envSearchQuery = e.target.value || '';
        const q = envSearchQuery.trim().toLowerCase();
        document.querySelectorAll('#detailsContent tr[data-env-key]').forEach(tr => {
          const key = tr.dataset.envKey || '';
          tr.style.display = (!q || key.includes(q)) ? '' : 'none';
        });
      }
    });

    document.querySelectorAll('.functions-table th.sortable').forEach(th => {
      th.addEventListener('click', () => {
        const col = th.dataset.sort;
        if (sortCol === col) {
          sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          sortCol = col;
          sortDir = col === 'health' ? 'desc' : 'asc';
        }
        renderTable();
      });
    });

    document.querySelectorAll('#triggerPills .filter-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('#triggerPills .filter-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        selectedKind = pill.dataset.kind;
        renderTable();
      });
    });

    document.getElementById('searchInput').addEventListener('input', renderTable);
    document.getElementById('stateFilter').addEventListener('change', renderTable);
    document.getElementById('regionFilter').addEventListener('change', renderTable);
    document.getElementById('btnClearFilters').addEventListener('click', () => {
      selectedKind = 'all';
      document.querySelectorAll('#triggerPills .filter-pill').forEach(p => {
        p.classList.toggle('active', p.dataset.kind === 'all');
      });
      document.getElementById('searchInput').value = '';
      document.getElementById('stateFilter').value = 'all';
      document.getElementById('regionFilter').value = 'all';
      renderTable();
    });

    document.querySelectorAll('.drawer-tab').forEach(tab => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    document.getElementById('btnCloseDrawer').addEventListener('click', () => {
      const drawer = document.getElementById('bottomDrawer');
      drawer.classList.remove('open');
      drawer.classList.remove('expanded');
      drawer.style.flex = '';
    });

    document.getElementById('btnExpandDrawer').addEventListener('click', () => {
      const drawer = document.getElementById('bottomDrawer');
      drawer.style.flex = '';
      drawer.classList.toggle('expanded');
    });

    (function initDrawerResize() {
      const handle = document.getElementById('drawerResizeHandle');
      const drawer = document.getElementById('bottomDrawer');
      let dragging = false;
      let startY = 0;
      let startH = 0;

      handle.addEventListener('mousedown', (e) => {
        dragging = true;
        startY = e.clientY;
        startH = drawer.getBoundingClientRect().height;
        handle.classList.add('dragging');
        drawer.classList.remove('expanded');
        e.preventDefault();
      });

      window.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const delta = startY - e.clientY;
        const maxH = Math.floor(window.innerHeight * 0.78);
        const nextH = Math.max(200, Math.min(maxH, startH + delta));
        drawer.style.flex = '0 0 ' + nextH + 'px';
      });

      window.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        handle.classList.remove('dragging');
      });
    })();

    document.getElementById('btnRefresh').addEventListener('click', () => {
      metricsState = 'loading';
      updateKpis();
      renderTable();
      if (viewMode === 'focus' && selectedFnName) {
        renderFocusView(selectedFnName);
      }
      vscode.postMessage({ command: 'refresh' });
    });

    document.getElementById('btnBackToFleet').addEventListener('click', () => {
      enterFleetMode();
    });

    document.getElementById('focusFnSwitcher').addEventListener('change', (e) => {
      const nextFn = e.target.value;
      if (!nextFn) return;
      const keepTab = activeTab || 'details';
      enterFocusMode(nextFn, keepTab);
      if (keepTab === 'logs') {
        if (isListening) {
          scheduleDebouncedListenRestart();
        } else {
          renderLogs();
        }
      }
    });

    document.getElementById('btnFocusRefresh').addEventListener('click', () => {
      document.getElementById('btnRefresh').click();
    });

    document.getElementById('btnFocusRunSchedule').addEventListener('click', () => {
      if (!selectedFnName) return;
      const fn = getCombinedFunctions().find(f => f.shortName === selectedFnName);
      if (!fn || !fn.scheduleInfo?.jobName) return;
      enterFocusMode(selectedFnName, 'runner');
      document.getElementById('runnerStatus').textContent = '⏳ Triggering Cloud Scheduler...';
      vscode.postMessage({
        command: 'runScheduledJob',
        fnName: fn.shortName,
        jobName: fn.scheduleInfo.jobName,
      });
    });

    document.getElementById('btnFocusSource').addEventListener('click', () => {
      if (selectedFnName) {
        vscode.postMessage({ command: 'openSource', fnName: selectedFnName });
      }
    });

    document.getElementById('btnFocusConsole').addEventListener('click', () => {
      if (selectedFnName) {
        vscode.postMessage({ command: 'openConsole', fnName: selectedFnName });
      }
    });

    document.getElementById('btnOpenOutput').addEventListener('click', () => {
      vscode.postMessage({ command: 'openOutputChannel' });
    });

    document.getElementById('btnListenAll').addEventListener('click', () => {
      if (isListening) {
        vscode.postMessage({ command: 'stopListening' });
      } else {
        document.getElementById('logFnScope').value = '__all__';
        openDrawer('logs');
        startAdaptiveListening('__all__');
      }
    });

    document.getElementById('btnToggleTail').addEventListener('click', () => {
      if (isListening) {
        vscode.postMessage({ command: 'stopListening' });
      } else {
        const fnName = document.getElementById('logFnScope').value;
        startAdaptiveListening(fnName);
      }
    });

    document.getElementById('btnFetchLogs').addEventListener('click', () => {
      const fnName = document.getElementById('logFnScope').value;
      requestHistoricalFetch(fnName);
    });

    document.getElementById('btnDismissRateLimit').addEventListener('click', hideRateLimitNotice);

    function scheduleDebouncedListenRestart() {
      if (!isListening) return;
      clearTimeout(listenRestartTimer);
      listenRestartTimer = setTimeout(() => {
        startAdaptiveListening(document.getElementById('logFnScope').value);
      }, 400);
    }

    document.getElementById('logFnScope').addEventListener('change', () => {
      renderLogs();
      scheduleDebouncedListenRestart();
    });
    document.getElementById('logSeverity').addEventListener('change', () => {
      renderLogs();
      scheduleDebouncedListenRestart();
    });
    document.getElementById('logSearchInput').addEventListener('input', renderLogs);
    document.getElementById('chkHideAccessLogs').addEventListener('change', (e) => {
      hideAccessLogs = !!e.target.checked;
      renderLogs();
    });
    document.getElementById('chkGroupTrace').addEventListener('change', renderLogs);
    document.getElementById('chkAutoScroll').addEventListener('change', (e) => {
      autoScroll = !!e.target.checked;
      if (autoScroll) {
        const vp = document.getElementById('logViewport');
        vp.scrollTop = vp.scrollHeight;
      }
    });
    document.getElementById('logViewport').addEventListener('scroll', (e) => {
      const vp = e.target;
      const nearBottom = vp.scrollHeight - vp.scrollTop - vp.clientHeight <= 24;
      if (!nearBottom && autoScroll) {
        autoScroll = false;
        document.getElementById('chkAutoScroll').checked = false;
      }
    });
    document.getElementById('activeTraceChip').addEventListener('click', () => {
      activeTraceFilter = '';
      updateActiveTraceChip();
      renderLogs();
    });

    document.getElementById('btnClearLogs').addEventListener('click', () => {
      logEntries = [];
      activeTraceFilter = '';
      updateActiveTraceChip();
      renderLogs();
      vscode.postMessage({ command: 'clearLogs' });
    });

    document.getElementById('btnExportLogs').addEventListener('click', () => {
      vscode.postMessage({ command: 'exportLogs', entries: logEntries });
    });

    document.getElementById('btnCopyPermCmd').addEventListener('click', () => {
      if (currentPermissionGcloud) {
        vscode.postMessage({ command: 'copyText', text: currentPermissionGcloud });
      }
    });

    document.getElementById('runnerFnSelect').addEventListener('change', (e) => syncRunnerSelection(e.target.value));
    document.getElementById('runnerMode').addEventListener('change', updateRunnerModeUi);
    document.getElementById('runnerMethod').addEventListener('change', updateRunnerUrlPreview);
    document.getElementById('runnerAuthMode').addEventListener('change', updateRunnerModeUi);
    document.getElementById('runnerPathSuffix').addEventListener('input', updateRunnerUrlPreview);
    document.getElementById('runnerBody').addEventListener('input', validateBodyJson);
    document.getElementById('ceDocPath').addEventListener('input', (e) => {
      e.target.dataset.autoFilled = '0';
    });

    document.getElementById('runnerBaseUrl').addEventListener('click', () => {
      const url = getRunnerTargetUrl();
      if (url) vscode.postMessage({ command: 'copyText', text: url });
    });

    document.querySelectorAll('[data-req-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchReqTab(btn.dataset.reqTab));
    });
    document.querySelectorAll('[data-res-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchResTab(btn.dataset.resTab));
    });

    document.getElementById('btnFormatBody').addEventListener('click', () => {
      const ta = document.getElementById('runnerBody');
      if (!ta || !ta.value.trim()) return;
      try {
        ta.value = JSON.stringify(JSON.parse(ta.value), null, 2);
        validateBodyJson();
      } catch {}
    });

    document.getElementById('btnClearBody').addEventListener('click', () => {
      const ta = document.getElementById('runnerBody');
      if (ta) {
        ta.value = '';
        validateBodyJson();
      }
    });

    document.getElementById('btnAddHeader').addEventListener('click', () => {
      if (runnerRawHeadersMode) {
        runnerRawHeadersMode = false;
        document.getElementById('runnerHeaders').style.display = 'none';
        document.getElementById('runnerHeadersKvList').style.display = 'flex';
        document.getElementById('btnToggleRawHeaders').textContent = 'Raw JSON';
        syncKvFromHeadersTextarea();
      }
      runnerHeadersRows.push({ enabled: true, key: '', value: '' });
      renderRunnerHeadersKv();
      syncHeadersTextareaFromKv();
    });

    document.getElementById('btnToggleRawHeaders').addEventListener('click', () => {
      runnerRawHeadersMode = !runnerRawHeadersMode;
      const ta = document.getElementById('runnerHeaders');
      const kv = document.getElementById('runnerHeadersKvList');
      const btn = document.getElementById('btnToggleRawHeaders');
      if (runnerRawHeadersMode) {
        syncHeadersTextareaFromKv();
        kv.style.display = 'none';
        ta.style.display = 'block';
        btn.textContent = 'Key-Value';
      } else {
        syncKvFromHeadersTextarea();
        ta.style.display = 'none';
        kv.style.display = 'flex';
        btn.textContent = 'Raw JSON';
      }
    });

    document.getElementById('runnerHeadersKvList').addEventListener('input', (e) => {
      const rowEl = e.target.closest('[data-kv-idx]');
      if (!rowEl) return;
      const idx = Number(rowEl.dataset.kvIdx);
      if (!runnerHeadersRows[idx]) return;
      runnerHeadersRows[idx].enabled = rowEl.querySelector('.kv-enabled').checked;
      runnerHeadersRows[idx].key = rowEl.querySelector('.kv-key').value;
      runnerHeadersRows[idx].value = rowEl.querySelector('.kv-val').value;
      syncHeadersTextareaFromKv();
    });

    document.getElementById('runnerHeadersKvList').addEventListener('change', (e) => {
      const rowEl = e.target.closest('[data-kv-idx]');
      if (!rowEl) return;
      const idx = Number(rowEl.dataset.kvIdx);
      if (!runnerHeadersRows[idx]) return;
      runnerHeadersRows[idx].enabled = rowEl.querySelector('.kv-enabled').checked;
      syncHeadersTextareaFromKv();
    });

    document.getElementById('runnerHeadersKvList').addEventListener('click', (e) => {
      const del = e.target.closest('.kv-del');
      if (!del) return;
      const rowEl = del.closest('[data-kv-idx]');
      if (!rowEl) return;
      const idx = Number(rowEl.dataset.kvIdx);
      runnerHeadersRows.splice(idx, 1);
      renderRunnerHeadersKv();
      syncHeadersTextareaFromKv();
    });

    document.getElementById('runnerHistoryList').addEventListener('click', (e) => {
      const itemEl = e.target.closest('[data-history-idx]');
      if (!itemEl) return;
      const h = runnerHistory[Number(itemEl.dataset.historyIdx)];
      if (!h) return;
      if (viewMode === 'focus' && h.fnName && h.fnName !== selectedFnName) {
        enterFocusMode(h.fnName, 'runner');
      } else {
        syncRunnerSelection(h.fnName);
      }
      document.getElementById('runnerMode').value = h.mode || 'https';
      document.getElementById('runnerMethod').value = h.method || 'POST';
      document.getElementById('runnerPathSuffix').value = h.pathSuffix || '';
      document.getElementById('runnerHeaders').value = JSON.stringify(h.headers || {}, null, 2);
      syncKvFromHeadersTextarea();
      document.getElementById('runnerBody').value = h.body || '';
      document.getElementById('runnerAuthMode').value = h.authMode || 'none';
      updateRunnerModeUi();
      validateBodyJson();
      renderResponseView(h.status, h.statusText, h.durationMs, h.responseHeaders, h.bodyText, h.url);
    });

    document.getElementById('btnTogglePrettyRes').addEventListener('click', () => {
      lastResponsePretty = !lastResponsePretty;
      renderResponseBodyHtml();
    });

    document.getElementById('tab-runner').addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('btnSendInvoke').click();
      }
    });

    document.getElementById('btnPickAuthUser').addEventListener('click', () => {
      vscode.postMessage({ command: 'pickAuthUser' });
    });

    document.getElementById('btnLoadLiveDoc').addEventListener('click', () => {
      const docPath = document.getElementById('ceDocPath').value.trim();
      vscode.postMessage({ command: 'loadLiveDocForRunner', docPath });
    });

    document.getElementById('btnCopyCurl').addEventListener('click', () => {
      const url = getRunnerTargetUrl();
      if (!url) return;
      if (!runnerRawHeadersMode) {
        syncHeadersTextareaFromKv();
      }
      const mode = document.getElementById('runnerMode').value;
      const method = mode === 'callable' ? 'POST' : document.getElementById('runnerMethod').value;
      let headersObj = {};
      try { headersObj = JSON.parse(document.getElementById('runnerHeaders').value || '{}'); } catch {}
      const lines = ['curl -X ' + method + " '" + url + "'"];
      for (const [k, v] of Object.entries(headersObj)) {
        lines.push("  -H '" + k + ': ' + String(v).replace(/'/g, "'\\\\''") + "'");
      }
      const authMode = document.getElementById('runnerAuthMode').value;
      if (authMode === 'oidc') {
        lines.push('  -H "Authorization: Bearer $(gcloud auth print-identity-token)"');
      } else if (authMode === 'customBearer') {
        const tok = document.getElementById('runnerCustomBearer').value.trim() || '<TOKEN>';
        lines.push("  -H 'Authorization: Bearer " + tok + "'");
      }
      if (method !== 'GET' && method !== 'HEAD') {
        let body = document.getElementById('runnerBody').value || '';
        if (mode === 'callable') {
          try {
            const p = body.trim() ? JSON.parse(body) : {};
            body = JSON.stringify(p && typeof p === 'object' && 'data' in p ? p : { data: p });
          } catch {}
        }
        if (body) {
          lines.push("  -d '" + body.replace(/'/g, "'\\\\''") + "'");
        }
      }
      vscode.postMessage({ command: 'copyText', text: lines.join(' \\\\\\n') });
    });

    document.getElementById('btnRunScheduleNow').addEventListener('click', () => {
      const fnName = (viewMode === 'focus' && selectedFnName) ? selectedFnName : document.getElementById('runnerFnSelect').value;
      const fn = getCombinedFunctions().find(f => f.shortName === fnName);
      if (!fn || !fn.scheduleInfo?.jobName) return;
      document.getElementById('runnerStatus').textContent = '⏳ Triggering Cloud Scheduler...';
      vscode.postMessage({
        command: 'runScheduledJob',
        fnName: fn.shortName,
        jobName: fn.scheduleInfo.jobName,
      });
    });

    document.getElementById('btnCopyResponse').addEventListener('click', () => {
      const txt = lastResponsePretty ? (lastResponseText || lastResponseRawText) : (lastResponseRawText || lastResponseText);
      if (txt) {
        vscode.postMessage({ command: 'copyText', text: txt });
      }
    });

    document.getElementById('btnSendInvoke').addEventListener('click', () => {
      const fnName = (viewMode === 'focus' && selectedFnName) ? selectedFnName : document.getElementById('runnerFnSelect').value;
      const mode = document.getElementById('runnerMode').value;
      const statusEl = document.getElementById('runnerStatus');
      const outputEl = document.getElementById('runnerOutput');
      const pillEl = document.getElementById('runnerStatusPill');
      const metaEl = document.getElementById('runnerMetaLabel');

      if (!runnerRawHeadersMode) {
        syncHeadersTextareaFromKv();
      }

      if (mode === 'cloudevent') {
        const docPath = document.getElementById('ceDocPath').value.trim();
        const beforeRaw = document.getElementById('ceBefore').value;
        const afterRaw = document.getElementById('ceAfter').value;
        if (!docPath) {
          statusEl.textContent = '❌ Document path required';
          outputEl.textContent = 'Validation Error: Enter a Firestore document path (e.g. orders/order_123).';
          return;
        }
        try {
          if (beforeRaw.trim()) JSON.parse(beforeRaw);
        } catch (err) {
          statusEl.textContent = '❌ Invalid JSON';
          outputEl.textContent = 'Validation Error in Before Data JSON: ' + err.message;
          return;
        }
        try {
          if (afterRaw.trim()) JSON.parse(afterRaw);
        } catch (err) {
          statusEl.textContent = '❌ Invalid JSON';
          outputEl.textContent = 'Validation Error in After Data JSON: ' + err.message;
          return;
        }
        statusEl.textContent = '⏳ Sending...';
        pillEl.style.display = 'none';
        metaEl.textContent = '';
        pendingRunnerSnapshot = {
          fnName,
          mode,
          method: 'EVENT',
          pathSuffix: ' (' + docPath + ')',
          headers: {},
          body: afterRaw,
          authMode: 'none',
        };
        vscode.postMessage({
          command: 'invokeFunction',
          fnName,
          options: {
            method: 'POST',
            cloudEvent: {
              operation: document.getElementById('ceOperation').value,
              docPath,
              beforeRaw,
              afterRaw,
            }
          }
        });
      } else {
        let headersObj = {};
        const rawHeaders = document.getElementById('runnerHeaders').value.trim();
        if (rawHeaders) {
          try {
            headersObj = JSON.parse(rawHeaders);
            if (!headersObj || typeof headersObj !== 'object' || Array.isArray(headersObj)) {
              throw new Error('Headers must be a JSON object.');
            }
          } catch (err) {
            statusEl.textContent = '❌ Invalid Headers JSON';
            outputEl.textContent = 'Validation Error in Request Headers: ' + err.message;
            return;
          }
        }
        const method = mode === 'callable' ? 'POST' : document.getElementById('runnerMethod').value;
        const bodyRaw = document.getElementById('runnerBody').value;
        if (mode === 'callable' && bodyRaw.trim()) {
          try {
            JSON.parse(bodyRaw);
          } catch (err) {
            statusEl.textContent = '❌ Invalid Callable JSON';
            outputEl.textContent = 'Validation Error in Callable data JSON: ' + err.message;
            return;
          }
        }
        const authMode = document.getElementById('runnerAuthMode').value;
        const customBearerToken = authMode === 'customBearer' ? document.getElementById('runnerCustomBearer').value.trim() : undefined;
        if (authMode === 'customBearer' && !customBearerToken) {
          statusEl.textContent = '❌ Token required';
          outputEl.textContent = 'Validation Error: Paste a Bearer token or choose another Auth mode.';
          return;
        }

        const pathSuffix = document.getElementById('runnerPathSuffix').value;
        statusEl.textContent = '⏳ Sending...';
        pillEl.style.display = 'none';
        metaEl.textContent = '';
        pendingRunnerSnapshot = {
          fnName,
          mode,
          method,
          pathSuffix,
          headers: headersObj,
          body: bodyRaw,
          authMode,
        };
        vscode.postMessage({
          command: 'invokeFunction',
          fnName,
          options: {
            method,
            pathSuffix,
            headers: headersObj,
            body: bodyRaw,
            isCallable: mode === 'callable',
            authMode: authMode === 'customBearer' ? 'none' : authMode,
            uid: document.getElementById('runnerSelectedUid').value || undefined,
            customBearerToken,
          }
        });
      }
    });

    function mergeLogsIntoBuffer(incoming) {
      if (!incoming || incoming.length === 0) return false;
      const seen = new Set(logEntries.map(x => x.insertId));
      let added = false;
      for (const e of incoming) {
        if (!seen.has(e.insertId)) {
          logEntries.push(e);
          seen.add(e.insertId);
          added = true;
        }
      }
      if (added) {
        logEntries.sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''));
        if (logEntries.length > 1000) {
          logEntries = logEntries.slice(logEntries.length - 1000);
        }
      }
      return added;
    }

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (msg.type === 'init') {
        allFunctions = msg.functions || [];
        localOnlyFunctions = msg.localOnlyFunctions || [];
        hasWorkspaceDir = !!msg.hasWorkspaceDir;
        isEmulator = !!msg.isEmulator;
        metricsState = (isEmulator || allFunctions.length === 0) ? 'ok' : 'loading';
        metricsError = '';
        metricsGcloud = '';
        applyEnvShields(!!msg.isReadOnly, msg.environment);

        const permBanner = document.getElementById('permBanner');
        if (msg.permissionError) {
          currentPermissionGcloud = msg.permissionError.gcloudCommand || '';
          document.getElementById('permMessage').textContent = msg.permissionError.message || 'Permission error';
          document.getElementById('permGcloud').textContent = currentPermissionGcloud;
          document.getElementById('permGcloud').style.display = currentPermissionGcloud ? 'block' : 'none';
          document.getElementById('btnCopyPermCmd').style.display = currentPermissionGcloud ? 'inline-flex' : 'none';
          permBanner.style.display = 'block';
        } else {
          permBanner.style.display = 'none';
        }

        if (msg.initialFilter) {
          document.getElementById('searchInput').value = msg.initialFilter;
        }
        updateDropdowns();
        updateTriggerPillCounts();
        updateKpis();
        renderTable();

        if (msg.focusFunction) {
          if (msg.focusTab === 'logs') {
            activeListenScope = msg.focusFunction;
          }
          enterFocusMode(msg.focusFunction, msg.focusTab || 'details');
        } else if (viewMode === 'focus' && selectedFnName && getCombinedFunctions().some(f => f.shortName === selectedFnName)) {
          enterFocusMode(selectedFnName, activeTab || 'details');
        } else {
          enterFleetMode();
        }
      }

      if (msg.type === 'navigate') {
        if (msg.initialFilter !== undefined) {
          document.getElementById('searchInput').value = msg.initialFilter || '';
        }
        if (msg.viewMode === 'focus' && msg.focusFunction) {
          if (msg.focusTab === 'logs') {
            activeListenScope = msg.focusFunction;
          }
          enterFocusMode(msg.focusFunction, msg.focusTab || 'details');
        } else {
          enterFleetMode();
        }
      }

      if (msg.type === 'metricsUpdated') {
        metricsMapCache = msg.metrics || {};
        metricsState = msg.status || 'ok';
        metricsError = msg.errorMessage || '';
        metricsGcloud = msg.gcloudCommand || '';
        allFunctions.forEach(f => {
          const hit = resolveMetrics(f);
          if (hit) {
            f.metrics24h = hit;
          }
        });
        updateKpis();
        renderTable();
        if (viewMode === 'focus' && selectedFnName) {
          renderFocusView(selectedFnName);
        }
        if (activeTab === 'details' && selectedFnName) {
          renderDetails(selectedFnName);
        }
      }

      if (msg.type === 'schedulesUpdated') {
        const schedMap = msg.schedules || {};
        allFunctions.forEach(f => {
          const info = schedMap[f.shortName] || schedMap[f.name];
          if (info) {
            f.scheduleInfo = info;
          }
        });
        renderTable();
        if (viewMode === 'focus' && selectedFnName) {
          renderFocusView(selectedFnName);
        }
        if (activeTab === 'details' && selectedFnName) {
          renderDetails(selectedFnName);
        }
        if (activeTab === 'runner' && selectedFnName) {
          updateRunnerUrlPreview();
          updateRunnerContextNote();
        }
      }

      if (msg.type === 'tailState') {
        isListening = !!msg.listening;
        if (!isListening) {
          activeListenScope = null;
        } else if (!activeListenScope) {
          activeListenScope = document.getElementById('logFnScope').value || '__all__';
        }
        const btnAll = document.getElementById('btnListenAll');
        const btnToggle = document.getElementById('btnToggleTail');
        const badge = document.getElementById('tailStatusBadge');
        if (isListening) {
          btnAll.textContent = '⏹ Stop Listening';
          btnAll.classList.add('listen-active');
          btnToggle.textContent = '⏹ Stop Tail';
          btnToggle.classList.add('listen-active');
          if (msg.paused) {
            badge.textContent = '⏸ Paused (hidden)';
          } else if (msg.rateLimitUntilMs && msg.rateLimitUntilMs > Date.now()) {
            const rem = Math.max(1, Math.ceil((msg.rateLimitUntilMs - Date.now()) / 1000));
            badge.textContent = '⏳ Cooldown (' + rem + 's)';
          } else {
            const sec = Math.round((msg.intervalMs || 6000) / 1000);
            badge.textContent = '🟢 Live (' + sec + 's adaptive)';
          }
        } else {
          btnAll.textContent = '📡 Listen All Logs';
          btnAll.classList.remove('listen-active');
          btnToggle.textContent = '▶ Start Live Listen';
          btnToggle.classList.remove('listen-active');
          badge.textContent = '⏸ Idle';
        }
        renderTable();
      }

      if (msg.type === 'logsBatch' || msg.type === 'historicalLogsLoaded') {
        if (msg.type === 'historicalLogsLoaded') {
          isFetchingLogs = false;
          updateFetchButtonState();
        }
        const incoming = msg.entries || [];
        mergeLogsIntoBuffer(incoming);
        renderLogs();
        if (msg.type === 'historicalLogsLoaded' && !isListening) {
          document.getElementById('tailStatusBadge').textContent = '✓ Fetched (' + incoming.length + ')';
        }
        if (msg.rateLimitError) {
          const waitSec = msg.rateLimitError.retryAfterSeconds || 35;
          rateLimitCooldownUntil = Date.now() + waitSec * 1000;
          updateFetchButtonState();
          setTimeout(() => {
            updateFetchButtonState();
          }, waitSec * 1000 + 150);
          showRateLimitNotice(
            '⏳ ' + msg.rateLimitError.message + ' (' + waitSec + 's cooldown)' +
            (msg.autoPausedReason ? ' — ' + msg.autoPausedReason : '')
          );
        } else if (msg.autoPausedReason) {
          showRateLimitNotice('⏱️ ' + msg.autoPausedReason);
        } else if (msg.errorMessage) {
          showRateLimitNotice('⚠️ ' + msg.errorMessage);
        } else if (incoming.length > 0) {
          hideRateLimitNotice();
        }
        if (msg.permissionError) {
          currentPermissionGcloud = msg.permissionError.gcloudCommand || '';
          document.getElementById('permMessage').textContent = msg.permissionError.message;
          document.getElementById('permGcloud').textContent = currentPermissionGcloud;
          document.getElementById('permGcloud').style.display = currentPermissionGcloud ? 'block' : 'none';
          document.getElementById('btnCopyPermCmd').style.display = currentPermissionGcloud ? 'inline-flex' : 'none';
          document.getElementById('permBanner').style.display = 'block';
        }
      }

      if (msg.type === 'authUserPicked') {
        document.getElementById('runnerSelectedUid').value = msg.uid || '';
        const note = document.getElementById('runnerPickedUserNote');
        note.textContent = msg.label ? 'Impersonating: ' + msg.label : '';
        note.style.display = msg.label ? 'block' : 'none';
      }

      if (msg.type === 'liveDocLoaded') {
        const docIn = document.getElementById('ceDocPath');
        if (msg.docPath) {
          docIn.value = msg.docPath;
          docIn.dataset.autoFilled = '0';
        }
        if (msg.jsonText) document.getElementById('ceAfter').value = msg.jsonText;
      }

      if (msg.type === 'scheduleRunResult') {
        const statusEl = document.getElementById('runnerStatus');
        statusEl.textContent = msg.ok ? ('✓ Triggered (' + msg.fnName + ')') : '❌ Trigger failed';
        renderResponseView(
          msg.status || 0,
          msg.statusText || (msg.ok ? 'OK' : 'ERROR'),
          undefined,
          {},
          msg.bodyText || (msg.ok ? 'Cloud Scheduler job triggered successfully.' : 'Failed to trigger schedule.'),
          ''
        );
      }

      if (msg.type === 'invokeResult') {
        document.getElementById('runnerStatus').textContent = '';
        renderResponseView(
          msg.status,
          msg.statusText,
          msg.durationMs,
          msg.responseHeaders || {},
          msg.bodyText || '',
          msg.url
        );
        if (pendingRunnerSnapshot) {
          pushRunnerHistory({
            ...pendingRunnerSnapshot,
            ts: new Date().toTimeString().slice(0, 8),
            status: msg.status,
            statusText: msg.statusText,
            durationMs: msg.durationMs,
            responseHeaders: msg.responseHeaders || {},
            bodyText: msg.bodyText || '',
            url: msg.url,
          });
          pendingRunnerSnapshot = null;
        }
      }

      if (msg.type === 'invokeError') {
        document.getElementById('runnerStatus').textContent = '❌ Failed';
        renderResponseView(
          0,
          'ERROR',
          undefined,
          {},
          'Error: ' + (msg.error || 'Invocation failed'),
          ''
        );
        if (pendingRunnerSnapshot) {
          pushRunnerHistory({
            ...pendingRunnerSnapshot,
            ts: new Date().toTimeString().slice(0, 8),
            status: 0,
            statusText: 'ERROR',
            durationMs: 0,
            responseHeaders: {},
            bodyText: 'Error: ' + (msg.error || 'Invocation failed'),
            url: '',
          });
          pendingRunnerSnapshot = null;
        }
      }

      if (msg.type === 'connectionState') {
        applyEnvShields(!!msg.isReadOnly, msg.environment);
      }

      if (msg.type === 'envVarsUpdated') {
        envSaving = false;
        addingEnvVar = false;
        editingEnvKey = null;
        envNoticeMsg = '✓ Saved & rolled out! Remember to update your deployment .env / CI config.';
        allFunctions.forEach(f => {
          if (f.shortName === msg.fnName) {
            f.environmentVariables = msg.environmentVariables || {};
            if (msg.updateTime) f.updateTime = msg.updateTime;
          }
        });
        renderTable();
        if (viewMode === 'focus' && selectedFnName === msg.fnName) {
          renderFocusView(msg.fnName);
        }
        if (activeTab === 'details' && selectedFnName === msg.fnName) {
          renderDetails(msg.fnName);
        }
      }

      if (msg.type === 'envVarsError') {
        envSaving = false;
        if (activeTab === 'details' && selectedFnName === msg.fnName) {
          renderDetails(msg.fnName);
        }
      }
    });

    vscode.postMessage({ command: 'ready' });
  `;
}
