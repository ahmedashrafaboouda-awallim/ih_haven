import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  pool,
  usersTable,
  sessionsTable,
  activityLogsTable,
} from "@workspace/db";
import { and, eq, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ---------------------------------------------------------------------------
// Integration test for the admin "Mark resolved" action on the Diagnostics
// page (POST /api/diagnostics/migration-failures/:id/resolve).
//
// Each test that needs a real failure row creates and tears down its own
// boot + failure inside the test body. We deliberately avoid a file-scoped
// `beforeAll` insert here because the sister test
// (diagnostics-migrations.test.ts) asserts that ITS seeded boot is the
// latest in the boots table — a long-lived synthetic row from this file
// would race that assertion when both files share the same vitest fork.
// ---------------------------------------------------------------------------

const TEST_TAG = `diag-resolve-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

async function makeUser(role: string, password = "Password123!"): Promise<{
  id: string;
  email: string;
  token: string;
}> {
  const id = crypto.randomUUID();
  const email = `${TEST_TAG}-${role}-${crypto.randomBytes(2).toString("hex")}@example.com`;
  await db.insert(usersTable).values({
    id,
    email,
    passwordHash: await hashPassword(password),
    name: `${role} ${TEST_TAG}`,
    role,
    isActive: true,
    notificationPreferences: JSON.stringify({ audit_alert: false }),
    mustChangePassword: false,
  });
  createdUserIds.push(id);

  const token = crypto.randomBytes(32).toString("hex");
  await db.insert(sessionsTable).values({
    userId: id,
    token,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    createdAt: new Date(),
  });
  return { id, email, token };
}

// Ensure the boot/failure tables (and the columns this test relies on)
// exist even on a fresh dev DB that hasn't yet run the migrator with the
// resolve_at column. Cheap and idempotent.
async function ensureFailureTables(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
    await client.query(
      `CREATE TABLE IF NOT EXISTS "drizzle"."__rahma_migration_boots" (
        id SERIAL PRIMARY KEY,
        started_at timestamptz NOT NULL DEFAULT now(),
        max_migration_id_before integer NOT NULL DEFAULT 0
      )`,
    );
    await client.query(
      `ALTER TABLE "drizzle"."__rahma_migration_boots"
         ADD COLUMN IF NOT EXISTS finished_at timestamptz`,
    );
    await client.query(
      `CREATE TABLE IF NOT EXISTS "drizzle"."__rahma_migration_failures" (
        id SERIAL PRIMARY KEY,
        boot_id integer NOT NULL REFERENCES "drizzle"."__rahma_migration_boots"(id) ON DELETE CASCADE,
        tag text NOT NULL,
        error_message text NOT NULL,
        failed_at timestamptz NOT NULL DEFAULT now()
      )`,
    );
    await client.query(
      `ALTER TABLE "drizzle"."__rahma_migration_failures"
         ADD COLUMN IF NOT EXISTS statement_index integer`,
    );
    await client.query(
      `ALTER TABLE "drizzle"."__rahma_migration_failures"
         ADD COLUMN IF NOT EXISTS statement_count integer`,
    );
    await client.query(
      `ALTER TABLE "drizzle"."__rahma_migration_failures"
         ADD COLUMN IF NOT EXISTS resolved_at timestamptz`,
    );
    await client.query(
      `ALTER TABLE "drizzle"."__rahma_migration_failures"
         ADD COLUMN IF NOT EXISTS resolved_by_user_id varchar(36)`,
    );
    await client.query(
      `ALTER TABLE "drizzle"."__rahma_migration_failures"
         ADD COLUMN IF NOT EXISTS resolution_history jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );
  } finally {
    client.release();
  }
}

interface SeededFailure {
  bootId: number;
  primaryFailureId: number;
  secondaryFailureId: number;
}

