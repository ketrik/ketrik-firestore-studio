import { ConnectionManager } from "../connections/ConnectionManager";
import { fetchWithGcpFallback } from "../functions/gcpAuth";
import { AppHostingMetricsResult, AppHostingMetricsSummary } from "./types";

const METRICS_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_METRICS_CACHE = 30;
const metricsCache = new Map<string, { timestamp: number; result: AppHostingMetricsResult }>();

function parsePointValue(point: any): number {
  const v = point?.value;
  if (!v) return 0;
  const num = Number(v.int64Value ?? v.doubleValue ?? v.distributionValue?.mean ?? 0);
  return Number.isFinite(num) ? num : 0;
}

function buildMonitoringError(
  projectId: string,
  statusCode: number,
  rawBody: string,
  usedUserAuth: boolean,
  hasUserAuth: boolean,
  clientEmail?: string
): AppHostingMetricsResult {
  if (rawBody.includes("SERVICE_DISABLED") || rawBody.includes("has not been used in project")) {
    return {
      status: "api_disabled",
      errorMessage: `Cloud Monitoring API is not enabled on project '${projectId}'.`,
      gcloudCommand: `gcloud services enable monitoring.googleapis.com --project=${projectId}`,
    };
  }

  if (statusCode === 401 || statusCode === 403 || rawBody.includes("PERMISSION_DENIED")) {
    if (usedUserAuth) {
      return {
        status: "permission_denied",
        errorMessage: `HTTP ${statusCode}: Active Google Cloud account lacks 'roles/monitoring.viewer' in '${projectId}'.`,
        gcloudCommand: `gcloud projects add-iam-policy-binding ${projectId} --member="user:$(gcloud config get-value account)" --role="roles/monitoring.viewer"`,
      };
    }
    if (!hasUserAuth) {
      return {
        status: "permission_denied",
        errorMessage: `HTTP ${statusCode}: ADC is not configured and fallback service account lacks 'roles/monitoring.viewer' in '${projectId}'.`,
        gcloudCommand: "gcloud auth application-default login",
      };
    }
    return {
      status: "permission_denied",
      errorMessage: `HTTP ${statusCode}: Service account lacks 'roles/monitoring.viewer' in '${projectId}'.`,
      gcloudCommand: `gcloud projects add-iam-policy-binding ${projectId} --member="serviceAccount:${
        clientEmail || "<SERVICE_ACCOUNT_EMAIL>"
      }" --role="roles/monitoring.viewer"`,
    };
  }

  return {
    status: "error",
    errorMessage: `Cloud Monitoring API returned HTTP ${statusCode}: ${rawBody.slice(0, 220)}`,
  };
}

async function fetchPercentileLatency(
  connectionId: string,
  projectId: string,
  runServiceId: string,
  location: string,
  startIso: string,
  endIso: string,
  aligner: "ALIGN_PERCENTILE_50" | "ALIGN_PERCENTILE_95"
): Promise<number | undefined> {
  try {
    const url = new URL(
      `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries`
    );
    url.searchParams.set(
      "filter",
      `metric.type="run.googleapis.com/request_latencies" AND resource.type="cloud_run_revision" AND resource.labels.service_name="${runServiceId}" AND resource.labels.location="${location}"`
    );
    url.searchParams.set("interval.startTime", startIso);
    url.searchParams.set("interval.endTime", endIso);
    url.searchParams.set("aggregation.alignmentPeriod", "86400s");
    url.searchParams.set("aggregation.perSeriesAligner", aligner);
    url.searchParams.set("aggregation.crossSeriesReducer", "REDUCE_MEAN");

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return undefined;

    const data: any = await res.json();
    const series: any[] = Array.isArray(data?.timeSeries) ? data.timeSeries : [];
    let sum = 0;
    let count = 0;
    for (const ts of series) {
      const points: any[] = Array.isArray(ts?.points) ? ts.points : [];
      for (const p of points) {
        const val = parsePointValue(p);
        if (val > 0) {
          sum += val;
          count++;
        }
      }
    }
    return count > 0 ? Math.round(sum / count) : undefined;
  } catch {
    return undefined;
  }
}

async function fetchActiveInstanceCount(
  connectionId: string,
  projectId: string,
  runServiceId: string,
  location: string
): Promise<number | undefined> {
  try {
    const endMs = Date.now();
    const startMs = endMs - 10 * 60 * 1000;
    const url = new URL(
      `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries`
    );
    url.searchParams.set(
      "filter",
      `metric.type="run.googleapis.com/container/instance_count" AND resource.type="cloud_run_revision" AND resource.labels.service_name="${runServiceId}" AND resource.labels.location="${location}" AND metric.labels.state="active"`
    );
    url.searchParams.set("interval.startTime", new Date(startMs).toISOString());
    url.searchParams.set("interval.endTime", new Date(endMs).toISOString());
    url.searchParams.set("aggregation.alignmentPeriod", "60s");
    url.searchParams.set("aggregation.perSeriesAligner", "ALIGN_MAX");
    url.searchParams.set("aggregation.crossSeriesReducer", "REDUCE_SUM");

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return undefined;

    const data: any = await res.json();
    const series: any[] = Array.isArray(data?.timeSeries) ? data.timeSeries : [];
    const points: any[] = Array.isArray(series[0]?.points) ? series[0].points : [];
    if (points.length === 0) return 0;
    return Math.round(parsePointValue(points[0]));
  } catch {
    return undefined;
  }
}

