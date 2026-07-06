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

// ---------------------------------------------------------------------------
// End-to-end coverage for GET /api/users/email-history-cleanup filter wiring
// and the "nearestRun" hint that powers the empty-state copy on the
// RecentCleanupRuns widget in Settings.tsx.
//
// We seed a controlled set of email_history_cleanup activity-log rows with
// known timestamps and source labels, log in as a super_admin, then exercise
// the source / startDate / endDate query params and assert that:
//   - source narrows rows correctly (all / scheduled / manual)
//   - startDate + endDate narrow rows correctly
//   - when the filter window matches zero rows the response includes a
//     `nearestRun` whose timestamp is the most recent run that still matches
//     the source filter (so the UI can build "last run was N days ago")
//   - validation errors are returned for malformed input
// ---------------------------------------------------------------------------

const TEST_TAG = `cleanup-filter-test-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const seededLogIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createAdmin() {
  const id = crypto.randomUUID();
  const email = makeEmail("admin");
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: "Cleanup Filter Admin",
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
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

interface SeedRunInput {
  ranAt: Date;
  source: "scheduled" | "manual";
  actorName?: string;
  deleted?: number;
  retentionDays?: number;
}

async function seedRun(input: SeedRunInput): Promise<string> {
  const id = crypto.randomUUID();
  const actorName =
    input.source === "manual" ? (input.actorName ?? "Test Manual Actor") : "system";
  const deleted = input.deleted ?? 0;
  const retentionDays = input.retentionDays ?? 30;
  const cutoff = new Date(input.ranAt.getTime() - retentionDays * 24 * 60 * 60 * 1000);
  await db.insert(activityLogsTable).values({
    id,
    action: "email_history_cleanup",
    description: `[${TEST_TAG}] seeded ${input.source} run`,
    actorId: null,
    actorName,
    metadata: JSON.stringify({
      deleted,
      retentionDays,
      cutoff: cutoff.toISOString(),
      ranAt: input.ranAt.toISOString(),
      manual: input.source === "manual",
    }),
    createdAt: input.ranAt,
  });
  seededLogIds.push(id);
  return id;
}

const NOW = new Date("2026-04-15T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

// Seeded fixture timeline (timestamps are deterministic, anchored on NOW):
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

beforeAll(async () => {
  const admin = await createAdmin();
  adminToken = await loginAs(admin.email, admin.password);
  await seedRun({ ranAt: FIXTURE.manualRecent, source: "manual", actorName: "Manual Actor R" });
  await seedRun({ ranAt: FIXTURE.scheduledRecent, source: "scheduled" });
  await seedRun({ ranAt: FIXTURE.scheduledOlder, source: "scheduled" });
  await seedRun({ ranAt: FIXTURE.manualOldest, source: "manual", actorName: "Manual Actor O" });
});

afterAll(async () => {
  if (seededLogIds.length > 0) {
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.id, seededLogIds));
  }
  // Defensive cleanup: any seed log accidentally missed.
  await db
    .delete(activityLogsTable)
    .where(
      and(
        eq(activityLogsTable.action, "email_history_cleanup"),
        like(activityLogsTable.description, `[${TEST_TAG}]%`),
      ),
    );
  if (createdUserIds.length > 0) {
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, createdUserIds));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
  // Sweep any tagged users that survived (should be none, but be safe).
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const ids = tagged.map((r) => r.id);
  if (ids.length > 0) {
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, ids));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, ids));
    await db.delete(usersTable).where(inArray(usersTable.id, ids));
  }
});

interface CleanupRunDto {
  ranAt: string;
  deleted: number;
  cutoff: string | null;
  retentionDays: number;
  source: "scheduled" | "manual";
  actorName: string | null;
}

interface CleanupResponseDto {
  recentRuns: CleanupRunDto[];
  recentRunsTotal: number;
  recentRunsSource: "all" | "scheduled" | "manual";
  recentRunsStartDate: string | null;
  recentRunsEndDate: string | null;
  nearestRun: CleanupRunDto | null;
}

async function fetchCleanup(query: Record<string, string | number>) {
  const res = await request(app)
    .get("/api/users/email-history-cleanup")
    .query(query)
    .set("Authorization", `Bearer ${adminToken}`);
  return res;
}

// Restrict assertions to just the seeded rows so unrelated activity logs
// already in the dev DB don't make the test flaky.
function seededOnly(runs: CleanupRunDto[]): CleanupRunDto[] {
  const seededTimestamps = new Set(
    Object.values(FIXTURE).map((d) => d.toISOString()),
  );
  return runs.filter((r) => seededTimestamps.has(r.ranAt));
}

describe("GET /api/users/email-history-cleanup filter wiring", () => {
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
      [FIXTURE.manualRecent, FIXTURE.manualOldest].map((d) => d.toISOString()).sort(),
    );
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

  it("returns nearestRun when the filtered window has zero matches (date filter only)", async () => {
    // Window in the far future — none of the seeded rows match, but the
    // most recent seeded row overall (manualRecent, t-1d) should surface
    // as nearestRun so the UI can render "last run was N days ago".
    const start = new Date(NOW.getTime() + 30 * DAY).toISOString();
    const end = new Date(NOW.getTime() + 60 * DAY).toISOString();
    const res = await fetchCleanup({
      source: "all",
      startDate: start,
      endDate: end,
      limit: 50,
    });
    expect(res.status).toBe(200);
    const body = res.body as CleanupResponseDto;
    // recentRunsTotal counts only matches inside the filtered window —
    // for this test we only assert about our seeded fixtures via the
    // response rows. Other dev-db rows could also be inside this future
    // window, but they shouldn't be: the window starts 30 days from NOW.
    expect(seededOnly(body.recentRuns)).toEqual([]);
    if (body.recentRunsTotal === 0) {
      // Happy path: dev DB had no other rows inside the future window
      // either, so the API must include a nearestRun hint.
      expect(body.nearestRun).not.toBeNull();
      // The hint ignores the date filter and returns the latest row that
      // still matches the source filter — that's at least as recent as
      // our seeded manualRecent fixture (t-1d). It may be even more
      // recent if the dev DB has newer rows, which is also valid.
      expect(
        new Date(body.nearestRun!.ranAt).getTime() >=
          FIXTURE.manualRecent.getTime(),
      ).toBe(true);
    }
  });

  it("returns nearestRun matching the source filter when source=manual narrows to zero", async () => {
    // Window is t-8d..t-4d — no seeded manual run falls inside it
    // (manualRecent is t-1d, manualOldest is t-40d). nearestRun should
    // surface the most recent manual run, which is manualRecent.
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

  it("omits nearestRun when no date filter is set (filtersDirty without dates)", async () => {
    // Source-only filter: empty results would still not produce a hint
    // because the "nearestRun" branch only fires when a date filter is
    // set. Use source=manual which we know matches at least our seeded
    // manualRecent + manualOldest, then assert nearestRun is null.
    const res = await fetchCleanup({ source: "manual", limit: 50 });
    expect(res.status).toBe(200);
    const body = res.body as CleanupResponseDto;
    expect(body.nearestRun).toBeNull();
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

  it("requires authentication", async () => {
    const res = await request(app).get("/api/users/email-history-cleanup");
    expect(res.status).toBe(401);
  });

  // upcomingWindowDays controls how far ahead the upcoming-deletions
  // preview looks. The default is 7 (so deployments that don't pass the
  // param see the same behaviour as before). Admins on shorter or longer
  // retention windows can pass any integer 1..365 to tune the preview.
  it("defaults the upcoming-deletions look-ahead window to 7 days", async () => {
    const res = await fetchCleanup({ source: "all" });
    expect(res.status).toBe(200);
    expect(res.body.upcomingDeletions).toBeTruthy();
    expect(res.body.upcomingDeletions.windowDays).toBe(7);
  });

  it("honours upcomingWindowDays when supplied as a query param", async () => {
    const res = await fetchCleanup({ source: "all", upcomingWindowDays: 30 });
    expect(res.status).toBe(200);
    expect(res.body.upcomingDeletions.windowDays).toBe(30);
  });

  it("accepts the boundary values 1 and 365 for upcomingWindowDays", async () => {
    const low = await fetchCleanup({ source: "all", upcomingWindowDays: 1 });
    expect(low.status).toBe(200);
    expect(low.body.upcomingDeletions.windowDays).toBe(1);

    const high = await fetchCleanup({ source: "all", upcomingWindowDays: 365 });
    expect(high.status).toBe(200);
    expect(high.body.upcomingDeletions.windowDays).toBe(365);
  });

  it("rejects upcomingWindowDays below 1 with 400", async () => {
    const res = await fetchCleanup({ source: "all", upcomingWindowDays: 0 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("rejects upcomingWindowDays above 365 with 400", async () => {
    const res = await fetchCleanup({ source: "all", upcomingWindowDays: 366 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("rejects non-integer upcomingWindowDays with 400", async () => {
    const res = await fetchCleanup({ source: "all", upcomingWindowDays: "abc" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("rejects fractional upcomingWindowDays with 400", async () => {
    const res = await fetchCleanup({ source: "all", upcomingWindowDays: 7.5 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });
});
