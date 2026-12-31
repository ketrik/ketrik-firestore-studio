# Change Log

All notable changes to the "Ketrik Firestore Studio" extension will be documented in this file.

## [1.26.0] - 2026-12-31

### Added
- **GCP Identity & Keyless Posture Explorer & Dashboard (`openIdentityPostureDashboard`)**:
  * Added a dedicated **Identity & IAM Posture** branch under cloud connections in the Explorer tree (`IdentityPostureService`, `identityAnalyzer`) with read-only auditing (no private keys minted locally).
  * **4-Tab Posture Workbench**: Inspect **Overview**, **Service Accounts**, **Enabled GCP Services**, and **Minimal-Privilege Blueprint** with Keyless Posture Score, static user-managed key age auditing (`fresh`, `aging`, `overdue`, `expired`, `disabled`), over-privileged IAM role detection, naming/documentation checks, prioritized recommendations, Markdown report export, and 1-click GCP Console shortcuts (`openIamConsole`, `openServiceAccountKeysConsole`).

### Fixed
- **Duplicate "Cancel" Buttons on Modal Confirmation Dialogs**:
  * Removed redundant explicit `"Cancel"` button labels from 40 `{ modal: true }` `showWarningMessage` dialogs across 13 files (document, field, collection, connection, auth, snapshot sync, tombstone, PITR, storage, transform, and webview table actions) so VS Code's built-in modal Cancel button is not duplicated.
- **Firebase App Hosting Console Deep Links**:
  * Updated App Hosting backend Console URLs in `appHostingCommands.ts` and `openAppHostingDashboard.ts` to include `/locations/<location>/overview` when a backend location is present.

## [1.25.1] - 2026-12-21

### Added
- **Live Cloud Functions Compute, Scaling, Ingress & Runtime Editing (`updateFunctionComputeConfig`)**:
  * Full-width **Compute, Scaling & Runtime** panel in Function Overview with inline **✎ Edit** for Memory (`128Mi`–`32Gi`), CPU (`0.083`–`8 vCPU` / Auto on Gen 2), Timeout (`1–3600s` / `540s` Gen 1), Concurrency (`1–1000` Gen 2), Min/Max Instances, Ingress Settings, and Runtime (`nodejs26`, `nodejs24`, `nodejs22`, `nodejs20`, `nodejs18`, Python/Go/Java) with automatic Cloud Build warning and extended 300s LRO rollout polling.
  * Guarded by Read-Only mode blocking, Production modal confirmation shields, and `setGlobalOptions` / `package.json` sync reminders.
- **24h Container Usage & Smart Right-Sizing Recommendations (`fetchFunctionResourceUsage24h`)**:
  * On-demand 60s-cached Cloud Monitoring telemetry for Gen 2 functions: Memory p95 %, CPU p95 %, and Peak Active Instances.
  * Actionable right-sizing recommendations (over-provisioned memory downsize + savings, OOM risk, CPU saturation, expensive low-traffic warm min-instances, timeout risk) with 1-click **Apply**.
- **Project-Wide Fleet Cost Estimator (Tier-1/Tier-2 & Shared GCP Free Tier)**:
  * Added clickable **Est. Monthly Cost** Fleet KPI card aggregating monthly invocations, GiB-seconds, and vCPU-seconds across all deployed functions with shared GCP Free Tier (`2M` invocations, `360K` GiB-s, `180K` vCPU-s) applied once at project level and automatic Tier-1 vs. Tier-2 regional pricing.
  * Added sortable **Est. Cost** column to the Functions Fleet table showing each function's gross share, `T2` badge, idle warm-instance cost callout, and full breakdown tooltip.
  * Live **Est. Monthly Cost** preview inside the Compute editor displaying both function gross delta and marginal project bill impact after the shared free tier.

### Changed
- **Cloud Functions Focus Mode UI Cleanup**:
  * Removed the redundant Focus-mode Compute & Runtime KPI card in favor of the inline full-width **Compute, Scaling & Runtime** card.

## [1.25.0] - 2026-12-17

### Added
- **Firebase App Hosting Explorer & Dual-Mode Dashboard (`openAppHostingDashboard`)**:
  * Added a dedicated **🚀 App Hosting** branch under cloud connections in the Explorer tree (with inline Dashboard, Live URL, Refresh, Log Streaming, `apphosting.yaml`, and Firebase Console actions).
  * **Fleet Overview Mode**: Displays KPI cards (Backends, Live Rollouts, In Progress, Failed Rollouts, Workspace YAML count), searchable/region-filterable backends table, `apphosting*.yaml` detection banner, and actionable `gcloud` permission/API-enablement banners.
  * **Single-Backend Focus Mode**: 6-tab inspection workbench (**Overview**, **Rollouts & Builds**, **Domains**, **Live Logs**, **24h Metrics**, **Env & Secrets**) with quick backend switcher and Read-Only / Environment safety badges.
- **Rollouts, Builds & 1-Click Rollback**:
  * Inspect rollout history, commit SHA/branch/message metadata, and Cloud Build logs (`buildLogsUri` / Cloud Logging), plus trigger 1-click rollbacks (`createRolloutForBuild`) guarded by Read-Only checks and Production type-to-confirm shields.
- **Live Runtime Logs & 24h Cloud Monitoring Metrics**:
  * Tail Cloud Run runtime logs (`AppHostingLogsService`) with severity/text filtering, adaptive `429` rate-limit backoff, 15-minute auto-stop, and native VS Code Output Channel streaming (`Ketrik Firestore Studio: App Hosting Logs`).
  * Fetch 24h Cloud Monitoring telemetry (`fetchAppHostingMetrics24h`) for request counts, 5xx errors, error rate, p50/p95 latency, active instances, and an hourly SVG trend chart.
