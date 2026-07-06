import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  emailDeliveriesTable,
  emailDeliveryAlertRecipientsTable,
} from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import {
  notifyAdminsOfDeliveryFailure,
  listFailedDeliveries,
} from "../lib/notifications.js";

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
        const body =
          typeof init?.body === "string" ? JSON.parse(init.body as string) : {};
        captured.push({
          to: String(body.to ?? ""),
          subject: String(body.subject ?? ""),
        });
      } catch {
        // ignore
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

const TEST_TAG = `delivfail-test-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdDeliveryIds: string[] = [];
const preExistingAdminPrefs = new Map<string, string>();

async function snapshotPreExistingAdmins() {
  const rows = await db
    .select({ id: usersTable.id, prefs: usersTable.notificationPreferences })
    .from(usersTable)
    .where(inArray(usersTable.role, ["super_admin", "org_admin"]));
  preExistingAdminPrefs.clear();
  for (const row of rows) {
    preExistingAdminPrefs.set(row.id, row.prefs);
  }
}

async function silenceOtherAdmins(allowedIds: string[]) {
  const rows = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(inArray(usersTable.role, ["super_admin", "org_admin"]));
  const targets = rows.map((r) => r.id).filter((id) => !allowedIds.includes(id));
  if (targets.length === 0) return;
  await db
    .update(usersTable)
    .set({
      notificationPreferences: JSON.stringify({ delivery_failure: false }),
      updatedAt: new Date(),
    })
    .where(inArray(usersTable.id, targets));
}

async function restorePreExistingAdmins() {
  for (const [id, prefs] of preExistingAdminPrefs) {
    await db
      .update(usersTable)
      .set({ notificationPreferences: prefs, updatedAt: new Date() })
      .where(eq(usersTable.id, id));
  }
}

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  role: "super_admin" | "org_admin" | "applicant";
  notificationPreferences?: Record<string, boolean>;
  organizationName?: string;
  name?: string;
}

async function createUser(input: CreateUserInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.role);
  await db.insert(usersTable).values({
    id,
    email,
    name: input.name ?? `Test ${input.role}`,
    role: input.role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword("Password123!"),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify(input.notificationPreferences ?? {}),
    verificationStatus: "approved",
    organizationName: input.organizationName ?? null,
  });
  createdUserIds.push(id);
  return { id, email, name: input.name ?? `Test ${input.role}` };
}

async function loginAs(email: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({
    email,
    password: "Password123!",
  });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

async function insertFailedDelivery(targetUserId: string, recipientEmail: string) {
  const id = crypto.randomUUID();
  await db.insert(emailDeliveriesTable).values({
    id,
    targetUserId,
    kind: "registration_approved",
    recipientEmail,
    subject: "Approval email",
    language: "en",
    status: "failed",
    attempts: 3,
    lastError: "boom",
    lastErrorStatus: 500,
    lastAttemptAt: new Date(),
  });
  createdDeliveryIds.push(id);
  return id;
}

beforeAll(async () => {
  installFetchMock();
  await snapshotPreExistingAdmins();
});

afterAll(async () => {
  if (originalFetch) globalThis.fetch = originalFetch;
  if (createdDeliveryIds.length > 0) {
    await db
      .delete(emailDeliveryAlertRecipientsTable)
      .where(inArray(emailDeliveryAlertRecipientsTable.deliveryId, createdDeliveryIds));
    await db
      .delete(emailDeliveriesTable)
      .where(inArray(emailDeliveriesTable.id, createdDeliveryIds));
  }
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const allTestIds = Array.from(
    new Set([...createdUserIds, ...tagged.map((r) => r.id)]),
  );
  if (allTestIds.length > 0) {
    await db
      .delete(emailDeliveriesTable)
      .where(inArray(emailDeliveriesTable.targetUserId, allTestIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
  await restorePreExistingAdmins();
});

beforeEach(() => {
  captured.length = 0;
});

describe("delivery-failure admin alert recipients", () => {
  it("records every admin who actually received the alert email", async () => {
    const partner = await createUser({
      role: "applicant",
      organizationName: "Acme Org",
    });
    const adminA = await createUser({
      role: "super_admin",
      name: "Admin Alpha",
      notificationPreferences: { delivery_failure: true },
    });
    const adminB = await createUser({
      role: "org_admin",
      name: "Admin Beta",
      notificationPreferences: { delivery_failure: true },
    });
    const adminOptedOut = await createUser({
      role: "org_admin",
      name: "Admin Gone",
      notificationPreferences: { delivery_failure: false },
    });
    await silenceOtherAdmins([adminA.id, adminB.id, adminOptedOut.id]);

    const deliveryId = await insertFailedDelivery(partner.id, partner.email);

    await notifyAdminsOfDeliveryFailure({
      targetUserId: partner.id,
      kind: "registration_approved",
      recipientEmail: partner.email,
      attempts: 3,
      lastError: "boom",
      lastErrorStatus: 500,
    });

    const alertEmails = captured
      .filter((e) => e.subject.startsWith("Partner notification failed"))
      .map((e) => e.to)
      .sort();
    expect(alertEmails).toEqual([adminA.email, adminB.email].sort());
    expect(alertEmails).not.toContain(adminOptedOut.email);

    const stored = await db
      .select()
      .from(emailDeliveryAlertRecipientsTable)
      .where(eq(emailDeliveryAlertRecipientsTable.deliveryId, deliveryId));
    expect(stored.map((r) => r.adminEmail).sort()).toEqual(
      [adminA.email, adminB.email].sort(),
    );
    const aRow = stored.find((r) => r.adminEmail === adminA.email)!;
    expect(aRow.adminUserId).toBe(adminA.id);
    expect(aRow.adminName).toBe("Admin Alpha");

    const failures = await listFailedDeliveries();
    const mine = failures.find((f) => f.id === deliveryId);
    expect(mine).toBeDefined();
    expect(mine!.alertRecipients.map((r) => r.adminEmail).sort()).toEqual(
      [adminA.email, adminB.email].sort(),
    );
    expect(mine!.adminAlertedAt).toBeTruthy();
  });

  it("exposes alertRecipients via the /users/email-failures endpoint", async () => {
    const actor = await createUser({
      role: "super_admin",
      name: "Endpoint Caller",
      notificationPreferences: { delivery_failure: false },
    });
    const partner = await createUser({
      role: "applicant",
      organizationName: "Endpoint Org",
    });
    const adminListed = await createUser({
      role: "org_admin",
      name: "Listed Admin",
      notificationPreferences: { delivery_failure: true },
    });
    await silenceOtherAdmins([actor.id, adminListed.id]);

    const deliveryId = await insertFailedDelivery(partner.id, partner.email);
    await notifyAdminsOfDeliveryFailure({
      targetUserId: partner.id,
      kind: "registration_approved",
      recipientEmail: partner.email,
      attempts: 3,
      lastError: "boom",
      lastErrorStatus: 500,
    });

    const token = await loginAs(actor.email);
    const res = await request(app)
      .get("/api/users/email-failures")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const body = res.body as Array<{
      id: string;
      alertRecipients: Array<{ adminEmail: string; adminName: string | null }>;
    }>;
    const mine = body.find((r) => r.id === deliveryId);
    expect(mine).toBeDefined();
    expect(mine!.alertRecipients).toHaveLength(1);
    expect(mine!.alertRecipients[0].adminEmail).toBe(adminListed.email);
    expect(mine!.alertRecipients[0].adminName).toBe("Listed Admin");
  });

  it("exposes alertRecipients on each per-attempt history row from /users/{id}/email-deliveries", async () => {
    const actor = await createUser({
      role: "super_admin",
      name: "History Caller",
      notificationPreferences: { delivery_failure: false },
    });
    const partner = await createUser({
      role: "applicant",
      organizationName: "History Org",
    });
    const adminListed = await createUser({
      role: "org_admin",
      name: "History Admin",
      notificationPreferences: { delivery_failure: true },
    });
    await silenceOtherAdmins([actor.id, adminListed.id]);

    const deliveryId = await insertFailedDelivery(partner.id, partner.email);
    await notifyAdminsOfDeliveryFailure({
      targetUserId: partner.id,
      kind: "registration_approved",
      recipientEmail: partner.email,
      attempts: 3,
      lastError: "boom",
      lastErrorStatus: 500,
    });

    const token = await loginAs(actor.email);
    const res = await request(app)
      .get(`/api/users/${partner.id}/email-deliveries`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const body = res.body as Array<{
      id: string;
      adminAlertedAt: string | null;
      alertRecipients: Array<{ adminEmail: string; adminName: string | null }>;
    }>;
    const mine = body.find((r) => r.id === deliveryId);
    expect(mine).toBeDefined();
    expect(mine!.adminAlertedAt).toBeTruthy();
    expect(mine!.alertRecipients).toHaveLength(1);
    expect(mine!.alertRecipients[0].adminEmail).toBe(adminListed.email);
    expect(mine!.alertRecipients[0].adminName).toBe("History Admin");
  });
});
