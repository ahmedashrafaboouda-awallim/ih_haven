import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  casesTable,
  activityLogsTable,
} from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import { scrubPii } from "../lib/ai-auditor-summary.js";

// Coverage for the auditor-summary endpoint's role allow-list and the
// PII scrubber. The summary is intended for AUDITORS and ADMINS only —
// not field officers, verifiers, or donor viewers. We exercise the
// public HTTP surface so the route guard chain runs end-to-end.
//
// Why no happy-path generate test: the success path calls a real LLM via
// the Replit AI Integrations Anthropic proxy, which would be flaky in CI.
// Authorization is enforced in middleware BEFORE any AI call is attempted,
// so the 401/403 assertions here protect the access-control boundary
// independently of the model.

const TEST_TAG = `ai-aud-summary-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdCaseIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

type Role =
  | "super_admin"
  | "org_admin"
  | "field_officer"
  | "verifier"
  | "donor_viewer"
  | "volunteer_coordinator"
  | "auditor";

async function createUser(role: Role, label: string) {
  const id = crypto.randomUUID();
  const email = makeEmail(label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${label}`,
    role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: "approved",
    partnerType: null,
  });
  createdUserIds.push(id);
  return { id, email, password };
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app)
    .post("/api/auth/login")
    .send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

async function createCase(): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(casesTable).values({
    id,
    caseId: `${TEST_TAG.slice(0, 8).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`,
    fullName: "Test Beneficiary",
    phone: "+970599000000",
    governorate: "Gaza",
    area: "Test Area",
    familySize: 4,
    childrenCount: 2,
    elderlyCount: 0,
    disabilityCount: 0,
    urgencyLevel: "high",
    needTypes: JSON.stringify(["food", "water"]),
    description: `${TEST_TAG} seed case description`,
    contactMethod: "phone",
    hasPregnancy: false,
    hasChronicIllness: false,
    consentGiven: true,
    status: "new",
    priorityScore: 50,
    priorityLevel: "medium",
    priorityReasons: JSON.stringify([]),
  });
  createdCaseIds.push(id);
  return id;
}

let caseRowId = "";
let tokenSuperAdmin = "";
let tokenOrgAdmin = "";
let tokenAuditor = "";
let tokenFieldOfficer = "";
let tokenVerifier = "";
let tokenDonorViewer = "";
let tokenVolunteerCoord = "";

beforeAll(async () => {
  const sa = await createUser("super_admin", "sa");
  const oa = await createUser("org_admin", "oa");
  const au = await createUser("auditor", "au");
  const fo = await createUser("field_officer", "fo");
  const ve = await createUser("verifier", "ve");
  const dv = await createUser("donor_viewer", "dv");
  const vc = await createUser("volunteer_coordinator", "vc");

  tokenSuperAdmin = await loginAs(sa.email, sa.password);
  tokenOrgAdmin = await loginAs(oa.email, oa.password);
  tokenAuditor = await loginAs(au.email, au.password);
  tokenFieldOfficer = await loginAs(fo.email, fo.password);
  tokenVerifier = await loginAs(ve.email, ve.password);
  tokenDonorViewer = await loginAs(dv.email, dv.password);
  tokenVolunteerCoord = await loginAs(vc.email, vc.password);

  caseRowId = await createCase();
});