- **Cloud Run v2 Compute Specs, Env CRUD & Workspace `apphosting*.yaml` Scanner**:
  * Dependency-free scanner/parser (`scanWorkspaceAppHostingConfigs`) for `apphosting.yaml` and `apphosting.*.yaml` (`runConfig` and `env`), side-by-side live vs. YAML comparison, and live Cloud Run plain env var CRUD (`updateRunServiceEnvVars`) preserving all Secret Manager `secretKeyRef` bindings untouched with 1-click jump to Studio Secret Manager.
- **Domains & SSL Inspection**:
  * Inspect default and custom domains with host/SSL certificate status pills and 1-click external launch.

## [1.24.1] - 2026-12-16

### Added
- **Dual-Mode Cloud Functions Dashboard (Fleet Overview & Single-Function Focus Mode)**:
  * Clicking **Cloud Functions (v2)** opens the Fleet Overview with pinned `Function` (left) and `Actions` (right) columns, sortable headers, live trigger counts, clickable KPI quick-filters, and a resizable docked drawer.
  * Clicking any individual Cloud Function in the Explorer tree or table row switches to **Single-Function Focus Mode** with a dedicated header (`← All Functions`, quick function switcher), 4-card function KPI strip, and full-height tabbed workspace.
- **Postman-Style Test & Invoke Runner Workbench**:
  * Unified top request bar with protocol selector, color-coded HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`), inline `/path?query` suffix, `Cmd/Ctrl + Enter` execution, and `Copy cURL`.
  * Split Request/Response panes with interactive Key-Value Headers editor, live JSON validation & `Format`, JSON syntax highlighting, `Pretty`/`Raw` response toggle, Response Headers table, and session invocation history.
- **Live Cloud Functions Environment Variable CRUD (`updateFunctionEnvVars`)**:
  * Add, edit, and delete non-system environment variables directly from the **Overview, Env & Secrets** property sheet via Cloud Functions v2 `PATCH` + LRO rollout polling, guarded by Read-Only / Production shields and a `.env` / CI sync reminder.
- **Cloud Scheduler Enrichment & Manual Trigger**:
  * Enriches scheduled functions with cron expression, timezone, scheduler state, last/next run times, and 1-click **Run Schedule Now** (`jobs.run`).

### Changed & Fixed
- **Cloud Logging `429` Quota Protection & `x-goog-user-project` Routing**:
  * Proactively attaches `x-goog-user-project: <projectId>` on ADC requests so Cloud Logging reads bill to the user's project instead of Google's shared `764086051850` OAuth client quota, with Service Account fallback on `429`.
  * Replaced fixed `2.5s` polling with adaptive `6s–20s` backoff, tab-visibility pause, 15-minute auto-stop, 4s request coalescing, and 1-shot `📜 Logs` fetching.
- **Cloud Monitoring Metrics & OIDC Auth**:
  * Added `p95` latency (`run.googleapis.com/request_latencies`), GEN_1 execution counts, diagnostic permission/API-disabled banners, and audience-scoped OIDC ID token generation (`getIdTokenClient`).
- **Overview Property-Sheet Layout & Workspace Scanner**:
  * Replaced repetitive overview cards with a clean left-aligned property sheet, human-readable timestamps, and live env var filtering; eliminated false-positive `Local Only` exports in `workspaceScanner.ts`.

## [1.24.0] - 2026-11-30

### Added
- **Cloud Functions (2nd Gen / `v2`) Explorer & Interactive Table (`openFunctionsAsTable`)**:
  * Dedicated **⚡ Cloud Functions (v2)** branch under each connection discovering deployed `GEN_2` (and `[Legacy v1]`) functions across all regions via Cloud Functions v2 API, as well as Local Emulator functions (`:5001` / `:4400` Functions & Hub discovery).
  * Interactive tabbed/filterable Functions Table showing trigger type badges (`Firestore`, `HTTPS`, `Callable`, `Schedule`, `Pub/Sub`, `Storage`, `Auth`), regions, runtime & Cloud Run compute specs (memory, vCPU, concurrency, min/max instances, timeout), 24h Cloud Monitoring request counts & error rates, and workspace sync status (`Synced`, `Cloud Only`, `Local Only`).
  * **Workspace Source Code Scanner & Jump**: Automatically scans `functions/` TypeScript & JavaScript exports (respecting multi-codebase `firebase.json`) to map local handlers to deployed functions with 1-click **Open Source Handler**.
  * **Secret Manager & Environment Inspection**: Surfaces Cloud Function Secret Manager environment bindings with 1-click **Inspect Secret in Studio Secret Manager** navigation.
- **Eventarc Firestore Trigger Correlation & Safety Shields**:
  * Matches Eventarc Firestore triggers (`created`, `updated`, `deleted`, `written`, and `withAuthContext`) against exact named `databaseId` and wildcard document patterns (`{id}`, `{col=**}`).
  * Displays `⚡ N Trigger(s)` badges directly on Explorer collection nodes, Collection Table toolbars, and Document Size status bars.
  * Added `ketrik-firestore-studio.warnOnProductionTriggerWrite` setting to warn before saving virtual documents on production connections when backend triggers will fire.
- **Live Log Listener & Dual Trigger Watcher (`listenFunctionLogs`, `watchDocumentTriggers`)**:
  * **Live Cloud Logging & Emulator Streaming**: Tails `cloud_run_revision` logs (`logging.googleapis.com/v2/entries:list`) and local emulator debug logs in real time into both the **Functions Table Live Logs Drawer** (with trace/execution grouping & structured JSON payloads) and a native VS Code Output Channel (`Ketrik Firestore Studio: Function Logs`).
  * **Watch Firestore Triggers (`watchDocumentTriggers`)**: Simultaneously tails matched Cloud Function logs and attaches an `onSnapshot` listener to the edited document so function write-backs live-reload open Studio editors.
- **Interactive HTTP, Callable (`onCall`) & CloudEvent Runner (`invokeCloudFunction`)**:
  * Built-in invocation drawer for testing `onRequest` HTTPS and Firebase `onCall` endpoints with JSON body, query/path suffixes, custom headers, **Firebase Auth User Impersonation** (custom/ID token minting via `pickAuthUser`), or GCP OIDC/Bearer auth.
  * **Simulate Firestore CloudEvent**: Synthesizes CloudEvents (`google.cloud.firestore.document.v1.*`) directly against the Local Emulator Functions endpoint.

### Changed & Fixed
- **GCP Default Account (ADC) Auth Resolution for Cloud Functions, Logging & Monitoring**:
  * Shared GCP user-first authentication (`fetchWithGcpFallback` / `GoogleAuth`) tries the user's active Google Cloud / Application Default Credentials (`gcloud auth application-default login`) **first**—matching `SecretManagerService`—with automatic `x-goog-user-project` quota handling and transparent fallback to the connection's Service Account only when ADC is absent or unauthorized.
  * Eliminates `HTTP 403` errors caused by Firebase Admin service accounts (`firebase-adminsdk-fbsvc@...`) lacking `roles/cloudfunctions.viewer` or `roles/logging.viewer` when the developer's default `gcloud` account already has project access.
- **Database Configuration Summary Card**: Added a live Cloud Functions (`v2` / Eventarc trigger) summary card to Database Configuration (`openDatabaseConfiguration`).
- **Modular Architecture Cleanup**: Split Explorer tree items into dedicated modules under `src/explorer/items/` and extracted service branch rendering into `src/explorer/explorerServiceBranches.ts`; organized Cloud Functions discovery, log parsing, trigger matching, metrics, invocation, and workspace scanning under `src/functions/`.

## [1.23.0] - 2026-11-24

### Added
- **Indexes & TTL Explorer Webview (`openIndexesAsTable`)**:
  * Unified tabbed UI for **Composite & Vector Indexes** and **Field Overrides & TTL Policies**, with collection filtering, search, state/sync filters (`Synced`, `Drifted`, `Cloud Only`, `Local Only`), and 10s automatic polling while indexes or TTL policies are `CREATING`.
  * 1-click single-index and single-override **Deploy**, bulk index deletion, **`NEEDS_REPAIR` Rebuild**, an **Index Health Advisor** banner (flagging `NEEDS_REPAIR`, redundant 1-field `COLLECTION` composites, and high write-amplification collections), and a graceful **Local JSON / Emulator** fallback banner.
- **Vector Indexes & Recursive Scopes (`vectorConfig`)**:
  * Full support for creating, inspecting, diffing, syncing, and deploying kNN Vector indexes (`vectorConfig.dimension`), `COLLECTION_RECURSIVE` query scope, and right-click Vector index creation on array fields in Explorer.
- **Single-Field Index Overrides & `firestore.indexes.json` Tooling**:
  * Manage field overrides (`manageFieldOverride`, `setFieldIndexOverride`) with **Collection Group Indexing**, **Custom Scope Matrix**, **Exempt Field**, and **Restore Default**, supporting collection-wide wildcard `*` (`__default__`) mapping and sync destinations (`Cloud + File`, `Cloud Only`, `File Only`).
  * Added [firestore-indexes.schema.json](schemas/firestore-indexes.schema.json) (`jsonValidation`) and `firebase.json` multi-database index path resolution.
  * Added **Missing Index Error Auto-Decoder** (`handleMissingIndexError`) to parse `create_composite=` protobuf links directly into 1-click Cloud creation or `firestore.indexes.json` staging.
- **Native Firestore TTL Policies & Diagnostics**:
  * Configure TTL expiration policies (`manageTtlPolicy`, `setTtlPolicy`) with production type-to-confirm shields, workspace `firestore.indexes.json` sync, `⏳ TTL` (`⚠️ Expired — Pending GC`) and `🚫 Unindexed` badges in Explorer & Collection Table headers, and an **Indexes & Time-to-Live (TTL) Policies** summary card in Database Configuration.
  * **Document Index Entry & 1,500-Byte Diagnostics**: Estimates per-document index entries against Firestore's `40,000` limit and highlights UTF-8 strings >1,500 bytes in the Document Size status bar tooltip.
- **Query Explain (`EXPLAIN ANALYZE`) & Collection Table Enhancements**:
  * Added **Query Explain (`⚡ Explain`)** in Collection Table for standard, `Order By`, and Vector kNN queries, displaying indexes used, entries scanned vs. docs returned, and execution time.
  * Added `Order By` sorting and upgraded **Query Bookmarks** (`matchMode`, `orderByField`, `orderByDir`), plus a `🗂️ Indexes & TTL ↗` shortcut pre-filtered to the active collection.
- **Explorer Tree Grouping & Live Polling**:
  * Grouped composite indexes under `IndexCollectionGroupItem` when a database has ≥15 indexes, with context menu actions, 10s background `CREATING` polling, and parallel field-override cache warming.

### Changed & Fixed
- **REST & Field Discovery Hardening**: URL-encoded `projectId`, `databaseId`, and `collectionGroup` in Firestore Admin REST URLs, normalized implicit `__name__` fields, and added `collectionGroup` + nested map dot-path sampling fallback in `pickFieldPath`.

## [1.22.1] - 2026-11-23

### Added
- **Auth Profile Collection & Deep Cascade Deletion**:
  * Configurable `ketrik-firestore-studio.authProfileCollection` setting and per-connection override (`authProfileCollection`) with bounded `uid`-field fallback lookup (`inspectProfile`).
  * **Bulk Auth User Deletion (`auth.deleteUsers()`)**: Sticky multi-select checkboxes and batch toolbar in Auth Users Table, plus Explorer multi-select support.
  * **"Delete Profile Doc Only" & Reverse Cleanup Prompt**: Keep Firebase Auth accounts when deleting only their profile (+ nested subcollections), and prompt to delete the matching Auth user after deleting a profile document in Explorer or Document Table.
  * **Named-Database Scope Warning**: Explicit project-wide impact warning when deleting Auth users from secondary/named Firestore database connections.
  * **Paginated User Picker**: Added `nextPageToken` pagination (`Load next 100 users...`) and direct Email/UID lookup (`findUserByEmailOrUid`) to `pickAuthUser`.
- **Production Safety & Confirmation Friction**:
  * **Type-to-Confirm Protection (`ketrik-firestore-studio.requireProductionTypeToConfirm`)**: Requires typing the target name or confirmation token before destructive deletions on `production` connections, with `🔴 [PRODUCTION]` / `🟡 [STAGING]` confirmation banners.
- **Explorer Multi-Select Delete & Field/Collection UX**:
  * Enabled `canSelectMany: true` on Explorer Tree for batch deleting multi-selected Documents and Auth Users (via keyboard or right-click context menu).
  * Virtual Document `Delete Document` action in `editor/title` with field-tab notice when invoked from a sub-field tab.
  * Multi-select Array element deletion in `deleteMultipleFieldsCommand` alongside Map properties and root fields (always backed by fresh snapshots).
  * Pre-flight document `count()` estimates, live deleted-count progress reporting, and bounded subcollection Cloud Storage URL sampling during deep deletes.
- **Read-Only & Environment Shields**: Live `isReadOnly` and `environment` badges plus disabled mutation controls in Auth Users Table, Document Table, and Field Table.

### Changed & Fixed
- **Safe Auth Deletion Ordering**: `deleteUserAndProfile()` deletes the Auth user first so partial failures never orphan live Auth accounts without profiles, and deep-deletes nested profile subcollections recursively via `BulkWriter`.
- **Context Menu Safety**: Removed destructive `inline` hover delete buttons (`deleteAuthUser`, `deleteField`, `deleteArrayItem`) and isolated `deleteAuthUser` in `9_danger`.
- **Batch Resilience & Cross-View Live Sync**: Switched Collection Table `promptBatchUpdate` and `promptBatchDelete` to `BulkWriter` for per-document error isolation, targeted parent Explorer refreshes, synced open Collection Tables on external deletes, cleared stale `DocumentClipboard` / `DocumentCompareService` targets on deletion, and consolidated `ensureWritable` guards.

### Optimized
- **Webview & Event Coalescing**: Suppressed self-triggered delete sync during batch deletes, coalesced external delete events (80ms debounce), and deduplicated `connectionState` IPC broadcasts across webviews.
- **Memory Footprint**: Extracted Cloud Storage URL strings immediately during subcollection and batch sampling (`collectSubcollectionStorageSample`, `deleteMultipleDocumentsCommand`) instead of retaining full Firestore document payloads in memory.

## [1.21.0] - 2026-11-14

### Added
- **Bulk Field Transformer**: Transform and normalize fields across multiple documents in a collection.
- **Schema Auto-Fix**: Automated schema repair suggestions and fixes in the Schema Analyzer.
- **Read-Only Shield**: Protection against unintended writes on read-only connections.
- **Environment Badges**: Visual environment indicators for connections.

### Changed
- **CI/CD**: Configured VS Code Marketplace Trusted Publishing (OIDC) in `.github/workflows/release.yml`.

## [1.20.0] - 2026-11-13

### Added
- **Database Configuration & PITR Management Webview (`ketrik-firestore-studio.openDatabaseConfiguration`)**:
  * Dedicated interactive configuration inspector accessible from Connection context menus (`$(gear) Database Configuration & PITR Settings...`) and table toolbars.
  * **1-Click Point-in-Time Recovery (PITR) Toggle**: Inspect PITR activation state, 7-day retention period, earliest recoverable timestamp (`earliestVersionTime`), and enable/disable PITR with live safety confirmation.
  * **Delete Protection Safeguard**: 1-click toggle (`DELETE_PROTECTION_ENABLED` / `DELETE_PROTECTION_DISABLED`) to shield production Firestore databases against accidental deletion.
  * **Concurrency Mode Control**: Switch seamlessly between **Optimistic** and **Pessimistic** locking concurrency control.
  * **Infrastructure Metadata**: Inspect GCP Region (`locationId`), Database Type (`FIRESTORE_NATIVE` vs `DATASTORE_MODE`), UID, CMEK KMS Key references, and creation/update timestamps.
  * **Local JSON & Emulator Introspection**: Inspect mock database file paths, disk sizes, active document counts, in-memory cache health, and emulator ports (Firestore, Auth, Storage).
- **Time-Travel Explorer Suite (`readTime`)**:
  * Dedicated Time-Travel command (`ketrik-firestore-studio.openTimeTravel`) on connections, collections, and documents.
  * Seamlessly inspect database state at any microsecond in the past 7 days using read-only Firestore snapshot transactions.
  * **Time-Travel Quick Presets & Custom Timestamp**: Quick jump buttons (*15 min ago*, *1 hr ago*, *6 hrs ago*, *24 hrs ago*, *3 days ago*, *7 days ago*) or interactive timestamp picker with microsecond precision.
  * **Read-Only Safety Guard**: Visual gold/amber historical status banner preventing unintended mutations while browsing past snapshots.
- **Side-by-Side Historical Diff Viewer (`ketrik-firestore-studio.compareDocumentWithLive`)**:
  * 1-Click native side-by-side diff comparing the historical document snapshot at `readTime` against current live database state.
  * Color-coded JSON highlighting additions, modifications, and deletions.
- **1-Click Document Restore & Rollback (`ketrik-firestore-studio.restoreDocumentFromHistory`)**:
  * Atomically revert live documents back to any historical snapshot.
  * Recover deleted documents: automatically detects deleted documents in live state when browsing historical snapshots with 1-click **Restore Deleted Document**.

## [1.19.2] - 2026-11-06

### Optimized & Performance
- **Zero-Allocation Search Substrate**: Replaced client-side stringified JSON filtering in table webviews with recursive tree matcher, eliminating GC pressure and input latency.
- **Explorer Tree Subfield Caching**: Added targeted caching for nested Map items with granular branch invalidation on document mutations.
- **$O(1)$ Tabgroup Evaluation**: Optimized virtual file system batch invalidation to pre-collect open editor tabs once.
- **Live Reactive Table Sync**: Subscribed Document & Field Table webviews to virtual file system events with debounced live reload.
- **Resource Lifecycle Management**: Implemented disposable lifecycle for SecretManagerService and RAF-debounced graph canvas wheel zooming.

### Fixed & Improved
- **In-Cell Typing Preservation**: Preserved string types (`"true"`, `"false"`, `"null"`, numeric strings) across all table cell editors without unintended type coercion.
- **macOS Root Save Fix (`EROFS`)**: Centralized `getDefaultExportUri` across export dialogs to anchor saves to workspace folders instead of root `/`.
- **Local JSON Full Parity**: Added Local JSON support to collection table (`createDoc`, `jumpToId`, `openFieldAsTable`, `countCollection`, `estimateQueryCost`, `calculateAggregates`, batch updates/deletes).
- **Subcollection Path Safety**: Fixed subcollection path truncation in document & collection commands.
- **Array Index Protection**: Protected nested array indices from map conversion during field table updates.
- **Document Deletion Lifecycle**: Emitted `FileChangeType.Deleted` on document deletes so open virtual tabs close cleanly.
- **CostService Accounting**: Added operation tracking across batch replications, document pastes, and synthetic generation.

## [1.19.1] - 2026-11-02

### Added
- **Interactive Document-as-Table Webview (`ketrik-firestore-studio.openDocumentAsTable`)**:
  * Open any Firestore or Local JSON document directly as an interactive webview table from the Explorer Tree (`inline@1` or context menu `1_open@2`), editor title bar (`$(table)` on virtual document tabs), or command palette with interactive connection & path pickers.
  * **Dual-View Substrate**:
    * **Vertical Property Sheet (Fields View)**: Inspect all fields in a structured key-type-value view with inline cell editing, field type badges, and atomic property deletion.
    * **Horizontal Record View**: Single-row spreadsheet layout matching collection grid column semantics.
  * **Direct Breadcrumb & Field Drill-Down**: 1-click navigation to parent collection table (`openCollectionAsTable`) and nested field tables (`openFieldAsTable`) for Maps and Arrays.
  * **Atomic Partial Updates**: Double-click cell editing writes partial updates via `FieldPath` without rewriting or downloading the entire document.

### Fixed & Improved
- **Field Table View Initial Data Hydration & SSR (`openFieldAsTable`)**:
  * Fixed empty table render race conditions on first open: pre-renders initial table header and rows server-side (`renderHeaderRowHtml`, `renderRowsHtml`) embedded directly in the webview HTML.
  * Added resilient stringified JSON parsing for string-encoded maps/arrays.
  * Added error banner reporting directly inside the webview when snapshot retrieval or JSON parsing encounters an error.
- **Resource & Memory Optimization**:
  * Replaced object iterations with indexed loops and reusable escaping utilities in table webview renderers.

## [1.19.0] - 2026-10-27

### Added
- **Google Secret Manager Suite & Dedicated Tree Explorer (`🔐 Google Secret Manager`)**:
  * Dedicated top-level Secret Manager tree item under each active GCP / Firebase connection.
  * Paged listing of all secrets (`projects/{projectId}/secrets`) with search, filter, and in-tree replication policy badges.
  * Expandable secret nodes to inspect and manage individual versions (`v1 [Enabled]`, `v2 [Disabled]`, `v3 [Destroyed]`).
  * Dedicated version lifecycle actions: Create Secret (`ketrik-firestore-studio.createSecret`), Add Version (`ketrik-firestore-studio.addSecretVersion`), Enable Version, Disable Version, and Destroy Version with enterprise confirmation.
- **Document Field Secret Linking & Smart Badging**:
  * Automatic detection of Google Secret Manager resource paths (`projects/.../secrets/...`) across Explorer Tree, Table View, and Virtual JSON editor.
  * Visual in-tree & in-table `🔐` secret badges with hover metadata (secret ID, version state).
  * 1-Click "Link Field to Google Secret..." (`ketrik-firestore-studio.linkFieldToSecret`): interactive picker to link any document field to an existing secret.
  * 1-Click "Migrate Field to Secret Manager (Extract & Mask)" (`ketrik-firestore-studio.migrateFieldToSecret`): safely exports sensitive plaintext fields (API keys, connection strings) to Secret Manager and atomically replaces them with secure resource links.
- **In-Place Ephemeral Secret Reveal & Secure Clipboard**:
  * Inline `$(eye) Reveal Secret Value` (`ketrik-firestore-studio.revealFieldSecretPayload`): inspect decrypted payloads in a safe, ephemeral masked modal without writing to disk or Firestore document.
  * 1-Click payload copy with optional automated 15-second clipboard wipe timer.
- **Zero-Plaintext Connection Credentials & VS Code SecretStorage**:
  * Native integration with VS Code encrypted OS Keychain (`vscode.SecretStorage` / `useSecretStorage: true`) to store service account credentials securely without saving tokens into `.vscode/settings.json`.
  * Support for dynamic service account credential resolution directly from Google Secret Manager (`secretUri: "projects/.../secrets/..."`).
- **Single Document Cross-Instance Replication (`ketrik-firestore-studio.copyDocumentToInstance`)**:
  * 1-click replication of an individual document from one Firestore / Local JSON instance to another with optional deep subcollection traversal and merge/overwrite options.

## [1.18.0] - 2026-10-25

### Added
- **Deterministic AI Scratchpads (`ketrik-firestore-studio.openAiScratchpad`)**:
  * 1-click zero-prompt scratchpad generation under `.firestore/<connectionId>/<collectionPath>/<docId>/[<fieldPath>.json]`.
  * Eliminates manual directory creation, file picking dialogs, and document ID collisions across different collections.
  * Automatically binds origin metadata in `.firestore/snapshots.json` and ensures `.firestore/` is gitignored.
- **Field-Level Isolation (Token Optimization for 1MB Documents)**:
  * Extract and isolate a single document field (e.g. `config.groups` or `sidebar_finance`) into its own scratchpad file.
  * Reduces AI LLM token consumption by up to 99.8% (e.g. 2 KB instead of 1 MB / ~250k tokens).
  * On save, pushes atomic partial updates via Firestore `FieldPath(...segments)` without re-uploading or risking the rest of the document.
- **Unpack Monolithic Document Fields (`ketrik-firestore-studio.unpackDocumentFields`)**:
  * 1-click unpack of all top-level keys in a document into individual modular files (`header.json`, `sidebar.json`, `metadata.json`), each independently tracked and auto-synced.
- **Dual-Mode Document Architecture (`ketrik-firestore-studio.openMode`)**:
  * `"virtual"` (default): 100% in-memory virtual tabs (`ketrik-firestore-studio://`) with zero files written to disk.
  * `"workspace"`: Directly opens `.firestore/...` scratchpad files on tree clicks for seamless 0-click AI assistant editing.
