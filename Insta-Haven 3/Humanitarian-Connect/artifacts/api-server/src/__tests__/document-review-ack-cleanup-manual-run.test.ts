import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  partnerDocumentReviewAcksTable,
  DEFAULT_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
  MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
  MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
} from "@workspace/db";
import { and, eq, inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import { PARTNER_DOC_REVIEW_ACK_CLEANUP_ACTION } from "../lib/partnerDocReviewAckCleanup.js";

// ---------------------------------------------------------------------------
// End-to-end coverage for the partner document review acknowledgement
// cleanup admin card surfaced in Settings:
//   - GET  /api/users/document-review-ack-cleanup/last-run
//   - POST /api/users/document-review-ack-cleanup
//
// These endpoints back the "Document review acknowledgements" maintenance
// card. Each test file gets its own isolated Postgres database (see
// global-setup.ts) so we can rely on the activity-log table being free of
// any prior partner_doc_review_ack_cleanup rows for the empty-state check.
//
// Coverage:
//   - GET last-run: rejects unauthenticated (401) and no-perm (403); returns
//     the empty payload before any run, then reflects the most recent run
//     after the manual trigger.
//   - POST cleanup: rejects unauthenticated (401), users:read-only callers
//     (403), and out-of-range / non-numeric retentionDays (400).
//   - POST cleanup happy path: deletes acks whose acknowledgedThrough is
//     older than the supplied retentionDays, leaves recent acks alone,
//     returns deleted/retentionDays/cutoff in the response, and writes an
//     activity-log row whose metadata records { manual: true, deleted,
//     retentionDays, cutoff, ranAt } with the admin's name as actorName.
// ---------------------------------------------------------------------------

const TEST_TAG = `doc-review-ack-cleanup-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  role: "super_admin" | "field_officer" | "auditor";
  label: string;
  partnerType?: string | null;
}

async function createUser(input: CreateUserInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Doc Review Ack Cleanup ${input.label}`,
    role: input.role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    partnerType: input.partnerType ?? null,
    verificationStatus: "approved",
    organizationName: null,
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

async function seedAck(params: {
  adminId: string;
  partnerId: string;
  acknowledgedThrough: Date;
}): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(partnerDocumentReviewAcksTable).values({
    id,
    adminId: params.adminId,
    partnerId: params.partnerId,
    acknowledgedThrough: params.acknowledgedThrough,
  });
  return id;
}

let admin: { id: string; email: string; password: string; name: string };
let auditor: { id: string; email: string; password: string };
let officer: { id: string; email: string; password: string };
let partnerA: { id: string };
let partnerB: { id: string };
let partnerC: { id: string };
let adminToken = "";
let auditorToken = "";
let officerToken = "";

beforeAll(async () => {
  const adminUser = await createUser({ role: "super_admin", label: "admin" });
  admin = {
    ...adminUser,
    name: `Doc Review Ack Cleanup admin`,
  };
  auditor = await createUser({ role: "auditor", label: "auditor" });
  officer = await createUser({ role: "field_officer", label: "officer" });
  partnerA = await createUser({
    role: "field_officer",
    label: "partnerA",
    partnerType: "shelter_provider",
  });
  partnerB = await createUser({
    role: "field_officer",
    label: "partnerB",
    partnerType: "shelter_provider",
  });
  partnerC = await createUser({
    role: "field_officer",
    label: "partnerC",
    partnerType: "shelter_provider",
  });

  adminToken = await loginAs(admin.email, admin.password);
  auditorToken = await loginAs(auditor.email, auditor.password);
  officerToken = await loginAs(officer.email, officer.password);
});

afterAll(async () => {
  if (createdUserIds.length === 0) return;
  await db
    .delete(partnerDocumentReviewAcksTable)
    .where(inArray(partnerDocumentReviewAcksTable.adminId, createdUserIds));
  await db
    .delete(partnerDocumentReviewAcksTable)
    .where(inArray(partnerDocumentReviewAcksTable.partnerId, createdUserIds));
  await db
    .delete(sessionsTable)
    .where(inArray(sessionsTable.userId, createdUserIds));
  await db
    .delete(activityLogsTable)
    .where(
      and(
        eq(activityLogsTable.action, PARTNER_DOC_REVIEW_ACK_CLEANUP_ACTION),
        inArray(activityLogsTable.actorId, createdUserIds),
      ),
    );
  await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
});

describe("GET /api/users/document-review-ack-cleanup/last-run", () => {
  it("rejects unauthenticated requests with 401", async () => {
    const res = await request(app).get(
      "/api/users/document-review-ack-cleanup/last-run",
    );
    expect(res.status).toBe(401);
  });

  it("rejects callers without users:read with 403", async () => {
    const res = await request(app)
      .get("/api/users/document-review-ack-cleanup/last-run")
      .set("Authorization", `Bearer ${officerToken}`);
    expect(res.status).toBe(403);
  });

  it("returns an empty payload before any cleanup has run", async () => {
    const res = await request(app)
      .get("/api/users/document-review-ack-cleanup/last-run")
      .set("Authorization", `Bearer ${auditorToken}`);
    expect(res.status).toBe(200);
    expect(res.body.ranAt).toBeNull();
    expect(res.body.deleted).toBe(0);
    expect(res.body.cutoff).toBeNull();
    expect(res.body.retentionDays).toBe(
      DEFAULT_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
    );
  });
});

