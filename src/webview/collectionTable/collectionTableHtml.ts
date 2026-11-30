import { getSharedTableStyles } from "../common/tableStyles";

export function getCollectionTableStyles(): string {
  return `
    ${getSharedTableStyles()}

    .actions {
      display: flex;
      justify-content: center;
      align-items: center;
      margin-top: 18px;
    }
    .load-more-group {
      display: inline-flex;
      align-items: center;
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.1));
      border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border, rgba(128, 128, 128, 0.25)));
      border-radius: 6px;
      padding: 3px;
      gap: 4px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    }
    .load-more-group button {
      padding: 6px 12px;
      font-size: 0.9em;
      border-radius: 4px;
      white-space: nowrap;
    }
    .load-more-group button.primary-load-btn {
      min-width: 140px;
      font-weight: 600;
    }
    .load-more-group button.secondary-load-btn {
      background: transparent;
      border: 1px solid transparent;
      color: var(--vscode-foreground);
      padding: 6px 10px;
    }
    .load-more-group button.secondary-load-btn:hover:not(:disabled) {
      background: var(--vscode-toolbar-hoverBackground, rgba(128, 128, 128, 0.18));
      border-color: var(--vscode-widget-border, rgba(128, 128, 128, 0.25));
    }
    .table-container {
      position: relative;
    }
    .table-loading-bar {
      position: sticky;
      bottom: 0;
      left: 0;
      width: 100%;
      height: 3px;
      background: transparent;
      overflow: hidden;
      z-index: 40;
      display: none;
    }
    .table-loading-bar.active {
      display: block;
      background: rgba(55, 148, 255, 0.15);
    }
    .table-loading-bar.active::after {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      width: 40%;
      height: 100%;
      background: linear-gradient(90deg, transparent, var(--vscode-progressBar-background, #007acc), transparent);
      animation: tableLoadingAnim 1.2s infinite ease-in-out;
    }
    @keyframes tableLoadingAnim {
      0% {
        transform: translateX(-100%);
      }
      100% {
        transform: translateX(350%);
      }
    }
    @keyframes newRowPulse {
      0% {
        background-color: var(--vscode-editor-findMatchHighlightBackground, rgba(234, 179, 8, 0.25));
      }
      100% {
        background-color: transparent;
      }
    }
    .new-row-highlight {
      animation: newRowPulse 1.5s ease-out forwards;
    }
    .query-builder-panel {
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.08));
      border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border, rgba(128, 128, 128, 0.25)));
      border-radius: 6px;
      padding: 14px 16px;
      margin-bottom: 14px;
    }
    .query-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 10px;
      font-weight: 600;
      font-size: 0.95em;
    }
    .query-header-actions {
      display: flex;
      gap: 6px;
      align-items: center;
      flex-wrap: wrap;
    }
    .query-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.2));
    }
    .clause-row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 8px;
    }
    .clause-row input.clause-field {
      min-width: 150px;
      flex: 1;
    }
    .clause-row select.clause-op {
      min-width: 140px;
    }
    .clause-row input.clause-val {
      min-width: 160px;
      flex: 1.5;
    }
    .vector-search-panel {
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.08));
      border: 1px solid rgba(138, 43, 226, 0.4);
      border-radius: 6px;
      padding: 14px 16px;
      margin-bottom: 14px;
      box-shadow: 0 4px 16px rgba(138, 43, 226, 0.08);
    }
    .vector-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
      font-weight: 600;
      font-size: 0.95em;
      color: #bb86fc;
    }
    .vector-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 7px;
      border-radius: 12px;
      font-size: 0.82em;
      font-family: var(--mono-font);
      background: rgba(187, 134, 252, 0.15);
      border: 1px solid rgba(187, 134, 252, 0.35);
      color: #d1b3ff;
      cursor: pointer;
      user-select: none;
      transition: all 0.15s ease;
    }
    .vector-chip:hover {
      background: rgba(187, 134, 252, 0.28);
      border-color: rgba(187, 134, 252, 0.6);
      transform: translateY(-1px);
    }
    .vector-distance-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 0.84em;
      font-weight: 600;
      font-family: var(--mono-font);
      background: rgba(0, 200, 83, 0.14);
      border: 1px solid rgba(0, 200, 83, 0.35);
      color: #00e676;
    }
    .batch-toolbar {
      display: flex;
      align-items: center;
      gap: 12px;
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.1));
      border: 1px solid var(--vscode-focusBorder, #007acc);
      border-radius: 6px;
      padding: 10px 16px;
      margin-bottom: 12px;
    }
    .batch-count {
      font-weight: 600;
      font-size: 0.92em;
    }
    .batch-btn-danger {
      background: var(--vscode-statusBarItem-errorBackground, #c72e2e) !important;
      color: #fff !important;
    }
    .select-col {
      width: 36px;
      min-width: 36px;
      max-width: 36px;
      text-align: center;
      position: sticky;
      left: 0;
      z-index: 5;
      background-color: var(--vscode-editor-background);
      border-right: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.15));
    }
    thead th.select-col {
      z-index: 12;
      background-color: var(--vscode-editor-background);
      background-image: linear-gradient(
        var(--vscode-editorGroupHeader-tabsBackground, var(--vscode-sideBar-background, rgba(128, 128, 128, 0.1))),
        var(--vscode-editorGroupHeader-tabsBackground, var(--vscode-sideBar-background, rgba(128, 128, 128, 0.1)))
      );
    }
    td.sticky-col {
      left: 36px !important;
      box-shadow: 2px 0 5px -2px rgba(0, 0, 0, 0.25);
    }
    thead th.id-header {
      left: 36px !important;
      box-shadow: 2px 0 5px -2px rgba(0, 0, 0, 0.25);
    }
    tbody tr:nth-child(even) td.select-col {
      background-color: var(--vscode-editor-background);
      background-image: linear-gradient(rgba(128, 128, 128, 0.035), rgba(128, 128, 128, 0.035));
    }
    tbody tr:hover td.select-col {
      background-color: var(--vscode-editor-background) !important;
      background-image: linear-gradient(
        var(--vscode-list-hoverBackground, rgba(128, 128, 128, 0.15)),
        var(--vscode-list-hoverBackground, rgba(128, 128, 128, 0.15))
      ) !important;
    }
    .row-checkbox {
      cursor: pointer;
      width: 15px;
      height: 15px;
      accent-color: var(--vscode-button-background, #007acc);
    }
    .parent-header {
      min-width: 170px;
    }
    .parent-doc-link {
      color: var(--vscode-textLink-foreground, #3794ff);
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 0.9em;
      border-radius: 3px;
      padding: 1px 4px;
    }
    .parent-doc-link:hover {
      text-decoration: underline;
      background: rgba(55, 148, 255, 0.1);
    }
    .doc-open-btn {
      opacity: 0.5;
      padding: 2px 4px;
      border-radius: 3px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      transition: opacity 0.15s ease, background 0.15s ease;
      margin-left: auto;
    }
    .doc-open-btn:hover {
      opacity: 1;
      background: rgba(128, 128, 128, 0.2);
    }

    /* PITR Time-Travel Styles */
    .pitr-banner {
      background: rgba(204, 167, 0, 0.15);
      border: 1px solid rgba(204, 167, 0, 0.4);
      color: #e5c07b;
      padding: 8px 16px;
      margin-bottom: 12px;
      border-radius: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.9em;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
    }
    .pitr-banner-info {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .btn-pitr-exit {
      background: var(--vscode-button-background, #0e639c);
      color: var(--vscode-button-foreground, #fff);
      border: none;
      padding: 4px 10px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 0.85em;
      font-weight: 500;
    }
    .btn-pitr-exit:hover {
      background: var(--vscode-button-hoverBackground, #1177bb);
    }
    .pitr-menu-container {
      position: relative;
      display: inline-block;
    }
    .pitr-dropdown-menu {
      position: absolute;
      top: 100%;
      left: 0;
      margin-top: 4px;
      background: var(--vscode-menu-background, var(--vscode-editorWidget-background, #252526));
      border: 1px solid var(--vscode-menu-border, var(--vscode-widget-border, #454545));
      border-radius: 6px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
      z-index: 100;
      min-width: 230px;
      padding: 4px 0;
    }
    .pitr-item {
      padding: 6px 14px;
      font-size: 0.88em;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
      color: var(--vscode-menu-foreground, var(--vscode-foreground));
    }
    .pitr-item:hover {
      background: var(--vscode-menu-selectionBackground, #094771);
      color: var(--vscode-menu-selectionForeground, #ffffff);
    }
    .pitr-item.active {
      font-weight: 600;
      color: #4ec9b0;
    }
    .pitr-divider {
      height: 1px;
      background: var(--vscode-menu-separatorBackground, rgba(128, 128, 128, 0.2));
      margin: 4px 0;
    }
    .pitr-header-label {
      padding: 4px 14px;
      font-size: 0.75em;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: var(--vscode-descriptionForeground, #888);
    }
    .btn-row-action {
      background: transparent;
      border: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.25));
      color: var(--vscode-foreground);
      padding: 2px 6px;
      border-radius: 3px;
      cursor: pointer;
      font-size: 0.78em;
      display: inline-flex;
      align-items: center;
      gap: 3px;
      margin-left: 4px;
      opacity: 0.85;
    }
    .btn-row-action:hover {
      opacity: 1;
      background: var(--vscode-toolbar-hoverBackground, rgba(128, 128, 128, 0.2));
      border-color: var(--vscode-textLink-foreground, #3794ff);
    }
    td.data-cell {
      position: relative;
      cursor: pointer;
      user-select: text;
    }
    td.data-cell:hover {
      outline: 1px dashed var(--vscode-focusBorder, rgba(0, 122, 204, 0.5));
      outline-offset: -1px;
    }
    td.data-cell.selected {
      outline: 2px solid var(--vscode-focusBorder, #007acc) !important;
      outline-offset: -2px;
    }
    td.data-cell.editing {
      padding: 2px 4px !important;
      outline: 2px solid var(--vscode-focusBorder, #007acc) !important;
      outline-offset: -2px;
      background: var(--vscode-input-background) !important;
    }
    .cell-input {
      width: 100%;
      height: 100%;
      border: none !important;
      outline: none !important;
      padding: 4px 6px !important;
      font-size: inherit;
      font-family: inherit;
      background: transparent !important;
      color: var(--vscode-input-foreground) !important;
      box-shadow: none !important;
    }
    .cell-type-badge {
      font-size: 0.72em;
      opacity: 0.5;
      padding: 1px 3px;
      border-radius: 2px;
      margin-right: 4px;
      font-family: var(--mono-font);
      background: rgba(128, 128, 128, 0.15);
      user-select: none;
    }
    .cell-flash-success {
      animation: flash-green 1.4s ease-out;
    }
    @keyframes flash-green {
      0% { background-color: rgba(46, 204, 113, 0.5) !important; }
      100% { background-color: transparent; }
    }
    .cell-flash-error {
      animation: flash-red 1.4s ease-out;
    }
    @keyframes flash-red {
      0% { background-color: rgba(231, 76, 60, 0.5) !important; }
      100% { background-color: transparent; }
    }

    /* ── Live Watch Mode Real-time Mutation Animations ── */
    .row-flash-added {
      animation: rowFlashGreen 2.2s cubic-bezier(0.25, 1, 0.5, 1) forwards !important;
    }
    @keyframes rowFlashGreen {
      0% { background-color: rgba(46, 204, 113, 0.45) !important; outline: 1px solid rgba(46, 204, 113, 0.8); }
      40% { background-color: rgba(46, 204, 113, 0.25) !important; }
      100% { background-color: transparent; outline: none; }
    }
    .row-flash-modified {
      animation: rowFlashAmber 2.2s cubic-bezier(0.25, 1, 0.5, 1) forwards !important;
    }
    @keyframes rowFlashAmber {
      0% { background-color: rgba(243, 156, 18, 0.45) !important; outline: 1px solid rgba(243, 156, 18, 0.8); }
      40% { background-color: rgba(243, 156, 18, 0.22) !important; }
      100% { background-color: transparent; outline: none; }
    }
    .row-flash-removed {
      animation: rowFlashRed 1.8s ease-out forwards !important;
    }
    @keyframes rowFlashRed {
      0% { background-color: rgba(231, 76, 60, 0.45) !important; opacity: 1; }
      70% { background-color: rgba(231, 76, 60, 0.2) !important; opacity: 0.35; transform: scaleY(0.85); }
      100% { opacity: 0; transform: scaleY(0); display: none; }
    }
    .live-watch-btn.active {
      background: rgba(46, 204, 113, 0.18) !important;
      color: #2ecc71 !important;
      border: 1px solid rgba(46, 204, 113, 0.45) !important;
      font-weight: 600;
    }
    .live-watch-indicator {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #888;
      margin-right: 5px;
      transition: background 0.3s ease;
    }
    .live-watch-btn.active .live-watch-indicator {
      background: #2ecc71;
      box-shadow: 0 0 8px #2ecc71;
      animation: pulseDot 1.6s infinite ease-in-out;
    }
    @keyframes pulseDot {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.35); opacity: 0.65; }
    }

    /* ── Storage Media Previews & DocumentReference Links ── */
    .storage-media-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 8px;
      border-radius: 4px;
      background: rgba(255, 152, 0, 0.12);
      border: 1px solid rgba(255, 152, 0, 0.35);
      color: var(--vscode-editor-foreground);
      font-size: 0.86em;
      position: relative;
    }
    .storage-thumb {
      width: 22px;
      height: 22px;
      object-fit: cover;
      border-radius: 3px;
      cursor: zoom-in;
      border: 1px solid rgba(255, 255, 255, 0.2);
    }
    .storage-thumb:hover {
      transform: scale(3.5);
      transform-origin: left center;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
      z-index: 50;
      transition: transform 0.2s ease;
    }
    .doc-ref-link {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 8px;
      border-radius: 4px;
      background: rgba(55, 148, 255, 0.12);
      border: 1px solid rgba(55, 148, 255, 0.35);
      color: var(--vscode-textLink-foreground, #3794ff);
      cursor: pointer;
      font-family: var(--mono-font);
      font-size: 0.86em;
      text-decoration: none;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .doc-ref-link:hover {
      background: rgba(55, 148, 255, 0.25);
      border-color: var(--vscode-textLink-foreground, #3794ff);
      text-decoration: underline;
    }

    /* ── Slide-out Property Inspector Drawer ── */
    .drawer-backdrop {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.45);
      z-index: 99;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease;
    }
    .drawer-backdrop.open {
      opacity: 1;
      pointer-events: auto;
    }
    .property-drawer {
      position: fixed;
      top: 0;
      right: -520px;
      width: 500px;
      max-width: 90vw;
      height: 100vh;
      background: var(--vscode-editor-background);
      border-left: 1px solid var(--vscode-widget-border, var(--vscode-panel-border, rgba(128, 128, 128, 0.3)));
      box-shadow: -4px 0 16px rgba(0, 0, 0, 0.3);
      z-index: 100;
      display: flex;
      flex-direction: column;
      transition: right 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .property-drawer.open {
      right: 0;
    }
    .drawer-header {
      padding: 16px 20px;
      border-bottom: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.2));
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: var(--vscode-editorGroupHeader-tabsBackground, rgba(128, 128, 128, 0.05));
    }
    .drawer-title-area {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .drawer-title {
      font-size: 1.1em;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .drawer-subtitle {
      font-size: 0.82em;
      color: var(--vscode-descriptionForeground);
      font-family: var(--mono-font);
      word-break: break-all;
    }
    .drawer-close-btn {
      background: transparent !important;
      border: none !important;
      font-size: 1.2em;
      cursor: pointer;
      color: var(--vscode-editor-foreground);
      opacity: 0.6;
      padding: 4px 8px !important;
    }
    .drawer-close-btn:hover {
      opacity: 1;
      background: rgba(128, 128, 128, 0.2) !important;
    }
    .drawer-tabs {
      display: flex;
      border-bottom: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.2));
      padding: 0 16px;
      background: var(--vscode-editorWidget-background, rgba(128, 128, 128, 0.04));
    }
    .drawer-tab {
      padding: 8px 14px;
      font-size: 0.88em;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      opacity: 0.7;
      user-select: none;
    }
    .drawer-tab.active {
      opacity: 1;
      font-weight: 600;
      border-bottom-color: var(--vscode-focusBorder, #007acc);
      color: var(--vscode-textLink-foreground, #3794ff);
    }
    .drawer-body {
      flex: 1;
      overflow-y: auto;
      padding: 16px 20px;
    }
    .kv-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
    }
    .kv-table th {
      font-size: 0.78em;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      padding: 6px 8px;
      border-bottom: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.2));
      background: transparent;
      color: var(--vscode-descriptionForeground);
    }
    .kv-row td {
      padding: 6px 8px;
      border-bottom: 1px solid rgba(128, 128, 128, 0.1);
      vertical-align: middle;
      font-size: 0.9em;
    }
    .kv-key-cell {
      width: 38%;
      font-family: var(--mono-font);
      font-weight: 500;
    }
    .kv-key-input {
      width: 100%;
      padding: 3px 6px;
      font-size: 0.92em;
      font-family: var(--mono-font);
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, rgba(128, 128, 128, 0.2));
      color: var(--vscode-input-foreground);
      border-radius: 3px;
    }
    .kv-val-cell {
      width: 52%;
    }
    .kv-val-input {
      width: 100%;
      padding: 4px 6px;
      font-size: 0.92em;
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, rgba(128, 128, 128, 0.2));
      color: var(--vscode-input-foreground);
      border-radius: 3px;
    }
    .kv-act-cell {
      width: 10%;
      text-align: right;
    }
    .kv-del-btn {
      opacity: 0.4;
      cursor: pointer;
      background: transparent !important;
      border: none !important;
      padding: 2px 4px !important;
      font-size: 0.95em;
    }
    .kv-del-btn:hover {
      opacity: 1;
      color: #e74c3c;
    }
    .drawer-raw-json {
      width: 100%;
      height: 100%;
      min-height: 380px;
      font-family: var(--mono-font);
      font-size: 0.9em;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border, rgba(128, 128, 128, 0.3));
      border-radius: 4px;
      padding: 10px;
      resize: vertical;
      line-height: 1.4;
      box-sizing: border-box;
    }
    .drawer-footer {
      padding: 14px 20px;
      border-top: 1px solid var(--vscode-widget-border, rgba(128, 128, 128, 0.2));
      background: var(--vscode-editorGroupHeader-tabsBackground, rgba(128, 128, 128, 0.05));
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
    }
  `;
}

