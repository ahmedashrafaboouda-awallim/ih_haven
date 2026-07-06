import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import YAML from "yaml";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  AUDIT_ALERT_EVENTS,
  ADMIN_NOTIFICATION_TYPES,
} from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import {
  wantsAuditEventNotification,
  notifyAdminsOfAuditAlert,
} from "../lib/notifications.js";

// ---------------------------------------------------------------------------
// Tests for per-event audit alert subscriptions:
//   1. wantsAuditEventNotification() defaults to true when no per-event key
//      is stored.
//   2. Returns false when the master `audit_alert` is off OR
//      `audit_alert:<event>` is explicitly false.
//   3. PATCH /auth/me/notification-preferences accepts `audit_alert:<event>`
//      keys and rejects unknown ones.
//   4. notifyAdminsOfAuditAlert filters recipients correctly (per-event).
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

const TEST_TAG = `audit-event-sub-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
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
  const targets = rows
    .map((r) => r.id)
    .filter((id) => !allowedIds.includes(id));
  if (targets.length === 0) return;
  await db
    .update(usersTable)
    .set({
      notificationPreferences: JSON.stringify({ audit_alert: false }),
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
  email?: string;
  name?: string;
  role: "super_admin" | "org_admin" | "field_officer";
  isActive?: boolean;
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
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify(input.notificationPreferences ?? {}),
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

beforeAll(async () => {
  installFetchMock();
  await snapshotPreExistingAdmins();
});

afterAll(async () => {
  restoreFetch();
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
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
  await restorePreExistingAdmins();
});

beforeEach(() => {
  captured.length = 0;
});

afterEach(() => {
  // no-op cleanup hook
});

// ---------------------------------------------------------------------------
// (1) wantsAuditEventNotification defaults
// ---------------------------------------------------------------------------

describe("wantsAuditEventNotification()", () => {
  it("defaults to true when no per-event key is stored", () => {
    // empty prefs
    expect(wantsAuditEventNotification("{}", "user_created")).toBe(true);
    // null/undefined raw input
    expect(wantsAuditEventNotification(null, "user_created")).toBe(true);
    expect(wantsAuditEventNotification(undefined, "user_created")).toBe(true);
    // unrelated keys present, but no audit_alert keys at all
    expect(
      wantsAuditEventNotification(
        JSON.stringify({ partner_registration: false, delivery_failure: true }),
        "password_reset",
      ),
    ).toBe(true);
    // master is true and per-event missing
    expect(
      wantsAuditEventNotification(JSON.stringify({ audit_alert: true }), "account_locked"),
    ).toBe(true);
    // per-event explicitly true
    expect(
      wantsAuditEventNotification(
        JSON.stringify({ "audit_alert:user_created": true }),
        "user_created",
      ),
    ).toBe(true);
  });

  it("returns false when the master audit_alert is OFF, regardless of per-event flags", () => {
    // master off only
    expect(
      wantsAuditEventNotification(JSON.stringify({ audit_alert: false }), "user_created"),
    ).toBe(false);
    // master off even if per-event explicitly true (master wins)
    expect(
      wantsAuditEventNotification(
        JSON.stringify({ audit_alert: false, "audit_alert:user_created": true }),
        "user_created",
      ),
    ).toBe(false);
    // master off applies across every defined event
    for (const ev of AUDIT_ALERT_EVENTS) {
      expect(
        wantsAuditEventNotification(JSON.stringify({ audit_alert: false }), ev),
      ).toBe(false);
    }
  });

  it("returns false when audit_alert:<event> is explicitly false", () => {
    expect(
      wantsAuditEventNotification(
        JSON.stringify({ "audit_alert:password_reset": false }),
        "password_reset",
      ),
    ).toBe(false);
    // disabling one event does not disable other events
    expect(
      wantsAuditEventNotification(
        JSON.stringify({ "audit_alert:password_reset": false }),
        "user_created",
      ),
    ).toBe(true);
    // master on + per-event off => off
    expect(
      wantsAuditEventNotification(
        JSON.stringify({ audit_alert: true, "audit_alert:user_role_changed": false }),
        "user_role_changed",
      ),
    ).toBe(false);
  });

  it("malformed prefs JSON is treated as empty (defaults to true)", () => {
    expect(wantsAuditEventNotification("{not-json", "user_created")).toBe(true);
    expect(wantsAuditEventNotification("[]", "user_created")).toBe(true);
    expect(wantsAuditEventNotification("null", "user_created")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// (2) OpenAPI spec stays aligned with ADMIN_NOTIFICATION_TYPES.
//
// The generated TypeScript client (lib/api-client-react/src/generated/api.schemas.ts)
// derives its `AdminNotificationType` union from the `AdminNotificationType`
// enum in `lib/api-spec/openapi.yaml`. If a new high-risk audit action lands
// in `HIGH_RISK_AUDIT_ACTIONS` and the spec isn't updated to advertise the
// new `audit_alert:<action>` key, callers that strictly validate the
// notification-preferences `types` payload (or pattern-match on the union)
// silently miss the new key. Pin the alignment here.
// ---------------------------------------------------------------------------

describe("OpenAPI AdminNotificationType enum vs ADMIN_NOTIFICATION_TYPES", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const openapiPath = path.resolve(here, "..", "..", "..", "..", "lib", "api-spec", "openapi.yaml");

  it("can locate the openapi.yaml spec file in the monorepo", () => {
    expect(fs.existsSync(openapiPath)).toBe(true);
  });

  it("AdminNotificationType enum exactly matches ADMIN_NOTIFICATION_TYPES", () => {
    const raw = fs.readFileSync(openapiPath, "utf8");
    const doc = YAML.parse(raw) as {
      components?: {
        schemas?: Record<string, { type?: string; enum?: unknown[] }>;
      };
    };
    const schema = doc.components?.schemas?.AdminNotificationType;
    expect(schema, "components.schemas.AdminNotificationType missing").toBeDefined();
    expect(schema!.type).toBe("string");
    expect(Array.isArray(schema!.enum)).toBe(true);
    const specEnum = schema!.enum as string[];
    // Order is significant: the generated client preserves spec order, and
    // the runtime returns ADMIN_NOTIFICATION_TYPES in declaration order.
    expect(specEnum).toEqual([...ADMIN_NOTIFICATION_TYPES]);
  });

  it("spec covers every per-event audit_alert:<action> key", () => {
    const raw = fs.readFileSync(openapiPath, "utf8");
    const doc = YAML.parse(raw) as {
      components?: { schemas?: Record<string, { enum?: unknown[] }> };
    };
    const specEnum = (doc.components?.schemas?.AdminNotificationType?.enum ?? []) as string[];
    for (const event of AUDIT_ALERT_EVENTS) {
      expect(specEnum).toContain(`audit_alert:${event}`);
    }
  });
});

// ---------------------------------------------------------------------------
// (3) PATCH /auth/me/notification-preferences accepts audit_alert:<event>
// ---------------------------------------------------------------------------

describe("PATCH /api/auth/me/notification-preferences (per-event keys)", () => {
  it("accepts every audit_alert:<event> key and persists it", async () => {
    const admin = await createUser({ role: "super_admin" });
    const token = await loginAs(admin.email, admin.password);

    const updates: Record<string, boolean> = { audit_alert: true };
    for (const ev of AUDIT_ALERT_EVENTS) {
      updates[`audit_alert:${ev}`] = false;
    }

    const res = await request(app)
      .patch("/api/auth/me/notification-preferences")
      .set("Authorization", `Bearer ${token}`)
      .send(updates);
    expect(res.status).toBe(200);
    for (const ev of AUDIT_ALERT_EVENTS) {
      expect(res.body.preferences[`audit_alert:${ev}`]).toBe(false);
    }
    expect(res.body.preferences.audit_alert).toBe(true);

    // Verify persisted in DB
    const [row] = await db
      .select({ prefs: usersTable.notificationPreferences })
      .from(usersTable)
      .where(eq(usersTable.id, admin.id));
    const stored = JSON.parse(row.prefs);
    for (const ev of AUDIT_ALERT_EVENTS) {
      expect(stored[`audit_alert:${ev}`]).toBe(false);
    }

    // Listed types should advertise the per-event keys.
    expect(res.body.types).toContain("audit_alert");
    for (const ev of AUDIT_ALERT_EVENTS) {
      expect(res.body.types).toContain(`audit_alert:${ev}`);
    }
    // sanity: the constant is what we serve back
    expect(res.body.types).toEqual([...ADMIN_NOTIFICATION_TYPES]);
  });

  it("rejects unknown notification keys (e.g. audit_alert:unknown_event)", async () => {
    const admin = await createUser({ role: "super_admin" });
    const token = await loginAs(admin.email, admin.password);

    const res = await request(app)
      .patch("/api/auth/me/notification-preferences")
      .set("Authorization", `Bearer ${token}`)
      .send({ "audit_alert:not_a_real_event": false });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
    expect(res.body.message).toMatch(/Unknown notification type/);
  });

  it("rejects keys that look related but are typos (audit-alert:user_created, auditalert)", async () => {
    const admin = await createUser({ role: "super_admin" });
    const token = await loginAs(admin.email, admin.password);

    for (const badKey of ["audit-alert:user_created", "auditalert", "AUDIT_ALERT:user_created"]) {
      const res = await request(app)
        .patch("/api/auth/me/notification-preferences")
        .set("Authorization", `Bearer ${token}`)
        .send({ [badKey]: false });
      expect(res.status).toBe(400);
      expect(res.body.message).toContain(badKey);
    }
  });

  it("rejects non-boolean values for valid per-event keys", async () => {
    const admin = await createUser({ role: "super_admin" });
    const token = await loginAs(admin.email, admin.password);

    const res = await request(app)
      .patch("/api/auth/me/notification-preferences")
      .set("Authorization", `Bearer ${token}`)
      .send({ "audit_alert:user_created": "no" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/must be a boolean/);
  });

  // The Audit page muted-events banner and the Settings per-event toggles
  // both rely on the response carrying `auditAlertEvents` so they don't have
  // to keep their own copy of the high-risk action list in sync with the
  // server. If this regresses, the front-end silently misses any newly added
  // high-risk action.
  it("returns the canonical auditAlertEvents list (codes + bilingual labels) on GET", async () => {
    const admin = await createUser({ role: "super_admin" });
    const token = await loginAs(admin.email, admin.password);

    const res = await request(app)
      .get("/api/auth/me/notification-preferences")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.auditAlertEvents)).toBe(true);
    expect(res.body.auditAlertEvents).toHaveLength(AUDIT_ALERT_EVENTS.length);
    const returnedActions = res.body.auditAlertEvents.map(
      (e: { action: string }) => e.action,
    );
    expect(returnedActions).toEqual([...AUDIT_ALERT_EVENTS]);
    for (const event of res.body.auditAlertEvents) {
      expect(typeof event.labelEn).toBe("string");
      expect(event.labelEn.length).toBeGreaterThan(0);
      expect(typeof event.labelAr).toBe("string");
      expect(event.labelAr.length).toBeGreaterThan(0);
      expect(typeof event.descriptionEn).toBe("string");
      expect(event.descriptionEn.length).toBeGreaterThan(0);
      expect(typeof event.descriptionAr).toBe("string");
      expect(event.descriptionAr.length).toBeGreaterThan(0);
    }
  });

  it("returns the canonical auditAlertEvents list on PATCH responses too", async () => {
    const admin = await createUser({ role: "super_admin" });
    const token = await loginAs(admin.email, admin.password);

    const res = await request(app)
      .patch("/api/auth/me/notification-preferences")
      .set("Authorization", `Bearer ${token}`)
      .send({ audit_alert: true });
    expect(res.status).toBe(200);
    const returnedActions = res.body.auditAlertEvents.map(
      (e: { action: string }) => e.action,
    );
    expect(returnedActions).toEqual([...AUDIT_ALERT_EVENTS]);
  });
});

// ---------------------------------------------------------------------------
// (4) notifyAdminsOfAuditAlert filters recipients correctly (per-event)
// ---------------------------------------------------------------------------

describe("notifyAdminsOfAuditAlert recipient filtering (per-event)", () => {
  let actor: { id: string; email: string };

  beforeEach(async () => {
    actor = await createUser({
      role: "super_admin",
      notificationPreferences: { audit_alert: true },
    });
    // Silence every existing admin so we can deterministically assert
    // exactly which test-created admins receive each event.
    await silenceOtherAdmins([actor.id]);
  });

  it("includes admins with no audit_alert prefs at all (default-on)", async () => {
    const defaultAdmin = await createUser({
      role: "super_admin",
      notificationPreferences: {},
    });

    await notifyAdminsOfAuditAlert({
      action: "user_created",
      description: "test event",
      actorId: actor.id,
      actorName: "Tester",
      occurredAt: new Date(),
    });

    expect(captured.some((e) => e.to === defaultAdmin.email)).toBe(true);
    expect(captured.some((e) => e.to === actor.email)).toBe(false);
  });

  it("excludes admins whose master audit_alert is false, even with per-event true", async () => {
    const masterOff = await createUser({
      role: "super_admin",
      notificationPreferences: {
        audit_alert: false,
        "audit_alert:password_reset": true, // overridden by master
      },
    });
    const optedIn = await createUser({
      role: "super_admin",
      notificationPreferences: { audit_alert: true },
    });

    await notifyAdminsOfAuditAlert({
      action: "password_reset",
      description: "test event",
      actorId: actor.id,
      actorName: "Tester",
      occurredAt: new Date(),
    });

    expect(captured.some((e) => e.to === masterOff.email)).toBe(false);
    expect(captured.some((e) => e.to === optedIn.email)).toBe(true);
  });

  it("excludes admins whose audit_alert:<event> is explicitly false but still notifies them for OTHER events", async () => {
    const mutedForReset = await createUser({
      role: "super_admin",
      notificationPreferences: {
        audit_alert: true,
        "audit_alert:password_reset": false,
      },
    });

    // Event muted-for-this-user
    await notifyAdminsOfAuditAlert({
      action: "password_reset",
      description: "should not deliver",
      actorId: actor.id,
      actorName: "Tester",
      occurredAt: new Date(),
    });
    expect(captured.filter((e) => e.to === mutedForReset.email).length).toBe(0);

    // Different event still delivers
    captured.length = 0;
    await notifyAdminsOfAuditAlert({
      action: "user_created",
      description: "should deliver",
      actorId: actor.id,
      actorName: "Tester",
      occurredAt: new Date(),
    });
    expect(captured.filter((e) => e.to === mutedForReset.email).length).toBe(1);
  });

  it("never sends to the actor (self-exclusion) regardless of prefs", async () => {
    // actor explicitly opts in to the per-event key as well
    await db
      .update(usersTable)
      .set({
        notificationPreferences: JSON.stringify({
          audit_alert: true,
          "audit_alert:user_role_changed": true,
        }),
      })
      .where(eq(usersTable.id, actor.id));

    const otherAdmin = await createUser({
      role: "super_admin",
      notificationPreferences: { audit_alert: true },
    });

    await notifyAdminsOfAuditAlert({
      action: "user_role_changed",
      description: "actor self-action",
      actorId: actor.id,
      actorName: "Tester",
      occurredAt: new Date(),
    });

    expect(captured.some((e) => e.to === actor.email)).toBe(false);
    expect(captured.some((e) => e.to === otherAdmin.email)).toBe(true);
  });

  it("excludes inactive admins and non-admin roles", async () => {
    const inactiveAdmin = await createUser({
      role: "super_admin",
      isActive: false,
      notificationPreferences: { audit_alert: true },
    });
    const nonAdmin = await createUser({
      role: "field_officer",
      notificationPreferences: { audit_alert: true },
    });
    const activeAdmin = await createUser({
      role: "org_admin",
      notificationPreferences: { audit_alert: true },
    });

    await notifyAdminsOfAuditAlert({
      action: "registration_approved",
      description: "test event",
      actorId: actor.id,
      actorName: "Tester",
      occurredAt: new Date(),
    });

    expect(captured.some((e) => e.to === inactiveAdmin.email)).toBe(false);
    expect(captured.some((e) => e.to === nonAdmin.email)).toBe(false);
    expect(captured.some((e) => e.to === activeAdmin.email)).toBe(true);
  });

  it("sends nothing when every admin has the per-event key disabled", async () => {
    await createUser({
      role: "super_admin",
      notificationPreferences: {
        audit_alert: true,
        "audit_alert:account_locked": false,
      },
    });
    await createUser({
      role: "org_admin",
      notificationPreferences: {
        audit_alert: true,
        "audit_alert:account_locked": false,
      },
    });

    await notifyAdminsOfAuditAlert({
      action: "account_locked",
      description: "test event",
      actorId: actor.id,
      actorName: "Tester",
      occurredAt: new Date(),
    });

    // No admin tagged by this test file should receive — both have the
    // per-event key disabled, and the actor is excluded as the originator.
    const taggedRecipients = captured.filter((e) => e.to.startsWith(TEST_TAG));
    expect(taggedRecipients.length).toBe(0);
  });
});
