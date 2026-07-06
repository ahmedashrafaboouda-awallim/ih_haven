import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  respondersTable,
  activityLogsTable,
} from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import { getSelfDeactivatedResponderIds } from "../routes/responders.js";

// ---------------------------------------------------------------------------
// Coverage for the "partner deactivated themselves" indicator. Two pieces of
// production logic both derive their answer from the activity log timeline,
// so we test them together against a realistic seeded log:
//
//   1. `getSelfDeactivatedResponderIds` — used by GET /api/responders to
//      flag inactive partners with the `selfDeactivated` badge. Latest
//      `responder_self_*` event wins; reactivation flips the flag back off.
//
//   2. `selfDeactivated30d` — the count returned by GET /api/dashboard/summary.
//      Only inactive responders whose latest self-toggle is a deactivation
//      within the last 30 days should be counted, and each responder counts
//      at most once even if they have many history rows.
// ---------------------------------------------------------------------------

const TEST_TAG = `self-deact-test-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdResponderIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createSuperAdmin() {
  const id = crypto.randomUUID();
  const email = makeEmail("admin");
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: "Test Admin",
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

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

async function insertResponder(opts: {
  name: string;
  isActive?: boolean;
}) {
  const id = crypto.randomUUID();
  await db.insert(respondersTable).values({
    id,
    name: `${TEST_TAG}-${opts.name}`,
    type: "ngo",
    coverageAreas: JSON.stringify(["Rafah"]),
    supportTypes: JSON.stringify(["food"]),
    contactName: "Test Contact",
    contactEmail: makeEmail("resp"),
    contactPhone: "+1234567890",
    isActive: opts.isActive ?? false,
  });
  createdResponderIds.push(id);
  return id;
}

async function insertSelfToggleLog(opts: {
  responderId: string;
  action: "responder_self_deactivated" | "responder_self_reactivated";
  createdAt: Date;
}) {
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: opts.action,
    description: `${opts.action} for ${opts.responderId}`,
    actorId: null,
    actorName: null,
    metadata: JSON.stringify({
      responderId: opts.responderId,
      self: true,
    }),
    createdAt: opts.createdAt,
  });
}

async function clearWorld() {
  // Wipe activity logs and responders so each test owns its dataset. The
  // global setup hands every file a freshly-provisioned DB, but we still
  // share state across `it` blocks within this file so we reset between
  // each one for deterministic counts.
  await db.delete(activityLogsTable);
  await db.delete(respondersTable);
  createdResponderIds.length = 0;
}

beforeAll(async () => {
  await clearWorld();
});

beforeEach(async () => {
  await clearWorld();
});

afterAll(async () => {
  await db.delete(activityLogsTable);
  if (createdResponderIds.length > 0) {
    await db.delete(respondersTable).where(inArray(respondersTable.id, createdResponderIds));
  }
  if (createdUserIds.length > 0) {
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
});

describe("getSelfDeactivatedResponderIds", () => {
  it("returns an empty map for an empty input list (no DB query)", async () => {
    const result = await getSelfDeactivatedResponderIds([]);
    expect(result.size).toBe(0);
  });

  it("returns no entry for responders that have never had a self-toggle event", async () => {
    const id = await insertResponder({ name: "no-events" });
    const result = await getSelfDeactivatedResponderIds([id]);
    expect(result.has(id)).toBe(false);
  });

  it("returns the deactivation timestamp when the responder's only event is a self-deactivation", async () => {
    const id = await insertResponder({ name: "single-deact" });
    const at = new Date("2026-01-15T12:00:00Z");
    await insertSelfToggleLog({ responderId: id, action: "responder_self_deactivated", createdAt: at });

    const result = await getSelfDeactivatedResponderIds([id]);
    expect(result.has(id)).toBe(true);
    expect(result.get(id)?.toISOString()).toBe(at.toISOString());
  });

  it("treats the most recent event as authoritative — a later reactivation flips the flag back off", async () => {
    const id = await insertResponder({ name: "deact-then-react" });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_reactivated",
      createdAt: new Date("2026-02-01T00:00:00Z"),
    });

    const result = await getSelfDeactivatedResponderIds([id]);
    expect(result.has(id)).toBe(false);
  });

  it("treats the most recent event as authoritative — a later deactivation wins over an earlier reactivation", async () => {
    const id = await insertResponder({ name: "react-then-deact" });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_reactivated",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });
    const latest = new Date("2026-03-01T00:00:00Z");
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: latest,
    });

    const result = await getSelfDeactivatedResponderIds([id]);
    expect(result.has(id)).toBe(true);
    expect(result.get(id)?.toISOString()).toBe(latest.toISOString());
  });

  it("handles many history rows and returns the timestamp of the latest deactivation", async () => {
    const id = await insertResponder({ name: "many-events" });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: new Date("2025-06-01T00:00:00Z"),
    });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_reactivated",
      createdAt: new Date("2025-09-01T00:00:00Z"),
    });
    const latest = new Date("2026-04-15T08:30:00Z");
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: latest,
    });

    const result = await getSelfDeactivatedResponderIds([id]);
    expect(result.get(id)?.toISOString()).toBe(latest.toISOString());
  });

  it("only returns entries for responders included in the input list", async () => {
    const inListId = await insertResponder({ name: "in-list" });
    const outOfListId = await insertResponder({ name: "out-of-list" });
    const at = new Date("2026-04-01T00:00:00Z");
    await insertSelfToggleLog({ responderId: inListId, action: "responder_self_deactivated", createdAt: at });
    await insertSelfToggleLog({ responderId: outOfListId, action: "responder_self_deactivated", createdAt: at });

    const result = await getSelfDeactivatedResponderIds([inListId]);
    expect(result.has(inListId)).toBe(true);
    expect(result.has(outOfListId)).toBe(false);
  });
});

describe("GET /api/dashboard/summary — selfDeactivated30d", () => {
  it("returns 0 when no responders have any self-toggle events", async () => {
    await insertResponder({ name: "inactive-no-events", isActive: false });
    const admin = await createSuperAdmin();
    const token = await loginAs(admin.email, admin.password);
    const res = await request(app)
      .get("/api/dashboard/summary")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.selfDeactivated30d).toBe(0);
  });

  it("counts an inactive responder whose latest self-toggle is a recent deactivation", async () => {
    const id = await insertResponder({ name: "recent-deact", isActive: false });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: new Date(),
    });

    const admin = await createSuperAdmin();
    const token = await loginAs(admin.email, admin.password);
    const res = await request(app)
      .get("/api/dashboard/summary")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.selfDeactivated30d).toBe(1);
  });

  it("does NOT count active responders even if their latest self-toggle was recent", async () => {
    // Edge case: an admin force-flipped the row back to active without a
    // matching reactivation log. The badge is for *inactive* partners only.
    const id = await insertResponder({ name: "active-with-recent-deact", isActive: true });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: new Date(),
    });

    const admin = await createSuperAdmin();
    const token = await loginAs(admin.email, admin.password);
    const res = await request(app)
      .get("/api/dashboard/summary")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.selfDeactivated30d).toBe(0);
  });

  it("does NOT count deactivations older than 30 days", async () => {
    const id = await insertResponder({ name: "old-deact", isActive: false });
    const longAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: longAgo,
    });

    const admin = await createSuperAdmin();
    const token = await loginAs(admin.email, admin.password);
    const res = await request(app)
      .get("/api/dashboard/summary")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.selfDeactivated30d).toBe(0);
  });

  it("does NOT count responders whose latest self-toggle is a reactivation, even if older deactivations are recent", async () => {
    const id = await insertResponder({ name: "react-after-deact", isActive: false });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_reactivated",
      createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    });

    const admin = await createSuperAdmin();
    const token = await loginAs(admin.email, admin.password);
    const res = await request(app)
      .get("/api/dashboard/summary")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.selfDeactivated30d).toBe(0);
  });

  it("deduplicates per responder — multiple deactivation events count as one partner", async () => {
    const id = await insertResponder({ name: "many-deacts", isActive: false });
    // Three separate deactivation events for the same responder, all recent.
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
    });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    });
    await insertSelfToggleLog({
      responderId: id,
      action: "responder_self_deactivated",
      createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
    });

    const admin = await createSuperAdmin();
    const token = await loginAs(admin.email, admin.password);
    const res = await request(app)
      .get("/api/dashboard/summary")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.selfDeactivated30d).toBe(1);
  });

  it("counts multiple distinct responders independently", async () => {
    const idA = await insertResponder({ name: "partner-a", isActive: false });
    const idB = await insertResponder({ name: "partner-b", isActive: false });
    const idC = await insertResponder({ name: "partner-c-reactivated", isActive: false });
    await insertSelfToggleLog({
      responderId: idA,
      action: "responder_self_deactivated",
      createdAt: new Date(),
    });
    await insertSelfToggleLog({
      responderId: idB,
      action: "responder_self_deactivated",
      createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    });
    // C deactivated then reactivated — should not count.
    await insertSelfToggleLog({
      responderId: idC,
      action: "responder_self_deactivated",
      createdAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
    });
    await insertSelfToggleLog({
      responderId: idC,
      action: "responder_self_reactivated",
      createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
    });

    const admin = await createSuperAdmin();
    const token = await loginAs(admin.email, admin.password);
    const res = await request(app)
      .get("/api/dashboard/summary")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.selfDeactivated30d).toBe(2);
  });
});
