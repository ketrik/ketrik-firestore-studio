import {
  CloudFunctionGen,
  CloudFunctionMetadata,
  CloudFunctionSecretEnv,
  CloudFunctionState,
  FirestoreTriggerInfo,
  FirestoreTriggerOperation,
  FunctionTriggerKind,
} from "./types";

/**
 * Parse a Cloud Functions v2 (or legacy v1) API resource into normalized metadata.
 */
export function parseRawCloudFunction(raw: any): CloudFunctionMetadata {
  const fullName: string = raw.name || "";
  const parts = fullName.split("/");
  const locIdx = parts.indexOf("locations");
  const region = locIdx >= 0 && parts[locIdx + 1] ? parts[locIdx + 1] : "us-central1";
  const shortName = parts[parts.length - 1] || fullName;

  const environment: CloudFunctionGen = raw.environment === "GEN_1" ? "GEN_1" : "GEN_2";
  const rawState = String(raw.state || "UNKNOWN").toUpperCase();
  const state: CloudFunctionState =
    rawState === "ACTIVE" ||
    rawState === "DEPLOYING" ||
    rawState === "FAILED" ||
    rawState === "DELETING"
      ? (rawState as CloudFunctionState)
      : "UNKNOWN";

  const serviceConfig = raw.serviceConfig || {};
  const buildConfig = raw.buildConfig || {};
  const labels: Record<string, string> = raw.labels || {};

  const cloudRunServiceFull: string | undefined = serviceConfig.service;
  const cloudRunService = cloudRunServiceFull
    ? cloudRunServiceFull.split("/").pop()
    : environment === "GEN_2"
      ? shortName.toLowerCase().replace(/_/g, "-")
      : undefined;

  const uri: string | undefined = serviceConfig.uri || raw.httpsTrigger?.url || undefined;

  const secretEnvironmentVariables: CloudFunctionSecretEnv[] = Array.isArray(
    serviceConfig.secretEnvironmentVariables
  )
    ? serviceConfig.secretEnvironmentVariables.map((s: any) => ({
        key: s.key || "",
        projectId: s.projectId || "",
        secret: s.secret || "",
        version: s.version || "latest",
      }))
    : [];

  let triggerKind: FunctionTriggerKind = "unknown";
  let triggerSummary = "Unknown Trigger";
  let firestoreTrigger: FirestoreTriggerInfo | undefined;

  if (raw.eventTrigger) {
    const eventType: string = raw.eventTrigger.eventType || "";
    const lowerType = eventType.toLowerCase();

    if (lowerType.includes("firestore.document") || lowerType.includes("cloud.firestore")) {
      triggerKind = "firestore";
      firestoreTrigger = parseFirestoreEventTrigger(raw.eventTrigger);
      triggerSummary = `${firestoreTrigger.operation} ${firestoreTrigger.documentPattern}`;
    } else if (lowerType.includes("pubsub")) {
      triggerKind = "pubsub";
      const topic = raw.eventTrigger.pubsubTopic?.split("/").pop() || "topic";
      triggerSummary = `Pub/Sub: ${topic}`;
    } else if (lowerType.includes("storage")) {
      triggerKind = "storage";
      const bucketFilter = (raw.eventTrigger.eventFilters || []).find(
        (f: any) => f.attribute === "bucket"
      );
      const evtShort = eventType.split(".").pop() || "event";
      triggerSummary = bucketFilter?.value
        ? `Storage (${evtShort}): ${bucketFilter.value}`
        : `Storage: ${evtShort}`;
    } else if (lowerType.includes("firebase.auth") || lowerType.includes("identityplatform")) {
      triggerKind = "auth";
      triggerSummary = `Auth: ${eventType.split(".").pop() || eventType}`;
    } else if (lowerType.includes("scheduler")) {
      triggerKind = "schedule";
      triggerSummary = "Cloud Scheduler";
    } else {
      triggerKind = "eventarc";
      triggerSummary = eventType || "Eventarc Trigger";
    }
  } else if (uri) {
    if (labels["deployment-callable"] === "true") {
      triggerKind = "callable";
      triggerSummary = "Firebase Callable (onCall)";
    } else if (labels["deployment-scheduled"] === "true") {
      triggerKind = "schedule";
      triggerSummary = "Scheduled Function";
    } else {
      triggerKind = "https";
      triggerSummary = "HTTPS Trigger";
    }
  }

  return {
    name: fullName,
    shortName,
    region,
    environment,
    state,
    description: raw.description,
    updateTime: raw.updateTime,
    runtime: buildConfig.runtime,
    entryPoint: buildConfig.entryPoint,
    uri,
    cloudRunService,
    serviceAccountEmail: serviceConfig.serviceAccountEmail,
    availableMemory: serviceConfig.availableMemory,
    availableCpu: serviceConfig.availableCpu,
    timeoutSeconds: serviceConfig.timeoutSeconds,
    maxInstanceCount: serviceConfig.maxInstanceCount,
    minInstanceCount: serviceConfig.minInstanceCount,
    maxInstanceRequestConcurrency: serviceConfig.maxInstanceRequestConcurrency,
    ingressSettings: serviceConfig.ingressSettings,
    vpcConnector: serviceConfig.vpcConnector,
    environmentVariables: serviceConfig.environmentVariables,
    secretEnvironmentVariables,
    labels,
    triggerKind,
    triggerSummary,
    firestoreTrigger,
    eventTriggerRaw: raw.eventTrigger,
  };
}