export function clearAppHostingMetricsCache(connectionId?: string): void {
  if (!connectionId) {
    metricsCache.clear();
    return;
  }
  for (const key of Array.from(metricsCache.keys())) {
    if (key.startsWith(`${connectionId}|`)) {
      metricsCache.delete(key);
    }
  }
}

/**
 * Fetch 24h Cloud Monitoring v3 telemetry for an App Hosting backend's Cloud Run service.
 * Includes a 5-minute bounded cache to prevent quota exhaustion.
 */
export async function fetchAppHostingMetrics24h(
  connectionId: string,
  runServiceId: string,
  location: string,
  bypassCache = false
): Promise<AppHostingMetricsResult> {
  const connMgr = ConnectionManager.getInstance();
  const conn = connMgr.getConnection(connectionId);
  if (!conn || conn.isLocalJson || conn.isEmulator) {
    return { status: "ok" };
  }
  const projectId = connMgr.getEffectiveProjectId(conn);
  if (!projectId || !runServiceId || !location) {
    return { status: "ok" };
  }

  const cacheKey = `${connectionId}|${location}|${runServiceId}`;
  if (!bypassCache) {
    const cached = metricsCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < METRICS_CACHE_TTL_MS) {
      return cached.result;
    }
  }

  const nowMs = Date.now();
  const startMs = nowMs - 24 * 60 * 60 * 1000;
  const startIso = new Date(startMs).toISOString();
  const endIso = new Date(nowMs).toISOString();

  try {
    const url = new URL(
      `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries`
    );
    url.searchParams.set(
      "filter",
      `metric.type="run.googleapis.com/request_count" AND resource.type="cloud_run_revision" AND resource.labels.service_name="${runServiceId}" AND resource.labels.location="${location}"`
    );
    url.searchParams.set("interval.startTime", startIso);
    url.searchParams.set("interval.endTime", endIso);
    url.searchParams.set("aggregation.alignmentPeriod", "3600s");
    url.searchParams.set("aggregation.perSeriesAligner", "ALIGN_SUM");
    url.searchParams.set("aggregation.crossSeriesReducer", "REDUCE_SUM");
    url.searchParams.append("aggregation.groupByFields", "metric.label.response_code_class");

    const { res, usedUserAuth, hasUserAuth, clientEmail } = await fetchWithGcpFallback(
      connectionId,
      projectId,
      url.toString(),
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(12000),
      }
    );

    if (!res.ok) {
      const rawBody = await res.text().catch(() => "");
      return buildMonitoringError(projectId, res.status, rawBody, usedUserAuth, hasUserAuth, clientEmail);
    }

    const data: any = await res.json();
    const series: any[] = Array.isArray(data?.timeSeries) ? data.timeSeries : [];

    const hourlyRequests = new Array<number>(24).fill(0);
    const hourlyErrors = new Array<number>(24).fill(0);
    let requests24h = 0;
    let errors24h = 0;

    for (const ts of series) {
      const codeClass = String(ts?.metric?.labels?.response_code_class || "").toLowerCase();
      const is5xx = codeClass === "5xx";
      const points: any[] = Array.isArray(ts?.points) ? ts.points : [];
      for (const p of points) {
        const val = Math.round(parsePointValue(p));
        if (val <= 0) continue;
        requests24h += val;
        if (is5xx) errors24h += val;

        const endStr = p?.interval?.endTime;
        if (endStr) {
          const tsMs = Date.parse(endStr);
          if (Number.isFinite(tsMs)) {
            const bucket = Math.min(23, Math.max(0, Math.floor((tsMs - startMs) / 3600_000)));
            hourlyRequests[bucket] += val;
            if (is5xx) hourlyErrors[bucket] += val;
          }
        }
      }
    }

    const [latencyP50Ms, latencyP95Ms, activeInstances] = await Promise.all([
      fetchPercentileLatency(
        connectionId,
        projectId,
        runServiceId,
        location,
        startIso,
        endIso,
        "ALIGN_PERCENTILE_50"
      ),
      fetchPercentileLatency(
        connectionId,
        projectId,
        runServiceId,
        location,
        startIso,
        endIso,
        "ALIGN_PERCENTILE_95"
      ),
      fetchActiveInstanceCount(connectionId, projectId, runServiceId, location),
    ]);

    const summary: AppHostingMetricsSummary = {
      requests24h,
      errors24h,
      errorRate: requests24h > 0 ? Number(((errors24h / requests24h) * 100).toFixed(2)) : 0,
      latencyP50Ms,
      latencyP95Ms,
      activeInstances,
      hourlyRequests,
      hourlyErrors,
      fetchedAt: Date.now(),
    };

    const result: AppHostingMetricsResult = {
      status: "ok",
      metrics: summary,
    };

    metricsCache.delete(cacheKey);
    while (metricsCache.size >= MAX_METRICS_CACHE) {
      const oldest = metricsCache.keys().next().value;
      if (oldest === undefined) break;
      metricsCache.delete(oldest);
    }
    metricsCache.set(cacheKey, { timestamp: Date.now(), result });

    return result;
  } catch (err: any) {
    return {
      status: "error",
      errorMessage: err?.message || String(err),
    };
  }
}
