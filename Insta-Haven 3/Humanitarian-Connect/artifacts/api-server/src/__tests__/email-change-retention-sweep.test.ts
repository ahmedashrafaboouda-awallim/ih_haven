import { afterAll, beforeEach, afterEach, describe, expect, it } from "vitest";
import crypto from "crypto";
import {
  db,
  usersTable,
  activityLogsTable,
  emailChangeRequestsTable,
  type EmailChangeStatus,
} from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import { hashPassword } from "../lib/auth.js";
import {
  EMAIL_CHANGE_RETENTION_DAYS,
  runEmailChangeRetentionSweep,
} from "../lib/emailChange.js";

// ---------------------------------------------------------------------------
// Coverage for the retention sweep that hard-deletes very old resolved
// email-change requests (status confirmed/revoked/cancelled/expired/
// superseded) so the email_change_requests table can't grow unbounded.
//
// Boundary rules:
//   - resolvedAt strictly older than the cutoff (now - retentionDays) is
//     deleted, regardless of status, as long as status != "pending".
//   - resolvedAt equal to or newer than the cutoff is preserved.
//   - pending rows are NEVER deleted (they have NULL resolvedAt and the
//     sweep also excludes them defensively by status).
//   - Activity-log rows referencing the deleted request IDs must remain
//     in place (they are the long-term audit trail).
// ---------------------------------------------------------------------------

