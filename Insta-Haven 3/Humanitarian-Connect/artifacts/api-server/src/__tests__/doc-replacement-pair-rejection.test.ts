import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  partnerDocumentReplacementRejectionsTable,
} from "@workspace/db";
import { and, eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Task #94: end-to-end coverage for the per-admin "not a replacement"
// (unpair) flow on the doc-updates list. The doc-updates endpoint pairs
// an old removed PDF with a new added PDF heuristically; admins need a
// way to flag that guess as wrong and persist the decision per admin
// across reloads. This file drives the same HTTP endpoints the Users
// page hits, in the same order, to lock in the contract for:
//
//   1. POST /api/users/document-updates/:partnerId/reject-pair → the
//      paired entries split back into recentlyAdded/recentlyRemoved on
//      the actor's view, are flagged with `unpairedByActor`, and the
//      rejection survives a re-fetch.
//   2. The rejection is scoped per admin: a second admin still sees
//      the heuristic's pair on their own view.
//   3. POST is idempotent — re-rejecting the same pair returns 200 and
//      does not create a duplicate row.
//   4. DELETE /api/users/document-updates/:partnerId/reject-pair undoes
//      the decision; the heuristic pairs the entries again on reload.
//   5. Both endpoints validate the event ids belong to the partner and
//      audit-log the action.

const TEST_TAG = `doc-pair-reject-${crypto.randomBytes(4).toString("hex")}`;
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

// Seeds a paired remove+add: same .pdf base name uploaded a second
// later. The heuristic in `pairReplacements` keys off the normalised
// filename, so this is the simplest reproducible "likely replacement"
// configuration.
async function seedReplacementPair(
  partnerId: string,
  baseName: string,
): Promise<{ addedEventId: string; removedEventId: string }> {
  const removedEventId = crypto.randomUUID();
  const addedEventId = crypto.randomUUID();
  const removedAt = new Date();
  const addedAt = new Date(removedAt.getTime() + 1_000);
  await db.insert(activityLogsTable).values({
    id: removedEventId,
    action: "verification_document_removed",
    description: `${TEST_TAG} seed remove ${baseName}`,
    actorId: partnerId,
    actorName: null,
    metadata: JSON.stringify({
      removed: `https://example.test/${baseName}-old.pdf`,
      removedFilename: `${baseName}.pdf`,
    }),
    createdAt: removedAt,
  });
  await db.insert(activityLogsTable).values({
    id: addedEventId,
    action: "verification_document_added",
    description: `${TEST_TAG} seed add ${baseName}`,
    actorId: partnerId,
    actorName: null,
    metadata: JSON.stringify({
      url: `https://example.test/${baseName}-new.pdf`,
      filename: `${baseName}.pdf`,
    }),
    createdAt: addedAt,
  });
  return { addedEventId, removedEventId };
}

interface DocUpdateRow {
  partnerId: string;
  recentlyAdded: Array<{
    eventId: string;
    pairId: string | null;
    unpairedByActor: boolean;
    unpairedFromEventId: string | null;
    unpairedAt: string | null;
  }>;
  recentlyRemoved: Array<{
    eventId: string;
    pairId: string | null;
    unpairedByActor: boolean;
    unpairedFromEventId: string | null;
    unpairedAt: string | null;
  }>;
  replacements: Array<{
    pairId: string;
    added: { eventId: string };
    removed: { eventId: string };
  }>;
}

async function listDocUpdates(token: string): Promise<DocUpdateRow[]> {
  const res = await request(app)
    .get("/api/users/document-updates")
    .query({ includeAcknowledged: "true" })
    .set("Authorization", `Bearer ${token}`);
  if (res.status !== 200) {
    throw new Error(`list failed: ${res.status} ${res.text}`);
  }
  return res.body as DocUpdateRow[];
}

let admin: { id: string; email: string; password: string };
let otherAdmin: { id: string; email: string; password: string };
let partner: { id: string; email: string; password: string };
let token = "";
let otherToken = "";

beforeAll(async () => {
  admin = await createUser({ role: "super_admin", label: "admin" });
  otherAdmin = await createUser({ role: "super_admin", label: "admin2" });
  partner = await createUser({
    role: "field_officer",
    label: "partner",
    partnerType: "shelter_provider",
    verificationStatus: "approved",
  });
  token = await loginAs(admin.email, admin.password);
  otherToken = await loginAs(otherAdmin.email, otherAdmin.password);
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
      .delete(partnerDocumentReplacementRejectionsTable)
      .where(
        inArray(partnerDocumentReplacementRejectionsTable.adminId, allTestIds),
      );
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
  // Wipe any rejection rows for our test admins between scenarios so
  // each test starts with the heuristic free to pair.
  await db
    .delete(partnerDocumentReplacementRejectionsTable)
    .where(
      inArray(partnerDocumentReplacementRejectionsTable.adminId, [
        admin.id,
        otherAdmin.id,
      ]),
    );
  // Drop seeded activity logs for the partner so each test starts
  // from a clean event timeline.
  await db
    .delete(activityLogsTable)
    .where(inArray(activityLogsTable.actorId, [partner.id]));
});

describe("Per-admin replacement-pair rejection (Task #94)", () => {
  it("rejecting a pair splits the entries back into recentlyAdded/recentlyRemoved on the actor's view, flags them with unpairedByActor, and survives a re-fetch", async () => {
    const ids = await seedReplacementPair(partner.id, "registration");

    // Heuristic should pair the two entries by default.
    const before = await listDocUpdates(token);
    const partnerBefore = before.find((d) => d.partnerId === partner.id);
    expect(partnerBefore).toBeDefined();
    expect(partnerBefore?.replacements).toHaveLength(1);
    expect(partnerBefore?.replacements[0]?.added.eventId).toBe(ids.addedEventId);
    expect(partnerBefore?.replacements[0]?.removed.eventId).toBe(
      ids.removedEventId,
    );
    // The two entries are inside `replacements`, but they are also
    // present in recentlyAdded/recentlyRemoved with a pairId set so the
    // UI can cross-reference them.
    expect(
      partnerBefore?.recentlyAdded.find(
        (a) => a.eventId === ids.addedEventId,
      )?.pairId,
    ).toBeTruthy();
    expect(
      partnerBefore?.recentlyAdded.find(
        (a) => a.eventId === ids.addedEventId,
      )?.unpairedByActor,
    ).toBe(false);

    // Admin clicks "Not a replacement".
    const reject = await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: ids.addedEventId,
        removedEventId: ids.removedEventId,
        reason: "Different documents that happened to share a name",
      });
    expect(reject.status).toBe(200);
    expect(reject.body.rejected).toBe(true);
    expect(reject.body.partnerId).toBe(partner.id);
    expect(reject.body.addedEventId).toBe(ids.addedEventId);
    expect(reject.body.removedEventId).toBe(ids.removedEventId);
    expect(reject.body.reason).toBe(
      "Different documents that happened to share a name",
    );
    expect(typeof reject.body.rejectionId).toBe("string");
    expect(typeof reject.body.rejectedAt).toBe("string");

    // After rejection: the pair is gone, both entries appear standalone
    // and are flagged so the UI can show the "undo" affordance.
    const after = await listDocUpdates(token);
    const partnerAfter = after.find((d) => d.partnerId === partner.id);
    expect(partnerAfter?.replacements).toHaveLength(0);
    const addedAfter = partnerAfter?.recentlyAdded.find(
      (a) => a.eventId === ids.addedEventId,
    );
    const removedAfter = partnerAfter?.recentlyRemoved.find(
      (r) => r.eventId === ids.removedEventId,
    );
    expect(addedAfter?.pairId).toBeNull();
    expect(addedAfter?.unpairedByActor).toBe(true);
    expect(addedAfter?.unpairedFromEventId).toBe(ids.removedEventId);
    expect(typeof addedAfter?.unpairedAt).toBe("string");
    expect(removedAfter?.pairId).toBeNull();
    expect(removedAfter?.unpairedByActor).toBe(true);
    expect(removedAfter?.unpairedFromEventId).toBe(ids.addedEventId);

    // The decision must persist across reloads (it is stored in the
    // database, not in-memory).
    const reloaded = await listDocUpdates(token);
    const partnerReloaded = reloaded.find((d) => d.partnerId === partner.id);
    expect(partnerReloaded?.replacements).toHaveLength(0);
    expect(
      partnerReloaded?.recentlyAdded.find(
        (a) => a.eventId === ids.addedEventId,
      )?.unpairedByActor,
    ).toBe(true);

    // Audit-log row recorded with the rejection metadata.
    const auditRows = await db
      .select()
      .from(activityLogsTable)
      .where(
        and(
          eq(activityLogsTable.action, "partner_documents_pair_rejected"),
          eq(activityLogsTable.actorId, admin.id),
        ),
      );
    expect(auditRows.length).toBeGreaterThan(0);
    const audit = auditRows[auditRows.length - 1]!;
    const auditMeta = JSON.parse(audit.metadata ?? "{}") as Record<string, unknown>;
    expect(auditMeta.partnerId).toBe(partner.id);
    expect(auditMeta.addedEventId).toBe(ids.addedEventId);
    expect(auditMeta.removedEventId).toBe(ids.removedEventId);
    expect(auditMeta.reason).toBe(
      "Different documents that happened to share a name",
    );
  });

  it("rejection is scoped per admin — a second admin still sees the heuristic's pair", async () => {
    const ids = await seedReplacementPair(partner.id, "letter-of-intent");
    await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: ids.addedEventId,
        removedEventId: ids.removedEventId,
      })
      .expect(200);

    // Other admin still sees the original pair, with no unpaired flag.
    const otherView = await listDocUpdates(otherToken);
    const otherPartner = otherView.find((d) => d.partnerId === partner.id);
    expect(otherPartner?.replacements).toHaveLength(1);
    expect(
      otherPartner?.recentlyAdded.find(
        (a) => a.eventId === ids.addedEventId,
      )?.unpairedByActor,
    ).toBe(false);

    // Acting admin still sees it as unpaired.
    const ownView = await listDocUpdates(token);
    const ownPartner = ownView.find((d) => d.partnerId === partner.id);
    expect(ownPartner?.replacements).toHaveLength(0);
    expect(
      ownPartner?.recentlyAdded.find(
        (a) => a.eventId === ids.addedEventId,
      )?.unpairedByActor,
    ).toBe(true);
  });

  it("rejecting the same pair twice is idempotent and does not duplicate the rejection row", async () => {
    const ids = await seedReplacementPair(partner.id, "ein-letter");

    const first = await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: ids.addedEventId,
        removedEventId: ids.removedEventId,
      });
    expect(first.status).toBe(200);
    const firstRejectionId = first.body.rejectionId as string;

    const second = await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: ids.addedEventId,
        removedEventId: ids.removedEventId,
        reason: "Updated reason on second click",
      });
    expect(second.status).toBe(200);
    expect(second.body.rejectionId).toBe(firstRejectionId);
    expect(second.body.reason).toBe("Updated reason on second click");

    const rows = await db
      .select()
      .from(partnerDocumentReplacementRejectionsTable)
      .where(
        and(
          eq(partnerDocumentReplacementRejectionsTable.adminId, admin.id),
          eq(
            partnerDocumentReplacementRejectionsTable.addedEventId,
            ids.addedEventId,
          ),
          eq(
            partnerDocumentReplacementRejectionsTable.removedEventId,
            ids.removedEventId,
          ),
        ),
      );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.reason).toBe("Updated reason on second click");
  });

  it("DELETE undoes the decision so the heuristic pairs the entries again on reload, and audit-logs the restore", async () => {
    const ids = await seedReplacementPair(partner.id, "permit");
    await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: ids.addedEventId,
        removedEventId: ids.removedEventId,
      })
      .expect(200);

    // Confirm the unpaired state up front so the round-trip is meaningful.
    const unpaired = await listDocUpdates(token);
    expect(
      unpaired.find((d) => d.partnerId === partner.id)?.replacements,
    ).toHaveLength(0);

    const undo = await request(app)
      .delete(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .query({
        addedEventId: ids.addedEventId,
        removedEventId: ids.removedEventId,
      });
    expect(undo.status).toBe(200);
    expect(undo.body.rejected).toBe(false);
    expect(undo.body.partnerId).toBe(partner.id);

    // Heuristic re-pairs the entries.
    const reloaded = await listDocUpdates(token);
    const partnerReloaded = reloaded.find((d) => d.partnerId === partner.id);
    expect(partnerReloaded?.replacements).toHaveLength(1);
    expect(partnerReloaded?.replacements[0]?.added.eventId).toBe(
      ids.addedEventId,
    );
    expect(
      partnerReloaded?.recentlyAdded.find(
        (a) => a.eventId === ids.addedEventId,
      )?.unpairedByActor,
    ).toBe(false);

    // Rejection row is gone.
    const rows = await db
      .select()
      .from(partnerDocumentReplacementRejectionsTable)
      .where(
        and(
          eq(partnerDocumentReplacementRejectionsTable.adminId, admin.id),
          eq(
            partnerDocumentReplacementRejectionsTable.addedEventId,
            ids.addedEventId,
          ),
        ),
      );
    expect(rows).toHaveLength(0);

    // Audit-log row recorded for the restore.
    const restoreLogs = await db
      .select()
      .from(activityLogsTable)
      .where(
        and(
          eq(activityLogsTable.action, "partner_documents_pair_restored"),
          eq(activityLogsTable.actorId, admin.id),
        ),
      );
    expect(restoreLogs.length).toBeGreaterThan(0);

    // Trying to undo again with no rejection row returns 404 (the UI
    // treats this as "already restored" but we still want a clear
    // server-side signal).
    const undoAgain = await request(app)
      .delete(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .query({
        addedEventId: ids.addedEventId,
        removedEventId: ids.removedEventId,
      });
    expect(undoAgain.status).toBe(404);
  });

  it("rejects event ids that do not belong to the partner with a 404", async () => {
    const ids = await seedReplacementPair(partner.id, "guidelines");
    // Forge an addedEventId from a different actor (the admin's own id —
    // there will be no doc-add log row matching it).
    const bogusAddedId = crypto.randomUUID();

    const res = await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: bogusAddedId,
        removedEventId: ids.removedEventId,
      });
    expect(res.status).toBe(404);
  });

  it("returns 400 when addedEventId or removedEventId is missing", async () => {
    const res = await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({ addedEventId: "" });
    expect(res.status).toBe(400);
  });

  it("repeating a rejection with a new reason refreshes rejectedAt in the response (not the stale prior value)", async () => {
    const ids = await seedReplacementPair(partner.id, "rejection-refresh");
    const first = await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: ids.addedEventId,
        removedEventId: ids.removedEventId,
        reason: "first reason",
      });
    expect(first.status).toBe(200);
    const firstAt = new Date(first.body.rejectedAt as string).getTime();

    // Wait long enough that any timestamp drift would be observable.
    await new Promise((r) => setTimeout(r, 50));

    const refreshed = await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: ids.addedEventId,
        removedEventId: ids.removedEventId,
        reason: "second reason",
      });
    expect(refreshed.status).toBe(200);
    const refreshedAt = new Date(refreshed.body.rejectedAt as string).getTime();
    expect(refreshedAt).toBeGreaterThan(firstAt);
    // Response must mirror what's in the database, not the prior row's
    // stale rejectedAt.
    const rows = await db
      .select()
      .from(partnerDocumentReplacementRejectionsTable)
      .where(
        and(
          eq(partnerDocumentReplacementRejectionsTable.adminId, admin.id),
          eq(
            partnerDocumentReplacementRejectionsTable.addedEventId,
            ids.addedEventId,
          ),
        ),
      );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.rejectedAt.getTime()).toBe(refreshedAt);

    // Repeating the rejection with the *same* reason is a no-op and
    // returns the existing (unchanged) rejectedAt.
    const noop = await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: ids.addedEventId,
        removedEventId: ids.removedEventId,
        reason: "second reason",
      });
    expect(noop.status).toBe(200);
    expect(new Date(noop.body.rejectedAt as string).getTime()).toBe(refreshedAt);
  });

  it("two distinct add events that share a filename are tracked by eventId, so rejecting one pair does not collide with the other", async () => {
    // The heuristic only pairs the most-recent removal with the
    // most-recent addition (per normalised filename), but a partner can
    // realistically rotate the same filename multiple times. The
    // rejection key is eventId (not filename), so unpairing one pair
    // must not hide other entries that happen to share the same name.
    const olderRemovedAt = new Date(Date.now() - 10_000);
    const olderAddedAt = new Date(olderRemovedAt.getTime() + 500);
    const newerRemovedAt = new Date(Date.now() - 2_000);
    const newerAddedAt = new Date(newerRemovedAt.getTime() + 500);

    const olderRemovedId = crypto.randomUUID();
    const olderAddedId = crypto.randomUUID();
    const newerRemovedId = crypto.randomUUID();
    const newerAddedId = crypto.randomUUID();

    // Older churn — fully superseded so the heuristic keeps it out of
    // the "active" pair on its own.
    await db.insert(activityLogsTable).values([
      {
        id: olderRemovedId,
        action: "verification_document_removed",
        description: `${TEST_TAG} dup-name old remove`,
        actorId: partner.id,
        actorName: null,
        metadata: JSON.stringify({
          removed: "https://example.test/license-v1.pdf",
          removedFilename: "license.pdf",
        }),
        createdAt: olderRemovedAt,
      },
      {
        id: olderAddedId,
        action: "verification_document_added",
        description: `${TEST_TAG} dup-name old add`,
        actorId: partner.id,
        actorName: null,
        metadata: JSON.stringify({
          url: "https://example.test/license-v2.pdf",
          filename: "license.pdf",
        }),
        createdAt: olderAddedAt,
      },
      {
        id: newerRemovedId,
        action: "verification_document_removed",
        description: `${TEST_TAG} dup-name new remove`,
        actorId: partner.id,
        actorName: null,
        metadata: JSON.stringify({
          removed: "https://example.test/license-v2.pdf",
          removedFilename: "license.pdf",
        }),
        createdAt: newerRemovedAt,
      },
      {
        id: newerAddedId,
        action: "verification_document_added",
        description: `${TEST_TAG} dup-name new add`,
        actorId: partner.id,
        actorName: null,
        metadata: JSON.stringify({
          url: "https://example.test/license-v3.pdf",
          filename: "license.pdf",
        }),
        createdAt: newerAddedAt,
      },
    ]);

    // Reject only the *newer* pair.
    await request(app)
      .post(`/api/users/document-updates/${partner.id}/reject-pair`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        addedEventId: newerAddedId,
        removedEventId: newerRemovedId,
      })
      .expect(200);

    const view = await listDocUpdates(token);
    const partnerView = view.find((d) => d.partnerId === partner.id);
    expect(partnerView).toBeDefined();

    // The rejected pair's own entries must be unpaired, but only those
    // exact eventIds — not every entry whose filename happens to be
    // "license.pdf".
    const newerAddedRow = partnerView?.recentlyAdded.find(
      (a) => a.eventId === newerAddedId,
    );
    expect(newerAddedRow?.unpairedByActor).toBe(true);
    expect(newerAddedRow?.unpairedFromEventId).toBe(newerRemovedId);

    const newerRemovedRow = partnerView?.recentlyRemoved.find(
      (r) => r.eventId === newerRemovedId,
    );
    expect(newerRemovedRow?.unpairedByActor).toBe(true);
    expect(newerRemovedRow?.unpairedFromEventId).toBe(newerAddedId);

    // The older entries with the same filename must NOT be marked as
    // unpaired-by-actor (they were never part of this rejection).
    const olderAddedRow = partnerView?.recentlyAdded.find(
      (a) => a.eventId === olderAddedId,
    );
    if (olderAddedRow) {
      expect(olderAddedRow.unpairedByActor).toBe(false);
    }
    const olderRemovedRow = partnerView?.recentlyRemoved.find(
      (r) => r.eventId === olderRemovedId,
    );
    if (olderRemovedRow) {
      expect(olderRemovedRow.unpairedByActor).toBe(false);
    }
  });
});
