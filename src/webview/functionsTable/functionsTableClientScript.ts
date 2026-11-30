export function getFunctionsTableClientScript(): string {
  return `
    const vscode = acquireVsCodeApi();
    let allFunctions = [];
    let localOnlyFunctions = [];
    let selectedKind = 'all';
    let selectedFnName = null;
    let activeTab = 'logs';
    let isListening = false;
    let logEntries = [];
    let currentPermissionGcloud = '';

    function esc(v) {
      return String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function applyEnvShields(isReadOnly, env) {
      const roBadge = document.getElementById('readOnlyBadge');
      if (roBadge) roBadge.style.display = isReadOnly ? 'inline-block' : 'none';
      const envBadge = document.getElementById('envBadge');
      if (envBadge) {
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
      }
    }

    function getCombinedFunctions() {
      return [...allFunctions, ...localOnlyFunctions];
    }

    function openDrawer(tab, fnName) {
      const drawer = document.getElementById('bottomDrawer');
      drawer.classList.add('open');
      if (fnName) {
        selectedFnName = fnName;
        const lbl = document.getElementById('drawerTargetLabel');
        lbl.textContent = fnName;
        lbl.style.display = 'inline-block';
      }
      switchTab(tab);
    }

    function switchTab(tab) {
      activeTab = tab;
      document.querySelectorAll('.drawer-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
      });
      document.querySelectorAll('.tab-panel').forEach(p => {
        p.style.display = p.id === 'tab-' + tab ? 'block' : 'none';
      });
      if (tab === 'details' && selectedFnName) {
        renderDetails(selectedFnName);
      }
      if (tab === 'runner' && selectedFnName) {
        syncRunnerSelection(selectedFnName);
      }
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
      updateRunnerModeUi();
      if (fn.firestoreTrigger?.documentPattern) {
        const docIn = document.getElementById('ceDocPath');
        if (docIn && !docIn.value) {
          docIn.value = fn.firestoreTrigger.documentPattern.replace(/\\{[^}]+\\}/g, 'sample_id');
        }
        if (fn.firestoreTrigger.operation) {
          document.getElementById('ceOperation').value = fn.firestoreTrigger.operation;
        }
      }
    }

    function updateRunnerModeUi() {
      const mode = document.getElementById('runnerMode').value;
      document.getElementById('runnerHttpControls').style.display = mode === 'cloudevent' ? 'none' : 'block';
      document.getElementById('runnerCloudEventControls').style.display = mode === 'cloudevent' ? 'block' : 'none';
      document.getElementById('runnerMethod').style.display = mode === 'https' ? 'inline-block' : 'none';
      const authMode = document.getElementById('runnerAuthMode').value;
      document.getElementById('btnPickAuthUser').style.display = authMode === 'firebaseUser' ? 'inline-block' : 'none';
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
    }

    function updateKpis() {
      const v2Count = allFunctions.filter(f => f.environment !== 'GEN_1').length;
      const v1Count = allFunctions.filter(f => f.environment === 'GEN_1').length;
      document.getElementById('kpiTotal').textContent = allFunctions.length;
      document.getElementById('kpiGenSplit').textContent = v1Count > 0 ? v2Count + ' v2 • ' + v1Count + ' v1' : v2Count + ' v2';
      document.getElementById('kpiFirestore').textContent = allFunctions.filter(f => f.triggerKind === 'firestore').length;
      document.getElementById('kpiHttp').textContent = allFunctions.filter(f => f.triggerKind === 'https' || f.triggerKind === 'callable').length;
      document.getElementById('kpiLocalOnly').textContent = localOnlyFunctions.length;

      let totalInv = 0;
      let totalErr = 0;
      let hasMetrics = false;
      for (const f of allFunctions) {
        if (f.metrics24h) {
          hasMetrics = true;
          totalInv += f.metrics24h.invocations || 0;
          totalErr += f.metrics24h.errors || 0;
        }
      }
      if (hasMetrics) {
        document.getElementById('kpiInvocations').textContent = totalInv.toLocaleString();
        const pct = totalInv > 0 ? ((totalErr / totalInv) * 100).toFixed(1) : '0.0';
        document.getElementById('kpiErrors').textContent = totalErr > 0 ? totalErr + ' errs (' + pct + '%)' : '0% err';
      } else {
        document.getElementById('kpiInvocations').textContent = '—';
        document.getElementById('kpiErrors').textContent = '';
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
          secrets,
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }

    function renderTable() {
      const tbody = document.getElementById('fnTableBody');
      const rows = getCombinedFunctions().filter(matchesFilter);

      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-msg">No Cloud Functions match the active filters.</td></tr>';
        return;
      }

      tbody.innerHTML = rows.map(fn => {
        const genCls = fn.environment === 'GEN_1' ? 'gen-v1' : 'gen-v2';
        const genTxt = fn.environment === 'GEN_1' ? 'v1' : 'v2';
        const syncCls = 'sync-' + String(fn.syncStatus || 'Cloud Only').replace(/\\s+/g, '');
        const stateCls = 'state-' + (fn.state || 'UNKNOWN');

        let triggerHtml = esc(fn.triggerSummary);
        if (fn.triggerKind === 'firestore' && fn.firestoreTrigger) {
          const pat = fn.firestoreTrigger.documentPattern || '';
          triggerHtml =
            '<span class="badge" style="margin-right:4px;">⚡ ' + esc(fn.firestoreTrigger.operation) + '</span>' +
            '<a class="trigger-link" data-action="openCollection" data-pattern="' + esc(pat) + '" title="Open collection / collection group in Table View">' + esc(pat) + '</a>' +
            '<div style="font-size:0.78em; opacity:0.7; margin-top:2px;">db: ' + esc(fn.firestoreTrigger.database || '(default)') +
            (fn.firestoreTrigger.withAuthContext ? ' • AuthCtx' : '') + '</div>';
        } else if (fn.uri) {
          triggerHtml = '<div style="font-weight:600;">' + esc(fn.triggerSummary) + '</div>' +
            '<div style="font-size:0.78em; opacity:0.7; font-family:var(--mono-font); max-width:260px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + esc(fn.uri) + '">' + esc(fn.uri) + '</div>';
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
        const secretsHtml = (secrets.length > 0
          ? secrets.map(s => '<span class="secret-chip" data-action="inspectSecret" data-secret="' + esc(s.secret) + '" data-version="' + esc(s.version || 'latest') + '" title="Inspect Secret in Studio">🔐 ' + esc(s.secret) + '</span>').join('')
          : '') + (envCount > 0 ? '<span class="badge" style="font-size:0.74em;">' + envCount + ' env</span>' : (secrets.length === 0 ? '<span style="opacity:0.5;">—</span>' : ''));

        let healthHtml = '<span style="opacity:0.55;">—</span>';
        if (fn.metrics24h) {
          const errStyle = fn.metrics24h.errors > 0 ? 'color:#f85149; font-weight:600;' : 'color:#3fb950;';
          healthHtml = '<div>' + fn.metrics24h.invocations.toLocaleString() + ' reqs</div>' +
            '<div style="font-size:0.78em; ' + errStyle + '">' + fn.metrics24h.errors + ' err (' + fn.metrics24h.errorRatePercent + '%)</div>';
        }

        const isActiveListen = isListening && document.getElementById('logFnScope').value === fn.shortName;

        return '<tr>' +
          '<td>' +
            '<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">' +
              '<strong>' + esc(fn.shortName) + '</strong>' +
              '<span class="gen-badge ' + genCls + '">' + genTxt + '</span>' +
              '<span class="state-pill ' + stateCls + '">' + esc(fn.state) + '</span>' +
              '<span class="sync-pill ' + syncCls + '">' + esc(fn.syncStatus || 'Cloud Only') + '</span>' +
            '</div>' +
            (fn.sourceLocation ? '<div style="font-size:0.78em; margin-top:2px;"><a class="trigger-link" data-action="openSource" data-fn="' + esc(fn.shortName) + '">📄 ' + esc(fn.sourceLocation.filePath.split('/').slice(-2).join('/')) + ':' + fn.sourceLocation.line + '</a></div>' : '') +
          '</td>' +
          '<td>' + triggerHtml + '</td>' +
          '<td><div>' + esc(fn.region) + '</div><div style="font-size:0.78em; opacity:0.72;">' + esc(fn.runtime || (fn.isEmulated ? 'emulator' : '—')) + '</div></td>' +
          '<td>' + computeHtml + '</td>' +
          '<td>' + secretsHtml + '</td>' +
          '<td>' + healthHtml + '</td>' +
          '<td>' +
            '<div class="row-actions">' +
              '<button class="btn-xs secondary ' + (isActiveListen ? 'listen-active' : '') + '" data-action="listen" data-fn="' + esc(fn.shortName) + '" title="Listen to live logs">📡 Listen</button>' +
              '<button class="btn-xs secondary" data-action="test" data-fn="' + esc(fn.shortName) + '" title="Test / Invoke">▶️</button>' +
              '<button class="btn-xs secondary" data-action="inspect" data-fn="' + esc(fn.shortName) + '" title="Inspect details & env">🔍</button>' +
              (fn.sourceLocation ? '<button class="btn-xs secondary" data-action="openSource" data-fn="' + esc(fn.shortName) + '" title="Jump to workspace source">💻</button>' : '') +
              (!fn.isEmulated && fn.syncStatus !== 'Local Only' ? '<button class="btn-xs secondary" data-action="console" data-fn="' + esc(fn.shortName) + '" title="Open in Google Cloud Console">↗</button>' : '') +
            '</div>' +
          '</td>' +
        '</tr>';
      }).join('');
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
        if (q) {
          const hay = (e.functionName + ' ' + e.message + ' ' + (e.traceId || '') + ' ' + (e.executionId || '')).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (filtered.length === 0) {
        vp.innerHTML = '<div class="empty-msg">' + (isListening ? '📡 Listening for new log entries...' : 'No log entries captured yet.') + '</div>';
        return;
      }

      const renderEntry = (e) => {
        const ts = e.timestamp.includes('T') ? e.timestamp.split('T')[1].replace('Z', '') : e.timestamp;
        const badges = [];
        if (e.isColdStart) badges.push('<span class="badge" style="background:rgba(79,193,255,0.18); color:#4fc1ff;">❄️ Cold Start</span>');
        if (e.latencyMs !== undefined) badges.push('<span class="badge">' + e.latencyMs + 'ms</span>');
        if (e.httpStatus !== undefined) badges.push('<span class="badge">HTTP ' + e.httpStatus + '</span>');
        if (e.traceId) badges.push('<span class="badge" title="Trace ID">' + esc(e.traceId.slice(0, 8)) + '</span>');

        const payloadHtml = e.jsonPayload
          ? '<details style="margin-top:3px;"><summary style="cursor:pointer; opacity:0.75;">JSON Payload</summary><pre style="margin:4px 0 0; white-space:pre-wrap; font-size:0.92em;">' + esc(JSON.stringify(e.jsonPayload, null, 2)) + '</pre></details>'
          : '';

        return '<div class="log-line">' +
          '<span style="opacity:0.65; white-space:nowrap;">' + esc(ts) + '</span>' +
          '<span class="log-sev sev-' + esc(e.severity) + '">' + esc(e.severity) + '</span>' +
          '<span style="font-weight:600; color:#4fc1ff; white-space:nowrap;">[' + esc(e.functionName) + ']</span>' +
          '<div style="flex:1; min-width:0; word-break:break-word;">' +
            '<span>' + esc(e.message) + '</span> ' + badges.join(' ') + payloadHtml +
          '</div>' +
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
      vp.scrollTop = vp.scrollHeight;
    }

    function renderDetails(fnName) {
      const fn = getCombinedFunctions().find(f => f.shortName === fnName);
      const container = document.getElementById('detailsContent');
      if (!fn) {
        container.innerHTML = '<div class="empty-msg">Function not found.</div>';
        return;
      }

      const envRows = Object.entries(fn.environmentVariables || {})
        .map(([k, v]) => '<tr><td><code>' + esc(k) + '</code></td><td><code>' + esc(v) + '</code></td></tr>')
        .join('');
      const secRows = (fn.secretEnvironmentVariables || [])
        .map(s => '<tr><td><code>' + esc(s.key) + '</code></td><td><span class="secret-chip" data-action="inspectSecret" data-secret="' + esc(s.secret) + '" data-version="' + esc(s.version || 'latest') + '">🔐 ' + esc(s.secret) + '@' + esc(s.version || 'latest') + '</span></td></tr>')
        .join('');

      container.innerHTML =
        '<div class="details-grid">' +
          '<div class="detail-box"><div class="detail-k">Resource Name</div><div class="detail-v">' + esc(fn.name) + '</div></div>' +
          '<div class="detail-box"><div class="detail-k">Generation / Runtime</div><div class="detail-v">' + esc(fn.environment) + ' • ' + esc(fn.runtime || '—') + '</div></div>' +
          '<div class="detail-box"><div class="detail-k">Cloud Run Service</div><div class="detail-v">' + esc(fn.cloudRunService || '—') + '</div></div>' +
          '<div class="detail-box"><div class="detail-k">Service Account</div><div class="detail-v">' + esc(fn.serviceAccountEmail || 'Default') + '</div></div>' +
          '<div class="detail-box"><div class="detail-k">Memory / CPU / Concurrency</div><div class="detail-v">' + esc(fn.availableMemory || 'default') + ' / ' + esc(fn.availableCpu || 'default') + ' / conc ' + esc(fn.maxInstanceRequestConcurrency ?? 80) + '</div></div>' +
          '<div class="detail-box"><div class="detail-k">Ingress / VPC</div><div class="detail-v">' + esc(fn.ingressSettings || 'ALLOW_ALL') + (fn.vpcConnector ? ' • ' + esc(fn.vpcConnector) : '') + '</div></div>' +
        '</div>' +
        (fn.uri ? '<div style="margin-bottom:10px;"><strong>Endpoint URL:</strong> <code>' + esc(fn.uri) + '</code> <button class="btn-xs secondary" data-action="copyText" data-text="' + esc(fn.uri) + '">📋 Copy URL</button></div>' : '') +
        (fn.eventTriggerRaw ? '<div style="margin-bottom:10px;"><strong>Eventarc Trigger Spec:</strong><pre class="perm-code">' + esc(JSON.stringify(fn.eventTriggerRaw, null, 2)) + '</pre></div>' : '') +
        '<div class="runner-grid">' +
          '<div><strong>Environment Variables</strong>' +
            (envRows ? '<table style="margin-top:6px;"><thead><tr><th>Key</th><th>Value</th></tr></thead><tbody>' + envRows + '</tbody></table>' : '<div style="opacity:0.6; margin-top:6px;">None</div>') +
          '</div>' +
          '<div><strong>Secret Manager Bindings</strong>' +
            (secRows ? '<table style="margin-top:6px;"><thead><tr><th>Env Key</th><th>Secret</th></tr></thead><tbody>' + secRows + '</tbody></table>' : '<div style="opacity:0.6; margin-top:6px;">None</div>') +
          '</div>' +
        '</div>';
    }

    document.body.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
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
      } else if (action === 'listen') {
        document.getElementById('logFnScope').value = fnName;
        openDrawer('logs', fnName);
        vscode.postMessage({ command: 'startListening', fnName });
      }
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

    document.querySelectorAll('.drawer-tab').forEach(tab => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    document.getElementById('btnCloseDrawer').addEventListener('click', () => {
      document.getElementById('bottomDrawer').classList.remove('open');
    });

    document.getElementById('btnRefresh').addEventListener('click', () => {
      vscode.postMessage({ command: 'refresh' });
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
        vscode.postMessage({ command: 'startListening', fnName: '__all__' });
      }
    });

    document.getElementById('btnToggleTail').addEventListener('click', () => {
      if (isListening) {
        vscode.postMessage({ command: 'stopListening' });
      } else {
        const fnName = document.getElementById('logFnScope').value;
        vscode.postMessage({ command: 'startListening', fnName });
      }
    });

    document.getElementById('logFnScope').addEventListener('change', () => {
      renderLogs();
      if (isListening) {
        vscode.postMessage({ command: 'startListening', fnName: document.getElementById('logFnScope').value });
      }
    });
    document.getElementById('logSeverity').addEventListener('change', renderLogs);
    document.getElementById('logSearchInput').addEventListener('input', renderLogs);
    document.getElementById('chkGroupTrace').addEventListener('change', renderLogs);

    document.getElementById('btnClearLogs').addEventListener('click', () => {
      logEntries = [];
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
    document.getElementById('runnerAuthMode').addEventListener('change', updateRunnerModeUi);

    document.getElementById('btnPickAuthUser').addEventListener('click', () => {
      vscode.postMessage({ command: 'pickAuthUser' });
    });

    document.getElementById('btnLoadLiveDoc').addEventListener('click', () => {
      const docPath = document.getElementById('ceDocPath').value.trim();
      vscode.postMessage({ command: 'loadLiveDocForRunner', docPath });
    });

    document.getElementById('btnSendInvoke').addEventListener('click', () => {
      const fnName = document.getElementById('runnerFnSelect').value;
      const mode = document.getElementById('runnerMode').value;
      document.getElementById('runnerStatus').textContent = '⏳ Executing...';
      if (mode === 'cloudevent') {
        vscode.postMessage({
          command: 'invokeFunction',
          fnName,
          options: {
            method: 'POST',
            cloudEvent: {
              operation: document.getElementById('ceOperation').value,
              docPath: document.getElementById('ceDocPath').value.trim(),
              beforeRaw: document.getElementById('ceBefore').value,
              afterRaw: document.getElementById('ceAfter').value,
            }
          }
        });
      } else {
        let headersObj = {};
        try { headersObj = JSON.parse(document.getElementById('runnerHeaders').value || '{}'); } catch {}
        vscode.postMessage({
          command: 'invokeFunction',
          fnName,
          options: {
            method: document.getElementById('runnerMethod').value,
            pathSuffix: document.getElementById('runnerPathSuffix').value,
            headers: headersObj,
            body: document.getElementById('runnerBody').value,
            isCallable: mode === 'callable',
            authMode: document.getElementById('runnerAuthMode').value,
            uid: document.getElementById('runnerSelectedUid').value || undefined,
          }
        });
      }
    });

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (msg.type === 'init') {
        allFunctions = msg.functions || [];
        localOnlyFunctions = msg.localOnlyFunctions || [];
        applyEnvShields(!!msg.isReadOnly, msg.environment);

        const permBanner = document.getElementById('permBanner');
        if (msg.permissionError) {
          currentPermissionGcloud = msg.permissionError.gcloudCommand || '';
          document.getElementById('permMessage').textContent = msg.permissionError.message || 'Permission error';
          document.getElementById('permGcloud').textContent = currentPermissionGcloud;
          permBanner.style.display = 'block';
        } else {
          permBanner.style.display = 'none';
        }

        if (msg.initialFilter) {
          document.getElementById('searchInput').value = msg.initialFilter;
        }
        updateDropdowns();
        updateKpis();
        renderTable();

        if (msg.focusFunction) {
          openDrawer(msg.focusTab || 'details', msg.focusFunction);
          if (msg.focusTab === 'logs') {
            document.getElementById('logFnScope').value = msg.focusFunction;
          }
        }
      }

      if (msg.type === 'metricsUpdated') {
        const metricsMap = msg.metrics || {};
        allFunctions.forEach(f => {
          const key = f.cloudRunService || f.shortName;
          if (metricsMap[key]) {
            f.metrics24h = metricsMap[key];
          }
        });
        updateKpis();
        renderTable();
      }

      if (msg.type === 'tailState') {
        isListening = !!msg.listening;
        const btnAll = document.getElementById('btnListenAll');
        const btnToggle = document.getElementById('btnToggleTail');
        const badge = document.getElementById('tailStatusBadge');
        if (isListening) {
          btnAll.textContent = '⏹ Stop Listening';
          btnAll.classList.add('listen-active');
          btnToggle.textContent = '⏹ Pause Listen';
          btnToggle.classList.add('listen-active');
          badge.textContent = '🟢 Live (2.5s tail)';
        } else {
          btnAll.textContent = '📡 Listen All Logs';
          btnAll.classList.remove('listen-active');
          btnToggle.textContent = '▶ Start Live Listen';
          btnToggle.classList.remove('listen-active');
          badge.textContent = '⏸ Idle';
        }
        renderTable();
      }

      if (msg.type === 'logsBatch') {
        const incoming = msg.entries || [];
        if (incoming.length > 0) {
          const seen = new Set(logEntries.map(x => x.insertId));
          for (const e of incoming) {
            if (!seen.has(e.insertId)) {
              logEntries.push(e);
              seen.add(e.insertId);
            }
          }
          if (logEntries.length > 1000) {
            logEntries = logEntries.slice(logEntries.length - 1000);
          }
          renderLogs();
        }
        if (msg.permissionError) {
          currentPermissionGcloud = msg.permissionError.gcloudCommand || '';
          document.getElementById('permMessage').textContent = msg.permissionError.message;
          document.getElementById('permGcloud').textContent = currentPermissionGcloud;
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
        if (msg.docPath) document.getElementById('ceDocPath').value = msg.docPath;
        if (msg.jsonText) document.getElementById('ceAfter').value = msg.jsonText;
      }

      if (msg.type === 'invokeResult') {
        document.getElementById('runnerStatus').textContent = 'HTTP ' + msg.status + ' ' + msg.statusText + ' (' + msg.durationMs + ' ms)';
        let prettyBody = msg.bodyText || '';
        try {
          prettyBody = JSON.stringify(JSON.parse(prettyBody), null, 2);
        } catch {}
        document.getElementById('runnerOutput').textContent =
          'URL: ' + msg.url + '\\nStatus: ' + msg.status + ' ' + msg.statusText + ' (' + msg.durationMs + ' ms)\\n\\n' + prettyBody;
      }

      if (msg.type === 'invokeError') {
        document.getElementById('runnerStatus').textContent = '❌ Failed';
        document.getElementById('runnerOutput').textContent = 'Error: ' + (msg.error || 'Invocation failed');
      }

      if (msg.type === 'connectionState') {
        applyEnvShields(!!msg.isReadOnly, msg.environment);
      }
    });

    vscode.postMessage({ command: 'ready' });
  `;
}