const TEST_TAG = `email-retention-sweep-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createUser(): Promise<{ id: string; email: string }> {
  const id = crypto.randomUUID();
  const email = makeEmail("user");
  await db.insert(usersTable).values({
    id,
    email,
    name: "Retention Sweep User",
    role: "applicant",
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword("Password123!"),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: "approved",
  });
  createdUserIds.push(id);
  return { id, email };
}

async function insertResolvedRequest(params: {
  userId: string;
  oldEmail: string;
  status: Exclude<EmailChangeStatus, "pending">;
  resolvedAt: Date;
}): Promise<string> {
  const id = crypto.randomUUID();
  // Place expiresAt and requestedAt close to resolvedAt so the row looks
  // realistic (a request that was acted on shortly after being created).
  const requestedAt = new Date(params.resolvedAt.getTime() - 60_000);
  const expiresAt = new Date(
    params.resolvedAt.getTime() + 24 * 60 * 60 * 1000,
  );
  await db.insert(emailChangeRequestsTable).values({
    id,
    userId: params.userId,
    oldEmail: params.oldEmail,
    newEmail: makeEmail("new"),
    confirmTokenHash: crypto.randomBytes(32).toString("hex"),
    revokeTokenHash: crypto.randomBytes(32).toString("hex"),
    status: params.status,
    expiresAt,
    requestedAt,
    resolvedAt: params.resolvedAt,
    resendCount: "0",
    createdAt: requestedAt,
    updatedAt: params.resolvedAt,
  });
  return id;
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

async function purgeTaggedRows(): Promise<void> {
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const ids = tagged.map((r) => r.id);
  if (ids.length === 0) return;
  await db
    .delete(emailChangeRequestsTable)
    .where(inArray(emailChangeRequestsTable.userId, ids));
  await db
    .delete(activityLogsTable)
    .where(inArray(activityLogsTable.actorId, ids));
}

beforeEach(async () => {
  await purgeTaggedRows();
});

afterEach(async () => {
  await purgeTaggedRows();
});

afterAll(async () => {
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const ids = Array.from(new Set([...createdUserIds, ...tagged.map((r) => r.id)]));
  if (ids.length === 0) return;
  await db
    .delete(emailChangeRequestsTable)
    .where(inArray(emailChangeRequestsTable.userId, ids));
  await db
    .delete(activityLogsTable)
    .where(inArray(activityLogsTable.actorId, ids));
  await db.delete(usersTable).where(inArray(usersTable.id, ids));
});

const DAY_MS = 24 * 60 * 60 * 1000;

describe("Email change retention sweep", () => {
  it("deletes resolved rows whose resolvedAt is older than the retention cutoff", async () => {
    const u = await createUser();
    const retentionDays = 30;
    const justOver = new Date(Date.now() - (retentionDays + 1) * DAY_MS);
    const id = await insertResolvedRequest({
      userId: u.id,
      oldEmail: u.email,
      status: "confirmed",
      resolvedAt: justOver,
    });

    const result = await runEmailChangeRetentionSweep({ retentionDays });
    expect(result.deleted).toBeGreaterThanOrEqual(1);
    expect(result.retentionDays).toBe(retentionDays);

    const rows = await db
      .select({ id: emailChangeRequestsTable.id })
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.id, id));
    expect(rows.length).toBe(0);
  });

  it("preserves resolved rows whose resolvedAt is just inside the retention window", async () => {
    const u = await createUser();
    const retentionDays = 30;
    // Comfortably inside the window so clock drift between the test
    // computing the timestamp and the sweep computing the cutoff can't
    // flip the assertion.
    const justInside = new Date(Date.now() - (retentionDays - 1) * DAY_MS);
    const id = await insertResolvedRequest({
      userId: u.id,
      oldEmail: u.email,
      status: "confirmed",
      resolvedAt: justInside,
    });

    await runEmailChangeRetentionSweep({ retentionDays });

    const [row] = await db
      .select()
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.id, id));
    expect(row).toBeTruthy();
    expect(row!.status).toBe("confirmed");
  });

  it("never deletes pending rows, even ones older than the cutoff", async () => {
    const u = await createUser();
    const retentionDays = 30;
    // A pending row whose expiresAt is well past the retention cutoff.
    // The expiry sweep would normally have flipped this to "expired"
    // first, but if for any reason it hasn't, the retention sweep must
    // still leave it alone.
    const longAgoExpiry = new Date(Date.now() - (retentionDays + 5) * DAY_MS);
    const id = await insertPendingRequest({
      userId: u.id,
      oldEmail: u.email,
      expiresAt: longAgoExpiry,
    });

    await runEmailChangeRetentionSweep({ retentionDays });

    const [row] = await db
      .select()
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.id, id));
    expect(row).toBeTruthy();
    expect(row!.status).toBe("pending");
  });

  it("deletes old rows across every resolved status (confirmed/revoked/cancelled/expired/superseded)", async () => {
    const u = await createUser();
    const retentionDays = 30;
    const wayOld = new Date(Date.now() - (retentionDays + 10) * DAY_MS);
    const statuses: Exclude<EmailChangeStatus, "pending">[] = [
      "confirmed",
      "revoked",
      "cancelled",
      "expired",
      "superseded",
    ];
    const ids: string[] = [];
    for (const status of statuses) {
      ids.push(
        await insertResolvedRequest({
          userId: u.id,
          oldEmail: u.email,
          status,
          resolvedAt: wayOld,
        }),
      );
    }

    await runEmailChangeRetentionSweep({ retentionDays });

    const remaining = await db
      .select({ id: emailChangeRequestsTable.id })
      .from(emailChangeRequestsTable)
      .where(inArray(emailChangeRequestsTable.id, ids));
    expect(remaining.length).toBe(0);
  });

  it("leaves activity-log rows referencing the deleted request intact", async () => {
    const u = await createUser();
    const retentionDays = 30;
    const wayOld = new Date(Date.now() - (retentionDays + 10) * DAY_MS);
    const requestId = await insertResolvedRequest({
      userId: u.id,
      oldEmail: u.email,
      status: "confirmed",
      resolvedAt: wayOld,
    });

    const logId = crypto.randomUUID();
    await db.insert(activityLogsTable).values({
      id: logId,
      action: "email_change_confirmed",
      description: `Email change for ${u.email} confirmed`,
      actorId: u.id,
      actorName: "Retention Sweep User",
      metadata: JSON.stringify({ requestId, targetUserId: u.id }),
      createdAt: wayOld,
    });

    await runEmailChangeRetentionSweep({ retentionDays });

    // The request row is gone...
    const reqRows = await db
      .select({ id: emailChangeRequestsTable.id })
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.id, requestId));
    expect(reqRows.length).toBe(0);

    // ...but the audit-log row that points at it must still be there.
    const [log] = await db
      .select()
      .from(activityLogsTable)
      .where(eq(activityLogsTable.id, logId));
    expect(log).toBeTruthy();
    const meta = JSON.parse(log!.metadata ?? "{}") as { requestId?: string };
    expect(meta.requestId).toBe(requestId);
  });

  it("uses the default retention window when no override is provided", async () => {
    const result = await runEmailChangeRetentionSweep();
    expect(result.retentionDays).toBe(EMAIL_CHANGE_RETENTION_DAYS);
    // Cutoff should be roughly EMAIL_CHANGE_RETENTION_DAYS in the past.
    const expectedCutoffMs =
      result.ranAt.getTime() - EMAIL_CHANGE_RETENTION_DAYS * DAY_MS;
    expect(Math.abs(result.cutoff.getTime() - expectedCutoffMs)).toBeLessThan(1000);
  });
});
