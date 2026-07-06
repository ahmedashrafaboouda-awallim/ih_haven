import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
} from "@workspace/db";
import { and, eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import {
  ABANDONED_UPLOAD_CLEANUP_ACTION,
  ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
} from "../lib/uploadCleanup.js";

// ---------------------------------------------------------------------------
// End-to-end coverage for GET /api/users/upload-cleanup, the abandoned-upload
// cleanup widget surfaced on the admin Settings page.
//
// The widget exposes source + date-range filters, a "nearestRun" hint that
// powers the empty-state copy, and an emptyViewDigest that aggregates how
// often each filter combination turns up empty over the past 30 days. This
// suite exercises:
//   - filter validation (source / startDate / endDate / limit / offset
//     rejection paths and the auth requirement)
//   - source + date filters narrow seeded abandoned_upload_cleanup rows
//     correctly, and `nearestRun` surfaces the latest matching row when
//     a date filter excludes everything
//   - the empty-view recorder dedupes back-to-back hits from the same actor
//     with the same filter combo within the 1-hour window (avoids inflating
//     the metric on tab focus / refetch)
//   - the emptyViewDigest aggregates recently recorded empty hits and
//     bubbles them up in the GET response so the UI can render the digest
// ---------------------------------------------------------------------------

const TEST_TAG = `upload-cleanup-filter-test-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const seededRunIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createAdmin(label: string) {
  const id = crypto.randomUUID();
  const email = makeEmail(label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Upload Cleanup Filter ${label}`,
    role: "super_admin",
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    partnerType: null,
    verificationStatus: "approved",
    organizationName: null,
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

interface SeedRunInput {
  ranAt: Date;
  source: "scheduled" | "manual";
  actorName?: string;
  scanned?: number;
  deleted?: number;
  // Omit to seed a "legacy" row whose metadata predates the bytesFreed
  // field — exercises the back-compat path in parseRunRow.
  bytesFreed?: number;
}

async function seedRun(input: SeedRunInput): Promise<string> {
  const id = crypto.randomUUID();
  const actorName =
    input.source === "manual"
      ? (input.actorName ?? "Upload Cleanup Manual Actor")
      : "system";
  const scanned = input.scanned ?? 0;
  const deleted = input.deleted ?? 0;
  const metadata: Record<string, unknown> = {
    scanned,
    deleted,
    skippedRecent: 0,
    skippedReferenced: 0,
    errors: 0,
    ranAt: input.ranAt.toISOString(),
    manual: input.source === "manual",
  };
  if (input.bytesFreed !== undefined) {
    metadata.bytesFreed = input.bytesFreed;
  }
  await db.insert(activityLogsTable).values({
    id,
    action: ABANDONED_UPLOAD_CLEANUP_ACTION,
    description: `[${TEST_TAG}] seeded ${input.source} abandoned-upload run`,
    actorId: null,
    actorName,
    metadata: JSON.stringify(metadata),
    createdAt: input.ranAt,
  });
  seededRunIds.push(id);
  return id;
}

const NOW = new Date("2026-04-15T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

// Seeded fixture timeline (timestamps anchored on NOW):
//   t-1d  manual run    (recent, manual)
//   t-3d  scheduled run (recent, scheduled)
//   t-10d scheduled run (older, scheduled)
//   t-40d manual run    (oldest, manual)
const FIXTURE = {
  manualRecent: new Date(NOW.getTime() - 1 * DAY),
  scheduledRecent: new Date(NOW.getTime() - 3 * DAY),
  scheduledOlder: new Date(NOW.getTime() - 10 * DAY),
  manualOldest: new Date(NOW.getTime() - 40 * DAY),
};

let adminToken = "";
let adminId = "";
let secondAdminToken = "";
let secondAdminId = "";

beforeAll(async () => {
  const admin = await createAdmin("primary");
  adminId = admin.id;
  adminToken = await loginAs(admin.email, admin.password);
  const second = await createAdmin("second");
  secondAdminId = second.id;
  secondAdminToken = await loginAs(second.email, second.password);

  await seedRun({
    ranAt: FIXTURE.manualRecent,
    source: "manual",
    actorName: "Upload Cleanup Manual Recent",
    deleted: 3,
    // 5 MiB reclaimed — exercises the typical "row was recorded with the
    // new metric" path.
    bytesFreed: 5 * 1024 * 1024,
  });
  await seedRun({
    ranAt: FIXTURE.scheduledRecent,
    source: "scheduled",
    deleted: 1,
    bytesFreed: 2048,
  });
  await seedRun({
    ranAt: FIXTURE.scheduledOlder,
    source: "scheduled",
    deleted: 0,
    bytesFreed: 0,
  });
  // Intentionally omit bytesFreed on the oldest row to simulate a legacy
  // run recorded before the field existed; parseRunRow should default it
  // to 0 instead of throwing or leaving the field undefined.
  await seedRun({
    ranAt: FIXTURE.manualOldest,
    source: "manual",
    actorName: "Upload Cleanup Manual Oldest",
    deleted: 7,
  });
});

afterAll(async () => {
  if (seededRunIds.length > 0) {
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.id, seededRunIds));
  }
  // Defensive cleanup: any seeded run we missed by id.
  await db
    .delete(activityLogsTable)
    .where(
      and(
        eq(activityLogsTable.action, ABANDONED_UPLOAD_CLEANUP_ACTION),
        like(activityLogsTable.description, `[${TEST_TAG}]%`),
      ),
    );
  if (createdUserIds.length > 0) {
    // Empty-view rows recorded by the route are owned by our admins; clear
    // them so the next test file's digest doesn't see them.
    await db
      .delete(activityLogsTable)
      .where(
        and(
          eq(
            activityLogsTable.action,
            ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
          ),
          inArray(activityLogsTable.actorId, createdUserIds),
        ),
      );
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.actorId, createdUserIds));
    await db
      .delete(sessionsTable)
      .where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
  // Sweep any tagged users that survived (should be none, but be safe).
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const ids = tagged.map((r) => r.id);
  if (ids.length > 0) {
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.actorId, ids));
    await db
      .delete(sessionsTable)
      .where(inArray(sessionsTable.userId, ids));
    await db.delete(usersTable).where(inArray(usersTable.id, ids));
  }
});

