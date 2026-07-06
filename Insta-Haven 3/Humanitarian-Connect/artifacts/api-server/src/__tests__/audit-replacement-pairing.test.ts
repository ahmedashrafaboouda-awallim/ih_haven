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
import { db, usersTable, sessionsTable, activityLogsTable } from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Coverage for the renewal-pairing fields the audit log endpoint
// (`GET /api/audit`) now exposes for verification_document_added /
// verification_document_removed entries. The pairing reuses the same helper
// the dashboard widget does (see `lib/documentReplacementPairing.ts`); this
// suite confirms the endpoint:
//
//   1. Marks both rows of a renewal with a shared `replacementPairId` and
//      points each row at the other via `replacementCounterpartRowId`.
//   2. Sets `replacementDirection` to `"replaces"` on the added row and
//      `"replacedBy"` on the removed row, so the UI can label the link.
//   3. Leaves unpaired add/remove rows alone (all replacement* fields null).
//   4. Does NOT pair add/remove rows that belong to different partners,
//      even when their timestamps would otherwise match.

const TEST_TAG = `audit-replacement-pairing-${crypto
  .randomBytes(4)
  .toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  role: "super_admin" | "field_officer";
  label: string;
  partnerType?: string;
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
    verificationStatus: "approved",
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

async function seedDocAdded(
  partnerId: string,
  filename: string,
  url: string,
  createdAt: Date,
): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(activityLogsTable).values({
    id,
    action: "verification_document_added",
    description: `${TEST_TAG} added`,
    actorId: partnerId,
    actorName: null,
    metadata: JSON.stringify({ targetUserId: partnerId, filename, url }),
    createdAt,
  });
  return id;
}

async function seedDocRemoved(
  partnerId: string,
  filename: string,
  url: string,
  createdAt: Date,
): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(activityLogsTable).values({
    id,
    action: "verification_document_removed",
    description: `${TEST_TAG} removed`,
    actorId: partnerId,
    actorName: null,
    metadata: JSON.stringify({
      targetUserId: partnerId,
      removed: url,
      removedFilename: filename,
    }),
    createdAt,
  });
  return id;
}

interface AuditRow {
  id: string;
  action: string;
  replacementPairId: string | null;
  replacementReason: "filename" | "extension" | null;
  replacementDirection: "replaces" | "replacedBy" | null;
  replacementCounterpartRowId: string | null;
  replacementCounterpartFilename: string | null;
  replacementCounterpartCreatedAt: string | null;
}

async function fetchAuditRowsForActor(
  token: string,
  actorId: string,
): Promise<AuditRow[]> {
  const res = await request(app)
    .get(`/api/audit?userId=${actorId}&limit=200`)
    .set("Authorization", `Bearer ${token}`);
  if (res.status !== 200) {
    throw new Error(`Audit fetch failed: ${res.status} ${res.text}`);
  }
  return res.body.rows as AuditRow[];
}

let admin: { id: string; email: string; password: string };
let partnerA: { id: string; email: string; password: string };
let partnerB: { id: string; email: string; password: string };
let token = "";

beforeAll(async () => {
  admin = await createUser({ role: "super_admin", label: "admin" });
  partnerA = await createUser({
    role: "field_officer",
    label: "partner-a",
    partnerType: "shelter",
  });
  partnerB = await createUser({
    role: "field_officer",
    label: "partner-b",
    partnerType: "shelter",
  });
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
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.actorId, allTestIds));
    await db
      .delete(sessionsTable)
      .where(inArray(sessionsTable.userId, allTestIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
});

beforeEach(async () => {
  // Clear any seeded doc events for the two partners between tests so each
  // assertion runs from a known state.
  await db
    .delete(activityLogsTable)
    .where(
      inArray(activityLogsTable.actorId, [partnerA.id, partnerB.id]),
    );
});

describe("Audit log renewal pairing (GET /api/audit)", () => {
  it("links the added and removed rows of a same-filename renewal with a shared pairId and direction", async () => {
    const removedAt = new Date(Date.now() - 30 * 60 * 1000); // 30 min ago
    const addedAt = new Date(Date.now() - 25 * 60 * 1000);
    const removedRowId = await seedDocRemoved(
      partnerA.id,
      "permit-2024.pdf",
      "/objects/perm-old.pdf",
      removedAt,
    );
    const addedRowId = await seedDocAdded(
      partnerA.id,
      "permit-2025.pdf",
      "/objects/perm-new.pdf",
      addedAt,
    );

    const rows = await fetchAuditRowsForActor(token, partnerA.id);
    const added = rows.find((r) => r.id === addedRowId);
    const removed = rows.find((r) => r.id === removedRowId);
    expect(added).toBeDefined();
    expect(removed).toBeDefined();

    expect(added!.replacementPairId).toBeTruthy();
    expect(added!.replacementPairId).toBe(removed!.replacementPairId);
    expect(added!.replacementReason).toBe("filename");
    expect(removed!.replacementReason).toBe("filename");
    expect(added!.replacementDirection).toBe("replaces");
    expect(removed!.replacementDirection).toBe("replacedBy");
    expect(added!.replacementCounterpartRowId).toBe(removedRowId);
    expect(removed!.replacementCounterpartRowId).toBe(addedRowId);
    expect(added!.replacementCounterpartFilename).toBe("permit-2024.pdf");
    expect(removed!.replacementCounterpartFilename).toBe("permit-2025.pdf");
  });

  it("leaves rows alone when there is nothing to pair them with", async () => {
    const addedAt = new Date(Date.now() - 5 * 60 * 1000);
    const addedRowId = await seedDocAdded(
      partnerA.id,
      "brand-new-license.pdf",
      "/objects/brand-new.pdf",
      addedAt,
    );

    const rows = await fetchAuditRowsForActor(token, partnerA.id);
    const added = rows.find((r) => r.id === addedRowId);
    expect(added).toBeDefined();
    expect(added!.replacementPairId).toBeNull();
    expect(added!.replacementDirection).toBeNull();
    expect(added!.replacementCounterpartRowId).toBeNull();
  });

  it("never pairs add/remove rows belonging to different partners", async () => {
    const removedAt = new Date(Date.now() - 30 * 60 * 1000);
    const addedAt = new Date(Date.now() - 25 * 60 * 1000);
    // Same filename, similar timestamps — but different partners. The
    // endpoint must not cross-link them.
    const removedRowId = await seedDocRemoved(
      partnerA.id,
      "shared-name.pdf",
      "/objects/a-old.pdf",
      removedAt,
    );
    const addedRowId = await seedDocAdded(
      partnerB.id,
      "shared-name.pdf",
      "/objects/b-new.pdf",
      addedAt,
    );

    const rowsA = await fetchAuditRowsForActor(token, partnerA.id);
    const rowsB = await fetchAuditRowsForActor(token, partnerB.id);
    const removed = rowsA.find((r) => r.id === removedRowId);
    const added = rowsB.find((r) => r.id === addedRowId);
    expect(removed).toBeDefined();
    expect(added).toBeDefined();
    expect(removed!.replacementPairId).toBeNull();
    expect(removed!.replacementDirection).toBeNull();
    expect(added!.replacementPairId).toBeNull();
    expect(added!.replacementDirection).toBeNull();
  });

  it("falls back to extension matching when filenames differ but the events are close in time", async () => {
    const removedAt = new Date(Date.now() - 60 * 60 * 1000); // 1 hour ago
    const addedAt = new Date(Date.now() - 55 * 60 * 1000); // 5 min later
    const removedRowId = await seedDocRemoved(
      partnerA.id,
      "old-scan-9482.pdf",
      "/objects/x.pdf",
      removedAt,
    );
    const addedRowId = await seedDocAdded(
      partnerA.id,
      "fresh-upload.pdf",
      "/objects/y.pdf",
      addedAt,
    );

    const rows = await fetchAuditRowsForActor(token, partnerA.id);
    const added = rows.find((r) => r.id === addedRowId);
    const removed = rows.find((r) => r.id === removedRowId);
    expect(added).toBeDefined();
    expect(removed).toBeDefined();
    expect(added!.replacementReason).toBe("extension");
    expect(removed!.replacementReason).toBe("extension");
    expect(added!.replacementPairId).toBe(removed!.replacementPairId);
    expect(added!.replacementCounterpartRowId).toBe(removedRowId);
  });
});
