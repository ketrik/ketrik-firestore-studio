import { fetchWithGcpFallback } from "./gcpAuth";
import { CloudFunctionMetadata, CloudSchedulerInfo } from "./types";

function normalizeUri(uri?: string): string {
  if (!uri) return "";
  return uri.trim().replace(/\/+$/, "").toLowerCase();
}

function parseSchedulerJob(raw: any): CloudSchedulerInfo | undefined {
  const jobName: string | undefined = raw?.name;
  const schedule: string | undefined = raw?.schedule;
  if (!jobName || !schedule) return undefined;

  return {
    jobName,
    schedule,
    timeZone: raw.timeZone,
    state: raw.state,
    lastAttemptTime: raw.lastAttemptTime,
    scheduleTime: raw.scheduleTime,
    lastStatusCode: typeof raw.status?.code === "number" ? raw.status.code : undefined,
    lastStatusMessage: raw.status?.message,
  };
}

/**
 * Enrich scheduled Cloud Functions with Cloud Scheduler job metadata
 * (cron expression, timezone, state, last/next run times). Non-fatal if API is disabled or denied.
 */
export async function fetchSchedulerInfoForFunctions(
  connectionId: string,
  projectId: string,
  functions: CloudFunctionMetadata[]
): Promise<Map<string, CloudSchedulerInfo>> {
  const result = new Map<string, CloudSchedulerInfo>();
  const scheduledFns = functions.filter((f) => f.triggerKind === "schedule");
  if (scheduledFns.length === 0) {
    return result;
  }

  const regions = Array.from(
    new Set(scheduledFns.map((f) => f.region).filter(Boolean))
  ).slice(0, 5);

  const jobsByRegion = new Map<string, any[]>();

  await Promise.all(
    regions.map(async (region) => {
      try {
        const url = new URL(
          `https://cloudscheduler.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(region)}/jobs`
        );
        url.searchParams.set("pageSize", "200");

        const { res } = await fetchWithGcpFallback(connectionId, projectId, url.toString(), {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return;

        const data: any = await res.json();
        const jobs: any[] = Array.isArray(data?.jobs) ? data.jobs : [];
        jobsByRegion.set(region, jobs);
      } catch {
        // Non-fatal if Cloud Scheduler API disabled or permission denied
      }
    })
  );

  const allJobs = Array.from(jobsByRegion.values()).flat();
  if (allJobs.length === 0) {
    return result;
  }

  for (const fn of scheduledFns) {
    const targetUri = normalizeUri(fn.uri);
    const expectedFbName = `firebase-schedule-${fn.shortName}-${fn.region}`.toLowerCase();
    const shortLower = fn.shortName.toLowerCase();

    const matchedRaw =
      allJobs.find((job) => {
        const jobUri = normalizeUri(job?.httpTarget?.uri);
        return Boolean(targetUri && jobUri && jobUri === targetUri);
      }) ||
      allJobs.find((job) => {
        const jobShort = String(job?.name || "").split("/").pop()?.toLowerCase() || "";
        return jobShort === expectedFbName;
      }) ||
      allJobs.find((job) => {
        const jobShort = String(job?.name || "").split("/").pop()?.toLowerCase() || "";
        return jobShort.includes(shortLower);
      });

    if (matchedRaw) {
      const info = parseSchedulerJob(matchedRaw);
      if (info) {
        result.set(fn.shortName, info);
        result.set(fn.name, info);
      }
    }
  }

  return result;
}

/**
 * Trigger a Cloud Scheduler job immediately via `jobs.run`.
 */
export async function triggerSchedulerJob(
  connectionId: string,
  projectId: string,
  jobName: string
): Promise<{ ok: boolean; status: number; statusText: string; bodyText: string }> {
  const cleanJobName = jobName.replace(/^\/+/, "");
  const url = `https://cloudscheduler.googleapis.com/v1/${cleanJobName}:run`;

  const { res } = await fetchWithGcpFallback(connectionId, projectId, url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: "{}",
    signal: AbortSignal.timeout(15000),
  });

  const bodyText = await res.text().catch(() => "");
  return {
    ok: res.ok,
    status: res.status,
    statusText: res.statusText,
    bodyText,
  };
}
