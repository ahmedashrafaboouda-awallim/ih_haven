import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, usersTable, sessionsTable, activityLogsTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Coverage for the new actor (= actorId) filter on GET /api/audit, which
// lets admins narrow the audit log to a single actor while investigating
// an incident. Asserts:
//   1. ?actorId=<id> returns only rows authored by that actor.
//   2. Combines cleanly with the existing ?action= filter (intersection,
//      not union).
//   3. The legacy ?userId= alias still filters by actorId (so the partner
//      profile modal that pre-dates this task keeps working).
//   4. ?actorId= wins when both ?actorId= and ?userId= are supplied.

const TEST_TAG = `audit-actor-filter-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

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

async function seedLog(actorId: string, action: string, description: string) {
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    actorId,
    actorName: `actor-${actorId.slice(0, 6)}`,
    action,
    description,
    metadata: null,
  });
}

describe("GET /api/audit?actorId= filter", () => {
  let alice: Awaited<ReturnType<typeof createAdmin>>;
  let bob: Awaited<ReturnType<typeof createAdmin>>;
  let viewer: Awaited<ReturnType<typeof createAdmin>>;
  let token: string;

  beforeAll(async () => {
    alice = await createAdmin("alice");
    bob = await createAdmin("bob");
    viewer = await createAdmin("viewer");
    token = await login(viewer.email, viewer.password);

    // Two distinct actions so we can test the action+actor intersection.
    await seedLog(alice.id, "actor_filter_test_alpha", "alice did alpha");
    await seedLog(alice.id, "actor_filter_test_beta", "alice did beta");
    await seedLog(bob.id, "actor_filter_test_alpha", "bob did alpha");
    await seedLog(bob.id, "actor_filter_test_beta", "bob did beta");
  });

  afterAll(async () => {
    if (createdUserIds.length === 0) return;
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.actorId, createdUserIds));
    await db
      .delete(sessionsTable)
      .where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  });

  it("returns only rows for the supplied actorId", async () => {
    const res = await request(app)
      .get(`/api/audit?actorId=${alice.id}&limit=200`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const aliceRows = (res.body.rows as Array<{ actorId: string }>).filter(
      (r) => r.actorId === alice.id || r.actorId === bob.id,
    );
    expect(aliceRows.length).toBeGreaterThan(0);
    expect(aliceRows.every((r) => r.actorId === alice.id)).toBe(true);
  });

  it("intersects cleanly with the existing ?action= filter", async () => {
    const res = await request(app)
      .get(
        `/api/audit?actorId=${alice.id}&action=actor_filter_test_alpha&limit=200`,
      )
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const rows = res.body.rows as Array<{
      actorId: string;
      action: string;
      description: string;
    }>;
    const ours = rows.filter(
      (r) =>
        (r.actorId === alice.id || r.actorId === bob.id) &&
        r.action === "actor_filter_test_alpha",
    );
    expect(ours.length).toBe(1);
    expect(ours[0]!.description).toBe("alice did alpha");
  });

  it("treats ?userId= as a backward-compat alias for ?actorId=", async () => {
    const res = await request(app)
      .get(`/api/audit?userId=${bob.id}&limit=200`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const ours = (res.body.rows as Array<{ actorId: string }>).filter(
      (r) => r.actorId === alice.id || r.actorId === bob.id,
    );
    expect(ours.length).toBeGreaterThan(0);
    expect(ours.every((r) => r.actorId === bob.id)).toBe(true);
  });

  it("prefers ?actorId= when both ?actorId= and ?userId= are supplied", async () => {
    const res = await request(app)
      .get(`/api/audit?actorId=${alice.id}&userId=${bob.id}&limit=200`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const ours = (res.body.rows as Array<{ actorId: string }>).filter(
      (r) => r.actorId === alice.id || r.actorId === bob.id,
    );
    expect(ours.length).toBeGreaterThan(0);
    expect(ours.every((r) => r.actorId === alice.id)).toBe(true);
  });
});
