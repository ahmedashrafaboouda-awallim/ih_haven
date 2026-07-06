import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  respondersTable,
  auditAlertDeliveriesTable,
} from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ---------------------------------------------------------------------------
// Tests for the "recent audit alerts" sidebar feed shown on the settings
// page. Verifies that:
//   1. Successfully-sent audit alerts are recorded per recipient admin so
//      they can be replayed in the UI later.
//   2. GET /auth/me/recent-audit-alerts returns only the calling admin's
//      own alerts within the 7-day window, newest first.
//   3. Non-admin callers get an empty list rather than other admins' data.
// ---------------------------------------------------------------------------

interface CapturedEmail {
  to: string;
  subject: string;
}

const captured: CapturedEmail[] = [];
let originalFetch: typeof globalThis.fetch | undefined;

function urlOf(input: Parameters<typeof globalThis.fetch>[0]): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return (input as Request).url;
}

function installFetchMock() {
  originalFetch = globalThis.fetch;
  const mockFetch: typeof globalThis.fetch = async (input, init) => {
    const url = urlOf(input);
    if (url.startsWith("https://api.resend.com")) {
      try {
        const rawBody = init?.body;
        const body = typeof rawBody === "string" ? JSON.parse(rawBody) : {};
        captured.push({
          to: String(body.to ?? ""),
          subject: String(body.subject ?? ""),
        });
      } catch {
        // ignore body parse error
      }
      return new Response(JSON.stringify({ id: "test-msg-id" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (originalFetch) return originalFetch(input, init);
    throw new Error(`Unexpected fetch in test: ${url}`);
  };
  globalThis.fetch = vi.fn(mockFetch) as typeof globalThis.fetch;
}

function restoreFetch() {
  if (originalFetch) globalThis.fetch = originalFetch;
}

const TEST_TAG = `recent-alerts-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto
    .randomBytes(3)
    .toString("hex")}@test.local`;
}

interface CreateUserInput {
  role: "super_admin" | "org_admin" | "field_officer";
  isActive?: boolean;
  preferredLanguage?: "en" | "ar";
  notificationPreferences?: Record<string, boolean>;
  password?: string;
}

async function createUser(input: CreateUserInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.role);
  const password = input.password ?? "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${input.role}`,
    role: input.role,
    isActive: input.isActive ?? true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: input.preferredLanguage ?? "en",
    notificationPreferences: JSON.stringify(input.notificationPreferences ?? {}),
    verificationStatus: "approved",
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

async function flushFireAndForget() {
  for (let i = 0; i < 8; i++) {
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
}

beforeAll(() => {
  installFetchMock();
});

afterAll(async () => {
  restoreFetch();
  if (createdUserIds.length > 0) {
    await db
      .delete(auditAlertDeliveriesTable)
      .where(inArray(auditAlertDeliveriesTable.recipientUserId, createdUserIds));
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.actorId, createdUserIds));
    await db
      .delete(sessionsTable)
      .where(inArray(sessionsTable.userId, createdUserIds));
    await db
      .delete(respondersTable)
      .where(inArray(respondersTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
});

beforeEach(async () => {
  captured.length = 0;
  await db.delete(auditAlertDeliveriesTable);
  await db.delete(activityLogsTable);
  await db.delete(sessionsTable);
  await db.delete(respondersTable);
  await db.delete(usersTable);
  createdUserIds.length = 0;
});

afterEach(() => {
  captured.length = 0;
});

describe("GET /api/auth/me/recent-audit-alerts", () => {
  it("records each delivered audit alert for the receiving admin and returns it", async () => {
    const actor = await createUser({ role: "super_admin" });
    const recipient = await createUser({ role: "super_admin" });
    const otherAdmin = await createUser({ role: "org_admin" });

    // Trigger a high-risk event: actor changes another user's role.
    const target = await createUser({ role: "field_officer" });
    const actorToken = await loginAs(actor.email, actor.password);
    const patchRes = await request(app)
      .patch(`/api/users/${target.id}`)
      .set("Authorization", `Bearer ${actorToken}`)
      .send({ role: "verifier" });
    expect(patchRes.status).toBe(200);

    await flushFireAndForget();

    // Both opted-in admins should have received the email and have it
    // recorded against their own user id.
    const recipientToken = await loginAs(recipient.email, recipient.password);
    const recentRes = await request(app)
      .get("/api/auth/me/recent-audit-alerts")
      .set("Authorization", `Bearer ${recipientToken}`);
    expect(recentRes.status).toBe(200);
    expect(recentRes.body.windowDays).toBe(7);
    expect(Array.isArray(recentRes.body.alerts)).toBe(true);
    expect(recentRes.body.alerts.length).toBe(1);
    const [entry] = recentRes.body.alerts;
    expect(entry.action).toBe("user_role_changed");
    expect(typeof entry.subject).toBe("string");
    expect(entry.subject.length).toBeGreaterThan(0);
    expect(typeof entry.sentAt).toBe("string");
    // The actor who triggered the alert should NOT see it in their own feed.
    const actorRecentRes = await request(app)
      .get("/api/auth/me/recent-audit-alerts")
      .set("Authorization", `Bearer ${actorToken}`);
    expect(actorRecentRes.status).toBe(200);
    expect(actorRecentRes.body.alerts.length).toBe(0);

    // The other admin (also opted in) sees their own copy as well.
    const otherToken = await loginAs(otherAdmin.email, otherAdmin.password);
    const otherRes = await request(app)
      .get("/api/auth/me/recent-audit-alerts")
      .set("Authorization", `Bearer ${otherToken}`);
    expect(otherRes.status).toBe(200);
    expect(otherRes.body.alerts.length).toBe(1);
    expect(otherRes.body.alerts[0].action).toBe("user_role_changed");
  });

  it("returns alerts sorted newest first and only within the 7-day window", async () => {
    const recipient = await createUser({ role: "super_admin" });

    const now = Date.now();
    const eightDaysAgo = new Date(now - 8 * 24 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(now - 2 * 24 * 60 * 60 * 1000);
    const oneHourAgo = new Date(now - 60 * 60 * 1000);

    await db.insert(auditAlertDeliveriesTable).values([
      {
        id: crypto.randomUUID(),
        recipientUserId: recipient.id,
        recipientEmail: recipient.email,
        action: "user_deactivated",
        subject: "Audit alert: Account deactivated",
        language: "en",
        sentAt: eightDaysAgo,
      },
      {
        id: crypto.randomUUID(),
        recipientUserId: recipient.id,
        recipientEmail: recipient.email,
        action: "password_reset",
        subject: "Audit alert: Password reset by admin",
        language: "en",
        sentAt: twoDaysAgo,
      },
      {
        id: crypto.randomUUID(),
        recipientUserId: recipient.id,
        recipientEmail: recipient.email,
        action: "user_role_changed",
        subject: "Audit alert: User role changed",
        language: "en",
        sentAt: oneHourAgo,
      },
    ]);

    const token = await loginAs(recipient.email, recipient.password);
    const res = await request(app)
      .get("/api/auth/me/recent-audit-alerts")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    // Only the two within-window rows; newest first.
    expect(res.body.alerts.map((a: { action: string }) => a.action)).toEqual([
      "user_role_changed",
      "password_reset",
    ]);
  });

  it("returns an empty list for non-admin callers without leaking other admins' alerts", async () => {
    const admin = await createUser({ role: "super_admin" });
    const fieldOfficer = await createUser({ role: "field_officer" });

    await db.insert(auditAlertDeliveriesTable).values({
      id: crypto.randomUUID(),
      recipientUserId: admin.id,
      recipientEmail: admin.email,
      action: "account_locked",
      subject: "Audit alert: Account locked",
      language: "en",
    });

    const token = await loginAs(fieldOfficer.email, fieldOfficer.password);
    const res = await request(app)
      .get("/api/auth/me/recent-audit-alerts")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.alerts).toEqual([]);
    expect(res.body.windowDays).toBe(7);
  });
});