- **Live Automatic Synchronization (`ketrik-firestore-studio.autoSyncLocalSnapshots`)**:
  * When enabled, saving any tracked snapshot or scratchpad file immediately pushes changes back to Firestore or Local JSON.
- **Privacy & Scratchpad Cleanup (`ketrik-firestore-studio.cleanScratchpads`)**:
  * 1-click command to recursively delete `.firestore/` and clear all bindings.
- **Interactive Collection Filter on Tree (`ketrik-firestore-studio.filterCollection`)**:
  * Filter any collection directly on the Explorer Tree by Doc ID prefix, substring, or content without having to open and scroll through all items.
  * Dedicated inline filter action (`$(filter)`), active badge indicator (`[🔍 "filter"]`), context menu action, and 1-click filter clearing (`$(clear-all)`).
  * Empty state guidance with direct action to reset the filter.
- **Expandable Array Tree Items & In-Place Item Mutations**:
  * Arrays on the Explorer Tree are now collapsible and expandable into indexed individual elements (`[0]`, `[1]`, etc.).
  * Edit single array items directly from the tree (primitives via type-validated input prompts, maps/arrays via inline editor/JSON prompt).
  * Dedicated inline and context menu actions: Edit Array Item (`$(edit)`), Duplicate Array Item (`$(copy)`), Add Item to Array (`$(add)`), and Delete Array Item (`$(trash)`).
  * Atomic Firestore array mutation preserving index ordering across both Cloud Firestore and Local JSON.
