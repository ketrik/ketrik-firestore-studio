import {
  AnalyzeIdentityPostureInput,
  FederatedMemberInfo,
  GcpServiceCategory,
  IamRoleBindingInfo,
  IamRoleSeverity,
  IdentityPostureReport,
  IdentityPostureSummary,
  IdentityRecommendation,
  MinimalPrivilegeBlueprintParams,
  MinimalPrivilegeBlueprintResult,
  NamingAuditResult,
  PrivilegeAuditResult,
  ServiceAccountAuditItem,
  ServiceAccountKeyAgeStatus,
  ServiceAccountKeyInfo,
  ServiceAccountKind,
} from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

const GENERIC_BASE_NAMES = new Set([
  "test",
  "temp",
  "tmp",
  "demo",
  "dev",
  "prod",
  "default",
  "admin",
  "sa",
  "my-sa",
  "service-account",
  "new-account",
  "user",
  "app",
  "vm",
  "bot",
]);

const GENERIC_NAME_RE =
  /^(?:test|temp|tmp|demo|dev|prod|default|admin|sa|my-sa|service-account|new-account|user|app|vm|bot)(?:-(?:sa|account|key|bot|app|vm|test|temp|dev|prod))?(?:-[a-f0-9]{1,8}|-\d{1,8}|\d{1,6})?$/i;

const PRIMITIVE_ROLES = new Set([
  "roles/owner",
  "roles/editor",
  "roles/viewer",
  "roles/browser",
]);

const EXPLICIT_BROAD_ADMIN_ROLES = new Set([
  "roles/iam.securityAdmin",
  "roles/iam.serviceAccountKeyAdmin",
  "roles/resourcemanager.projectIamAdmin",
  "roles/datastore.owner",
  "roles/storage.admin",
  "roles/secretmanager.admin",
  "roles/run.admin",
  "roles/cloudfunctions.admin",
]);

const SENSITIVE_ROLES = new Set([
  "roles/iam.serviceAccountTokenCreator",
  "roles/iam.serviceAccountUser",
  "roles/iam.workloadIdentityUser",
  "roles/secretmanager.secretAccessor",
]);

export function extractAccountId(email: string): string {
  const atIdx = email.indexOf("@");
  return atIdx > 0 ? email.slice(0, atIdx) : email;
}

export function extractKeyId(keyName: string): string {
  const slashIdx = keyName.lastIndexOf("/");
  return slashIdx >= 0 ? keyName.slice(slashIdx + 1) : keyName;
}

export function classifyServiceAccountKind(
  email: string,
  projectId: string
): ServiceAccountKind {
  const lower = email.trim().toLowerCase();
  const normalizedProject = projectId.trim().toLowerCase();

  if (/^\d+-compute@developer\.gserviceaccount\.com$/i.test(lower)) {
    return "default_compute";
  }
  if (normalizedProject && lower === `${normalizedProject}@appspot.gserviceaccount.com`) {
    return "default_appengine";
  }
  if (/^firebase-adminsdk-[^@]+@/i.test(lower)) {
    return "firebase_adminsdk";
  }
  if (
    /^service-\d+@.*\.iam\.gserviceaccount\.com$/i.test(lower) ||
    lower.endsWith("@cloudservices.gserviceaccount.com") ||
    lower.endsWith("@cloudbuild.gserviceaccount.com")
  ) {
    return "google_managed";
  }
  return "custom";
}

