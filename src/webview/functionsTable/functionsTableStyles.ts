import { getSharedTableStyles } from "../common/tableStyles";

export function getFunctionsTableStyles(): string {
  return `
    ${getSharedTableStyles()}
    body {
      padding-bottom: 24px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi-card {
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.08));
      border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border, rgba(128, 128, 128, 0.2)));
      border-radius: 6px;
      padding: 10px 14px;
    }
    .kpi-label {
      font-size: 0.78em;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      opacity: 0.72;
      margin-bottom: 4px;
    }
    .kpi-value {
      font-size: 1.35em;
      font-weight: 700;
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .kpi-sub {
      font-size: 0.65em;
      font-weight: 500;
      opacity: 0.72;
    }
    .perm-banner {
      background: rgba(241, 76, 76, 0.1);
      border: 1px solid rgba(241, 76, 76, 0.45);
      border-radius: 6px;
      padding: 12px 14px;
      margin-bottom: 14px;
      display: none;
    }
    .perm-banner-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 8px;
      font-weight: 600;
      color: #f48771;
    }
    .perm-code {
      background: rgba(0, 0, 0, 0.28);
      border: 1px solid rgba(128, 128, 128, 0.25);
      border-radius: 4px;
      padding: 8px 10px;
      font-family: var(--mono-font);
      font-size: 0.85em;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-all;
    }
    .filter-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 12px;
      padding: 8px 10px;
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
      font-size: 0.84em;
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
    .gen-badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 10px;
      font-size: 0.76em;
      font-weight: 600;
      font-family: var(--mono-font);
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
      padding: 2px 7px;
      border-radius: 10px;
      font-size: 0.78em;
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
      margin-left: 4px;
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
    }
    .trigger-link:hover {
      text-decoration: underline;
    }
    .secret-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      margin: 1px 3px 1px 0;
      border-radius: 10px;
      font-size: 0.78em;
      font-family: var(--mono-font);
      background: rgba(210, 153, 34, 0.15);
      border: 1px solid rgba(210, 153, 34, 0.35);
      color: #e5c07b;
      cursor: pointer;
    }
    .secret-chip:hover {
      background: rgba(210, 153, 34, 0.28);
    }
    .row-actions {
      display: flex;
      gap: 4px;
      flex-wrap: nowrap;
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
    }
    .drawer {
      margin-top: 16px;
      border: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.3));
      border-radius: 6px;
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.05));
      overflow: hidden;
      display: none;
    }
    .drawer.open {
      display: block;
    }
    .drawer-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 12px;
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
      padding: 5px 12px;
      border-radius: 4px;
      font-size: 0.88em;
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
      padding: 12px 14px;
    }
    .log-toolbar {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }
    .log-viewport {
      max-height: 320px;
      overflow-y: auto;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.22));
      border-radius: 4px;
      font-family: var(--mono-font);
      font-size: 0.84em;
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
    .log-sev {
      padding: 0 5px;
      border-radius: 4px;
      font-size: 0.8em;
      font-weight: 700;
      min-width: 56px;
      text-align: center;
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
    textarea.code-input {
      width: 100%;
      min-height: 120px;
      font-family: var(--mono-font);
      font-size: 0.86em;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border, rgba(128, 128, 128, 0.3));
      border-radius: 4px;
      padding: 8px;
      resize: vertical;
    }
    .details-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 10px;
      margin-bottom: 14px;
    }
    .detail-box {
      background: var(--vscode-editor-background);
      border: 1px solid rgba(128, 128, 128, 0.18);
      border-radius: 4px;
      padding: 8px 10px;
    }
    .detail-k { font-size: 0.76em; opacity: 0.65; text-transform: uppercase; margin-bottom: 2px; }
    .detail-v { font-family: var(--mono-font); font-size: 0.88em; word-break: break-all; }
    .empty-msg {
      text-align: center;
      padding: 28px;
      opacity: 0.72;
    }
  `;
}
