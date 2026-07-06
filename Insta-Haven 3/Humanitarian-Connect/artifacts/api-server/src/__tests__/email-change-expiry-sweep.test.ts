import { afterAll, beforeEach, afterEach, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  emailChangeRequestsTable,
} from "@workspace/db";
import { and, eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import { runEmailChangeExpirySweep } from "../lib/emailChange.js";

const TEST_TAG = `email-expiry-sweep-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createUser(): Promise<{ id: string; email: string; password: string }> {
  const id = crypto.randomUUID();
  const email = makeEmail("user");
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: "Sweep Test User",
    role: "applicant",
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

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

async function insertPendingRequest(params: {
  userId: string;
  oldEmail: string;
  expiresAt: Date;
}): Promise<string> {
  const id = crypto.randomUUID();
  const now = new Date();
  await db.insert(emailChangeRequestsTable).values({
    id,
    userId: params.userId,
    oldEmail: params.oldEmail,
    newEmail: makeEmail("new"),
    confirmTokenHash: crypto.randomBytes(32).toString("hex"),
    revokeTokenHash: crypto.randomBytes(32).toString("hex"),
    status: "pending",
    expiresAt: params.expiresAt,
    requestedAt: now,
    resendCount: "0",
  });
  return id;
}

async function purgeExpiryAuditLogsForUsers(userIds: string[]): Promise<void> {
  // The sweep writes "email_change_expired" logs with actorId = null, so we
  // can't filter on actor. Match by parsing the JSON metadata.targetUserId
  // for our tagged user IDs and delete those rows by primary key.
  if (userIds.length === 0) return;
  const userSet = new Set(userIds);
  const candidateLogs = await db
    .select({ id: activityLogsTable.id, metadata: activityLogsTable.metadata })
    .from(activityLogsTable)
    .where(eq(activityLogsTable.action, "email_change_expired"));
  const idsToDelete = candidateLogs
    .filter((row) => {
      try {
        const meta = JSON.parse(row.metadata ?? "{}") as { targetUserId?: string };
        return typeof meta.targetUserId === "string" && userSet.has(meta.targetUserId);
      } catch {
        return false;
      }
    })
    .map((row) => row.id);
  if (idsToDelete.length > 0) {
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.id, idsToDelete));
  }
}

async function purgeTaggedRows(): Promise<void> {
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const ids = tagged.map((r) => r.id);
  if (ids.length === 0) return;
  await db.delete(emailChangeRequestsTable).where(inArray(emailChangeRequestsTable.userId, ids));
  await purgeExpiryAuditLogsForUsers(ids);
}

afterAll(async () => {
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const ids = Array.from(new Set([...createdUserIds, ...tagged.map((r) => r.id)]));
  if (ids.length > 0) {
    await db.delete(emailChangeRequestsTable).where(inArray(emailChangeRequestsTable.userId, ids));
    await purgeExpiryAuditLogsForUsers(ids);
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, ids));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, ids));
    await db.delete(usersTable).where(inArray(usersTable.id, ids));
  }
});

beforeEach(async () => {
  // Start each test with a clean slate: wipe tagged email_change_requests
  // rows AND the system-written "email_change_expired" audit logs from any
  // previous test in this file (the sweep writes those with actorId=null,
  // which our per-user actorId cleanup would otherwise miss).
  await purgeTaggedRows();
});

afterEach(async () => {
  await purgeTaggedRows();
});

describe("Auto-clear expired email change requests", () => {
  it("sweep marks pending+expired rows as 'expired' and writes a system audit log", async () => {
    const u = await createUser();
    const pastExpiry = new Date(Date.now() - 60 * 60 * 1000); // 1h ago
    const requestId = await insertPendingRequest({
      userId: u.id,
      oldEmail: u.email,
      expiresAt: pastExpiry,
    });

    const result = await runEmailChangeExpirySweep();
    expect(result.expired).toBeGreaterThanOrEqual(1);

    const [row] = await db
      .select()
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.id, requestId));
    expect(row).toBeTruthy();
    expect(row!.status).toBe("expired");
    expect(row!.resolvedAt).not.toBeNull();

    // System audit log written for the expiry, with the matching requestId.
    const logs = await db
      .select()
      .from(activityLogsTable)
      .where(eq(activityLogsTable.action, "email_change_expired"));
    const matching = logs.filter((l) => {
      try {
        const meta = JSON.parse(l.metadata ?? "{}") as { requestId?: string };
        return meta.requestId === requestId;
      } catch {
        return false;
      }
    });
    expect(matching.length).toBe(1);
    expect(matching[0]!.actorId).toBeNull();
    expect(matching[0]!.actorName).toBe("system");
  });

  it("sweep leaves pending+future rows untouched", async () => {
    const u = await createUser();
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1h ahead
    const requestId = await insertPendingRequest({
      userId: u.id,
      oldEmail: u.email,
      expiresAt: futureExpiry,
    });

    await runEmailChangeExpirySweep();

    const [row] = await db
      .select()
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.id, requestId));
    expect(row!.status).toBe("pending");
    expect(row!.resolvedAt).toBeNull();
  });

  it("settings-page /pending endpoint returns null after sweep clears an expired request", async () => {
    const u = await createUser();
    const token = await loginAs(u.email, u.password);

    // Plant an already-expired pending row directly in the DB (the request
    // route would otherwise refuse to insert one with a past expiry).
    await insertPendingRequest({
      userId: u.id,
      oldEmail: u.email,
      expiresAt: new Date(Date.now() - 60 * 60 * 1000),
    });

    await runEmailChangeExpirySweep();

    const res = await request(app)
      .get("/api/auth/email-change/pending")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.pending).toBeNull();
  });

  it("sweep is idempotent — a second run does not re-expire or duplicate audit logs", async () => {
    const u = await createUser();
    const requestId = await insertPendingRequest({
      userId: u.id,
      oldEmail: u.email,
      expiresAt: new Date(Date.now() - 60 * 60 * 1000),
    });

    const first = await runEmailChangeExpirySweep();
    expect(first.expired).toBeGreaterThanOrEqual(1);

    const second = await runEmailChangeExpirySweep();
    // The row is no longer pending, so the second pass should not touch it.
    // (Other test rows may still be in flight, so we only assert about ours.)
    const matchingLogs = await db
      .select()
      .from(activityLogsTable)
      .where(
        and(
          eq(activityLogsTable.action, "email_change_expired"),
          eq(activityLogsTable.actorName, "system"),
        ),
      );
    const ours = matchingLogs.filter((l) => {
      try {
        const meta = JSON.parse(l.metadata ?? "{}") as { requestId?: string };
        return meta.requestId === requestId;
      } catch {
        return false;
      }
    });
    expect(ours.length).toBe(1);
    expect(second).toBeTruthy();
  });
});
