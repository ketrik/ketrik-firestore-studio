import { fetchWithGcpFallback } from "./gcpAuth";
import { FunctionMetrics24h } from "./types";

/**
 * Fetch 24h request counts & 5xx error counts for Cloud Run (v2) services
 * in a single batched Google Cloud Monitoring v3 timeSeries request.
 */
export async function fetchFunctionMetrics24h(
  connectionId: string,
  projectId: string
): Promise<Map<string, FunctionMetrics24h>> {
  const result = new Map<string, FunctionMetrics24h>();

  try {
    const end = new Date();
    const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
    const url = new URL(
      `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries`
    );
    url.searchParams.set(
      "filter",
      'metric.type="run.googleapis.com/request_count" AND resource.type="cloud_run_revision"'
    );
    url.searchParams.set("interval.startTime", start.toISOString());
    url.searchParams.set("interval.endTime", end.toISOString());
    url.searchParams.set("aggregation.alignmentPeriod", "86400s");
    url.searchParams.set("aggregation.perSeriesAligner", "ALIGN_SUM");
    url.searchParams.set("aggregation.crossSeriesReducer", "REDUCE_SUM");
    url.searchParams.append("aggregation.groupByFields", "resource.label.service_name");
    url.searchParams.append("aggregation.groupByFields", "metric.label.response_code_class");

    const { res } = await fetchWithGcpFallback(connectionId, projectId, url.toString(), {
      headers: {
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      return result;
    }

    const data: any = await res.json();
    const series: any[] = Array.isArray(data.timeSeries) ? data.timeSeries : [];
    const accum = new Map<string, { total: number; errors: number }>();

    for (const ts of series) {
      const serviceName: string | undefined = ts.resource?.labels?.service_name;
      if (!serviceName) continue;
      const codeClass: string = ts.metric?.labels?.response_code_class || "";
      const points: any[] = Array.isArray(ts.points) ? ts.points : [];
      let sum = 0;
      for (const p of points) {
        const val = Number(p.value?.int64Value ?? p.value?.doubleValue ?? 0);
        if (!isNaN(val)) sum += val;
      }
      const entry = accum.get(serviceName) || { total: 0, errors: 0 };
      entry.total += sum;
      if (codeClass === "5xx") {
        entry.errors += sum;
      }
      accum.set(serviceName, entry);
    }

    for (const [svc, counts] of accum.entries()) {
      const rate = counts.total > 0 ? Math.round((counts.errors / counts.total) * 1000) / 10 : 0;
      result.set(svc, {
        invocations: counts.total,
        errors: counts.errors,
        errorRatePercent: rate,
      });
    }
  } catch {
    // Non-fatal if Monitoring API disabled or lacks roles/monitoring.viewer
  }

  return result;
}