- **Tree Context Menu Overhaul & Logical Grouping Tiers**:
  * Complete restructuring of Explorer Tree context menus across Connections, Collections, Documents, Fields, and Array Items into logical, beautifully separated tiers (`1_open`, `2_ai`, `3_edit`, `4_clipboard`, `5_tools`, `6_sync`, `7_refresh`, `9_danger`).
  * Replaces cluttered, unordered menus with clean separators and predictable action placements.
- **Field Table View Data Hydration & Sanitization (`openFieldAsTable`)**:
  * Fixed empty view ("0 items") when opening arrays or maps as tables: embedded initial data directly into webview HTML (`window.__INITIAL_DATA__`) to eliminate `postMessage` race conditions.
  * Added deep serialization and sanitization (`sanitizeFirestoreValue`) preventing complex/circular Firestore SDK objects and timestamps from breaking webview structured cloning.
  * Fixed nested dot-path resolution (e.g. `config.groups`) when opening field tables from the collection grid.
- **Side-by-Side Diffing, Push & Pull Suite**:
  * Dedicated toolbar and context menu actions for tracked files: `$(diff) Compare with Firestore`, `$(cloud-upload) Push to Firestore`, `$(cloud-download) Pull Latest from Firestore`.

### Optimized & Hardened
- **Zero-Allocation Traversals & Sizing Loops**:
  * Replaced `Object.keys()` and `Object.entries()` allocations with zero-allocation `for..in` loops and `hasOwnProperty` across document sizing (`calculateValueSize`), field items, table filtering (`filterObjects`), and schema analysis (`extractDocumentFieldEntries`).
  * Converted `tableUtils.filterObjects` excluded keys check to an $O(1)$ `Set` with early exit on primitive matches, eliminating tens of thousands of tuple allocations during search keystrokes.
