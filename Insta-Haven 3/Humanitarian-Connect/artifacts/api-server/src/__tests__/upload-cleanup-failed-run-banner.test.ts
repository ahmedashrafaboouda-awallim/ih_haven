import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
} from "@workspace/db";
import { and, eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import {
  ABANDONED_UPLOAD_CLEANUP_ACTION,
  ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
  ABANDONED_UPLOAD_CLEANUP_FAILURE_NOTIFY_WINDOW_MS,
} from "../lib/uploadCleanup.js";

// ---------------------------------------------------------------------------
// Coverage for the `lastFailedRun` field on GET /api/users/upload-cleanup,
// which powers the dashboard banner that nudges admins when a recent
// abandoned-upload cleanup run reported errors > 0.
//
// We seed a realistic mix of cleanup runs (recent failure, recent success,
// older failure, very-old failure outside the notify window) and assert:
//   - lastFailedRun surfaces the most recent run with errors > 0 within
//     the 7-day notify window (and includes its activity-log id so the
//     client can dismiss it deterministically)
//   - older successful runs that came after the failure don't replace it
//   - failures that fell outside the notify window are excluded
//   - when no recent runs failed, lastFailedRun is null
// ---------------------------------------------------------------------------

const TEST_TAG = `upload-cleanup-failed-banner-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const seededRunIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createAdmin(label: string) {
  const id = crypto.randomUUID();
  const email = makeEmail(label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Upload Cleanup Failed ${label}`,
    role: "super_admin",
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    partnerType: null,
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

interface SeedRunInput {
  ranAt: Date;
  source: "scheduled" | "manual";
  actorName?: string;
  scanned?: number;
  deleted?: number;
  errors?: number;
}

async function seedRun(input: SeedRunInput): Promise<string> {
  const id = crypto.randomUUID();
  const actorName =
    input.source === "manual"
      ? (input.actorName ?? "Failed Banner Manual Actor")
      : "system";
  const scanned = input.scanned ?? 0;
  const deleted = input.deleted ?? 0;
  const errors = input.errors ?? 0;
  await db.insert(activityLogsTable).values({
    id,
    action: ABANDONED_UPLOAD_CLEANUP_ACTION,
    description: `[${TEST_TAG}] seeded ${input.source} run errors=${errors}`,
    actorId: null,
    actorName,
    metadata: JSON.stringify({
      scanned,
      deleted,
      skippedRecent: 0,
      skippedReferenced: 0,
      errors,
      ranAt: input.ranAt.toISOString(),
      manual: input.source === "manual",
    }),
    createdAt: input.ranAt,
  });
  seededRunIds.push(id);
  return id;
}

let adminToken = "";

beforeAll(async () => {
  const admin = await createAdmin("primary");
  adminToken = await loginAs(admin.email, admin.password);
});

afterAll(async () => {
  if (seededRunIds.length > 0) {
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.id, seededRunIds));
  }
  await db
    .delete(activityLogsTable)
    .where(
      and(
        eq(activityLogsTable.action, ABANDONED_UPLOAD_CLEANUP_ACTION),
        like(activityLogsTable.description, `[${TEST_TAG}]%`),
      ),
    );
  if (createdUserIds.length > 0) {
    await db
      .delete(activityLogsTable)
      .where(
        and(
          eq(
            activityLogsTable.action,
            ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
          ),
          inArray(activityLogsTable.actorId, createdUserIds),
        ),
      );
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.actorId, createdUserIds));
    await db
      .delete(sessionsTable)
      .where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const ids = tagged.map((r) => r.id);
  if (ids.length > 0) {
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.actorId, ids));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, ids));
    await db.delete(usersTable).where(inArray(usersTable.id, ids));
  }
});

interface CleanupRunDto {
  id: string;
  ranAt: string;
  scanned: number;
  deleted: number;
  skippedRecent: number;
  skippedReferenced: number;
  errors: number;
  source: "scheduled" | "manual";
  actorName: string | null;
}

async function fetchStatus(): Promise<{
  lastFailedRun: CleanupRunDto | null;
  recentRuns: CleanupRunDto[];
}> {
  const res = await request(app)
    .get("/api/users/upload-cleanup")
    .set("Authorization", `Bearer ${adminToken}`);
  expect(res.status).toBe(200);
  return res.body;
}

describe("GET /api/users/upload-cleanup lastFailedRun", () => {
  it("returns null when no recent runs have errors > 0", async () => {
    const body = await fetchStatus();
    expect(body.lastFailedRun).toBeNull();
  });

  it("surfaces the most recent failed run within the notify window with its activity-log id", async () => {
    const now = Date.now();
    // Older failure (still within window) should be eclipsed by the
    // more-recent failure.
    await seedRun({
      ranAt: new Date(now - 4 * 24 * 60 * 60 * 1000),
      source: "scheduled",
      scanned: 5,
      deleted: 1,
      errors: 4,
    });
    // Recent successful run should NOT clear the banner — what matters is
    // whether any failure remains in the window.
    await seedRun({
      ranAt: new Date(now - 12 * 60 * 60 * 1000),
      source: "scheduled",
      scanned: 3,
      deleted: 3,
      errors: 0,
    });
    // Most recent failure — this is what the banner should surface.
    const recentFailureId = await seedRun({
      ranAt: new Date(now - 30 * 60 * 1000),
      source: "manual",
      actorName: "Recent Failure Actor",
      scanned: 8,
      deleted: 2,
      errors: 6,
    });

    const body = await fetchStatus();
    expect(body.lastFailedRun).not.toBeNull();
    expect(body.lastFailedRun?.id).toBe(recentFailureId);
    expect(body.lastFailedRun?.errors).toBe(6);
    expect(body.lastFailedRun?.source).toBe("manual");
    expect(body.lastFailedRun?.actorName).toBe("Recent Failure Actor");
  });

  it("ignores failures that aged out past the 7-day notify window", async () => {
    // Wipe prior fixtures so this assertion stands on its own data.
    if (seededRunIds.length > 0) {
      await db
        .delete(activityLogsTable)
        .where(inArray(activityLogsTable.id, seededRunIds));
      seededRunIds.length = 0;
    }
    const tooOld =
      Date.now() - ABANDONED_UPLOAD_CLEANUP_FAILURE_NOTIFY_WINDOW_MS - 60_000;
    await seedRun({
      ranAt: new Date(tooOld),
      source: "scheduled",
      scanned: 10,
      deleted: 0,
      errors: 10,
    });

    const body = await fetchStatus();
    expect(body.lastFailedRun).toBeNull();
  });
});
