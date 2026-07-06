import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  emailChangeRequestsTable,
} from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ---------------------------------------------------------------------------
// Capture every Resend send so we can assert on confirm/revoke recipients
// and parse the tokens out of the rendered link.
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
        // ignore parse error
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

const TEST_TAG = `email-change-test-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  email?: string;
  name?: string;
  role?: "applicant" | "field_officer" | "org_admin" | "super_admin";
  preferredLanguage?: "en" | "ar";
  password?: string;
}

async function createUser(input: CreateUserInput = {}) {
  const id = crypto.randomUUID();
  const email = input.email ?? makeEmail(input.role ?? "user");
  const password = input.password ?? "Password123!";
  const role = input.role ?? "applicant";
  await db.insert(usersTable).values({
    id,
    email,
    name: input.name ?? `Test ${role}`,
    role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: input.preferredLanguage ?? "en",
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

function extractToken(body: string, kind: "confirm" | "revoke"): string {
  const re = new RegExp(`/email-change/${kind}\\?token=([A-Za-z0-9_-]+)`);
  const m = body.match(re);
  if (!m) throw new Error(`No ${kind} token found in: ${body.slice(0, 200)}`);
  return m[1]!;
}

beforeAll(() => {
  installFetchMock();
});

afterAll(async () => {
  restoreFetch();
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const ids = Array.from(new Set([...createdUserIds, ...tagged.map((r) => r.id)]));
  if (ids.length > 0) {
    await db.delete(emailChangeRequestsTable).where(inArray(emailChangeRequestsTable.userId, ids));
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, ids));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, ids));
    await db.delete(usersTable).where(inArray(usersTable.id, ids));
  }
});

beforeEach(() => {
  captured.length = 0;
});

afterEach(async () => {
  // Clear tagged email-change rows between tests so each test starts clean.
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const ids = tagged.map((r) => r.id);
  if (ids.length > 0) {
    await db.delete(emailChangeRequestsTable).where(inArray(emailChangeRequestsTable.userId, ids));
  }
});

describe("Verified email change flow", () => {
  it("PATCH /users/me rejects email field with EmailChangeRequiresVerification", async () => {
    const u = await createUser();
    const token = await loginAs(u.email, u.password);
    const newEmail = makeEmail("attempt");
    const res = await request(app)
      .patch("/api/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ email: newEmail });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("EmailChangeRequiresVerification");
    // Confirm user email did NOT change
    const [row] = await db.select().from(usersTable).where(eq(usersTable.id, u.id));
    expect(row!.email).toBe(u.email);
  });

  it("happy path: request → confirm flips email, audits, invalidates sessions", async () => {
    const u = await createUser({ preferredLanguage: "en" });
    const token = await loginAs(u.email, u.password);
    const newEmail = makeEmail("new");

    const reqRes = await request(app)
      .post("/api/auth/email-change/request")
      .set("Authorization", `Bearer ${token}`)
      .send({ newEmail });
    expect([200, 201]).toContain(reqRes.status);
    expect(reqRes.body.pending).toBeTruthy();
    expect(reqRes.body.pending.newEmail).toBe(newEmail);

    // Confirm email to new address + revoke heads-up to current address
    // (Plus admin audit-alert emails which are not asserted here.)
    const confirmEmail = captured.find((e) => e.to === newEmail);
    const revokeEmail = captured.find((e) => e.to === u.email);
    expect(confirmEmail).toBeTruthy();
    expect(revokeEmail).toBeTruthy();

    const confirmToken = extractToken(confirmEmail!.html, "confirm");

    // /pending shows the request
    const pendingRes = await request(app)
      .get("/api/auth/email-change/pending")
      .set("Authorization", `Bearer ${token}`);
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.pending?.newEmail).toBe(newEmail);

    // Confirm
    const confirmRes = await request(app)
      .post("/api/auth/email-change/confirm")
      .send({ token: confirmToken });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.newEmail).toBe(newEmail);
    expect(confirmRes.body.oldEmail).toBe(u.email);

    // User email updated
    const [updated] = await db.select().from(usersTable).where(eq(usersTable.id, u.id));
    expect(updated!.email).toBe(newEmail);

    // Sessions invalidated — old token should now 401
    const meRes = await request(app)
      .get("/api/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(meRes.status).toBe(401);

    // Audit log written
    const logs = await db
      .select()
      .from(activityLogsTable)
      .where(eq(activityLogsTable.actorId, u.id));
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("email_change_requested");
    expect(actions).toContain("email_change_confirmed");

    // Request row marked confirmed
    const rows = await db
      .select()
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.userId, u.id));
    expect(rows.length).toBe(1);
    expect(rows[0]!.status).toBe("confirmed");
    expect(rows[0]!.resolvedAt).not.toBeNull();

    // The user can now sign in with the new email address using the same
    // password — this is the explicit "re-login" half of the acceptance
    // criteria. The previously-issued token was invalidated above, so the
    // only way back in is via /login with the new address.
    const reloginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: newEmail, password: u.password });
    expect(reloginRes.status).toBe(200);
    expect(typeof reloginRes.body.token).toBe("string");
    expect(reloginRes.body.token.length).toBeGreaterThan(0);
    expect(reloginRes.body.user?.email).toBe(newEmail);
    expect(reloginRes.body.user?.id).toBe(u.id);

    // The fresh token actually authorises requests for the same user.
    const meRes2 = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${reloginRes.body.token}`);
    expect(meRes2.status).toBe(200);
    expect(meRes2.body.email).toBe(newEmail);
    expect(meRes2.body.id).toBe(u.id);

    // The OLD email no longer authenticates — credentials must rotate
    // together with the login email after a confirmed change.
    const oldLoginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: u.email, password: u.password });
    expect(oldLoginRes.status).toBe(401);
  });

  it("revoke link cancels the request, invalidates sessions, leaves email unchanged", async () => {
    const u = await createUser();
    const token = await loginAs(u.email, u.password);
    const newEmail = makeEmail("attacker");
    await request(app)
      .post("/api/auth/email-change/request")
      .set("Authorization", `Bearer ${token}`)
      .send({ newEmail });
    const revokeEmail = captured.find((e) => e.to === u.email);
    expect(revokeEmail).toBeTruthy();
    const revokeToken = extractToken(revokeEmail!.html, "revoke");

    const revokeRes = await request(app)
      .post("/api/auth/email-change/revoke")
      .send({ token: revokeToken });
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.oldEmail).toBe(u.email);
    expect(revokeRes.body.newEmail).toBe(newEmail);

    // Email unchanged
    const [row] = await db.select().from(usersTable).where(eq(usersTable.id, u.id));
    expect(row!.email).toBe(u.email);

    // Sessions invalidated
    const meRes = await request(app)
      .get("/api/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(meRes.status).toBe(401);

    // Pending row is now revoked
    const rows = await db
      .select()
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.userId, u.id));
    expect(rows[0]!.status).toBe("revoked");
  });

  it("rejects new email already in use by another user", async () => {
    const owner = await createUser();
    const u = await createUser();
    const token = await loginAs(u.email, u.password);
    const res = await request(app)
      .post("/api/auth/email-change/request")
      .set("Authorization", `Bearer ${token}`)
      .send({ newEmail: owner.email });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("Conflict");
  });

  it("authenticated cancel endpoint marks the request cancelled", async () => {
    const u = await createUser();
    const token = await loginAs(u.email, u.password);
    const tempNewEmail = makeEmail("temp");
    await request(app)
      .post("/api/auth/email-change/request")
      .set("Authorization", `Bearer ${token}`)
      .send({ newEmail: tempNewEmail });

    // After cancel we want to confirm the *previously-pending* confirm
    // token is dead, so capture it first.
    const confirmEmail = captured.find((e) => e.to === tempNewEmail);
    expect(confirmEmail).toBeTruthy();
    const staleConfirmToken = extractToken(confirmEmail!.html, "confirm");

    const cancelRes = await request(app)
      .post("/api/auth/email-change/cancel")
      .set("Authorization", `Bearer ${token}`);
    expect(cancelRes.status).toBe(200);

    const rows = await db
      .select()
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.userId, u.id));
    expect(rows[0]!.status).toBe("cancelled");

    // /pending is now empty
    const p = await request(app)
      .get("/api/auth/email-change/pending")
      .set("Authorization", `Bearer ${token}`);
    expect(p.body.pending).toBeNull();

    // Cancel intentionally does NOT invalidate sessions (unlike revoke):
    // the user explicitly aborted their own pending change from inside an
    // authenticated session and shouldn't be punted back to the login
    // screen for it. The original session must keep working.
    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.email).toBe(u.email);
    expect(meRes.body.id).toBe(u.id);

    // Login email is unchanged in the database.
    const [row] = await db.select().from(usersTable).where(eq(usersTable.id, u.id));
    expect(row!.email).toBe(u.email);

    // The previously-mailed confirm token is now dead — clicking it after
    // a cancel must not flip the email. This protects against an attacker
    // racing with a user who reconsidered.
    const lateConfirm = await request(app)
      .post("/api/auth/email-change/confirm")
      .send({ token: staleConfirmToken });
    expect(lateConfirm.status).toBe(410);
    const [stillRow] = await db.select().from(usersTable).where(eq(usersTable.id, u.id));
    expect(stillRow!.email).toBe(u.email);

    // Cancel writes an audit-log entry so admins can see the request was
    // pulled before resolution.
    const logs = await db
      .select()
      .from(activityLogsTable)
      .where(eq(activityLogsTable.actorId, u.id));
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("email_change_requested");
    expect(actions).toContain("email_change_cancelled");
    expect(actions).not.toContain("email_change_confirmed");

    // After cancel, the (now-free) target email should be requestable
    // again — i.e. cancellation truly releases the address rather than
    // leaving a "ghost" pending row blocking a fresh attempt.
    const retry = await request(app)
      .post("/api/auth/email-change/request")
      .set("Authorization", `Bearer ${token}`)
      .send({ newEmail: tempNewEmail });
    expect([200, 201]).toContain(retry.status);
    expect(retry.body.pending?.newEmail).toBe(tempNewEmail);
  });

  it("confirm rejects an unknown/garbage token with 404", async () => {
    const res = await request(app)
      .post("/api/auth/email-change/confirm")
      .send({ token: "totallybogustoken1234567890" });
    expect(res.status).toBe(404);
  });

  it("two simultaneous /request calls produce exactly one pending row", async () => {
    // The supersede + insert sequence in /request used to race on a
    // double-submit: both inserts could land before either supersede ran,
    // leaving two rows with status='pending' for the same user. The
    // dashboard then picked one non-deterministically. The partial unique
    // index `email_change_requests_user_pending_unique` guarantees the
    // database can only ever hold one pending row per user — the second
    // insert raises 23505, the route catches it and returns the winning
    // row instead of failing the request.
    const u = await createUser();
    const token = await loginAs(u.email, u.password);
    const newEmail = makeEmail("double");

    const [resA, resB] = await Promise.all([
      request(app)
        .post("/api/auth/email-change/request")
        .set("Authorization", `Bearer ${token}`)
        .send({ newEmail }),
      request(app)
        .post("/api/auth/email-change/request")
        .set("Authorization", `Bearer ${token}`)
        .send({ newEmail }),
    ]);

    // Both calls succeed from the client's perspective — neither errors
    // out. One created the row (201), the other observed the existing one
    // (200 or 201).
    expect([200, 201]).toContain(resA.status);
    expect([200, 201]).toContain(resB.status);
    expect(resA.body.pending?.newEmail).toBe(newEmail);
    expect(resB.body.pending?.newEmail).toBe(newEmail);
    // Both responses point at the same pending request id.
    expect(resA.body.pending?.id).toBe(resB.body.pending?.id);

    // Database holds exactly one pending row for this user.
    const allRows = await db
      .select()
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.userId, u.id));
    const pendingRows = allRows.filter((r) => r.status === "pending");
    expect(pendingRows.length).toBe(1);
    expect(pendingRows[0]!.id).toBe(resA.body.pending?.id);
  });

  it("partial unique index forbids a second pending row at the database level", async () => {
    // Bypass the route entirely and prove the constraint exists by trying
    // to insert two rows with status='pending' for the same user. The
    // second insert must fail with the duplicate-key SQLSTATE 23505.
    const u = await createUser();
    const baseValues = {
      userId: u.id,
      oldEmail: u.email,
      status: "pending" as const,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      requestedAt: new Date(),
      resendCount: "0",
    };
    await db.insert(emailChangeRequestsTable).values({
      ...baseValues,
      id: crypto.randomUUID(),
      newEmail: makeEmail("first"),
      confirmTokenHash: crypto.randomBytes(32).toString("hex"),
      revokeTokenHash: crypto.randomBytes(32).toString("hex"),
    });
    await expect(
      db.insert(emailChangeRequestsTable).values({
        ...baseValues,
        id: crypto.randomUUID(),
        newEmail: makeEmail("second"),
        confirmTokenHash: crypto.randomBytes(32).toString("hex"),
        revokeTokenHash: crypto.randomBytes(32).toString("hex"),
      }),
    ).rejects.toMatchObject({
      // drizzle-orm wraps the underlying pg error as a DrizzleQueryError
      // and exposes the SQLSTATE on .cause.code. The constraint name on
      // .cause.constraint proves it's our partial unique index that fired
      // and not e.g. the token-hash unique constraints.
      cause: {
        code: "23505",
        constraint: "email_change_requests_user_pending_unique",
      },
    });

    // But once the first row is resolved (e.g. cancelled), a fresh pending
    // row is allowed again — the partial predicate releases the slot.
    await db
      .update(emailChangeRequestsTable)
      .set({ status: "cancelled", resolvedAt: new Date() })
      .where(eq(emailChangeRequestsTable.userId, u.id));
    await db.insert(emailChangeRequestsTable).values({
      ...baseValues,
      id: crypto.randomUUID(),
      newEmail: makeEmail("third"),
      confirmTokenHash: crypto.randomBytes(32).toString("hex"),
      revokeTokenHash: crypto.randomBytes(32).toString("hex"),
    });
    const pendingRows = await db
      .select()
      .from(emailChangeRequestsTable)
      .where(eq(emailChangeRequestsTable.userId, u.id));
    expect(pendingRows.filter((r) => r.status === "pending").length).toBe(1);
  });

  it("Arabic preference renders Arabic confirmation email", async () => {
    const u = await createUser({ preferredLanguage: "ar" });
    const token = await loginAs(u.email, u.password);
    const newEmail = makeEmail("arabic");
    await request(app)
      .post("/api/auth/email-change/request")
      .set("Authorization", `Bearer ${token}`)
      .send({ newEmail });
    const confirmEmail = captured.find((e) => e.to === newEmail);
    expect(confirmEmail).toBeTruthy();
    // Arabic word "تأكيد" (confirm) must appear in the body
    expect(confirmEmail!.html).toMatch(/تأكيد|البريد/);
  });
});