- **Shared Timestamp Revival & Bulk Operations**:
  * Unified and exported `reviveTimestamps()` in `timestampUtils.ts` with zero intermediate array allocations, reducing heap pressure during large collection copies, local syncs, and virtual file saves.
- **Rules AST Parser & Cache Bounds**:
  * Precompiled helper function replacement regexes in `RulesParser.ts` to avoid constructing dynamic `RegExp` objects inside rule evaluation loops.
  * Bounded `RulesParser._accessCache` to 500 entries with LRU eviction to prevent unbounded memory growth on large subcollection graphs.
  * Automated cleanup of rules parsers and virtual rules on connection deletion.
- **Resource Disposal & Memory Leak Prevention**:
  * Added `OverviewService` connection listener disposal and bound `overviewService` to extension context subscriptions.
  * Canceled pending TTL timers in `DocumentFileSystemProvider` on document invalidations, updates, and provider disposal.
  * Replaced module-level text document close listener leak in `TimestampEditorDecorations.ts` with a disposable subscription registered on extension activate.
  * Cached `.gitignore` validation in `SnapshotSyncService` to eliminate redundant synchronous disk I/O on every save.
  * Streamlined collection search filtering in `ExplorerDataProvider` with early-exit recursive term matching (`matchesSearchTerm`), avoiding full-document `JSON.stringify` allocations.