interface CleanupRunDto {
  ranAt: string;
  scanned: number;
  deleted: number;
  skippedRecent: number;
  skippedReferenced: number;
  errors: number;
  bytesFreed: number;
  source: "scheduled" | "manual";
  actorName: string | null;
}

interface EmptyViewDigestComboDto {
  source: "scheduled" | "manual" | "all";
  hasDateFilter: boolean;
  count: number;
}

interface EmptyViewDigestBucketDto {
  bucket: "none" | "open" | "le7" | "8to30" | "gt30";
  count: number;
}

interface EmptyViewDigestDto {
  windowDays: number;
  totalEmptyViews: number;
  combos: EmptyViewDigestComboDto[];
  windowBuckets: EmptyViewDigestBucketDto[];
}

interface CleanupResponseDto {
  intervalMs: number;
  lastRun: CleanupRunDto | null;
  recentRuns: CleanupRunDto[];
  recentRunsTotal: number;
  recentRunsLimit: number;
  recentRunsOffset: number;
  recentRunsSource: "all" | "scheduled" | "manual";
  recentRunsStartDate: string | null;
  recentRunsEndDate: string | null;
  nearestRun: CleanupRunDto | null;
  emptyViewDigest: EmptyViewDigestDto;
}

async function fetchCleanup(
  query: Record<string, string | number>,
  token: string = adminToken,
) {
  const res = await request(app)
    .get("/api/users/upload-cleanup")
    .query(query)
    .set("Authorization", `Bearer ${token}`);
  return res;
}

// Restrict assertions about run rows to just the seeded fixtures so unrelated
// rows already in the DB don't make the test flaky.
function seededOnly(runs: CleanupRunDto[]): CleanupRunDto[] {
  const seededTimestamps = new Set(
    Object.values(FIXTURE).map((d) => d.toISOString()),
  );
  return runs.filter((r) => seededTimestamps.has(r.ranAt));
}

// The route fires off recordAbandonedUploadCleanupEmptyView without awaiting
// it, so the audit row may be inserted just after the response returns. Poll
// briefly until at least `expected` rows are visible for `actorId`, or the
// timeout elapses.
async function waitForEmptyViewRowCount(
  actorId: string,
  expected: number,
  timeoutMs = 2000,
): Promise<number> {
  const start = Date.now();
  let count = 0;
  while (Date.now() - start < timeoutMs) {
    const rows = await db
      .select({ id: activityLogsTable.id })
      .from(activityLogsTable)
      .where(
        and(
          eq(
            activityLogsTable.action,
            ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
          ),
          eq(activityLogsTable.actorId, actorId),
        ),
      );
    count = rows.length;
    if (count >= expected) return count;
    await new Promise((r) => setTimeout(r, 25));
  }
  return count;
}

