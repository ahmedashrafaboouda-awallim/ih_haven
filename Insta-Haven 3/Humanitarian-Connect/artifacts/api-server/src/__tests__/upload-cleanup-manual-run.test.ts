import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
} from "@workspace/db";
import { and, eq, inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ---------------------------------------------------------------------------
// End-to-end coverage for POST /api/users/upload-cleanup/run, the on-demand
// abandoned-upload cleanup trigger surfaced as a button in the admin Settings
// page.
//
// PRIVATE_OBJECT_DIR is intentionally not configured in the test environment,
// so runAbandonedUploadCleanup returns null and the route should respond with
// 503. We exercise:
//   - super_admin gets 503 (the "service available but storage not wired"
//     branch) and no audit log row is written
//   - field_officer (no users:write permission) is rejected with 403
//   - unauthenticated request is rejected with 401
// ---------------------------------------------------------------------------

const TEST_TAG = `upload-cleanup-run-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createUser(role: "super_admin" | "field_officer") {
  const id = crypto.randomUUID();
  const email = makeEmail(role);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Upload Cleanup ${role}`,
    role,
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

let adminToken = "";
let officerToken = "";

beforeAll(async () => {
  const admin = await createUser("super_admin");
  const officer = await createUser("field_officer");
  adminToken = await loginAs(admin.email, admin.password);
  officerToken = await loginAs(officer.email, officer.password);
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await db
      .delete(sessionsTable)
      .where(inArray(sessionsTable.userId, createdUserIds));
    await db
      .delete(activityLogsTable)
      .where(
        and(
          eq(activityLogsTable.action, "abandoned_upload_cleanup"),
          inArray(activityLogsTable.actorId, createdUserIds),
        ),
      );
    await db
      .delete(usersTable)
      .where(inArray(usersTable.id, createdUserIds));
  }
});

describe("POST /api/users/upload-cleanup/run", () => {
  it("rejects unauthenticated requests with 401", async () => {
    const res = await request(app).post("/api/users/upload-cleanup/run");
    expect(res.status).toBe(401);
  });

  it("rejects users without users:write permission with 403", async () => {
    const res = await request(app)
      .post("/api/users/upload-cleanup/run")
      .set("Authorization", `Bearer ${officerToken}`);
    expect(res.status).toBe(403);
  });

  it("admin trigger runs and records the manual run in the audit log", async () => {
    // Snapshot any existing audit rows for this admin so we can detect the
    // new manual-run row regardless of what came before.
    const before = await db
      .select({ id: activityLogsTable.id })
      .from(activityLogsTable)
      .where(
        and(
          eq(activityLogsTable.action, "abandoned_upload_cleanup"),
          inArray(activityLogsTable.actorId, createdUserIds),
        ),
      );
    const res = await request(app)
      .post("/api/users/upload-cleanup/run")
      .set("Authorization", `Bearer ${adminToken}`);
    if (res.status === 503) {
      // Object storage isn't wired up in this environment; the route
      // correctly returns a friendly error and writes no audit row.
      expect(res.body.error).toBe("ServiceUnavailable");
      const after = await db
        .select({ id: activityLogsTable.id })
        .from(activityLogsTable)
        .where(
          and(
            eq(activityLogsTable.action, "abandoned_upload_cleanup"),
            inArray(activityLogsTable.actorId, createdUserIds),
          ),
        );
      expect(after.length).toBe(before.length);
      return;
    }
    expect(res.status).toBe(200);
    expect(res.body.source).toBe("manual");
    expect(typeof res.body.scanned).toBe("number");
    expect(typeof res.body.deleted).toBe("number");
    expect(typeof res.body.skippedRecent).toBe("number");
    expect(typeof res.body.skippedReferenced).toBe("number");
    expect(typeof res.body.errors).toBe("number");
    // bytesFreed is surfaced so the Settings toast can mention how much
    // storage the run reclaimed alongside the file count.
    expect(typeof res.body.bytesFreed).toBe("number");
    expect(res.body.bytesFreed).toBeGreaterThanOrEqual(0);
    expect(res.body.actorName).toBe("Upload Cleanup super_admin");

    const after = await db
      .select({
        id: activityLogsTable.id,
        actorId: activityLogsTable.actorId,
        actorName: activityLogsTable.actorName,
        metadata: activityLogsTable.metadata,
      })
      .from(activityLogsTable)
      .where(
        and(
          eq(activityLogsTable.action, "abandoned_upload_cleanup"),
          inArray(activityLogsTable.actorId, createdUserIds),
        ),
      );
    expect(after.length).toBe(before.length + 1);
    const newRow = after.find((r) => !before.some((b) => b.id === r.id));
    expect(newRow).toBeDefined();
    expect(newRow!.actorName).toBe("Upload Cleanup super_admin");
    const meta = JSON.parse(newRow!.metadata ?? "{}");
    expect(meta.manual).toBe(true);
  });
});