export function classifyEnabledServiceCategory(serviceName: string): GcpServiceCategory {
  const s = serviceName.toLowerCase();

  if (
    s.includes("firestore") ||
    s.includes("datastore") ||
    s.includes("firebase") ||
    s.includes("identitytoolkit") ||
    s.includes("securetoken") ||
    s.includes("storage") ||
    s.includes("bigquery") ||
    s.includes("sqladmin") ||
    s.includes("spanner") ||
    s.includes("bigtable") ||
    s.includes("redis") ||
    s.includes("pubsub")
  ) {
    return "data_firebase";
  }

  if (
    s.includes("compute") ||
    s.includes("container") ||
    s.includes("cloudfunctions") ||
    s.includes("run.") ||
    s.includes("appengine") ||
    s.includes("cloudbuild") ||
    s.includes("artifactregistry") ||
    s.includes("cloudscheduler") ||
    s.includes("cloudtasks") ||
    s.includes("workflows") ||
    s.includes("eventarc")
  ) {
    return "compute_runtime";
  }

  if (
    s.includes("iam") ||
    s.includes("secretmanager") ||
    s.includes("cloudkms") ||
    s.includes("sts.") ||
    s.includes("cloudresourcemanager") ||
    s.includes("orgpolicy") ||
    s.includes("securitycenter") ||
    s.includes("recommender") ||
    s.includes("cloudasset") ||
    s.includes("accesscontextmanager") ||
    s.includes("serviceusage")
  ) {
    return "security_iam";
  }

  if (
    s.includes("logging") ||
    s.includes("monitoring") ||
    s.includes("cloudtrace") ||
    s.includes("cloudprofiler") ||
    s.includes("clouderrorreporting")
  ) {
    return "observability";
  }

  if (
    s.includes("network") ||
    s.includes("dns") ||
    s.includes("vpcaccess") ||
    s.includes("servicenetworking") ||
    s.includes("certificatemanager") ||
    s.includes("iap.")
  ) {
    return "networking";
  }

  return "other";
}

export function evaluateKeyAge(
  key: { validAfterTime?: string; validBeforeTime?: string; disabled?: boolean },
  nowMs: number = Date.now()
): { ageDays: number | null; ageStatus: ServiceAccountKeyAgeStatus } {
  let ageDays: number | null = null;
  if (key.validAfterTime) {
    const startMs = Date.parse(key.validAfterTime);
    if (Number.isFinite(startMs)) {
      ageDays = Math.max(0, Math.floor((nowMs - startMs) / DAY_MS));
    }
  }

  if (key.disabled) {
    return { ageDays, ageStatus: "disabled" };
  }

  if (key.validBeforeTime) {
    const expiryDate = new Date(key.validBeforeTime);
    const expiryMs = expiryDate.getTime();
    if (
      Number.isFinite(expiryMs) &&
      expiryDate.getUTCFullYear() < 9999 &&
      expiryMs < nowMs
    ) {
      return { ageDays, ageStatus: "expired" };
    }
  }

  if (ageDays !== null) {
    if (ageDays > 90) {
      return { ageDays, ageStatus: "overdue" };
    }
    if (ageDays >= 30) {
      return { ageDays, ageStatus: "aging" };
    }
  }

  return { ageDays, ageStatus: "fresh" };
}