## [1.17.0] - 2026-10-23

### Added
- **Multi-Collection Batch Replication Suite (`ketrik-firestore-studio.copyMultipleCollections`)**:
  * Checkbox multi-select checklist (`canPickMany: true`) to replicate multiple collections simultaneously across Firestore connections or local JSON instances.
  * Deep recursive subcollection copying with clean cross-substrate translation across Cloud Firestore, Local Emulators, and Local JSON stores.
  * Smart naming rules (Keep Identical, Prefix, Suffix) with collision prevention to guard against accidental self-overwrites.
  * Safety-chunked `WriteBatch` operations (400 docs/batch) with live progress reporting and cancellation handling.
- **Bulk & Single Collection Permanent Deletion (`deleteMultipleCollections` & `deleteCollection`)**:
  * Checkbox multi-select to delete multiple collections atomically with explicit warning modals.
  * Single-collection deep delete (`$(trash)`) available from Explorer Tree context menus.
  * Automatic cache invalidation (`invalidateAndNotifyCollectionDeleted`) and targeted tree node refresh.

### Fixed & Improved
- **Nested Document Field Virtual File System & Editor (`ketrik-firestore-studio.openFieldInEditor`)**:
  * Fixed virtual file URI resolution for nested Map properties (e.g. `sidebar_finance.options`): now correctly maps to `ketrik-firestore-studio://<conn>/<docPath>/<fieldPath>.json` instead of wrongly truncating to the leaf field name.
  * `DocumentFileSystemProvider` now properly parses dot-delimited field paths and resolves nested object hierarchies in both live Firestore and Local JSON modes without throwing `FileNotFound`.
  * Auto-dispatches `FileChangeType.Changed` events to open sub-field virtual JSON editor tabs when the parent document changes, ensuring open field tabs live-reload immediately.
  * Added URI fragment (`#fieldPath`) parsing support in virtual file system provider.
