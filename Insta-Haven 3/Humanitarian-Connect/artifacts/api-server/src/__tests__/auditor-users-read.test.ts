import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
} from "@workspace/db";
import { inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import { hasPermission, permissionsFor } from "../lib/rbac.js";

// Task #226: Auditors should be able to view approved partner profiles
// (including their verification document previews) in read-only mode via
// the User Management page, but must NOT be able to mutate users.

const TEST_TAG = `auditor-users-read-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createUser(opts: {
  label: string;
  role: "auditor" | "super_admin" | "field_officer";
  partnerType?: "ngo";
  verificationStatus?: "approved" | "pending";
  verificationDocuments?: Array<{
    url: string;
    filename?: string;
    contentType?: string;
    size?: number;
  }>;
}) {
  const id = crypto.randomUUID();
  const email = makeEmail(opts.label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${opts.label}`,
    role: opts.role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: opts.verificationStatus ?? "approved",
    partnerType: opts.partnerType ?? null,
    organizationName: opts.partnerType ? `Org ${opts.label}` : null,
    verificationDocuments: opts.verificationDocuments
      ? JSON.stringify(opts.verificationDocuments)
      : "[]",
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
  // Nothing extra; tests provision their own users.
});

afterAll(async () => {
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const allIds = Array.from(new Set([...createdUserIds, ...tagged.map((r) => r.id)]));
  if (allIds.length > 0) {
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, allIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allIds));
  }
});

describe("auditor role — RBAC permissions", () => {
  it("grants users:read but NOT users:write", () => {
    expect(hasPermission("auditor", "users:read")).toBe(true);
    expect(hasPermission("auditor", "users:write")).toBe(false);
  });

  it("includes users:read in the permission list returned to the client", () => {
    const perms = permissionsFor("auditor");
    expect(perms).toContain("users:read");
    expect(perms).not.toContain("users:write");
  });
});

describe("auditor role — User Management endpoints", () => {
  it("can list all users (GET /api/users)", async () => {
    const auditor = await createUser({ label: "list", role: "auditor" });
    const partner = await createUser({
      label: "list-partner",
      role: "super_admin", // role is irrelevant — just provisioning a row to see
    });
    const token = await loginAs(auditor.email, auditor.password);

    const res = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    const ids = res.body.map((u: { id: string }) => u.id);
    expect(ids).toContain(auditor.id);
    expect(ids).toContain(partner.id);
  });

  it("can fetch the signed download URL for an approved partner's stored document", async () => {
    const auditor = await createUser({ label: "dl", role: "auditor" });
    const partner = await createUser({
      label: "dl-partner",
      role: "super_admin",
      partnerType: "ngo",
      verificationStatus: "approved",
      // Use an http(s) URL — the endpoint short-circuits with 400 for
      // non-/objects/ docs before any object-storage call, which proves
      // the auditor's request reached the handler instead of being
      // bounced by the RBAC middleware.
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/license.pdf",
          filename: "license.pdf",
          contentType: "application/pdf",
          size: 1024,
        },
      ],
    });
    const token = await loginAs(auditor.email, auditor.password);

    const res = await request(app)
      .get(`/api/users/${partner.id}/documents/0/download-url`)
      .set("Authorization", `Bearer ${token}`);

    // 400 = "Document is not a stored upload" — auditor was authorized;
    // the request would be 403 if the RBAC layer had blocked it.
    expect(res.status).toBe(400);
    expect(res.body?.error).not.toBe("Forbidden");
  });

  it("cannot approve or reject a pending registration (POST /:id/verification)", async () => {
    const auditor = await createUser({ label: "approve", role: "auditor" });
    const pending = await createUser({
      label: "pending",
      role: "field_officer",
      partnerType: "ngo",
      verificationStatus: "pending",
    });
    const token = await loginAs(auditor.email, auditor.password);

    const res = await request(app)
      .post(`/api/users/${pending.id}/verification`)
      .set("Authorization", `Bearer ${token}`)
      .send({ action: "approve", notes: "looks fine" });

    expect(res.status).toBe(403);
  });

  it("cannot create a new user (POST /api/users)", async () => {
    const auditor = await createUser({ label: "create", role: "auditor" });
    const token = await loginAs(auditor.email, auditor.password);

    const res = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        email: makeEmail("would-be-new"),
        name: "Would Be New",
        role: "field_officer",
        password: "Password123!Abc",
      });

    expect(res.status).toBe(403);
  });

  it("cannot edit a user's role or active state (PATCH /api/users/:id)", async () => {
    const auditor = await createUser({ label: "edit", role: "auditor" });
    const target = await createUser({ label: "edit-target", role: "field_officer" });
    const token = await loginAs(auditor.email, auditor.password);

    const roleRes = await request(app)
      .patch(`/api/users/${target.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ role: "verifier" });
    expect(roleRes.status).toBe(403);

    const activeRes = await request(app)
      .patch(`/api/users/${target.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ isActive: false });
    expect(activeRes.status).toBe(403);
  });

  it("cannot reset another user's password (POST /:id/reset-password)", async () => {
    const auditor = await createUser({ label: "reset", role: "auditor" });
    const target = await createUser({ label: "reset-target", role: "field_officer" });
    const token = await loginAs(auditor.email, auditor.password);

    const res = await request(app)
      .post(`/api/users/${target.id}/reset-password`)
      .set("Authorization", `Bearer ${token}`)
      .send({ temporaryPassword: "NewTempPass123!" });

    expect(res.status).toBe(403);
  });

  it("cannot acknowledge a partner's document updates (POST /document-updates/:partnerId/ack)", async () => {
    const auditor = await createUser({ label: "ack", role: "auditor" });
    const partner = await createUser({
      label: "ack-partner",
      role: "field_officer",
      partnerType: "ngo",
      verificationStatus: "approved",
    });
    const token = await loginAs(auditor.email, auditor.password);

    const res = await request(app)
      .post(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reviewerNote: "should not write" });

    expect(res.status).toBe(403);
  });

  it("cannot edit the reviewer note on an existing acknowledgement (PATCH /document-updates/:partnerId/ack)", async () => {
    const auditor = await createUser({ label: "patch-ack", role: "auditor" });
    const partner = await createUser({
      label: "patch-ack-partner",
      role: "field_officer",
      partnerType: "ngo",
      verificationStatus: "approved",
    });
    const token = await loginAs(auditor.email, auditor.password);

    const res = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reviewerNote: "should not write" });

    expect(res.status).toBe(403);
  });

  it("cannot flag a likely-replacement pair as wrong (POST /document-updates/:partnerId/reject-pair)", async () => {
    const auditor = await createUser({ label: "reject-pair", role: "auditor" });
    const partner = await createUser({
      label: "reject-pair-partner",
      role: "field_officer",
      partnerType: "ngo",
      verificationStatus: "approved",
    });
    const token = await loginAs(auditor.email, auditor.password);

    const res = await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: crypto.randomUUID(),
        removedEventId: crypto.randomUUID(),
      });

    expect(res.status).toBe(403);
  });

  it("cannot undo a rejected pair (DELETE /document-updates/:partnerId/reject-pair)", async () => {
    const auditor = await createUser({ label: "undo-pair", role: "auditor" });
    const partner = await createUser({
      label: "undo-pair-partner",
      role: "field_officer",
      partnerType: "ngo",
      verificationStatus: "approved",
    });
    const token = await loginAs(auditor.email, auditor.password);

    const res = await request(app)
      .delete(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: crypto.randomUUID(),
        removedEventId: crypto.randomUUID(),
      });

    expect(res.status).toBe(403);
  });
});