afterAll(async () => {
  if (createdCaseIds.length > 0) {
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.caseId, createdCaseIds));
    await db.delete(casesTable).where(inArray(casesTable.id, createdCaseIds));
  }
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const allTestIds = Array.from(
    new Set([...createdUserIds, ...tagged.map((r) => r.id)]),
  );
  if (allTestIds.length > 0) {
    await db
      .delete(sessionsTable)
      .where(inArray(sessionsTable.userId, allTestIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
});

describe("POST /api/cases/:id/ai-auditor-summary — role allow-list", () => {
  it("rejects requests without a bearer token (401)", async () => {
    const res = await request(app).post(
      `/api/cases/${caseRowId}/ai-auditor-summary`,
    );
    expect(res.status).toBe(401);
  });

  for (const [role, getToken] of [
    ["field_officer", () => tokenFieldOfficer],
    ["verifier", () => tokenVerifier],
    ["donor_viewer", () => tokenDonorViewer],
    ["volunteer_coordinator", () => tokenVolunteerCoord],
  ] as const) {
    it(`rejects ${role} with 403 (intended for auditors/admins only)`, async () => {
      const res = await request(app)
        .post(`/api/cases/${caseRowId}/ai-auditor-summary`)
        .set("Authorization", `Bearer ${getToken()}`);
      expect(res.status).toBe(403);
      // Body must NOT contain any AI-generated content for a denied call.
      expect(res.body?.aiAuditorSummary).toBeUndefined();
    });
  }

  for (const [role, getToken] of [
    ["super_admin", () => tokenSuperAdmin],
    ["org_admin", () => tokenOrgAdmin],
    ["auditor", () => tokenAuditor],
  ] as const) {
    it(`allows ${role} past the role guard (does NOT receive 401/403)`, async () => {
      const res = await request(app)
        .post(`/api/cases/${caseRowId}/ai-auditor-summary`)
        .set("Authorization", `Bearer ${getToken()}`);
      // 200 (real LLM call succeeded), 502 (LLM returned unparseable
      // text), 503 (AI integration not configured), or 500 are all
      // acceptable outcomes here — they all prove the role guard let the
      // request through. The only outcomes that would FAIL this test are
      // 401 / 403, which would mean the allow-list was wrong.
      expect([200, 500, 502, 503]).toContain(res.status);
      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });
  }

  it("redacts aiAuditorSummary on GET /api/cases/:id for non-allowed roles", async () => {
    // Seed a fake AI summary directly so we exercise the read-time
    // redaction independently of the (slow, network-dependent) generate
    // endpoint.
    await db
      .update(casesTable)
      .set({
        aiAuditorSummary: {
          summaryAr: "ملخص اختبار",
          summaryEn: "Seeded test summary — must NOT leak to non-allowed roles",
          keyEvents: ["seeded"],
          openQuestions: ["seeded?"],
        } as never,
        aiAuditorSummaryGeneratedAt: new Date(),
        aiAuditorSummaryModel: "test-model",
      })
      .where(eq(casesTable.id, caseRowId));

    for (const [role, getToken] of [
      ["field_officer", () => tokenFieldOfficer],
      ["verifier", () => tokenVerifier],
      ["donor_viewer", () => tokenDonorViewer],
    ] as const) {
      const res = await request(app)
        .get(`/api/cases/${caseRowId}`)
        .set("Authorization", `Bearer ${getToken()}`);
      expect(res.status, `${role} should be able to read the case`).toBe(200);
      expect(
        res.body.aiAuditorSummary,
        `${role} must NOT see aiAuditorSummary`,
      ).toBeNull();
      expect(res.body.aiAuditorSummaryGeneratedAt).toBeNull();
      expect(res.body.aiAuditorSummaryModel).toBeNull();
      // Spot-check that the seeded text never appears anywhere in the
      // serialized payload (covers any future field we forget to redact).
      expect(JSON.stringify(res.body)).not.toContain("Seeded test summary");
    }

    for (const [role, getToken] of [
      ["super_admin", () => tokenSuperAdmin],
      ["org_admin", () => tokenOrgAdmin],
      ["auditor", () => tokenAuditor],
    ] as const) {
      const res = await request(app)
        .get(`/api/cases/${caseRowId}`)
        .set("Authorization", `Bearer ${getToken()}`);
      expect(res.status, `${role} should be able to read the case`).toBe(200);
      expect(
        res.body.aiAuditorSummary?.summaryEn,
        `${role} must see aiAuditorSummary`,
      ).toContain("Seeded test summary");
      expect(res.body.aiAuditorSummaryModel).toBe("test-model");
    }

    // Same redaction must apply on the list endpoint.
    const listRes = await request(app)
      .get("/api/cases")
      .set("Authorization", `Bearer ${tokenFieldOfficer}`);
    expect(listRes.status).toBe(200);
    const listed = (listRes.body.cases as Array<{
      id: string;
      aiAuditorSummary: unknown;
    }>).find((row) => row.id === caseRowId);
    expect(listed?.aiAuditorSummary).toBeNull();
    expect(JSON.stringify(listRes.body)).not.toContain("Seeded test summary");
  });

  it("returns 404 (not 403) when an allowed role hits a missing case", async () => {
    const res = await request(app)
      .post("/api/cases/00000000-0000-0000-0000-000000000000/ai-auditor-summary")
      .set("Authorization", `Bearer ${tokenAuditor}`);
    // Same reasoning as above: 404 OR an AI-stack failure is fine; what
    // matters is the role guard let us through.
    expect([404, 500, 502, 503]).toContain(res.status);
  });
});

describe("scrubPii — deterministic redaction helper", () => {
  it("redacts Gaza-style international phone numbers (+970, +972)", () => {
    expect(scrubPii("Call +970-599-123456 today")).toContain("[REDACTED_PHONE]");
    expect(scrubPii("Call +970-599-123456 today")).not.toContain("970");
    expect(scrubPii("Reach +972 50 1234567 directly")).toContain(
      "[REDACTED_PHONE]",
    );
  });

  it("redacts long local numbers (>=7 digits)", () => {
    expect(scrubPii("contact 0599-123456")).toContain("[REDACTED_PHONE]");
    // 8-digit local number
    expect(scrubPii("phone 25551234")).toContain("[REDACTED_PHONE]");
    // 9-digit local number (Gaza-style local without country code)
    expect(scrubPii("local line 599123456")).toContain("[REDACTED_PHONE]");
    expect(scrubPii("local line 599123456")).not.toContain("599123456");
  });

  it("redacts email addresses", () => {
    expect(scrubPii("write to family@example.com soon")).toContain(
      "[REDACTED_EMAIL]",
    );
    expect(scrubPii("a.b+tag@sub.domain.org")).toBe("[REDACTED_EMAIL]");
  });

  it("does NOT redact short numerics (ages, family-size, counts)", () => {
    expect(scrubPii("family of 4 with 2 children")).toBe(
      "family of 4 with 2 children",
    );
    expect(scrubPii("age 87 elderly woman")).toBe("age 87 elderly woman");
    expect(scrubPii("only 12,345 NIS distributed")).toBe(
      "only 12,345 NIS distributed",
    );
  });

  it("preserves unrelated text around the redaction", () => {
    const out = scrubPii("Beneficiary phone +970-599-987654 — call urgently");
    expect(out).toContain("Beneficiary phone");
    expect(out).toContain("[REDACTED_PHONE]");
    expect(out).toContain("call urgently");
  });

  it("handles empty / falsy input safely", () => {
    expect(scrubPii("")).toBe("");
  });
});
