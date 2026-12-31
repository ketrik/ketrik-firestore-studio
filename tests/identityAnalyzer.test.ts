import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeIdentityPosture,
  auditServiceAccountNaming,
  auditServiceAccountPrivileges,
  buildMinimalPrivilegeBlueprint,
  classifyEnabledServiceCategory,
  classifyServiceAccountKind,
  evaluateKeyAge,
} from "../src/identity/identityAnalyzer";

const NOW = Date.parse("2026-12-21T00:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

describe("classifyServiceAccountKind", () => {
  it("classifies default, firebase, google-managed, and custom accounts", () => {
    assert.equal(
      classifyServiceAccountKind("123456789-compute@developer.gserviceaccount.com", "my-proj"),
      "default_compute"
    );
    assert.equal(
      classifyServiceAccountKind("my-proj@appspot.gserviceaccount.com", "my-proj"),
      "default_appengine"
    );
    assert.equal(
      classifyServiceAccountKind("firebase-adminsdk-abcde@my-proj.iam.gserviceaccount.com", "my-proj"),
      "firebase_adminsdk"
    );
    assert.equal(
      classifyServiceAccountKind("service-12345@gcp-sa-firestore.iam.gserviceaccount.com", "my-proj"),
      "google_managed"
    );
    assert.equal(
      classifyServiceAccountKind("invoice-worker-fn-prod-sa@my-proj.iam.gserviceaccount.com", "my-proj"),
      "custom"
    );
  });
});

describe("classifyEnabledServiceCategory", () => {
  it("groups representative GCP APIs correctly", () => {
    assert.equal(classifyEnabledServiceCategory("firestore.googleapis.com"), "data_firebase");
    assert.equal(classifyEnabledServiceCategory("run.googleapis.com"), "compute_runtime");
    assert.equal(classifyEnabledServiceCategory("iam.googleapis.com"), "security_iam");
    assert.equal(classifyEnabledServiceCategory("logging.googleapis.com"), "observability");
    assert.equal(classifyEnabledServiceCategory("vpcaccess.googleapis.com"), "networking");
    assert.equal(classifyEnabledServiceCategory("customvendor.googleapis.com"), "other");
  });
});

describe("evaluateKeyAge", () => {
  it("handles fresh, aging, overdue, expired, disabled, and year-9999 sentinel", () => {
    assert.equal(
      evaluateKeyAge({ validAfterTime: new Date(NOW - 5 * DAY).toISOString(), validBeforeTime: "9999-12-31T23:59:59Z" }, NOW).ageStatus,
      "fresh"
    );
    assert.equal(
      evaluateKeyAge({ validAfterTime: new Date(NOW - 45 * DAY).toISOString() }, NOW).ageStatus,
      "aging"
    );
    const overdue = evaluateKeyAge({ validAfterTime: new Date(NOW - 120 * DAY).toISOString() }, NOW);
    assert.equal(overdue.ageStatus, "overdue");
    assert.equal(overdue.ageDays, 120);
    assert.equal(
      evaluateKeyAge({ validAfterTime: new Date(NOW - 200 * DAY).toISOString(), validBeforeTime: new Date(NOW - 1 * DAY).toISOString() }, NOW).ageStatus,
      "expired"
    );
    assert.equal(
      evaluateKeyAge({ validAfterTime: new Date(NOW - 200 * DAY).toISOString(), disabled: true }, NOW).ageStatus,
      "disabled"
    );
  });
});

describe("auditServiceAccountNaming", () => {
  it("flags cryptic generic names and missing docs", () => {
    const poor = auditServiceAccountNaming({
      accountId: "sa-1234",
      displayName: "",
      description: "",
      kind: "custom",
    });
    assert.equal(poor.status, "poor");
    assert.ok(poor.issues.length >= 2);
    assert.ok(poor.suggestedName && poor.suggestedName.length >= 6 && poor.suggestedName.length <= 30);

    const testName = auditServiceAccountNaming({
      accountId: "vm-9f8a2b",
      displayName: "Worker",
      description: "Runs worker",
      kind: "custom",
    });
    assert.equal(testName.status, "poor");
  });

  it("passes cleanly named and documented custom accounts", () => {
    const good = auditServiceAccountNaming({
      accountId: "invoice-worker-fn-prod-sa",
      displayName: "Invoice Worker (Prod)",
      description: "Processes billing events for platform-team@example.com",
      kind: "custom",
    });
    assert.equal(good.status, "good");
    assert.equal(good.issues.length, 0);
  });

  it("supports custom regex and survives invalid regex safely", () => {
    const failed = auditServiceAccountNaming(
      {
        accountId: "invoice-worker-fn-prod-sa",
        displayName: "Invoice Worker",
        description: "Team billing",
        kind: "custom",
      },
      "^corp-[a-z]+$"
    );
    assert.equal(failed.status, "poor");

    const invalid = auditServiceAccountNaming(
      {
        accountId: "invoice-worker-fn-prod-sa",
        displayName: "Invoice Worker",
        description: "Team billing",
        kind: "custom",
      },
      "[unclosed("
    );
    assert.equal(invalid.status, "good");
  });

  it("exempts default/google-managed SAs and warns on firebase_adminsdk", () => {
    assert.equal(
      auditServiceAccountNaming({
        accountId: "123-compute",
        displayName: "",
        description: "",
        kind: "default_compute",
      }).status,
      "exempt"
    );
    assert.equal(
      auditServiceAccountNaming({
        accountId: "firebase-adminsdk-abc",
        displayName: "firebase-adminsdk",
        description: "",
        kind: "firebase_adminsdk",
      }).status,
      "warning"
    );
  });
});

describe("auditServiceAccountPrivileges", () => {
  it("flags primitive roles, default compute editor, broad admins, and clean minimal roles", () => {
    assert.equal(
      auditServiceAccountPrivileges({
        kind: "custom",
        roles: [{ role: "roles/owner", hasCondition: false, severity: "primitive" }],
      }).status,
      "overprivileged"
    );
    assert.equal(
      auditServiceAccountPrivileges({
        kind: "default_compute",
        roles: [{ role: "roles/editor", hasCondition: false, severity: "primitive" }],
      }).status,
      "overprivileged"
    );
    assert.equal(
      auditServiceAccountPrivileges({
        kind: "custom",
        roles: [{ role: "roles/storage.admin", hasCondition: false, severity: "broad_admin" }],
      }).status,
      "review"
    );
    assert.equal(
      auditServiceAccountPrivileges({
        kind: "custom",
        roles: [{ role: "roles/datastore.user", hasCondition: false, severity: "standard" }],
      }).status,
      "minimal"
    );
  });
});

describe("analyzeIdentityPosture", () => {
  it("computes posture score, recommendations, federated members, and 10-key quota warnings", () => {
    const emailKeys = "ci-deployer@my-proj.iam.gserviceaccount.com";
    const keys = Array.from({ length: 8 }, (_, idx) => ({
      name: `projects/my-proj/serviceAccounts/${emailKeys}/keys/key-${idx}`,
      validAfterTime: new Date(NOW - (idx === 0 ? 150 : 10) * DAY).toISOString(),
    }));

    const report = analyzeIdentityPosture({
      connectionId: "conn_1",
      connectionName: "Prod",
      projectId: "my-proj",
      nowMs: NOW,
      collectors: {
        services: { status: "ok" },
        serviceAccounts: { status: "ok" },
        keys: { status: "ok" },
        iamPolicy: { status: "ok" },
      },
      enabledServices: [
        { name: "projects/my-proj/services/firestore.googleapis.com", serviceName: "firestore.googleapis.com", title: "Cloud Firestore API", category: "data_firebase" },
      ],
      rawServiceAccounts: [
        { email: emailKeys, uniqueId: "111", displayName: "CI", description: "" },
        { email: "12345-compute@developer.gserviceaccount.com", uniqueId: "222" },
        { email: "clean-billing-fn-prod-sa@my-proj.iam.gserviceaccount.com", uniqueId: "333", displayName: "Billing Fn", description: "Owner: billing@example.com" },
      ],
      keysByEmail: { [emailKeys]: keys },
      iamPolicy: {
        version: 3,
        bindings: [
          { role: "roles/editor", members: ["serviceAccount:12345-compute@developer.gserviceaccount.com"] },
          { role: "roles/datastore.user", members: [`serviceAccount:${emailKeys}`, "serviceAccount:clean-billing-fn-prod-sa@my-proj.iam.gserviceaccount.com"] },
          { role: "roles/datastore.viewer", members: ["principalSet://iam.googleapis.com/projects/12345/locations/global/workloadIdentityPools/ci/attribute.repository/org/repo"] },
        ],
      },
    });

    assert.equal(report.summary.totalServiceAccounts, 3);
    assert.equal(report.summary.accountsWithStaticKeys, 1);
    assert.equal(report.summary.totalUserManagedKeys, 8);
    assert.equal(report.summary.overdueKeysCount, 1);
    assert.equal(report.federatedMembers.length, 1);
    assert.ok(report.summary.postureScore >= 0 && report.summary.postureScore < 100);
    assert.ok(report.recommendations.some((r) => r.id === "rec-static-keys-wif" && r.severity === "critical"));
    assert.ok(report.recommendations.some((r) => r.id === "rec-key-quota"));
    assert.ok(report.recommendations.some((r) => r.id === "rec-default-sa-editor"));
  });
});

describe("buildMinimalPrivilegeBlueprint", () => {
  it("sanitizes long/invalid names to 6-30 chars and emits keyless snippets", () => {
    const bp = buildMinimalPrivilegeBlueprint({
      projectId: "my-proj",
      workload: "Very Long Invoice Processing Workload Name!!!",
      serviceType: "fn",
      env: "prod",
      owner: "finops@example.com",
      roles: ["roles/datastore.user", "roles/logging.logWriter"],
    });

    assert.ok(bp.accountId.length >= 6 && bp.accountId.length <= 30, `Got length ${bp.accountId.length}: ${bp.accountId}`);
    assert.match(bp.accountId, /^[a-z][a-z0-9-]*[a-z0-9]$/);
    assert.ok(bp.description.includes("finops@example.com"));
    assert.ok(bp.gcloudScript.includes("gcloud iam service-accounts create"));
    assert.ok(!bp.gcloudScript.includes("keys create"));
    assert.ok(bp.terraformHcl.includes('resource "google_service_account"'));
    assert.ok(bp.terraformHcl.includes("roles/datastore.user"));
  });
});
