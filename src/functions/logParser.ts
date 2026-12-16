import * as fs from "fs";
import * as path from "path";
import { EmulatorService } from "../emulator/EmulatorService";
import { CloudFunctionMetadata, FunctionLogEntry, FunctionLogSeverity } from "./types";

function escapeLogFilterLiteral(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/**
 * Build a Google Cloud Logging v2 filter targeting Cloud Run (v2) services
 * and optional legacy GEN_1 Cloud Functions, using `>=` cursor comparison so
 * same-timestamp logs are never skipped (deduplicated via `insertId`).
 */
export function buildLoggingFilter(
  targets: CloudFunctionMetadata[],
  sinceIso?: string,
  minSeverity?: FunctionLogSeverity
): string {
  const clauses: string[] = [];

  if (targets.length === 0) {
    clauses.push('(resource.type="cloud_run_revision" OR resource.type="cloud_function")');
  } else {
    const gen2Services = new Set<string>();
    const gen1Names = new Set<string>();
    for (const fn of targets) {
      if (fn.environment === "GEN_1") {
        gen1Names.add(fn.shortName);
      } else {
        const svc = fn.cloudRunService || fn.shortName.toLowerCase().replace(/_/g, "-");
        gen2Services.add(svc);
      }
    }

    const resourceClauses: string[] = [];
    if (gen2Services.size > 0) {
      const svcList = Array.from(gen2Services)
        .map((s) => `"${escapeLogFilterLiteral(s)}"`)
        .join(" OR ");
      resourceClauses.push(
        `(resource.type="cloud_run_revision" AND resource.labels.service_name=(${svcList}))`
      );
    }
    if (gen1Names.size > 0) {
      const fnList = Array.from(gen1Names)
        .map((s) => `"${escapeLogFilterLiteral(s)}"`)
        .join(" OR ");
      resourceClauses.push(
        `(resource.type="cloud_function" AND resource.labels.function_name=(${fnList}))`
      );
    }
    if (resourceClauses.length > 0) {
      clauses.push(`(${resourceClauses.join(" OR ")})`);
    }
  }

  if (sinceIso) {
    clauses.push(`timestamp >= "${escapeLogFilterLiteral(sinceIso)}"`);
  }

  if (minSeverity && minSeverity !== "DEFAULT") {
    clauses.push(`severity >= ${minSeverity}`);
  }

  return clauses.join(" AND ");
}

/**
 * Normalize a raw Cloud Logging entry into a structured `FunctionLogEntry`.
 */
export function parseCloudLogEntry(
  raw: any,
  serviceToFnName: Map<string, string>
): FunctionLogEntry {
  const labels = raw.resource?.labels || {};
  const entryLabels = raw.labels || {};
  const serviceName: string | undefined = labels.service_name;
  const functionName =
    (serviceName && serviceToFnName.get(serviceName)) ||
    labels.function_name ||
    serviceName ||
    "function";
  const region = labels.location || labels.region;

  let message = "";
  let jsonPayload: any = undefined;
  if (typeof raw.textPayload === "string") {
    message = raw.textPayload;
  } else if (raw.jsonPayload && typeof raw.jsonPayload === "object") {
    jsonPayload = raw.jsonPayload;
    message =
      raw.jsonPayload.message ||
      raw.jsonPayload.msg ||
      raw.jsonPayload.error ||
      JSON.stringify(raw.jsonPayload);
  } else if (raw.httpRequest) {
    message = `${raw.httpRequest.requestMethod || "HTTP"} ${raw.httpRequest.status || ""} ${raw.httpRequest.requestUrl || ""}`.trim();
  } else if (raw.protoPayload) {
    jsonPayload = raw.protoPayload;
    message = raw.protoPayload.methodName || JSON.stringify(raw.protoPayload);
  }

  let latencyMs: number | undefined;
  const rawLatency: string | undefined = raw.httpRequest?.latency;
  if (typeof rawLatency === "string" && rawLatency.endsWith("s")) {
    const secs = parseFloat(rawLatency.slice(0, -1));
    if (!isNaN(secs)) {
      latencyMs = Math.round(secs * 1000);
    }
  }

  const traceFull: string | undefined = raw.trace;
  const traceId = traceFull ? traceFull.split("/").pop() : undefined;
  const executionId =
    entryLabels.execution_id ||
    raw.jsonPayload?.executionId ||
    raw.jsonPayload?.["logging.googleapis.com/trace"] ||
    traceId;

  const isColdStart =
    typeof message === "string" &&
    (message.toLowerCase().includes("cold start") || message.includes("Starting new instance"));

  const sevRaw = String(raw.severity || "DEFAULT").toUpperCase();
  const severity: FunctionLogSeverity = (
    ["DEFAULT", "DEBUG", "INFO", "NOTICE", "WARNING", "ERROR", "CRITICAL"].includes(sevRaw)
      ? sevRaw
      : "DEFAULT"
  ) as FunctionLogSeverity;

  const isSystemLog = Boolean(
    raw.httpRequest && typeof raw.textPayload !== "string" && !raw.jsonPayload
  );

  return {
    insertId: raw.insertId || `${raw.timestamp}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: raw.timestamp || new Date().toISOString(),
    severity,
    functionName,
    serviceName,
    region,
    executionId,
    traceId,
    latencyMs,
    isColdStart,
    isSystemLog,
    message,
    jsonPayload,
    httpStatus: raw.httpRequest?.status,
  };
}

/**
 * Tail recent function execution lines from workspace `firebase-debug.log` for Emulator connections.
 */
export async function readEmulatorDebugLogs(
  targets: CloudFunctionMetadata[]
): Promise<FunctionLogEntry[]> {
  const cfg = await EmulatorService.getInstance().getPrimaryConfig();
  if (!cfg) return [];
  const logPath = path.join(cfg.rootPath, "firebase-debug.log");
  if (!fs.existsSync(logPath)) return [];

  try {
    const stat = fs.statSync(logPath);
    const readBytes = Math.min(stat.size, 64 * 1024);
    const fd = fs.openSync(logPath, "r");
    const buf = Buffer.alloc(readBytes);
    fs.readSync(fd, buf, 0, readBytes, Math.max(0, stat.size - readBytes));
    fs.closeSync(fd);

    const lines = buf.toString("utf8").split(/\r?\n/).filter(Boolean);
    const targetNames = new Set(targets.map((t) => t.shortName));
    const entries: FunctionLogEntry[] = [];

    for (let i = Math.max(0, lines.length - 120); i < lines.length; i++) {
      const line = lines[i];
      if (!line.includes("functions") && !line.includes("Beginning execution") && !line.includes("Finished")) {
        continue;
      }
      let fnName = "emulator";
      for (const name of targetNames) {
        if (line.includes(name)) {
          fnName = name;
          break;
        }
      }
      if (targetNames.size > 0 && fnName === "emulator") {
        continue;
      }
      const severity: FunctionLogSeverity =
        line.includes("[E]") || line.toLowerCase().includes("error")
          ? "ERROR"
          : line.includes("[W]") || line.toLowerCase().includes("warn")
            ? "WARNING"
            : "INFO";

      entries.push({
        insertId: `emu-${i}-${line.length}-${line.slice(0, 24)}`,
        timestamp: new Date().toISOString(),
        severity,
        functionName: fnName,
        message: line,
      });
    }
    return entries;
  } catch {
    return [];
  }
}

/**
 * Format a `FunctionLogEntry` for the VS Code Output Channel.
 */
export function formatLogOutputLine(e: FunctionLogEntry): string {
  const icon =
    e.severity === "ERROR" || e.severity === "CRITICAL"
      ? "🔴"
      : e.severity === "WARNING"
        ? "🟡"
        : e.severity === "DEBUG"
          ? "🔍"
          : "🟢";
  const time = e.timestamp.includes("T") ? e.timestamp.split("T")[1].replace("Z", "") : e.timestamp;
  const metaParts: string[] = [];
  if (e.isColdStart) metaParts.push("❄️ COLD");
  if (e.latencyMs !== undefined) metaParts.push(`${e.latencyMs}ms`);
  if (e.httpStatus !== undefined) metaParts.push(`HTTP ${e.httpStatus}`);
  if (e.traceId) metaParts.push(`trace:${e.traceId.slice(0, 8)}`);
  const meta = metaParts.length > 0 ? ` (${metaParts.join(" | ")})` : "";
  return `[${time}] ${icon} [${e.severity}] [${e.functionName}]${meta} ${e.message}`;
}
