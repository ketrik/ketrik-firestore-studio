import { fetchWithGcpFallback } from "./gcpAuth";
import { FunctionMetrics24h, FunctionMetricsResult, FunctionResourceUsage24h } from "./types";

function buildMonitoringError(
  projectId: string,
  statusCode: number,
  rawBody: string,
  usedUserAuth: boolean,
  hasUserAuth: boolean,
  clientEmail?: string
): Omit<FunctionMetricsResult, "metrics"> {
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
    const member = `serviceAccount:${clientEmail || "<SERVICE_ACCOUNT_EMAIL>"}`;
    return {
      status: "permission_denied",
      errorMessage: `HTTP ${statusCode}: Service account lacks 'roles/monitoring.viewer' in '${projectId}'.`,
      gcloudCommand: `gcloud projects add-iam-policy-binding ${projectId} --member="${member}" --role="roles/monitoring.viewer"`,
    };
  }

  return {
    status: "error",
    errorMessage: `Cloud Monitoring API returned HTTP ${statusCode}: ${rawBody.slice(0, 250)}`,
  };
}

function parsePointValue(point: any): number {
  const v = point?.value;
  if (!v) return 0;
  const num = Number(v.int64Value ?? v.doubleValue ?? v.distributionValue?.mean ?? 0);
  return isNaN(num) ? 0 : num;
}

async function fetchCloudRunLatencyP95(
  connectionId: string,
  projectId: string,
  startIso: string,
  endIso: string
): Promise<Map<string, number>> {
  const latencies = new Map<string, number>();
  try {
    const url = new URL(
      `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries`
    );
    url.searchParams.set(
      "filter",
      'metric.type="run.googleapis.com/request_latencies" AND resource.type="cloud_run_revision"'
    );
    url.searchParams.set("interval.startTime", startIso);
    url.searchParams.set("interval.endTime", endIso);
    url.searchParams.set("aggregation.alignmentPeriod", "86400s");
    url.searchParams.set("aggregation.perSeriesAligner", "ALIGN_PERCENTILE_95");
    url.searchParams.set("aggregation.crossSeriesReducer", "REDUCE_MEAN");
    url.searchParams.append("aggregation.groupByFields", "resource.label.service_name");
    url.searchParams.append("aggregation.groupByFields", "resource.label.location");

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return latencies;

    const data: any = await res.json();
    const series: any[] = Array.isArray(data.timeSeries) ? data.timeSeries : [];
    for (const ts of series) {
      const svc: string | undefined = ts.resource?.labels?.service_name;
      if (!svc) continue;
      const loc: string = ts.resource?.labels?.location || "";
      const points: any[] = Array.isArray(ts.points) ? ts.points : [];
      let sum = 0;
      let count = 0;
      for (const p of points) {
        const val = parsePointValue(p);
        if (val > 0) {
          sum += val;
          count++;
        }
      }
      if (count > 0) {
        const key = loc ? `${loc.toLowerCase()}/${svc.toLowerCase()}` : svc.toLowerCase();
        latencies.set(key, Math.round(sum / count));
      }
    }
  } catch {
    // Non-fatal: latency enrichment is optional
  }
  return latencies;
}

async function fetchGen1ExecutionCounts(
  connectionId: string,
  projectId: string,
  startIso: string,
  endIso: string
): Promise<Map<string, { region: string; name: string; total: number; errors: number }>> {
  const accum = new Map<string, { region: string; name: string; total: number; errors: number }>();
  try {
    const url = new URL(
      `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries`
    );
    url.searchParams.set(
      "filter",
      'metric.type="cloudfunctions.googleapis.com/function/execution_count" AND resource.type="cloud_function"'
    );
    url.searchParams.set("interval.startTime", startIso);
    url.searchParams.set("interval.endTime", endIso);
    url.searchParams.set("aggregation.alignmentPeriod", "86400s");
    url.searchParams.set("aggregation.perSeriesAligner", "ALIGN_SUM");
    url.searchParams.set("aggregation.crossSeriesReducer", "REDUCE_SUM");
    url.searchParams.append("aggregation.groupByFields", "resource.label.function_name");
    url.searchParams.append("aggregation.groupByFields", "resource.label.region");
    url.searchParams.append("aggregation.groupByFields", "metric.label.status");

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return accum;

    const data: any = await res.json();
    const series: any[] = Array.isArray(data.timeSeries) ? data.timeSeries : [];
    for (const ts of series) {
      const fnName: string | undefined = ts.resource?.labels?.function_name;
      if (!fnName) continue;
      const region: string = ts.resource?.labels?.region || "";
      const statusLabel: string = String(ts.metric?.labels?.status || "ok").toLowerCase();
      const points: any[] = Array.isArray(ts.points) ? ts.points : [];
      let sum = 0;
      for (const p of points) {
        sum += parsePointValue(p);
      }
      const compositeKey = `${region.toLowerCase()}/${fnName.toLowerCase()}`;
      const entry = accum.get(compositeKey) || { region, name: fnName, total: 0, errors: 0 };
      entry.total += sum;
      if (statusLabel !== "ok") {
        entry.errors += sum;
      }
      accum.set(compositeKey, entry);
    }
  } catch {
    // Non-fatal: GEN_1 metrics are optional
  }
  return accum;
}

