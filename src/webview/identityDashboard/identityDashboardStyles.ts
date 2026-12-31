export function getIdentityDashboardStyles(): string {
  return `
    :root {
      --bg: var(--vscode-editor-background);
      --fg: var(--vscode-editor-foreground);
      --muted: var(--vscode-descriptionForeground);
      --border: var(--vscode-panel-border, rgba(128,128,128,0.28));
      --card: var(--vscode-sideBar-background, rgba(128,128,128,0.06));
      --hover: var(--vscode-list-hoverBackground, rgba(128,128,128,0.12));
      --accent: var(--vscode-button-background, #0e639c);
      --accent-fg: var(--vscode-button-foreground, #ffffff);
      --accent-hover: var(--vscode-button-hoverBackground, #1177bb);
      --secondary-bg: var(--vscode-button-secondaryBackground, rgba(128,128,128,0.2));
      --secondary-fg: var(--vscode-button-secondaryForeground, var(--fg));
      --input-bg: var(--vscode-input-background, rgba(128,128,128,0.12));
      --input-fg: var(--vscode-input-foreground, var(--fg));
      --input-border: var(--vscode-input-border, var(--border));
      --danger: #f14c4c;
      --warn: #cca700;
      --orange: #e67e22;
      --ok: #3fb950;
      --info: #3794ff;
      --mono: var(--vscode-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
    }

    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--fg);
      font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
      font-size: 13px;
      line-height: 1.45;
    }

    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      padding: 12px 18px;
      border-bottom: 1px solid var(--border);
      background: var(--card);
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .title-area {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .title-area h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .toolbar-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }

    button {
      background: var(--accent);
      color: var(--accent-fg);
      border: 1px solid transparent;
      border-radius: 4px;
      padding: 5px 10px;
      font-size: 12px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-family: inherit;
    }
    button:hover { background: var(--accent-hover); }
    button.secondary {
      background: var(--secondary-bg);
      color: var(--secondary-fg);
      border-color: var(--border);
    }
    button.secondary:hover { filter: brightness(1.12); }
    button.btn-xs {
      padding: 3px 7px;
      font-size: 11px;
    }
    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 10px;
      font-size: 11px;
      background: rgba(128,128,128,0.16);
      border: 1px solid var(--border);
      color: var(--fg);
      white-space: nowrap;
    }
    .badge-readonly {
      background: rgba(55,148,255,0.14);
      border-color: rgba(55,148,255,0.4);
      color: var(--info);
      font-weight: 600;
    }

    .pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 10px;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
    }
    .pill-critical, .pill-overdue, .pill-expired, .pill-overprivileged, .pill-poor {
      background: rgba(241,76,76,0.16);
      color: var(--danger);
      border: 1px solid rgba(241,76,76,0.38);
    }
    .pill-high, .pill-aging, .pill-warning, .pill-review {
      background: rgba(230,126,34,0.16);
      color: var(--orange);
      border: 1px solid rgba(230,126,34,0.4);
    }
    .pill-medium {
      background: rgba(204,167,0,0.16);
      color: var(--warn);
      border: 1px solid rgba(204,167,0,0.4);
    }
    .pill-info {
      background: rgba(55,148,255,0.14);
      color: var(--info);
      border: 1px solid rgba(55,148,255,0.35);
    }
    .pill-good, .pill-minimal, .pill-fresh, .pill-ok {
      background: rgba(63,185,80,0.15);
      color: var(--ok);
      border: 1px solid rgba(63,185,80,0.35);
    }
    .pill-muted, .pill-disabled, .pill-exempt {
      background: rgba(128,128,128,0.14);
      color: var(--muted);
      border: 1px solid var(--border);
    }

    .container {
      padding: 16px 18px 28px;
      max-width: 1400px;
      margin: 0 auto;
    }

    .loading-state {
      padding: 56px 20px;
      text-align: center;
      color: var(--muted);
    }
    .loading-state .spinner {
      display: inline-block;
      width: 24px;
      height: 24px;
      border: 2px solid var(--border);
      border-top-color: var(--info);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      margin-bottom: 10px;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    .error-banner {
      padding: 12px 14px;
      border-radius: 6px;
      border: 1px solid rgba(241,76,76,0.45);
      background: rgba(241,76,76,0.12);
      margin-bottom: 14px;
    }

    .collector-banners {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 14px;
    }
    .perm-banner {
      padding: 10px 12px;
      border-radius: 6px;
      border: 1px solid rgba(204,167,0,0.45);
      background: rgba(204,167,0,0.10);
    }
    .perm-banner-info {
      border-color: rgba(55,148,255,0.4);
      background: rgba(55,148,255,0.08);
    }
    .perm-banner-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .code-box {
      margin-top: 8px;
      padding: 8px 10px;
      border-radius: 4px;
      background: rgba(0,0,0,0.28);
      border: 1px solid var(--border);
      font-family: var(--mono);
      font-size: 11.5px;
      white-space: pre-wrap;
      word-break: break-word;
      position: relative;
    }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(185px, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px 14px;
    }
    .kpi-label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: var(--muted);
    }
    .kpi-value {
      font-size: 24px;
      font-weight: 700;
      margin: 4px 0 2px;
    }
    .kpi-sub {
      font-size: 11px;
      color: var(--muted);
    }
    .score-good { color: var(--ok); }
    .score-warn { color: var(--warn); }
    .score-bad { color: var(--danger); }

    .tabs {
      display: flex;
      gap: 4px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 16px;
      flex-wrap: wrap;
    }
    .tab-btn {
      background: transparent;
      color: var(--muted);
      border: none;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      padding: 8px 14px;
      font-size: 12.5px;
      font-weight: 500;
    }
    .tab-btn:hover {
      background: var(--hover);
      color: var(--fg);
    }
    .tab-btn.active {
      color: var(--fg);
      border-bottom-color: var(--info);
      font-weight: 600;
    }

    .tab-panel { display: none; }
    .tab-panel.active { display: block; }

    .benefits-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    .benefit-card {
      background: rgba(55,148,255,0.06);
      border: 1px solid rgba(55,148,255,0.28);
      border-radius: 6px;
      padding: 10px 12px;
    }
    .benefit-card h3 {
      margin: 0 0 4px;
      font-size: 12.5px;
      color: var(--info);
    }
    .benefit-card p {
      margin: 0;
      font-size: 11.5px;
      color: var(--muted);
    }

    .rec-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .rec-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-left: 3px solid var(--info);
      border-radius: 6px;
      padding: 12px 14px;
    }
    .rec-card.sev-critical { border-left-color: var(--danger); }
    .rec-card.sev-high { border-left-color: var(--orange); }
    .rec-card.sev-medium { border-left-color: var(--warn); }
    .rec-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 6px;
    }
    .rec-title {
      font-weight: 600;
      font-size: 13.5px;
    }
    .rec-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      align-items: center;
      margin-top: 6px;
    }
    .rec-actions {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      margin-top: 10px;
    }
    .affected-list {
      margin-top: 6px;
      font-size: 11.5px;
      color: var(--muted);
      font-family: var(--mono);
    }

    .filter-bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 12px;
    }
    input[type="text"], select {
      background: var(--input-bg);
      color: var(--input-fg);
      border: 1px solid var(--input-border);
      border-radius: 4px;
      padding: 5px 9px;
      font-size: 12px;
      font-family: inherit;
    }
    input[type="text"] { min-width: 240px; }
    .filter-pill {
      background: var(--card);
      color: var(--muted);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 4px 10px;
      font-size: 11.5px;
    }
    .filter-pill.active {
      background: rgba(55,148,255,0.18);
      color: var(--fg);
      border-color: rgba(55,148,255,0.5);
    }

    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--border);
      border-radius: 6px;
      background: var(--card);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    th, td {
      padding: 9px 10px;
      text-align: left;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }
    th {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: var(--muted);
      background: rgba(128,128,128,0.08);
      white-space: nowrap;
    }
    tr.sa-row { cursor: pointer; }
    tr.sa-row:hover { background: var(--hover); }
    tr.sa-row.selected { background: rgba(55,148,255,0.14); }
    .mono { font-family: var(--mono); font-size: 11.5px; }
    .muted { color: var(--muted); }

    .detail-drawer {
      margin-top: 14px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 14px 16px;
      display: none;
    }
    .detail-drawer.open { display: block; }
    .detail-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 10px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .detail-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 14px;
    }
    .detail-section h4 {
      margin: 0 0 6px;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: var(--muted);
    }
    .role-chip-list {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .issue-list {
      margin: 0;
      padding-left: 16px;
      font-size: 12px;
    }
    .issue-list li { margin-bottom: 4px; }

    .blueprint-layout {
      display: grid;
      grid-template-columns: minmax(300px, 380px) 1fr;
      gap: 16px;
    }
    @media (max-width: 900px) {
      .blueprint-layout { grid-template-columns: 1fr; }
    }
    .panel-box {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 14px 16px;
    }
    .form-field {
      margin-bottom: 10px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .form-field label {
      font-size: 11.5px;
      color: var(--muted);
      font-weight: 600;
    }
    .form-field input[type="text"], .form-field select {
      min-width: 0;
      width: 100%;
    }
    .preset-row {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-bottom: 12px;
    }
    .role-checks {
      display: flex;
      flex-direction: column;
      gap: 5px;
      max-height: 220px;
      overflow-y: auto;
      padding: 6px;
      border: 1px solid var(--border);
      border-radius: 4px;
      background: rgba(0,0,0,0.12);
    }
    .role-checks label {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      font-family: var(--mono);
      color: var(--fg);
      font-weight: 400;
      cursor: pointer;
    }
    .snippet-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin: 10px 0 4px;
    }
    .empty-cell {
      text-align: center;
      padding: 24px;
      color: var(--muted);
    }
    .federated-box {
      margin-top: 14px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px 14px;
    }
    .federated-box h3 {
      margin: 0 0 8px;
      font-size: 13px;
    }
    .phase-note {
      margin-top: 16px;
      padding: 10px 12px;
      border-radius: 6px;
      border: 1px dashed var(--border);
      color: var(--muted);
      font-size: 11.5px;
    }
    .toast {
      position: fixed;
      bottom: 16px;
      right: 16px;
      background: var(--accent);
      color: var(--accent-fg);
      padding: 7px 12px;
      border-radius: 4px;
      font-size: 12px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease;
      z-index: 50;
    }
    .toast.show { opacity: 1; }
  `;
}
