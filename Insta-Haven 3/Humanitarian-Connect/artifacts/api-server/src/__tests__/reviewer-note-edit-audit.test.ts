import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  partnerDocumentReviewAcksTable,
} from "@workspace/db";
import { and, eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Coverage for the audit-trail side-effect of the reviewer-note inline
// edit/clear flow: every PATCH that actually changes the actor's note must
// write a `partner_documents_note_edited` activity log entry that links back
// to the originating ack and records previousNote / newNote / cleared.
// No-op edits (same value, including null -> null) must not write a row.

const TEST_TAG = `reviewer-note-edit-audit-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  role: "super_admin" | "org_admin" | "field_officer";
  label: string;
  partnerType?: string;
  verificationStatus?: "pending" | "approved" | "rejected";
}

async function createUser(input: CreateUserInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${input.label}`,
    role: input.role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: input.verificationStatus ?? "approved",
    partnerType: input.partnerType ?? null,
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

async function seedDocAddedEvent(partnerId: string) {
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "verification_document_added",
    description: `${TEST_TAG} seed doc-add event`,
    actorId: partnerId,
    actorName: null,
    metadata: JSON.stringify({ filename: `${TEST_TAG}.pdf` }),
  });
}

async function ackAs(token: string, partnerId: string, note: string | null) {
  const body = note === null ? {} : { reviewerNote: note };
  const res = await request(app)
    .post(`/api/users/document-updates/${partnerId}/ack`)
    .set("Authorization", `Bearer ${token}`)
    .send(body);
  if (res.status !== 200) {
    throw new Error(
      `ack failed for partner=${partnerId}: ${res.status} ${res.text}`,
    );
  }
  return res.body;
}

async function patchNoteAs(
  token: string,
  partnerId: string,
  body: Record<string, unknown>,
) {
  return request(app)
    .patch(`/api/users/document-updates/${partnerId}/ack`)
    .set("Authorization", `Bearer ${token}`)
    .send(body);
}

async function fetchEditLogsForActor(actorId: string) {
  return db
    .select()
    .from(activityLogsTable)
    .where(
      and(
        eq(activityLogsTable.action, "partner_documents_note_edited"),
        eq(activityLogsTable.actorId, actorId),
      ),
    );
}

let admin: { id: string; email: string; password: string };
let partner: { id: string; email: string; password: string };
let token = "";

beforeAll(async () => {
  admin = await createUser({ role: "super_admin", label: "admin" });
  partner = await createUser({
    role: "field_officer",
    label: "partner",
    partnerType: "shelter",
    verificationStatus: "approved",
  });
  await seedDocAddedEvent(partner.id);
  token = await loginAs(admin.email, admin.password);
});

