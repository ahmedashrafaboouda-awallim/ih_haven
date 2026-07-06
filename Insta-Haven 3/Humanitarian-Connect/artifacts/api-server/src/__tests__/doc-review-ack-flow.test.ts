import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  partnerDocumentReviewAcksTable,
} from "@workspace/db";
import { inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Task #139: end-to-end coverage for the doc-review acknowledge flow that
// the admin Users → "Doc Updates" tab now drives without a hide-acknowledged
// toggle. The UI:
//   1. Shows a partner row + a tab badge count of unacknowledged partners.
//   2. Lets the admin acknowledge with a reviewer note; the row stays in
//      the list (it must not be hidden), now carrying the Reviewed badge,
//      the reviewer note, and the Reviewed/Edited timestamps inline.
//   3. Lets the admin edit and clear the reviewer note inline without
//      leaving the tab; the row stays acknowledged across both operations
//      and the badge count stays at 0.
// The UI reads the unacked count from GET /api/users/document-updates
// (default `includeAcknowledged=false`) and the visible row list from the
// same endpoint with `includeAcknowledged=true`. This file drives those
// HTTP endpoints in the same order the UI does to lock in the contract
// the new no-toggle layout depends on.

const TEST_TAG = `doc-review-ack-flow-${crypto.randomBytes(4).toString("hex")}`;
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

interface PeerReviewRow {
  adminId: string;
  adminName: string;
  adminIsActive: boolean;
  acknowledgedAt: string;
  reviewerNote: string | null;
  isCurrent?: boolean;
}

interface DocUpdateRow {
  partnerId: string;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  reviewerNote: string | null;
  reviewerNoteUpdatedAt: string | null;
  recentlyAddedCount: number;
  recentlyRemovedCount: number;
  peerAcks?: PeerReviewRow[];
  recentPeerReviews?: PeerReviewRow[];
}

async function listDocUpdates(
  token: string,
  opts: { includeAcknowledged: boolean },
): Promise<DocUpdateRow[]> {
  const res = await request(app)
    .get("/api/users/document-updates")
    .query({ includeAcknowledged: opts.includeAcknowledged ? "true" : "false" })
    .set("Authorization", `Bearer ${token}`);
  if (res.status !== 200) {
    throw new Error(`list failed: ${res.status} ${res.text}`);
  }
  return res.body as DocUpdateRow[];
}

let admin: { id: string; email: string; password: string };
let peerAdmin: { id: string; email: string; password: string };
let partner: { id: string; email: string; password: string };
let token = "";
let peerToken = "";

beforeAll(async () => {
  admin = await createUser({ role: "super_admin", label: "admin" });
  peerAdmin = await createUser({ role: "super_admin", label: "peer-admin" });
  partner = await createUser({
    role: "field_officer",
    label: "partner",
    partnerType: "shelter_provider",
    verificationStatus: "approved",
  });
  await seedDocAddedEvent(partner.id);
  token = await loginAs(admin.email, admin.password);
  peerToken = await loginAs(peerAdmin.email, peerAdmin.password);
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
  // Reset both admins' acks so each scenario starts from "unacknowledged".
  await db
    .delete(partnerDocumentReviewAcksTable)
    .where(
      inArray(partnerDocumentReviewAcksTable.adminId, [admin.id, peerAdmin.id]),
    );
});

describe("Doc-review acknowledge flow (Doc Updates tab, no toggle)", () => {
  it("acknowledging with a note keeps the partner row visible inline with the Reviewed badge data, and drops the unacked tab badge to 0", async () => {
    // Step 1: tab opens with includeAcknowledged=false to drive the badge.
    // The seeded partner is unacked, so it should be present and counted.
    const unackedBefore = await listDocUpdates(token, {
      includeAcknowledged: false,
    });
    const partnerUnackedBefore = unackedBefore.find(
      (d) => d.partnerId === partner.id,
    );
    expect(partnerUnackedBefore).toBeDefined();
    expect(partnerUnackedBefore?.acknowledged).toBe(false);
    expect(partnerUnackedBefore?.reviewerNote).toBeNull();
    expect(partnerUnackedBefore?.recentlyAddedCount).toBeGreaterThanOrEqual(1);

    // Step 2: same tab also requests includeAcknowledged=true to render the
    // visible row list. The partner shows up once, still unacknowledged.
    const visibleBefore = await listDocUpdates(token, {
      includeAcknowledged: true,
    });
    const visiblePartnerBefore = visibleBefore.find(
      (d) => d.partnerId === partner.id,
    );
    expect(visiblePartnerBefore?.acknowledged).toBe(false);

    // Step 3: admin clicks Acknowledge, fills the reviewer note, confirms.
    const ackRes = await request(app)
      .post(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reviewerNote: "Looks correct on first review" });
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.acknowledged).toBe(true);
    expect(ackRes.body.reviewerNote).toBe("Looks correct on first review");
    expect(typeof ackRes.body.acknowledgedAt).toBe("string");
    // First-time acknowledgement: edited-at is null until the note is changed.
    expect(ackRes.body.reviewerNoteUpdatedAt).toBeNull();

    // Step 4: the row must STAY VISIBLE in the list (the new no-toggle UI
    // requirement). It now carries Reviewed=true, the note text, and the
    // Reviewed-at timestamp the row renders inline.
    const visibleAfter = await listDocUpdates(token, {
      includeAcknowledged: true,
    });
    const visiblePartnerAfter = visibleAfter.find(
      (d) => d.partnerId === partner.id,
    );
    expect(visiblePartnerAfter).toBeDefined();
    expect(visiblePartnerAfter?.acknowledged).toBe(true);
    expect(visiblePartnerAfter?.reviewerNote).toBe(
      "Looks correct on first review",
    );
    expect(typeof visiblePartnerAfter?.acknowledgedAt).toBe("string");
    expect(visiblePartnerAfter?.acknowledgedAt).not.toBeNull();

    // Step 5: the unacked-only list (which feeds the tab badge count) no
    // longer contains this partner, so the tab badge falls to 0.
    const unackedAfter = await listDocUpdates(token, {
      includeAcknowledged: false,
    });
    expect(
      unackedAfter.find((d) => d.partnerId === partner.id),
    ).toBeUndefined();
  });

  it("editing the reviewer note inline updates the visible row and stamps an edited-at timestamp without un-acknowledging", async () => {
    // Establish the "already acknowledged with a note" state.
    const ackRes = await request(app)
      .post(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reviewerNote: "First pass note" });
    expect(ackRes.status).toBe(200);
    const originalAcknowledgedAt = ackRes.body.acknowledgedAt as string;
    expect(ackRes.body.reviewerNoteUpdatedAt).toBeNull();

    // Inline edit via the PATCH endpoint the Edit button calls.
    const editRes = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reviewerNote: "Second pass: confirmed with partner" });
    expect(editRes.status).toBe(200);
    expect(editRes.body.acknowledged).toBe(true);
    expect(editRes.body.reviewerNote).toBe(
      "Second pass: confirmed with partner",
    );
    // Acknowledgement timestamp must NOT move when only the note changes.
    expect(editRes.body.acknowledgedAt).toBe(originalAcknowledgedAt);

    // Row stays in the visible list with the new note + an edited-at stamp
    // (the GET endpoint is what the inline "Edited at" line reads from).
    const visible = await listDocUpdates(token, { includeAcknowledged: true });
    const row = visible.find((d) => d.partnerId === partner.id);
    expect(row?.acknowledged).toBe(true);
    expect(row?.reviewerNote).toBe("Second pass: confirmed with partner");
    expect(row?.acknowledgedAt).toBe(originalAcknowledgedAt);
    expect(typeof row?.reviewerNoteUpdatedAt).toBe("string");
    expect(row?.reviewerNoteUpdatedAt).not.toBeNull();

    // The tab badge count must stay at 0 after an inline edit.
    const unacked = await listDocUpdates(token, { includeAcknowledged: false });
    expect(unacked.find((d) => d.partnerId === partner.id)).toBeUndefined();
  });

  it("clearing the reviewer note inline removes the note but leaves the row acknowledged and visible", async () => {
    await request(app)
      .post(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reviewerNote: "to be cleared" })
      .expect(200);

    const cleared = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reviewerNote: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.acknowledged).toBe(true);
    expect(cleared.body.reviewerNote).toBeNull();

    // Row stays in the visible list, still acknowledged, with no note.
    const visible = await listDocUpdates(token, { includeAcknowledged: true });
    const row = visible.find((d) => d.partnerId === partner.id);
    expect(row).toBeDefined();
    expect(row?.acknowledged).toBe(true);
    expect(row?.reviewerNote).toBeNull();

    // Badge count for the tab must remain at 0 after clearing the note.
    const unacked = await listDocUpdates(token, { includeAcknowledged: false });
    expect(unacked.find((d) => d.partnerId === partner.id)).toBeUndefined();
  });

  it("surfaces a peer's recent acknowledgement on the row (Task #252) and keeps it visible — marked stale — after a newer doc upload", async () => {
    // A peer admin reviews the partner first. The calling admin (who
    // wasn't connected at the time and so missed the live toast) should
    // still see the peer's name and timestamp on the partner row.
    const peerAck = await request(app)
      .post(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${peerToken}`)
      .send({ reviewerNote: "Peer first pass" });
    expect(peerAck.status).toBe(200);
    const peerAckedAt = peerAck.body.acknowledgedAt as string;
    expect(typeof peerAckedAt).toBe("string");

    const visible = await listDocUpdates(token, { includeAcknowledged: true });
    const row = visible.find((d) => d.partnerId === partner.id);
    expect(row).toBeDefined();
    // Both `peerAcks` (current-only) and `recentPeerReviews` (broader
    // history) must surface the peer because the peer's ack is still in
    // sync with the latest update at this point.
    const recent = row?.recentPeerReviews ?? [];
    const currentPeer = row?.peerAcks ?? [];
    expect(recent.length).toBeGreaterThanOrEqual(1);
    const recentEntry = recent.find((p) => p.adminId === peerAdmin.id);
    expect(recentEntry).toBeDefined();
    expect(recentEntry?.adminName).toBe("Test peer-admin");
    expect(recentEntry?.acknowledgedAt).toBe(peerAckedAt);
    expect(recentEntry?.isCurrent).toBe(true);
    expect(currentPeer.find((p) => p.adminId === peerAdmin.id)).toBeDefined();
    // The calling admin (who has no ack) must NOT appear in either list
    // — these surface peers, not the actor.
    expect(recent.find((p) => p.adminId === admin.id)).toBeUndefined();

    // The partner uploads another doc AFTER the peer's ack. The peer's
    // ack is now stale (acknowledgedThrough < latestUpdateAt), so they
    // drop out of `peerAcks` — but `recentPeerReviews` MUST still
    // surface them with `isCurrent: false`, which is the whole point of
    // Task #252: admins who weren't connected when the peer reviewed
    // need to see who already looked, even after a newer upload.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await seedDocAddedEvent(partner.id);

    const visibleAfter = await listDocUpdates(token, {
      includeAcknowledged: true,
    });
    const rowAfter = visibleAfter.find((d) => d.partnerId === partner.id);
    expect(rowAfter).toBeDefined();
    const recentAfter = rowAfter?.recentPeerReviews ?? [];
    const currentPeerAfter = rowAfter?.peerAcks ?? [];
    const recentEntryAfter = recentAfter.find(
      (p) => p.adminId === peerAdmin.id,
    );
    expect(recentEntryAfter).toBeDefined();
    expect(recentEntryAfter?.acknowledgedAt).toBe(peerAckedAt);
    expect(recentEntryAfter?.isCurrent).toBe(false);
    expect(
      currentPeerAfter.find((p) => p.adminId === peerAdmin.id),
    ).toBeUndefined();
  });

  it("orders recentPeerReviews newest-acknowledgement-first so the row's 'Last reviewed by' line picks the most recent peer", async () => {
    // Seed a third peer admin so the ordering check has two peer rows.
    const secondPeer = await createUser({
      role: "super_admin",
      label: "peer-admin-2",
    });

    // Write the two acks DIRECTLY with explicit `acknowledgedAt`
    // timestamps so the ordering assertion is deterministic — going
    // through POST /ack would have us racing two `defaultNow()` writes
    // a few ms apart and could flake on a loaded CI runner.
    const olderAt = new Date(Date.now() - 60_000);
    const newerAt = new Date(Date.now() - 5_000);
    await db.insert(partnerDocumentReviewAcksTable).values({
      id: crypto.randomUUID(),
      adminId: peerAdmin.id,
      partnerId: partner.id,
      acknowledgedAt: olderAt,
      acknowledgedThrough: olderAt,
      reviewerNote: null,
      reviewerNoteUpdatedAt: null,
    });
    await db.insert(partnerDocumentReviewAcksTable).values({
      id: crypto.randomUUID(),
      adminId: secondPeer.id,
      partnerId: partner.id,
      acknowledgedAt: newerAt,
      acknowledgedThrough: newerAt,
      reviewerNote: null,
      reviewerNoteUpdatedAt: null,
    });

    const visible = await listDocUpdates(token, { includeAcknowledged: true });
    const row = visible.find((d) => d.partnerId === partner.id);
    const recent = row?.recentPeerReviews ?? [];
    expect(recent.length).toBeGreaterThanOrEqual(2);
    // Newest ack first → second peer is on top.
    expect(recent[0]?.adminId).toBe(secondPeer.id);
    expect(recent[0]?.acknowledgedAt).toBe(newerAt.toISOString());
    const peerIdx = recent.findIndex((p) => p.adminId === peerAdmin.id);
    const secondIdx = recent.findIndex((p) => p.adminId === secondPeer.id);
    expect(secondIdx).toBeLessThan(peerIdx);
  });
});
