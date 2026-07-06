import { afterEach, beforeEach, describe, expect, it } from "vitest";
import crypto from "crypto";
import { db, usersTable, activityLogsTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import {
  recordAbandonedUploadCleanupEmptyView,
  getAbandonedUploadCleanupEmptyViewDigest,
  ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
} from "../lib/uploadCleanup.js";
import { hashPassword } from "../lib/auth.js";

// ---------------------------------------------------------------------------
// Coverage for the date-window bucketing added to the empty-view digest. We
// drive `recordAbandonedUploadCleanupEmptyView` with several different date
// filter combinations and assert that `getAbandonedUploadCleanupEmptyViewDigest`
// returns the right per-bucket counts so admins can tell whether short or wide
// windows produce most empty hits.
// ---------------------------------------------------------------------------

const TEST_TAG = `upload-cleanup-empty-buckets-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

async function makeAdmin(label: string) {
  const id = crypto.randomUUID();
  const email = `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
  await db.insert(usersTable).values({
    id,
    email,
    name: `Empty Bucket Admin ${label}`,
    role: "super_admin",
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword("Password123!"),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    partnerType: null,
    verificationStatus: "approved",
    organizationName: null,
  });
  createdUserIds.push(id);
  return { id, name: `Empty Bucket Admin ${label}` };
}

beforeEach(async () => {
  // Clear out any previous empty-view rows so the digest only sees the rows
  // this test inserts. The cap-pruning logic plus the global digest window
  // would otherwise let unrelated rows from earlier tests leak in.
  await db
    .delete(activityLogsTable)
    .where(
      eq(activityLogsTable.action, ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION),
    );
});

afterEach(async () => {
  await db
    .delete(activityLogsTable)
    .where(
      eq(activityLogsTable.action, ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION),
    );
  if (createdUserIds.length > 0) {
    await db
      .delete(usersTable)
      .where(inArray(usersTable.id, createdUserIds.splice(0)));
  }
});

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

describe("getAbandonedUploadCleanupEmptyViewDigest window buckets", () => {
  it("buckets empty hits by date-window length and includes none/open buckets", async () => {
    // Use distinct admins so the per-actor dedupe window doesn't merge
    // back-to-back inserts for the same source+date combo.
    const a = await makeAdmin("a");
    const b = await makeAdmin("b");
    const c = await makeAdmin("c");
    const d = await makeAdmin("d");
    const e = await makeAdmin("e");
    const f = await makeAdmin("f");
    const g = await makeAdmin("g");

    // none: no date filter at all.
    await recordAbandonedUploadCleanupEmptyView({
      actor: a,
      filters: { source: "all" },
    });
    // open: only one bound set.
    await recordAbandonedUploadCleanupEmptyView({
      actor: b,
      filters: { source: "all", startDate: daysAgo(5) },
    });
    // le7: 3-day window.
    await recordAbandonedUploadCleanupEmptyView({
      actor: c,
      filters: {
        source: "all",
        startDate: daysAgo(3),
        endDate: daysAgo(0),
      },
    });
    // le7: another 7-day window so the bucket has count=2.
    await recordAbandonedUploadCleanupEmptyView({
      actor: d,
      filters: {
        source: "manual",
        startDate: daysAgo(7),
        endDate: daysAgo(0),
      },
    });
    // 8to30: 14-day window.
    await recordAbandonedUploadCleanupEmptyView({
      actor: e,
      filters: {
        source: "scheduled",
        startDate: daysAgo(14),
        endDate: daysAgo(0),
      },
    });
    // gt30: 60-day window.
    await recordAbandonedUploadCleanupEmptyView({
      actor: f,
      filters: {
        source: "all",
        startDate: daysAgo(60),
        endDate: daysAgo(0),
      },
    });
    // gt30: another wide window for a second hit.
    await recordAbandonedUploadCleanupEmptyView({
      actor: g,
      filters: {
        source: "all",
        startDate: daysAgo(90),
        endDate: daysAgo(0),
      },
    });

    const digest = await getAbandonedUploadCleanupEmptyViewDigest(30);

    expect(digest.totalEmptyViews).toBe(7);
    const byBucket: Record<string, number> = {};
    for (const entry of digest.windowBuckets) {
      byBucket[entry.bucket] = entry.count;
    }
    expect(byBucket.none).toBe(1);
    expect(byBucket.open).toBe(1);
    expect(byBucket.le7).toBe(2);
    expect(byBucket["8to30"]).toBe(1);
    expect(byBucket.gt30).toBe(2);

    // The buckets array should only contain buckets we actually saw and the
    // counts should sum to the total.
    const total = digest.windowBuckets.reduce((acc, b) => acc + b.count, 0);
    expect(total).toBe(digest.totalEmptyViews);
  });

  it("derives the bucket from startDate/endDate when an older row has no persisted windowDays", async () => {
    // Simulate a legacy row written before windowDays was added by inserting
    // the activity log directly with metadata that omits windowDays. The
    // digest should still bucket it correctly via the startDate/endDate
    // fallback in safeParseEmptyViewMetadata.
    const admin = await makeAdmin("legacy");
    const start = daysAgo(10);
    const end = daysAgo(0);
    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
      description: `${admin.name} legacy row`,
      actorId: admin.id,
      actorName: admin.name,
      metadata: JSON.stringify({
        source: "all",
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        hasDateFilter: true,
        // intentionally no windowDays field
      }),
      createdAt: new Date(),
    });

    const digest = await getAbandonedUploadCleanupEmptyViewDigest(30);
    expect(digest.totalEmptyViews).toBe(1);
    const bucket = digest.windowBuckets.find((b) => b.count === 1);
    expect(bucket?.bucket).toBe("8to30");
  });
});
