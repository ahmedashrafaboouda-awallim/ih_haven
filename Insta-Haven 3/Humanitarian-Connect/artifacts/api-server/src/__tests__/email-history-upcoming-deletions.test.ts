import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import { db, emailDeliveriesTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import {
  countEmailHistoryNearingRetentionCutoff,
  getEmailHistoryUpcomingDailyBreakdown,
} from "../lib/notifications.js";

// We seed a controlled set of email_deliveries rows and compute deltas
// against pre-seed baselines so unrelated rows already in the dev DB don't
// make the assertions flaky.

const TEST_TAG = `upcoming-test-${crypto.randomBytes(4).toString("hex")}`;
const NOW = new Date("2026-04-15T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const seededIds: string[] = [];

async function seedDelivery(lastAttemptAt: Date): Promise<void> {
  const id = crypto.randomUUID();
  await db.insert(emailDeliveriesTable).values({
    id,
    targetUserId: `${TEST_TAG}-user`,
    kind: "registration_approved",
    recipientEmail: `${TEST_TAG}@test.local`,
    subject: `[${TEST_TAG}] seeded`,
    language: "en",
    status: "sent",
    attempts: 1,
    lastError: null,
    lastErrorStatus: null,
    lastAttemptAt,
  });
  seededIds.push(id);
}

interface Baselines {
  withinZero: number;
  withinSeven: number;
  withinNegative: number;
}
let baseline: Baselines;

beforeAll(async () => {
  baseline = {
    withinZero: await countEmailHistoryNearingRetentionCutoff({
      retentionDays: 90,
      withinDays: 0,
      now: NOW,
    }),
    withinSeven: await countEmailHistoryNearingRetentionCutoff({
      retentionDays: 90,
      withinDays: 7,
      now: NOW,
    }),
    withinNegative: await countEmailHistoryNearingRetentionCutoff({
      retentionDays: 90,
      withinDays: -3,
      now: NOW,
    }),
  };

  await seedDelivery(new Date(NOW.getTime() - 100 * DAY)); // already past
  await seedDelivery(new Date(NOW.getTime() - 91 * DAY)); // already past
  await seedDelivery(new Date(NOW.getTime() - 88 * DAY)); // expires in 2d (retention=90)
  await seedDelivery(new Date(NOW.getTime() - 84 * DAY)); // expires in 6d
  await seedDelivery(new Date(NOW.getTime() - 80 * DAY)); // expires in 10d (outside 7d window)
  await seedDelivery(new Date(NOW.getTime() - 5 * DAY)); // far from expiry
});

afterAll(async () => {
  if (seededIds.length > 0) {
    await db.delete(emailDeliveriesTable).where(inArray(emailDeliveriesTable.id, seededIds));
  }
});

describe("countEmailHistoryNearingRetentionCutoff", () => {
  it("counts only currently-expired seeded rows when withinDays=0", async () => {
    const count = await countEmailHistoryNearingRetentionCutoff({
      retentionDays: 90,
      withinDays: 0,
      now: NOW,
    });
    // 2 seeded rows already past the 90d cutoff (100d, 91d).
    expect(count - baseline.withinZero).toBe(2);
  });

  it("counts seeded rows nearing the cutoff within the lookahead window", async () => {
    const count = await countEmailHistoryNearingRetentionCutoff({
      retentionDays: 90,
      withinDays: 7,
      now: NOW,
    });
    // Effective cutoff = now - 83d. Seeded rows older than 83d:
    // 100d, 91d, 88d, 84d → 4 new contributions. (80d and 5d excluded.)
    expect(count - baseline.withinSeven).toBe(4);
  });

  it("clamps negative withinDays to zero", async () => {
    const count = await countEmailHistoryNearingRetentionCutoff({
      retentionDays: 90,
      withinDays: -3,
      now: NOW,
    });
    expect(count - baseline.withinNegative).toBe(2);
  });
});

describe("getEmailHistoryUpcomingDailyBreakdown", () => {
  it("returns one bucket per day with seeded contributions on the right days", async () => {
    // Use a baseline `now` far enough in the future that every seeded row is
    // already past expiry — they all collapse into the cumulative[0] bucket
    // and contribute 0 to any per-day bucket. (Newest seeded row is 5d old,
    // so any baseline > NOW + 85d makes all seeded rows expired at baseline.)
    const baselineBuckets = await getEmailHistoryUpcomingDailyBreakdown({
      retentionDays: 90,
      windowDays: 7,
      now: new Date(NOW.getTime() + 200 * DAY),
    });
    // Sanity: 7 buckets, ascending daysFromNow
    expect(baselineBuckets.map((b) => b.daysFromNow)).toEqual([1, 2, 3, 4, 5, 6, 7]);

    const buckets = await getEmailHistoryUpcomingDailyBreakdown({
      retentionDays: 90,
      windowDays: 7,
      now: NOW,
    });
    expect(buckets.map((b) => b.daysFromNow)).toEqual([1, 2, 3, 4, 5, 6, 7]);

    // Compute deltas against a baseline far enough in the future that none
    // of the seeded rows fall into its 7-day window (seeded rows can only
    // affect days centered around NOW, not NOW + 10d).
    //
    // Bucketing semantics: a row falls into bucket i when its deletion
    // time is in (now + (i-1)*DAY, now + i*DAY], because cumulative[i]
    // counts rows with lastAttemptAt strictly less than now-(retention-i)*DAY.
    // Seeded rows expiring within the next 7 days (retention=90):
    //   - 88d old → deletes at now + 2d → bucket 3
    //   - 84d old → deletes at now + 6d → bucket 7
    // Other seeded rows are already past (100d, 91d) or outside window
    // (80d → 10d away, 5d → 85d away).
    const deltaByDay = new Map<number, number>();
    for (const b of buckets) {
      const base = baselineBuckets.find((x) => x.daysFromNow === b.daysFromNow);
      deltaByDay.set(b.daysFromNow, b.count - (base?.count ?? 0));
    }
    expect(deltaByDay.get(3)).toBe(1);
    expect(deltaByDay.get(7)).toBe(1);
    // Days that should not have gained any seeded contributions:
    for (const day of [1, 2, 4, 5, 6]) {
      expect(deltaByDay.get(day)).toBe(0);
    }
  });

  it("returns an empty array for a zero-day window", async () => {
    const buckets = await getEmailHistoryUpcomingDailyBreakdown({
      retentionDays: 90,
      windowDays: 0,
      now: NOW,
    });
    expect(buckets).toEqual([]);
  });

  it("buckets sum to the same total reported by countEmailHistoryNearingRetentionCutoff", async () => {
    const buckets = await getEmailHistoryUpcomingDailyBreakdown({
      retentionDays: 90,
      windowDays: 7,
      now: NOW,
    });
    const cumulativeWindow = await countEmailHistoryNearingRetentionCutoff({
      retentionDays: 90,
      withinDays: 7,
      now: NOW,
    });
    const cumulativeAlreadyPast = await countEmailHistoryNearingRetentionCutoff({
      retentionDays: 90,
      withinDays: 0,
      now: NOW,
    });
    const sumOfBuckets = buckets.reduce((s, b) => s + b.count, 0);
    // The breakdown only covers newly-expiring rows (days 1..N), so it
    // should equal the cumulative within-window count minus the rows that
    // are already past expiry.
    expect(sumOfBuckets).toBe(cumulativeWindow - cumulativeAlreadyPast);
  });
});
