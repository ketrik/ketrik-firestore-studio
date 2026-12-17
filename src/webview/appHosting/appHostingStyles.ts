import { getSharedTableStyles } from "../common/tableStyles";

export function getAppHostingStyles(): string {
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
    .focus-select {
      font-weight: 700;
      font-size: 1.04em;
      min-width: 180px;
      max-width: 280px;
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
    }
    .kpi-label {
      font-size: 0.74em;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      opacity: 0.72;
      margin-bottom: 3px;
    }
    .kpi-value {
      font-size: 1.35em;
      font-weight: 700;
    }
    .kpi-sub {
      font-size: 0.76em;
      opacity: 0.72;
      margin-top: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .perm-banner {
      display: none;
      flex-shrink: 0;
      background: rgba(241, 76, 76, 0.12);
      border: 1px solid rgba(241, 76, 76, 0.45);
      border-radius: 6px;
      padding: 10px 12px;
      margin-bottom: 10px;
    }
    .perm-banner.visible {
      display: block;
    }
    .perm-banner-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      font-weight: 600;
      margin-bottom: 6px;
    }
    .perm-code {
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 0.85em;
      padding: 6px 8px;
      border-radius: 4px;
      background: rgba(0, 0, 0, 0.22);
      overflow-x: auto;
      white-space: nowrap;
    }
    .yaml-banner {
      display: none;
      flex-shrink: 0;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      background: rgba(55, 148, 255, 0.09);
      border: 1px solid rgba(55, 148, 255, 0.35);
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 10px;
      font-size: 0.88em;
    }
    .yaml-banner.visible {
      display: flex;
    }
    .filter-bar {
      flex-shrink: 0;
      display: flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 10px;
      flex-wrap: wrap;
    }
    .filter-bar input[type="text"] {
      flex: 1;
      min-width: 220px;
    }
    .main-scroll {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
    }
    .state-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.78em;
      font-weight: 600;
      white-space: nowrap;
    }
    .state-ok {
      background: rgba(63, 185, 80, 0.16);
      color: #3fb950;
      border: 1px solid rgba(63, 185, 80, 0.38);
    }
    .state-warn {
      background: rgba(210, 153, 34, 0.18);
      color: #e3b341;
      border: 1px solid rgba(210, 153, 34, 0.4);
    }
    .state-err {
      background: rgba(248, 81, 73, 0.16);
      color: #f85149;
      border: 1px solid rgba(248, 81, 73, 0.4);
    }
    .state-neutral {
      background: rgba(128, 128, 128, 0.16);
      color: var(--vscode-foreground);
      border: 1px solid rgba(128, 128, 128, 0.3);
    }
    .tabs-bar {
      flex-shrink: 0;
      display: flex;
      gap: 4px;
      border-bottom: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.22));
      margin-bottom: 10px;
      overflow-x: auto;
    }
    .tab-btn {
      background: transparent;
      color: var(--vscode-foreground);
      border: none;
      border-bottom: 2px solid transparent;
      border-radius: 4px 4px 0 0;
      padding: 6px 12px;
      cursor: pointer;
      opacity: 0.75;
      font-weight: 500;
      white-space: nowrap;
    }
    .tab-btn:hover {
      opacity: 1;
      background: rgba(128, 128, 128, 0.1);
    }
    .tab-btn.active {
      opacity: 1;
      font-weight: 600;
      border-bottom-color: var(--vscode-focusBorder, #3794ff);
      background: rgba(55, 148, 255, 0.08);
    }
    .tab-panel {
      display: none;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding-bottom: 12px;
    }
    .tab-panel.active {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .card {
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.07));
      border: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.22));
      border-radius: 6px;
      padding: 12px;
    }
    .card-title {
      font-size: 0.92em;
      font-weight: 700;
      margin-bottom: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .prop-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
      gap: 8px 16px;
    }
    .prop-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 4px 0;
      border-bottom: 1px dashed rgba(128, 128, 128, 0.18);
    }
    .prop-key {
      font-size: 0.75em;
      opacity: 0.7;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .prop-val {
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 0.88em;
      word-break: break-all;
    }
    .log-toolbar {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .log-console {
      flex: 1;
      min-height: 260px;
      max-height: 58vh;
      overflow-y: auto;
      background: var(--vscode-terminal-background, #141414);
      border: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.25));
      border-radius: 6px;
      padding: 8px 10px;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 0.84em;
      line-height: 1.45;
    }
    .log-line {
      display: grid;
      grid-template-columns: 145px 68px 1fr;
      gap: 8px;
      padding: 2px 4px;
      border-radius: 3px;
      align-items: baseline;
    }
    .log-line:hover {
      background: rgba(255, 255, 255, 0.05);
    }
    .log-ts {
      opacity: 0.6;
      font-size: 0.9em;
      white-space: nowrap;
    }
    .log-sev {
      font-weight: 700;
      font-size: 0.85em;
      text-align: center;
      border-radius: 3px;
      padding: 0 4px;
    }
    .sev-ERROR, .sev-CRITICAL, .sev-ALERT, .sev-EMERGENCY { color: #f85149; background: rgba(248, 81, 73, 0.14); }
    .sev-WARNING { color: #e3b341; background: rgba(210, 153, 34, 0.14); }
    .sev-INFO, .sev-NOTICE { color: #58a6ff; background: rgba(88, 166, 255, 0.12); }
    .sev-DEBUG, .sev-DEFAULT { color: #8b949e; }
    .log-msg {
      white-space: pre-wrap;
      word-break: break-word;
    }
    .btn-xs {
      padding: 3px 8px;
      font-size: 0.82em;
    }
    .mono {
      font-family: var(--vscode-editor-font-family, monospace);
    }
    .muted {
      opacity: 0.72;
    }
    .env-row {
      display: grid;
      grid-template-columns: minmax(160px, 1fr) minmax(200px, 1.4fr) 110px 80px;
      gap: 8px;
      align-items: center;
      padding: 6px 0;
      border-bottom: 1px solid rgba(128,128,128,0.14);
    }
    .env-row input {
      width: 100%;
    }
    .spark-wrap {
      width: 100%;
      overflow-x: auto;
    }
    .quota-banner {
      display: none;
      background: rgba(210, 153, 34, 0.15);
      border: 1px solid rgba(210, 153, 34, 0.45);
      color: #e3b341;
      border-radius: 6px;
      padding: 7px 10px;
      font-size: 0.86em;
    }
    .quota-banner.visible {
      display: block;
    }
    .empty-state {
      text-align: center;
      padding: 34px 18px;
      opacity: 0.78;
    }
    .link-btn {
      background: transparent;
      border: none;
      color: var(--vscode-textLink-foreground, #3794ff);
      cursor: pointer;
      padding: 0;
      text-decoration: underline;
      font: inherit;
    }
  `;
}
