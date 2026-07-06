import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
} from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Task #239: dedicated coverage for the admin email alerts that fire
// from the partner verification-document delete handler in
// `routes/users.ts` (around the 0-doc / 1-doc branches). Both
// `notifyAdminsOfPartnerNoDocuments` (existing) and
// `notifyAdminsOfPartnerOneDocument` (new) are dispatched fire-and-forget
// after the response, so we exercise the real handler via supertest and
// inspect the captured Resend payloads.
//
// Three remaining-document branches are exercised end-to-end:
//   * 2+ remaining  -> NEITHER helper fires
//   * exactly 1     -> only the one-document helper fires
//   * 0             -> only the no-documents helper fires
// Plus the cross-cutting requirements: approved-partner status, opt-out
// honored per recipient, and the removed/remaining filename context is
// passed through into the email body.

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
    if (url.startsWith("https://verify-docs.test.local/")) {
      return new Response(null, {
        status: 200,
        headers: {
          "content-type": "application/pdf",
          "content-length": "1024",
        },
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

const TEST_TAG = `partner-lowdoc-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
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
      notificationPreferences: JSON.stringify({
        partner_no_documents: false,
        partner_one_document: false,
        audit_alert: false,
      }),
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

interface CreatePartnerInput {
  label: string;
  verificationStatus?: "pending" | "approved" | "rejected";
  isActive?: boolean;
  verificationDocuments?: Array<{
    url: string;
    filename?: string | null;
    contentType?: string | null;
    size?: number | null;
  }>;
}

async function createPartner(input: CreatePartnerInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test Partner ${input.label}`,
    role: "org_admin",
    isActive: input.isActive ?? true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    partnerType: "ngo",
    verificationStatus: input.verificationStatus ?? "approved",
    organizationName: `Org ${input.label}`,
    verificationDocuments: input.verificationDocuments
      ? JSON.stringify(input.verificationDocuments)
      : "[]",
  });
  createdUserIds.push(id);
  return { id, email, password };
}

interface CreateAdminInput {
  label: string;
  role?: "super_admin" | "org_admin";
  notificationPreferences?: Record<string, boolean>;
  isActive?: boolean;
}