- **Hierarchical Tree Reveal for Nested Fields (`ExplorerDataProvider.revealDocument`)**:
  * Dot-notation path splitting (`targetSegments`) and iterative recursive traversal down nested Map structures.
  * Automatically expands and registers parent branches (`_expandedFieldIds`) so selecting or switching to nested field tabs expands and highlights the targeted field directly in the Explorer Tree.
- **Atomic Field Mutations Across All Contexts**:
  * Updated `tombstoneCommands`, `migrationCommands` (`explodeField`), and `documentCommands` (`pasteDocument`) to use `new FieldPath(...segments)` and `LocalJsonService` dot paths, ensuring safe atomic operations on deeply nested fields without key collisions.
- **Studio Overview & Analytics CPU/Memory Optimization**:
  * Added bounded LRU caching to `OverviewService` and `TrafficMetricsProvider` to eliminate memory retention during continuous polling.
  * Correct unref and disposal of background interval timers upon dashboard webview closure.

## [1.16.0] - 2026-10-22

### Added & Improved
- **Unified Studio Overview & Insights Dashboard (`ketrik-firestore-studio.openOverviewDashboard`)**:
  * **Summary KPI Cards**: Top-level overview displaying Root Collections count, sampled documents, today's total operation volume, and Auth user statistics.
  * **Database & Collection Breakdown**:
    * Low-cost server-side `count()` aggregations across root collections (1 read per 1,000 index entries) with in-memory caching (60s TTL).
    * Top 5 largest collections by document volume with 1-click **"↗ Open Table"** jump to `openCollectionAsTable`.
    * **Storage Footprint Gauge**: Projected database storage size calculated from UTF-8 byte serialization rules with percentage of 1.0 GiB Spark Free Tier allowance.
    * **Daily Quota Burn Rate**: Real-time progress meters for Document Reads (vs. 50k), Document Writes (vs. 20k), and Document Deletes (vs. 20k) with dynamic green, amber, and red warning threshold styling.
  * **Network & Traffic Analytics Suite**:
    * **Throughput & Operations**: Interactive SVG multi-line time series charts showing 7-day reads, writes, and deletes with delegated hover tooltips.
    * **Bandwidth & Payload Size**: Sent bytes (egress) vs. received bytes (ingress) area charts tracking payload trends over time.
    * **Real-Time Client Connections**: Live tracker of active `onSnapshot` client streams (`firestore.googleapis.com/listen/realtime_connections_count`).
    * **Security Rule Traffic**: Visual ratio of allowed vs. denied security rules evaluations (`firestore.googleapis.com/rules/evaluation_count`).
    * **Multi-Tier Fallback**: Automatically pulls from Google Cloud Monitoring API, Local Firebase Emulator telemetry, or active Studio session accounting with zero disruption.
  * **Firebase Auth & Growth Insights**:
    * Account breakdown meters: Active vs. disabled users, verified email percentage, and 7-day active sign-in velocity.
    * Provider distribution breakdown (Email/Password, Google, Apple, Anonymous, Phone).
  * **Export & Sharing**:
    * 1-click export of complete overview and traffic audit to formatted **Markdown** or raw **JSON**.
  * **Offline Local JSON Support**: Full database metric compatibility inspecting local collections, document counts, and projected byte sizes without requiring cloud credentials.