async function deleteEmptyViewRowsForActor(actorId: string): Promise<void> {
  await db
    .delete(activityLogsTable)
    .where(
      and(
        eq(
          activityLogsTable.action,
          ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
        ),
        eq(activityLogsTable.actorId, actorId),
      ),
    );
}

describe("GET /api/users/upload-cleanup filter validation", () => {
  it("requires authentication", async () => {
    const res = await request(app).get("/api/users/upload-cleanup");
    expect(res.status).toBe(401);
  });

  it("rejects invalid source with 400", async () => {
    const res = await fetchCleanup({ source: "bogus" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("rejects malformed startDate with 400", async () => {
    const res = await fetchCleanup({ source: "all", startDate: "not-a-date" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("rejects malformed endDate with 400", async () => {
    const res = await fetchCleanup({ source: "all", endDate: "still-not-a-date" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("rejects startDate > endDate with 400", async () => {
    const start = new Date(NOW.getTime() - 1 * DAY).toISOString();
    const end = new Date(NOW.getTime() - 5 * DAY).toISOString();
    const res = await fetchCleanup({
      source: "all",
      startDate: start,
      endDate: end,
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("rejects out-of-range limit with 400", async () => {
    const res = await fetchCleanup({ limit: 999 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("rejects negative offset with 400", async () => {
    const res = await fetchCleanup({ offset: -1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });
});

describe("GET /api/users/upload-cleanup source + date filtering", () => {
  it("returns all seeded runs when source=all and no date range is set", async () => {
    const res = await fetchCleanup({ source: "all", limit: 50 });
    expect(res.status).toBe(200);
    const body = res.body as CleanupResponseDto;
    expect(body.recentRunsSource).toBe("all");
    const seeded = seededOnly(body.recentRuns);
    const isos = seeded.map((r) => r.ranAt).sort();
    expect(isos).toEqual(
      [
        FIXTURE.manualRecent,
        FIXTURE.scheduledRecent,
        FIXTURE.scheduledOlder,
        FIXTURE.manualOldest,
      ]
        .map((d) => d.toISOString())
        .sort(),
    );
    // Sanity: rows are returned newest-first overall.
    for (let i = 1; i < body.recentRuns.length; i++) {
      expect(
        new Date(body.recentRuns[i - 1]!.ranAt).getTime() >=
          new Date(body.recentRuns[i]!.ranAt).getTime(),
      ).toBe(true);
    }
    // No date filter → no nearestRun hint.
    expect(body.nearestRun).toBeNull();
  });

  it("source=manual returns only manual seeded runs", async () => {
    const res = await fetchCleanup({ source: "manual", limit: 50 });
    expect(res.status).toBe(200);
    const body = res.body as CleanupResponseDto;
    expect(body.recentRunsSource).toBe("manual");
    const seeded = seededOnly(body.recentRuns);
    expect(seeded.every((r) => r.source === "manual")).toBe(true);
    const isos = seeded.map((r) => r.ranAt).sort();
    expect(isos).toEqual(
      [FIXTURE.manualRecent, FIXTURE.manualOldest]
        .map((d) => d.toISOString())
        .sort(),
    );
  });

  it("surfaces bytesFreed from metadata and defaults legacy rows to 0", async () => {
    const res = await fetchCleanup({ source: "all", limit: 50 });
    expect(res.status).toBe(200);
    const body = res.body as CleanupResponseDto;
    const seeded = seededOnly(body.recentRuns);
    // Look up each fixture row by its seeded timestamp so the assertion
    // doesn't depend on table ordering.
    const byTime = new Map(seeded.map((r) => [r.ranAt, r]));
    const recentManual = byTime.get(FIXTURE.manualRecent.toISOString());
    expect(recentManual).toBeDefined();
    expect(recentManual!.bytesFreed).toBe(5 * 1024 * 1024);
    const recentScheduled = byTime.get(FIXTURE.scheduledRecent.toISOString());
    expect(recentScheduled).toBeDefined();
    expect(recentScheduled!.bytesFreed).toBe(2048);
    // Run that genuinely deleted nothing should report 0 reclaimed bytes.
    const olderScheduled = byTime.get(FIXTURE.scheduledOlder.toISOString());
    expect(olderScheduled).toBeDefined();
    expect(olderScheduled!.bytesFreed).toBe(0);
    // Legacy row (metadata predates bytesFreed) must default to 0 rather
    // than leaving the field undefined or NaN.
    const legacyManual = byTime.get(FIXTURE.manualOldest.toISOString());
    expect(legacyManual).toBeDefined();
    expect(legacyManual!.bytesFreed).toBe(0);
    expect(typeof legacyManual!.bytesFreed).toBe("number");
  });

  it("source=scheduled returns only scheduled seeded runs", async () => {
    const res = await fetchCleanup({ source: "scheduled", limit: 50 });
    expect(res.status).toBe(200);
    const body = res.body as CleanupResponseDto;
    expect(body.recentRunsSource).toBe("scheduled");
    const seeded = seededOnly(body.recentRuns);
    expect(seeded.every((r) => r.source === "scheduled")).toBe(true);
    const isos = seeded.map((r) => r.ranAt).sort();
    expect(isos).toEqual(
      [FIXTURE.scheduledRecent, FIXTURE.scheduledOlder]
        .map((d) => d.toISOString())
        .sort(),
    );
  });

  it("startDate + endDate narrow seeded rows to the chosen window", async () => {
    // Window covers scheduledRecent (t-3d) and scheduledOlder (t-10d) but
    // excludes manualRecent (t-1d) and manualOldest (t-40d).
    const start = new Date(NOW.getTime() - 12 * DAY).toISOString();
    const end = new Date(NOW.getTime() - 2 * DAY).toISOString();
    const res = await fetchCleanup({
      source: "all",
      startDate: start,
      endDate: end,
      limit: 50,
    });
    expect(res.status).toBe(200);
    const body = res.body as CleanupResponseDto;
    expect(body.recentRunsStartDate).toBe(start);
    expect(body.recentRunsEndDate).toBe(end);
    const seeded = seededOnly(body.recentRuns);
    const isos = seeded.map((r) => r.ranAt).sort();
    expect(isos).toEqual(
      [FIXTURE.scheduledRecent, FIXTURE.scheduledOlder]
        .map((d) => d.toISOString())
        .sort(),
    );
  });

  it("returns nearestRun matching the source filter when source=manual narrows to zero", async () => {
    // Window t-8d..t-4d contains no manual seeded run (manualRecent is t-1d,
    // manualOldest is t-40d). nearestRun should surface a manual row whose
    // timestamp is at least as recent as our seeded manualRecent fixture.
    const start = new Date(NOW.getTime() - 8 * DAY).toISOString();
    const end = new Date(NOW.getTime() - 4 * DAY).toISOString();
    const res = await fetchCleanup({
      source: "manual",
      startDate: start,
      endDate: end,
      limit: 50,
    });
    expect(res.status).toBe(200);
    const body = res.body as CleanupResponseDto;
    expect(seededOnly(body.recentRuns)).toEqual([]);
    if (body.recentRunsTotal === 0) {
      expect(body.nearestRun).not.toBeNull();
      expect(body.nearestRun!.source).toBe("manual");
      expect(
        new Date(body.nearestRun!.ranAt).getTime() >=
          FIXTURE.manualRecent.getTime(),
      ).toBe(true);
    }
  });

  it("omits nearestRun when no date filter is set", async () => {
    // The nearestRun branch only fires when the filtered window is empty
    // *and* a date filter is set. source=manual alone matches our seeded
    // rows, so we expect nearestRun to be null.
    const res = await fetchCleanup({ source: "manual", limit: 50 });
    expect(res.status).toBe(200);
    const body = res.body as CleanupResponseDto;
    expect(body.nearestRun).toBeNull();
  });
});

describe("GET /api/users/upload-cleanup empty-view recording dedupe", () => {
  it("dedupes back-to-back hits from the same actor with the same filter combo", async () => {
    // Use a future window that matches no rows so the route enters the
    // empty-view branch deterministically.
    const start = new Date(NOW.getTime() + 365 * DAY).toISOString();
    const end = new Date(NOW.getTime() + 400 * DAY).toISOString();

    await deleteEmptyViewRowsForActor(adminId);

    const first = await fetchCleanup({
      source: "all",
      startDate: start,
      endDate: end,
      limit: 50,
    });
    expect(first.status).toBe(200);
    expect((first.body as CleanupResponseDto).recentRunsTotal).toBe(0);
    const afterFirst = await waitForEmptyViewRowCount(adminId, 1);
    expect(afterFirst).toBe(1);

    // Hit the same combo again → dedupe should keep the row count at 1.
    const second = await fetchCleanup({
      source: "all",
      startDate: start,
      endDate: end,
      limit: 50,
    });
    expect(second.status).toBe(200);
    // Give the fire-and-forget recorder a chance to finish (it shouldn't
    // insert, but we still need to wait long enough to know).
    await new Promise((r) => setTimeout(r, 200));
    const afterSecond = await waitForEmptyViewRowCount(adminId, 2, 250);
    expect(afterSecond).toBe(1);

    // A different filter combo for the same actor *should* record a new row.
    const third = await fetchCleanup({
      source: "manual",
      startDate: start,
      endDate: end,
      limit: 50,
    });
    expect(third.status).toBe(200);
    const afterThird = await waitForEmptyViewRowCount(adminId, 2);
    expect(afterThird).toBe(2);

    // A different actor hitting the same combo as the first call should
    // record their own row (dedupe is per actor).
    await deleteEmptyViewRowsForActor(secondAdminId);
    const fourth = await fetchCleanup(
      {
        source: "all",
        startDate: start,
        endDate: end,
        limit: 50,
      },
      secondAdminToken,
    );
    expect(fourth.status).toBe(200);
    const secondActorRows = await waitForEmptyViewRowCount(secondAdminId, 1);
    expect(secondActorRows).toBe(1);
  });
});

describe("GET /api/users/upload-cleanup empty-view digest aggregation", () => {
  it("aggregates recently recorded empty-view hits into emptyViewDigest", async () => {
    // Reset both admins' empty-view rows and any stragglers so the digest
    // counts the rows we are about to record below.
    await db
      .delete(activityLogsTable)
      .where(
        eq(
          activityLogsTable.action,
          ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
        ),
      );

    // Trigger three distinct empty hits across the two admins so dedupe
    // doesn't merge them: (admin, source=all, future window),
    // (admin, source=manual, future window), (secondAdmin, source=all,
    // future window).
    const start = new Date(NOW.getTime() + 200 * DAY).toISOString();
    const end = new Date(NOW.getTime() + 230 * DAY).toISOString();

    const r1 = await fetchCleanup({
      source: "all",
      startDate: start,
      endDate: end,
      limit: 50,
    });
    expect(r1.status).toBe(200);
    expect((r1.body as CleanupResponseDto).recentRunsTotal).toBe(0);
    await waitForEmptyViewRowCount(adminId, 1);

    const r2 = await fetchCleanup({
      source: "manual",
      startDate: start,
      endDate: end,
      limit: 50,
    });
    expect(r2.status).toBe(200);
    await waitForEmptyViewRowCount(adminId, 2);

    const r3 = await fetchCleanup(
      {
        source: "all",
        startDate: start,
        endDate: end,
        limit: 50,
      },
      secondAdminToken,
    );
    expect(r3.status).toBe(200);
    await waitForEmptyViewRowCount(secondAdminId, 1);

    // Issue any non-empty filter request to fetch the digest. We expect
    // the digest to surface the three rows we just recorded.
    const res = await fetchCleanup({ source: "all", limit: 50 });
    expect(res.status).toBe(200);
    const body = res.body as CleanupResponseDto;
    expect(body.emptyViewDigest).toBeDefined();
    expect(body.emptyViewDigest.windowDays).toBe(30);
    expect(body.emptyViewDigest.totalEmptyViews).toBe(3);

    // Combos: (source=all, hasDateFilter=true) → count 2 from r1 + r3,
    // (source=manual, hasDateFilter=true) → count 1 from r2.
    const comboFor = (source: string, hasDateFilter: boolean) =>
      body.emptyViewDigest.combos.find(
        (c) => c.source === source && c.hasDateFilter === hasDateFilter,
      );
    expect(comboFor("all", true)?.count).toBe(2);
    expect(comboFor("manual", true)?.count).toBe(1);

    // Window buckets: all three hits used a 30-day window which falls into
    // the "8to30" bucket. No "none", "open", "le7", or "gt30" entries.
    const bucketFor = (b: string) =>
      body.emptyViewDigest.windowBuckets.find((w) => w.bucket === b);
    expect(bucketFor("8to30")?.count).toBe(3);
    expect(bucketFor("none")).toBeUndefined();
    expect(bucketFor("open")).toBeUndefined();
    expect(bucketFor("le7")).toBeUndefined();
    expect(bucketFor("gt30")).toBeUndefined();

    // The bucket counts should sum to the total.
    const bucketTotal = body.emptyViewDigest.windowBuckets.reduce(
      (acc, b) => acc + b.count,
      0,
    );
    expect(bucketTotal).toBe(body.emptyViewDigest.totalEmptyViews);
  });
});