describe("POST /api/users/document-review-ack-cleanup", () => {
  it("rejects unauthenticated requests with 401", async () => {
    const res = await request(app).post(
      "/api/users/document-review-ack-cleanup",
    );
    expect(res.status).toBe(401);
  });

  it("rejects callers without users:write with 403", async () => {
    const res = await request(app)
      .post("/api/users/document-review-ack-cleanup")
      .set("Authorization", `Bearer ${auditorToken}`)
      .send({});
    expect(res.status).toBe(403);
  });

  it("rejects retentionDays below the minimum with 400", async () => {
    const res = await request(app)
      .post("/api/users/document-review-ack-cleanup")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ retentionDays: MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS - 1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("rejects retentionDays above the maximum with 400", async () => {
    const res = await request(app)
      .post("/api/users/document-review-ack-cleanup")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ retentionDays: MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS + 1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("rejects non-numeric retentionDays with 400", async () => {
    const res = await request(app)
      .post("/api/users/document-review-ack-cleanup")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ retentionDays: "not-a-number" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("deletes acks older than retentionDays, leaves recent acks, and writes an activity-log row", async () => {
    const retentionDays = 30;
    const now = Date.now();
    const veryOld = new Date(now - 120 * 24 * 60 * 60 * 1000); // 120d old
    const justOld = new Date(now - 45 * 24 * 60 * 60 * 1000); //  45d old
    const recent = new Date(now - 5 * 24 * 60 * 60 * 1000); //   5d old

    const oldAckIdA = await seedAck({
      adminId: admin.id,
      partnerId: partnerA.id,
      acknowledgedThrough: veryOld,
    });
    const oldAckIdB = await seedAck({
      adminId: admin.id,
      partnerId: partnerB.id,
      acknowledgedThrough: justOld,
    });
    const recentAckId = await seedAck({
      adminId: admin.id,
      partnerId: partnerC.id,
      acknowledgedThrough: recent,
    });

    const before = await db
      .select({ id: activityLogsTable.id })
      .from(activityLogsTable)
      .where(
        eq(activityLogsTable.action, PARTNER_DOC_REVIEW_ACK_CLEANUP_ACTION),
      );

    const res = await request(app)
      .post("/api/users/document-review-ack-cleanup")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ retentionDays });

    expect(res.status).toBe(200);
    expect(res.body.deleted).toBe(2);
    expect(res.body.retentionDays).toBe(retentionDays);
    expect(typeof res.body.cutoff).toBe("string");
    expect(Number.isFinite(Date.parse(res.body.cutoff))).toBe(true);

    // Old acks are gone, recent ack survives.
    const remaining = await db
      .select({ id: partnerDocumentReviewAcksTable.id })
      .from(partnerDocumentReviewAcksTable)
      .where(
        inArray(partnerDocumentReviewAcksTable.id, [
          oldAckIdA,
          oldAckIdB,
          recentAckId,
        ]),
      );
    const remainingIds = remaining.map((r) => r.id);
    expect(remainingIds).toContain(recentAckId);
    expect(remainingIds).not.toContain(oldAckIdA);
    expect(remainingIds).not.toContain(oldAckIdB);

    // Activity-log row is written with the expected metadata.
    const after = await db
      .select({
        id: activityLogsTable.id,
        actorId: activityLogsTable.actorId,
        actorName: activityLogsTable.actorName,
        metadata: activityLogsTable.metadata,
      })
      .from(activityLogsTable)
      .where(
        eq(activityLogsTable.action, PARTNER_DOC_REVIEW_ACK_CLEANUP_ACTION),
      );
    expect(after.length).toBe(before.length + 1);
    const newRow = after.find((r) => !before.some((b) => b.id === r.id));
    expect(newRow).toBeDefined();
    expect(newRow!.actorId).toBe(admin.id);
    expect(newRow!.actorName).toBe(admin.name);
    const meta = JSON.parse(newRow!.metadata ?? "{}");
    expect(meta.manual).toBe(true);
    expect(meta.deleted).toBe(2);
    expect(meta.retentionDays).toBe(retentionDays);
    expect(typeof meta.cutoff).toBe("string");
    expect(typeof meta.ranAt).toBe("string");
  });
});

describe("GET /api/users/document-review-ack-cleanup/last-run after a run", () => {
  it("reflects the most recent manual run", async () => {
    const res = await request(app)
      .get("/api/users/document-review-ack-cleanup/last-run")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.ranAt).not.toBeNull();
    expect(Number.isFinite(Date.parse(res.body.ranAt))).toBe(true);
    expect(res.body.deleted).toBe(2);
    expect(res.body.retentionDays).toBe(30);
    expect(typeof res.body.cutoff).toBe("string");
    expect(Number.isFinite(Date.parse(res.body.cutoff))).toBe(true);
  });
});
