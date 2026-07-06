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
} from "@workspace/db";
import { inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Integration coverage for the renewal-pairing fields the dashboard
// widget endpoint (`GET /api/users/document-updates`) builds on top of
// the `pairReplacements` heuristic. Sister suites cover:
//
//   * `document-replacement-pairing.unit.test.ts` — the pure heuristic
//     (filename normalisation, extension fallback, time windows, the
//     "each added entry pairs at most once" rule).
//   * `audit-replacement-pairing.test.ts` — the same heuristic surfaced
//     via `GET /api/audit`.
//   * `doc-replacement-pair-rejection.test.ts` — the per-admin
//     "not a replacement" override flow.
//
// This file specifically locks in the contract for the document-updates
// endpoint's pair-related response fields:
//
//   1. A same-filename renewal produces a `replacements` entry, both
//      sides reference each other via the same pairId, and both sides'
//      pairId on `recentlyAdded`/`recentlyRemoved` matches it.
//   2. The extension-only fallback surfaces with `reason: "extension"`.
//   3. Unpaired add/remove entries keep `pairId: null`.
//   4. Two independent pairs in the same partner row each get a
//      distinct `pairId`, with no cross-talk.

const TEST_TAG = `doc-updates-pair-${crypto.randomBytes(4).toString("hex")}`;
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
    metadata: JSON.stringify({ filename, url }),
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
      removed: url,
      removedFilename: filename,
    }),
    createdAt,
  });
  return id;
}

interface DocUpdateRow {
  partnerId: string;
  recentlyAdded: Array<{
    eventId: string;
    url: string | null;
    filename: string | null;
    addedAt: string;
    pairId: string | null;
  }>;
  recentlyRemoved: Array<{
    eventId: string;
    url: string | null;
    filename: string | null;
    removedAt: string;
    pairId: string | null;
  }>;
  replacements: Array<{
    pairId: string;
    reason: "filename" | "extension";
    added: { eventId: string; filename: string | null };
    removed: { eventId: string; filename: string | null };
  }>;
}

async function fetchDocUpdates(
  token: string,
  partnerId: string,
): Promise<DocUpdateRow | undefined> {
  const res = await request(app)
    .get("/api/users/document-updates")
    .query({ includeAcknowledged: "true" })
    .set("Authorization", `Bearer ${token}`);
  if (res.status !== 200) {
    throw new Error(`document-updates fetch failed: ${res.status} ${res.text}`);
  }
  const rows = res.body as DocUpdateRow[];
  return rows.find((r) => r.partnerId === partnerId);
}

let admin: { id: string; email: string; password: string };
let partner: { id: string; email: string; password: string };
let token = "";

