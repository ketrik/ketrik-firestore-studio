import { getSharedTableStyles } from "../common/tableStyles";

export function getFunctionsTableStyles(): string {
  return `
    ${getSharedTableStyles()}
    body {
      height: 100vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      padding: 14px 18px;
    }
    body.mode-fleet .focus-only {
      display: none !important;
    }
    body.mode-focus .fleet-only {
      display: none !important;
    }
    .toolbar {
      flex-shrink: 0;
      margin-bottom: 10px;
      padding-bottom: 10px;
    }
    .focus-header {
      flex-shrink: 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      border-bottom: 1px solid var(--vscode-widget-border, var(--vscode-panel-border, rgba(128,128,128,0.2)));
      padding-bottom: 10px;
      margin-bottom: 10px;
    }
    .focus-fn-select {
      font-weight: 700;
      font-size: 1.05em;
      min-width: 180px;
      max-width: 300px;
    }
    .focus-kpi-grid {
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    }
    .focus-kpi-grid .kpi-card {
      padding: 7px 11px;
    }
    .focus-kpi-main {
      font-size: 0.94em;
      font-weight: 600;
      word-break: break-word;
    }
    .kpi-grid {
      flex-shrink: 0;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
      gap: 8px;
      margin-bottom: 10px;
    }
    .kpi-card {
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.08));
      border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border, rgba(128, 128, 128, 0.2)));
      border-radius: 6px;
      padding: 8px 12px;
      transition: border-color 0.14s ease, background 0.14s ease;
    }
    .kpi-clickable {
      cursor: pointer;
    }
    .kpi-clickable:hover {
      border-color: var(--vscode-focusBorder, rgba(55, 148, 255, 0.6));
      background: rgba(128, 128, 128, 0.13);
    }
    .kpi-label {
      font-size: 0.75em;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      opacity: 0.72;
      margin-bottom: 3px;
    }
    .kpi-value {
      font-size: 1.28em;
      font-weight: 700;
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .kpi-sub {
      font-size: 0.65em;
      font-weight: 500;
      opacity: 0.74;
    }
    .perm-banner {
      flex-shrink: 0;
      background: rgba(241, 76, 76, 0.1);
      border: 1px solid rgba(241, 76, 76, 0.45);
      border-radius: 6px;
      padding: 10px 12px;
      margin-bottom: 10px;
      display: none;
    }
    .perm-banner-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 6px;
      font-weight: 600;
      color: #f48771;
    }
    .perm-code {
      background: rgba(0, 0, 0, 0.28);
      border: 1px solid rgba(128, 128, 128, 0.25);
      border-radius: 4px;
      padding: 7px 9px;
      font-family: var(--mono-font);
      font-size: 0.84em;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-all;
    }
    .filter-bar {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 10px;
      padding: 7px 10px;
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.06));
      border: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.2));
      border-radius: 6px;
    }
    .pill-group {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      align-items: center;
    }
    .filter-pill {
      padding: 4px 10px;
      border-radius: 14px;
      font-size: 0.83em;
      background: transparent;
      border: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.3));
      color: var(--vscode-editor-foreground);
      cursor: pointer;
    }
    .filter-pill:hover {
      background: rgba(128, 128, 128, 0.14);
    }
    .filter-pill.active {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border-color: var(--vscode-button-background);
    }
    .table-container {
      flex: 1 1 0;
      min-height: 110px;
      max-height: none;
      overflow: auto;
    }
    .functions-table th, .functions-table td {
      padding: 7px 8px;
      max-width: none;
      vertical-align: top;
    }
    .functions-table td.cell-fn {
      min-width: 175px;
      max-width: 220px;
      white-space: normal;
    }
    .functions-table th.sticky-fn,
    .functions-table td.sticky-fn {
      position: sticky;
      left: 0;
      border-right: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.28));
      box-shadow: 4px 0 8px rgba(0, 0, 0, 0.14);
    }
    .functions-table th.sticky-fn {
      z-index: 12;
      background-color: var(--vscode-editor-background);
      background-image: linear-gradient(
        var(--vscode-editorGroupHeader-tabsBackground, var(--vscode-sideBar-background, #1e1e1e)),
        var(--vscode-editorGroupHeader-tabsBackground, var(--vscode-sideBar-background, #1e1e1e))
      );
    }
    .functions-table td.sticky-fn {
      z-index: 5;
      background-color: var(--vscode-editor-background);
    }
    .functions-table tbody tr:nth-child(even) td.sticky-fn {
      background-color: var(--vscode-editor-background);
      background-image: linear-gradient(rgba(128, 128, 128, 0.035), rgba(128, 128, 128, 0.035));
    }
    .functions-table tbody tr:hover td.sticky-fn {
      background-color: var(--vscode-editor-background) !important;
      background-image: linear-gradient(
        var(--vscode-list-hoverBackground, rgba(128, 128, 128, 0.15)),
        var(--vscode-list-hoverBackground, rgba(128, 128, 128, 0.15))
      ) !important;
    }
    .functions-table th.sticky-actions,
    .functions-table td.sticky-actions {
      width: 1%;
      white-space: nowrap;
      box-shadow: -4px 0 8px rgba(0, 0, 0, 0.16);
    }
    .functions-table th.sticky-actions {
      z-index: 12;
    }
    .functions-table td.sticky-actions {
      z-index: 5;
    }
    .functions-table td.cell-trigger {
      min-width: 160px;
      max-width: 230px;
      white-space: normal;
    }
    .functions-table td.cell-region {
      white-space: nowrap;
    }
    .functions-table td.cell-compute {
      white-space: nowrap;
    }
    .functions-table td.cell-secrets {
      min-width: 110px;
      max-width: 185px;
      white-space: normal;
      overflow: visible;
    }
    .functions-table td.cell-health {
      white-space: nowrap;
    }
    .functions-table th.sortable {
      cursor: pointer;
      user-select: none;
    }
    .functions-table th.sortable:hover {
      color: var(--vscode-textLink-foreground, #3794ff);
    }
    .sort-ind {
      font-size: 0.85em;
      opacity: 0.8;
      margin-left: 2px;
    }
    .functions-table tbody tr.selected-row {
      background: rgba(55, 148, 255, 0.12) !important;
    }
    .functions-table tbody tr.selected-row td.sticky-fn,
    .functions-table tbody tr.selected-row td.sticky-actions {
      background-color: var(--vscode-editor-background) !important;
      background-image: linear-gradient(rgba(55, 148, 255, 0.14), rgba(55, 148, 255, 0.14)) !important;
    }
    .fn-name-row {
      display: flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }
    .fn-name-text {
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 155px;
    }
    .fn-meta-row {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
      margin-top: 4px;
    }
    .fn-source-row {
      font-size: 0.78em;
      margin-top: 3px;
    }
    .fn-time-muted {
      font-size: 0.76em;
      opacity: 0.62;
    }
    .gen-badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 10px;
      font-size: 0.75em;
      font-weight: 600;
      font-family: var(--mono-font);
      flex-shrink: 0;
    }
    .gen-v2 {
      background: rgba(55, 148, 255, 0.16);
      color: #4fc1ff;
      border: 1px solid rgba(55, 148, 255, 0.4);
    }
    .gen-v1 {
      background: rgba(204, 167, 0, 0.16);
      color: #e5c07b;
      border: 1px solid rgba(204, 167, 0, 0.4);
    }
    .state-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 1px 7px;
      border-radius: 10px;
      font-size: 0.75em;
      font-weight: 600;
    }
    .state-ACTIVE { background: rgba(46, 160, 67, 0.16); color: #3fb950; border: 1px solid rgba(46, 160, 67, 0.35); }
    .state-DEPLOYING { background: rgba(210, 153, 34, 0.18); color: #d29922; border: 1px solid rgba(210, 153, 34, 0.4); }
    .state-FAILED { background: rgba(248, 81, 73, 0.18); color: #f85149; border: 1px solid rgba(248, 81, 73, 0.4); }
    .state-UNKNOWN { background: rgba(128, 128, 128, 0.18); color: #9ca3af; border: 1px solid rgba(128, 128, 128, 0.35); }
    .sync-pill {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 8px;
      font-size: 0.74em;
    }
    .sync-Synced { background: rgba(46, 160, 67, 0.14); color: #3fb950; }
    .sync-LocalOnly { background: rgba(163, 113, 247, 0.16); color: #d2a8ff; }
    .sync-CloudOnly { background: rgba(128, 128, 128, 0.16); color: #9ca3af; }
    .trigger-link {
      color: var(--vscode-textLink-foreground, #3794ff);
      cursor: pointer;
      text-decoration: none;
      font-family: var(--mono-font);
      font-size: 0.9em;
      word-break: break-word;
    }
    .trigger-link:hover {
      text-decoration: underline;
    }
    .url-inline-row {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-top: 2px;
    }
    .url-inline-text {
      font-size: 0.78em;
      opacity: 0.72;
      font-family: var(--mono-font);
      max-width: 170px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .icon-copy-btn {
      background: transparent;
      border: 1px solid transparent;
      padding: 1px 4px;
      font-size: 0.78em;
      opacity: 0.55;
      border-radius: 3px;
      color: var(--vscode-editor-foreground);
    }
    .icon-copy-btn:hover {
      opacity: 1;
      background: rgba(128, 128, 128, 0.2);
    }
    .secrets-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
    }
    .secret-chip {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 2px 6px;
      border-radius: 10px;
      font-size: 0.76em;
      font-family: var(--mono-font);
      background: rgba(210, 153, 34, 0.15);
      border: 1px solid rgba(210, 153, 34, 0.35);
      color: #e5c07b;
      cursor: pointer;
      max-width: 145px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .secret-chip:hover {
      background: rgba(210, 153, 34, 0.28);
    }
    .row-actions {
      display: flex;
      gap: 4px;
      flex-wrap: nowrap;
      align-items: center;
    }
    .action-btn {
      height: 24px;
      min-width: 26px;
      padding: 2px 7px;
      font-size: 0.8em;
      border-radius: 4px;
      border: 1px solid rgba(128, 128, 128, 0.26);
      display: inline-flex;
      align-items: center;
      gap: 3px;
      white-space: nowrap;
    }
    .action-btn:hover {
      border-color: var(--vscode-focusBorder, rgba(55, 148, 255, 0.6));
    }
    .btn-xs {
      padding: 3px 7px;
      font-size: 0.8em;
      border-radius: 4px;
    }
    .listen-active {
      background: rgba(46, 160, 67, 0.22) !important;
      border-color: #3fb950 !important;
      color: #3fb950 !important;
      font-weight: 600;
    }
    .rate-limit-notice {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 6px 10px;
      margin-bottom: 8px;
      border-radius: 4px;
      font-size: 0.83em;
      background: rgba(210, 153, 34, 0.14);
      border: 1px solid rgba(210, 153, 34, 0.45);
      color: #e5c07b;
    }
    .drawer {
      margin-top: 8px;
      border: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.3));
      border-radius: 6px;
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.05));
      overflow: hidden;
      display: none;
      flex: 0 0 48%;
      min-height: 200px;
      max-height: 75vh;
    }
    .drawer.open {
      display: flex;
      flex-direction: column;
    }
    .drawer.expanded {
      flex: 0 0 72%;
    }
    body.mode-focus .drawer {
      display: flex !important;
      flex-direction: column;
      flex: 1 1 0 !important;
      min-height: 0;
      max-height: none;
      margin-top: 0;
    }
    body.mode-focus .details-action-bar {
      display: none;
    }
    body.mode-focus #runnerOutput {
      max-height: none;
    }
    .drawer-resize-handle {
      height: 5px;
      cursor: ns-resize;
      background: transparent;
      border-bottom: 1px solid rgba(128, 128, 128, 0.12);
      flex-shrink: 0;
      transition: background 0.12s ease;
    }
    .drawer-resize-handle:hover,
    .drawer-resize-handle.dragging {
      background: var(--vscode-focusBorder, #3794ff);
    }
    .drawer-header {
      flex-shrink: 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 5px 12px;
      background: var(--vscode-editorGroupHeader-tabsBackground, rgba(128, 128, 128, 0.1));
      border-bottom: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.2));
      gap: 10px;
      flex-wrap: wrap;
    }
    .drawer-tabs {
      display: flex;
      gap: 6px;
    }
    .drawer-tab {
      padding: 4px 11px;
      border-radius: 4px;
      font-size: 0.87em;
      background: transparent;
      border: 1px solid transparent;
      color: var(--vscode-editor-foreground);
      cursor: pointer;
    }
    .drawer-tab.active {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    .drawer-body {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
    }
    .tab-panel {
      flex: 1 1 auto;
      min-height: 0;
    }
    #tab-logs,
    #tab-runner {
      flex-direction: column;
      height: 100%;
    }
    .log-toolbar {
      flex-shrink: 0;
      display: flex;
      gap: 7px;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 8px;
    }
    .chk-label {
      font-size: 0.82em;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      user-select: none;
    }
    .trace-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 10px;
      font-size: 0.78em;
      font-family: var(--mono-font);
      background: rgba(55, 148, 255, 0.18);
      border: 1px solid rgba(55, 148, 255, 0.45);
      color: #4fc1ff;
      cursor: pointer;
    }
    .log-viewport {
      flex: 1 1 0;
      min-height: 120px;
      max-height: 360px;
      overflow-y: auto;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.22));
      border-radius: 4px;
      font-family: var(--mono-font);
      font-size: 0.83em;
    }
    body.mode-focus .log-viewport {
      max-height: none;
      height: auto;
    }
    .log-line {
      padding: 5px 10px;
      border-bottom: 1px solid rgba(128, 128, 128, 0.1);
      display: flex;
      gap: 8px;
      align-items: flex-start;
    }
    .log-line:hover {
      background: rgba(128, 128, 128, 0.08);
    }
    .log-line .log-copy-btn {
      opacity: 0;
      transition: opacity 0.1s ease;
    }
    .log-line:hover .log-copy-btn {
      opacity: 0.75;
    }
    .log-line .log-copy-btn:hover {
      opacity: 1;
    }
    .log-line .badge {
      white-space: nowrap;
      display: inline-block;
    }
    .log-sev {
      padding: 0 5px;
      border-radius: 4px;
      font-size: 0.8em;
      font-weight: 700;
      min-width: 56px;
      text-align: center;
      flex-shrink: 0;
    }
    .sev-ERROR, .sev-CRITICAL { background: rgba(248, 81, 73, 0.2); color: #f85149; }
    .sev-WARNING { background: rgba(210, 153, 34, 0.2); color: #d29922; }
    .sev-INFO, .sev-NOTICE { background: rgba(55, 148, 255, 0.16); color: #4fc1ff; }
    .sev-DEBUG, .sev-DEFAULT { background: rgba(128, 128, 128, 0.18); color: #9ca3af; }
    .runner-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }
    @media (max-width: 900px) {
      .runner-grid { grid-template-columns: 1fr; }
    }
    .runner-req-bar {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 8px;
      flex-shrink: 0;
    }
    .method-select {
      font-family: var(--mono-font);
      font-weight: 700;
      min-width: 88px;
    }
    .method-GET { color: #3fb950 !important; }
    .method-POST { color: #e5c07b !important; }
    .method-PUT { color: #4fc1ff !important; }
    .method-PATCH { color: #d2a8ff !important; }
    .method-DELETE { color: #f85149 !important; }
    .runner-url-combo {
      display: flex;
      align-items: center;
      flex: 1 1 260px;
      min-width: 200px;
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, rgba(128, 128, 128, 0.3));
      border-radius: 4px;
      overflow: hidden;
    }
    .runner-url-combo:focus-within {
      border-color: var(--vscode-focusBorder);
      box-shadow: 0 0 0 1px var(--vscode-focusBorder);
    }
    .runner-base-url {
      padding: 5px 8px;
      max-width: 66%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      opacity: 0.78;
      font-family: var(--mono-font);
      font-size: 0.85em;
      cursor: pointer;
      border-right: 1px solid rgba(128, 128, 128, 0.22);
    }
    .runner-base-url:hover {
      opacity: 1;
      background: rgba(128, 128, 128, 0.1);
    }
    .runner-suffix-input {
      flex: 1;
      min-width: 85px;
      border: none !important;
      box-shadow: none !important;
      background: transparent !important;
      padding: 5px 8px !important;
      font-family: var(--mono-font);
      font-size: 0.85em !important;
    }
    .runner-context-note {
      flex-shrink: 0;
      padding: 5px 9px;
      margin-bottom: 8px;
      border-radius: 4px;
      font-size: 0.82em;
      background: rgba(55, 148, 255, 0.1);
      border: 1px solid rgba(55, 148, 255, 0.3);
      color: var(--vscode-editor-foreground);
    }
    .runner-split {
      flex: 1 1 0;
      min-height: 180px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    @media (max-width: 820px) {
      .runner-split {
        grid-template-columns: 1fr;
      }
    }
    .runner-pane {
      display: flex;
      flex-direction: column;
      min-height: 0;
      min-width: 0;
      border: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.24));
      border-radius: 6px;
      background: var(--vscode-editor-background);
      overflow: hidden;
    }
    .runner-subtabs {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 5px 8px;
      background: var(--vscode-editorGroupHeader-tabsBackground, rgba(128, 128, 128, 0.08));
      border-bottom: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.18));
      flex-shrink: 0;
      flex-wrap: wrap;
    }
    .runner-subtab {
      background: transparent;
      border: 1px solid transparent;
      border-bottom: 2px solid transparent;
      border-radius: 4px 4px 0 0;
      padding: 3px 8px;
      font-size: 0.83em;
      color: var(--vscode-editor-foreground);
      opacity: 0.78;
    }
    .runner-subtab:hover {
      opacity: 1;
      background: rgba(128, 128, 128, 0.12);
    }
    .runner-subtab.active {
      opacity: 1;
      font-weight: 600;
      border-bottom-color: var(--vscode-focusBorder, #3794ff);
      background: rgba(55, 148, 255, 0.1);
    }
    .runner-pane-body {
      flex: 1 1 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: auto;
      padding: 8px 10px;
    }
    .runner-subpanel {
      flex: 1 1 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    .runner-mini-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;
      flex-shrink: 0;
    }
    .runner-editor {
      flex: 1 1 0;
      min-height: 120px;
      width: 100%;
      resize: none;
      font-family: var(--mono-font);
      font-size: 0.86em;
      line-height: 1.48;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid rgba(128, 128, 128, 0.22);
      border-radius: 4px;
      padding: 8px;
      outline: none;
    }
    .runner-editor:focus {
      border-color: var(--vscode-focusBorder);
    }
    .json-valid-pill {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 8px;
      font-size: 0.74em;
      font-weight: 600;
    }
    .json-valid-pill.valid {
      background: rgba(46, 160, 67, 0.15);
      color: #3fb950;
    }
    .json-valid-pill.invalid {
      background: rgba(248, 81, 73, 0.18);
      color: #f85149;
    }
    .kv-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .kv-row {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .kv-row input[type="text"] {
      flex: 1;
      min-width: 80px;
      padding: 4px 7px;
      font-family: var(--mono-font);
      font-size: 0.84em;
    }
    .runner-auth-hint {
      padding: 8px 10px;
      border-radius: 4px;
      font-size: 0.84em;
      background: rgba(128, 128, 128, 0.08);
      border: 1px solid rgba(128, 128, 128, 0.2);
      opacity: 0.9;
    }
    .runner-history-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .history-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 8px;
      border-radius: 4px;
      border: 1px solid rgba(128, 128, 128, 0.2);
      cursor: pointer;
      font-size: 0.84em;
    }
    .history-item:hover {
      background: rgba(55, 148, 255, 0.1);
      border-color: rgba(55, 148, 255, 0.45);
    }
    .runner-response-view {
      flex: 1 1 0;
      min-height: 0;
      overflow: auto;
      padding: 10px 12px;
      margin: 0;
      font-family: var(--mono-font);
      font-size: 0.85em;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: normal;
      overflow-wrap: anywhere;
    }
    .runner-empty-state {
      font-family: var(--font-family);
      font-size: 0.96em;
      opacity: 0.72;
      padding: 24px 16px;
      text-align: center;
      white-space: normal;
      word-break: normal;
      overflow-wrap: normal;
    }
    .json-k { color: #9cdcfe; }
    .json-s { color: #ce9178; }
    .json-n { color: #b5cea8; }
    .json-b { color: #569cd6; font-weight: 600; }
    .json-null { color: #808080; font-style: italic; }
    .status-pill {
      display: inline-block;
      padding: 1px 7px;
      border-radius: 10px;
      font-size: 0.78em;
      font-weight: 700;
      font-family: var(--mono-font);
    }
    .status-2xx { background: rgba(46, 160, 67, 0.2); color: #3fb950; border: 1px solid rgba(46, 160, 67, 0.4); }
    .status-4xx { background: rgba(210, 153, 34, 0.2); color: #d29922; border: 1px solid rgba(210, 153, 34, 0.4); }
    .status-5xx { background: rgba(248, 81, 73, 0.2); color: #f85149; border: 1px solid rgba(248, 81, 73, 0.4); }
    .details-action-bar {
      display: flex;
      gap: 6px;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 10px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(128, 128, 128, 0.16);
    }
    .overview-sections {
      display: flex;
      flex-direction: column;
      gap: 14px;
      text-align: left;
    }
    .overview-meta-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 14px;
      align-items: start;
    }
    .overview-meta-grid.single-col {
      grid-template-columns: 1fr;
    }
    @media (max-width: 860px) {
      .overview-meta-grid {
        grid-template-columns: 1fr;
      }
    }
    .prop-section {
      border: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.2));
      border-radius: 6px;
      background: var(--vscode-editor-background);
      overflow: hidden;
    }
    .prop-section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding: 6px 12px;
      font-size: 0.8em;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      background: var(--vscode-editorGroupHeader-tabsBackground, rgba(128, 128, 128, 0.08));
      border-bottom: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.16));
    }
    .prop-list {
      display: flex;
      flex-direction: column;
    }
    .prop-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 6px 12px;
      border-bottom: 1px solid rgba(128, 128, 128, 0.1);
      font-size: 0.86em;
    }
    .prop-row:last-child {
      border-bottom: none;
    }
    .prop-row:hover {
      background: rgba(128, 128, 128, 0.06);
    }
    .prop-row .icon-copy-btn {
      opacity: 0;
      flex-shrink: 0;
      transition: opacity 0.1s ease;
    }
    .prop-row:hover .icon-copy-btn {
      opacity: 0.8;
    }
    .prop-row .icon-copy-btn:hover {
      opacity: 1;
    }
    .prop-k {
      flex: 0 0 135px;
      opacity: 0.68;
      font-size: 0.92em;
      white-space: nowrap;
    }
    .prop-v {
      flex: 1;
      min-width: 0;
      font-family: var(--mono-font);
      display: flex;
      align-items: center;
      gap: 6px;
      overflow: hidden;
    }
    .prop-v-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .env-secrets-grid {
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      gap: 14px;
      align-items: start;
    }
    .env-secrets-grid.single-col {
      grid-template-columns: 1fr;
    }
    @media (max-width: 860px) {
      .env-secrets-grid {
        grid-template-columns: 1fr;
      }
    }
    .prop-section table {
      width: 100%;
      border-collapse: collapse;
    }
    .prop-section table th,
    .prop-section table td {
      padding: 6px 10px;
      max-width: none;
      white-space: normal;
      word-break: break-word;
      text-align: left;
    }
    .empty-msg {
      text-align: center;
      padding: 24px;
      opacity: 0.72;
    }
    .compute-edit-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px 12px;
      padding: 12px;
    }
    .compute-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.84em;
    }
    .compute-field label {
      font-size: 0.86em;
      opacity: 0.75;
      font-weight: 600;
    }
    .compute-field input,
    .compute-field select {
      width: 100%;
      padding: 4px 7px;
      font-family: var(--mono-font);
      font-size: 0.95em;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border, rgba(128, 128, 128, 0.35));
      border-radius: 4px;
      box-sizing: border-box;
    }
    .compute-field input:focus,
    .compute-field select:focus {
      outline: none;
      border-color: var(--vscode-focusBorder, #3794ff);
    }
    .compute-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      padding: 8px 12px;
      border-top: 1px solid rgba(128, 128, 128, 0.14);
      background: rgba(128, 128, 128, 0.04);
    }
    .usage-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 7px 12px;
      font-size: 0.82em;
      border-bottom: 1px solid rgba(128, 128, 128, 0.14);
      background: rgba(128, 128, 128, 0.04);
    }
    .usage-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 10px;
      font-family: var(--mono-font);
      font-size: 0.9em;
      background: rgba(128, 128, 128, 0.14);
    }
    .usage-pill.warn { background: rgba(210, 153, 34, 0.18); color: #e5c07b; }
    .usage-pill.danger { background: rgba(248, 81, 73, 0.18); color: #f85149; }
    .usage-pill.ok { background: rgba(46, 160, 67, 0.15); color: #3fb950; }
    .rec-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding: 7px 12px;
      border-bottom: 1px solid rgba(128, 128, 128, 0.14);
      background: rgba(210, 153, 34, 0.06);
    }
    .rec-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 0.82em;
      flex-wrap: wrap;
    }
    .cost-preview-box {
      margin: 0 12px 10px 12px;
      padding: 7px 10px;
      border-radius: 4px;
      font-size: 0.82em;
      background: rgba(55, 148, 255, 0.08);
      border: 1px solid rgba(55, 148, 255, 0.25);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .runtime-warn-box {
      margin: 0 12px 10px 12px;
      padding: 7px 10px;
      border-radius: 4px;
      font-size: 0.82em;
      background: rgba(210, 153, 34, 0.14);
      border: 1px solid rgba(210, 153, 34, 0.45);
      color: #e5c07b;
    }
  `;
}