/**
 * Fetch 24h request counts, 5xx error counts, and p95 latency for Cloud Run (v2) services
 * and optional GEN_1 Cloud Functions via Google Cloud Monitoring v3.
 */
export async function fetchFunctionMetrics24h(
  connectionId: string,
  projectId: string,
  includeGen1 = false
): Promise<FunctionMetricsResult> {
  const result = new Map<string, FunctionMetrics24h>();

  try {
    const end = new Date();
    const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
    const startIso = start.toISOString();
    const endIso = end.toISOString();

    const url = new URL(
      `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries`
    );
    url.searchParams.set(
      "filter",
      'metric.type="run.googleapis.com/request_count" AND resource.type="cloud_run_revision"'
    );
    url.searchParams.set("interval.startTime", startIso);
    url.searchParams.set("interval.endTime", endIso);
    url.searchParams.set("aggregation.alignmentPeriod", "86400s");
    url.searchParams.set("aggregation.perSeriesAligner", "ALIGN_SUM");
    url.searchParams.set("aggregation.crossSeriesReducer", "REDUCE_SUM");
    url.searchParams.append("aggregation.groupByFields", "resource.label.service_name");
    url.searchParams.append("aggregation.groupByFields", "resource.label.location");
    url.searchParams.append("aggregation.groupByFields", "metric.label.response_code_class");

    const latencyPromise = fetchCloudRunLatencyP95(connectionId, projectId, startIso, endIso);
    const gen1Promise = includeGen1
      ? fetchGen1ExecutionCounts(connectionId, projectId, startIso, endIso)
      : Promise.resolve(new Map<string, { region: string; name: string; total: number; errors: number }>());

    const { res, usedUserAuth, hasUserAuth, clientEmail } = await fetchWithGcpFallback(
      connectionId,
      projectId,
      url.toString(),
      {
        headers: {
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!res.ok) {
      const rawBody = await res.text().catch(() => res.statusText);
      const errInfo = buildMonitoringError(
        projectId,
        res.status,
        rawBody,
        usedUserAuth,
        hasUserAuth,
        clientEmail
      );
      return { metrics: result, ...errInfo };
    }

    const [data, latencies, gen1Counts] = await Promise.all([
      res.json() as Promise<any>,
      latencyPromise,
      gen1Promise,
    ]);

    const series: any[] = Array.isArray(data.timeSeries) ? data.timeSeries : [];
    const accum = new Map<string, { location: string; serviceName: string; total: number; errors: number }>();

    for (const ts of series) {
      const serviceName: string | undefined = ts.resource?.labels?.service_name;
      if (!serviceName) continue;
      const location: string = ts.resource?.labels?.location || "";
      const codeClass: string = ts.metric?.labels?.response_code_class || "";
      const points: any[] = Array.isArray(ts.points) ? ts.points : [];
      let sum = 0;
      for (const p of points) {
        sum += parsePointValue(p);
      }
      const compositeKey = location
        ? `${location.toLowerCase()}/${serviceName.toLowerCase()}`
        : serviceName.toLowerCase();
      const entry = accum.get(compositeKey) || {
        location,
        serviceName,
        total: 0,
        errors: 0,
      };
      entry.total += sum;
      if (codeClass === "5xx") {
        entry.errors += sum;
      }
      accum.set(compositeKey, entry);
    }

    const shortKeyCounts = new Map<string, number>();
    for (const entry of accum.values()) {
      const lowerSvc = entry.serviceName.toLowerCase();
      shortKeyCounts.set(lowerSvc, (shortKeyCounts.get(lowerSvc) || 0) + 1);
    }
    for (const entry of gen1Counts.values()) {
      const lowerFn = entry.name.toLowerCase();
      shortKeyCounts.set(lowerFn, (shortKeyCounts.get(lowerFn) || 0) + 1);
    }

    for (const [compositeKey, counts] of accum.entries()) {
      const rate = counts.total > 0 ? Math.round((counts.errors / counts.total) * 1000) / 10 : 0;
      const p95 = latencies.get(compositeKey) ?? latencies.get(counts.serviceName.toLowerCase());
      const metric: FunctionMetrics24h = {
        invocations: counts.total,
        errors: counts.errors,
        errorRatePercent: rate,
        p95LatencyMs: p95,
      };
      result.set(compositeKey, metric);
      const lowerSvc = counts.serviceName.toLowerCase();
      if (shortKeyCounts.get(lowerSvc) === 1) {
        result.set(lowerSvc, metric);
      }
    }

    for (const [compositeKey, counts] of gen1Counts.entries()) {
      if (result.has(compositeKey)) continue;
      const rate = counts.total > 0 ? Math.round((counts.errors / counts.total) * 1000) / 10 : 0;
      const metric: FunctionMetrics24h = {
        invocations: counts.total,
        errors: counts.errors,
        errorRatePercent: rate,
      };
      result.set(compositeKey, metric);
      const lowerFn = counts.name.toLowerCase();
      if (shortKeyCounts.get(lowerFn) === 1) {
        result.set(lowerFn, metric);
      }
    }

    return { metrics: result, status: "ok" };
  } catch (err: any) {
    return {
      metrics: result,
      status: "error",
      errorMessage: err?.message || String(err),
    };
  }
}

async function queryCloudRunMetricMax(
  connectionId: string,
  projectId: string,
  metricType: string,
  serviceName: string,
  region: string | undefined,
  startIso: string,
  endIso: string,
  aligner: string,
  reducer: string
): Promise<number | undefined> {
  try {
    const url = new URL(
      `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries`
    );
    const safeSvc = serviceName.replace(/"/g, "");
    let filter = `metric.type="${metricType}" AND resource.type="cloud_run_revision" AND resource.labels.service_name="${safeSvc}"`;
    if (region) {
      filter += ` AND resource.labels.location="${region.replace(/"/g, "")}"`;
    }
    url.searchParams.set("filter", filter);
    url.searchParams.set("interval.startTime", startIso);
    url.searchParams.set("interval.endTime", endIso);
    url.searchParams.set("aggregation.alignmentPeriod", "3600s");
    url.searchParams.set("aggregation.perSeriesAligner", aligner);
    url.searchParams.set("aggregation.crossSeriesReducer", reducer);

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return undefined;

    const data: any = await res.json();
    const series: any[] = Array.isArray(data.timeSeries) ? data.timeSeries : [];
    let best: number | undefined;
    for (const ts of series) {
      const points: any[] = Array.isArray(ts.points) ? ts.points : [];
      for (const p of points) {
        const val = parsePointValue(p);
        if (best === undefined || val > best) {
          best = val;
        }
      }
    }
    return best;
  } catch {
    return undefined;
  }
}

/**
 * Fetch 24h container resource usage (memory p95%, CPU p95%, peak active instances)
 * for a Gen 2 Cloud Function's underlying Cloud Run service.
 */
export async function fetchFunctionResourceUsage24h(
  connectionId: string,
  projectId: string,
  serviceName: string,
  region?: string
): Promise<FunctionResourceUsage24h | undefined> {
  const endMs = Date.now();
  const startIso = new Date(endMs - 24 * 60 * 60 * 1000).toISOString();
  const endIso = new Date(endMs).toISOString();

  const [memRatio, cpuRatio, peakInst] = await Promise.all([
    queryCloudRunMetricMax(
      connectionId,
      projectId,
      "run.googleapis.com/container/memory/utilizations",
      serviceName,
      region,
      startIso,
      endIso,
      "ALIGN_PERCENTILE_95",
      "REDUCE_MAX"
    ),
    queryCloudRunMetricMax(
      connectionId,
      projectId,
      "run.googleapis.com/container/cpu/utilizations",
      serviceName,
      region,
      startIso,
      endIso,
      "ALIGN_PERCENTILE_95",
      "REDUCE_MAX"
    ),
    queryCloudRunMetricMax(
      connectionId,
      projectId,
      "run.googleapis.com/container/instance_count",
      serviceName,
      region,
      startIso,
      endIso,
      "ALIGN_MAX",
      "REDUCE_SUM"
    ),
  ]);

  if (memRatio === undefined && cpuRatio === undefined && peakInst === undefined) {
    return undefined;
  }

  return {
    memoryP95Percent: memRatio !== undefined ? Math.round(memRatio * 1000) / 10 : undefined,
    cpuP95Percent: cpuRatio !== undefined ? Math.round(cpuRatio * 1000) / 10 : undefined,
    peakInstances: peakInst !== undefined ? Math.round(peakInst) : undefined,
    fetchedAt: Date.now(),
  };
}
