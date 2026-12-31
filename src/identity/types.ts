export type CollectorStatusKind =
  | "ok"
  | "permission_denied"
  | "api_disabled"
  | "auth_required"
  | "error";

export interface CollectorStatus {
  status: CollectorStatusKind;
  message?: string;
  gcloudCommand?: string;
  requiredRole?: string;
}

export type GcpServiceCategory =
  | "data_firebase"
  | "compute_runtime"
  | "security_iam"
  | "observability"
  | "networking"
  | "other";

export interface EnabledGcpService {
  name: string;
  serviceName: string;
  title: string;
  category: GcpServiceCategory;
}

export type ServiceAccountKeyAgeStatus =
  | "fresh"
  | "aging"
  | "overdue"
  | "expired"
  | "disabled";

export interface ServiceAccountKeyInfo {
  name: string;
  keyId: string;
  validAfterTime?: string;
  validBeforeTime?: string;
  disabled: boolean;
  keyAlgorithm?: string;
  ageDays: number | null;
  ageStatus: ServiceAccountKeyAgeStatus;
  consoleUrl: string;
}

export type IamRoleSeverity =
  | "primitive"
  | "broad_admin"
  | "sensitive"
  | "standard";

export interface IamRoleBindingInfo {
  role: string;
  hasCondition: boolean;
  conditionTitle?: string;
  conditionExpression?: string;
  severity: IamRoleSeverity;
}

export type ServiceAccountKind =
  | "custom"
  | "default_compute"
  | "default_appengine"
  | "firebase_adminsdk"
  | "google_managed";

export interface NamingAuditResult {
  status: "good" | "warning" | "poor" | "exempt";
  issues: string[];
  suggestedName?: string;
  suggestedDescription?: string;
}

export interface PrivilegeAuditResult {
  status: "minimal" | "review" | "overprivileged";
  primitiveRoles: string[];
  broadAdminRoles: string[];
  suggestions: string[];
}

export interface ServiceAccountAuditItem {
  email: string;
  accountId: string;
  uniqueId: string;
  displayName: string;
  description: string;
  disabled: boolean;
  kind: ServiceAccountKind;
  roles: IamRoleBindingInfo[];
  userManagedKeys: ServiceAccountKeyInfo[];
  keyCountWarning: boolean;
  namingAudit: NamingAuditResult;
  privilegeAudit: PrivilegeAuditResult;
  consoleDetailsUrl: string;
  consoleKeysUrl: string;
  consoleLogsUrl: string;
}

export type IdentityRecommendationBenefit =
  | "keyless_access"
  | "auditability"
  | "abac"
  | "least_privilege"
  | "naming_hygiene";

export interface IdentityRecommendation {
  id: string;
  severity: "critical" | "high" | "medium" | "info";
  category:
    | "keyless_migration"
    | "key_hygiene"
    | "least_privilege"
    | "naming_hygiene"
    | "default_sa";
  benefits: IdentityRecommendationBenefit[];
  title: string;
  summary: string;
  affectedAccounts: string[];
  consoleUrl?: string;
  consoleLabel?: string;
  gcloudCommand?: string;
}

export interface FederatedMemberInfo {
  member: string;
  roles: IamRoleBindingInfo[];
}

export interface IdentityPostureSummary {
  postureScore: number;
  totalServiceAccounts: number;
  customServiceAccounts: number;
  accountsWithStaticKeys: number;
  totalUserManagedKeys: number;
  overdueKeysCount: number;
  overprivilegedAccountsCount: number;
  namingIssueAccountsCount: number;
  enabledServicesCount: number;
  iamPolicyMemberCount: number;
}

export interface IdentityPostureReport {
  connectionId: string;
  connectionName: string;
  projectId: string;
  generatedAt: string;
  collectors: {
    services: CollectorStatus;
    serviceAccounts: CollectorStatus;
    keys: CollectorStatus;
    iamPolicy: CollectorStatus;
  };
  summary: IdentityPostureSummary;
  enabledServices: EnabledGcpService[];
  serviceAccounts: ServiceAccountAuditItem[];
  federatedMembers: FederatedMemberInfo[];
  recommendations: IdentityRecommendation[];
}

export interface RawServiceAccount {
  email: string;
  uniqueId?: string;
  displayName?: string;
  description?: string;
  disabled?: boolean;
}

export interface RawServiceAccountKey {
  name: string;
  validAfterTime?: string;
  validBeforeTime?: string;
  disabled?: boolean;
  keyAlgorithm?: string;
}

export interface RawIamPolicyBinding {
  role: string;
  members?: string[];
  condition?: {
    title?: string;
    description?: string;
    expression?: string;
  };
}

export interface RawIamPolicy {
  version?: number;
  bindings?: RawIamPolicyBinding[];
}

export interface AnalyzeIdentityPostureInput {
  connectionId: string;
  connectionName: string;
  projectId: string;
  generatedAt?: string;
  nowMs?: number;
  customNamingPattern?: string;
  collectors: IdentityPostureReport["collectors"];
  enabledServices: EnabledGcpService[];
  rawServiceAccounts: RawServiceAccount[];
  keysByEmail: Record<string, RawServiceAccountKey[]>;
  iamPolicy?: RawIamPolicy;
}

export interface MinimalPrivilegeBlueprintParams {
  projectId: string;
  workload: string;
  serviceType: string;
  env: string;
  owner?: string;
  roles: string[];
}

export interface MinimalPrivilegeBlueprintResult {
  accountId: string;
  email: string;
  displayName: string;
  description: string;
  gcloudScript: string;
  terraformHcl: string;
}