beforeAll(async () => {
  admin = await createUser({ role: "super_admin", label: "admin" });
  partner = await createUser({
    role: "field_officer",
    label: "partner",
    partnerType: "shelter_provider",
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
  // Each test seeds its own activity log rows for the partner; clear
  // anything left over from the previous test so assertions about the
  // size of `replacements` / `recentlyAdded` / `recentlyRemoved` are
  // stable.
  await db
    .delete(activityLogsTable)
    .where(inArray(activityLogsTable.actorId, [partner.id]));
});

describe("GET /api/users/document-updates — replacements / pairId fields", () => {
  it("returns a same-filename renewal with matching pairIds across replacements, recentlyAdded and recentlyRemoved", async () => {
    const removedAt = new Date(Date.now() - 30 * 60 * 1000);
    const addedAt = new Date(Date.now() - 25 * 60 * 1000);
    const removedRowId = await seedDocRemoved(
      partner.id,
      "permit-2024.pdf",
      "https://example.test/perm-old.pdf",
      removedAt,
    );
    const addedRowId = await seedDocAdded(
      partner.id,
      "permit-2025.pdf",
      "https://example.test/perm-new.pdf",
      addedAt,
    );

    const row = await fetchDocUpdates(token, partner.id);
    expect(row).toBeDefined();
    expect(row!.replacements).toHaveLength(1);

    const pair = row!.replacements[0]!;
    expect(pair.reason).toBe("filename");
    expect(pair.added.eventId).toBe(addedRowId);
    expect(pair.removed.eventId).toBe(removedRowId);
    expect(pair.added.filename).toBe("permit-2025.pdf");
    expect(pair.removed.filename).toBe("permit-2024.pdf");
    expect(pair.pairId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );

    const addedRow = row!.recentlyAdded.find((a) => a.eventId === addedRowId);
    const removedRow = row!.recentlyRemoved.find(
      (r) => r.eventId === removedRowId,
    );
    expect(addedRow).toBeDefined();
    expect(removedRow).toBeDefined();
    expect(addedRow!.pairId).toBe(pair.pairId);
    expect(removedRow!.pairId).toBe(pair.pairId);
  });

  it("surfaces an extension-fallback pair with reason=\"extension\"", async () => {
    // Different stems but identical .pdf extension within the 2-hour
    // window — the heuristic falls back to extension matching.
    const removedAt = new Date(Date.now() - 60 * 60 * 1000);
    const addedAt = new Date(Date.now() - 55 * 60 * 1000);
    const removedRowId = await seedDocRemoved(
      partner.id,
      "old-scan-9482.pdf",
      "https://example.test/x.pdf",
      removedAt,
    );
    const addedRowId = await seedDocAdded(
      partner.id,
      "fresh-upload.pdf",
      "https://example.test/y.pdf",
      addedAt,
    );

    const row = await fetchDocUpdates(token, partner.id);
    expect(row).toBeDefined();
    expect(row!.replacements).toHaveLength(1);
    const pair = row!.replacements[0]!;
    expect(pair.reason).toBe("extension");
    expect(pair.added.eventId).toBe(addedRowId);
    expect(pair.removed.eventId).toBe(removedRowId);

    const addedRow = row!.recentlyAdded.find((a) => a.eventId === addedRowId);
    const removedRow = row!.recentlyRemoved.find(
      (r) => r.eventId === removedRowId,
    );
    expect(addedRow!.pairId).toBe(pair.pairId);
    expect(removedRow!.pairId).toBe(pair.pairId);
  });

  it("leaves unrelated add/remove entries with pairId=null and absent from replacements", async () => {
    // Brand-new add, no matching removal; standalone removal of a
    // totally different doc with a different extension.
    const addedRowId = await seedDocAdded(
      partner.id,
      "brand-new-license.pdf",
      "https://example.test/brand-new.pdf",
      new Date(Date.now() - 5 * 60 * 1000),
    );
    const removedRowId = await seedDocRemoved(
      partner.id,
      "old-photo.png",
      "https://example.test/old-photo.png",
      new Date(Date.now() - 6 * 60 * 60 * 1000),
    );

    const row = await fetchDocUpdates(token, partner.id);
    expect(row).toBeDefined();
    expect(row!.replacements).toEqual([]);

    const addedRow = row!.recentlyAdded.find((a) => a.eventId === addedRowId);
    const removedRow = row!.recentlyRemoved.find(
      (r) => r.eventId === removedRowId,
    );
    expect(addedRow).toBeDefined();
    expect(removedRow).toBeDefined();
    expect(addedRow!.pairId).toBeNull();
    expect(removedRow!.pairId).toBeNull();
  });

  it("issues a distinct pairId per pair and does not cross-link two independent renewals on the same partner", async () => {
    // Two completely independent renewals (different stems) for the
    // same partner. Both should pair on filename and each should get
    // its own UUID — no shared pairId, no cross-pairing.
    const t = Date.now();
    const removedAId = await seedDocRemoved(
      partner.id,
      "permit-2024.pdf",
      "https://example.test/permit-old.pdf",
      new Date(t - 60 * 60 * 1000),
    );
    const addedAId = await seedDocAdded(
      partner.id,
      "permit-2025.pdf",
      "https://example.test/permit-new.pdf",
      new Date(t - 55 * 60 * 1000),
    );
    const removedBId = await seedDocRemoved(
      partner.id,
      "license-2024.pdf",
      "https://example.test/license-old.pdf",
      new Date(t - 30 * 60 * 1000),
    );
    const addedBId = await seedDocAdded(
      partner.id,
      "license-2025.pdf",
      "https://example.test/license-new.pdf",
      new Date(t - 25 * 60 * 1000),
    );

    const row = await fetchDocUpdates(token, partner.id);
    expect(row).toBeDefined();
    expect(row!.replacements).toHaveLength(2);

    const pairForA = row!.replacements.find(
      (p) => p.added.eventId === addedAId,
    );
    const pairForB = row!.replacements.find(
      (p) => p.added.eventId === addedBId,
    );
    expect(pairForA).toBeDefined();
    expect(pairForB).toBeDefined();
    expect(pairForA!.removed.eventId).toBe(removedAId);
    expect(pairForB!.removed.eventId).toBe(removedBId);
    expect(pairForA!.pairId).not.toBe(pairForB!.pairId);

    const addedA = row!.recentlyAdded.find((a) => a.eventId === addedAId);
    const removedA = row!.recentlyRemoved.find((r) => r.eventId === removedAId);
    const addedB = row!.recentlyAdded.find((a) => a.eventId === addedBId);
    const removedB = row!.recentlyRemoved.find((r) => r.eventId === removedBId);
    expect(addedA!.pairId).toBe(pairForA!.pairId);
    expect(removedA!.pairId).toBe(pairForA!.pairId);
    expect(addedB!.pairId).toBe(pairForB!.pairId);
    expect(removedB!.pairId).toBe(pairForB!.pairId);
  });
});