/**
 * Parse Eventarc (or legacy v1) Firestore eventTrigger metadata into normalized database/path fields.
 */
export function parseFirestoreEventTrigger(eventTrigger: any): FirestoreTriggerInfo {
  const eventType: string = eventTrigger?.eventType || "";
  const lowerType = eventType.toLowerCase();
  const withAuthContext = lowerType.includes("withauthcontext");

  let operation: FirestoreTriggerOperation = "WRITE";
  if (lowerType.includes(".created") || lowerType.endsWith(".create")) {
    operation = "CREATE";
  } else if (lowerType.includes(".updated") || lowerType.endsWith(".update")) {
    operation = "UPDATE";
  } else if (lowerType.includes(".deleted") || lowerType.endsWith(".delete")) {
    operation = "DELETE";
  }

  const filters: Array<{ attribute?: string; value?: string; operator?: string }> =
    Array.isArray(eventTrigger?.eventFilters) ? eventTrigger.eventFilters : [];

  let database = "(default)";
  let documentPattern = "";

  for (const f of filters) {
    if (f.attribute === "database" && f.value) {
      database = f.value;
    } else if (f.attribute === "document" && f.value) {
      documentPattern = f.value;
    }
  }

  // Legacy v1 fallback: eventTrigger.resource = "projects/.../databases/(default)/documents/orders/{orderId}"
  if (!documentPattern && typeof eventTrigger?.resource === "string") {
    const idx = eventTrigger.resource.indexOf("/documents/");
    if (idx !== -1) {
      documentPattern = eventTrigger.resource.slice(idx + "/documents/".length);
    }
    const dbMatch = eventTrigger.resource.match(/\/databases\/([^/]+)\//);
    if (dbMatch && dbMatch[1]) {
      database = dbMatch[1];
    }
  }

  return {
    eventType,
    operation,
    database,
    documentPattern: documentPattern.replace(/^\/+|\/+$/g, ""),
    withAuthContext,
    region: eventTrigger?.triggerRegion,
  };
}

/**
 * Filter functions that trigger on a specific Firestore collection path in the active database.
 */
export function filterTriggersForCollection(
  functions: CloudFunctionMetadata[],
  databaseId: string,
  collectionPath: string
): CloudFunctionMetadata[] {
  return functions.filter((fn) => {
    if (fn.triggerKind !== "firestore" || !fn.firestoreTrigger) return false;
    const fnDb = fn.firestoreTrigger.database || "(default)";
    if (fnDb !== "*" && fnDb !== databaseId) return false;
    return matchesFirestorePattern(fn.firestoreTrigger.documentPattern, collectionPath, "collection");
  });
}

/**
 * Filter functions that trigger on a specific Firestore document path in the active database.
 */
export function filterTriggersForDocument(
  functions: CloudFunctionMetadata[],
  databaseId: string,
  docPath: string
): CloudFunctionMetadata[] {
  return functions.filter((fn) => {
    if (fn.triggerKind !== "firestore" || !fn.firestoreTrigger) return false;
    const fnDb = fn.firestoreTrigger.database || "(default)";
    if (fnDb !== "*" && fnDb !== databaseId) return false;
    return matchesFirestorePattern(fn.firestoreTrigger.documentPattern, docPath, "document");
  });
}

/**
 * Match an Eventarc Firestore document template (e.g. `orders/{orderId}`,
 * `orgs/{orgId}/invoices/{invoiceId}`, `{col=**}/audit/{id}`) against a collection or document path.
 */
export function matchesFirestorePattern(
  pattern: string,
  targetPath: string,
  mode: "collection" | "document"
): boolean {
  const cleanPattern = (pattern || "").replace(/^\/+|\/+$/g, "").replace(/^documents\//, "");
  const cleanTarget = (targetPath || "").replace(/^\/+|\/+$/g, "");
  if (!cleanPattern || !cleanTarget) {
    return false;
  }

  const patSegs = cleanPattern.split("/").filter(Boolean);
  const targetSegs = cleanTarget.split("/").filter(Boolean);

  if (mode === "collection") {
    if (patSegs.length === 0) return false;
    const colPatternSegs =
      patSegs.length >= 2 && patSegs.length % 2 === 0
        ? patSegs.slice(0, -1)
        : patSegs[patSegs.length - 1].startsWith("{") && patSegs.length > 1
          ? patSegs.slice(0, -1)
          : patSegs;
    return matchSegments(colPatternSegs, targetSegs);
  }

  return matchSegments(patSegs, targetSegs);
}

function matchSegments(patternSegs: string[], targetSegs: string[]): boolean {
  const memo = new Map<string, boolean>();
  const dp = (pi: number, ti: number): boolean => {
    const key = `${pi}:${ti}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;

    let res = false;
    if (pi === patternSegs.length && ti === targetSegs.length) {
      res = true;
    } else if (pi < patternSegs.length) {
      const seg = patternSegs[pi];
      if (/^\{[^}=]+=\*\*\}$/.test(seg) || seg === "**") {
        for (let k = ti; k <= targetSegs.length; k++) {
          if (dp(pi + 1, k)) {
            res = true;
            break;
          }
        }
      } else if (ti < targetSegs.length) {
        const isSingleWildcard = /^\{[^}]+\}$/.test(seg) || seg === "*";
        if (isSingleWildcard || seg === targetSegs[ti]) {
          res = dp(pi + 1, ti + 1);
        }
      }
    }

    memo.set(key, res);
    return res;
  };

  return dp(0, 0);
}
