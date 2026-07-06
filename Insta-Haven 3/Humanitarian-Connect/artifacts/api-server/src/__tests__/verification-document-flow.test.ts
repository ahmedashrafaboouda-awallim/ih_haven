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

// Task #75: end-to-end coverage for the partner verification-document
// add/remove endpoints, and the "approved partner has dropped to zero
// documents" admin alert that fires when the last document is removed.
//
// We exercise the real Express handlers via supertest against the live
// dev DB, the same pattern used by audit-alerts.test.ts. Network calls
// are intercepted by replacing globalThis.fetch so:
//   * Resend POSTs are captured and returned as 200 OK without leaving
//     the process.
//   * HEAD probes for verification document URLs (probeDocumentMetadata)
//     get a synthetic 200 response with a PDF content-type, so the add
//     endpoint runs deterministically without hitting the public web.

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
    // Verification doc URL HEAD probe — return a minimal PDF response so
    // probeDocumentMetadata records a stable contentType/size without
    // making a real outbound request.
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

const TEST_TAG = `verif-doc-flow-${crypto.randomBytes(4).toString("hex")}`;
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
  // Suppress all admin alerts on every existing admin except the ones
  // we explicitly want to keep. Pre-existing admin prefs are restored
  // in afterAll; test-created admins are deleted entirely.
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
      notificationPreferences: JSON.stringify({
        partner_no_documents: false,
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

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreatePartnerInput {
  label: string;
  verificationStatus?: "pending" | "approved" | "rejected";
  isActive?: boolean;
  partnerType?: "ngo" | "clinic" | "shelter_provider" | "food_provider" | "volunteer" | "donor";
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
    partnerType: input.partnerType ?? "ngo",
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
  // notifyAdminsOfPartnerNoDocuments is dispatched fire-and-forget after
  // the response has been sent. Yield several macrotasks so the queued
  // promise can complete its DB query + (mocked) fetch.
  for (let i = 0; i < 8; i++) {
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
}

function noDocsAlertsTo(email: string): CapturedEmail[] {
  return captured.filter(
    (e) =>
      e.to === email &&
      (/Approved partner has no verification documents/.test(e.subject) ||
        /شريك معتمد بدون وثائق تحقّق/.test(e.subject)),
  );
}

function allNoDocsAlerts(): CapturedEmail[] {
  return captured.filter(
    (e) =>
      /Approved partner has no verification documents/.test(e.subject) ||
      /شريك معتمد بدون وثائق تحقّق/.test(e.subject),
  );
}

beforeAll(async () => {
  installFetchMock();
  await snapshotPreExistingAdmins();
});

afterAll(async () => {
  restoreFetch();
  // Grab any tagged users we might have missed in createdUserIds.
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

describe("partner verification-document flow", () => {
  describe("POST /api/users/me/verification-documents", () => {
    it("appends a new document to the partner's stored list", async () => {
      const partner = await createPartner({ label: "add" });
      const token = await loginAs(partner.email, partner.password);

      const url = `https://verify-docs.test.local/${crypto.randomBytes(4).toString("hex")}/license.pdf`;
      const res = await request(app)
        .post("/api/users/me/verification-documents")
        .set("Authorization", `Bearer ${token}`)
        .send({ url, filename: "license.pdf", contentType: "application/pdf" });

      expect(res.status).toBe(200);
      expect(res.body.verificationDocuments).toHaveLength(1);
      expect(res.body.verificationDocuments[0]).toMatchObject({
        url,
        filename: "license.pdf",
        contentType: "application/pdf",
      });

      // Persisted in DB.
      const [row] = await db.select().from(usersTable).where(eq(usersTable.id, partner.id));
      const stored = JSON.parse(row!.verificationDocuments || "[]") as Array<{ url: string }>;
      expect(stored.map((d) => d.url)).toEqual([url]);

      // Activity log row recorded.
      const logs = await db
        .select()
        .from(activityLogsTable)
        .where(eq(activityLogsTable.actorId, partner.id));
      expect(logs.some((l) => l.action === "verification_document_added")).toBe(true);
    });

    it("rejects non-partner accounts with 403", async () => {
      const admin = await createAdmin({ label: "non-partner" });
      const token = await loginAs(admin.email, admin.password);

      const res = await request(app)
        .post("/api/users/me/verification-documents")
        .set("Authorization", `Bearer ${token}`)
        .send({ url: "https://verify-docs.test.local/x.pdf" });

      expect(res.status).toBe(403);
    });

    it("rejects requests without a valid http(s) URL or objectPath", async () => {
      const partner = await createPartner({ label: "addbad" });
      const token = await loginAs(partner.email, partner.password);

      const res = await request(app)
        .post("/api/users/me/verification-documents")
        .set("Authorization", `Bearer ${token}`)
        .send({ url: "ftp://example.com/file.pdf" });

      expect(res.status).toBe(400);
    });
  });

  describe("DELETE /api/users/me/verification-documents/:index", () => {
    it("removes one document while two remain and does NOT trigger the zero-doc admin alert", async () => {
      // Approved partner with three docs on file. We remove one and end
      // up with two remaining — deliberately NOT one — so this scenario
      // can never trip the separate "approved partner has only one doc
      // left" alert, isolating the assertion to the zero-doc trigger
      // we actually care about here.
      const partner = await createPartner({
        label: "remove-some",
        verificationStatus: "approved",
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
      const recipient = await createAdmin({
        label: "watcher-some",
        notificationPreferences: { partner_no_documents: true },
      });
      await silenceOtherAdmins([recipient.id]);

      const token = await loginAs(partner.email, partner.password);
      const res = await request(app)
        .delete("/api/users/me/verification-documents/1")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.verificationDocuments).toHaveLength(2);
      expect(res.body.verificationDocuments.map((d: { url: string }) => d.url)).toEqual([
        "https://verify-docs.test.local/keep-a.pdf",
        "https://verify-docs.test.local/keep-b.pdf",
      ]);

      // Persisted change reflects only the remaining docs.
      const [row] = await db.select().from(usersTable).where(eq(usersTable.id, partner.id));
      const stored = JSON.parse(row!.verificationDocuments || "[]") as Array<{ url: string }>;
      expect(stored.map((d) => d.url)).toEqual([
        "https://verify-docs.test.local/keep-a.pdf",
        "https://verify-docs.test.local/keep-b.pdf",
      ]);

      // Activity log row recorded for the removal.
      const logs = await db
        .select()
        .from(activityLogsTable)
        .where(eq(activityLogsTable.actorId, partner.id));
      expect(logs.some((l) => l.action === "verification_document_removed")).toBe(true);

      await flushFireAndForget();
      // Critical: removing one of several docs MUST NOT trigger the
      // "approved partner has no documents" admin alert.
      expect(allNoDocsAlerts()).toEqual([]);
      expect(noDocsAlertsTo(recipient.email)).toEqual([]);
    });

    it("removing the last document as an approved partner alerts opted-in admins", async () => {
      const partner = await createPartner({
        label: "remove-last",
        verificationStatus: "approved",
        verificationDocuments: [
          {
            url: "https://verify-docs.test.local/last.pdf",
            filename: "last.pdf",
            contentType: "application/pdf",
            size: 321,
          },
        ],
      });
      const optedIn = await createAdmin({
        label: "opted-in",
        notificationPreferences: { partner_no_documents: true },
      });
      const optedOut = await createAdmin({
        label: "opted-out",
        notificationPreferences: { partner_no_documents: false },
      });
      const inactive = await createAdmin({
        label: "inactive",
        isActive: false,
        notificationPreferences: { partner_no_documents: true },
      });
      await silenceOtherAdmins([optedIn.id, optedOut.id, inactive.id]);

      const token = await loginAs(partner.email, partner.password);
      const res = await request(app)
        .delete("/api/users/me/verification-documents/0")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.verificationDocuments).toEqual([]);

      const [row] = await db.select().from(usersTable).where(eq(usersTable.id, partner.id));
      expect(JSON.parse(row!.verificationDocuments || "[]")).toEqual([]);

      await flushFireAndForget();

      const alerts = allNoDocsAlerts();
      const recipients = alerts.map((a) => a.to).sort();
      expect(recipients).toEqual([optedIn.email]);

      const alert = alerts[0];
      expect(alert.subject).toMatch(/Approved partner has no verification documents/);
      // Body identifies the partner (email + organization name).
      expect(alert.html).toContain(partner.email);
      expect(alert.html).toContain(`Org remove-last`);

      // Opted-out and inactive admins must not be alerted.
      expect(noDocsAlertsTo(optedOut.email)).toEqual([]);
      expect(noDocsAlertsTo(inactive.email)).toEqual([]);
    });

    it("removing the last document as a NON-approved partner does NOT alert admins", async () => {
      // Pending/rejected partners removing their last doc is normal
      // self-service churn and should not page admins.
      const partner = await createPartner({
        label: "remove-last-pending",
        verificationStatus: "pending",
        isActive: false,
        verificationDocuments: [
          {
            url: "https://verify-docs.test.local/draft.pdf",
            filename: "draft.pdf",
            contentType: "application/pdf",
            size: 50,
          },
        ],
      });
      const recipient = await createAdmin({
        label: "watcher-pending",
        notificationPreferences: { partner_no_documents: true },
      });
      await silenceOtherAdmins([recipient.id]);

      // The login endpoint blocks inactive accounts, so we can't log in
      // through the normal flow. Mark the partner as active solely so the
      // login + endpoint hit succeed; verificationStatus stays "pending"
      // which is the condition we're actually exercising.
      await db
        .update(usersTable)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(usersTable.id, partner.id));

      const token = await loginAs(partner.email, partner.password);
      const res = await request(app)
        .delete("/api/users/me/verification-documents/0")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.verificationDocuments).toEqual([]);

      await flushFireAndForget();
      expect(allNoDocsAlerts()).toEqual([]);
      expect(noDocsAlertsTo(recipient.email)).toEqual([]);
    });

    it("returns 404 when the index is out of range", async () => {
      const partner = await createPartner({
        label: "remove-oob",
        verificationDocuments: [
          {
            url: "https://verify-docs.test.local/only.pdf",
            filename: "only.pdf",
            contentType: "application/pdf",
            size: 10,
          },
        ],
      });
      const token = await loginAs(partner.email, partner.password);

      const res = await request(app)
        .delete("/api/users/me/verification-documents/5")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(404);
    });
  });
});