afterAll(async () => {
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const allTestIds = Array.from(
    new Set([...createdUserIds, ...tagged.map((r) => r.id)]),
  );
  if (allTestIds.length > 0) {
    await db
      .delete(partnerDocumentReviewAcksTable)
      .where(inArray(partnerDocumentReviewAcksTable.adminId, allTestIds));
    await db
      .delete(partnerDocumentReviewAcksTable)
      .where(inArray(partnerDocumentReviewAcksTable.partnerId, allTestIds));
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.actorId, allTestIds));
    await db
      .delete(sessionsTable)
      .where(inArray(sessionsTable.userId, allTestIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
});

beforeEach(async () => {
  // Reset the admin's ack and any prior edit-audit rows so each test starts
  // from a known clean slate.
  await db
    .delete(partnerDocumentReviewAcksTable)
    .where(eq(partnerDocumentReviewAcksTable.adminId, admin.id));
  await db
    .delete(activityLogsTable)
    .where(
      and(
        eq(activityLogsTable.action, "partner_documents_note_edited"),
        eq(activityLogsTable.actorId, admin.id),
      ),
    );
});

describe("Reviewer note edit audit trail", () => {
  it("records a partner_documents_note_edited entry when an existing note is edited to a new value", async () => {
    await ackAs(token, partner.id, "Initial note");

    const [ackRow] = await db
      .select()
      .from(partnerDocumentReviewAcksTable)
      .where(
        and(
          eq(partnerDocumentReviewAcksTable.adminId, admin.id),
          eq(partnerDocumentReviewAcksTable.partnerId, partner.id),
        ),
      );
    expect(ackRow).toBeDefined();

    const patched = await patchNoteAs(token, partner.id, {
      reviewerNote: "Updated note",
    });
    expect(patched.status).toBe(200);

    const logs = await fetchEditLogsForActor(admin.id);
    expect(logs).toHaveLength(1);
    const log = logs[0]!;
    expect(log.action).toBe("partner_documents_note_edited");
    expect(log.actorId).toBe(admin.id);
    const metadata = JSON.parse(log.metadata ?? "{}") as Record<string, unknown>;
    expect(metadata.previousNote).toBe("Initial note");
    expect(metadata.newNote).toBe("Updated note");
    expect(metadata.cleared).toBe(false);
    expect(metadata.ackId).toBe(ackRow!.id);
    expect(metadata.targetUserId).toBe(partner.id);
  });

  it("records cleared:true with newNote:null when the note is cleared via null", async () => {
    await ackAs(token, partner.id, "About to be cleared");

    const cleared = await patchNoteAs(token, partner.id, {
      reviewerNote: null,
    });
    expect(cleared.status).toBe(200);

    const logs = await fetchEditLogsForActor(admin.id);
    expect(logs).toHaveLength(1);
    const metadata = JSON.parse(logs[0]!.metadata ?? "{}") as Record<
      string,
      unknown
    >;
    expect(metadata.previousNote).toBe("About to be cleared");
    expect(metadata.newNote).toBeNull();
    expect(metadata.cleared).toBe(true);
  });

  it("treats whitespace-only edits as a clear and records cleared:true", async () => {
    await ackAs(token, partner.id, "Real note");

    const cleared = await patchNoteAs(token, partner.id, {
      reviewerNote: "   ",
    });
    expect(cleared.status).toBe(200);

    const logs = await fetchEditLogsForActor(admin.id);
    expect(logs).toHaveLength(1);
    const metadata = JSON.parse(logs[0]!.metadata ?? "{}") as Record<
      string,
      unknown
    >;
    expect(metadata.previousNote).toBe("Real note");
    expect(metadata.newNote).toBeNull();
    expect(metadata.cleared).toBe(true);
  });

  it("does NOT write an extra log row when the note is patched to the same value (no-op edit)", async () => {
    await ackAs(token, partner.id, "Same note");

    const noop = await patchNoteAs(token, partner.id, {
      reviewerNote: "Same note",
    });
    expect(noop.status).toBe(200);

    const logs = await fetchEditLogsForActor(admin.id);
    expect(logs).toHaveLength(0);
  });

  it("does NOT write an extra log row when an empty note is cleared again (null -> null no-op)", async () => {
    // Acknowledge with no note at all.
    await ackAs(token, partner.id, null);

    const noop = await patchNoteAs(token, partner.id, {
      reviewerNote: null,
    });
    expect(noop.status).toBe(200);

    const logs = await fetchEditLogsForActor(admin.id);
    expect(logs).toHaveLength(0);
  });

  it("writes one new audit row per distinct edit when the same note is changed multiple times", async () => {
    await ackAs(token, partner.id, "v1");

    const r2 = await patchNoteAs(token, partner.id, { reviewerNote: "v2" });
    expect(r2.status).toBe(200);
    const r3 = await patchNoteAs(token, partner.id, { reviewerNote: "v3" });
    expect(r3.status).toBe(200);
    // No-op in the middle should not create a row.
    const r3b = await patchNoteAs(token, partner.id, { reviewerNote: "v3" });
    expect(r3b.status).toBe(200);

    const logs = await fetchEditLogsForActor(admin.id);
    expect(logs).toHaveLength(2);
    const transitions = logs
      .map((l) => JSON.parse(l.metadata ?? "{}") as Record<string, unknown>)
      .map((m) => `${m.previousNote}->${m.newNote}`)
      .sort();
    expect(transitions).toEqual(["v1->v2", "v2->v3"]);
  });
});
