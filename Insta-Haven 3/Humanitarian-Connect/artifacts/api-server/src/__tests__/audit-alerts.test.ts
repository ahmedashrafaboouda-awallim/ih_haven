import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  emailChangeRequestsTable,
  respondersTable,
} from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import { runEmailChangeExpirySweep } from "../lib/emailChange.js";

// ---------------------------------------------------------------------------
// Test infrastructure: capture every email send by stubbing global fetch.
// All Resend POSTs are recorded so we can assert on recipients/subject and
// verify that audit-alert emails are dispatched only to opted-in admins.
// ---------------------------------------------------------------------------

interface CapturedEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  from: string;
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
          from: typeof body.from === "string" ? body.from : "",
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

// ---------------------------------------------------------------------------
// Test fixtures: create temporary users in the test database. Vitest's
// `global-setup.ts` provisions an isolated, throwaway DB per run, so this
// suite normally sees an empty schema. As a belt-and-braces guard, we still
// snapshot any pre-existing admin notification preferences in `beforeAll`
// and silence them in `beforeEach`, restoring on teardown — that way a
// developer who accidentally points the test runner at a shared dev DB
// won't have real admins receive test audit alerts AND we never destroy
// real user rows. Each test still tags its emails with a unique prefix so
// cleanup remains scoped to rows we created.
// ---------------------------------------------------------------------------

const TEST_TAG = `audit-alert-test-${crypto.randomBytes(4).toString("hex")}`;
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

// Silence every admin-roled user currently in the database — both pre-
// existing dev seed admins and any admins left over from earlier tests in
// this file. Test bodies create their own admins *after* this hook with
// explicit `audit_alert: true` prefs, so only those test-created admins
// receive alerts. We never delete real rows; we only set their
// notification_preferences and restore them in `afterAll`.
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

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  email?: string;
  name?: string;
  role: "super_admin" | "org_admin" | "field_officer" | "applicant" | "volunteer_coordinator";
  isActive?: boolean;
  preferredLanguage?: "en" | "ar";
  notificationPreferences?: Record<string, boolean>;
  password?: string;
  partnerType?: "ngo" | "clinic" | "shelter_provider" | "food_provider" | "volunteer" | "donor";
  verificationStatus?: "pending" | "approved" | "rejected";
  organizationName?: string;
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
    partnerType: input.partnerType ?? null,
    verificationStatus: input.verificationStatus ?? "approved",
    organizationName: input.organizationName ?? null,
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

