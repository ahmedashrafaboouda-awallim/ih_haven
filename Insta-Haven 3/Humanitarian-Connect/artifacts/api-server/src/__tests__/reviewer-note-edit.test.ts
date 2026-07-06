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

// E2E coverage for the inline reviewer-note edit/clear flow added alongside
// the doc-updates list. The tests drive the public HTTP endpoints end-to-end
// so they exercise auth, validation, the PATCH endpoint that backs the
// inline edit/clear controls, and the GET endpoint that the list reads back
// from for both the editor and their peers.

const TEST_TAG = `reviewer-note-edit-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  role: "super_admin" | "org_admin" | "field_officer";
  label: string;
  isActive?: boolean;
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
    isActive: input.isActive ?? true,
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

async function getDocUpdates(token: string) {
  const res = await request(app)
    .get("/api/users/document-updates")
    .query({ includeAcknowledged: "true" })
    .set("Authorization", `Bearer ${token}`);
  if (res.status !== 200) {
    throw new Error(`list failed: ${res.status} ${res.text}`);
  }
  return res.body as Array<{
    partnerId: string;
    acknowledged: boolean;
    acknowledgedAt: string | null;
    reviewerNote: string | null;
    peerAcks?: Array<{
      adminId: string;
      adminName: string;
      reviewerNote: string | null;
    }>;
  }>;
}

let adminA: { id: string; email: string; password: string };
let adminB: { id: string; email: string; password: string };
let adminC: { id: string; email: string; password: string };
let partner: { id: string; email: string; password: string };
let tokenA = "";
let tokenB = "";
let tokenC = "";

beforeAll(async () => {
  adminA = await createUser({ role: "super_admin", label: "admin-a" });
  adminB = await createUser({ role: "super_admin", label: "admin-b" });
  adminC = await createUser({ role: "super_admin", label: "admin-c" });
  partner = await createUser({
    role: "field_officer",
    label: "partner",
    partnerType: "shelter",
    verificationStatus: "approved",
  });
  await seedDocAddedEvent(partner.id);

  tokenA = await loginAs(adminA.email, adminA.password);
  tokenB = await loginAs(adminB.email, adminB.password);
  tokenC = await loginAs(adminC.email, adminC.password);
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
  // Reset both admins' acks before every test so tests are independent.
  await db
    .delete(partnerDocumentReviewAcksTable)
    .where(
      inArray(partnerDocumentReviewAcksTable.adminId, [
        adminA.id,
        adminB.id,
        adminC.id,
      ]),
    );
});

describe("Edit reviewer note (PATCH /api/users/document-updates/:partnerId/ack)", () => {
  it("an admin who acknowledged a partner with a note can edit that note inline and the new text is shown back to them", async () => {
    // Original ack with a starter note.
    await ackAs(tokenA, partner.id, "Initial note from admin A");

    const before = await getDocUpdates(tokenA);
    const ownBefore = before.find((d) => d.partnerId === partner.id);
    expect(ownBefore?.reviewerNote).toBe("Initial note from admin A");

    // Edit inline.
    const patched = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "Updated note after re-review" });
    expect(patched.status).toBe(200);
    expect(patched.body.reviewerNote).toBe("Updated note after re-review");
    expect(patched.body.partnerId).toBe(partner.id);
    expect(patched.body.acknowledged).toBe(true);
    // Ack timestamps must NOT change when only the note is being edited.
    expect(patched.body.acknowledgedAt).toBe(ownBefore?.acknowledgedAt);

    const after = await getDocUpdates(tokenA);
    const ownAfter = after.find((d) => d.partnerId === partner.id);
    expect(ownAfter?.reviewerNote).toBe("Updated note after re-review");
    expect(ownAfter?.acknowledged).toBe(true);
  });

  it("trims surrounding whitespace on edits", async () => {
    await ackAs(tokenA, partner.id, "first");
    const patched = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "   spaced  out   " });
    expect(patched.status).toBe(200);
    expect(patched.body.reviewerNote).toBe("spaced  out");
  });
});

describe("Clear reviewer note (PATCH ... { reviewerNote: null | '' })", () => {
  it("clearing the note removes it from both the editor's own row and from the peer ack list seen by other admins", async () => {
    // Both admins ack with notes so admin B will see admin A as a peer ack.
    await ackAs(tokenA, partner.id, "Admin A original note");
    await ackAs(tokenB, partner.id, "Admin B own note");

    // Sanity: B sees A as a peer ack, with the original note.
    const beforeForB = await getDocUpdates(tokenB);
    const rowForB = beforeForB.find((d) => d.partnerId === partner.id);
    expect(rowForB?.reviewerNote).toBe("Admin B own note");
    const peerEntry = rowForB?.peerAcks?.find((p) => p.adminId === adminA.id);
    expect(peerEntry).toBeDefined();
    expect(peerEntry?.reviewerNote).toBe("Admin A original note");

    // Admin A clears their note (using null).
    const cleared = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.reviewerNote).toBeNull();

    // Editor's own row no longer carries a note.
    const afterForA = await getDocUpdates(tokenA);
    const rowForA = afterForA.find((d) => d.partnerId === partner.id);
    expect(rowForA?.acknowledged).toBe(true);
    expect(rowForA?.reviewerNote).toBeNull();

    // Peer ack list seen by admin B no longer carries that note for admin A.
    const afterForB = await getDocUpdates(tokenB);
    const rowForBAfter = afterForB.find((d) => d.partnerId === partner.id);
    const peerAfter = rowForBAfter?.peerAcks?.find(
      (p) => p.adminId === adminA.id,
    );
    expect(peerAfter).toBeDefined();
    expect(peerAfter?.reviewerNote).toBeNull();
  });

  it("treats an empty/whitespace string the same as null", async () => {
    await ackAs(tokenA, partner.id, "to be cleared");
    const cleared = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "   " });
    expect(cleared.status).toBe(200);
    expect(cleared.body.reviewerNote).toBeNull();
  });
});

describe("Edit/clear authorisation (admin must have their own ack)", () => {
  it("an admin who has not acknowledged a partner cannot edit or clear a peer's note via PATCH (returns 404)", async () => {
    // Admin A is the only one who has acked; admin C has no ack on file.
    await ackAs(tokenA, partner.id, "Admin A note that admin C must not be able to touch");

    // Admin C tries to overwrite the note.
    const overwriteAttempt = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenC}`)
      .send({ reviewerNote: "Sneaky overwrite from admin C" });
    expect(overwriteAttempt.status).toBe(404);

    // Admin C tries to clear it.
    const clearAttempt = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenC}`)
      .send({ reviewerNote: null });
    expect(clearAttempt.status).toBe(404);

    // Admin A's note is untouched, and visible to admin C as a peer note.
    const listForC = await getDocUpdates(tokenC);
    const rowForC = listForC.find((d) => d.partnerId === partner.id);
    const peer = rowForC?.peerAcks?.find((p) => p.adminId === adminA.id);
    expect(peer?.reviewerNote).toBe(
      "Admin A note that admin C must not be able to touch",
    );
  });

  it("rejects unauthenticated PATCH requests", async () => {
    await ackAs(tokenA, partner.id, "anything");
    const res = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .send({ reviewerNote: "no auth" });
    expect([401, 403]).toContain(res.status);
  });

  it("rejects malformed PATCH bodies (missing field, wrong type, too long)", async () => {
    await ackAs(tokenA, partner.id, "anything");

    const missing = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({});
    expect(missing.status).toBe(400);

    const wrongType = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: 123 });
    expect(wrongType.status).toBe(400);

    const tooLong = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "x".repeat(2001) });
    expect(tooLong.status).toBe(400);
  });
});

// Coverage for the reviewer-note edit history timeline:
//   - the `partner_documents_note_edited` activity-log entries that are
//     appended on POST/PATCH whenever a reviewer note actually changes, and
//   - the GET /document-updates/:partnerId/note-history endpoint that reads
//     them back newest-first, scoped to one partner.

async function getNoteEditLogs(adminId: string, partnerId: string) {
  const rows = await db
    .select()
    .from(activityLogsTable)
    .where(
      and(
        eq(activityLogsTable.action, "partner_documents_note_edited"),
        eq(activityLogsTable.actorId, adminId),
      ),
    );
  return rows
    .map((r) => ({
      ...r,
      meta: r.metadata
        ? (JSON.parse(r.metadata) as Record<string, unknown>)
        : null,
    }))
    .filter((r) => r.meta?.partnerId === partnerId);
}

async function getAckLogs(adminId: string, partnerId: string) {
  const rows = await db
    .select()
    .from(activityLogsTable)
    .where(
      and(
        eq(activityLogsTable.action, "partner_documents_acknowledged"),
        eq(activityLogsTable.actorId, adminId),
      ),
    );
  return rows
    .map((r) => ({
      ...r,
      meta: r.metadata
        ? (JSON.parse(r.metadata) as Record<string, unknown>)
        : null,
    }))
    .filter((r) => r.meta?.partnerId === partnerId);
}

async function clearLogs(adminId: string, partnerId: string) {
  const all = await db
    .select()
    .from(activityLogsTable)
    .where(eq(activityLogsTable.actorId, adminId));
  const targeted = all.filter((r) => {
    if (!r.metadata) return false;
    try {
      const m = JSON.parse(r.metadata) as { partnerId?: unknown };
      return m.partnerId === partnerId;
    } catch {
      return false;
    }
  });
  if (targeted.length > 0) {
    await db
      .delete(activityLogsTable)
      .where(
        inArray(
          activityLogsTable.id,
          targeted.map((r) => r.id),
        ),
      );
  }
}

describe("Reviewer-note edit history (activity log entries)", () => {
  beforeEach(async () => {
    await clearLogs(adminA.id, partner.id);
    await clearLogs(adminB.id, partner.id);
    await clearLogs(adminC.id, partner.id);
  });

  it("PATCH that edits an existing note appends a single note-edit log with changeType=edited and correct previousNote/newNote", async () => {
    await ackAs(tokenA, partner.id, "First note");
    // Drop the ack-log entry so we can isolate note-edit entries below.
    await clearLogs(adminA.id, partner.id);

    const patched = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "Second note" });
    expect(patched.status).toBe(200);

    const logs = await getNoteEditLogs(adminA.id, partner.id);
    expect(logs).toHaveLength(1);
    const meta = logs[0].meta!;
    expect(meta.changeType).toBe("edited");
    expect(meta.previousNote).toBe("First note");
    expect(meta.newNote).toBe("Second note");
    expect(meta.partnerId).toBe(partner.id);
  });

  it("PATCH that adds a note onto an empty ack uses changeType=added", async () => {
    await ackAs(tokenA, partner.id, null);
    await clearLogs(adminA.id, partner.id);

    const patched = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "Now adding a note" });
    expect(patched.status).toBe(200);

    const logs = await getNoteEditLogs(adminA.id, partner.id);
    expect(logs).toHaveLength(1);
    expect(logs[0].meta!.changeType).toBe("added");
    expect(logs[0].meta!.previousNote).toBeNull();
    expect(logs[0].meta!.newNote).toBe("Now adding a note");
  });

  it("PATCH that clears a note uses changeType=cleared", async () => {
    await ackAs(tokenA, partner.id, "Note to be cleared");
    await clearLogs(adminA.id, partner.id);

    const patched = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: null });
    expect(patched.status).toBe(200);

    const logs = await getNoteEditLogs(adminA.id, partner.id);
    expect(logs).toHaveLength(1);
    expect(logs[0].meta!.changeType).toBe("cleared");
    expect(logs[0].meta!.previousNote).toBe("Note to be cleared");
    expect(logs[0].meta!.newNote).toBeNull();
  });

  it("PATCH that doesn't actually change the note does not append any note-edit log", async () => {
    await ackAs(tokenA, partner.id, "Same note");
    await clearLogs(adminA.id, partner.id);

    const patched = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "Same note" });
    expect(patched.status).toBe(200);

    const logs = await getNoteEditLogs(adminA.id, partner.id);
    expect(logs).toHaveLength(0);
  });

  it("POST that only changes the reviewer note (no new ack-through) appends a single note-edit log and no extra ack log", async () => {
    // Initial ack — produces one ack log.
    await ackAs(tokenA, partner.id, "Initial via POST");
    await clearLogs(adminA.id, partner.id);

    // POST again with just a different note. No new doc-added event has
    // occurred, so this is a note change without a re-ack.
    await ackAs(tokenA, partner.id, "Updated via second POST");

    const noteLogs = await getNoteEditLogs(adminA.id, partner.id);
    expect(noteLogs).toHaveLength(1);
    expect(noteLogs[0].meta!.changeType).toBe("edited");
    expect(noteLogs[0].meta!.previousNote).toBe("Initial via POST");
    expect(noteLogs[0].meta!.newNote).toBe("Updated via second POST");

    const ackLogs = await getAckLogs(adminA.id, partner.id);
    expect(ackLogs).toHaveLength(0);
  });

  it("POST re-ack with a new note logs a single ack entry and no note-edit entry (no double-logging)", async () => {
    await ackAs(tokenA, partner.id, "Original note");
    await clearLogs(adminA.id, partner.id);

    // Seed a brand new doc-added event so the next POST is a real re-ack.
    await seedDocAddedEvent(partner.id);

    await ackAs(tokenA, partner.id, "Re-ack with brand new note");

    const ackLogs = await getAckLogs(adminA.id, partner.id);
    expect(ackLogs).toHaveLength(1);
    expect(ackLogs[0].meta!.reviewerNote).toBe("Re-ack with brand new note");

    const noteLogs = await getNoteEditLogs(adminA.id, partner.id);
    expect(noteLogs).toHaveLength(0);
  });
});

describe("GET /api/users/document-updates/:partnerId/note-history", () => {
  beforeEach(async () => {
    await clearLogs(adminA.id, partner.id);
    await clearLogs(adminB.id, partner.id);
    await clearLogs(adminC.id, partner.id);
  });

  it("returns note-edit entries newest-first, scoped to the requested partner", async () => {
    await ackAs(tokenA, partner.id, "first");
    await clearLogs(adminA.id, partner.id);

    // Three note edits in order: edit, edit, clear.
    await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "second" });
    await new Promise((r) => setTimeout(r, 5));
    await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "third" });
    await new Promise((r) => setTimeout(r, 5));
    await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: null });

    const res = await request(app)
      .get(`/api/users/document-updates/${partner.id}/note-history`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    const entries = res.body as Array<{
      partnerId: string;
      previousNote: string | null;
      newNote: string | null;
      changeType: string;
      createdAt: string;
    }>;
    expect(entries).toHaveLength(3);

    // All scoped to the partner.
    for (const e of entries) expect(e.partnerId).toBe(partner.id);

    // Newest first.
    const times = entries.map((e) => new Date(e.createdAt).getTime());
    for (let i = 1; i < times.length; i++) {
      expect(times[i - 1]).toBeGreaterThanOrEqual(times[i]);
    }

    // Most recent change is the clear, then third, then second.
    expect(entries[0].changeType).toBe("cleared");
    expect(entries[0].previousNote).toBe("third");
    expect(entries[0].newNote).toBeNull();
    expect(entries[1].changeType).toBe("edited");
    expect(entries[1].previousNote).toBe("second");
    expect(entries[1].newNote).toBe("third");
    expect(entries[2].changeType).toBe("edited");
    expect(entries[2].previousNote).toBe("first");
    expect(entries[2].newNote).toBe("second");
  });

  it("does not include note-edit entries from other partners", async () => {
    // Create a second partner and produce a note-edit entry for them.
    const otherPartner = await createUser({
      role: "field_officer",
      label: "other-partner",
      partnerType: "shelter",
      verificationStatus: "approved",
    });
    await seedDocAddedEvent(otherPartner.id);
    await ackAs(tokenA, otherPartner.id, "other p note 1");
    await request(app)
      .patch(`/api/users/document-updates/${otherPartner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "other p note 2" });

    // And a note-edit on the main partner.
    await ackAs(tokenA, partner.id, "main p note 1");
    await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ reviewerNote: "main p note 2" });

    const res = await request(app)
      .get(`/api/users/document-updates/${partner.id}/note-history`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    const entries = res.body as Array<{
      partnerId: string;
      newNote: string | null;
    }>;
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries) {
      expect(e.partnerId).toBe(partner.id);
      expect(e.newNote).not.toBe("other p note 2");
    }
  });

  it("returns an empty list for a partner with no note edits", async () => {
    await ackAs(tokenA, partner.id, "ack but no edits yet");
    const res = await request(app)
      .get(`/api/users/document-updates/${partner.id}/note-history`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).get(
      `/api/users/document-updates/${partner.id}/note-history`,
    );
    expect([401, 403]).toContain(res.status);
  });
});
