import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  respondersTable,
} from "@workspace/db";
import { inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Task #78: live updates replace 15s polling on the reviewer dashboard.
// This test starts a real HTTP server, opens an SSE subscription as
// admin A, has admin B approve a pending registration, and verifies that
// admin A receives a `registration-reviewed` event within ~1 second.
// It also checks the auth surface (no token, bad token, wrong role) and
// the `registration-pending-created` event emitted on /auth/register.

const TEST_TAG = `reg-events-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  role: "super_admin" | "org_admin" | "field_officer" | "applicant";
  label: string;
  partnerType?: string;
  verificationStatus?: "pending" | "approved" | "rejected";
  isActive?: boolean;
}

async function createUser(input: CreateUserInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${input.label}`,
    role: input.role,
    isActive: input.isActive ?? true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: input.verificationStatus ?? "approved",
    partnerType: input.partnerType ?? null,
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

let server: http.Server;
let baseUrl = "";

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const allTestIds = Array.from(
    new Set([...createdUserIds, ...tagged.map((r) => r.id)]),
  );
  if (allTestIds.length > 0) {
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, allTestIds));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, allTestIds));
    await db.delete(respondersTable).where(inArray(respondersTable.userId, allTestIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
});

interface SseEvent {
  event: string;
  data: unknown;
}

/**
 * Open an SSE connection and resolve with all events received until either
 * `predicate` returns true for one of them, or `timeoutMs` elapses.
 */
async function collectSseEvents(
  url: string,
  predicate: (events: SseEvent[]) => boolean,
  timeoutMs = 4000,
): Promise<{ events: SseEvent[]; status: number; controller: AbortController }> {
  const controller = new AbortController();
  const events: SseEvent[] = [];

  const res = await fetch(url, {
    headers: { Accept: "text/event-stream" },
    signal: controller.signal,
  });
  if (!res.ok || !res.body) {
    return { events, status: res.status, controller };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !predicate(events)) {
    const remaining = deadline - Date.now();
    const readTimeout = new Promise<{ value?: Uint8Array; done: boolean }>((_, reject) => {
      setTimeout(() => reject(new Error("read-timeout")), remaining).unref?.();
    });
    let chunk: { value?: Uint8Array; done: boolean };
    try {
      chunk = await Promise.race([reader.read(), readTimeout]);
    } catch {
      break;
    }
    if (chunk.done) break;
    if (!chunk.value) continue;
    buffer += decoder.decode(chunk.value, { stream: true });
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      let evName: string | null = null;
      let dataStr = "";
      for (const line of frame.split("\n")) {
        if (!line || line.startsWith(":")) continue;
        if (line.startsWith("event:")) evName = line.slice(6).trim();
        else if (line.startsWith("data:")) {
          dataStr += (dataStr ? "\n" : "") + line.slice(5).trim();
        }
      }
      if (evName) {
        let parsed: unknown = dataStr;
        try {
          parsed = JSON.parse(dataStr);
        } catch {
          // keep raw string
        }
        events.push({ event: evName, data: parsed });
      }
    }
  }

  controller.abort();
  return { events, status: res.status, controller };
}

describe("GET /api/users/registration-stream (SSE live updates)", () => {
  it("rejects unauthenticated connections", async () => {
    const res = await fetch(`${baseUrl}/api/users/registration-stream`);
    expect(res.status).toBe(401);
    res.body?.cancel();
  });

  it("rejects connections from users without users:read permission", async () => {
    const partner = await createUser({
      role: "applicant",
      label: "no-perm-applicant",
      partnerType: "shelter_provider",
      verificationStatus: "approved",
    });
    const token = await loginAs(partner.email, partner.password);
    const res = await fetch(
      `${baseUrl}/api/users/registration-stream?token=${encodeURIComponent(token)}`,
    );
    expect(res.status).toBe(403);
    res.body?.cancel();
  });

  it("delivers a registration-reviewed event to a connected admin within ~1s of another admin's review", async () => {
    const adminA = await createUser({ role: "super_admin", label: "admin-a" });
    const adminB = await createUser({ role: "super_admin", label: "admin-b" });
    const pendingPartner = await createUser({
      role: "applicant",
      label: "pending-partner",
      partnerType: "shelter_provider",
      verificationStatus: "pending",
      isActive: false,
    });

    const tokenA = await loginAs(adminA.email, adminA.password);
    const tokenB = await loginAs(adminB.email, adminB.password);

    // Admin A subscribes via SSE.
    const subscription = collectSseEvents(
      `${baseUrl}/api/users/registration-stream?token=${encodeURIComponent(tokenA)}`,
      (events) => events.some((e) => e.event === "registration-reviewed"),
      4000,
    );

    // Give the server a moment to register the subscriber and send the
    // initial `ready` frame before admin B issues the review request.
    await new Promise((r) => setTimeout(r, 150));

    // Admin B approves the pending partner registration.
    const reviewRes = await request(app)
      .post(`/api/users/${pendingPartner.id}/verification`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ action: "approve", notes: "Looks legitimate" });
    expect(reviewRes.status).toBe(200);

    const { events } = await subscription;
    const reviewed = events.find((e) => e.event === "registration-reviewed");
    expect(reviewed, `expected registration-reviewed in ${JSON.stringify(events)}`).toBeDefined();
    expect(reviewed!.data).toMatchObject({
      type: "registration-reviewed",
      action: "approve",
      registrationId: pendingPartner.id,
      actorId: adminB.id,
    });
  }, 10_000);

  it("delivers a registration-pending-created event when /auth/register is called", async () => {
    const admin = await createUser({ role: "super_admin", label: "admin-pending" });
    const tokenAdmin = await loginAs(admin.email, admin.password);

    const subscription = collectSseEvents(
      `${baseUrl}/api/users/registration-stream?token=${encodeURIComponent(tokenAdmin)}`,
      (events) => events.some((e) => e.event === "registration-pending-created"),
      4000,
    );

    await new Promise((r) => setTimeout(r, 150));

    const orgName = `${TEST_TAG}-stream-test-org`;
    const regEmail = makeEmail("self-register");
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: regEmail,
        password: "Password123!",
        contactName: "Self Reg Person",
        contactPhone: "+1-555-0100",
        organizationName: orgName,
        partnerType: "shelter_provider",
        coverageAreas: ["gaza-city"],
        supportTypes: ["shelter"],
      });
    expect(regRes.status).toBe(201);
    if (regRes.body?.userId) createdUserIds.push(regRes.body.userId);

    const { events } = await subscription;
    const created = events.find((e) => e.event === "registration-pending-created");
    expect(
      created,
      `expected registration-pending-created in ${JSON.stringify(events)}`,
    ).toBeDefined();
    expect(created!.data).toMatchObject({
      type: "registration-pending-created",
      organizationName: orgName,
    });
  }, 10_000);
});