async function flushFireAndForget() {
  // Audit alert sends are dispatched fire-and-forget after the response is
  // sent. Yield several macrotasks so the queued promise can complete its
  // DB query + (mocked) fetch.
  for (let i = 0; i < 8; i++) {
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
}

beforeAll(async () => {
  installFetchMock();
  await snapshotPreExistingAdmins();
});

afterAll(async () => {
  restoreFetch();
  // Tidy up only rows we created. We never wholesale-delete `usersTable`
  // because this suite may run against a shared dev DB if globalSetup is
  // bypassed; restore the pre-existing admins' notification preferences
  // afterwards so we leave the dev environment untouched.
  if (createdUserIds.length > 0) {
    await db
      .delete(emailChangeRequestsTable)
      .where(inArray(emailChangeRequestsTable.userId, createdUserIds));
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, createdUserIds));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(respondersTable).where(inArray(respondersTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
  await restorePreExistingAdmins();
});

beforeEach(async () => {
  captured.length = 0;
  // Silence every admin currently in the database — pre-existing dev seed
  // admins AND admins left behind by earlier tests in this file — so audit
  // alerts triggered by this test only reach admins that this test creates
  // afterwards with explicit prefs. The original prefs of dev seed admins
  // were captured in `beforeAll` and are restored in `afterAll`.
  await silenceAllExistingAdmins();
});

// Helpers below intentionally restrict the captured-email view to
// recipients whose address begins with this suite's `TEST_TAG`. The
// shared test database (provisioned by `global-setup.ts`) is reused
// across every test *file* in a single vitest run, so admins created
// by other suites (`reviewer-note-edit.test.ts`,
// `audit-alert-subscriptions.test.ts`, etc.) live alongside the rows
// this file creates. `silenceAllExistingAdmins` is a best-effort
// safety net but it cannot defend against new test files that haven't
// been silenced yet, fire-and-forget alerts whose dispatch races with
// the next test, or admins whose preferences were re-mutated mid-test
// elsewhere. Filtering on the well-known TEST_TAG email prefix makes
// these assertions immune to all such leakage: any alert addressed to
// a non-`TEST_TAG` recipient simply doesn't count toward this file's
// assertions.

function isOurRecipient(to: string): boolean {
  return to.startsWith(`${TEST_TAG}-`);
}

function isAuditAlertSubject(subject: string): boolean {
  return subject.startsWith("Audit alert:") || subject.startsWith("تنبيه تدقيق:");
}

// Helper: count audit-alert emails directed at a given recipient address.
function auditAlertsTo(email: string): CapturedEmail[] {
  return captured.filter(
    (e) => e.to === email && isOurRecipient(e.to) && isAuditAlertSubject(e.subject),
  );
}

function allAuditAlerts(): CapturedEmail[] {
  return captured.filter((e) => isOurRecipient(e.to) && isAuditAlertSubject(e.subject));
}

describe("admin audit alert emails", () => {
  describe("recipient filtering", () => {
    it("delivers audit alerts to other opted-in admins, excludes the actor and opt-outs", async () => {
      const actor = await createUser({
        role: "super_admin",
        notificationPreferences: { audit_alert: true },
      });
      const optedIn1 = await createUser({
        role: "super_admin",
        notificationPreferences: { audit_alert: true },
      });
      const optedIn2 = await createUser({
        role: "org_admin",
        notificationPreferences: { audit_alert: true },
      });
      const optedOut = await createUser({
        role: "org_admin",
        notificationPreferences: { audit_alert: false },
      });
      const inactive = await createUser({
        role: "super_admin",
        isActive: false,
        notificationPreferences: { audit_alert: true },
      });
      const wrongRole = await createUser({
        role: "field_officer",
        notificationPreferences: { audit_alert: true },
      });

      // Actor creates a brand-new user — triggers a `user_created` audit alert.
      const actorToken = await loginAs(actor.email, actor.password);
      const newEmail = makeEmail("created");
      const res = await request(app)
        .post("/api/users")
        .set("Authorization", `Bearer ${actorToken}`)
        .send({
          email: newEmail,
          name: "New Created User",
          role: "field_officer",
          password: "TempPass123!",
        });
      expect(res.status).toBe(201);
      createdUserIds.push(res.body.id);

      await flushFireAndForget();

      const alertRecipients = allAuditAlerts().map((e) => e.to).sort();
      expect(alertRecipients).toEqual([optedIn1.email, optedIn2.email].sort());
      expect(alertRecipients).not.toContain(actor.email); // actor excluded
      expect(alertRecipients).not.toContain(optedOut.email); // opt-out excluded
      expect(alertRecipients).not.toContain(inactive.email); // inactive excluded
      expect(alertRecipients).not.toContain(wrongRole.email); // non-admin excluded
    });

    it("opt-out is the explicit `false` value — admins with no preference set still receive alerts", async () => {
      // notification preferences default to empty object; wantsNotification
      // returns true unless the value is explicitly false.
      const actor = await createUser({ role: "super_admin" });
      const defaultAdmin = await createUser({
        role: "super_admin",
        notificationPreferences: {}, // no audit_alert key set
      });

      const token = await loginAs(actor.email, actor.password);
      const target = await createUser({ role: "field_officer" });
      const res = await request(app)
        .patch(`/api/users/${target.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ role: "verifier" });
      expect(res.status).toBe(200);

      await flushFireAndForget();
      expect(auditAlertsTo(defaultAdmin.email).length).toBe(1);
    });

    it("sends no email when no admin has audit alerts enabled", async () => {
      const actor = await createUser({
        role: "super_admin",
        notificationPreferences: { audit_alert: true },
      });
      // All other admins have audit_alert explicitly disabled.
      await createUser({
        role: "super_admin",
        notificationPreferences: { audit_alert: false },
      });
      await createUser({
        role: "org_admin",
        notificationPreferences: { audit_alert: false },
      });

      const token = await loginAs(actor.email, actor.password);
      const target = await createUser({ role: "field_officer" });
      const res = await request(app)
        .patch(`/api/users/${target.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ isActive: false });
      expect(res.status).toBe(200);

      await flushFireAndForget();
      expect(allAuditAlerts().length).toBe(0);
    });
  });

  describe("each high-risk event dispatches an audit alert", () => {
    let actor: { id: string; email: string; password: string };
    let recipient: { id: string; email: string };
    let actorToken: string;

    beforeEach(async () => {
      actor = await createUser({
        role: "super_admin",
        notificationPreferences: { audit_alert: true },
      });
      recipient = await createUser({
        role: "super_admin",
        notificationPreferences: { audit_alert: true },
      });
      actorToken = await loginAs(actor.email, actor.password);
    });

    it("user_created — admin creates a new account", async () => {
      const newEmail = makeEmail("created");
      const res = await request(app)
        .post("/api/users")
        .set("Authorization", `Bearer ${actorToken}`)
        .send({
          email: newEmail,
          name: "Created User",
          role: "field_officer",
          password: "TempPass123!",
        });
      expect(res.status).toBe(201);
      createdUserIds.push(res.body.id);

      await flushFireAndForget();
      const emails = auditAlertsTo(recipient.email);
      expect(emails.length).toBe(1);
      expect(emails[0].subject).toMatch(/User account created/);
      expect(emails[0].html).toContain(newEmail);
    });

    it("user_role_changed — admin changes another user's role", async () => {
      const target = await createUser({ role: "field_officer" });
      const res = await request(app)
        .patch(`/api/users/${target.id}`)
        .set("Authorization", `Bearer ${actorToken}`)
        .send({ role: "verifier" });
      expect(res.status).toBe(200);

      await flushFireAndForget();
      const emails = auditAlertsTo(recipient.email);
      expect(emails.length).toBe(1);
      expect(emails[0].subject).toMatch(/User role changed/);
    });

    it("user_deactivated — admin disables an account", async () => {
      const target = await createUser({ role: "field_officer" });
      const res = await request(app)
        .patch(`/api/users/${target.id}`)
        .set("Authorization", `Bearer ${actorToken}`)
        .send({ isActive: false });
      expect(res.status).toBe(200);

      await flushFireAndForget();
      const emails = auditAlertsTo(recipient.email);
      expect(emails.length).toBe(1);
      expect(emails[0].subject).toMatch(/Account deactivated/);
    });

    it("user_reactivated — admin re-enables an account (no alert today, opt-in is a follow-up)", async () => {
      // `user_reactivated` is deliberately NOT in HIGH_RISK_AUDIT_ACTIONS
      // right now — there is a separate planned task ("Notify admins when a
      // deactivated account is re-enabled") to add the dispatch + opt-in
      // copy. Until then, the route still calls notifyAdminsOfAuditAlert
      // for the reactivation but it short-circuits inside
      // `isHighRiskAuditAction`, so no email is sent. This test pins that
      // contract so the future task can flip it on intentionally rather
      // than discovering the regression by accident.
      const target = await createUser({ role: "field_officer", isActive: false });
      const res = await request(app)
        .patch(`/api/users/${target.id}`)
        .set("Authorization", `Bearer ${actorToken}`)
        .send({ isActive: true });
      expect(res.status).toBe(200);

      await flushFireAndForget();
      // No "Account reactivated" alert (the obvious failure mode) AND no
      // *other* audit-alert email at all for this PATCH — guards against
      // a regression where some other action code silently piggybacks on
      // the reactivation path.
      const reactivationAlerts = auditAlertsTo(recipient.email).filter((e) =>
        /Account reactivated/.test(e.subject),
      );
      expect(reactivationAlerts.length).toBe(0);
      expect(allAuditAlerts().length).toBe(0);
    });

    it("password_reset — admin resets another user's password", async () => {
      const target = await createUser({ role: "field_officer" });
      const res = await request(app)
        .post(`/api/users/${target.id}/reset-password`)
        .set("Authorization", `Bearer ${actorToken}`)
        .send({ temporaryPassword: "NewTempPass123!" });
      expect(res.status).toBe(200);

      await flushFireAndForget();
      const emails = auditAlertsTo(recipient.email);
      expect(emails.length).toBe(1);
      expect(emails[0].subject).toMatch(/Password reset/);
    });

    it("registration_approved — admin approves a pending partner", async () => {
      const partner = await createUser({
        role: "applicant",
        isActive: false,
        partnerType: "ngo",
        verificationStatus: "pending",
        organizationName: "Test Org",
      });
      // Insert the matching responder row that the approve flow expects.
      await db.insert(respondersTable).values({
        id: crypto.randomUUID(),
        name: "Test Org",
        type: "ngo",
        coverageAreas: JSON.stringify(["Aleppo"]),
        supportTypes: JSON.stringify(["food"]),
        contactName: "Test Partner",
        contactEmail: partner.email,
        contactPhone: "+1234567890",
        userId: partner.id,
        isActive: false,
      });

      const res = await request(app)
        .post(`/api/users/${partner.id}/verification`)
        .set("Authorization", `Bearer ${actorToken}`)
        .send({ action: "approve", notes: "Looks good" });
      expect(res.status).toBe(200);

      await flushFireAndForget();
      const emails = auditAlertsTo(recipient.email);
      expect(emails.length).toBeGreaterThanOrEqual(1);
      expect(emails.some((e) => /Partner registration approved/.test(e.subject))).toBe(true);
    });

    it("registration_rejected — admin rejects a pending partner", async () => {
      const partner = await createUser({
        role: "applicant",
        isActive: false,
        partnerType: "ngo",
        verificationStatus: "pending",
        organizationName: "Test Org Reject",
      });
      await db.insert(respondersTable).values({
        id: crypto.randomUUID(),
        name: "Test Org Reject",
        type: "ngo",
        coverageAreas: JSON.stringify(["Damascus"]),
        supportTypes: JSON.stringify(["food"]),
        contactName: "Test Partner",
        contactEmail: partner.email,
        contactPhone: "+1234567890",
        userId: partner.id,
        isActive: false,
      });

      const res = await request(app)
        .post(`/api/users/${partner.id}/verification`)
        .set("Authorization", `Bearer ${actorToken}`)
        .send({ action: "reject", notes: "Missing verification documents" });
      expect(res.status).toBe(200);

      await flushFireAndForget();
      const emails = auditAlertsTo(recipient.email);
      expect(emails.some((e) => /Partner registration rejected/.test(e.subject))).toBe(true);
    });

    it("user_self_email_changed — user updates their own login email via the verification flow", async () => {
      // Self email change is no longer a single-shot PATCH /me — that path
      // intentionally returns 400 and points the caller at the
      // POST /api/auth/email-change/request flow. Drive the new flow end
      // to end here so we still cover the original intent: a user
      // changing their own login email triggers an audit alert to other
      // opted-in admins (and never to themselves).
      const newEmail = makeEmail("renamed");

      // 1. PATCH /me with email is rejected and points at the new flow.
      const rejected = await request(app)
        .patch("/api/users/me")
        .set("Authorization", `Bearer ${actorToken}`)
        .send({ email: newEmail });
      expect(rejected.status).toBe(400);
      expect(rejected.body?.error).toBe("EmailChangeRequiresVerification");

      // 2. Kick off the verification flow. Drain the alerts it fires
      //    (`email_change_requested`) so we can assert exclusively on the
      //    confirmation alert below.
      const reqRes = await request(app)
        .post("/api/auth/email-change/request")
        .set("Authorization", `Bearer ${actorToken}`)
        .send({ newEmail });
      expect([200, 201]).toContain(reqRes.status);
      await flushFireAndForget();

      // Even before we drain captures, the actor must never receive an
      // audit-alert email about their own action — the request-phase
      // alert is `email_change_requested` and is delivered to *other*
      // admins only.
      expect(auditAlertsTo(actor.email).length).toBe(0);

      // The confirm email goes to the *new* address and contains the raw
      // confirm token in its href. Pull it out so we can confirm without
      // peeking at internal hashes.
      const confirmEmail = captured.find(
        (e) => e.to === newEmail && /Confirm your new Rahma Care login email/.test(e.subject),
      );
      expect(confirmEmail).toBeTruthy();
      const tokenMatch = confirmEmail!.html.match(
        /\/email-change\/confirm\?token=([^"&\s<]+)/,
      );
      expect(tokenMatch).toBeTruthy();
      const confirmToken = decodeURIComponent(tokenMatch![1]!);

      captured.length = 0;

      // 3. Confirm the change. This is what flips the user's login email
      //    and dispatches the `email_change_confirmed` audit alert.
      const confirmRes = await request(app)
        .post("/api/auth/email-change/confirm")
        .send({ token: confirmToken });
      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body?.newEmail).toBe(newEmail);

      await flushFireAndForget();
      const emails = auditAlertsTo(recipient.email).filter((e) =>
        /Login email change verified/.test(e.subject),
      );
      expect(emails.length).toBe(1);
      expect(emails[0].html).toContain(newEmail);
      // Actor must NOT receive an alert about their own action.
      expect(auditAlertsTo(actor.email).length).toBe(0);
    });

    it("account_locked — too many failed logins lock the account and send an alert", async () => {
      // Create a separate user whose account will be locked by 5 bad logins.
      const victim = await createUser({ role: "field_officer" });
      for (let i = 0; i < 5; i++) {
        const res = await request(app)
          .post("/api/auth/login")
          .send({ email: victim.email, password: "WrongPassword!" });
        expect([401, 423]).toContain(res.status);
      }

      await flushFireAndForget();
      const emails = auditAlertsTo(recipient.email);
      expect(emails.length).toBe(1);
      expect(emails[0].subject).toMatch(/Account locked/);
      expect(emails[0].html).toContain(victim.email);
    });

    it("email_change_resend — resending verification fires an admin audit alert and writes an activity log", async () => {
      // The actor (a regular user, not an admin) starts an email change and
      // then resends. We use a non-admin actor here so the recipient admin
      // is not the actor — the alert dispatch path filters out the actor's
      // own row, and we want to observe the recipient receiving the alert
      // for the resend specifically.
      const userActor = await createUser({
        role: "field_officer",
        notificationPreferences: { audit_alert: false },
      });
      const userToken = await loginAs(userActor.email, userActor.password);
      const targetEmail = makeEmail("resend-target");

      const reqRes = await request(app)
        .post("/api/auth/email-change/request")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ newEmail: targetEmail });
      expect([200, 201]).toContain(reqRes.status);

      // Drain any alert emails fired by the original request so we can
      // assert exclusively on what the resend produces below.
      await flushFireAndForget();
      captured.length = 0;

      const resendRes = await request(app)
        .post("/api/auth/email-change/resend")
        .set("Authorization", `Bearer ${userToken}`);
      expect(resendRes.status).toBe(200);

      await flushFireAndForget();
      const alerts = auditAlertsTo(recipient.email);
      expect(alerts.length).toBeGreaterThanOrEqual(1);
      // Description should make it clear this was a resend (#1), not the
      // original request, so admins can scan their inbox without opening
      // every alert.
      const resendAlert = alerts.find((e) => /resent/i.test(e.html));
      expect(resendAlert).toBeTruthy();
      expect(resendAlert!.html).toContain(targetEmail);

      // Activity log: a dedicated `email_change_resend` row exists for this
      // user with the new resend counter in metadata.
      const logs = await db
        .select()
        .from(activityLogsTable)
        .where(eq(activityLogsTable.actorId, userActor.id));
      const resendLogs = logs.filter((l) => l.action === "email_change_resend");
      expect(resendLogs.length).toBe(1);
      const meta = JSON.parse(resendLogs[0]!.metadata ?? "{}") as {
        resendCount?: number;
        newEmail?: string;
      };
      expect(meta.resendCount).toBe(1);
      expect(meta.newEmail).toBe(targetEmail);
    });

    it("email_change_expired — sweep dispatches an admin audit alert per expired request", async () => {
      // Plant a user with an already-expired pending row, then run the
      // sweep manually. The sweep flips the row to `expired`, writes its
      // system audit log, AND fires a per-row admin alert.
      const owner = await createUser({
        role: "applicant",
        notificationPreferences: { audit_alert: false },
      });
      const requestId = crypto.randomUUID();
      const past = new Date(Date.now() - 60 * 60 * 1000);
      await db.insert(emailChangeRequestsTable).values({
        id: requestId,
        userId: owner.id,
        oldEmail: owner.email,
        newEmail: makeEmail("expired-target"),
        confirmTokenHash: crypto.randomBytes(32).toString("hex"),
        revokeTokenHash: crypto.randomBytes(32).toString("hex"),
        status: "pending",
        expiresAt: past,
        requestedAt: past,
        resendCount: "0",
      });

      captured.length = 0;
      const result = await runEmailChangeExpirySweep();
      expect(result.expired).toBeGreaterThanOrEqual(1);

      await flushFireAndForget();
      const alerts = auditAlertsTo(recipient.email);
      // The sweep may surface alerts for other in-flight expired rows from
      // sibling tests, so we filter by our requestId in the rendered HTML
      // rather than asserting a strict count.
      const ours = alerts.filter((e) => e.html.includes(requestId));
      expect(ours.length).toBe(1);
      expect(ours[0]!.subject).toMatch(/Email change expired/);
      expect(ours[0]!.html).toContain(owner.email);
    });
  });
});
