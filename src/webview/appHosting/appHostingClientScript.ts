export function getAppHostingClientScript(): string {
  return `
    (function () {
      const vscode = acquireVsCodeApi();

      const state = {
        backends: [],
        localConfigs: [],
        permissionError: null,
        isReadOnly: false,
        environment: undefined,
        projectId: "",
        viewMode: "fleet",
        activeBackendId: null,
        activeTab: "overview",
        detailsByBackend: {},
        logsByBackend: {},
        tailState: { listening: false, paused: false, rateLimitUntilMs: 0 },
        editableEnvRows: [],
        initialEnvKeys: new Set(),
      };

      function el(id) {
        return document.getElementById(id);
      }

      function esc(val) {
        return String(val ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }

      function formatTime(iso) {
        if (!iso) return "—";
        try {
          const d = new Date(iso);
          if (isNaN(d.getTime())) return String(iso);
          return d.toLocaleString();
        } catch {
          return String(iso);
        }
      }

      function statePillClass(s) {
        const up = String(s || "").toUpperCase();
        if (up === "SUCCEEDED" || up === "READY" || up === "BUILT" || up === "HOST_ACTIVE" || up === "CERT_ACTIVE" || up === "OWNERSHIP_ACTIVE" || up === "ACTIVE") {
          return "state-ok";
        }
        if (up === "FAILED" || up === "CANCELLED" || up === "HOST_UNHOSTED" || up === "CERT_EXPIRED") {
          return "state-err";
        }
        if (up === "BUILDING" || up === "DEPLOYING" || up === "PROGRESSING" || up === "PENDING_BUILD" || up === "QUEUED" || up.includes("PENDING")) {
          return "state-warn";
        }
        return "state-neutral";
      }

      function getActiveBackend() {
        if (!state.activeBackendId) return null;
        return state.backends.find((b) => b.backendId === state.activeBackendId) || null;
      }

      function renderEnvAndReadOnlyBadges() {
        const envText = state.environment ? String(state.environment).toUpperCase() : "";
        const envClass =
          state.environment === "production"
            ? "state-err"
            : state.environment === "staging"
              ? "state-warn"
              : "state-neutral";

        for (const id of ["envBadge", "focusEnvBadge"]) {
          const node = el(id);
          if (!node) continue;
          if (envText) {
            node.textContent = envText;
            node.className = "badge state-pill " + envClass;
            node.style.display = "inline-flex";
          } else {
            node.style.display = "none";
          }
        }
        for (const id of ["readOnlyBadge", "focusReadOnlyBadge"]) {
          const node = el(id);
          if (node) {
            node.style.display = state.isReadOnly ? "inline-flex" : "none";
          }
        }
      }

      function renderPermissionBanner() {
        const banner = el("permBanner");
        if (!state.permissionError) {
          banner.classList.remove("visible");
          return;
        }
        banner.classList.add("visible");
        el("permMessage").textContent = state.permissionError.message || "Permission or API activation required";
        const cmd = state.permissionError.gcloudCommand || "";
        el("permGcloud").textContent = cmd;
        el("permGcloud").style.display = cmd ? "block" : "none";
        el("btnCopyPermCmd").style.display = cmd ? "inline-block" : "none";
      }

      function renderYamlBanner() {
        const banner = el("yamlBanner");
        if (!state.localConfigs || state.localConfigs.length === 0) {
          banner.classList.remove("visible");
          return;
        }
        banner.classList.add("visible");
        el("yamlBannerText").textContent =
          "Detected " + state.localConfigs.length + " local apphosting*.yaml configuration file(s):";
        el("yamlBannerLinks").innerHTML = state.localConfigs
          .map(
            (cfg) =>
              '<button class="btn-xs secondary yaml-open-btn" data-path="' +
              esc(cfg.filePath) +
              '">📄 ' +
              esc(cfg.fileName) +
              "</button>"
          )
          .join("");
        el("yamlBannerLinks")
          .querySelectorAll(".yaml-open-btn")
          .forEach((btn) => {
            btn.addEventListener("click", () => {
              vscode.postMessage({ command: "openYaml", filePath: btn.getAttribute("data-path") });
            });
          });
      }

      function renderFleet() {
        renderPermissionBanner();
        renderYamlBanner();
        renderEnvAndReadOnlyBadges();

        const backends = state.backends || [];
        el("kpiBackends").textContent = String(backends.length);
        let live = 0;
        let building = 0;
        let failed = 0;
        const regions = new Set();

        for (const b of backends) {
          if (b.location) regions.add(b.location);
          const st = b.latestRollout?.state || "";
          if (st === "SUCCEEDED") live++;
          else if (st === "FAILED") failed++;
          else if (st === "PROGRESSING" || st === "PENDING_BUILD" || st === "QUEUED") building++;
        }
        el("kpiLive").textContent = String(live);
        el("kpiBuilding").textContent = String(building);
        el("kpiFailed").textContent = String(failed);
        el("kpiYamlCount").textContent = String((state.localConfigs || []).length);

        const regionSel = el("fleetRegionFilter");
        const prevRegion = regionSel.value;
        regionSel.innerHTML =
          '<option value="">All Regions</option>' +
          Array.from(regions)
            .sort()
            .map((r) => '<option value="' + esc(r) + '">' + esc(r) + "</option>")
            .join("");
        if (regions.has(prevRegion)) regionSel.value = prevRegion;

        const q = (el("fleetSearch").value || "").trim().toLowerCase();
        const regionFilter = regionSel.value;

        const filtered = backends.filter((b) => {
          if (regionFilter && b.location !== regionFilter) return false;
          if (!q) return true;
          const hay = [
            b.backendId,
            b.location,
            b.uri,
            b.environment,
            b.codebase?.repository,
            b.runServiceId,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        });

        const tbody = el("fleetTableBody");
        if (filtered.length === 0) {
          tbody.innerHTML =
            '<tr><td colspan="7" class="empty-state">' +
            (backends.length === 0
              ? "No Firebase App Hosting backends found in this project."
              : "No backends match your current filter.") +
            "</td></tr>";
          return;
        }

        tbody.innerHTML = filtered
          .map((b) => {
            const st = b.latestRollout?.state || "NONE";
            const liveUrl = b.uri ? "https://" + b.uri.replace(/^https?:\\/\\//i, "") : "";
            const repo = b.codebase?.repository
              ? b.codebase.repository.split("/").slice(-2).join("/")
              : "—";
            return (
              '<tr data-backend="' +
              esc(b.backendId) +
              '" style="cursor:pointer;">' +
              '<td><strong>' +
              esc(b.backendId) +
              "</strong>" +
              (b.environment ? '<div class="muted" style="font-size:0.8em;">' + esc(b.environment) + "</div>" : "") +
              "</td>" +
              '<td class="mono">' +
              esc(b.location) +
              "</td>" +
              '<td><span class="state-pill ' +
              statePillClass(st) +
              '">' +
              esc(st) +
              "</span></td>" +
              "<td>" +
              (liveUrl
                ? '<button class="link-btn fleet-url-btn" data-url="' +
                  esc(liveUrl) +
                  '">' +
                  esc(liveUrl) +
                  "</button>"
                : '<span class="muted">—</span>') +
              "</td>" +
              '<td class="mono" style="font-size:0.85em;">' +
              esc(repo) +
              (b.codebase?.rootDirectory ? '<div class="muted">/' + esc(b.codebase.rootDirectory) + "</div>" : "") +
              "</td>" +
              '<td class="mono" style="font-size:0.85em;">' +
              esc(b.runServiceId || "—") +
              "</td>" +
              '<td style="white-space:nowrap;">' +
              '<button class="btn-xs fleet-inspect-btn" data-backend="' +
              esc(b.backendId) +
              '">Inspect</button> ' +
              (b.localYamlPath
                ? '<button class="btn-xs secondary fleet-yaml-btn" data-path="' +
                  esc(b.localYamlPath) +
                  '" title="Open apphosting.yaml">📄</button>'
                : "") +
              "</td>" +
              "</tr>"
            );
          })
          .join("");

        tbody.querySelectorAll("tr[data-backend]").forEach((row) => {
          row.addEventListener("click", (e) => {
            if (e.target.closest("button")) return;
            openFocus(row.getAttribute("data-backend"));
          });
        });
        tbody.querySelectorAll(".fleet-inspect-btn").forEach((btn) => {
          btn.addEventListener("click", () => openFocus(btn.getAttribute("data-backend")));
        });
        tbody.querySelectorAll(".fleet-url-btn").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            vscode.postMessage({ command: "openUrl", url: btn.getAttribute("data-url") });
          });
        });
        tbody.querySelectorAll(".fleet-yaml-btn").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            vscode.postMessage({ command: "openYaml", filePath: btn.getAttribute("data-path") });
          });
        });
      }

      function setViewMode(mode) {
        state.viewMode = mode;
        document.body.classList.toggle("mode-fleet", mode === "fleet");
        document.body.classList.toggle("mode-focus", mode === "focus");
      }

      function setActiveTab(tab) {
        state.activeTab = tab;
        document.querySelectorAll(".tab-btn").forEach((btn) => {
          btn.classList.toggle("active", btn.getAttribute("data-tab") === tab);
        });
        document.querySelectorAll(".tab-panel").forEach((panel) => {
          panel.classList.toggle("active", panel.id === "tab-" + tab);
        });
      }

      function openFocus(backendId, tab) {
        if (!backendId) return;
        state.activeBackendId = backendId;
        setViewMode("focus");
        if (tab) setActiveTab(tab);
        renderFocusHeader();
        renderActiveBackendDetails();
        vscode.postMessage({ command: "selectBackend", backendId });
      }

      function renderFocusHeader() {
        const b = getActiveBackend();
        el("focusTotalCount").textContent = String(state.backends.length);
        const switcher = el("focusBackendSwitcher");
        switcher.innerHTML = state.backends
          .map(
            (item) =>
              '<option value="' +
              esc(item.backendId) +
              '">' +
              esc(item.backendId) +
              " (" +
              esc(item.location) +
              ")</option>"
          )
          .join("");
        if (b) {
          switcher.value = b.backendId;
          el("focusRegionBadge").textContent = b.location;
          const st = b.latestRollout?.state || "UNKNOWN";
          el("focusStateBadge").textContent = st;
          el("focusStateBadge").className = "state-pill " + statePillClass(st);
          el("btnFocusOpenUrl").style.display = b.uri ? "inline-block" : "none";
          el("btnFocusOpenYaml").style.display = b.localYamlPath ? "inline-block" : "none";
        }
        renderEnvAndReadOnlyBadges();
      }

      function renderActiveBackendDetails() {
        const b = getActiveBackend();
        if (!b) return;
        const details = state.detailsByBackend[b.backendId];

        // Overview tab
        el("overviewUpdated").textContent = b.updateTime ? "Updated " + formatTime(b.updateTime) : "";
        const liveUrl = b.uri ? "https://" + b.uri.replace(/^https?:\\/\\//i, "") : "—";
        const props = [
          ["Backend ID", b.backendId],
          ["Region", b.location],
          ["Live URL", liveUrl],
          ["Serving Locality", b.servingLocality || "—"],
          ["Environment", b.environment || "—"],
          ["Web App ID", b.appId || "—"],
          ["Repository", b.codebase?.repository || "—"],
          ["Root Directory", b.codebase?.rootDirectory || "/"],
          ["Service Account", b.serviceAccount || "—"],
          ["Cloud Run Service", b.runServiceId || "—"],
          ["Local Config", b.localYamlPath || "None matched"],
        ];
        el("overviewProps").innerHTML = props
          .map(
            ([k, v]) =>
              '<div class="prop-item"><span class="prop-key">' +
              esc(k) +
              '</span><span class="prop-val">' +
              esc(v) +
              "</span></div>"
          )
          .join("");

        if (!details) {
          el("overviewTraffic").innerHTML = '<span class="muted">Loading traffic splits...</span>';
          el("overviewRunSpec").innerHTML = '<span class="muted">Loading Cloud Run spec...</span>';
          el("rolloutsWrap").innerHTML = "Loading rollouts...";
          el("buildsWrap").innerHTML = "Loading builds...";
          el("domainsWrap").innerHTML = "Loading domains...";
          el("metricsChartWrap").innerHTML = "Loading 24h Cloud Monitoring metrics...";
          return;
        }

        // Traffic
        const traffic = details.traffic;
        if (!traffic || (traffic.currentSplits.length === 0 && traffic.targetSplits.length === 0)) {
          el("overviewTraffic").innerHTML = '<span class="muted">No active traffic splits reported yet.</span>';
        } else {
          el("overviewTraffic").innerHTML = traffic.currentSplits
            .map((s) => {
              const buildShort = String(s.build || "").split("/").pop();
              return (
                '<div style="display:flex; align-items:center; gap:10px; margin-bottom:6px;">' +
                '<span class="mono">' +
                esc(buildShort) +
                "</span>" +
                '<div style="flex:1; height:8px; background:rgba(128,128,128,0.2); border-radius:4px; overflow:hidden;">' +
                '<div style="width:' +
                Math.min(100, Math.max(0, Number(s.percent) || 0)) +
                '%; height:100%; background:#3fb950;"></div></div>' +
                '<span class="mono">' +
                esc(s.percent) +
                "%</span></div>"
              );
            })
            .join("");
        }

        // Run Spec
        const spec = details.runSpec;
        el("overviewRevision").textContent = spec?.latestReadyRevision ? "Revision: " + spec.latestReadyRevision : "";
        if (!spec) {
          el("overviewRunSpec").innerHTML = '<span class="muted">Cloud Run v2 service spec unavailable.</span>';
        } else {
          const specProps = [
            ["CPU", spec.cpu || "default"],
            ["Memory", spec.memory || "default"],
            ["Concurrency", spec.concurrency ?? "default"],
            ["Min Instances", spec.minInstances ?? 0],
            ["Max Instances", spec.maxInstances ?? "default"],
            ["Timeout", spec.timeout || "default"],
          ];
          el("overviewRunSpec").innerHTML = specProps
            .map(
              ([k, v]) =>
                '<div class="prop-item"><span class="prop-key">' +
                esc(k) +
                '</span><span class="prop-val">' +
                esc(v) +
                "</span></div>"
            )
            .join("");
        }

        renderRolloutsAndBuilds(b, details);
        renderDomains(details);
        renderMetrics(details.metricsResult);
        renderEnvTab(b, details);
      }

      function renderRolloutsAndBuilds(b, details) {
        const rollouts = details.rollouts || [];
        if (rollouts.length === 0) {
          el("rolloutsWrap").innerHTML = '<div class="muted">No rollouts found.</div>';
        } else {
          el("rolloutsWrap").innerHTML =
            "<table><thead><tr><th>Rollout ID</th><th>State</th><th>Build</th><th>Created</th><th>Error</th></tr></thead><tbody>" +
            rollouts
              .map((r) => {
                const bId = r.build ? r.build.split("/").pop() : "—";
                return (
                  "<tr>" +
                  '<td class="mono">' + esc(r.rolloutId) + "</td>" +
                  '<td><span class="state-pill ' + statePillClass(r.state) + '">' + esc(r.state) + "</span></td>" +
                  '<td class="mono">' + esc(bId) + "</td>" +
                  "<td>" + esc(formatTime(r.createTime)) + "</td>" +
                  '<td class="muted">' + esc(r.error?.message || "—") + "</td>" +
                  "</tr>"
                );
              })
              .join("") +
            "</tbody></table>";
        }

        const builds = details.builds || [];
        if (builds.length === 0) {
          el("buildsWrap").innerHTML = '<div class="muted">No builds found.</div>';
        } else {
          const activeBuilds = new Set(
            (details.traffic?.currentSplits || []).map((s) => s.build)
          );
          el("buildsWrap").innerHTML =
            "<table><thead><tr><th>Build ID</th><th>State</th><th>Commit / Branch</th><th>Created</th><th>Actions</th></tr></thead><tbody>" +
            builds
              .map((bld) => {
                const isServing = activeBuilds.has(bld.name);
                const commit = bld.source?.codebase?.commit ? bld.source.codebase.commit.slice(0, 7) : "";
                const branch = bld.source?.codebase?.branch || "";
                const msg = bld.source?.codebase?.commitMessage || "";
                const canRollback = (bld.state === "READY" || bld.state === "BUILT") && !isServing;
                return (
                  "<tr>" +
                  '<td class="mono">' +
                  esc(bld.buildId) +
                  (isServing ? ' <span class="state-pill state-ok">LIVE</span>' : "") +
                  "</td>" +
                  '<td><span class="state-pill ' + statePillClass(bld.state) + '">' + esc(bld.state) + "</span></td>" +
                  "<td>" +
                  (commit || branch
                    ? '<span class="mono">' + esc([branch, commit].filter(Boolean).join(" @ ")) + "</span>"
                    : "—") +
                  (msg ? '<div class="muted" style="font-size:0.82em; max-width:340px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(msg) + "</div>" : "") +
                  "</td>" +
                  "<td>" + esc(formatTime(bld.createTime)) + "</td>" +
                  '<td style="white-space:nowrap;">' +
                  '<button class="btn-xs secondary btn-build-logs" data-uri="' + esc(bld.buildLogsUri || "") + '" data-img="' + esc(bld.image || "") + '" data-id="' + esc(bld.buildId) + '">📜 Logs</button> ' +
                  (canRollback
                    ? '<button class="btn-xs btn-rollback" data-build="' + esc(bld.name) + '" data-id="' + esc(bld.buildId) + '">⏪ Rollback</button>'
                    : "") +
                  "</td>" +
                  "</tr>"
                );
              })
              .join("") +
            "</tbody></table>";

          el("buildsWrap")
            .querySelectorAll(".btn-build-logs")
            .forEach((btn) => {
              btn.addEventListener("click", () => {
                el("buildLogsCard").style.display = "block";
                el("buildLogsTitle").textContent = "Build Logs — " + btn.getAttribute("data-id");
                el("buildLogsConsole").innerHTML = '<div class="muted">Loading Cloud Build logs...</div>';
                vscode.postMessage({
                  command: "loadBuildLogs",
                  buildLogsUri: btn.getAttribute("data-uri"),
                  buildImage: btn.getAttribute("data-img"),
                });
              });
            });

          el("buildsWrap")
            .querySelectorAll(".btn-rollback")
            .forEach((btn) => {
              btn.addEventListener("click", () => {
                vscode.postMessage({
                  command: "rollbackToBuild",
                  backendId: b.backendId,
                  buildResourceName: btn.getAttribute("data-build"),
                  buildId: btn.getAttribute("data-id"),
                });
              });
            });
        }
      }

      function renderDomains(details) {
        const domains = details.domains || [];
        if (domains.length === 0) {
          el("domainsWrap").innerHTML = '<div class="muted">No domains attached.</div>';
          return;
        }
        el("domainsWrap").innerHTML =
          "<table><thead><tr><th>Domain</th><th>Type</th><th>Host State</th><th>SSL Cert State</th><th>Actions</th></tr></thead><tbody>" +
          domains
            .map((d) => {
              const hostState = d.customDomainStatus?.hostState || d.servingState || (d.disabled ? "DISABLED" : "ACTIVE");
              const certState = d.customDomainStatus?.certState || (d.type === "DEFAULT" ? "MANAGED_ACTIVE" : "—");
              const url = "https://" + d.domainId.replace(/^https?:\\/\\//i, "");
              return (
                "<tr>" +
                '<td class="mono"><strong>' + esc(d.domainId) + "</strong></td>" +
                "<td>" + esc(d.type) + "</td>" +
                '<td><span class="state-pill ' + statePillClass(hostState) + '">' + esc(hostState) + "</span></td>" +
                '<td><span class="state-pill ' + statePillClass(certState) + '">' + esc(certState) + "</span></td>" +
                '<td><button class="btn-xs secondary btn-domain-open" data-url="' + esc(url) + '">↗ Open</button></td>' +
                "</tr>"
              );
            })
            .join("") +
          "</tbody></table>";
        el("domainsWrap")
          .querySelectorAll(".btn-domain-open")
          .forEach((btn) => {
            btn.addEventListener("click", () => {
              vscode.postMessage({ command: "openUrl", url: btn.getAttribute("data-url") });
            });
          });
      }

      function renderMetrics(metricsResult) {
        const banner = el("metricsBanner");
        if (!metricsResult) {
          banner.classList.remove("visible");
          return;
        }
        if (metricsResult.status !== "ok") {
          banner.classList.add("visible");
          el("metricsErrMsg").textContent = metricsResult.errorMessage || "Unable to load Cloud Monitoring metrics";
          el("metricsGcloud").textContent = metricsResult.gcloudCommand || "";
          el("metricsGcloud").style.display = metricsResult.gcloudCommand ? "block" : "none";
          el("btnCopyMetricsCmd").style.display = metricsResult.gcloudCommand ? "inline-block" : "none";
          el("metricsKpis").innerHTML = "";
          el("metricsChartWrap").innerHTML = '<div class="muted">Metrics unavailable.</div>';
          return;
        }
        banner.classList.remove("visible");
        const m = metricsResult.metrics;
        if (!m) {
          el("metricsKpis").innerHTML = "";
          el("metricsChartWrap").innerHTML = '<div class="muted">No Cloud Monitoring data available.</div>';
          return;
        }

        el("metricsKpis").innerHTML =
          '<div class="kpi-card"><div class="kpi-label">24h Requests</div><div class="kpi-value">' + esc(m.requests24h.toLocaleString()) + "</div></div>" +
          '<div class="kpi-card"><div class="kpi-label">24h 5xx Errors</div><div class="kpi-value" style="color:' + (m.errors24h > 0 ? "#f85149" : "#3fb950") + ';">' + esc(m.errors24h.toLocaleString()) + "</div></div>" +
          '<div class="kpi-card"><div class="kpi-label">Error Rate</div><div class="kpi-value">' + esc(m.errorRate) + "%</div></div>" +
          '<div class="kpi-card"><div class="kpi-label">Latency p50 / p95</div><div class="kpi-value" style="font-size:1.1em;">' +
          esc((m.latencyP50Ms ?? "—") + " / " + (m.latencyP95Ms ?? "—") + " ms") +
          "</div></div>" +
          '<div class="kpi-card"><div class="kpi-label">Active Instances</div><div class="kpi-value">' + esc(m.activeInstances ?? "—") + "</div></div>";

        const reqs = m.hourlyRequests || [];
        const errs = m.hourlyErrors || [];
        const maxVal = Math.max(1, ...reqs);
        const w = 680;
        const h = 140;
        const barW = Math.floor((w - 20) / 24) - 4;
        const bars = reqs
          .map((val, i) => {
            const barH = Math.round((val / maxVal) * (h - 24));
            const errH = Math.round(((errs[i] || 0) / maxVal) * (h - 24));
            const x = 10 + i * (barW + 4);
            const y = h - 14 - barH;
            const ey = h - 14 - errH;
            return (
              '<rect x="' + x + '" y="' + y + '" width="' + barW + '" height="' + barH + '" rx="2" fill="#3794ff" opacity="0.75">' +
              "<title>Hour -" + (24 - i) + "h: " + val + " requests, " + (errs[i] || 0) + " 5xx errors</title></rect>" +
              (errH > 0
                ? '<rect x="' + x + '" y="' + ey + '" width="' + barW + '" height="' + errH + '" rx="2" fill="#f85149" opacity="0.9"></rect>'
                : "")
            );
          })
          .join("");

        el("metricsChartWrap").innerHTML =
          '<svg viewBox="0 0 ' + w + " " + h + '" width="100%" height="150" style="max-width:740px;">' +
          '<line x1="10" y1="' + (h - 14) + '" x2="' + (w - 10) + '" y2="' + (h - 14) + '" stroke="rgba(128,128,128,0.35)" stroke-width="1"/>' +
          bars +
          '<text x="10" y="' + (h - 2) + '" fill="currentColor" font-size="10" opacity="0.6">-24h</text>' +
          '<text x="' + (w - 32) + '" y="' + (h - 2) + '" fill="currentColor" font-size="10" opacity="0.6">Now</text>' +
          "</svg>";
      }

      function renderEnvTab(b, details) {
        const spec = details.runSpec;
        const envVars = spec?.envVars || [];
        const plain = envVars.filter((e) => !e.secretRef);
        const secrets = envVars.filter((e) => Boolean(e.secretRef));

        state.initialEnvKeys = new Set(plain.map((e) => e.name));
        state.editableEnvRows = plain.map((e) => ({ name: e.name, value: e.value || "", deleted: false }));
        renderEditableEnvRows();

        if (secrets.length === 0) {
          el("envSecretsWrap").innerHTML = '<div class="muted" style="font-size:0.86em;">No Secret Manager bindings attached to this Cloud Run service.</div>';
        } else {
          el("envSecretsWrap").innerHTML =
            '<div style="font-weight:600; margin-bottom:6px;">Secret Manager Bindings (Preserved Read-Only)</div>' +
            "<table><thead><tr><th>Variable</th><th>Secret Name</th><th>Version</th><th>Action</th></tr></thead><tbody>" +
            secrets
              .map(
                (s) =>
                  "<tr>" +
                  '<td class="mono">' + esc(s.name) + "</td>" +
                  '<td class="mono">' + esc(s.secretRef.secret) + "</td>" +
                  '<td class="mono">' + esc(s.secretRef.version) + "</td>" +
                  '<td><button class="btn-xs secondary btn-open-secret" data-secret="' + esc(s.secretRef.secret) + '">🔐 Open in Secret Manager</button></td>' +
                  "</tr>"
              )
              .join("") +
            "</tbody></table>";
          el("envSecretsWrap")
            .querySelectorAll(".btn-open-secret")
            .forEach((btn) => {
              btn.addEventListener("click", () => {
                vscode.postMessage({
                  command: "openSecretManager",
                  secretName: btn.getAttribute("data-secret"),
                });
              });
            });
        }

        const matchedYaml = (state.localConfigs || []).find((c) => c.filePath === b.localYamlPath);
        if (!matchedYaml) {
          el("envYamlCompareWrap").innerHTML = '<span class="muted">No matching apphosting*.yaml found in workspace.</span>';
        } else {
          const liveNames = new Set(envVars.map((e) => e.name));
          const rows = matchedYaml.env || [];
          el("envYamlCompareWrap").innerHTML =
            '<div style="margin-bottom:8px;">File: <button class="link-btn btn-open-yaml" data-path="' +
            esc(matchedYaml.filePath) +
            '">' +
            esc(matchedYaml.filePath) +
            "</button></div>" +
            (rows.length === 0
              ? '<div class="muted">No env entries defined in this YAML file.</div>'
              : "<table><thead><tr><th>Variable</th><th>Defined In YAML</th><th>Live Status</th></tr></thead><tbody>" +
                rows
                  .map((r) => {
                    const status = liveNames.has(r.variable) ? "Synced in Cloud Run" : "Pending / Build-Only";
                    const cls = liveNames.has(r.variable) ? "state-ok" : "state-warn";
                    return (
                      "<tr>" +
                      '<td class="mono">' + esc(r.variable) + "</td>" +
                      '<td class="mono">' + esc(r.secret ? "secret: " + r.secret : r.value ?? "") + "</td>" +
                      '<td><span class="state-pill ' + cls + '">' + esc(status) + "</span></td>" +
                      "</tr>"
                    );
                  })
                  .join("") +
                "</tbody></table>");
          el("envYamlCompareWrap")
            .querySelectorAll(".btn-open-yaml")
            .forEach((btn) => {
              btn.addEventListener("click", () => {
                vscode.postMessage({ command: "openYaml", filePath: btn.getAttribute("data-path") });
              });
            });
        }
      }

      function renderEditableEnvRows() {
        const activeRows = state.editableEnvRows.filter((r) => !r.deleted);
        if (activeRows.length === 0) {
          el("envPlainWrap").innerHTML = '<div class="muted" style="font-size:0.86em;">No plain environment variables configured.</div>';
          return;
        }
        el("envPlainWrap").innerHTML = state.editableEnvRows
          .map((row, idx) => {
            if (row.deleted) return "";
            return (
              '<div class="env-row" data-idx="' + idx + '">' +
              '<input type="text" class="env-key mono" placeholder="KEY_NAME" value="' + esc(row.name) + '" />' +
              '<input type="text" class="env-val mono" placeholder="value" value="' + esc(row.value) + '" />' +
              '<span class="muted" style="font-size:0.8em;">Plain Text</span>' +
              '<button class="btn-xs secondary env-del-btn" data-idx="' + idx + '">🗑 Delete</button>' +
              "</div>"
            );
          })
          .join("");

        el("envPlainWrap")
          .querySelectorAll(".env-row")
          .forEach((rowEl) => {
            const idx = Number(rowEl.getAttribute("data-idx"));
            rowEl.querySelector(".env-key").addEventListener("input", (e) => {
              state.editableEnvRows[idx].name = e.target.value;
            });
            rowEl.querySelector(".env-val").addEventListener("input", (e) => {
              state.editableEnvRows[idx].value = e.target.value;
            });
          });
        el("envPlainWrap")
          .querySelectorAll(".env-del-btn")
          .forEach((btn) => {
            btn.addEventListener("click", () => {
              const idx = Number(btn.getAttribute("data-idx"));
              state.editableEnvRows[idx].deleted = true;
              renderEditableEnvRows();
            });
          });
      }

      function renderLogs() {
        const b = getActiveBackend();
        if (!b) return;
        const entries = state.logsByBackend[b.backendId] || [];
        const sevFilter = el("logSeverityFilter").value;
        const textFilter = (el("logTextFilter").value || "").trim().toLowerCase();
        const sevRank = { DEFAULT: 0, DEBUG: 1, INFO: 2, NOTICE: 3, WARNING: 4, ERROR: 5, CRITICAL: 6, ALERT: 7, EMERGENCY: 8 };
        const minRank = sevRank[sevFilter] ?? 0;

        const filtered = entries.filter((e) => {
          if ((sevRank[e.severity] ?? 2) < minRank) return false;
          if (!textFilter) return true;
          const hay = (e.text + " " + (e.httpRequest?.requestUrl || "") + " " + (e.httpRequest?.status || "")).toLowerCase();
          return hay.includes(textFilter);
        });

        const consoleEl = el("logsConsole");
        if (filtered.length === 0) {
          consoleEl.innerHTML = '<div class="empty-state">No log entries match the current filter.</div>';
          return;
        }
        consoleEl.innerHTML = filtered
          .map((e) => {
            const ts = e.timestamp ? e.timestamp.replace("T", " ").replace("Z", "").slice(0, 19) : "";
            const httpPart = e.httpRequest
              ? "[" + (e.httpRequest.requestMethod || "HTTP") + " " + (e.httpRequest.status ?? "") + "] "
              : "";
            return (
              '<div class="log-line">' +
              '<span class="log-ts">' + esc(ts) + "</span>" +
              '<span class="log-sev sev-' + esc(e.severity) + '">' + esc(e.severity) + "</span>" +
              '<span class="log-msg">' + esc(httpPart + e.text) + "</span>" +
              "</div>"
            );
          })
          .join("");
      }

      function updateTailUi() {
        const btn = el("btnToggleTail");
        const quotaBanner = el("logQuotaBanner");
        if (state.tailState.listening && !state.tailState.paused) {
          btn.textContent = "⏸ Stop Live Tail";
          btn.classList.remove("secondary");
        } else {
          btn.textContent = "▶ Start Live Tail";
        }
        if (state.tailState.rateLimitUntilMs && state.tailState.rateLimitUntilMs > Date.now()) {
          const secs = Math.ceil((state.tailState.rateLimitUntilMs - Date.now()) / 1000);
          quotaBanner.textContent = "⚠️ Cloud Logging quota (429) cooling down — automatic retry in ~" + secs + "s.";
          quotaBanner.classList.add("visible");
        } else {
          quotaBanner.classList.remove("visible");
        }
      }

      // Event Listeners
      el("btnRefreshFleet").addEventListener("click", () => vscode.postMessage({ command: "refresh" }));
      el("btnFocusRefresh").addEventListener("click", () => {
        const b = getActiveBackend();
        vscode.postMessage({ command: "refresh", backendId: b?.backendId });
      });
      el("btnBackToFleet").addEventListener("click", () => {
        setViewMode("fleet");
        vscode.postMessage({ command: "stopLogTail" });
      });
      el("focusBackendSwitcher").addEventListener("change", (e) => {
        openFocus(e.target.value);
      });
      el("fleetSearch").addEventListener("input", renderFleet);
      el("fleetRegionFilter").addEventListener("change", renderFleet);

      el("btnCopyPermCmd").addEventListener("click", () => {
        const cmd = el("permGcloud").textContent;
        if (cmd) vscode.postMessage({ command: "copyText", text: cmd });
      });
      el("btnCopyMetricsCmd").addEventListener("click", () => {
        const cmd = el("metricsGcloud").textContent;
        if (cmd) vscode.postMessage({ command: "copyText", text: cmd });
      });

      el("btnOpenConsoleFleet").addEventListener("click", () => vscode.postMessage({ command: "openConsole" }));
      el("btnFocusConsole").addEventListener("click", () => {
        const b = getActiveBackend();
        vscode.postMessage({ command: "openConsole", backendId: b?.backendId, location: b?.location });
      });
      el("btnOpenOutputFleet").addEventListener("click", () => vscode.postMessage({ command: "showOutput" }));
      el("btnOpenOutputFocus").addEventListener("click", () => vscode.postMessage({ command: "showOutput" }));

      el("btnFocusOpenUrl").addEventListener("click", () => {
        const b = getActiveBackend();
        if (b?.uri) {
          vscode.postMessage({ command: "openUrl", url: "https://" + b.uri.replace(/^https?:\\/\\//i, "") });
        }
      });
      el("btnFocusOpenYaml").addEventListener("click", () => {
        const b = getActiveBackend();
        if (b?.localYamlPath) {
          vscode.postMessage({ command: "openYaml", filePath: b.localYamlPath });
        }
      });

      document.querySelectorAll(".tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => setActiveTab(btn.getAttribute("data-tab")));
      });

      el("btnCloseBuildLogs").addEventListener("click", () => {
        el("buildLogsCard").style.display = "none";
      });

      el("btnFetchLogs").addEventListener("click", () => {
        const b = getActiveBackend();
        if (b) {
          vscode.postMessage({
            command: "loadLogs",
            backendId: b.backendId,
            minSeverity: el("logSeverityFilter").value,
          });
        }
      });

      el("btnToggleTail").addEventListener("click", () => {
        const b = getActiveBackend();
        if (!b) return;
        if (state.tailState.listening && !state.tailState.paused) {
          vscode.postMessage({ command: "stopLogTail" });
        } else {
          vscode.postMessage({
            command: "startLogTail",
            backendId: b.backendId,
            minSeverity: el("logSeverityFilter").value,
          });
        }
      });

      el("logSeverityFilter").addEventListener("change", renderLogs);
      el("logTextFilter").addEventListener("input", renderLogs);
      el("btnClearLogs").addEventListener("click", () => {
        const b = getActiveBackend();
        if (b) {
          state.logsByBackend[b.backendId] = [];
          renderLogs();
        }
      });

      el("btnRefreshMetrics").addEventListener("click", () => {
        const b = getActiveBackend();
        if (b) {
          vscode.postMessage({ command: "refreshMetrics", backendId: b.backendId });
        }
      });

      el("btnAddEnvRow").addEventListener("click", () => {
        state.editableEnvRows.push({ name: "", value: "", deleted: false });
        renderEditableEnvRows();
      });

      el("btnSaveEnvVars").addEventListener("click", () => {
        const b = getActiveBackend();
        if (!b) return;
        const updates = {};
        for (const k of state.initialEnvKeys) {
          updates[k] = null;
        }
        for (const row of state.editableEnvRows) {
          if (row.deleted) continue;
          const k = (row.name || "").trim();
          if (!k) continue;
          updates[k] = String(row.value ?? "");
        }
        el("envStatusMsg").textContent = "Deploying Cloud Run revision with updated environment variables...";
        vscode.postMessage({
          command: "saveEnvVars",
          backendId: b.backendId,
          updates,
        });
      });

      window.addEventListener("message", (event) => {
        const msg = event.data;
        if (!msg || !msg.type) return;

        if (msg.type === "init") {
          state.backends = msg.backends || [];
          state.localConfigs = msg.localConfigs || [];
          state.permissionError = msg.permissionError || null;
          state.isReadOnly = Boolean(msg.isReadOnly);
          state.environment = msg.environment;
          state.projectId = msg.projectId || "";
          renderFleet();
          if (msg.focusBackendId) {
            openFocus(msg.focusBackendId, msg.focusTab || "overview");
          } else if (state.viewMode === "focus" && state.activeBackendId) {
            renderFocusHeader();
            renderActiveBackendDetails();
          } else {
            setViewMode("fleet");
          }
          return;
        }

        if (msg.type === "navigate") {
          if (msg.focusBackendId) {
            openFocus(msg.focusBackendId, msg.focusTab || "overview");
          } else {
            setViewMode("fleet");
          }
          return;
        }

        if (msg.type === "backendDetails") {
          state.detailsByBackend[msg.backendId] = msg.details;
          if (state.activeBackendId === msg.backendId) {
            renderFocusHeader();
            renderActiveBackendDetails();
          }
          return;
        }

        if (msg.type === "metricsUpdated") {
          if (state.detailsByBackend[msg.backendId]) {
            state.detailsByBackend[msg.backendId].metricsResult = msg.metricsResult;
          }
          if (state.activeBackendId === msg.backendId) {
            renderMetrics(msg.metricsResult);
          }
          return;
        }

        if (msg.type === "logsLoaded" || msg.type === "logsAppended") {
          const existing = msg.type === "logsAppended" ? (state.logsByBackend[msg.backendId] || []) : [];
          const merged = msg.type === "logsAppended" ? [...msg.entries, ...existing].slice(0, 500) : (msg.entries || []);
          state.logsByBackend[msg.backendId] = merged;
          if (msg.rateLimitUntilMs) {
            state.tailState.rateLimitUntilMs = msg.rateLimitUntilMs;
          }
          if (state.activeBackendId === msg.backendId) {
            renderLogs();
            updateTailUi();
          }
          return;
        }

        if (msg.type === "tailState") {
          state.tailState = {
            listening: Boolean(msg.listening),
            paused: Boolean(msg.paused),
            rateLimitUntilMs: msg.rateLimitUntilMs || 0,
          };
          updateTailUi();
          return;
        }

        if (msg.type === "buildLogsLoaded") {
          const entries = msg.entries || [];
          const container = el("buildLogsConsole");
          if (msg.errorMessage && entries.length === 0) {
            container.innerHTML = '<div class="muted">' + esc(msg.errorMessage) + "</div>";
            return;
          }
          container.innerHTML =
            entries.length === 0
              ? '<div class="muted">No build log lines returned.</div>'
              : entries
                  .map(
                    (e) =>
                      '<div class="log-line"><span class="log-ts">' +
                      esc((e.timestamp || "").slice(11, 19)) +
                      '</span><span class="log-sev sev-' +
                      esc(e.severity) +
                      '">' +
                      esc(e.severity) +
                      '</span><span class="log-msg">' +
                      esc(e.text) +
                      "</span></div>"
                  )
                  .join("");
          return;
        }

        if (msg.type === "envVarsSaved") {
          el("envStatusMsg").textContent = "✅ Environment variables updated on Cloud Run. Remember to sync apphosting.yaml.";
          if (state.detailsByBackend[msg.backendId]) {
            state.detailsByBackend[msg.backendId].runSpec = msg.runSpec;
            renderEnvTab(getActiveBackend(), state.detailsByBackend[msg.backendId]);
          }
          return;
        }

        if (msg.type === "envVarsError") {
          el("envStatusMsg").textContent = "❌ " + (msg.error || "Failed to update environment variables.");
          return;
        }
      });

      vscode.postMessage({ command: "ready" });
    })();
  `;
}
