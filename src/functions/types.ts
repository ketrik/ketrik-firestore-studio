export type CloudFunctionGen = "GEN_2" | "GEN_1";

export type CloudFunctionState =
  | "ACTIVE"
  | "DEPLOYING"
  | "FAILED"
  | "DELETING"
  | "UNKNOWN";

export type FunctionTriggerKind =
  | "firestore"
  | "https"
  | "callable"
  | "schedule"
  | "pubsub"
  | "storage"
  | "auth"
  | "eventarc"
  | "unknown";

export type FirestoreTriggerOperation = "CREATE" | "UPDATE" | "DELETE" | "WRITE";

export interface FirestoreTriggerInfo {
  eventType: string;
  operation: FirestoreTriggerOperation;
  database: string;
  documentPattern: string;
  withAuthContext: boolean;
  region?: string;
}

export interface CloudFunctionSecretEnv {
  key: string;
  projectId: string;
  secret: string;
  version: string;
}

export interface FunctionSourceLocation {
  filePath: string;
  line: number;
  exportedName: string;
  triggerHint?: FunctionTriggerKind;
  documentPatternHint?: string;
  operationHint?: FirestoreTriggerOperation;
  scheduleHint?: string;
}

export interface FunctionMetrics24h {
  invocations: number;
  errors: number;
  errorRatePercent: number;
  p95LatencyMs?: number;
}

export interface FunctionResourceUsage24h {
  memoryP95Percent?: number; // 0..100
  cpuP95Percent?: number; // 0..100
  peakInstances?: number;
  fetchedAt: number;
}

export interface FunctionMetricsResult {
  metrics: Map<string, FunctionMetrics24h>;
  status: "ok" | "permission_denied" | "api_disabled" | "error";
  errorMessage?: string;
  gcloudCommand?: string;
}

export interface CloudSchedulerInfo {
  jobName: string;
  schedule: string;
  timeZone?: string;
  state?: string;
  lastAttemptTime?: string;
  scheduleTime?: string;
  lastStatusCode?: number;
  lastStatusMessage?: string;
}

export interface CloudFunctionMetadata {
  name: string;
  shortName: string;
  region: string;
  environment: CloudFunctionGen;
  state: CloudFunctionState;
  description?: string;
  updateTime?: string;
  runtime?: string;
  entryPoint?: string;
  uri?: string;
  cloudRunService?: string;
  serviceAccountEmail?: string;
  availableMemory?: string;
  availableCpu?: string;
  timeoutSeconds?: number;
  maxInstanceCount?: number;
  minInstanceCount?: number;
  maxInstanceRequestConcurrency?: number;
  ingressSettings?: string;
  vpcConnector?: string;
  environmentVariables?: Record<string, string>;
  secretEnvironmentVariables?: CloudFunctionSecretEnv[];
  labels?: Record<string, string>;
  triggerKind: FunctionTriggerKind;
  triggerSummary: string;
  firestoreTrigger?: FirestoreTriggerInfo;
  scheduleInfo?: CloudSchedulerInfo;
  eventTriggerRaw?: any;
  sourceLocation?: FunctionSourceLocation;
  syncStatus?: "Synced" | "Cloud Only" | "Local Only";
  metrics24h?: FunctionMetrics24h;
  isEmulated?: boolean;
}

export type FunctionLogSeverity =
  | "DEFAULT"
  | "DEBUG"
  | "INFO"
  | "NOTICE"
  | "WARNING"
  | "ERROR"
  | "CRITICAL";

export interface FunctionLogEntry {
  insertId: string;
  timestamp: string;
  severity: FunctionLogSeverity;
  functionName: string;
  serviceName?: string;
  region?: string;
  executionId?: string;
  traceId?: string;
  latencyMs?: number;
  isColdStart?: boolean;
  isSystemLog?: boolean;
  message: string;
  jsonPayload?: any;
  httpStatus?: number;
}

export interface PermissionErrorInfo {
  message: string;
  gcloudCommand: string;
}

export interface RateLimitErrorInfo {
  message: string;
  retryAfterSeconds: number;
}

export interface FunctionsDiscoveryResult {
  functions: CloudFunctionMetadata[];
  localOnlyFunctions: CloudFunctionMetadata[];
  permissionError?: PermissionErrorInfo;
  sourceDir?: string;
}

export interface InvokeFunctionOptions {
  method: string;
  pathSuffix?: string;
  headers?: Record<string, string>;
  body?: string;
  isCallable?: boolean;
  authMode?: "none" | "oidc" | "firebaseUser";
  uid?: string;
  customBearerToken?: string;
  cloudEvent?: {
    operation: FirestoreTriggerOperation;
    docPath: string;
    beforeData?: any;
    afterData?: any;
  };
}

export interface InvokeFunctionResult {
  status: number;
  statusText: string;
  durationMs: number;
  responseHeaders: Record<string, string>;
  bodyText: string;
  url: string;
}

export type CloudFunctionIngressSettings =
  | "ALLOW_ALL"
  | "ALLOW_INTERNAL_ONLY"
  | "ALLOW_INTERNAL_AND_GCLB";

export interface CloudFunctionComputeUpdate {
  runtime?: string;
  availableMemory?: string;
  availableCpu?: string; // empty string clears/auto on Gen 2
  timeoutSeconds?: number;
  minInstanceCount?: number;
  maxInstanceCount?: number; // 0 means auto/unconfigured
  maxInstanceRequestConcurrency?: number;
  ingressSettings?: CloudFunctionIngressSettings;
}