// Seed a fresh boot + two failure rows. Caller is responsible for invoking
// `cleanup` to drop the boot row (cascading the failures) at the end of
// the test so we don't leave a synthetic "latest boot" hanging around for
// other test files.
async function seedFailures(): Promise<SeededFailure & { cleanup: () => Promise<void> }> {
  const client = await pool.connect();
  try {
    const bootRes = await client.query<{ id: number }>(
      `INSERT INTO "drizzle"."__rahma_migration_boots"
         (max_migration_id_before, started_at, finished_at)
       VALUES (0, now() - interval '500 milliseconds', now())
       RETURNING id`,
    );
    const bootId = bootRes.rows[0]?.id;
    if (bootId == null) throw new Error("failed to seed boot row");

    const primaryRes = await client.query<{ id: number }>(
      `INSERT INTO "drizzle"."__rahma_migration_failures"
         (boot_id, tag, error_message, statement_index, statement_count)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        bootId,
        `${TEST_TAG}_failed_migration`,
        `seeded failure for ${TEST_TAG}`,
        1,
        2,
      ],
    );
    const primaryFailureId = primaryRes.rows[0]?.id;
    if (primaryFailureId == null) {
      throw new Error("failed to seed primary failure row");
    }

    const secondaryRes = await client.query<{ id: number }>(
      `INSERT INTO "drizzle"."__rahma_migration_failures"
         (boot_id, tag, error_message, statement_index, statement_count)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        bootId,
        `${TEST_TAG}_other_failure`,
        `second seeded failure for ${TEST_TAG}`,
        null,
        null,
      ],
    );
    const secondaryFailureId = secondaryRes.rows[0]?.id;
    if (secondaryFailureId == null) {
      throw new Error("failed to seed secondary failure row");
    }

    const cleanup = async () => {
      const c = await pool.connect();
      try {
        await c.query(
          `DELETE FROM "drizzle"."__rahma_migration_boots" WHERE id = $1`,
          [bootId],
        );
      } finally {
        c.release();
      }
    };

    return { bootId, primaryFailureId, secondaryFailureId, cleanup };
  } finally {
    client.release();
  }
}

beforeAll(async () => {
  await ensureFailureTables();
});

afterAll(async () => {
  for (const id of createdUserIds) {
    await db.delete(sessionsTable).where(eq(sessionsTable.userId, id));
    await db.delete(usersTable).where(eq(usersTable.id, id));
  }
});