export function classifyRoleSeverity(role: string): IamRoleSeverity {
  if (PRIMITIVE_ROLES.has(role)) {
    return "primitive";
  }
  if (EXPLICIT_BROAD_ADMIN_ROLES.has(role)) {
    return "broad_admin";
  }
  if (/(?:\.admin|Admin)$/.test(role) && !/viewer|user/i.test(role)) {
    return "broad_admin";
  }
  if (SENSITIVE_ROLES.has(role)) {
    return "sensitive";
  }
  return "standard";
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildSanitizedAccountId(
  workload: string,
  serviceType: string,
  env: string
): string {
  const w = sanitizeSlug(workload) || "workload";
  const s = sanitizeSlug(serviceType) || "app";
  const e = sanitizeSlug(env) || "prod";
  const suffix = `-${s}-${e}-sa`;

  let candidate = `${w}${suffix}`.replace(/-+/g, "-").replace(/^-+/, "");
  if (candidate.length > 30) {
    const maxWorkloadLen = Math.max(1, 30 - suffix.length);
    const trimmedW = w.slice(0, maxWorkloadLen).replace(/-+$/g, "") || "app";
    candidate = `${trimmedW}${suffix}`;
  }
  if (candidate.length > 30) {
    candidate = candidate.slice(0, 30).replace(/-+$/g, "");
  }
  if (!/^[a-z]/.test(candidate)) {
    candidate = `sa-${candidate}`.slice(0, 30).replace(/-+$/g, "");
  }
  if (candidate.length < 6) {
    candidate = `${candidate}-app-sa`.slice(0, 30);
    if (candidate.length < 6) {
      candidate = candidate.padEnd(6, "0");
    }
  }
  return candidate;
}

function suggestNameFromAccount(accountId: string, displayName: string): string {
  const source =
    displayName && displayName.trim().length > 0 && !GENERIC_NAME_RE.test(displayName.trim())
      ? displayName
      : accountId;

  const cleaned = sanitizeSlug(
    source
      .replace(/(?:^|-)(?:sa|service-account)(?=-|$)/gi, "")
      .replace(/-[a-f0-9]{6,}$/i, "")
      .replace(/-\d{3,}$/i, "")
  );

  const workload = cleaned && !GENERIC_BASE_NAMES.has(cleaned) ? cleaned : "workload";
  return buildSanitizedAccountId(workload, "svc", "env");
}

export function auditServiceAccountNaming(
  sa: {
    accountId: string;
    displayName: string;
    description: string;
    kind: ServiceAccountKind;
  },
  customRegex?: string
): NamingAuditResult {
  if (
    sa.kind === "default_compute" ||
    sa.kind === "default_appengine" ||
    sa.kind === "google_managed"
  ) {
    return { status: "exempt", issues: [] };
  }

  if (sa.kind === "firebase_adminsdk") {
    return {
      status: "warning",
      issues: [
        "Auto-generated Firebase Admin SDK accounts have opaque IDs and commonly accumulate static keys. Migrate workloads to dedicated, meaningfully named keyless service accounts or Workload Identity Federation.",
      ],
      suggestedName: buildSanitizedAccountId("firebase", "app", "prod"),
      suggestedDescription:
        "Purpose: <workload> | Service: Firebase/Firestore | Env: <env> | Owner: <team>",
    };
  }

  const issues: string[] = [];
  let severe = false;
  const id = sa.accountId.trim().toLowerCase();

  if (GENERIC_BASE_NAMES.has(id) || GENERIC_NAME_RE.test(id)) {
    issues.push(
      `Name '${sa.accountId}' is overly generic and does not clearly describe the workload, service, or environment.`
    );
    severe = true;
  } else if (/-[a-f0-9]{6,}$/i.test(id) || /-\d{3,}$/.test(id)) {
    issues.push(
      `Name '${sa.accountId}' ends with a cryptic numeric or hex suffix; prefer deterministic '<workload>-<service>-<env>-sa' naming.`
    );
    severe = true;
  } else if (!id.includes("-") && id.length < 10) {
    issues.push(
      `Name '${sa.accountId}' is a short single token without clear structure; consider '<workload>-<service>-<env>-sa'.`
    );
  }

  if (customRegex && customRegex.trim().length > 0) {
    try {
      const re = new RegExp(customRegex.trim());
      if (!re.test(sa.accountId)) {
        issues.push(
          `Does not match configured naming pattern: /${customRegex.trim()}/.`
        );
        severe = true;
      }
    } catch {
      // Ignore invalid user-supplied regex so auditing never crashes
    }
  }

  if (!sa.displayName || sa.displayName.trim().length === 0) {
    issues.push("Missing display name (helps operators identify purpose in IAM lists).");
  }
  if (!sa.description || sa.description.trim().length === 0) {
    issues.push("Missing description (document workload purpose, owning team, and environment).");
  }

  if (issues.length === 0) {
    return { status: "good", issues: [] };
  }

  return {
    status: severe ? "poor" : "warning",
    issues,
    suggestedName: suggestNameFromAccount(sa.accountId, sa.displayName),
    suggestedDescription:
      "Purpose: <workload> | Service: <service> | Env: <dev|staging|prod> | Owner: <team-email>",
  };
}

export function auditServiceAccountPrivileges(sa: {
  kind: ServiceAccountKind;
  roles: IamRoleBindingInfo[];
}): PrivilegeAuditResult {
  const primitiveRoles = Array.from(
    new Set(sa.roles.filter((r) => r.severity === "primitive").map((r) => r.role))
  );
  const broadAdminRoles = Array.from(
    new Set(sa.roles.filter((r) => r.severity === "broad_admin").map((r) => r.role))
  );
  const unconditionedCount = sa.roles.filter((r) => !r.hasCondition).length;
  const suggestions: string[] = [];

  const hasOwnerOrEditor =
    primitiveRoles.includes("roles/owner") || primitiveRoles.includes("roles/editor");
  const defaultWithEditor =
    (sa.kind === "default_compute" || sa.kind === "default_appengine") &&
    primitiveRoles.includes("roles/editor");

  if (hasOwnerOrEditor) {
    suggestions.push(
      "Replace primitive roles (roles/owner, roles/editor) with scoped least-privilege roles such as roles/datastore.user and roles/logging.logWriter."
    );
  }
  if (defaultWithEditor) {
    suggestions.push(
      "Do NOT delete the default service account; instead strip roles/editor, move workloads to dedicated minimal-privilege SAs, and enforce constraints/iam.automaticIamGrantsForDefaultServiceAccounts."
    );
  }
  if (broadAdminRoles.length > 0) {
    suggestions.push(
      `Review broad admin role(s) (${broadAdminRoles.join(", ")}); scope bindings to specific resources or apply IAM Conditions (ABAC).`
    );
  }
  if (primitiveRoles.includes("roles/viewer")) {
    suggestions.push(
      "Replace project-wide roles/viewer with service-specific viewer roles (e.g., roles/datastore.viewer)."
    );
  }
  if (unconditionedCount > 8) {
    suggestions.push(
      `${unconditionedCount} project-level role bindings lack IAM Conditions. Consider splitting workloads or scoping access with resource-level bindings and ABAC conditions.`
    );
  }

  let status: PrivilegeAuditResult["status"] = "minimal";
  if (hasOwnerOrEditor || defaultWithEditor || broadAdminRoles.length >= 2) {
    status = "overprivileged";
  } else if (
    broadAdminRoles.length === 1 ||
    primitiveRoles.includes("roles/viewer") ||
    unconditionedCount > 8
  ) {
    status = "review";
  }

  return { status, primitiveRoles, broadAdminRoles, suggestions };
}

export function buildConsoleUrls(
  projectId: string,
  email: string,
  uniqueId: string
): {
  consoleDetailsUrl: string;
  consoleKeysUrl: string;
  consoleLogsUrl: string;
} {
  const targetId = encodeURIComponent(uniqueId || email);
  const encodedProject = encodeURIComponent(projectId);
  const logQuery = encodeURIComponent(
    `protoPayload.authenticationInfo.principalEmail="${email}"`
  );
  return {
    consoleDetailsUrl: `https://console.cloud.google.com/iam-admin/serviceaccounts/details/${targetId}?project=${encodedProject}`,
    consoleKeysUrl: `https://console.cloud.google.com/iam-admin/serviceaccounts/details/${targetId}/keys?project=${encodedProject}`,
    consoleLogsUrl: `https://console.cloud.google.com/logs/query;query=${logQuery}?project=${encodedProject}`,
  };
}

function buildRoleMapFromPolicy(iamPolicy?: AnalyzeIdentityPostureInput["iamPolicy"]): {
  saRoles: Map<string, IamRoleBindingInfo[]>;
  federatedMap: Map<string, IamRoleBindingInfo[]>;
  memberSet: Set<string>;
} {
  const saRoles = new Map<string, IamRoleBindingInfo[]>();
  const federatedMap = new Map<string, IamRoleBindingInfo[]>();
  const memberSet = new Set<string>();

  for (const binding of iamPolicy?.bindings || []) {
    const role = binding.role;
    const hasCondition = Boolean(binding.condition?.expression);
    const roleInfo: IamRoleBindingInfo = {
      role,
      hasCondition,
      conditionTitle: binding.condition?.title,
      conditionExpression: binding.condition?.expression,
      severity: classifyRoleSeverity(role),
    };

    for (const member of binding.members || []) {
      memberSet.add(member);
      if (member.startsWith("serviceAccount:")) {
        const email = member.slice("serviceAccount:".length).toLowerCase();
        const existing = saRoles.get(email) || [];
        existing.push(roleInfo);
        saRoles.set(email, existing);
      } else if (
        member.startsWith("principal://") ||
        member.startsWith("principalSet://")
      ) {
        const existing = federatedMap.get(member) || [];
        existing.push(roleInfo);
        federatedMap.set(member, existing);
      }
    }
  }

  return { saRoles, federatedMap, memberSet };
}

function severityRank(severity: IdentityRecommendation["severity"]): number {
  switch (severity) {
    case "critical":
      return 0;
    case "high":
      return 1;
    case "medium":
      return 2;
    case "info":
      return 3;
  }
}

export function analyzeIdentityPosture(
  input: AnalyzeIdentityPostureInput
): IdentityPostureReport {
  const nowMs = input.nowMs ?? Date.now();
  const generatedAt = input.generatedAt ?? new Date(nowMs).toISOString();
  const { saRoles, federatedMap, memberSet } = buildRoleMapFromPolicy(input.iamPolicy);

  const serviceAccounts: ServiceAccountAuditItem[] = input.rawServiceAccounts.map(
    (rawSa) => {
      const email = rawSa.email;
      const accountId = extractAccountId(email);
      const uniqueId = rawSa.uniqueId || "";
      const displayName = rawSa.displayName || "";
      const description = rawSa.description || "";
      const kind = classifyServiceAccountKind(email, input.projectId);
      const urls = buildConsoleUrls(input.projectId, email, uniqueId);
      const roles = saRoles.get(email.toLowerCase()) || [];

      const rawKeys = input.keysByEmail[email] || input.keysByEmail[email.toLowerCase()] || [];
      const userManagedKeys: ServiceAccountKeyInfo[] = rawKeys.map((k) => {
        const { ageDays, ageStatus } = evaluateKeyAge(k, nowMs);
        return {
          name: k.name,
          keyId: extractKeyId(k.name),
          validAfterTime: k.validAfterTime,
          validBeforeTime: k.validBeforeTime,
          disabled: Boolean(k.disabled),
          keyAlgorithm: k.keyAlgorithm,
          ageDays,
          ageStatus,
          consoleUrl: urls.consoleKeysUrl,
        };
      });

      const namingAudit = auditServiceAccountNaming(
        { accountId, displayName, description, kind },
        input.customNamingPattern
      );
      const privilegeAudit = auditServiceAccountPrivileges({ kind, roles });

      return {
        email,
        accountId,
        uniqueId,
        displayName,
        description,
        disabled: Boolean(rawSa.disabled),
        kind,
        roles,
        userManagedKeys,
        keyCountWarning: userManagedKeys.length >= 8,
        namingAudit,
        privilegeAudit,
        consoleDetailsUrl: urls.consoleDetailsUrl,
        consoleKeysUrl: urls.consoleKeysUrl,
        consoleLogsUrl: urls.consoleLogsUrl,
      };
    }
  );

  // Sort flagged accounts first for fast operator scanning
  serviceAccounts.sort((a, b) => {
    const scoreOf = (sa: ServiceAccountAuditItem) => {
      const hasOverdue = sa.userManagedKeys.some((k) => k.ageStatus === "overdue" || k.ageStatus === "expired");
      return (
        (hasOverdue ? 1000 : 0) +
        (sa.userManagedKeys.filter((k) => !k.disabled).length > 0 ? 500 : 0) +
        (sa.privilegeAudit.status === "overprivileged" ? 200 : 0) +
        (sa.namingAudit.status === "poor" ? 80 : sa.namingAudit.status === "warning" ? 30 : 0)
      );
    };
    const diff = scoreOf(b) - scoreOf(a);
    return diff !== 0 ? diff : a.accountId.localeCompare(b.accountId);
  });

  const nonGoogleManaged = serviceAccounts.filter((sa) => sa.kind !== "google_managed");
  const customSAs = serviceAccounts.filter((sa) => sa.kind === "custom");

  const activeStaticKeys = serviceAccounts.flatMap((sa) =>
    sa.userManagedKeys.filter((k) => !k.disabled)
  );
  const accountsWithStaticKeys = serviceAccounts.filter((sa) =>
    sa.userManagedKeys.some((k) => !k.disabled)
  );
  const overdueKeysCount = activeStaticKeys.filter(
    (k) => k.ageStatus === "overdue" || k.ageStatus === "expired"
  ).length;
  const overprivilegedAccounts = serviceAccounts.filter(
    (sa) => sa.privilegeAudit.status === "overprivileged"
  );
  const namingIssueAccounts = serviceAccounts.filter(
    (sa) => sa.namingAudit.status === "poor" || sa.namingAudit.status === "warning"
  );

  const keylessDenominator = Math.max(1, nonGoogleManaged.length);
  const keylessRatio =
    (keylessDenominator - accountsWithStaticKeys.filter((s) => s.kind !== "google_managed").length) /
    keylessDenominator;
  const privilegeRatio =
    (keylessDenominator - overprivilegedAccounts.filter((s) => s.kind !== "google_managed").length) /
    keylessDenominator;
  const namingDenominator = Math.max(1, customSAs.length);
  const namingPoorCount = customSAs.filter((s) => s.namingAudit.status === "poor").length;
  const namingWarnCount = customSAs.filter((s) => s.namingAudit.status === "warning").length;
  const namingRatio = Math.max(
    0,
    (namingDenominator - namingPoorCount - namingWarnCount * 0.4) / namingDenominator
  );

  let postureScore = Math.round(keylessRatio * 45 + privilegeRatio * 35 + namingRatio * 20);
  if (overdueKeysCount > 0) {
    postureScore -= Math.min(20, overdueKeysCount * 5);
  }
  if (overprivilegedAccounts.some((sa) => sa.privilegeAudit.primitiveRoles.includes("roles/owner"))) {
    postureScore -= 10;
  }
  postureScore = Math.max(0, Math.min(100, postureScore));

  const summary: IdentityPostureSummary = {
    postureScore,
    totalServiceAccounts: serviceAccounts.length,
    customServiceAccounts: customSAs.length,
    accountsWithStaticKeys: accountsWithStaticKeys.length,
    totalUserManagedKeys: activeStaticKeys.length,
    overdueKeysCount,
    overprivilegedAccountsCount: overprivilegedAccounts.length,
    namingIssueAccountsCount: namingIssueAccounts.length,
    enabledServicesCount: input.enabledServices.length,
    iamPolicyMemberCount: memberSet.size,
  };

  const federatedMembers: FederatedMemberInfo[] = Array.from(federatedMap.entries()).map(
    ([member, roles]) => ({ member, roles })
  );

  const recommendations: IdentityRecommendation[] = [];
  const encodedProject = encodeURIComponent(input.projectId);
  const wifConsoleUrl = `https://console.cloud.google.com/iam-admin/workload-identity-pools?project=${encodedProject}`;
  const saListConsoleUrl = `https://console.cloud.google.com/iam-admin/serviceaccounts?project=${encodedProject}`;

  // 1. Static user-managed keys -> WIF / GKE WI keyless migration
  if (accountsWithStaticKeys.length > 0) {
    const overdueAccounts = accountsWithStaticKeys.filter((sa) =>
      sa.userManagedKeys.some((k) => k.ageStatus === "overdue" || k.ageStatus === "expired")
    );
    const hasOverdue = overdueAccounts.length > 0;
    recommendations.push({
      id: "rec-static-keys-wif",
      severity: hasOverdue ? "critical" : "high",
      category: "keyless_migration",
      benefits: ["keyless_access", "auditability", "abac"],
      title: hasOverdue
        ? `Migrate ${overdueKeysCount} overdue/expired static key(s) to keyless Workload Identity`
        : `Replace ${activeStaticKeys.length} static user-managed key(s) with Workload Identity Federation`,
      summary:
        `${accountsWithStaticKeys.length} service account(s) hold active user-managed private keys. ` +
        `Static keys never auto-rotate in external environments, create leak exposure, and obscure caller identity in Cloud Audit Logs. ` +
        `Use Workload Identity Federation (CI/CD, external workloads) or Workload Identity Federation for GKE for short-lived keyless tokens, ` +
        `attribute-based access control (ABAC), and per-workload principalSubject logging. ` +
        `If a legacy consumer still requires a key, rotate or disable it directly in the GCP Console (Ketrik Studio never mints private keys locally).`,
      affectedAccounts: accountsWithStaticKeys.map((sa) => sa.email),
      consoleUrl: hasOverdue && overdueAccounts.length === 1
        ? overdueAccounts[0].consoleKeysUrl
        : wifConsoleUrl,
      consoleLabel: hasOverdue && overdueAccounts.length === 1
        ? "Open Keys in Console"
        : "Open Workload Identity Pools",
      gcloudCommand:
        `# Create a Workload Identity Pool for keyless OIDC access\n` +
        `gcloud iam workload-identity-pools create "ci-pool" \\\n` +
        `  --project="${input.projectId}" --location="global" \\\n` +
        `  --display-name="CI/CD Keyless Pool"`,
    });
  }

  // 2. 10-key quota proximity
  const nearQuotaAccounts = serviceAccounts.filter((sa) => sa.keyCountWarning);
  if (nearQuotaAccounts.length > 0) {
    recommendations.push({
      id: "rec-key-quota",
      severity: "high",
      category: "key_hygiene",
      benefits: ["keyless_access", "auditability"],
      title: `${nearQuotaAccounts.length} service account(s) approaching GCP's 10-key limit`,
      summary:
        `GCP enforces a hard limit of 10 user-managed keys per service account. Remove disabled or unused keys in the Console before rotating, or migrate to keyless Workload Identity.`,
      affectedAccounts: nearQuotaAccounts.map((sa) => sa.email),
      consoleUrl: nearQuotaAccounts.length === 1
        ? nearQuotaAccounts[0].consoleKeysUrl
        : saListConsoleUrl,
      consoleLabel: "Manage Keys in Console",
    });
  }

  // 3. Default Compute / App Engine SA with roles/editor
  const defaultOverprivileged = serviceAccounts.filter(
    (sa) =>
      (sa.kind === "default_compute" || sa.kind === "default_appengine") &&
      sa.privilegeAudit.primitiveRoles.includes("roles/editor")
  );
  if (defaultOverprivileged.length > 0) {
    recommendations.push({
      id: "rec-default-sa-editor",
      severity: "critical",
      category: "default_sa",
      benefits: ["least_privilege", "auditability"],
      title: `Strip roles/editor from ${defaultOverprivileged.length} default service account(s)`,
      summary:
        `Default Compute Engine / App Engine service accounts carry broad project-wide roles/editor. ` +
        `Do NOT delete default service accounts (managed services may reference them). Instead, assign dedicated minimal-privilege SAs to workloads, ` +
        `strip roles/editor in IAM, and enforce org policy constraints/iam.automaticIamGrantsForDefaultServiceAccounts.`,
      affectedAccounts: defaultOverprivileged.map((sa) => sa.email),
      consoleUrl: `https://console.cloud.google.com/iam-admin/iam?project=${encodedProject}`,
      consoleLabel: "Open IAM Policies in Console",
      gcloudCommand:
        `gcloud resource-manager org-policies enable-enforce \\\n` +
        `  iam.automaticIamGrantsForDefaultServiceAccounts \\\n` +
        `  --project="${input.projectId}"`,
    });
  }

  // 4. Over-privileged custom SAs
  const customOverprivileged = overprivilegedAccounts.filter(
    (sa) => sa.kind !== "default_compute" && sa.kind !== "default_appengine"
  );
  if (customOverprivileged.length > 0) {
    recommendations.push({
      id: "rec-custom-overprivileged",
      severity: "high",
      category: "least_privilege",
      benefits: ["least_privilege", "abac"],
      title: `Right-size ${customOverprivileged.length} over-privileged service account(s)`,
      summary:
        `Custom service accounts hold primitive roles (roles/owner, roles/editor) or multiple broad admin roles. ` +
        `Replace them with minimal task-specific roles and scope access using resource-level bindings or IAM Conditions (ABAC).`,
      affectedAccounts: customOverprivileged.map((sa) => sa.email),
      consoleUrl: `https://console.cloud.google.com/iam-admin/iam?project=${encodedProject}`,
      consoleLabel: "Review IAM Bindings",
    });
  }

  // 5. Cryptic naming / missing documentation
  if (namingIssueAccounts.length > 0) {
    const poorCount = namingIssueAccounts.filter((sa) => sa.namingAudit.status === "poor").length;
    recommendations.push({
      id: "rec-naming-hygiene",
      severity: poorCount > 0 ? "medium" : "info",
      category: "naming_hygiene",
      benefits: ["naming_hygiene", "auditability"],
      title: `Improve naming & descriptions on ${namingIssueAccounts.length} service account(s)`,
      summary:
        `Service account IDs are immutable after creation. For unclear or generic accounts (${poorCount} poor, ${namingIssueAccounts.length - poorCount} warning), ` +
        `use the Minimal-Privilege SA Blueprint tab to create cleanly named replacements ('<workload>-<service>-<env>-sa') with owner/purpose descriptions, migrate workloads, and disable the old accounts.`,
      affectedAccounts: namingIssueAccounts.map((sa) => sa.email),
      consoleUrl: saListConsoleUrl,
      consoleLabel: "View Service Accounts",
    });
  }

  // 6. Positive baseline when clean
  if (recommendations.length === 0) {
    recommendations.push({
      id: "rec-healthy-baseline",
      severity: "info",
      category: "keyless_migration",
      benefits: ["keyless_access", "auditability", "abac", "least_privilege"],
      title: "Strong Phase 1 service account posture detected",
      summary:
        "No active user-managed keys, primitive over-privileging, or naming issues were found in the scanned project data. Continue to enforce keyless Workload Identity and ABAC conditions for new workloads.",
      affectedAccounts: [],
      consoleUrl: wifConsoleUrl,
      consoleLabel: "Open Workload Identity Pools",
    });
  }

  recommendations.sort((a, b) => severityRank(a.severity) - severityRank(b.severity));

  return {
    connectionId: input.connectionId,
    connectionName: input.connectionName,
    projectId: input.projectId,
    generatedAt,
    collectors: input.collectors,
    summary,
    enabledServices: [...input.enabledServices].sort((a, b) =>
      a.serviceName.localeCompare(b.serviceName)
    ),
    serviceAccounts,
    federatedMembers,
    recommendations,
  };
}

export function buildMinimalPrivilegeBlueprint(
  params: MinimalPrivilegeBlueprintParams
): MinimalPrivilegeBlueprintResult {
  const projectId = params.projectId.trim() || "<PROJECT_ID>";
  const workload = params.workload.trim() || "api";
  const serviceType = params.serviceType.trim() || "fn";
  const env = params.env.trim() || "prod";
  const owner = params.owner?.trim() || "<team-email>";
  const roles = Array.from(
    new Set(params.roles.map((r) => r.trim()).filter(Boolean))
  );

  const accountId = buildSanitizedAccountId(workload, serviceType, env);
  const email = `${accountId}@${projectId}.iam.gserviceaccount.com`;
  const displayName = `${workload} ${serviceType} (${env})`.replace(/\s+/g, " ").trim();
  const description = `Purpose: ${workload} on ${serviceType} | Env: ${env} | Owner: ${owner} | Auth: Keyless`;

  const roleBindingLines = roles.map(
    (role) =>
      `gcloud projects add-iam-policy-binding "${projectId}" \\\n` +
      `  --member="serviceAccount:${email}" \\\n` +
      `  --role="${role}"`
  );

  const gcloudScript = [
    `# Create a cleanly named, minimal-privilege, KEYLESS service account`,
    `# (Do NOT create static JSON keys; attach to runtime or federate via WIF/GKE WI)`,
    `gcloud iam service-accounts create "${accountId}" \\`,
    `  --project="${projectId}" \\`,
    `  --display-name="${displayName.replace(/"/g, '\\"')}" \\`,
    `  --description="${description.replace(/"/g, '\\"')}"`,
    ...(roleBindingLines.length > 0 ? ["", "# Grant minimal required roles", ...roleBindingLines] : []),
  ].join("\n");

  const tfResourceName = accountId.replace(/-/g, "_");
  const tfRoleBlocks = roles.map((role) => {
    const safeRoleSuffix = sanitizeSlug(role.replace(/^roles\//, "")).replace(/-/g, "_");
    return [
      `resource "google_project_iam_member" "${tfResourceName}_${safeRoleSuffix}" {`,
      `  project = "${projectId}"`,
      `  role    = "${role}"`,
      `  member  = "serviceAccount:\${google_service_account.${tfResourceName}.email}"`,
      `}`,
    ].join("\n");
  });

  const terraformHcl = [
    `# Keyless minimal-privilege service account (zero static keys)`,
    `resource "google_service_account" "${tfResourceName}" {`,
    `  project      = "${projectId}"`,
    `  account_id   = "${accountId}"`,
    `  display_name = "${displayName.replace(/"/g, '\\"')}"`,
    `  description  = "${description.replace(/"/g, '\\"')}"`,
    `}`,
    ...tfRoleBlocks.map((b) => `\n${b}`),
  ].join("\n");

  return {
    accountId,
    email,
    displayName,
    description,
    gcloudScript,
    terraformHcl,
  };
}
