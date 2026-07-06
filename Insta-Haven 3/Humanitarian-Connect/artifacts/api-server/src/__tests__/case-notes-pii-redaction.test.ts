import { afterAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  casesTable,
  caseNotesTable,
} from "@workspace/db";
import { inArray, like, eq } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Hardening — case-note PII redaction.
// Internal case notes are free-text staff content that routinely carries
// beneficiary PII (names, phones, medical detail). GET /api/cases/:id and
// GET /api/cases/:id/notes must only expose the raw notes to CASE_PII_VIEWER
// roles (super_admin, org_admin, field_officer, verifier). donor_viewer and
// auditor hold cases:read but are NOT PII viewers — they must get an empty
// array, matching formatCase's fail-closed fullName/phone redaction.

const TEST_TAG = `case-notes-pii-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdCaseIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createUser(label: string, role: string) {
  const id = crypto.randomUUID();
  const email = makeEmail(label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${label}`,
    role: role as never,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: "approved",
    verificationDocuments: "[]",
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

async function createCaseWithNote(): Promise<{ caseId: string; noteContent: string }> {
  const id = crypto.randomUUID();
  const caseCode = `TST-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  await db.insert(casesTable).values({
    id,
    caseId: caseCode,
    fullName: "Beneficiary Name PII",
    phone: "+972590000000",
    governorate: "gaza",
    area: "rimal",
    familySize: 4,
    urgencyLevel: "high",
    description: "Test case for notes redaction",
    contactMethod: "phone",
  });
  createdCaseIds.push(id);
  // case_notes.author_id is NOT NULL + FK to users — provision a staff author.
  const author = await createUser("note-author", "field_officer");
  const noteContent = `Sensitive note about beneficiary ${crypto.randomBytes(3).toString("hex")}`;
  await db.insert(caseNotesTable).values({
    id: crypto.randomUUID(),
    caseId: id,
    content: noteContent,
    authorId: author.id,
    authorName: "Staff Author",
    createdAt: new Date(),
  });
  return { caseId: id, noteContent };
}

afterAll(async () => {
  for (const cid of createdCaseIds) {
    await db.delete(caseNotesTable).where(eq(caseNotesTable.caseId, cid));
  }
  if (createdCaseIds.length > 0) {
    await db.delete(casesTable).where(inArray(casesTable.id, createdCaseIds));
  }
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

describe("case notes — PII redaction for non-PII-viewer roles", () => {
  it("field_officer (PII viewer) sees the raw notes on GET /:id and GET /:id/notes", async () => {
    const { caseId, noteContent } = await createCaseWithNote();
    const officer = await createUser("officer", "field_officer");
    const token = await loginAs(officer.email, officer.password);

    const detail = await request(app)
      .get(`/api/cases/${caseId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(detail.status).toBe(200);
    expect(Array.isArray(detail.body.notes)).toBe(true);
    expect(detail.body.notes.length).toBeGreaterThanOrEqual(1);
    expect(detail.body.notes.some((n: { content: string }) => n.content === noteContent)).toBe(true);

    const notes = await request(app)
      .get(`/api/cases/${caseId}/notes`)
      .set("Authorization", `Bearer ${token}`);
    expect(notes.status).toBe(200);
    expect(notes.body.length).toBeGreaterThanOrEqual(1);
  });

  it("donor_viewer (cases:read but NOT PII viewer) gets an empty notes array on both endpoints", async () => {
    const { caseId } = await createCaseWithNote();
    const donor = await createUser("donor", "donor_viewer");
    const token = await loginAs(donor.email, donor.password);

    const detail = await request(app)
      .get(`/api/cases/${caseId}`)
      .set("Authorization", `Bearer ${token}`);
    // Reaches the handler (not 403) — proves it's the field-level redaction, not RBAC.
    expect(detail.status).toBe(200);
    expect(detail.body.notes).toEqual([]);

    const notes = await request(app)
      .get(`/api/cases/${caseId}/notes`)
      .set("Authorization", `Bearer ${token}`);
    expect(notes.status).toBe(200);
    expect(notes.body).toEqual([]);
  });

  it("auditor (cross-org oversight, NOT PII viewer) also gets an empty notes array", async () => {
    const { caseId } = await createCaseWithNote();
    const auditor = await createUser("auditor", "auditor");
    const token = await loginAs(auditor.email, auditor.password);

    const detail = await request(app)
      .get(`/api/cases/${caseId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(detail.status).toBe(200);
    expect(detail.body.notes).toEqual([]);
  });
});