function escapeHtmlServer(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getCollectionTableHtml(
  item: { collectionId: string; connectionId: string },
  isCollectionGroup = false
): string {
  const safeCollectionId = escapeHtmlServer(item.collectionId);
  const safeConnectionId = escapeHtmlServer(item.connectionId);
  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https:; font-src data:;">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${isCollectionGroup ? "Collection Group" : "Collection"}: ${safeCollectionId}</title>
      <style>
        ${getCollectionTableStyles()}
        .toolbar {
          border-bottom: none;
          margin-bottom: 6px;
          padding-bottom: 0;
          gap: 8px;
        }
        .toolbar button,
        .search-lookup-bar button,
        .search-lookup-bar input[type="text"] {
          padding: 4px 10px;
          font-size: 0.86em;
        }
        .search-lookup-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          margin-top: 0;
          margin-bottom: 10px;
          padding: 6px 0 8px 0;
          border-top: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.2));
          border-bottom: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.2));
        }
        .input-group {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .lookup-divider {
          width: 1px;
          height: 20px;
          background: var(--vscode-panel-border, rgba(128, 128, 128, 0.3));
        }
        .lookup-box {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .lookup-close-btn {
          padding: 4px 7px;
          min-width: auto;
        }
        .toolbar-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .more-menu-container {
          position: relative;
          display: inline-block;
        }
        .more-dropdown-menu {
          position: absolute;
          top: 100%;
          right: 0;
          margin-top: 4px;
          background: var(--vscode-menu-background, var(--vscode-editorWidget-background, #252526));
          border: 1px solid var(--vscode-menu-border, var(--vscode-widget-border, #454545));
          border-radius: 6px;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
          z-index: 120;
          min-width: 200px;
          padding: 4px 0;
        }
        .more-item {
          padding: 7px 14px;
          font-size: 0.88em;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 8px;
          color: var(--vscode-menu-foreground, var(--vscode-foreground));
          transition: background 0.1s ease;
          user-select: none;
        }
        .more-item:hover {
          background: var(--vscode-menu-selectionBackground, #094771);
          color: var(--vscode-menu-selectionForeground, #ffffff);
        }
        .more-item.disabled {
          opacity: 0.45;
          pointer-events: none;
        }
        .more-divider {
          height: 1px;
          background: var(--vscode-menu-separatorBackground, var(--vscode-panel-border, rgba(128, 128, 128, 0.2)));
          margin: 4px 0;
        }
        .more-header-label {
          padding: 4px 14px 2px;
          font-size: 0.72em;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          opacity: 0.55;
          font-weight: 600;
        }
      </style>
    </head>
    <body>
      <div class="toolbar">
        <div class="title-area">
          <h1>
            <span>${isCollectionGroup ? "🗂️" : "📁"}</span>
            <span class="collection-name">${safeCollectionId}</span>
            ${isCollectionGroup
      ? '<span class="badge" style="margin-left: 8px; background: rgba(255,152,0,0.18); color: #ff9800; border: 1px solid rgba(255,152,0,0.4);">Collection Group</span>'
      : ""
    }
          </h1>
          <span class="badge" title="Connection ID">${safeConnectionId}</span>
          <span id="triggerBadgePill" class="badge" style="display:none; cursor:pointer; background:rgba(210,153,34,0.18); color:#e5c07b; border:1px solid rgba(210,153,34,0.45);" title="Click to open Cloud Functions (v2) & Live Logs for this collection"></span>
          <span id="envBadge" class="badge" style="display:none;"></span>
          <span id="readOnlyBadge" class="badge" style="display:none; background: rgba(241,76,76,0.18); color: #f14c4c; border: 1px solid rgba(241,76,76,0.45); font-weight:600;">🔒 READ-ONLY</span>
        </div>
        <div class="toolbar-actions" id="toolbarActions" style="display:none;">
          <div class="pitr-menu-container">
            <button id="btnPitrMenu" class="secondary toggle-btn" title="Point-in-Time Recovery: Query historical snapshots (past 7 days) or return to live state">
              <span id="pitrIndicator">🟢</span> <span id="pitrButtonLabel">Live State</span> ▾
            </button>
            <div id="pitrMenuDropdown" class="pitr-dropdown-menu" style="display:none;">
              <div class="pitr-item active" data-preset="live">🟢 Live State (Current)</div>
              <div class="pitr-divider"></div>
              <div class="pitr-header-label">PITR Presets (Past 7 Days)</div>
              <div class="pitr-item" data-preset="15m">⏱ 15 minutes ago</div>
              <div class="pitr-item" data-preset="1h">⏱ 1 hour ago</div>
              <div class="pitr-item" data-preset="6h">⏱ 6 hours ago</div>
              <div class="pitr-item" data-preset="24h">⏱ 24 hours ago (Yesterday)</div>
              <div class="pitr-item" data-preset="3d">⏱ 3 days ago</div>
              <div class="pitr-item" data-preset="7d">⏱ 7 days ago (Earliest Available)</div>
              <div class="pitr-divider"></div>
              <div class="pitr-item" data-preset="custom">📅 Custom Date & Time...</div>
            </div>
          </div>
          <button id="toggleLiveWatchBtn" class="secondary toggle-btn live-watch-btn" title="Toggle Real-Time Live Watch mode (listens to Firestore onSnapshot with mutation flash)">
            <span class="live-watch-indicator"></span> 📡 Live Watch
          </button>
          <div class="more-menu-container">
            <button id="btnMoreMenu" class="secondary toggle-btn" title="More tools, views, and export">
              <span>⋯</span> Tools ▾
            </button>
            <div id="moreMenuDropdown" class="more-dropdown-menu" style="display:none;">
              <div class="more-header-label">Analyze</div>
              <div class="more-item" id="moreCountItem">
                <span>📊</span> Count Documents
              </div>
              <div class="more-item" id="moreAggItem" style="display:none;">
                <span>∑</span> Aggregates...
              </div>
              <div class="more-item" id="moreSchemaHealthItem" title="Opens Schema Health analyzer in a new tab">
                <span>🔬</span> Schema Health <span style="margin-left:auto; opacity:0.55; font-size:0.85em;">↗</span>
              </div>
              <div class="more-item" id="moreDataGraphItem" title="Opens interactive Data Graph in a new tab">
                <span>🕸️</span> Data Graph <span style="margin-left:auto; opacity:0.55; font-size:0.85em;">↗</span>
              </div>
              <div class="more-item" id="moreIndexesItem" title="Opens Composite Indexes, Field Overrides & TTL Policies for this collection">
                <span>🗂️</span> Indexes &amp; TTL <span style="margin-left:auto; opacity:0.55; font-size:0.85em;">↗</span>
              </div>
              <div class="more-item" id="moreFunctionsItem" title="Opens Cloud Functions (2nd Gen) & Live Logs filtered to this collection">
                <span>⚡</span> Cloud Functions &amp; Logs <span style="margin-left:auto; opacity:0.55; font-size:0.85em;">↗</span>
              </div>
              <div id="moreViewDivider" class="more-divider" style="display:none;"></div>
              <div id="moreViewHeader" class="more-header-label" style="display:none;">View Columns</div>
              <div class="more-item" id="moreProtoItem" style="display:none;">
                <span>🛡️</span> Toggle __ Protocol
              </div>
              <div class="more-item" id="moreEnvItem" style="display:none;">
                <span>🏷️</span> Toggle _ Envelope
              </div>
              <div class="more-divider"></div>
              <div class="more-header-label">Export</div>
              <div class="more-item" id="moreExportItem">
                <span>⬇</span> Export JSON
              </div>
            </div>
          </div>
          <!-- Hidden backing elements to keep existing event wireups and state bindings active -->
          <button id="exportBtn" style="display:none;"></button>
          <button id="countCollBtn" style="display:none;"></button>
          <button id="calcAggBtn" style="display:none;"></button>
          <button id="toggleSchemaHealthBtn" style="display:none;"></button>
          <button id="openDataGraphBtn" style="display:none;"></button>
          <button id="openIndexesBtn" style="display:none;"></button>
          <button id="openFunctionsBtn" style="display:none;"></button>
          <button id="toggleProtoBtn" style="display:none;"></button>
          <button id="toggleEnvBtn" style="display:none;"></button>
        </div>
      </div>

      <div id="pitrBanner" class="pitr-banner" style="display:none;">
        <div class="pitr-banner-info">
          <span>🟡</span>
          <span>HISTORICAL SNAPSHOT at <strong id="pitrBannerTimestamp">...</strong> (Read-Only Mode)</span>
        </div>
        <div class="pitr-banner-actions">
          <button id="btnPitrExit" class="btn-pitr-exit">✕ Return to Live State</button>
        </div>
      </div>

      <div id="timeTravelPanel" class="time-travel-panel" style="display:none;">
        <div class="time-travel-title">
          <span>⏱️ Time-Travel Lifecycle Simulation</span>
          <span style="font-size:0.85em; opacity:0.8; font-weight:normal;">(Evaluating __.from & __.exp against virtual time)</span>
        </div>
        <div class="time-travel-controls">
          <label style="font-size:0.88em;">Virtual Time:</label>
          <input id="virtualTimeInput" type="datetime-local" style="padding:4px 8px; font-size:0.9em;" />
          <button id="timePresetNowBtn" class="secondary" style="font-size:0.82em; padding:3px 8px;">Now</button>
          <button id="timePresetPlus1hBtn" class="secondary" style="font-size:0.82em; padding:3px 8px;">+1h</button>
          <button id="timePresetPlus1dBtn" class="secondary" style="font-size:0.82em; padding:3px 8px;">+1d</button>
          <button id="timePresetPlus7dBtn" class="secondary" style="font-size:0.82em; padding:3px 8px;">+7d</button>
          <button id="timePresetPlus30dBtn" class="secondary" style="font-size:0.82em; padding:3px 8px;">+30d</button>
          <span style="border-left:1px solid rgba(128,128,128,0.3); height:18px; margin:0 4px;"></span>
          <label style="font-size:0.88em;">Filter Status:</label>
          <select id="lifecycleFilterSelect" style="padding:4px 8px; font-size:0.9em;">
            <option value="all">All States</option>
            <option value="active">Active Only 🟢</option>
            <option value="scheduled">Scheduled 🟡</option>
            <option value="expired">Expired 🔴</option>
            <option value="inactive">Inactive ⚪</option>
          </select>
        </div>
      </div>

      <div class="search-lookup-bar">
        <div class="input-group">
          <div class="search-wrapper">
            <input id="searchInput" type="text" placeholder="🔍 Filter loaded rows..." style="width: 200px;" />
          </div>
          <button id="searchBtn" style="display:none;">Filter</button>
          <button id="clearSearchBtn" class="secondary" style="display:none;">✕ Clear</button>
        </div>
        <div class="input-group" style="gap: 6px; flex-wrap: wrap;">
          <button id="lookupToggleBtn" class="secondary" title="Direct single-read fetch by exact Document ID">
            <span>🎯</span> Lookup ID
          </button>
          <div id="lookupBox" class="lookup-box" style="display:none;">
            <div class="search-wrapper">
              <input id="jumpInput" type="text" placeholder="Enter exact Doc ID..." style="width: 160px;" />
            </div>
            <button id="jumpBtn" title="Direct single-read fetch of document ID">Go</button>
            <button id="lookupCloseBtn" class="secondary lookup-close-btn" title="Close Doc ID lookup">✕</button>
          </div>
          <button id="toggleFilterBtn" class="secondary toggle-btn" title="Build server-side Firestore query filters">
            <span>⚡</span> Where Query
          </button>
          <button id="toggleVectorSearchBtn" class="secondary toggle-btn" title="Run kNN similarity vector search (findNearest) against embeddings">
            <span>🧠</span> Vector kNN
          </button>
        </div>
      </div>

      <div id="queryBuilderPanel" class="query-builder-panel" style="display:none;">
        <div class="query-header">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span>⚡ Firestore Where Query</span>
            <select id="queryMatchMode" style="font-size:0.82em; padding:3px 8px; font-weight:600;" title="Logical match condition between clauses">
              <option value="and">Match: ALL (AND)</option>
              <option value="or">Match: ANY (OR)</option>
            </select>
          </div>
          <div class="query-header-actions">
            <select id="bookmarksDropdown" style="font-size:0.82em; padding:3px 8px; max-width:150px;">
              <option value="">Saved Queries...</option>
            </select>
            <button id="bookmarkCurrentBtn" class="secondary icon-btn" title="Save current query as a named bookmark" style="font-size:0.82em; padding:3px 8px;">⭐ Save</button>
          </div>
        </div>
        <div id="clauseList"></div>
        <div style="display:flex; gap:8px; align-items:center; margin-top:8px; flex-wrap:wrap; font-size:0.85em;">
          <label style="opacity:0.8;">Order By (optional):</label>
          <input id="queryOrderField" type="text" placeholder="e.g. createdAt" style="padding:3px 7px; font-size:0.92em; width:160px; font-family:var(--mono-font);" />
          <select id="queryOrderDir" style="padding:3px 7px; font-size:0.92em;">
            <option value="asc">ASC ↑</option>
            <option value="desc">DESC ↓</option>
          </select>
        </div>
        <div class="query-footer">
          <button id="addClauseBtn" class="secondary icon-btn">+ Add Clause</button>
          <div class="query-header-actions">
            <button id="estimateQueryCostBtn" class="secondary icon-btn" title="Calculate pre-flight read cost using a 1-read aggregation before fetching documents">💰 Estimate Cost</button>
            <button id="explainQueryBtn" class="secondary icon-btn" title="Run Firestore EXPLAIN ANALYZE to inspect index utilization, scanned entries, and latency">⚡ Explain</button>
            <button id="resetQueryBtn" class="secondary">Reset</button>
            <button id="runQueryBtn">▶ Run Query</button>
          </div>
        </div>
      </div>

      <div id="vectorSearchPanel" class="vector-search-panel" style="display:none;">
        <div class="vector-header">
          <div style="display:flex; align-items:center; gap:8px;">
            <span>🧠 Firestore Vector Search & Embeddings Explorer (kNN)</span>
            <span style="font-size:0.82em; opacity:0.8; font-weight:normal;">(findNearest similarity search)</span>
          </div>
          <div style="display:flex; gap:8px;">
            <button id="explainVectorBtn" class="secondary" title="Run EXPLAIN ANALYZE on this vector kNN query">⚡ Explain</button>
            <button id="runVectorBtn" style="background: #8a2be2; border-color: #9d4edd; color: #fff;">Execute kNN Search</button>
            <button id="resetVectorBtn" class="secondary">Reset</button>
          </div>
        </div>
        <div style="display:flex; gap:12px; flex-wrap:wrap; align-items:flex-end;">
          <div style="display:flex; flex-direction:column; gap:4px; flex:1; min-width:180px;">
            <label style="font-size:0.84em; font-weight:500;">Vector Field Path:</label>
            <input id="vectorFieldInput" type="text" placeholder="e.g. embedding, text_vector, vec" style="padding:5px 8px; font-size:0.9em; font-family:var(--mono-font);" />
          </div>
          <div style="display:flex; flex-direction:column; gap:4px; flex:2.5; min-width:280px;">
            <label style="font-size:0.84em; font-weight:500;">Query Vector (Numbers comma-separated or JSON [0.1, 0.2, ...]):</label>
            <input id="vectorQueryInput" type="text" placeholder="[0.024, -0.158, 0.892, ...] or 0.1, 0.2, 0.3" style="padding:5px 8px; font-size:0.9em; font-family:var(--mono-font);" />
          </div>
          <div style="display:flex; flex-direction:column; gap:4px; width:130px;">
            <label style="font-size:0.84em; font-weight:500;">Distance Metric:</label>
            <select id="vectorMeasureSelect" style="padding:5px 8px; font-size:0.9em;">
              <option value="COSINE">COSINE</option>
              <option value="EUCLIDEAN">EUCLIDEAN</option>
              <option value="DOT_PRODUCT">DOT_PRODUCT</option>
            </select>
          </div>
          <div style="display:flex; flex-direction:column; gap:4px; width:85px;">
            <label style="font-size:0.84em; font-weight:500;">Limit (Top-K):</label>
            <input id="vectorLimitInput" type="number" min="1" max="100" value="10" style="padding:5px 8px; font-size:0.9em;" />
          </div>
          <div style="display:flex; flex-direction:column; gap:4px; width:130px;">
            <label style="font-size:0.84em; font-weight:500;">Threshold (Optional):</label>
            <input id="vectorThresholdInput" type="number" step="any" placeholder="None" style="padding:5px 8px; font-size:0.9em;" />
          </div>
        </div>
      </div>
      <div id="explainResultBanner" style="display:none; margin:8px 0 4px 0; padding:10px 12px; border-radius:4px; background:rgba(55, 148, 255, 0.08); border:1px solid rgba(55, 148, 255, 0.35); font-size:0.85em;"></div>

      <div class="info-bar" id="infoBar" style="display:none;">
        <div class="info-text">
          Showing <b id="doc-count">0</b> documents
          <span id="total-count-badge" class="badge" style="display:none; margin-left: 8px; background: rgba(55,148,255,0.15); color: var(--vscode-textLink-foreground, #3794ff); border-color: rgba(55,148,255,0.4);"></span>
          <span class="search-note" id="search-note" style="display:none;">
            — (Filtered over loaded documents)
          </span>
          <span class="search-note" id="lookup-note" style="display:none; color:var(--vscode-editorWarning-foreground, #cca700);">
            — (Direct Document Lookup)
          </span>
          <span class="search-note" id="query-note" style="display:none; color:var(--vscode-textLink-foreground, #3794ff); font-weight:500;">
            — (Server Query Active)
          </span>
          <span class="search-note" id="vector-note" style="display:none; color:#bb86fc; font-weight:500;">
            — (🧠 Vector Search Active)
          </span>
        </div>
        <div>💡 Click Doc ID to view JSON • Double-click cell to edit</div>
      </div>

      <div id="batchToolbar" class="batch-toolbar" style="display:none;">
        <span class="batch-count" id="batchCountLabel">0 rows selected</span>
        <button id="batchUpdateBtn" class="secondary">✏️ Batch Update Field...</button>
        <button id="batchDeleteBtn" class="secondary batch-btn-danger">🗑️ Batch Delete</button>
        <button id="batchClearBtn" class="secondary">Clear Selection</button>
      </div>

      <div class="table-container">
        <table>
          <thead id="table-head"><tr></tr></thead>
          <tbody id="table-body"></tbody>
        </table>
        <div id="empty-state" class="empty-state" style="display:none;">
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.4; margin-bottom:10px;">
            <path d="M4 4h16v16H4zM4 9h16M9 4v16"/>
          </svg>
          <h3 id="empty-state-title" style="margin:0 0 6px 0;">This collection is empty</h3>
          <p id="empty-state-msg" style="margin:0 0 16px 0; color:var(--vscode-descriptionForeground);">There are no documents in this collection yet.</p>
          <div id="empty-state-actions" style="display:flex; gap:10px; justify-content:center;">
            <button id="emptyCreateDocBtn" style="padding:6px 16px;">
              <span>➕</span> Create Document
            </button>
            <button id="emptyRefreshBtn" class="secondary" style="padding:6px 14px;">
              <span>🔄</span> Refresh
            </button>
          </div>
          <div id="empty-state-filter-actions" style="display:none; justify-content:center;">
            <button id="emptyClearFilterBtn" class="secondary" style="padding:6px 14px;">
              Clear Active Filters
            </button>
          </div>
        </div>
        <div id="tableLoadingBar" class="table-loading-bar"></div>
      </div>

      <div class="actions">
        <div id="loadMoreGroup" class="load-more-group" style="display:none;">
          <button id="loadMoreBtn" class="primary-load-btn" title="Load next page of documents">Load More</button>
          <button id="load50Btn" class="secondary-load-btn" title="Load next 50 documents">+50</button>
          <button id="load100Btn" class="secondary-load-btn" title="Load next 100 documents">+100</button>
          <button id="loadAllBtn" class="secondary-load-btn" style="font-weight:600; color:var(--vscode-textLink-foreground, #3794ff);" title="Load up to 1,000 documents (safety limit to prevent high Firestore billing)">Load All (Max 1,000)</button>
        </div>
      </div>

      <!-- Slide-out Property Inspector Drawer -->
      <div id="drawerBackdrop" class="drawer-backdrop"></div>
      <div id="propertyDrawer" class="property-drawer">
        <div class="drawer-header">
          <div class="drawer-title-area">
            <div class="drawer-title">
              <span id="drawerTypeIcon">📦</span>
              <span id="drawerFieldTitle">Field Inspector</span>
            </div>
            <div id="drawerDocPath" class="drawer-subtitle"></div>
          </div>
          <button id="drawerCloseBtn" class="drawer-close-btn" title="Close Drawer (Escape)">✕</button>
        </div>
        <div class="drawer-tabs">
          <div id="tabGrid" class="drawer-tab active">Property Grid</div>
          <div id="tabJson" class="drawer-tab">Raw JSON</div>
        </div>
        <div id="drawerBodyGrid" class="drawer-body">
          <table class="kv-table">
            <thead>
              <tr>
                <th style="width:38%;">Key / Index</th>
                <th style="width:52%;">Value</th>
                <th style="width:10%;"></th>
              </tr>
            </thead>
            <tbody id="kvTableBody"></tbody>
          </table>
          <button id="kvAddPropertyBtn" class="secondary" style="font-size:0.85em; padding:4px 10px;">
            <span>➕</span> Add Property
          </button>
        </div>
        <div id="drawerBodyJson" class="drawer-body" style="display:none;">
          <textarea id="drawerRawJsonInput" class="drawer-raw-json" spellcheck="false"></textarea>
        </div>
        <div class="drawer-footer">
          <button id="drawerOpenAsTableBtn" class="secondary" title="Open this Map or Array in dedicated multi-column table">
            <span>↗</span> Open as Table
          </button>
          <div style="display:flex; gap:8px;">
            <button id="drawerCancelBtn" class="secondary">Cancel</button>
            <button id="drawerSaveBtn">Save Changes</button>
          </div>
        </div>
      </div>

      <script>
        ${getCollectionTableClientScript(isCollectionGroup)}
      </script>
    </body>
    </html>
  `;
}

export function getCollectionTableClientScript(isCollectionGroup = false): string {
  return `
    (function() {
      const vscode = acquireVsCodeApi();
      const isGroup = ${isCollectionGroup};
      let isSearchMode = false;
      let isServerQueryMode = false;
      let currentHeaders = [];

      let isTimeTravelOpen = false;
      let simulatedTime = Date.now();
      let lifecycleFilter = 'all';

      let selectedDocPaths = new Set();
      let savedBookmarksMap = {};

      function updateBatchToolbar() {
        const toolbar = document.getElementById('batchToolbar');
        const countLabel = document.getElementById('batchCountLabel');
        if (!toolbar || !countLabel) return;
        if (selectedDocPaths.size > 0) {
          toolbar.style.display = 'flex';
          countLabel.textContent = selectedDocPaths.size + ' row(s) selected';
        } else {
          toolbar.style.display = 'none';
        }
      }

      function updateBookmarksDropdown(bookmarks) {
        savedBookmarksMap = bookmarks || {};
        const dd = document.getElementById('bookmarksDropdown');
        if (!dd) return;
        dd.innerHTML = '<option value="">⭐ Saved Queries...</option>';
        Object.keys(savedBookmarksMap).forEach(name => {
          const opt = document.createElement('option');
          opt.value = name;
          opt.textContent = name;
          dd.appendChild(opt);
        });
      }

      // ── helpers ──────────────────────────────────────────────────────
      function escapeHtml(val) {
        if (val === null || val === undefined) { return ''; }
        return String(val)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function parseTimeVal(val) {
        if (!val) return null;
        if (typeof val === 'number') {
          return val < 1e11 ? val * 1000 : val;
        }
        if (typeof val === 'string') {
          const t = Date.parse(val);
          return isNaN(t) ? null : t;
        }
        if (typeof val === 'object' && val._seconds !== undefined) {
          return val._seconds * 1000;
        }
        return null;
      }

      function computeLifecycleStatus(doc, refTime) {
        const proto = doc.__ && typeof doc.__ === 'object' ? doc.__ : {};
        const active = proto.active !== undefined ? proto.active : doc['__.active'];
        const fromVal = proto.from !== undefined ? proto.from : doc['__.from'];
        const expVal = proto.exp !== undefined ? proto.exp : doc['__.exp'];

        if (active === false || active === 'false') {
          return { status: 'inactive', label: 'Inactive', cls: 'pill-inactive', icon: '⚪' };
        }

        const fromMs = parseTimeVal(fromVal);
        const expMs = parseTimeVal(expVal);

        if (fromMs !== null && refTime < fromMs) {
          return { status: 'scheduled', label: 'Scheduled', cls: 'pill-scheduled', icon: '🟡' };
        }
        if (expMs !== null && refTime > expMs) {
          return { status: 'expired', label: 'Expired', cls: 'pill-expired', icon: '🔴' };
        }

        if (active === true || active === 'true' || fromMs !== null || expMs !== null) {
          return { status: 'active', label: 'Active', cls: 'pill-active', icon: '🟢' };
        }

        return null;
      }

      let ttlFieldSet = new Set();
      let exemptFieldSet = new Set();

      function renderHeaderCell(h) {
        const isProto = h.startsWith('__');
        const isEnv = h.startsWith('_') && !isProto;
        let cls = isProto ? 'protocol-header col-proto' : isEnv ? 'envelope-header col-env' : '';
        let badge = isProto ? '<span class="th-tag protocol">protocol</span>' : isEnv ? '<span class="th-tag envelope">envelope</span>' : '';
        if (ttlFieldSet.has(h)) {
          badge += '<span class="th-tag" style="background:rgba(78,201,176,0.18); color:#4ec9b0;" title="TTL Policy Active">⏳ TTL</span>';
        }
        if (exemptFieldSet.has(h) || exemptFieldSet.has('*')) {
          badge += '<span class="th-tag" style="background:rgba(204,167,0,0.18); color:#cca700;" title="Single-Field Indexing Exempt">🚫</span>';
        }
        return '<th class="' + cls + '">' + badge + escapeHtml(h) + '</th>';
      }

      function renderHeaderRow(headers) {
        const parentHeader = isGroup ? '<th class="parent-header">Parent Document</th>' : '';
        return '<th class="select-col"><input type="checkbox" id="selectAllCheckbox" class="row-checkbox" title="Select All Loaded Rows" /></th>' +
          '<th class="id-header">Document ID</th>' +
          parentHeader +
          headers.map(h => renderHeaderCell(h)).join('');
      }

      function formatCell(value, fieldName) {
        if (value === null || value === undefined) {
          return '<span style="opacity:0.4; font-style:italic;">null</span>';
        }
        if (fieldName === '__vector_distance' && typeof value === 'number') {
          return '<span class="vector-distance-badge" title="kNN Distance: ' + value + '">🎯 ' + value.toFixed(4) + '</span>';
        }
        if (typeof value === "object") {
          // VectorValue object: { __type: 'VectorValue', values: [...], dimensions: N }
          if (value.__type === 'VectorValue' && Array.isArray(value.values)) {
            const dims = value.dimensions || value.values.length;
            const vals = value.values;
            const preview = vals.slice(0, 3).map(n => typeof n === 'number' ? n.toFixed(3) : n).join(', ') + (vals.length > 3 ? '...' : '');
            let norm = 0;
            for (let i = 0; i < vals.length; i++) norm += (vals[i] || 0) * (vals[i] || 0);
            const mag = Math.sqrt(norm).toFixed(3);
            return '<span class="vector-chip" title="Vector[' + dims + ' dims] | Magnitude: ' + mag + ' | [' + escapeHtml(vals.slice(0, 10).join(', ')) + (vals.length > 10 ? '...' : '') + ']">⚡ Vector[' + dims + 'd] <span style="opacity:0.65; font-size:0.85em;">| ' + mag + '</span></span>';
          }
          if (value._seconds !== undefined && value._nanoseconds !== undefined) {
            try {
              const date = new Date(value._seconds * 1000);
              return '<span class="chip" title="' + escapeHtml(date.toISOString()) + '">🕒 ' + escapeHtml(date.toLocaleString()) + '</span>';
            } catch (e) {}
          }
          return '<span class="chip" title="Click to view/edit in inspector">' + escapeHtml(JSON.stringify(value)) + '</span>';
        }
        if (typeof value === "boolean") {
          return '<span class="chip" style="font-weight:600;">' + (value ? 'true' : 'false') + '</span>';
        }

        const strVal = String(value);

        // 1. DocumentReference detection: [Ref: users/abc]
        if (strVal.startsWith('[Ref: ') && strVal.endsWith(']')) {
          const refPath = strVal.slice(6, -1);
          return '<span class="doc-ref-link" data-ref="' + escapeHtml(refPath) + '" title="Click to open referenced document: ' + escapeHtml(refPath) + '">' +
            '🔗 <b>' + escapeHtml(refPath) + '</b></span>';
        }

        // 2. Cloud Storage media URL / gs:// detection
        const isStorageHttp = strVal.startsWith('https://firebasestorage.googleapis.com/') || strVal.startsWith('https://storage.googleapis.com/');
        const isGsPath = strVal.startsWith('gs://');

        if (isStorageHttp || isGsPath) {
          const lower = strVal.toLowerCase();
          const isImg = lower.includes('.jpg') || lower.includes('.jpeg') || lower.includes('.png') || lower.includes('.webp') || lower.includes('.gif') || lower.includes('.svg');
          const isAudio = lower.includes('.mp3') || lower.includes('.wav') || lower.includes('.m4a') || lower.includes('.ogg');
          const isVideo = lower.includes('.mp4') || lower.includes('.webm') || lower.includes('.mov');
          const isPdf = lower.includes('.pdf');

          if (isImg && isStorageHttp) {
            return '<span class="storage-media-chip" title="' + escapeHtml(strVal) + '">' +
              '<img src="' + escapeHtml(strVal) + '" class="storage-thumb" alt="media" loading="lazy" />' +
              '<span>' + escapeHtml(strVal.split('?')[0].split('/').pop() || 'image') + '</span>' +
              '</span>';
          }
          if (isAudio) {
            return '<span class="storage-media-chip" title="' + escapeHtml(strVal) + '">🎵 Audio (' + escapeHtml(strVal.split('?')[0].split('/').pop() || '') + ')</span>';
          }
          if (isVideo) {
            return '<span class="storage-media-chip" title="' + escapeHtml(strVal) + '">🎬 Video (' + escapeHtml(strVal.split('?')[0].split('/').pop() || '') + ')</span>';
          }
          if (isPdf) {
            return '<span class="storage-media-chip" title="' + escapeHtml(strVal) + '">📑 PDF Document</span>';
          }
          return '<span class="storage-media-chip" title="' + escapeHtml(strVal) + '">☁️ ' + escapeHtml(strVal.split('?')[0].split('/').pop() || strVal) + '</span>';
        }

        return escapeHtml(strVal);
      }

      function renderRows(docs, headers) {
        return docs.map(doc => {
          const docId = doc.__id || (doc.__path ? doc.__path.split('/').pop() : '');
          const lc = computeLifecycleStatus(doc, simulatedTime);
          const pillHtml = lc
            ? '<span class="lifecycle-pill ' + lc.cls + '" title="Virtual Status: ' + lc.label + '">' + lc.icon + ' ' + lc.label + '</span>'
            : '';

          const docPath = doc.__path || docId;
          const isChecked = selectedDocPaths.has(docPath);
          const selectCell = '<td class="select-col"><input type="checkbox" class="row-checkbox row-select-checkbox" data-path="' + escapeHtml(docPath) + '" data-id="' + escapeHtml(docId) + '"' + (isChecked ? ' checked' : '') + ' /></td>';

          const isHistorical = !!doc.__isHistorical || (typeof isPitrActive !== 'undefined' && isPitrActive);
          const pitrPill = isHistorical
            ? '<button class="btn-row-action btn-row-diff" data-path="' + escapeHtml(doc.__path || '') + '" title="Compare historical snapshot with live document">🔍 Diff</button>' +
              '<button class="btn-row-action btn-row-restore" data-path="' + escapeHtml(doc.__path || '') + '" title="Restore this historical snapshot back to live Firestore">↩️ Restore</button>'
            : '';

          const idCell = '<td class="sticky-col"><div class="doc-id-cell">' +
            '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M4 1h8l3 3v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1zm7 1v3h3L11 2z"/></svg>' +
            '<span class="doc-id-link" title="Click to view raw JSON document in editor">' + escapeHtml(docId) + '</span>' + pillHtml + pitrPill +
            '<span class="doc-open-btn" title="Open JSON document">📄</span>' +
            '</div></td>';

          const parentCell = isGroup
            ? '<td>' + (doc.__parentPath
                ? '<span class="parent-doc-link" data-parent="' + escapeHtml(doc.__parentPath) + '" title="Click to open parent document: ' + escapeHtml(doc.__parentPath) + '">📁 ' + escapeHtml(doc.__parentPath) + '</span>'
                : '<span style="opacity:0.4; font-style:italic;">(root)</span>') + '</td>'
            : '';

          const dataCells = headers.map(h => {
            const isProto = h.startsWith('__');
            const isEnv = h.startsWith('_') && !isProto;
            const tdCls = isProto ? ' class="col-proto data-cell"' : isEnv ? ' class="col-env data-cell"' : ' class="data-cell"';
            const rawVal = doc[h];
            let valType = "string";
            if (rawVal === null || rawVal === undefined) valType = "null";
            else if (typeof rawVal === "boolean") valType = "boolean";
            else if (typeof rawVal === "number") valType = "number";
            else if (typeof rawVal === "object") {
              if (rawVal.__type === "VectorValue") valType = "vector";
              else if (rawVal._seconds !== undefined && rawVal._nanoseconds !== undefined) valType = "timestamp";
              else if (Array.isArray(rawVal)) valType = "array";
              else valType = "map";
            }
            return '<td' + tdCls + ' data-field="' + escapeHtml(h) + '" data-type="' + valType + '">' + formatCell(rawVal, h) + '</td>';
          }).join('');

          return '<tr data-path="' + escapeHtml(doc.__path || '') + '" data-id="' + escapeHtml(docId) + '">' + selectCell + idCell + parentCell + dataCells + '</tr>';
        }).join('');
      }

      function getNumericFields() {
        const fields = new Set();
        function inspect(obj, prefix) {
          if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
          if (obj._seconds !== undefined && obj._nanoseconds !== undefined) return;
          if (obj._latitude !== undefined && obj._longitude !== undefined) return;

          for (const key of Object.keys(obj)) {
            if (!prefix && (key.startsWith('__') || key === '__id' || key === '__path' || key === '__parentPath')) continue;
            if (key === '_seconds' || key === '_nanoseconds' || key === '_latitude' || key === '_longitude') continue;

            const val = obj[key];
            const path = prefix ? prefix + '.' + key : key;
            if (typeof val === 'number' && Number.isFinite(val)) {
              fields.add(path);
            } else if (val && typeof val === 'object' && !Array.isArray(val) && prefix.split('.').length < 2) {
              inspect(val, path);
            }
          }
        }
        for (const doc of allLoadedDocs) {
          if (doc) inspect(doc, '');
        }
        for (const doc of lastDocs) {
          if (doc) inspect(doc, '');
        }
        return Array.from(fields).sort();
      }

      function updateContextualButtons() {
        const hasProto = currentHeaders.some(h => h.startsWith('__'));
        const hasEnv = currentHeaders.some(h => h.startsWith('_') && !h.startsWith('__'));
        const hasLifecycle = allLoadedDocs.some(d => d && (d.__ !== undefined || d['__.active'] !== undefined || d['__.from'] !== undefined || d['__.exp'] !== undefined));
        const numFields = getNumericFields();

        const protoBtn = document.getElementById('toggleProtoBtn');
        if (protoBtn) protoBtn.style.display = hasProto ? 'inline-flex' : 'none';
        const moreProtoItem = document.getElementById('moreProtoItem');
        if (moreProtoItem) moreProtoItem.style.display = hasProto ? 'flex' : 'none';

        const envBtn = document.getElementById('toggleEnvBtn');
        if (envBtn) envBtn.style.display = hasEnv ? 'inline-flex' : 'none';
        const moreEnvItem = document.getElementById('moreEnvItem');
        if (moreEnvItem) moreEnvItem.style.display = hasEnv ? 'flex' : 'none';

        const moreViewDiv = document.getElementById('moreViewDivider');
        const moreViewHdr = document.getElementById('moreViewHeader');
        if (moreViewDiv) moreViewDiv.style.display = (hasProto || hasEnv) ? 'block' : 'none';
        if (moreViewHdr) moreViewHdr.style.display = (hasProto || hasEnv) ? 'block' : 'none';

        const timeBtn = document.getElementById('toggleTimeTravelBtn');
        if (timeBtn) timeBtn.style.display = hasLifecycle ? 'inline-flex' : 'none';

        const aggBtn = document.getElementById('calcAggBtn');
        const moreAggItem = document.getElementById('moreAggItem');
        if (aggBtn) {
          aggBtn.style.display = numFields.length > 0 ? 'inline-flex' : 'none';
          if (numFields.length > 0) {
            aggBtn.title = 'Compute Sum and Average on numeric fields: ' + numFields.join(', ');
          }
        }
        if (moreAggItem) {
          moreAggItem.style.display = numFields.length > 0 ? 'flex' : 'none';
          if (numFields.length > 0) {
            moreAggItem.title = 'Compute Sum and Average on numeric fields: ' + numFields.join(', ');
          }
        }
      }

      function updateEmptyState(count, customMsg) {
        const emptyState = document.getElementById('empty-state');
        const titleEl = document.getElementById('empty-state-title');
        const msgEl = document.getElementById('empty-state-msg');
        const emptyActions = document.getElementById('empty-state-actions');
        const emptyFilterActions = document.getElementById('empty-state-filter-actions');
        const toolbarActions = document.getElementById('toolbarActions');
        const infoBar = document.getElementById('infoBar');
        const tableContainerTable = document.querySelector('.table-container table');

        updateContextualButtons();

        const isFiltering = isSearchMode || isServerQueryMode;

        if (count === 0) {
          emptyState.style.display = 'block';
          if (tableContainerTable) tableContainerTable.style.display = 'none';

          if (isFiltering) {
            // When filtering/querying, keep toolbar visible so user can clear/modify query
            if (toolbarActions) toolbarActions.style.display = 'flex';
            if (infoBar) infoBar.style.display = 'flex';
            if (titleEl) titleEl.textContent = 'No matching documents';
            if (msgEl) msgEl.textContent = customMsg || 'No documents matched your active search or query clauses.';
            if (emptyActions) emptyActions.style.display = 'none';
            if (emptyFilterActions) emptyFilterActions.style.display = 'flex';
          } else {
            // Truly empty collection: hide the busy toolbar actions
            if (toolbarActions) toolbarActions.style.display = 'none';
            if (infoBar) infoBar.style.display = 'none';
            if (titleEl) titleEl.textContent = 'This collection is empty';
            if (msgEl) msgEl.textContent = customMsg || 'There are no documents in this collection yet.';
            if (emptyActions) emptyActions.style.display = 'flex';
            if (emptyFilterActions) emptyFilterActions.style.display = 'none';
          }
        } else {
          emptyState.style.display = 'none';
          if (tableContainerTable) tableContainerTable.style.display = 'table';
          if (toolbarActions) toolbarActions.style.display = 'flex';
          if (infoBar) infoBar.style.display = 'flex';
          if (emptyActions) emptyActions.style.display = 'none';
          if (emptyFilterActions) emptyFilterActions.style.display = 'none';
        }
      }

      // ── Query Builder Row Generator ─────────────────────────────────
      function createClauseRow(fieldVal, opVal, valVal) {
        const row = document.createElement('div');
        row.className = 'clause-row';

        const fieldInput = document.createElement('input');
        fieldInput.type = 'text';
        fieldInput.className = 'clause-field';
        fieldInput.placeholder = 'Field path (e.g. status, age, user.name)';
        fieldInput.value = fieldVal || '';

        const opSelect = document.createElement('select');
        opSelect.className = 'clause-op';
        const ops = [
          { val: '==', label: '== (Equals)' },
          { val: '!=', label: '!= (Not Equals)' },
          { val: '<', label: '< (Less than)' },
          { val: '<=', label: '<= (Less than or equal)' },
          { val: '>', label: '> (Greater than)' },
          { val: '>=', label: '>= (Greater than or equal)' },
          { val: 'array-contains', label: 'array-contains' },
          { val: 'array-contains-any', label: 'array-contains-any' },
          { val: 'in', label: 'in (Match any in array)' },
          { val: 'not-in', label: 'not-in' },
          { val: 'starts-with', label: 'starts-with (Prefix helper)' }
        ];
        ops.forEach(o => {
          const opt = document.createElement('option');
          opt.value = o.val;
          opt.textContent = o.label;
          if (o.val === opVal) { opt.selected = true; }
          opSelect.appendChild(opt);
        });

        const valInput = document.createElement('input');
        valInput.type = 'text';
        valInput.className = 'clause-val';
        valInput.placeholder = 'Value (e.g. true, 25, active, ["a", "b"])';
        valInput.value = valVal || '';

        const removeBtn = document.createElement('button');
        removeBtn.className = 'secondary icon-btn';
        removeBtn.textContent = '✕';
        removeBtn.title = 'Remove clause';
        removeBtn.onclick = function() {
          row.remove();
          if (document.getElementById('clauseList').children.length === 0) {
            createClauseRow();
          }
        };

        row.appendChild(fieldInput);
        row.appendChild(opSelect);
        row.appendChild(valInput);
        row.appendChild(removeBtn);
        document.getElementById('clauseList').appendChild(row);
      }

      let allLoadedDocs = [];
      let lastDocs = [];

      function reRenderCurrentTable() {
        document.getElementById('table-head').innerHTML = '<tr>' + renderHeaderRow(currentHeaders) + '</tr>';
        document.getElementById('table-body').innerHTML = renderRows(lastDocs, currentHeaders);
        updateBatchToolbar();
      }

      function matchesSearchTermClient(val, term, depth) {
        if (!val || (depth || 0) > 6) return false;
        if (typeof val === 'string') return val.toLowerCase().includes(term);
        if (typeof val === 'number' || typeof val === 'boolean') return String(val).toLowerCase().includes(term);
        if (Array.isArray(val)) {
          for (let i = 0; i < val.length; i++) {
            if (matchesSearchTermClient(val[i], term, (depth || 0) + 1)) return true;
          }
          return false;
        }
        for (const k in val) {
          if (Object.prototype.hasOwnProperty.call(val, k)) {
            if (k.toLowerCase().includes(term) || matchesSearchTermClient(val[k], term, (depth || 0) + 1)) return true;
          }
        }
        return false;
      }

      function docMatchesSearch(doc, term) {
        if (!term) return true;
        for (const k in doc) {
          if (k === '__path') continue;
          if (k.toLowerCase().includes(term)) return true;
          const v = doc[k];
          if (v === null || v === undefined) continue;
          if (typeof v === 'string') {
            if (v.toLowerCase().includes(term)) return true;
          } else if (typeof v === 'number' || typeof v === 'boolean') {
            if (String(v).toLowerCase().includes(term)) return true;
          } else if (typeof v === 'object') {
            if (matchesSearchTermClient(v, term, 0)) return true;
          }
        }
        return false;
      }

      function filterCurrentDocs() {
        const searchTerm = (document.getElementById('searchInput').value || '').trim().toLowerCase();
        let docs = allLoadedDocs;

        if (searchTerm) {
          docs = docs.filter(d => docMatchesSearch(d, searchTerm));
        }

        if (lifecycleFilter !== 'all') {
          docs = docs.filter(d => {
            const lc = computeLifecycleStatus(d, simulatedTime);
            return lc && lc.status === lifecycleFilter;
          });
        }

        lastDocs = docs;
        document.getElementById('table-body').innerHTML = renderRows(lastDocs, currentHeaders);
        document.getElementById('doc-count').textContent = lastDocs.length;
        const isFiltering = !!searchTerm || lifecycleFilter !== 'all';
        document.getElementById('clearSearchBtn').style.display = isFiltering ? '' : (isServerQueryMode ? '' : 'none');
        document.getElementById('search-note').style.display = isFiltering ? '' : 'none';
        updateLoadMoreVisibility(!isFiltering && hasMoreState);
        updateEmptyState(lastDocs.length);
        updateBatchToolbar();
      }

      function updateLoadMoreVisibility(show) {
        const group = document.getElementById('loadMoreGroup');
        if (group) {
          group.style.display = show ? 'inline-flex' : 'none';
        }
      }

      function setLoadMoreButtonsDisabled(disabled, loadingText) {
        const loadBtn = document.getElementById('loadMoreBtn');
        const load50 = document.getElementById('load50Btn');
        const load100 = document.getElementById('load100Btn');
        const loadAll = document.getElementById('loadAllBtn');
        const loadingBar = document.getElementById('tableLoadingBar');
        if (loadingBar) {
          if (disabled) loadingBar.classList.add('active');
          else loadingBar.classList.remove('active');
        }
        if (loadBtn) {
          loadBtn.disabled = disabled;
          if (loadingText) loadBtn.textContent = loadingText;
          else if (!disabled) loadBtn.textContent = 'Load More';
        }
        if (load50) load50.disabled = disabled;
        if (load100) load100.disabled = disabled;
        if (loadAll) loadAll.disabled = disabled;
      }

      function applyClientSearch(term) {
        isSearchMode = !!(term || '').trim() || lifecycleFilter !== 'all';
        filterCurrentDocs();
      }

      function updateTimeInputValue() {
        const d = new Date(simulatedTime);
        const pad = n => String(n).padStart(2, '0');
        const formatted = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
        const el = document.getElementById('virtualTimeInput');
        if (el) el.value = formatted;
      }

      function setSimulatedTime(newMs) {
        simulatedTime = newMs;
        updateTimeInputValue();
        filterCurrentDocs();
      }

      let hasMoreState = false;
      let pendingLiveRender = null;
      let pendingLiveFlashes = [];
      let pendingHeadersUpdate = null;

      function scheduleLiveBatchRender() {
        if (pendingLiveRender) return;
        pendingLiveRender = requestAnimationFrame(() => {
          pendingLiveRender = null;
          if (pendingHeadersUpdate) {
            currentHeaders = pendingHeadersUpdate;
            pendingHeadersUpdate = null;
            document.getElementById('table-head').innerHTML = '<tr>' + renderHeaderRow(currentHeaders) + '</tr>';
          }
          filterCurrentDocs();

          const flashesToApply = pendingLiveFlashes.slice();
          pendingLiveFlashes = [];

          flashesToApply.forEach(({ docPath, changeType }) => {
            const tr = document.querySelector('tr[data-path="' + CSS.escape(docPath) + '"]');
            if (tr) {
              tr.classList.remove('row-flash-added', 'row-flash-modified', 'row-flash-removed');
              if (changeType === 'added') {
                tr.classList.add('row-flash-added');
                setTimeout(() => tr.classList.remove('row-flash-added'), 2200);
              } else if (changeType === 'modified') {
                tr.classList.add('row-flash-modified');
                setTimeout(() => tr.classList.remove('row-flash-modified'), 2200);
              } else if (changeType === 'removed') {
                tr.classList.add('row-flash-removed');
              }
            }
          });
        });
      }

      function applyConnectionShields(isReadOnly, environment) {
        const roBadge = document.getElementById('readOnlyBadge');
        if (roBadge) {
          roBadge.style.display = isReadOnly ? 'inline-block' : 'none';
        }
        const envBadge = document.getElementById('envBadge');
        if (!envBadge) return;
        const envStyles = {
          production: { text: '🔴 PRODUCTION', bg: 'rgba(241, 76, 76, 0.18)', color: '#f14c4c', border: '1px solid rgba(241, 76, 76, 0.45)' },
          staging: { text: '🟡 STAGING', bg: 'rgba(255, 193, 7, 0.18)', color: '#ffc107', border: '1px solid rgba(255, 193, 7, 0.45)' },
          development: { text: '🟢 DEV', bg: 'rgba(46, 204, 113, 0.18)', color: '#2ecc71', border: '1px solid rgba(46, 204, 113, 0.45)' },
        }[environment];
        if (envStyles) {
          envBadge.textContent = envStyles.text;
          envBadge.style.background = envStyles.bg;
          envBadge.style.color = envStyles.color;
          envBadge.style.border = envStyles.border;
          envBadge.style.display = 'inline-block';
        } else {
          envBadge.style.display = 'none';
        }
      }

      // ── message handler ───────────────────────────────────────────
      window.addEventListener('message', function(event) {
        const msg = event.data;

        if (msg.type === 'init') {
          currentHeaders = msg.headers || [];
          allLoadedDocs = msg.docs || [];
          lastDocs = allLoadedDocs;
          hasMoreState = !!msg.hasMore;
          ttlFieldSet = new Set(Array.isArray(msg.ttlFields) ? msg.ttlFields : []);
          exemptFieldSet = new Set(Array.isArray(msg.exemptFields) ? msg.exemptFields : []);
          updateTimeInputValue();
          if (msg.bookmarks) {
            updateBookmarksDropdown(msg.bookmarks);
          }
          document.getElementById('table-head').innerHTML = '<tr>' + renderHeaderRow(currentHeaders) + '</tr>';
          document.getElementById('table-body').innerHTML = renderRows(lastDocs, currentHeaders);
          document.getElementById('doc-count').textContent = lastDocs.length;
          updateLoadMoreVisibility(hasMoreState);
          setLoadMoreButtonsDisabled(false);
          updateEmptyState(lastDocs.length);
          updateBatchToolbar();
          if (typeof updatePitrUi === 'function') {
            updatePitrUi(msg.activeReadTime);
          }

          applyConnectionShields(!!msg.isReadOnly, msg.environment);
          const trigPill = document.getElementById('triggerBadgePill');
          if (trigPill) {
            const triggers = Array.isArray(msg.matchedTriggers) ? msg.matchedTriggers : [];
            if (triggers.length > 0) {
              trigPill.textContent = '⚡ ' + triggers.length + ' Trigger' + (triggers.length === 1 ? '' : 's');
              trigPill.title = 'Cloud Functions triggering on this collection:\\n' +
                triggers.map(t => '• ' + t.shortName + ' [' + t.operation + '] (' + t.documentPattern + ')').join('\\n') +
                '\\n\\nClick to open Cloud Functions & Live Logs.';
              trigPill.style.display = 'inline-block';
            } else {
              trigPill.style.display = 'none';
            }
          }
        }

        if (msg.type === 'connectionState') {
          applyConnectionShields(!!msg.isReadOnly, msg.environment);
          const trigPill = document.getElementById('triggerBadgePill');
          if (trigPill) {
            const triggers = Array.isArray(msg.matchedTriggers) ? msg.matchedTriggers : [];
            if (triggers.length > 0) {
              trigPill.textContent = '⚡ ' + triggers.length + ' Trigger' + (triggers.length === 1 ? '' : 's');
              trigPill.title = 'Cloud Functions triggering on this collection:\\n' +
                triggers.map(t => '• ' + t.shortName + ' [' + t.operation + '] (' + t.documentPattern + ')').join('\\n') +
                '\\n\\nClick to open Cloud Functions & Live Logs.';
              trigPill.style.display = 'inline-block';
            } else {
              trigPill.style.display = 'none';
            }
          }
        }

        if (msg.type === 'queryCostEstimateResult') {
          const btn = document.getElementById('estimateQueryCostBtn');
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = '💰 Estimate Cost';
          }
          const badge = document.getElementById('total-count-badge');
          if (badge) {
            const warningSymbol = msg.warning ? ' ⚠️' : '';
            badge.textContent = "Cost: ~$" + Number(msg.cost).toFixed(5) + " (" + Number(msg.count).toLocaleString() + " reads)" + warningSymbol;
            badge.title = msg.warning || ("Estimated read cost based on $0.06/100K reads for " + msg.count + " documents.");
            badge.style.display = 'inline-block';
            if (msg.warning) {
              badge.style.color = 'var(--vscode-errorForeground, #f48771)';
              badge.style.borderColor = 'var(--vscode-errorForeground, #f48771)';
            }
          }
        }

        if (msg.type === 'explainResult') {
          const btn = document.getElementById('explainQueryBtn');
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = '⚡ Explain';
          }
          const vecBtn = document.getElementById('explainVectorBtn');
          if (vecBtn) {
            vecBtn.disabled = false;
            vecBtn.innerHTML = '⚡ Explain';
          }
          const banner = document.getElementById('explainResultBanner');
          if (banner) {
            const indexesUsed = Array.isArray(msg.indexesUsed) ? msg.indexesUsed : [];
            const idxHtml = indexesUsed.length > 0
              ? indexesUsed.map(i => '<code style="background:rgba(128,128,128,0.18); padding:1px 5px; border-radius:3px; margin-right:4px;">' + escapeHtml(typeof i === 'string' ? i : JSON.stringify(i)) + '</code>').join('')
              : '<span style="opacity:0.75;">Default / Primary Key Scan</span>';
            const scanned = msg.indexEntriesScanned !== undefined && msg.indexEntriesScanned !== null ? Number(msg.indexEntriesScanned).toLocaleString() : 'N/A';
            const returned = msg.resultsReturned !== undefined && msg.resultsReturned !== null ? Number(msg.resultsReturned).toLocaleString() : 'N/A';
            const reads = msg.readOperations !== undefined && msg.readOperations !== null ? Number(msg.readOperations).toLocaleString() : 'N/A';
            const duration = msg.executionDurationMs !== undefined && msg.executionDurationMs !== null ? Number(msg.executionDurationMs).toFixed(1) + ' ms' : 'N/A';
            const multiMergeWarn = indexesUsed.length > 1
              ? '<span style="color:#e5c07b; margin-left:8px;">⚠️ Index Merge (' + indexesUsed.length + ' indexes) — consider a dedicated composite index</span>'
              : '';
            banner.innerHTML =
              '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
                '<strong>⚡ Query Explain Profiler (EXPLAIN ANALYZE)</strong>' +
                '<button id="closeExplainBannerBtn" class="secondary" style="padding:1px 6px; font-size:0.85em;">✕</button>' +
              '</div>' +
              '<div style="display:flex; gap:16px; flex-wrap:wrap; margin-bottom:6px;">' +
                '<span><strong>Returned:</strong> ' + returned + '</span>' +
                '<span><strong>Index Entries Scanned:</strong> ' + scanned + '</span>' +
                '<span><strong>Read Ops:</strong> ' + reads + '</span>' +
                '<span><strong>Server Duration:</strong> ' + duration + '</span>' +
              '</div>' +
              '<div><strong>Indexes Used:</strong> ' + idxHtml + multiMergeWarn + '</div>';
            banner.style.display = 'block';
            const closeBtn = document.getElementById('closeExplainBannerBtn');
            if (closeBtn) closeBtn.onclick = () => { banner.style.display = 'none'; };
          }
        }

        if (msg.type === 'explainError') {
          const btn = document.getElementById('explainQueryBtn');
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = '⚡ Explain';
          }
          const vecBtn = document.getElementById('explainVectorBtn');
          if (vecBtn) {
            vecBtn.disabled = false;
            vecBtn.innerHTML = '⚡ Explain';
          }
          const banner = document.getElementById('explainResultBanner');
          if (banner && msg.message) {
            banner.innerHTML =
              '<div style="display:flex; justify-content:space-between; align-items:center;">' +
                '<span>⚠️ <strong>Explain Unavailable:</strong> ' + escapeHtml(msg.message) + '</span>' +
                '<button id="closeExplainBannerBtn" class="secondary" style="padding:1px 6px; font-size:0.85em;">✕</button>' +
              '</div>';
            banner.style.display = 'block';
            const closeBtn = document.getElementById('closeExplainBannerBtn');
            if (closeBtn) closeBtn.onclick = () => { banner.style.display = 'none'; };
          }
        }

        if (msg.type === 'countResult') {
          const btn = document.getElementById('countCollBtn');
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<span>📊</span> Count';
          }
          const moreItem = document.getElementById('moreCountItem');
          if (moreItem) {
            moreItem.classList.remove('disabled');
            moreItem.innerHTML = '<span>📊</span> Count Documents';
          }
          const badge = document.getElementById('total-count-badge');
          if (badge) {
            badge.textContent = 'Total: ' + Number(msg.count).toLocaleString() + ' docs';
            badge.style.display = 'inline-block';
          }
        }

        if (msg.type === 'aggregateStart') {
          const btn = document.getElementById('calcAggBtn');
          if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span>⏳</span> Calculating...';
          }
        }

        if (msg.type === 'aggregateResult') {
          const btn = document.getElementById('calcAggBtn');
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<span>∑</span> Aggregates...';
          }
          const badge = document.getElementById('total-count-badge');
          if (badge) {
            const avgFormatted = msg.avg !== null && msg.avg !== undefined ? Number(msg.avg).toFixed(2) : 'N/A';
            badge.textContent = msg.field + ': Sum=' + (msg.sum ?? 0) + ' | Avg=' + avgFormatted;
            badge.style.display = 'inline-block';
          }
        }

        if (msg.type === 'aggregateError') {
          const btn = document.getElementById('calcAggBtn');
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<span>∑</span> Aggregates...';
          }
        }

        if (msg.type === 'batchSuccess') {
          selectedDocPaths.clear();
          updateBatchToolbar();
          if (msg.hasMore !== undefined) {
            hasMoreState = !!msg.hasMore;
          }
          if (msg.docs) {
            allLoadedDocs = msg.docs;
            lastDocs = allLoadedDocs;
            reRenderCurrentTable();
            document.getElementById('doc-count').textContent = lastDocs.length;
            updateEmptyState(lastDocs.length);
            updateLoadMoreVisibility(!isSearchMode && hasMoreState);
            setLoadMoreButtonsDisabled(false);
            if (lastDocs.length === 0 && hasMoreState && !isSearchMode) {
              vscode.postMessage({ command: 'loadMore' });
            }
          }
        }

        if (msg.type === 'bookmarksLoaded') {
          updateBookmarksDropdown(msg.bookmarks);
        }

        if (msg.type === 'appendRows') {
          currentHeaders = msg.headers || currentHeaders;
          hasMoreState = !!msg.hasMore;
          const previousCount = allLoadedDocs.length;
          const newDocCount = (msg.newDocs || []).length;

          if (msg.headersChanged) {
            allLoadedDocs = msg.allDocs || [];
          } else {
            allLoadedDocs = allLoadedDocs.concat(msg.newDocs || []);
          }
          filterCurrentDocs();

          updateLoadMoreVisibility(!isSearchMode && hasMoreState);
          setLoadMoreButtonsDisabled(false);
          updateEmptyState(lastDocs.length);

          // Scroll so the newly loaded rows comfortably come into view (showing ~5 new rows in the viewport)
          if (newDocCount > 0) {
            requestAnimationFrame(() => {
              const tableBody = document.getElementById('table-body');
              const container = document.querySelector('.table-container');
              if (tableBody && container) {
                const rows = tableBody.querySelectorAll('tr');
                if (rows.length > previousCount) {
                  // Target around 4-5 rows down the newly added batch to center them in the viewport
                  const targetIndex = Math.min(previousCount + 4, rows.length - 1);
                  const targetRow = rows[targetIndex] || rows[previousCount];
                  if (targetRow) {
                    targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                } else if (rows.length > 0) {
                  container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
                }
              }
            });
          }
        }

        if (msg.type === 'searchResults') {
          isSearchMode = true;
          currentHeaders = msg.headers || currentHeaders;
          lastDocs = msg.docs || [];
          reRenderCurrentTable();
          document.getElementById('doc-count').textContent = lastDocs.length;
          updateLoadMoreVisibility(false);
          document.getElementById('clearSearchBtn').style.display = '';
          document.getElementById('search-note').style.display = '';
          document.getElementById('lookup-note').style.display = 'none';
          updateEmptyState(lastDocs.length);
        }

        if (msg.type === 'lookupResult') {
          isSearchMode = true;
          currentHeaders = msg.headers || currentHeaders;
          lastDocs = [msg.doc];
          reRenderCurrentTable();
          document.getElementById('doc-count').textContent = '1';
          updateLoadMoreVisibility(false);
          document.getElementById('clearSearchBtn').style.display = '';
          document.getElementById('search-note').style.display = 'none';
          document.getElementById('lookup-note').style.display = '';
          updateEmptyState(1);
        }

        if (msg.type === 'lookupNotFound') {
          isSearchMode = true;
          lastDocs = [];
          document.getElementById('table-body').innerHTML = '';
          document.getElementById('doc-count').textContent = '0';
          updateLoadMoreVisibility(false);
          document.getElementById('clearSearchBtn').style.display = '';
          document.getElementById('search-note').style.display = 'none';
          document.getElementById('lookup-note').style.display = '';
          updateEmptyState(0, "Document '" + msg.docId + "' was not found in Firestore.");
        }

        if (msg.type === 'clearSearch') {
          isSearchMode = false;
          currentHeaders = msg.headers || currentHeaders;
          allLoadedDocs = msg.docs || [];
          lastDocs = allLoadedDocs;
          hasMoreState = !!msg.hasMore;
          reRenderCurrentTable();
          document.getElementById('doc-count').textContent = lastDocs.length;
          updateLoadMoreVisibility(hasMoreState);
          setLoadMoreButtonsDisabled(false);
          document.getElementById('clearSearchBtn').style.display = isServerQueryMode ? '' : 'none';
          document.getElementById('search-note').style.display = 'none';
          document.getElementById('lookup-note').style.display = 'none';
          const vecNote = document.getElementById('vector-note');
          if (vecNote) vecNote.style.display = 'none';
          document.getElementById('searchInput').value = '';
          document.getElementById('jumpInput').value = '';
          updateEmptyState(lastDocs.length);
        }

        if (msg.type === 'vectorSearchResults') {
          isSearchMode = true;
          currentHeaders = msg.headers || currentHeaders;
          lastDocs = msg.docs || [];
          reRenderCurrentTable();
          document.getElementById('doc-count').textContent = lastDocs.length;
          updateLoadMoreVisibility(false);
          document.getElementById('clearSearchBtn').style.display = '';
          document.getElementById('search-note').style.display = 'none';
          document.getElementById('lookup-note').style.display = 'none';
          document.getElementById('query-note').style.display = 'none';
          const vecNote = document.getElementById('vector-note');
          if (vecNote) {
            vecNote.style.display = '';
            vecNote.textContent = '— (🧠 Vector Search Active: ' + msg.distanceMeasure + ' top-' + msg.topK + ' on ' + msg.vectorField + ')';
          }
          updateEmptyState(lastDocs.length, "No matching documents found in vector neighborhood.");
        }

        if (msg.type === 'queryResult') {
          isServerQueryMode = msg.isActive;
          isSearchMode = false;
          currentHeaders = msg.headers || [];
          allLoadedDocs = msg.docs || [];
          lastDocs = allLoadedDocs;
          hasMoreState = !!msg.hasMore;
          reRenderCurrentTable();
          document.getElementById('doc-count').textContent = lastDocs.length;
          updateLoadMoreVisibility(hasMoreState);
          setLoadMoreButtonsDisabled(false);
          document.getElementById('search-note').style.display = 'none';
          document.getElementById('lookup-note').style.display = 'none';
          const vecNote = document.getElementById('vector-note');
          if (vecNote) vecNote.style.display = 'none';
          document.getElementById('query-note').style.display = isServerQueryMode ? '' : 'none';
          document.getElementById('clearSearchBtn').style.display = isServerQueryMode ? '' : 'none';
          updateEmptyState(lastDocs.length, isServerQueryMode ? "No documents match the specified where clauses." : undefined);
          if (msg.activeReadTime !== undefined && typeof updatePitrUi === 'function') {
            updatePitrUi(msg.activeReadTime);
          }
        }

        if (msg.type === 'fieldUpdated') {
          const { docPath, field, value } = msg;
          const doc = allLoadedDocs.find(d => d.__path === docPath);
          if (doc) {
            doc[field] = value;
          }
          const lastD = lastDocs.find(d => d.__path === docPath);
          if (lastD) {
            lastD[field] = value;
          }
          const tr = document.querySelector('tr[data-path="' + CSS.escape(docPath) + '"]');
          if (tr) {
            const td = tr.querySelector('td.data-cell[data-field="' + CSS.escape(field) + '"]');
            if (td) {
              td.classList.remove('editing');
              td.innerHTML = formatCell(value, field);
              td.classList.add('cell-flash-success');
              setTimeout(() => td.classList.remove('cell-flash-success'), 1400);
            }
          }
        }

        if (msg.type === 'fieldUpdateFailed') {
          const { docPath, field } = msg;
          const tr = document.querySelector('tr[data-path="' + CSS.escape(docPath) + '"]');
          if (tr) {
            const td = tr.querySelector('td.data-cell[data-field="' + CSS.escape(field) + '"]');
            if (td) {
              td.classList.remove('editing');
              const doc = allLoadedDocs.find(d => d.__path === docPath);
              td.innerHTML = formatCell(doc ? doc[field] : null, field);
              td.classList.add('cell-flash-error');
              setTimeout(() => td.classList.remove('cell-flash-error'), 1400);
            }
          }
        }

        if (msg.type === 'liveWatchState') {
          const liveWatchBtn = document.getElementById('toggleLiveWatchBtn');
          if (liveWatchBtn) {
            liveWatchBtn.classList.toggle('active', !!msg.active);
            if (msg.active) {
              liveWatchBtn.title = 'Live Watch is ACTIVE (Listening to real-time onSnapshot events). Click to pause.';
            } else {
              liveWatchBtn.title = 'Toggle Real-Time Live Watch mode (listens to Firestore onSnapshot with mutation flash)';
            }
          }
        }

        if (msg.type === 'liveWatchEvent') {
          const { changeType, doc, docId, docPath, updatedHeaders } = msg;

          if (updatedHeaders && Array.isArray(updatedHeaders)) {
            pendingHeadersUpdate = updatedHeaders;
          }

          if (changeType === 'added' || changeType === 'modified') {
            const existingIdx = allLoadedDocs.findIndex(d => d.__path === docPath);
            if (existingIdx >= 0) {
              allLoadedDocs[existingIdx] = doc;
            } else {
              if (changeType === 'added') {
                allLoadedDocs.unshift(doc);
              } else {
                allLoadedDocs.push(doc);
              }
            }
            pendingLiveFlashes.push({ docPath, changeType });
            scheduleLiveBatchRender();
          } else if (changeType === 'removed') {
            if (selectedDocPaths.delete(docPath)) {
              updateBatchToolbar();
            }
            const tr = document.querySelector('tr[data-path="' + CSS.escape(docPath) + '"]');
            if (tr) {
              tr.classList.remove('row-flash-added', 'row-flash-modified', 'row-flash-removed');
              tr.classList.add('row-flash-removed');
              setTimeout(() => {
                allLoadedDocs = allLoadedDocs.filter(d => d.__path !== docPath);
                scheduleLiveBatchRender();
              }, 1200);
            } else {
              allLoadedDocs = allLoadedDocs.filter(d => d.__path !== docPath);
              scheduleLiveBatchRender();
            }
          }
        }
      });

      // ── button handlers ───────────────────────────────────────────
      const tableEl = document.querySelector('table');

      document.getElementById('toggleProtoBtn').onclick = function() {
        const isHidden = tableEl.classList.toggle('hide-proto');
        this.classList.toggle('active', isHidden);
        const item = document.getElementById('moreProtoItem');
        if (item) item.innerHTML = '<span>🛡️</span> ' + (isHidden ? 'Show __ Protocol' : 'Hide __ Protocol');
      };

      document.getElementById('toggleEnvBtn').onclick = function() {
        const isHidden = tableEl.classList.toggle('hide-env');
        this.classList.toggle('active', isHidden);
        const item = document.getElementById('moreEnvItem');
        if (item) item.innerHTML = '<span>🏷️</span> ' + (isHidden ? 'Show _ Envelope' : 'Hide _ Envelope');
      };

      document.getElementById('toggleLiveWatchBtn').onclick = function() {
        vscode.postMessage({ command: 'toggleLiveWatch' });
      };

      const toggleTimeTravelBtn = document.getElementById('toggleTimeTravelBtn');
      if (toggleTimeTravelBtn) {
        toggleTimeTravelBtn.onclick = function() {
          const panel = document.getElementById('timeTravelPanel');
          isTimeTravelOpen = !isTimeTravelOpen;
          if (panel) panel.style.display = isTimeTravelOpen ? 'flex' : 'none';
          this.classList.toggle('active', isTimeTravelOpen);
        };
      }

      document.getElementById('virtualTimeInput').onchange = function() {
        const val = this.value;
        if (val) {
          const t = new Date(val).getTime();
          if (!isNaN(t)) {
            setSimulatedTime(t);
          }
        }
      };

      document.getElementById('timePresetNowBtn').onclick = function() {
        setSimulatedTime(Date.now());
      };

      document.getElementById('timePresetPlus1hBtn').onclick = function() {
        setSimulatedTime(simulatedTime + 3600 * 1000);
      };

      document.getElementById('timePresetPlus1dBtn').onclick = function() {
        setSimulatedTime(simulatedTime + 24 * 3600 * 1000);
      };

      document.getElementById('timePresetPlus7dBtn').onclick = function() {
        setSimulatedTime(simulatedTime + 7 * 24 * 3600 * 1000);
      };

      document.getElementById('timePresetPlus30dBtn').onclick = function() {
        setSimulatedTime(simulatedTime + 30 * 24 * 3600 * 1000);
      };

      document.getElementById('lifecycleFilterSelect').onchange = function() {
        lifecycleFilter = this.value;
        filterCurrentDocs();
      };

      document.getElementById('bookmarkCurrentBtn').onclick = function() {
        const rows = Array.from(document.querySelectorAll('.clause-row'));
        const clauses = rows.map(r => ({
          field: r.querySelector('.clause-field').value.trim(),
          op: r.querySelector('.clause-op').value,
          value: r.querySelector('.clause-val').value.trim(),
        })).filter(c => c.field !== '');

        const matchMode = document.getElementById('queryMatchMode') ? document.getElementById('queryMatchMode').value : 'and';
        const orderByField = document.getElementById('queryOrderField') ? document.getElementById('queryOrderField').value.trim() : '';
        const orderByDir = document.getElementById('queryOrderDir') ? document.getElementById('queryOrderDir').value : 'asc';
        vscode.postMessage({ command: 'promptSaveBookmark', clauses, matchMode, orderByField, orderByDir });
      };

      document.getElementById('bookmarksDropdown').onchange = function() {
        const name = this.value;
        if (!name || !savedBookmarksMap[name]) return;
        const entry = savedBookmarksMap[name];
        const clauses = Array.isArray(entry) ? entry : (entry.clauses || []);
        const matchMode = !Array.isArray(entry) && entry.matchMode ? entry.matchMode : 'and';
        const orderByField = !Array.isArray(entry) && entry.orderByField ? entry.orderByField : '';
        const orderByDir = !Array.isArray(entry) && entry.orderByDir ? entry.orderByDir : 'asc';

        document.getElementById('clauseList').innerHTML = '';
        if (clauses.length > 0) {
          clauses.forEach(c => createClauseRow(c.field, c.op, c.value));
        } else {
          createClauseRow();
        }
        const mmEl = document.getElementById('queryMatchMode');
        if (mmEl) mmEl.value = matchMode;
        const obFieldEl = document.getElementById('queryOrderField');
        if (obFieldEl) obFieldEl.value = orderByField;
        const obDirEl = document.getElementById('queryOrderDir');
        if (obDirEl) obDirEl.value = orderByDir;
      };

      document.getElementById('estimateQueryCostBtn').onclick = function() {
        this.disabled = true;
        this.innerHTML = '<span>⏳</span> Estimating...';
        vscode.postMessage({ command: 'estimateQueryCost' });
      };

      document.getElementById('explainQueryBtn').onclick = function() {
        this.disabled = true;
        this.innerHTML = '<span>⏳</span> Explaining...';
        const rows = Array.from(document.querySelectorAll('.clause-row'));
        const clauses = rows.map(r => ({
          field: r.querySelector('.clause-field').value.trim(),
          op: r.querySelector('.clause-op').value,
          value: r.querySelector('.clause-val').value.trim(),
        })).filter(c => c.field !== '');
        const matchMode = document.getElementById('queryMatchMode') ? document.getElementById('queryMatchMode').value : 'and';
        const orderByField = document.getElementById('queryOrderField') ? document.getElementById('queryOrderField').value.trim() : '';
        const orderByDir = document.getElementById('queryOrderDir') ? document.getElementById('queryOrderDir').value : 'asc';
        vscode.postMessage({ command: 'explainQuery', clauses, matchMode, orderByField, orderByDir });
      };

      const explainVecBtn = document.getElementById('explainVectorBtn');
      if (explainVecBtn) {
        explainVecBtn.onclick = function() {
          this.disabled = true;
          this.innerHTML = '<span>⏳</span> Explaining...';
          const vectorField = document.getElementById('vectorFieldInput').value.trim();
          const queryVector = document.getElementById('vectorQueryInput').value.trim();
          const distanceMeasure = document.getElementById('vectorMeasureSelect').value;
          const limit = Number(document.getElementById('vectorLimitInput').value) || 10;
          const thresholdVal = document.getElementById('vectorThresholdInput').value.trim();
          const distanceThreshold = thresholdVal !== '' && !isNaN(Number(thresholdVal)) ? Number(thresholdVal) : undefined;
          vscode.postMessage({
            command: 'explainVectorQuery',
            vectorField,
            queryVector,
            distanceMeasure,
            limit,
            distanceThreshold
          });
        };
      }

      document.getElementById('countCollBtn').onclick = function() {
        this.disabled = true;
        this.innerHTML = '<span>⏳</span> Counting...';
        const moreItem = document.getElementById('moreCountItem');
        if (moreItem) {
          moreItem.classList.add('disabled');
          moreItem.innerHTML = '<span>⏳</span> Counting...';
        }
        vscode.postMessage({ command: 'countCollection' });
      };

      document.getElementById('calcAggBtn').onclick = function() {
        const numFields = getNumericFields();
        vscode.postMessage({ command: 'calculateAggregates', numericFields: numFields });
      };

      document.getElementById('batchUpdateBtn').onclick = function() {
        if (selectedDocPaths.size === 0) return;
        vscode.postMessage({ command: 'promptBatchUpdate', docPaths: Array.from(selectedDocPaths) });
      };

      document.getElementById('batchDeleteBtn').onclick = function() {
        if (selectedDocPaths.size === 0) return;
        vscode.postMessage({ command: 'promptBatchDelete', docPaths: Array.from(selectedDocPaths) });
      };

      document.getElementById('batchClearBtn').onclick = function() {
        selectedDocPaths.clear();
        const checkboxes = document.querySelectorAll('.row-select-checkbox, #selectAllCheckbox');
        checkboxes.forEach(cb => { cb.checked = false; });
        updateBatchToolbar();
      };

      document.addEventListener('change', function(event) {
        const target = event.target;
        if (!target) return;
        if (target.id === 'selectAllCheckbox') {
          const checked = target.checked;
          const checkboxes = document.querySelectorAll('.row-select-checkbox');
          checkboxes.forEach(cb => {
            cb.checked = checked;
            const p = cb.getAttribute('data-path') || cb.getAttribute('data-id');
            if (p) {
              if (checked) selectedDocPaths.add(p);
              else selectedDocPaths.delete(p);
            }
          });
          updateBatchToolbar();
        } else if (target.classList && target.classList.contains('row-select-checkbox')) {
          const p = target.getAttribute('data-path') || target.getAttribute('data-id');
          if (p) {
            if (target.checked) selectedDocPaths.add(p);
            else selectedDocPaths.delete(p);
          }
          const allCheckboxes = Array.from(document.querySelectorAll('.row-select-checkbox'));
          const selectAllEl = document.getElementById('selectAllCheckbox');
          if (selectAllEl) {
            selectAllEl.checked = allCheckboxes.length > 0 && allCheckboxes.every(cb => cb.checked);
          }
          updateBatchToolbar();
        }
      });

      document.getElementById('toggleFilterBtn').onclick = function() {
        const panel = document.getElementById('queryBuilderPanel');
        const isVisible = panel.style.display !== 'none';
        panel.style.display = isVisible ? 'none' : 'block';
        this.classList.toggle('active', !isVisible);
        if (!isVisible && document.getElementById('clauseList').children.length === 0) {
          createClauseRow();
        }
      };

      document.getElementById('toggleVectorSearchBtn').onclick = function() {
        const panel = document.getElementById('vectorSearchPanel');
        const isVisible = panel.style.display !== 'none';
        panel.style.display = isVisible ? 'none' : 'block';
        this.classList.toggle('active', !isVisible);

        if (!isVisible) {
          // Pre-populate vector field if detected
          const fieldInput = document.getElementById('vectorFieldInput');
          if (!fieldInput.value.trim()) {
            const detectedVec = currentHeaders.find(h => {
              const sampleDoc = allLoadedDocs.find(d => d[h] && (d[h].__type === 'VectorValue' || Array.isArray(d[h])));
              return !!sampleDoc;
            });
            if (detectedVec) {
              fieldInput.value = detectedVec;
            }
          }
        }
      };

      const schemaHealthBtn = document.getElementById('toggleSchemaHealthBtn');
      if (schemaHealthBtn) {
        schemaHealthBtn.onclick = function() {
          vscode.postMessage({ command: 'openSchemaAnalyzer' });
        };
      }

      const openDataGraphBtn = document.getElementById('openDataGraphBtn');
      if (openDataGraphBtn) {
        openDataGraphBtn.onclick = function() {
          vscode.postMessage({ command: 'openDataGraph' });
        };
      }

      const openIndexesBtn = document.getElementById('openIndexesBtn');
      if (openIndexesBtn) {
        openIndexesBtn.onclick = function() {
          vscode.postMessage({ command: 'openCollectionIndexes' });
        };
      }

      const openFunctionsBtn = document.getElementById('openFunctionsBtn');
      if (openFunctionsBtn) {
        openFunctionsBtn.onclick = function() {
          vscode.postMessage({ command: 'openCollectionFunctions' });
        };
      }

      const trigBadgeEl = document.getElementById('triggerBadgePill');
      if (trigBadgeEl) {
        trigBadgeEl.onclick = function() {
          vscode.postMessage({ command: 'openCollectionFunctions' });
        };
      }

      document.getElementById('runVectorBtn').onclick = function() {
        const vectorField = document.getElementById('vectorFieldInput').value.trim();
        const queryVector = document.getElementById('vectorQueryInput').value.trim();
        const distanceMeasure = document.getElementById('vectorMeasureSelect').value;
        const limit = Number(document.getElementById('vectorLimitInput').value) || 10;
        const threshVal = document.getElementById('vectorThresholdInput').value.trim();
        const distanceThreshold = threshVal !== '' && !isNaN(Number(threshVal)) ? Number(threshVal) : undefined;

        if (!vectorField) {
          alert('Please enter a vector field path (e.g. embedding).');
          return;
        }
        if (!queryVector) {
          alert('Please enter query vector numbers (e.g. 0.1, 0.2, 0.3 or [0.1, 0.2, ...]).');
          return;
        }

        vscode.postMessage({
          command: 'runVectorSearch',
          vectorField,
          queryVector,
          distanceMeasure,
          limit,
          distanceThreshold,
        });
      };

      document.getElementById('resetVectorBtn').onclick = function() {
        document.getElementById('vectorFieldInput').value = '';
        document.getElementById('vectorQueryInput').value = '';
        document.getElementById('vectorThresholdInput').value = '';
        vscode.postMessage({ command: 'clearSearch' });
      };

      document.getElementById('addClauseBtn').onclick = function() {
        createClauseRow();
      };

      document.getElementById('runQueryBtn').onclick = function() {
        const rows = Array.from(document.querySelectorAll('.clause-row'));
        const clauses = rows.map(r => ({
          field: r.querySelector('.clause-field').value.trim(),
          op: r.querySelector('.clause-op').value,
          value: r.querySelector('.clause-val').value.trim(),
        })).filter(c => c.field !== '');

        const matchMode = document.getElementById('queryMatchMode') ? document.getElementById('queryMatchMode').value : 'and';
        const orderByField = document.getElementById('queryOrderField') ? document.getElementById('queryOrderField').value.trim() : '';
        const orderByDir = document.getElementById('queryOrderDir') ? document.getElementById('queryOrderDir').value : 'asc';
        if (clauses.length === 0 && !orderByField) {
          return;
        }
        vscode.postMessage({ command: 'runServerQuery', clauses, matchMode, orderByField, orderByDir });
      };

      document.getElementById('resetQueryBtn').onclick = function() {
        document.getElementById('clauseList').innerHTML = '';
        createClauseRow();
        const matchModeEl = document.getElementById('queryMatchMode');
        if (matchModeEl) matchModeEl.value = 'and';
        const orderFieldEl = document.getElementById('queryOrderField');
        if (orderFieldEl) orderFieldEl.value = '';
        const orderDirEl = document.getElementById('queryOrderDir');
        if (orderDirEl) orderDirEl.value = 'asc';
        const explainBannerEl = document.getElementById('explainResultBanner');
        if (explainBannerEl) explainBannerEl.style.display = 'none';
        vscode.postMessage({ command: 'resetServerQuery' });
      };

      document.getElementById('exportBtn').onclick = function() {
        const sourceDocs = (lastDocs && lastDocs.length > 0) ? lastDocs : allLoadedDocs;
        const data = sourceDocs.map(d => {
          const { __path, ...rest } = d;
          return rest;
        });
        vscode.postMessage({ command: 'exportJson', data });
      };

      document.getElementById('searchBtn').onclick = function() {
        const value = document.getElementById('searchInput').value;
        applyClientSearch(value);
      };

      let searchDebounceTimer = null;
      document.getElementById('searchInput').addEventListener('input', function() {
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        const val = this.value;
        searchDebounceTimer = setTimeout(() => {
          applyClientSearch(val);
        }, 150);
      });

      document.getElementById('jumpBtn').onclick = function() {
        const docId = document.getElementById('jumpInput').value.trim();
        if (docId) {
          vscode.postMessage({ command: 'jumpToId', docId });
        }
      };

      document.getElementById('clearSearchBtn').onclick = function() {
        document.getElementById('searchInput').value = '';
        document.getElementById('jumpInput').value = '';
        lifecycleFilter = 'all';
        const filterEl = document.getElementById('lifecycleFilterSelect');
        if (filterEl) filterEl.value = 'all';
        if (isSearchMode && !isServerQueryMode) {
          applyClientSearch('');
        } else {
          vscode.postMessage({ command: 'clearSearch' });
        }
      };

      // ── Slide-out Property Inspector Drawer Logic ──────────────────────
      let drawerDocPath = null;
      let drawerField = null;
      let drawerType = null;
      let drawerCurrentVal = null;
      let drawerActiveTab = 'grid'; // 'grid' | 'json'

      function openComplexDrawer(docPath, field, type) {
        drawerDocPath = docPath;
        drawerField = field;
        drawerType = type;

        const doc = allLoadedDocs.find(d => d.__path === docPath);
        if (type === 'vector') {
          const rawVec = doc && doc[field] !== undefined ? doc[field] : null;
          drawerCurrentVal = rawVec && rawVec.__type === 'VectorValue' && Array.isArray(rawVec.values)
            ? [...rawVec.values]
            : (Array.isArray(rawVec) ? [...rawVec] : []);
        } else {
          drawerCurrentVal = doc && doc[field] !== undefined ? JSON.parse(JSON.stringify(doc[field])) : (type === 'array' ? [] : {});
        }

        const typeLabel = type === 'vector' ? 'Vector' : type === 'array' ? 'Array' : 'Map';
        const typeIcon = type === 'vector' ? '⚡' : type === 'array' ? '📑' : '📦';

        document.getElementById('drawerDocPath').textContent = docPath + ' → ' + field;
        document.getElementById('drawerFieldTitle').textContent = field + ' (' + typeLabel + ')';
        document.getElementById('drawerTypeIcon').textContent = typeIcon;

        // Reset to Grid tab
        switchDrawerTab('grid');
        renderDrawerGrid();

        document.getElementById('drawerBackdrop').classList.add('open');
        document.getElementById('propertyDrawer').classList.add('open');
      }

      function closeComplexDrawer() {
        document.getElementById('drawerBackdrop').classList.remove('open');
        document.getElementById('propertyDrawer').classList.remove('open');
        drawerDocPath = null;
        drawerField = null;
        drawerType = null;
        drawerCurrentVal = null;
      }

      function switchDrawerTab(tab) {
        drawerActiveTab = tab;
        const tabGrid = document.getElementById('tabGrid');
        const tabJson = document.getElementById('tabJson');
        const bodyGrid = document.getElementById('drawerBodyGrid');
        const bodyJson = document.getElementById('drawerBodyJson');

        if (tab === 'grid') {
          tabGrid.classList.add('active');
          tabJson.classList.remove('active');
          bodyGrid.style.display = 'block';
          bodyJson.style.display = 'none';

          // If coming from JSON, try parsing JSON back into drawerCurrentVal
          const jsonText = document.getElementById('drawerRawJsonInput').value;
          if (jsonText) {
            try {
              drawerCurrentVal = JSON.parse(jsonText);
              renderDrawerGrid();
            } catch (err) {}
          }
        } else {
          tabGrid.classList.remove('active');
          tabJson.classList.add('active');
          bodyGrid.style.display = 'none';
          bodyJson.style.display = 'block';

          // Sync current grid state into JSON editor
          syncGridToCurrentVal();
          document.getElementById('drawerRawJsonInput').value = JSON.stringify(drawerCurrentVal, null, 2);
        }
      }

      function renderDrawerGrid() {
        const tbody = document.getElementById('kvTableBody');
        tbody.innerHTML = '';
        const isArr = Array.isArray(drawerCurrentVal);

        if (isArr) {
          drawerCurrentVal.forEach((item, index) => {
            const tr = document.createElement('tr');
            tr.className = 'kv-row';
            tr.setAttribute('data-index', String(index));

            // Key/Index cell (read-only index for arrays)
            const tdKey = document.createElement('td');
            tdKey.className = 'kv-key-cell';
            tdKey.innerHTML = '<span style="opacity:0.6;">[' + index + ']</span>';

            // Value cell
            const tdVal = document.createElement('td');
            tdVal.className = 'kv-val-cell';
            tdVal.appendChild(createKvValueInput(item, (newVal) => {
              drawerCurrentVal[index] = newVal;
            }));

            // Actions cell
            const tdAct = document.createElement('td');
            tdAct.className = 'kv-act-cell';
            const delBtn = document.createElement('button');
            delBtn.className = 'kv-del-btn';
            delBtn.title = 'Remove item';
            delBtn.textContent = '🗑️';
            delBtn.onclick = function() {
              drawerCurrentVal.splice(index, 1);
              renderDrawerGrid();
            };
            tdAct.appendChild(delBtn);

            tr.appendChild(tdKey);
            tr.appendChild(tdVal);
            tr.appendChild(tdAct);
            tbody.appendChild(tr);
          });
        } else if (drawerCurrentVal && typeof drawerCurrentVal === 'object') {
          Object.keys(drawerCurrentVal).forEach(key => {
            const val = drawerCurrentVal[key];
            const tr = document.createElement('tr');
            tr.className = 'kv-row';
            tr.setAttribute('data-key', key);

            // Key cell (editable key input)
            const tdKey = document.createElement('td');
            tdKey.className = 'kv-key-cell';
            const keyInput = document.createElement('input');
            keyInput.className = 'kv-key-input';
            keyInput.value = key;
            keyInput.onchange = function() {
              const newKey = keyInput.value.trim();
              if (newKey && newKey !== key) {
                const currentVal = drawerCurrentVal[key];
                delete drawerCurrentVal[key];
                drawerCurrentVal[newKey] = currentVal;
                renderDrawerGrid();
              }
            };
            tdKey.appendChild(keyInput);

            // Value cell
            const tdVal = document.createElement('td');
            tdVal.className = 'kv-val-cell';
            tdVal.appendChild(createKvValueInput(val, (newVal) => {
              drawerCurrentVal[key] = newVal;
            }));

            // Actions cell
            const tdAct = document.createElement('td');
            tdAct.className = 'kv-act-cell';
            const delBtn = document.createElement('button');
            delBtn.className = 'kv-del-btn';
            delBtn.title = 'Delete property';
            delBtn.textContent = '🗑️';
            delBtn.onclick = function() {
              delete drawerCurrentVal[key];
              renderDrawerGrid();
            };
            tdAct.appendChild(delBtn);

            tr.appendChild(tdKey);
            tr.appendChild(tdVal);
            tr.appendChild(tdAct);
            tbody.appendChild(tr);
          });
        }
      }

      function createKvValueInput(val, onChange) {
        if (typeof val === 'boolean') {
          const select = document.createElement('select');
          select.className = 'kv-val-input';
          const optTrue = document.createElement('option');
          optTrue.value = 'true';
          optTrue.textContent = 'true (boolean)';
          optTrue.selected = val === true;
          const optFalse = document.createElement('option');
          optFalse.value = 'false';
          optFalse.textContent = 'false (boolean)';
          optFalse.selected = val === false;
          select.appendChild(optTrue);
          select.appendChild(optFalse);
          select.onchange = () => onChange(select.value === 'true');
          return select;
        }

        if (val !== null && typeof val === 'object') {
          const wrapper = document.createElement('div');
          wrapper.style.display = 'flex';
          wrapper.style.alignItems = 'center';
          wrapper.style.gap = '6px';
          const chip = document.createElement('span');
          chip.className = 'chip';
          chip.textContent = Array.isArray(val) ? '[Array: ' + val.length + ']' : '{Map: ' + Object.keys(val).length + '}';
          wrapper.appendChild(chip);

          const editBtn = document.createElement('button');
          editBtn.className = 'secondary';
          editBtn.style.fontSize = '0.8em';
          editBtn.style.padding = '2px 6px';
          editBtn.textContent = 'Edit JSON';
          editBtn.onclick = function() {
            switchDrawerTab('json');
          };
          wrapper.appendChild(editBtn);
          return wrapper;
        }

        const input = document.createElement('input');
        input.type = typeof val === 'number' ? 'number' : 'text';
        if (typeof val === 'number') input.step = 'any';
        input.className = 'kv-val-input';
        input.value = val !== null && val !== undefined ? String(val) : '';
        input.placeholder = val === null ? 'null' : '';

        input.onchange = function() {
          if (typeof val === 'string') {
            onChange(input.value);
            return;
          }
          const raw = input.value.trim();
          if (raw === '' || raw === 'null') onChange(null);
          else if (raw === 'true') onChange(true);
          else if (raw === 'false') onChange(false);
          else if (typeof val === 'number' || (!isNaN(Number(raw)) && raw !== '')) onChange(Number(raw));
          else onChange(input.value);
        };
        return input;
      }

      function syncGridToCurrentVal() {
        // Any active inputs already commit on change, but ensure state is valid
      }

      // Drawer Button Listeners
      document.getElementById('drawerCloseBtn').onclick = closeComplexDrawer;
      document.getElementById('drawerCancelBtn').onclick = closeComplexDrawer;
      document.getElementById('drawerBackdrop').onclick = closeComplexDrawer;

      document.getElementById('tabGrid').onclick = () => switchDrawerTab('grid');
      document.getElementById('tabJson').onclick = () => switchDrawerTab('json');

      document.getElementById('kvAddPropertyBtn').onclick = function() {
        if (!drawerCurrentVal) return;
        if (Array.isArray(drawerCurrentVal)) {
          drawerCurrentVal.push('');
        } else {
          let count = 1;
          while (drawerCurrentVal['newKey' + count] !== undefined) {
            count++;
          }
          drawerCurrentVal['newKey' + count] = '';
        }
        renderDrawerGrid();
      };

      document.getElementById('drawerOpenAsTableBtn').onclick = function() {
        if (!drawerDocPath || !drawerField) return;
        vscode.postMessage({
          command: 'openFieldAsTable',
          docPath: drawerDocPath,
          field: drawerField
        });
      };

      document.getElementById('drawerSaveBtn').onclick = function() {
        if (!drawerDocPath || !drawerField) return;

        let finalVal = drawerCurrentVal;
        if (drawerActiveTab === 'json') {
          const raw = document.getElementById('drawerRawJsonInput').value;
          try {
            finalVal = JSON.parse(raw);
          } catch (err) {
            alert('Invalid JSON syntax: ' + err.message);
            return;
          }
        }

        vscode.postMessage({
          command: 'updateField',
          docPath: drawerDocPath,
          field: drawerField,
          value: finalVal
        });

        closeComplexDrawer();
      };

      // ── Cell selection & In-place editing ──────────────────────────────
      let selectedCell = null;
      let activeEditingCell = null;

      function clearSelectedCell() {
        if (selectedCell) {
          selectedCell.classList.remove('selected');
          selectedCell = null;
        }
      }

      function startCellEdit(td) {
        if (!td || activeEditingCell) return;
        if (typeof isPitrActive !== 'undefined' && isPitrActive) {
          return;
        }
        const field = td.getAttribute('data-field');
        const type = td.getAttribute('data-type');
        const tr = td.closest('tr');
        if (!tr || !field) return;

        // Open 2-Column Inspector Drawer for complex types (maps, arrays, vectors)
        if (type === 'map' || type === 'array' || type === 'vector') {
          openComplexDrawer(tr.getAttribute('data-path'), field, type);
          return;
        }

        const docPath = tr.getAttribute('data-path');
        const doc = allLoadedDocs.find(d => d.__path === docPath);
        const originalVal = doc ? doc[field] : undefined;

        activeEditingCell = td;
        td.classList.add('editing');

        if (type === 'boolean') {
          const currentBool = originalVal === true;
          const select = document.createElement('select');
          select.className = 'cell-input';
          const optTrue = document.createElement('option');
          optTrue.value = 'true';
          optTrue.textContent = 'true';
          optTrue.selected = currentBool;
          const optFalse = document.createElement('option');
          optFalse.value = 'false';
          optFalse.textContent = 'false';
          optFalse.selected = !currentBool;
          select.appendChild(optTrue);
          select.appendChild(optFalse);

          td.innerHTML = '';
          td.appendChild(select);
          select.focus();

          function commitBool() {
            const newVal = select.value === 'true';
            finishEdit(newVal);
          }
          select.onchange = commitBool;
          select.onblur = commitBool;
          select.onkeydown = function(e) {
            if (e.key === 'Enter') { e.preventDefault(); commitBool(); }
            if (e.key === 'Escape') { e.preventDefault(); cancelEdit(); }
          };
          return;
        }

        const input = document.createElement('input');
        input.type = type === 'number' ? 'number' : 'text';
        if (type === 'number') input.step = 'any';
        input.className = 'cell-input';
        input.value = originalVal !== null && originalVal !== undefined ? String(originalVal) : '';

        td.innerHTML = '';
        td.appendChild(input);
        input.focus();
        input.select();

        let isDone = false;
        function finishEdit(forcedVal) {
          if (isDone) return;
          isDone = true;
          activeEditingCell = null;
          td.classList.remove('editing');

          let newVal;
          if (forcedVal !== undefined) {
            newVal = forcedVal;
          } else if (type === 'string') {
            newVal = input.value;
          } else if (type === 'number') {
            const raw = input.value.trim();
            newVal = raw === '' ? null : Number(raw);
          } else {
            const raw = input.value.trim();
            if (raw === '' || raw === 'null') {
              newVal = null;
            } else if (raw === 'true') {
              newVal = true;
            } else if (raw === 'false') {
              newVal = false;
            } else if (!isNaN(Number(raw)) && raw !== '') {
              newVal = Number(raw);
            } else {
              newVal = input.value;
            }
          }

          if (newVal === originalVal) {
            td.innerHTML = formatCell(originalVal);
            return;
          }

          // Optimistically show temporary pending state
          td.innerHTML = formatCell(newVal);
          vscode.postMessage({
            command: 'updateField',
            docPath,
            field,
            value: newVal
          });
        }

        function cancelEdit() {
          if (isDone) return;
          isDone = true;
          activeEditingCell = null;
          td.classList.remove('editing');
          td.innerHTML = formatCell(originalVal);
        }

        input.onblur = function() { finishEdit(); };
        input.onkeydown = function(e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            finishEdit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelEdit();
          }
        };
      }

      document.getElementById('table-body').addEventListener('click', function(event) {
        if (event.target.closest('.select-col') || event.target.closest('.row-checkbox')) {
          return;
        }

        // PITR Historical Diff action
        const diffBtn = event.target.closest('.btn-row-diff');
        if (diffBtn) {
          const docPath = diffBtn.getAttribute('data-path');
          if (docPath) {
            vscode.postMessage({ command: 'compareDocWithLive', docPath: docPath });
          }
          return;
        }

        // PITR Historical Restore action
        const restoreBtn = event.target.closest('.btn-row-restore');
        if (restoreBtn) {
          const docPath = restoreBtn.getAttribute('data-path');
          const targetDoc = allLoadedDocs.find(d => d.__path === docPath);
          if (docPath && targetDoc) {
            vscode.postMessage({ command: 'restoreDocFromHistory', docPath: docPath, data: targetDoc });
          }
          return;
        }

        // Parent Document link in collection group query
        const parentLink = event.target.closest('.parent-doc-link');
        if (parentLink) {
          const parentPath = parentLink.getAttribute('data-parent');
          if (parentPath) {
            vscode.postMessage({ command: 'openDoc', path: parentPath });
            return;
          }
        }

        // DocumentReference link -> open referenced document directly
        const docRefLink = event.target.closest('.doc-ref-link');
        if (docRefLink) {
          const refPath = docRefLink.getAttribute('data-ref');
          if (refPath) {
            vscode.postMessage({ command: 'openRef', refPath });
            return;
          }
        }

        // Document ID Link or 📄 Doc open button -> open raw JSON document in editor
        const docOpenBtn = event.target.closest('.doc-open-btn');
        const docIdLink = event.target.closest('.doc-id-link');
        if (docOpenBtn || docIdLink) {
          const tr = event.target.closest('tr');
          if (tr) {
            const path = tr.getAttribute('data-path');
            vscode.postMessage({ command: 'openDoc', path });
            return;
          }
        }

        // Data cell selection
        const dataCell = event.target.closest('td.data-cell');
        if (dataCell) {
          if (activeEditingCell && activeEditingCell !== dataCell) {
            return; // currently editing another cell
          }
          clearSelectedCell();
          selectedCell = dataCell;
          dataCell.classList.add('selected');
          return;
        }
      });

      document.getElementById('table-body').addEventListener('dblclick', function(event) {
        if (event.target.closest('.select-col') || event.target.closest('.row-checkbox')) {
          return;
        }
        const dataCell = event.target.closest('td.data-cell');
        if (dataCell) {
          startCellEdit(dataCell);
        }
      });

      // Keyboard navigation & quick edit trigger
      window.addEventListener('keydown', function(event) {
        if (activeEditingCell) return;
        if (!selectedCell) return;

        if (event.key === 'Enter' || event.key === 'F2') {
          event.preventDefault();
          startCellEdit(selectedCell);
          return;
        }

        if (event.key === 'ArrowRight' || event.key === 'Tab') {
          event.preventDefault();
          const next = selectedCell.nextElementSibling;
          if (next && next.classList.contains('data-cell')) {
            clearSelectedCell();
            selectedCell = next;
            selectedCell.classList.add('selected');
          }
          return;
        }

        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          const prev = selectedCell.previousElementSibling;
          if (prev && prev.classList.contains('data-cell')) {
            clearSelectedCell();
            selectedCell = prev;
            selectedCell.classList.add('selected');
          }
          return;
        }

        if (event.key === 'ArrowDown') {
          event.preventDefault();
          const tr = selectedCell.closest('tr');
          const nextTr = tr ? tr.nextElementSibling : null;
          if (nextTr) {
            const idx = Array.from(tr.children).indexOf(selectedCell);
            const targetCell = nextTr.children[idx];
            if (targetCell && targetCell.classList.contains('data-cell')) {
              clearSelectedCell();
              selectedCell = targetCell;
              selectedCell.classList.add('selected');
            }
          }
          return;
        }

        if (event.key === 'ArrowUp') {
          event.preventDefault();
          const tr = selectedCell.closest('tr');
          const prevTr = tr ? tr.previousElementSibling : null;
          if (prevTr) {
            const idx = Array.from(tr.children).indexOf(selectedCell);
            const targetCell = prevTr.children[idx];
            if (targetCell && targetCell.classList.contains('data-cell')) {
              clearSelectedCell();
              selectedCell = targetCell;
              selectedCell.classList.add('selected');
            }
          }
          return;
        }
      });

      document.getElementById('searchInput').addEventListener('keydown', function(event) {
        if (event.key === 'Enter') {
          if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
          document.getElementById('searchBtn').click();
        }
      });

      const lookupToggleBtn = document.getElementById('lookupToggleBtn');
      const lookupBox = document.getElementById('lookupBox');
      const lookupCloseBtn = document.getElementById('lookupCloseBtn');
      const jumpInputEl = document.getElementById('jumpInput');

      if (lookupToggleBtn && lookupBox && jumpInputEl) {
        lookupToggleBtn.onclick = function() {
          lookupToggleBtn.style.display = 'none';
          lookupBox.style.display = 'inline-flex';
          jumpInputEl.focus();
        };
      }
      if (lookupCloseBtn && lookupToggleBtn && lookupBox && jumpInputEl) {
        lookupCloseBtn.onclick = function() {
          lookupBox.style.display = 'none';
          lookupToggleBtn.style.display = '';
          jumpInputEl.value = '';
        };
      }

      document.getElementById('jumpInput').addEventListener('keydown', function(event) {
        if (event.key === 'Enter') {
          document.getElementById('jumpBtn').click();
        } else if (event.key === 'Escape' && lookupCloseBtn) {
          lookupCloseBtn.click();
        }
      });

      function triggerLoadMore(count, loadingLabel) {
        setLoadMoreButtonsDisabled(true, loadingLabel || 'Loading...');
        vscode.postMessage({ command: 'loadMore', count });
      }

      const loadMoreBtn = document.getElementById('loadMoreBtn');
      if (loadMoreBtn) {
        loadMoreBtn.onclick = function() {
          triggerLoadMore(undefined, 'Loading...');
        };
      }

      const load50Btn = document.getElementById('load50Btn');
      if (load50Btn) {
        load50Btn.onclick = function() {
          triggerLoadMore(50, 'Loading 50...');
        };
      }

      const load100Btn = document.getElementById('load100Btn');
      if (load100Btn) {
        load100Btn.onclick = function() {
          triggerLoadMore(100, 'Loading 100...');
        };
      }

      const loadAllBtn = document.getElementById('loadAllBtn');
      if (loadAllBtn) {
        loadAllBtn.onclick = function() {
          triggerLoadMore(1000, 'Loading up to 1,000...');
        };
      }

      const emptyCreateDocBtn = document.getElementById('emptyCreateDocBtn');
      if (emptyCreateDocBtn) {
        emptyCreateDocBtn.onclick = function() {
          vscode.postMessage({ command: 'createDoc' });
        };
      }

      const emptyRefreshBtn = document.getElementById('emptyRefreshBtn');
      if (emptyRefreshBtn) {
        emptyRefreshBtn.onclick = function() {
          vscode.postMessage({ command: 'refresh' });
        };
      }

      const emptyClearFilterBtn = document.getElementById('emptyClearFilterBtn');
      if (emptyClearFilterBtn) {
        emptyClearFilterBtn.onclick = function() {
          document.getElementById('clearSearchBtn').click();
        };
      }

      // ── PITR Time-Travel Controls ──────────────────────────────────
      var isPitrActive = false;
      const btnPitrMenu = document.getElementById('btnPitrMenu');
      const pitrDropdown = document.getElementById('pitrMenuDropdown');
      const pitrBanner = document.getElementById('pitrBanner');
      const pitrBannerTimestamp = document.getElementById('pitrBannerTimestamp');
      const pitrIndicator = document.getElementById('pitrIndicator');
      const pitrButtonLabel = document.getElementById('pitrButtonLabel');
      const btnPitrExit = document.getElementById('btnPitrExit');

      const btnMoreMenu = document.getElementById('btnMoreMenu');
      const moreDropdown = document.getElementById('moreMenuDropdown');

      if (btnMoreMenu && moreDropdown) {
        btnMoreMenu.addEventListener('click', function(e) {
          e.stopPropagation();
          if (pitrDropdown) pitrDropdown.style.display = 'none';
          const isHidden = moreDropdown.style.display === 'none';
          moreDropdown.style.display = isHidden ? 'block' : 'none';
        });

        const moreCountItem = document.getElementById('moreCountItem');
        if (moreCountItem) {
          moreCountItem.addEventListener('click', function(e) {
            e.stopPropagation();
            moreDropdown.style.display = 'none';
            document.getElementById('countCollBtn')?.click();
          });
        }

        const moreAggItem = document.getElementById('moreAggItem');
        if (moreAggItem) {
          moreAggItem.addEventListener('click', function(e) {
            e.stopPropagation();
            moreDropdown.style.display = 'none';
            document.getElementById('calcAggBtn')?.click();
          });
        }

        const moreSchemaHealthItem = document.getElementById('moreSchemaHealthItem');
        if (moreSchemaHealthItem) {
          moreSchemaHealthItem.addEventListener('click', function(e) {
            e.stopPropagation();
            moreDropdown.style.display = 'none';
            document.getElementById('toggleSchemaHealthBtn')?.click();
          });
        }

        const moreDataGraphItem = document.getElementById('moreDataGraphItem');
        if (moreDataGraphItem) {
          moreDataGraphItem.addEventListener('click', function(e) {
            e.stopPropagation();
            moreDropdown.style.display = 'none';
            document.getElementById('openDataGraphBtn')?.click();
          });
        }

        const moreIndexesItem = document.getElementById('moreIndexesItem');
        if (moreIndexesItem) {
          moreIndexesItem.addEventListener('click', function(e) {
            e.stopPropagation();
            moreDropdown.style.display = 'none';
            document.getElementById('openIndexesBtn')?.click();
          });
        }

        const moreFunctionsItem = document.getElementById('moreFunctionsItem');
        if (moreFunctionsItem) {
          moreFunctionsItem.addEventListener('click', function(e) {
            e.stopPropagation();
            moreDropdown.style.display = 'none';
            document.getElementById('openFunctionsBtn')?.click();
          });
        }

        const moreProtoItem = document.getElementById('moreProtoItem');
        if (moreProtoItem) {
          moreProtoItem.addEventListener('click', function(e) {
            e.stopPropagation();
            moreDropdown.style.display = 'none';
            document.getElementById('toggleProtoBtn')?.click();
          });
        }

        const moreEnvItem = document.getElementById('moreEnvItem');
        if (moreEnvItem) {
          moreEnvItem.addEventListener('click', function(e) {
            e.stopPropagation();
            moreDropdown.style.display = 'none';
            document.getElementById('toggleEnvBtn')?.click();
          });
        }

        const moreExportItem = document.getElementById('moreExportItem');
        if (moreExportItem) {
          moreExportItem.addEventListener('click', function(e) {
            e.stopPropagation();
            moreDropdown.style.display = 'none';
            document.getElementById('exportBtn')?.click();
          });
        }
      }

      if (btnPitrMenu && pitrDropdown) {
        btnPitrMenu.addEventListener('click', function(e) {
          e.stopPropagation();
          if (moreDropdown) moreDropdown.style.display = 'none';
          const isHidden = pitrDropdown.style.display === 'none';
          pitrDropdown.style.display = isHidden ? 'block' : 'none';
        });

        document.addEventListener('click', function() {
          pitrDropdown.style.display = 'none';
          if (moreDropdown) moreDropdown.style.display = 'none';
        });

        pitrDropdown.querySelectorAll('.pitr-item').forEach(function(item) {
          item.addEventListener('click', function(e) {
            e.stopPropagation();
            pitrDropdown.style.display = 'none';
            const preset = this.getAttribute('data-preset');
            if (preset === 'custom') {
              const customVal = prompt('Enter historical date & time in UTC or local (e.g. 2026-11-10 14:30):');
              if (customVal && customVal.trim()) {
                vscode.postMessage({ command: 'setTimeTravel', preset: 'custom', timestamp: customVal.trim() });
              }
            } else {
              vscode.postMessage({ command: 'setTimeTravel', preset: preset });
            }
          });
        });
      }

      if (btnPitrExit) {
        btnPitrExit.addEventListener('click', function() {
          vscode.postMessage({ command: 'setTimeTravel', preset: 'live' });
        });
      }

      function updatePitrUi(activeReadTime) {
        isPitrActive = !!activeReadTime;
        if (btnPitrMenu && pitrIndicator && pitrButtonLabel) {
          if (isPitrActive) {
            const d = new Date(activeReadTime);
            const timeStr = d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            pitrIndicator.textContent = '🟡';
            pitrButtonLabel.textContent = 'Historical (' + timeStr + ')';
            if (pitrBanner && pitrBannerTimestamp) {
              pitrBannerTimestamp.textContent = d.toUTCString();
              pitrBanner.style.display = 'flex';
            }
          } else {
            pitrIndicator.textContent = '🟢';
            pitrButtonLabel.textContent = 'Live State';
            if (pitrBanner) {
              pitrBanner.style.display = 'none';
            }
          }
        }
        if (pitrDropdown) {
          pitrDropdown.querySelectorAll('.pitr-item').forEach(function(item) {
            if (!isPitrActive && item.getAttribute('data-preset') === 'live') {
              item.classList.add('active');
            } else {
              item.classList.remove('active');
            }
          });
        }
      }

      // Tell the extension the page is (re)loaded so it can send the current data.
      vscode.postMessage({ command: 'ready' });
    })();
  `;
}
