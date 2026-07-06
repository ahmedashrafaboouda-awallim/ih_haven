import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  casesTable,
  caseEventsTable,
  activityLogsTable,
} from "@workspace/db";
import { and, eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Coverage for POST /api/cases/track/:caseId/auto-apply — the STAFF-mediated
// "record a forwarding request" action. It is gated on requireAuth +
// cases:update and must be idempotent: a repeated call on a case that already
// has a `forwarding_requested` event is a no-op (no duplicate timeline rows).
//
// We exercise the public HTTP surface so the route's guard chain
// (requireAuth -> requirePermission) runs end-to-end, mirroring the sibling
// ai-auditor-summary-authz.test.ts authz tests.

const TEST_TAG = `cases-fwd-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdCaseIds: string[] = [];
const createdTrackingCodes: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

type Role =
  | "super_admin"
  | "org_admin"
  | "field_officer"
  | "verifier"
  | "donor_viewer";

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
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

// The route looks up cases by their public tracking code (caseId column),
// upper-cased. Generate a code that satisfies the route's TRACK_CODE_RE
// guard (/^[A-Z]{2,4}-\d{4}-[A-Z0-9]{4,12}$/) so we exercise the real lookup
// path rather than the edge 404.
function makeTrackingCode(): string {
  return `RC-2026-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

async function createCase(trackingCode: string): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(casesTable).values({
    id,
    caseId: trackingCode,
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
  createdTrackingCodes.push(trackingCode);
  return id;
}

async function countForwardingEvents(trackingCode: string): Promise<number> {
  const rows = await db
    .select({ id: caseEventsTable.id })
    .from(caseEventsTable)
    .where(
      and(
        eq(caseEventsTable.trackingCode, trackingCode),
        eq(caseEventsTable.kind, "forwarding_requested"),
      ),
    );
  return rows.length;
}

let tokenFieldOfficer = "";
let tokenDonorViewer = "";

beforeAll(async () => {
  const fo = await createUser("field_officer", "fo");
  const dv = await createUser("donor_viewer", "dv");

  tokenFieldOfficer = await loginAs(fo.email, fo.password);
  tokenDonorViewer = await loginAs(dv.email, dv.password);
});

afterAll(async () => {
  if (createdTrackingCodes.length > 0) {
    await db
      .delete(caseEventsTable)
      .where(inArray(caseEventsTable.trackingCode, createdTrackingCodes));
  }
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
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, allTestIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
});

describe("POST /api/cases/track/:caseId/auto-apply — authz + idempotency", () => {
  it("rejects requests without a bearer token (401)", async () => {
    const res = await request(app).post(
      "/api/cases/track/RC-2026-DEADBEEF/auto-apply",
    );
    expect(res.status).toBe(401);
  });

  it("rejects a role lacking cases:update with 403 (donor_viewer)", async () => {
    const res = await request(app)
      .post("/api/cases/track/RC-2026-DEADBEEF/auto-apply")
      .set("Authorization", `Bearer ${tokenDonorViewer}`);
    expect(res.status).toBe(403);
  });

  it("returns 404 for staff with cases:update on an unknown caseId", async () => {
    const unknownCode = makeTrackingCode();
    const res = await request(app)
      .post(`/api/cases/track/${unknownCode}/auto-apply`)
      .set("Authorization", `Bearer ${tokenFieldOfficer}`);
    expect(res.status).toBe(404);
    // Defensive: no stray event was written for a non-existent case.
    expect(await countForwardingEvents(unknownCode)).toBe(0);
  });

  it("records exactly one forwarding event on the first valid call, and is idempotent on the second", async () => {
    const trackingCode = makeTrackingCode();
    await createCase(trackingCode);

    // First valid call: should record the request.
    const first = await request(app)
      .post(`/api/cases/track/${trackingCode}/auto-apply`)
      .set("Authorization", `Bearer ${tokenFieldOfficer}`);
    expect(first.status).toBe(200);
    expect(first.body.success).toBe(true);
    expect(first.body.alreadyRequested).toBeUndefined();
    expect(await countForwardingEvents(trackingCode)).toBe(1);

    // Second identical call: idempotent no-op — no duplicate event.
    const second = await request(app)
      .post(`/api/cases/track/${trackingCode}/auto-apply`)
      .set("Authorization", `Bearer ${tokenFieldOfficer}`);
    expect(second.status).toBe(200);
    expect(second.body.success).toBe(true);
    expect(second.body.alreadyRequested).toBe(true);
    expect(await countForwardingEvents(trackingCode)).toBe(1);
  });
});