describe("POST /api/diagnostics/migration-failures/:id/resolve", () => {
  it("requires authentication", async () => {
    const seeded = await seedFailures();
    try {
      const res = await request(app).post(
        `/api/diagnostics/migration-failures/${seeded.primaryFailureId}/resolve`,
      );
      expect(res.status).toBe(401);
    } finally {
      await seeded.cleanup();
    }
  });

  it("forbids non-admin roles", async () => {
    const seeded = await seedFailures();
    const officer = await makeUser("field_officer");
    try {
      const res = await request(app)
        .post(
          `/api/diagnostics/migration-failures/${seeded.primaryFailureId}/resolve`,
        )
        .set("Authorization", `Bearer ${officer.token}`);
      expect(res.status).toBe(403);
    } finally {
      await seeded.cleanup();
    }
  });

  it("returns 404 for a non-numeric id segment", async () => {
    const admin = await makeUser("super_admin");
    const res = await request(app)
      .post(`/api/diagnostics/migration-failures/not-a-number/resolve`)
      .set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: expect.any(String) });
  });

  it("returns 404 for an unknown failure id", async () => {
    const admin = await makeUser("super_admin");
    // 2147483600 sits well above any realistic seeded id but below INT_MAX
    // so the route's `id > 0` validation passes and we exercise the
    // "row not found" branch rather than the input-validation branch.
    const res = await request(app)
      .post(`/api/diagnostics/migration-failures/2147483600/resolve`)
      .set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: expect.any(String) });
  });

  it("marks a failure resolved and surfaces the timestamp through GET /migrations", async () => {
    const admin = await makeUser("super_admin");
    const seeded = await seedFailures();
    try {
      const resolveRes = await request(app)
        .post(
          `/api/diagnostics/migration-failures/${seeded.primaryFailureId}/resolve`,
        )
        .set("Authorization", `Bearer ${admin.token}`);
      expect(resolveRes.status).toBe(200);
      const body = resolveRes.body as { id: number; resolvedAt: string };
      expect(body.id).toBe(seeded.primaryFailureId);
      expect(typeof body.resolvedAt).toBe("string");
      expect(Number.isFinite(Date.parse(body.resolvedAt))).toBe(true);

      // GET endpoint must now expose the same resolvedAt on the failure
      // row (and only on the resolved one — the sibling failure on the
      // same boot must remain open so we can assert the action did not
      // bleed across rows).
      const histRes = await request(app)
        .get(`/api/diagnostics/migrations`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(histRes.status).toBe(200);
      const history = histRes.body as {
        boots: Array<{
          id: number;
          failures: Array<{
            id: number;
            tag: string;
            resolvedAt: string | null;
          }>;
        }>;
      };
      const seededBoot = history.boots.find((b) => b.id === seeded.bootId);
      expect(seededBoot).toBeDefined();
      const resolvedFailure = seededBoot!.failures.find(
        (f) => f.id === seeded.primaryFailureId,
      );
      expect(resolvedFailure).toBeDefined();
      expect(resolvedFailure!.resolvedAt).toBe(body.resolvedAt);

      const otherFailure = seededBoot!.failures.find(
        (f) => f.id === seeded.secondaryFailureId,
      );
      expect(otherFailure).toBeDefined();
      expect(otherFailure!.resolvedAt).toBeNull();
    } finally {
      await seeded.cleanup();
    }
  });

  it("records the actor's user id in resolution_history and writes an audit log row", async () => {
    const admin = await makeUser("super_admin");
    const seeded = await seedFailures();
    try {
      // Resolve once — appends a {action: "resolved"} entry with the
      // acting admin's user id, AND should produce a matching row in
      // activity_logs so the central audit feed can surface it.
      const resolveRes = await request(app)
        .post(
          `/api/diagnostics/migration-failures/${seeded.primaryFailureId}/resolve`,
        )
        .set("Authorization", `Bearer ${admin.token}`);
      expect(resolveRes.status).toBe(200);

      // Then unresolve — appends a {action: "unresolved"} entry with the
      // (same) acting admin and writes a second audit log row.
      const unresolveRes = await request(app)
        .post(
          `/api/diagnostics/migration-failures/${seeded.primaryFailureId}/unresolve`,
        )
        .set("Authorization", `Bearer ${admin.token}`);
      expect(unresolveRes.status).toBe(200);

      // GET /migrations should now expose both entries with userId AND
      // userName populated from the actor record.
      const histRes = await request(app)
        .get(`/api/diagnostics/migrations`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(histRes.status).toBe(200);
      const history = histRes.body as {
        boots: Array<{
          id: number;
          failures: Array<{
            id: number;
            resolutionHistory: Array<{
              action: string;
              at: string;
              userId: string | null;
              userName: string | null;
            }>;
          }>;
        }>;
      };
      const seededBoot = history.boots.find((b) => b.id === seeded.bootId);
      const failure = seededBoot!.failures.find(
        (f) => f.id === seeded.primaryFailureId,
      )!;
      expect(failure.resolutionHistory.length).toBe(2);
      expect(failure.resolutionHistory[0]!.action).toBe("resolved");
      expect(failure.resolutionHistory[0]!.userId).toBe(admin.id);
      expect(failure.resolutionHistory[0]!.userName).toBe(
        `super_admin ${TEST_TAG}`,
      );
      expect(failure.resolutionHistory[1]!.action).toBe("unresolved");
      expect(failure.resolutionHistory[1]!.userId).toBe(admin.id);
      expect(failure.resolutionHistory[1]!.userName).toBe(
        `super_admin ${TEST_TAG}`,
      );

      // Both audit log rows should be present, attributed to the admin
      // and tagged with the failure id in metadata so admins can filter
      // the audit feed for either action type.
      const resolveLogs = await db
        .select()
        .from(activityLogsTable)
        .where(
          and(
            eq(activityLogsTable.action, "migration_failure_resolved"),
            eq(activityLogsTable.actorId, admin.id),
            like(
              activityLogsTable.description,
              `%#${seeded.primaryFailureId}%`,
            ),
          ),
        );
      expect(resolveLogs.length).toBe(1);
      const resolveMeta = JSON.parse(resolveLogs[0]!.metadata ?? "{}") as {
        failureId: number;
      };
      expect(resolveMeta.failureId).toBe(seeded.primaryFailureId);

      const unresolveLogs = await db
        .select()
        .from(activityLogsTable)
        .where(
          and(
            eq(activityLogsTable.action, "migration_failure_unresolved"),
            eq(activityLogsTable.actorId, admin.id),
            like(
              activityLogsTable.description,
              `%#${seeded.primaryFailureId}%`,
            ),
          ),
        );
      expect(unresolveLogs.length).toBe(1);

      // Tidy up the audit rows we created so the table doesn't
      // accumulate synthetic test data across runs.
      await db
        .delete(activityLogsTable)
        .where(eq(activityLogsTable.actorId, admin.id));
    } finally {
      await seeded.cleanup();
    }
  });

  it("is idempotent: resolving twice preserves the original timestamp", async () => {
    const admin = await makeUser("super_admin");
    const seeded = await seedFailures();
    try {
      const first = await request(app)
        .post(
          `/api/diagnostics/migration-failures/${seeded.primaryFailureId}/resolve`,
        )
        .set("Authorization", `Bearer ${admin.token}`);
      expect(first.status).toBe(200);
      const originalResolvedAt = (first.body as { resolvedAt: string })
        .resolvedAt;
      expect(typeof originalResolvedAt).toBe("string");

      // Wait long enough that COALESCE-vs-overwrite would be observable.
      // The contract is that we keep the original stamp, so this delay
      // should make zero difference to the response.
      await new Promise((r) => setTimeout(r, 50));

      const second = await request(app)
        .post(
          `/api/diagnostics/migration-failures/${seeded.primaryFailureId}/resolve`,
        )
        .set("Authorization", `Bearer ${admin.token}`);
      expect(second.status).toBe(200);
      expect((second.body as { id: number }).id).toBe(seeded.primaryFailureId);
      expect((second.body as { resolvedAt: string }).resolvedAt).toBe(
        originalResolvedAt,
      );
    } finally {
      await seeded.cleanup();
    }
  });
});
