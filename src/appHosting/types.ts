export type AppHostingBuildState =
  | "BUILDING"
  | "BUILT"
  | "DEPLOYING"
  | "READY"
  | "FAILED"
  | "STATE_UNSPECIFIED";

export type AppHostingRolloutState =
  | "QUEUED"
  | "PENDING_BUILD"
  | "PROGRESSING"
  | "PAUSED"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED"
  | "STATE_UNSPECIFIED";

export type AppHostingLogSeverity =
  | "DEFAULT"
  | "DEBUG"
  | "INFO"
  | "NOTICE"
  | "WARNING"
  | "ERROR"
  | "CRITICAL"
  | "ALERT"
  | "EMERGENCY";

export interface AppHostingPermissionError {
  status: "permission_denied" | "api_disabled" | "auth_required" | "error";
  message: string;
  gcloudCommand?: string;
}

export interface AppHostingBackend {
  name: string;
  backendId: string;
  location: string;
  uri: string;
  servingLocality?: string;
  serviceAccount?: string;
  environment?: string;
  appId?: string;
  createTime?: string;
  updateTime?: string;
  labels?: Record<string, string>;
  codebase?: {
    repository?: string;
    rootDirectory?: string;
  };
  /** Full Cloud Run v2 resource path: projects/{p}/locations/{l}/services/{s} */
  runServiceName?: string;
  /** Short Cloud Run service ID (last segment of runServiceName) */
  runServiceId?: string;
  latestRollout?: AppHostingRollout;
  latestBuild?: AppHostingBuild;
  activeTraffic?: AppHostingTraffic;
  localYamlPath?: string;
}

export interface AppHostingBuild {
  name: string;
  buildId: string;
  state: AppHostingBuildState;
  displayName?: string;
  buildLogsUri?: string;
  image?: string;
  environment?: string;
  createTime?: string;
  updateTime?: string;
  error?: {
    code?: number;
    message?: string;
  };
  source?: {
    codebase?: {
      branch?: string;
      commit?: string;
      commitMessage?: string;
      commitTime?: string;
      author?: string;
      displayName?: string;
    };
  };
}

export interface AppHostingRollout {
  name: string;
  rolloutId: string;
  state: AppHostingRolloutState;
  build?: string;
  displayName?: string;
  createTime?: string;
  updateTime?: string;
  error?: {
    code?: number;
    message?: string;
  };
}

export interface AppHostingDomain {
  name: string;
  domainId: string;
  type: "DEFAULT" | "CUSTOM";
  disabled?: boolean;
  servingState?: string;
  customDomainStatus?: {
    hostState?: string;
    ownershipState?: string;
    certState?: string;
    requiredDnsUpdates?: Array<{
      domainName?: string;
      discovered?: Array<{ records?: Array<{ rrdata?: string; type?: string; domainName?: string }> }>;
      desired?: Array<{ records?: Array<{ rrdata?: string; type?: string; domainName?: string }> }>;
    }>;
  };
  createTime?: string;
  updateTime?: string;
}

export interface AppHostingTrafficSplit {
  build: string;
  percent: number;
}

export interface AppHostingTraffic {
  name: string;
  currentSplits: AppHostingTrafficSplit[];
  targetSplits: AppHostingTrafficSplit[];
  reconciling?: boolean;
}

export interface AppHostingEnvVar {
  name: string;
  value?: string;
  secretRef?: {
    secret: string;
    version: string;
  };
}

export interface AppHostingRunSpec {
  serviceName: string;
  latestReadyRevision?: string;
  cpu?: string;
  memory?: string;
  concurrency?: number;
  minInstances?: number;
  maxInstances?: number;
  timeout?: string;
  envVars: AppHostingEnvVar[];
}

export interface AppHostingYamlEnvEntry {
  variable: string;
  value?: string;
  secret?: string;
  availability?: string[];
}

export interface AppHostingYamlConfig {
  filePath: string;
  fileName: string;
  environmentTag?: string;
  runConfig?: {
    cpu?: number;
    memoryMiB?: number;
    concurrency?: number;
    minInstances?: number;
    maxInstances?: number;
  };
  env: AppHostingYamlEnvEntry[];
}

export interface AppHostingDiscoveryResult {
  backends: AppHostingBackend[];
  localConfigs: AppHostingYamlConfig[];
  permissionError?: AppHostingPermissionError;
  isLocalOrEmulator?: boolean;
}

export interface AppHostingMetricsSummary {
  requests24h: number;
  errors24h: number;
  errorRate: number;
  latencyP50Ms?: number;
  latencyP95Ms?: number;
  activeInstances?: number;
  hourlyRequests: number[];
  hourlyErrors: number[];
  fetchedAt: number;
}

export interface AppHostingMetricsResult {
  status: "ok" | "api_disabled" | "permission_denied" | "error";
  metrics?: AppHostingMetricsSummary;
  errorMessage?: string;
  gcloudCommand?: string;
}

export interface AppHostingLogEntry {
  timestamp: string;
  severity: AppHostingLogSeverity;
  text: string;
  insertId: string;
  trace?: string;
  revision?: string;
  httpRequest?: {
    requestMethod?: string;
    requestUrl?: string;
    status?: number;
    latency?: string;
  };
}

export interface AppHostingBackendDetails {
  backendId: string;
  builds: AppHostingBuild[];
  rollouts: AppHostingRollout[];
  domains: AppHostingDomain[];
  traffic?: AppHostingTraffic;
  runSpec?: AppHostingRunSpec;
  metricsResult?: AppHostingMetricsResult;
}