async function createAdmin(input: CreateAdminInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test Admin ${input.label}`,
    role: input.role ?? "super_admin",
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

async function flushFireAndForget() {
  for (let i = 0; i < 8; i++) {
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
}

const NO_DOCS_SUBJECT_RE =
  /(Approved partner has no verification documents|شريك معتمد بدون وثائق تحقّق)/;
const ONE_DOC_SUBJECT_RE =
  /(Approved partner is down to one verification document|شريك معتمد لديه وثيقة تحقّق واحدة فقط)/;

function noDocsAlerts(): CapturedEmail[] {
  return captured.filter((e) => NO_DOCS_SUBJECT_RE.test(e.subject));
}

function oneDocAlerts(): CapturedEmail[] {
  return captured.filter((e) => ONE_DOC_SUBJECT_RE.test(e.subject));
}

function noDocsAlertsTo(email: string): CapturedEmail[] {
  return noDocsAlerts().filter((e) => e.to === email);
}

function oneDocAlertsTo(email: string): CapturedEmail[] {
  return oneDocAlerts().filter((e) => e.to === email);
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
  const allTestIds = Array.from(new Set([...createdUserIds, ...tagged.map((r) => r.id)]));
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

describe("partner verification-document delete: low-document admin alerts", () => {
  it("removing a doc that leaves 2+ on file fires NEITHER alert", async () => {
    const partner = await createPartner({
      label: "leaves-two",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/keep-a.pdf",
          filename: "keep-a.pdf",
          contentType: "application/pdf",
          size: 100,
        },
        {
          url: "https://verify-docs.test.local/drop.pdf",
          filename: "drop.pdf",
          contentType: "application/pdf",
          size: 200,
        },
        {
          url: "https://verify-docs.test.local/keep-b.pdf",
          filename: "keep-b.pdf",
          contentType: "application/pdf",
          size: 300,
        },
      ],
    });
    const watcher = await createAdmin({
      label: "watch-twoplus",
      notificationPreferences: {
        partner_no_documents: true,
        partner_one_document: true,
      },
    });
    await silenceOtherAdmins([watcher.id]);

    const token = await loginAs(partner.email, partner.password);
    const res = await request(app)
      .delete("/api/users/me/verification-documents/1")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.verificationDocuments).toHaveLength(2);

    await flushFireAndForget();

    expect(noDocsAlerts()).toEqual([]);
    expect(oneDocAlerts()).toEqual([]);
    expect(noDocsAlertsTo(watcher.email)).toEqual([]);
    expect(oneDocAlertsTo(watcher.email)).toEqual([]);
  });

  it("removing a doc that leaves exactly 1 fires only the one-document alert with removed + remaining filenames", async () => {
    const partner = await createPartner({
      label: "leaves-one",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/business-license.pdf",
          filename: "business-license.pdf",
          contentType: "application/pdf",
          size: 111,
        },
        {
          url: "https://verify-docs.test.local/expired-permit.pdf",
          filename: "expired-permit.pdf",
          contentType: "application/pdf",
          size: 222,
        },
      ],
    });
    const optedIn = await createAdmin({
      label: "one-doc-optin",
      notificationPreferences: { partner_one_document: true },
    });
    const optedOut = await createAdmin({
      label: "one-doc-optout",
      notificationPreferences: { partner_one_document: false },
    });
    const inactive = await createAdmin({
      label: "one-doc-inactive",
      isActive: false,
      notificationPreferences: { partner_one_document: true },
    });
    // Admin who only wants the no-documents alert (default). They MUST NOT
    // receive the one-document alert when only one doc is removed.
    const noDocsOnly = await createAdmin({
      label: "no-docs-only",
      notificationPreferences: {
        partner_no_documents: true,
        partner_one_document: false,
      },
    });
    await silenceOtherAdmins([optedIn.id, optedOut.id, inactive.id, noDocsOnly.id]);

    const token = await loginAs(partner.email, partner.password);
    // Remove the second doc; "business-license.pdf" stays on file.
    const res = await request(app)
      .delete("/api/users/me/verification-documents/1")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.verificationDocuments).toHaveLength(1);
    expect(res.body.verificationDocuments[0].filename).toBe("business-license.pdf");

    await flushFireAndForget();

    // Only the one-document helper fires; the no-documents helper does not.
    expect(noDocsAlerts()).toEqual([]);

    const oneDocs = oneDocAlerts();
    expect(oneDocs.map((e) => e.to).sort()).toEqual([optedIn.email]);

    const alert = oneDocs[0];
    expect(alert.subject).toMatch(/Approved partner is down to one verification document/);
    // Identifying context: partner email + organization name appear.
    expect(alert.html).toContain(partner.email);
    expect(alert.html).toContain("Org leaves-one");
    // Removed and remaining filename context flows through to the body.
    expect(alert.html).toContain("expired-permit.pdf");
    expect(alert.html).toContain("business-license.pdf");
    expect(alert.text).toContain("expired-permit.pdf");
    expect(alert.text).toContain("business-license.pdf");

    // Opt-outs and inactive admins are excluded from the one-document alert.
    expect(oneDocAlertsTo(optedOut.email)).toEqual([]);
    expect(oneDocAlertsTo(inactive.email)).toEqual([]);
    expect(oneDocAlertsTo(noDocsOnly.email)).toEqual([]);
    // And nobody received a no-documents alert by mistake.
    expect(noDocsAlertsTo(noDocsOnly.email)).toEqual([]);
  });

  it("removing the last doc fires only the no-documents alert and excludes opted-out admins", async () => {
    const partner = await createPartner({
      label: "leaves-zero",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/last-license.pdf",
          filename: "last-license.pdf",
          contentType: "application/pdf",
          size: 321,
        },
      ],
    });
    const optedIn = await createAdmin({
      label: "no-doc-optin",
      notificationPreferences: { partner_no_documents: true },
    });
    const optedOut = await createAdmin({
      label: "no-doc-optout",
      notificationPreferences: { partner_no_documents: false },
    });
    // Admin who is subscribed to the one-document alert but explicitly
    // opted out of the no-documents alert. They MUST NOT receive anything
    // when the partner drops to zero.
    const oneDocOnly = await createAdmin({
      label: "one-doc-only",
      notificationPreferences: {
        partner_no_documents: false,
        partner_one_document: true,
      },
    });
    await silenceOtherAdmins([optedIn.id, optedOut.id, oneDocOnly.id]);

    const token = await loginAs(partner.email, partner.password);
    const res = await request(app)
      .delete("/api/users/me/verification-documents/0")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.verificationDocuments).toEqual([]);

    await flushFireAndForget();

    // Only the no-documents helper fires; the one-document helper does not.
    expect(oneDocAlerts()).toEqual([]);

    const noDocs = noDocsAlerts();
    expect(noDocs.map((e) => e.to).sort()).toEqual([optedIn.email]);
    expect(noDocs[0].html).toContain(partner.email);
    expect(noDocs[0].html).toContain("Org leaves-zero");

    expect(noDocsAlertsTo(optedOut.email)).toEqual([]);
    expect(noDocsAlertsTo(oneDocOnly.email)).toEqual([]);
    expect(oneDocAlertsTo(oneDocOnly.email)).toEqual([]);
  });

  it("requires approved-partner status: pending partner dropping to 1 fires no one-document alert", async () => {
    const partner = await createPartner({
      label: "pending-to-one",
      verificationStatus: "pending",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/draft-a.pdf",
          filename: "draft-a.pdf",
          contentType: "application/pdf",
          size: 10,
        },
        {
          url: "https://verify-docs.test.local/draft-b.pdf",
          filename: "draft-b.pdf",
          contentType: "application/pdf",
          size: 20,
        },
      ],
    });
    const watcher = await createAdmin({
      label: "watch-pending-one",
      notificationPreferences: {
        partner_no_documents: true,
        partner_one_document: true,
      },
    });
    await silenceOtherAdmins([watcher.id]);

    const token = await loginAs(partner.email, partner.password);
    const res = await request(app)
      .delete("/api/users/me/verification-documents/1")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.verificationDocuments).toHaveLength(1);

    await flushFireAndForget();

    // Pending partners are routine churn; admins should not be paged.
    expect(oneDocAlerts()).toEqual([]);
    expect(noDocsAlerts()).toEqual([]);
    expect(oneDocAlertsTo(watcher.email)).toEqual([]);
    expect(noDocsAlertsTo(watcher.email)).toEqual([]);
  });

  it("requires approved-partner status: rejected partner dropping to 0 fires no no-documents alert", async () => {
    const partner = await createPartner({
      label: "rejected-to-zero",
      verificationStatus: "rejected",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/rejected.pdf",
          filename: "rejected.pdf",
          contentType: "application/pdf",
          size: 5,
        },
      ],
    });
    const watcher = await createAdmin({
      label: "watch-rejected-zero",
      notificationPreferences: {
        partner_no_documents: true,
        partner_one_document: true,
      },
    });
    await silenceOtherAdmins([watcher.id]);

    const token = await loginAs(partner.email, partner.password);
    const res = await request(app)
      .delete("/api/users/me/verification-documents/0")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.verificationDocuments).toEqual([]);

    await flushFireAndForget();

    expect(oneDocAlerts()).toEqual([]);
    expect(noDocsAlerts()).toEqual([]);
    expect(oneDocAlertsTo(watcher.email)).toEqual([]);
    expect(noDocsAlertsTo(watcher.email)).toEqual([]);
  });
});
