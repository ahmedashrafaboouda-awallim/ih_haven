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
import { eq, inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Coverage for the case-handle enrichment on GET /api/audit added in
// task 233. Audit rows that carry a `caseId` foreign key (notes, status
// changes, assignments, AI auditor summaries, etc.) should now also
// surface the case's short id (`caseShortId`) and a display label
// (`caseLabel`) so the UI can render a clickable case handle next to the
// row instead of forcing admins to leave the page to figure out which
// case the entry is about. We assert:
//   1. Rows whose caseId resolves to an existing case carry both
//      `caseShortId` and `caseLabel` populated from the cases table.
//   2. Rows with no `caseId` at all keep the new fields null.
//   3. Rows that pointed at a case which has since been DELETED keep the
//      audit record but return null for `caseShortId`/`caseLabel` — the UI
//      falls back to an "Unknown case" hint instead of crashing.
//
// Note on (3): the `activity_logs.case_id -> cases.id` FK is
// `ON DELETE SET NULL` (migration 0053, `activity_logs_case_id_cases_id_fk`),
// so the audit trail survives a case deletion. The referential-integrity
// guarantee means a *dangling* case_id (a non-null value with no matching
// row) is structurally impossible to write — the database nulls `case_id`
// the moment its case is removed. So scenario (3) is exercised the only way
// it can actually happen in production: seed the row against a REAL case,
// then delete the case and let the FK null the reference. Either way the
// enrichment must surface null case fields without throwing.

const TEST_TAG = `audit-case-link-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdCaseIds: string[] = [];
const createdLogIds: string[] = [];

function makeEmail(label: string) {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createAdmin(label: string) {
  const id = crypto.randomUUID();
  const email = makeEmail(label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Admin ${label}`,
    role: "super_admin",
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: "approved",
  });
  createdUserIds.push(id);
  return { id, email, password };
}

async function login(email: string, password: string) {
  const res = await request(app)
    .post("/api/auth/login")
    .send({ email, password });
  expect(res.status).toBe(200);
  return res.body.token as string;
}

async function createCase(opts: { caseId: string; fullName: string }) {
  const id = crypto.randomUUID();
  await db.insert(casesTable).values({
    id,
    caseId: opts.caseId,
    fullName: opts.fullName,
    phone: "+970599000000",
    governorate: "Gaza",
    area: "Test Area",
    familySize: 4,
    childrenCount: 2,
    elderlyCount: 0,
    disabilityCount: 0,
    urgencyLevel: "high",
    needTypes: JSON.stringify(["food"]),
    description: `${TEST_TAG} seed case`,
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

async function seedLog(opts: {
  action: string;
  description: string;
  caseId: string | null;
  actorId: string;
}) {
  const id = crypto.randomUUID();
  await db.insert(activityLogsTable).values({
    id,
    caseId: opts.caseId,
    action: opts.action,
    description: opts.description,
    actorId: opts.actorId,
    actorName: `actor-${opts.actorId.slice(0, 6)}`,
    metadata: null,
  });
  createdLogIds.push(id);
  return id;
}

type Row = {
  id: string;
  caseId: string | null;
  caseShortId: string | null;
  caseLabel: string | null;
};

describe("GET /api/audit case handle enrichment", () => {
  let admin: Awaited<ReturnType<typeof createAdmin>>;
  let token: string;
  let liveCaseRowId: string;
  let liveCaseShortId: string;
  let liveCaseFullName: string;
  let resolvedLogId: string;
  let unresolvedLogId: string;
  let nonCaseLogId: string;

  beforeAll(async () => {
    admin = await createAdmin("admin");
    token = await login(admin.email, admin.password);

    liveCaseShortId = `CASE-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    liveCaseFullName = `${TEST_TAG} Beneficiary`;
    liveCaseRowId = await createCase({
      caseId: liveCaseShortId,
      fullName: liveCaseFullName,
    });

    resolvedLogId = await seedLog({
      action: "audit_case_link_resolved",
      description: `${TEST_TAG} case-targeted entry`,
      caseId: liveCaseRowId,
      actorId: admin.id,
    });

    // A second audit row that points at a case which is then DELETED,
    // simulating "case has been deleted since the audit row was written".
    // We can't seed a literally dangling case_id — the FK forbids it — so we
    // create a real, throwaway case, attach the audit row to it, then delete
    // the case. The `ON DELETE SET NULL` FK keeps the audit row but nulls its
    // case_id. The row should still come back, with null case fields, and
    // crucially the endpoint must enrich it without throwing.
    const deletedCaseRowId = await createCase({
      caseId: `CASE-DEL-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
      fullName: `${TEST_TAG} Deleted Beneficiary`,
    });
    unresolvedLogId = await seedLog({
      action: "audit_case_link_unresolved",
      description: `${TEST_TAG} deleted case ref`,
      caseId: deletedCaseRowId,
      actorId: admin.id,
    });
    // Drop the case; the FK sets activity_logs.case_id to null for our row.
    await db.delete(casesTable).where(eq(casesTable.id, deletedCaseRowId));

    nonCaseLogId = await seedLog({
      action: "audit_case_link_no_case",
      description: `${TEST_TAG} non-case entry`,
      caseId: null,
      actorId: admin.id,
    });
  });

  afterAll(async () => {
    if (createdLogIds.length > 0) {
      await db
        .delete(activityLogsTable)
        .where(inArray(activityLogsTable.id, createdLogIds));
    }
    if (createdCaseIds.length > 0) {
      await db
        .delete(activityLogsTable)
        .where(inArray(activityLogsTable.caseId, createdCaseIds));
      await db
        .delete(casesTable)
        .where(inArray(casesTable.id, createdCaseIds));
    }
    if (createdUserIds.length > 0) {
      await db
        .delete(sessionsTable)
        .where(inArray(sessionsTable.userId, createdUserIds));
      await db
        .delete(usersTable)
        .where(inArray(usersTable.id, createdUserIds));
    }
  });

  it("returns caseShortId and caseLabel for rows whose caseId resolves", async () => {
    const res = await request(app)
      .get(`/api/audit?actorId=${admin.id}&limit=200`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const rows = res.body.rows as Row[];
    const row = rows.find((r) => r.id === resolvedLogId);
    expect(row).toBeDefined();
    expect(row!.caseId).toBe(liveCaseRowId);
    expect(row!.caseShortId).toBe(liveCaseShortId);
    expect(row!.caseLabel).toBe(liveCaseFullName);
  });

  it("returns null case fields for rows with no caseId", async () => {
    const res = await request(app)
      .get(`/api/audit?actorId=${admin.id}&limit=200`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const rows = res.body.rows as Row[];
    const row = rows.find((r) => r.id === nonCaseLogId);
    expect(row).toBeDefined();
    expect(row!.caseId).toBeNull();
    expect(row!.caseShortId).toBeNull();
    expect(row!.caseLabel).toBeNull();
  });

  it("returns null case fields when the case has been deleted since the row was written", async () => {
    const res = await request(app)
      .get(`/api/audit?actorId=${admin.id}&limit=200`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const rows = res.body.rows as Row[];
    const row = rows.find((r) => r.id === unresolvedLogId);
    // The audit record survives the case deletion (FK is ON DELETE SET NULL),
    // so the row is still returned ...
    expect(row).toBeDefined();
    // ... but its case reference has been nulled by the FK, and the
    // enrichment surfaces null case fields instead of crashing.
    expect(row!.caseId).toBeNull();
    expect(row!.caseShortId).toBeNull();
    expect(row!.caseLabel).toBeNull();
  });
});
