import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  respondersTable,
} from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ---------------------------------------------------------------------------
// Tests for the admin alert that fires when an active partner takes their
// own listing offline via PATCH /api/responders/me with isActive=false.
//
// The alert reuses the per-event audit-alert subscription mechanism
// (`audit_alert:responder_self_deactivated`), so opted-out admins must NOT
// receive a notification, and re-activations must NEVER fire one.
// ---------------------------------------------------------------------------

interface CapturedEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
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
          html: typeof body.html === "string" ? body.html : "",
          text: typeof body.text === "string" ? body.text : "",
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

const TEST_TAG = `partner-offline-alert-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdResponderIds: string[] = [];
const preExistingAdminPrefs = new Map<string, string>();

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function snapshotPreExistingAdmins() {
  const rows = await db
    .select({ id: usersTable.id, prefs: usersTable.notificationPreferences })
    .from(usersTable)
    .where(inArray(usersTable.role, ["super_admin", "org_admin"]));
  preExistingAdminPrefs.clear();
  for (const row of rows) preExistingAdminPrefs.set(row.id, row.prefs);
}

async function silenceAllExistingAdmins() {
  await db
    .update(usersTable)
    .set({
      notificationPreferences: JSON.stringify({ audit_alert: false }),
      updatedAt: new Date(),
    })
    .where(inArray(usersTable.role, ["super_admin", "org_admin"]));
}

async function restorePreExistingAdmins() {
  for (const [id, prefs] of preExistingAdminPrefs) {
    await db
      .update(usersTable)
      .set({ notificationPreferences: prefs, updatedAt: new Date() })
      .where(eq(usersTable.id, id));
  }
}

interface CreateUserInput {
  email?: string;
  name?: string;
  role:
    | "super_admin"
    | "org_admin"
    | "field_officer"
    | "applicant"
    | "volunteer_coordinator";
  isActive?: boolean;
  preferredLanguage?: "en" | "ar";
  notificationPreferences?: Record<string, boolean>;
  password?: string;
}

async function createUser(input: CreateUserInput) {
  const id = crypto.randomUUID();
  const email = input.email ?? makeEmail(input.role);
  const password = input.password ?? "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: input.name ?? `Test ${input.role}`,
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

async function createPartnerListing(opts: {
  userId: string;
  name?: string;
  contactEmail?: string;
  contactPhone?: string;
  isActive?: boolean;
}) {
  const id = crypto.randomUUID();
  await db.insert(respondersTable).values({
    id,
    name: opts.name ?? `${TEST_TAG} Org`,
    type: "ngo",
    coverageAreas: JSON.stringify(["Gaza City"]),
    supportTypes: JSON.stringify(["medical"]),
    contactName: "Contact Person",
    contactEmail: opts.contactEmail ?? `${TEST_TAG}-contact@test.local`,
    contactPhone: opts.contactPhone ?? "+970-555-0100",
    userId: opts.userId,
    isActive: opts.isActive ?? true,
    isPhonePublic: true,
    isEmailPublic: true,
  });
  createdResponderIds.push(id);
  return id;
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

async function flushFireAndForget() {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 30));
}

function isOurRecipient(to: string): boolean {
  return to.startsWith(`${TEST_TAG}-`);
}

function offlineAlertsTo(email: string): CapturedEmail[] {
  return captured.filter(
    (e) =>
      e.to === email &&
      isOurRecipient(e.to) &&
      (e.subject.startsWith("Audit alert:") || e.subject.startsWith("تنبيه تدقيق:")),
  );
}

beforeAll(async () => {
  installFetchMock();
  await snapshotPreExistingAdmins();
});

afterAll(async () => {
  restoreFetch();
  if (createdResponderIds.length > 0) {
    await db
      .delete(respondersTable)
      .where(inArray(respondersTable.id, createdResponderIds));
  }
  if (createdUserIds.length > 0) {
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
  await restorePreExistingAdmins();
});

beforeEach(async () => {
  captured.length = 0;
  await silenceAllExistingAdmins();
});

describe("partner self-deactivation admin alert", () => {
  it("fires an audit alert when an active partner takes their listing offline", async () => {
    const admin = await createUser({
      role: "super_admin",
      notificationPreferences: { audit_alert: true },
    });
    const partner = await createUser({
      role: "volunteer_coordinator",
      name: "Aisha Partner",
      email: makeEmail("partner"),
    });
    await createPartnerListing({
      userId: partner.id,
      name: "Aisha's Clinic",
      contactEmail: makeEmail("clinic-contact"),
      contactPhone: "+970-555-0199",
    });

    const partnerToken = await loginAs(partner.email, partner.password);
    const res = await request(app)
      .patch("/api/responders/me")
      .set("Authorization", `Bearer ${partnerToken}`)
      .send({ isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.isActive).toBe(false);

    await flushFireAndForget();

    const alerts = offlineAlertsTo(admin.email);
    expect(alerts.length).toBe(1);
    expect(alerts[0].subject).toMatch(/Partner took their listing offline/);
    // Partner name appears in the description.
    expect(alerts[0].html).toContain("Aisha Partner");
    // Listing name appears in the description.
    expect(alerts[0].html).toContain("Aisha&#39;s Clinic");
    // Contact info is rendered in details so admins can follow up.
    expect(alerts[0].html).toContain("+970-555-0199");
    // Profile link appears so admins can navigate to the directory.
    expect(alerts[0].html).toContain("/dashboard/responders");
  });

  it("does not send an alert when a partner re-activates their listing", async () => {
    const admin = await createUser({
      role: "super_admin",
      notificationPreferences: { audit_alert: true },
    });
    const partner = await createUser({
      role: "volunteer_coordinator",
      email: makeEmail("reactivating-partner"),
    });
    // Listing is already inactive.
    await createPartnerListing({ userId: partner.id, isActive: false });

    const partnerToken = await loginAs(partner.email, partner.password);
    const res = await request(app)
      .patch("/api/responders/me")
      .set("Authorization", `Bearer ${partnerToken}`)
      .send({ isActive: true });
    expect(res.status).toBe(200);
    expect(res.body.isActive).toBe(true);

    await flushFireAndForget();
    expect(offlineAlertsTo(admin.email).length).toBe(0);
  });

  it("respects the per-event subscription: opt-outs receive nothing, opt-ins receive the alert", async () => {
    const optedIn = await createUser({
      role: "super_admin",
      notificationPreferences: { audit_alert: true },
    });
    const optedOut = await createUser({
      role: "org_admin",
      notificationPreferences: {
        audit_alert: true,
        "audit_alert:responder_self_deactivated": false,
      },
    });

    const partner = await createUser({
      role: "volunteer_coordinator",
      email: makeEmail("opt-test-partner"),
    });
    await createPartnerListing({ userId: partner.id });

    const partnerToken = await loginAs(partner.email, partner.password);
    const res = await request(app)
      .patch("/api/responders/me")
      .set("Authorization", `Bearer ${partnerToken}`)
      .send({ isActive: false });
    expect(res.status).toBe(200);

    await flushFireAndForget();
    expect(offlineAlertsTo(optedIn.email).length).toBe(1);
    expect(offlineAlertsTo(optedOut.email).length).toBe(0);
  });

  it("does not re-fire the alert when an already-inactive listing is patched with isActive=false", async () => {
    const admin = await createUser({
      role: "super_admin",
      notificationPreferences: { audit_alert: true },
    });
    const partner = await createUser({
      role: "volunteer_coordinator",
      email: makeEmail("idempotent-partner"),
    });
    await createPartnerListing({ userId: partner.id, isActive: false });

    const partnerToken = await loginAs(partner.email, partner.password);
    const res = await request(app)
      .patch("/api/responders/me")
      .set("Authorization", `Bearer ${partnerToken}`)
      .send({ isActive: false });
    expect(res.status).toBe(200);

    await flushFireAndForget();
    expect(offlineAlertsTo(admin.email).length).toBe(0);
  });
});