## [1.15.1] - 2026-10-20

### Added & Improved
- **Field Table In-Place Spreadsheet Cell Editing (`openFieldAsTable`)**:
  * Double-click or press `Enter`/`F2` on any scalar cell (string, number, boolean, timestamp, null) in Map and Array tables to edit in place.
  * Type-safe inputs with boolean dropdowns, numeric validation, and optimistic `.flash-update` styling.
  * Atomic Firestore writes via `FieldPath(...segments, rowId, field)` for Maps and in-memory element updates for Arrays with live `invalidateAndNotify` cache syncing.
- **Field Table Entry Addition (`➕ Add Entry`)**:
  * Dedicated toolbar action in Map and Array table views to add new properties or elements.
  * Full interactive type picker (String, Number, Boolean, Timestamp, Object, Array, Custom JSON) with validation.
- **Field Table Row Deletion (`🗑️ Delete Entry`)**:
  * Per-row action button (`🗑️`) with confirmation dialog.
  * Atomically deletes Map keys via `FieldValue.delete()` or splices Array elements by index.
- **Duplicate Field Command (`ketrik-firestore-studio.duplicateField`)**:
  * Clone any document field or nested property directly from the Explorer Tree context menu.
  * Key collision checks, custom name prompt, and atomic write-back via `new FieldPath(...targetSegments)`.

## [1.15.0] - 2026-10-20

### Added & Improved
- **Recursive Expandable Map Field Nodes in Explorer Tree**:
  * First-class collapsible tree items (`vscode.TreeItemCollapsibleState.Collapsed`) for Map fields with properties (`{ n keys }`).
  * Zero-quota reads: expanding Map fields browses child properties recursively in memory from the cached document snapshot without extra Firestore read billing.
  * Two-phase interaction: single-click expands the map branch; clicking an already expanded map opens the virtual JSON editor tab.
  * Parent hierarchy navigation and tree reveal support back to parent maps or documents.
- **Context-Aware "Add Nested Property..." on Map Fields (`ketrik-firestore-studio.addNestedProperty`)**:
  * Dedicated nested property creation command and inline `$(add)` quick action icon on Map tree rows.
  * Prompts for new property name with input validation and full type picker (String, Number, Boolean, Timestamp, GeoPoint, Map, Array, Custom JSON).
  * Atomic Firestore writes via `docRef.update(new FieldPath(...segments), value)` without touching sibling map keys.
- **Scoped "Delete Multiple Properties..." for Maps (`ketrik-firestore-studio.deleteMultipleFields`)**:
  * Scoped QuickPick checklist displaying only the properties inside the selected map.
  * Safe Mode warning and modal confirmation when system envelope (`_`) or protocol (`__`) keys are selected.
  * Atomic multi-key deletions using `FieldValue.delete()` across all selected nested paths.
- **Field Clipboard Parity ("Copy as JSON" & Nested Dotted Paths)**:
  * Added **"Copy as JSON"** (`ketrik-firestore-studio.copyFieldJson`) to copy clean formatted JSON for any field value.
  * Enhanced **"Copy Path"** (`ketrik-firestore-studio.copyPath`) to copy complete dot-delimited paths for nested fields (e.g. `users/123/address.street`) and enabled across all field item types.
- **Arbitrary Dot-Delimited Path Support in Virtual File System & Local JSON**:
  * Enhanced `DocumentFileSystemProvider` (`getNestedFieldValue`): `stat`, `readFile`, baseline hash conflict detection, and `writeFile` now resolve and mutate arbitrarily nested property paths via `new FieldPath(...segments)`.
  * Enhanced `LocalJsonService` to support deep dotted path traversal and atomic mutations for offline JSON connections.

---

> For historical release notes prior to v1.15.0 (v1.0.0 through v1.14.0), please refer to git release tags and [GitHub Releases](https://github.com/ketrik/ketrik-firestore-studio/releases).

