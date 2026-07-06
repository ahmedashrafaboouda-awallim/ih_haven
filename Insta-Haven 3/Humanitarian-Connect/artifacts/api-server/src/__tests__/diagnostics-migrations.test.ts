import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, pool, usersTable, sessionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ---------------------------------------------------------------------------
// Smoke test for the admin diagnostics migration-history endpoint.
//
// We seed a known row in the boot-tracking table (drizzle.__rahma_migration_boots)
// so the endpoint has something deterministic to surface, then assert that
//   - admins receive the full ledger plus the latestBoot snapshot,
//   - non-admins are forbidden,
//   - the response correctly flags rows applied "this boot" using the
//     captured maxMigrationIdBefore.
// ---------------------------------------------------------------------------

const TEST_TAG = `diagnostics-test-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
let insertedBootId: number | null = null;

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

beforeAll(async () => {
  // Ensure the boot-tracking table exists even if a fresh dev DB has never
  // had `pnpm --filter @workspace/db migrate` run after this feature
  // landed. The migrator creates this on every run, but tests may bypass
  // that path.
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
    // Older test databases predate the finished_at column; ensure it
    // exists before seeding so the duration assertions below are stable.
    await client.query(
      `ALTER TABLE "drizzle"."__rahma_migration_boots"
         ADD COLUMN IF NOT EXISTS finished_at timestamptz`,
    );
    // Insert a deterministic synthetic "boot" with maxBefore = 0 so every
    // existing migration row should be flagged as "applied this boot".
    // started_at is fixed 1500ms before finished_at so durationMs comes
    // back as a stable, asserted value.
    const result = await client.query<{ id: number }>(
      `INSERT INTO "drizzle"."__rahma_migration_boots"
         (max_migration_id_before, started_at, finished_at)
       VALUES (0, now() - interval '1500 milliseconds', now()) RETURNING id`,
    );
    insertedBootId = result.rows[0]?.id ?? null;
  } finally {
    client.release();
  }
});

afterAll(async () => {
  if (insertedBootId != null) {
    const client = await pool.connect();
    try {
      await client.query(
        `DELETE FROM "drizzle"."__rahma_migration_boots" WHERE id = $1`,
        [insertedBootId],
      );
    } finally {
      client.release();
    }
  }
  for (const id of createdUserIds) {
    await db.delete(sessionsTable).where(eq(sessionsTable.userId, id));
    await db.delete(usersTable).where(eq(usersTable.id, id));
  }
});

describe("GET /api/diagnostics/migrations", () => {
  it("requires authentication", async () => {
    const res = await request(app).get("/api/diagnostics/migrations");
    expect(res.status).toBe(401);
  });

  it("forbids non-admin roles", async () => {
    const officer = await makeUser("field_officer");
    const res = await request(app)
      .get("/api/diagnostics/migrations")
      .set("Authorization", `Bearer ${officer.token}`);
    expect(res.status).toBe(403);
  });

  it("returns the migration ledger and latestBoot for admins", async () => {
    const admin = await makeUser("super_admin");
    const res = await request(app)
      .get("/api/diagnostics/migrations")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(200);

    const body = res.body as {
      migrations: Array<{
        id: number;
        hash: string;
        createdAt: number;
        tag: string | null;
        appliedThisBoot: boolean;
        appliedAt: string | null;
        bootId: number | null;
      }>;
      boots: Array<{
        id: number;
        startedAt: string;
        maxMigrationIdBefore: number;
        migrationCount: number;
        finishedAt: string | null;
        durationMs: number | null;
        failures: Array<{
          id: number;
          tag: string;
          errorMessage: string;
          failedAt: string;
        }>;
      }>;
      latestBoot: {
        id: number;
        startedAt: string;
        maxMigrationIdBefore: number;
        migrationCount: number;
        finishedAt: string | null;
        durationMs: number | null;
        failures: Array<{
          id: number;
          tag: string;
          errorMessage: string;
          failedAt: string;
        }>;
      } | null;
    };

    expect(Array.isArray(body.migrations)).toBe(true);
    expect(body.migrations.length).toBeGreaterThan(0);

    // Our synthetic boot is the most recent (highest id).
    expect(body.latestBoot).not.toBeNull();
    expect(body.latestBoot?.id).toBe(insertedBootId);
    expect(body.latestBoot?.maxMigrationIdBefore).toBe(0);
    // The seeded boot stamped finished_at 1500ms after started_at, so
    // both fields must round-trip through the API as a parseable ISO
    // timestamp and a sane positive durationMs.
    expect(body.latestBoot?.finishedAt).not.toBeNull();
    expect(typeof body.latestBoot?.finishedAt).toBe("string");
    expect(Number.isFinite(Date.parse(body.latestBoot!.finishedAt!))).toBe(
      true,
    );
    expect(typeof body.latestBoot?.durationMs).toBe("number");
    // Allow a generous +/- envelope around the seeded 1500ms to absorb
    // clock skew between `now()` calls in the same statement.
    expect(body.latestBoot!.durationMs!).toBeGreaterThanOrEqual(1000);
    expect(body.latestBoot!.durationMs!).toBeLessThan(5000);
    // Every boot row, including the latest, should always carry a
    // failures array so the Diagnostics UI can render it without a
    // null-check. Our synthetic boot has no failures, so the array
    // must be empty rather than missing.
    expect(Array.isArray(body.latestBoot?.failures)).toBe(true);
    expect(body.latestBoot?.failures.length).toBe(0);

    // The full boots list is returned newest-first and contains our boot
    // at the head; latestBoot mirrors boots[0].
    expect(Array.isArray(body.boots)).toBe(true);
    expect(body.boots.length).toBeGreaterThan(0);
    expect(body.boots[0]?.id).toBe(insertedBootId);
    expect(body.boots[0]?.id).toBe(body.latestBoot?.id);
    // Newest first.
    for (let i = 1; i < body.boots.length; i++) {
      expect(body.boots[i - 1]!.id).toBeGreaterThan(body.boots[i]!.id);
    }

    // maxBefore=0 on the latest boot means every ledger row (id > 0) is
    // flagged as applied during the latest boot. bootId may be null for
    // rows that predate the earliest recorded boot in this DB. Each
    // migration's bootId, when set, must reference one of the returned
    // boots, and per-boot migrationCount must match the rows attributed
    // to it.
    const knownBootIds = new Set(body.boots.map((b) => b.id));
    for (const m of body.migrations) {
      expect(m.appliedThisBoot).toBe(true);
      if (m.bootId !== null) {
        expect(knownBootIds.has(m.bootId)).toBe(true);
      }
      expect(typeof m.hash).toBe("string");
      expect(m.hash.length).toBeGreaterThan(0);
      // appliedAt is either null (rows from before the column existed or
      // bootstrapped from an existing schema) or a parseable ISO timestamp.
      if (m.appliedAt !== null) {
        expect(typeof m.appliedAt).toBe("string");
        expect(Number.isFinite(Date.parse(m.appliedAt))).toBe(true);
      }
    }

    for (const b of body.boots) {
      const attributed = body.migrations.filter(
        (m) => m.bootId === b.id,
      ).length;
      expect(b.migrationCount).toBe(attributed);
      // Every boot row carries a failures array (possibly empty) so the
      // Diagnostics past-deploys row can render the failure column
      // unconditionally.
      expect(Array.isArray(b.failures)).toBe(true);
      for (const f of b.failures) {
        expect(typeof f.id).toBe("number");
        expect(typeof f.tag).toBe("string");
        expect(typeof f.errorMessage).toBe("string");
        expect(Number.isFinite(Date.parse(f.failedAt))).toBe(true);
      }
    }

    // Migrations are ordered ascending by id from the API.
    const ids = body.migrations.map((m) => m.id);
    const sorted = [...ids].sort((a, b) => a - b);
    expect(ids).toEqual(sorted);

    // At least one row should resolve to a known journal tag (the bundled
    // 0000_third_epoch entry).
    const hasKnownTag = body.migrations.some(
      (m) => typeof m.tag === "string" && m.tag.length > 0,
    );
    expect(hasKnownTag).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Helper for the resolve / unresolve flow tests below. Seeds a fresh
// failure row attached to our synthetic boot and returns its id plus a
// cleanup hook so each test owns an isolated row.
// ---------------------------------------------------------------------------
async function seedFailure(tagSuffix: string): Promise<{
  id: number;
  cleanup: () => Promise<void>;
}> {
  const client = await pool.connect();
  let id: number;
  try {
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
    const ins = await client.query<{ id: number }>(
      `INSERT INTO "drizzle"."__rahma_migration_failures"
         (boot_id, tag, error_message)
       VALUES ($1, $2, $3) RETURNING id`,
      [insertedBootId, `${TEST_TAG}_${tagSuffix}`, "boom"],
    );
    id = ins.rows[0]!.id;
  } finally {
    client.release();
  }
  return {
    id,
    cleanup: async () => {
      const c = await pool.connect();
      try {
        await c.query(
          `DELETE FROM "drizzle"."__rahma_migration_failures" WHERE id = $1`,
          [id],
        );
      } finally {
        c.release();
      }
    },
  };
}

interface FailureRow {
  resolved_at: Date | null;
  resolution_history: Array<{ action: string; at: string }>;
}

async function readFailure(id: number): Promise<FailureRow | null> {
  const client = await pool.connect();
  try {
    const r = await client.query<FailureRow>(
      `SELECT resolved_at, resolution_history
         FROM "drizzle"."__rahma_migration_failures"
        WHERE id = $1`,
      [id],
    );
    return r.rows[0] ?? null;
  } finally {
    client.release();
  }
}

describe("POST /api/diagnostics/migration-failures/:id/resolve", () => {
  it("stamps resolved_at and appends one resolution_history entry", async () => {
    const admin = await makeUser("super_admin");
    const { id: failureId, cleanup } = await seedFailure("resolve_flow");
    try {
      const before = await readFailure(failureId);
      expect(before?.resolved_at).toBeNull();
      expect(before?.resolution_history.length).toBe(0);

      const res = await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/resolve`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(res.status).toBe(200);
      expect(typeof res.body.resolvedAt).toBe("string");

      const after = await readFailure(failureId);
      expect(after?.resolved_at).not.toBeNull();
      expect(after?.resolution_history.length).toBe(1);
      expect(after?.resolution_history[0]?.action).toBe("resolved");
      expect(
        Number.isFinite(Date.parse(after!.resolution_history[0]!.at)),
      ).toBe(true);

      // Double-resolve must be idempotent: history length stays at 1 and
      // the timestamp does not move.
      const second = await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/resolve`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(second.status).toBe(200);
      expect(second.body.resolvedAt).toBe(res.body.resolvedAt);
      const afterSecond = await readFailure(failureId);
      expect(afterSecond?.resolution_history.length).toBe(1);
    } finally {
      await cleanup();
    }
  });

  it("returns 404 for a non-existent failure id", async () => {
    const admin = await makeUser("super_admin");
    const res = await request(app)
      .post("/api/diagnostics/migration-failures/999999999/resolve")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(404);
  });

  it("returns 404 for a non-numeric / zero failure id", async () => {
    const admin = await makeUser("super_admin");
    const bogus = await request(app)
      .post("/api/diagnostics/migration-failures/not-a-number/resolve")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(bogus.status).toBe(404);
    const zero = await request(app)
      .post("/api/diagnostics/migration-failures/0/resolve")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(zero.status).toBe(404);
  });

  it("requires authentication", async () => {
    const res = await request(app).post(
      "/api/diagnostics/migration-failures/1/resolve",
    );
    expect(res.status).toBe(401);
  });

  it("forbids roles without diagnostics:write", async () => {
    const officer = await makeUser("field_officer");
    const { id: failureId, cleanup } = await seedFailure("resolve_perm");
    try {
      const res = await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/resolve`)
        .set("Authorization", `Bearer ${officer.token}`);
      expect(res.status).toBe(403);
      // The row must remain untouched when the gate rejects the request.
      const row = await readFailure(failureId);
      expect(row?.resolved_at).toBeNull();
      expect(row?.resolution_history.length).toBe(0);
    } finally {
      await cleanup();
    }
  });
});

describe("POST /api/diagnostics/migration-failures/:id/unresolve", () => {
  it("clears resolved_at, appends history, and a re-resolve still works", async () => {
    const admin = await makeUser("super_admin");
    const { id: failureId, cleanup } = await seedFailure("unresolve_flow");
    try {
      // Resolve first so unresolve has something to clear.
      const resolveRes = await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/resolve`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(resolveRes.status).toBe(200);
      const afterResolve = await readFailure(failureId);
      expect(afterResolve?.resolution_history.length).toBe(1);

      const unresolveRes = await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/unresolve`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(unresolveRes.status).toBe(200);
      expect(unresolveRes.body.resolvedAt).toBeNull();

      const afterUnresolve = await readFailure(failureId);
      expect(afterUnresolve?.resolved_at).toBeNull();
      expect(afterUnresolve?.resolution_history.length).toBe(2);
      expect(afterUnresolve?.resolution_history[1]?.action).toBe("unresolved");

      // Idempotent unresolve on an already-open row succeeds without
      // appending another history entry.
      const idem = await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/unresolve`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(idem.status).toBe(200);
      const afterIdem = await readFailure(failureId);
      expect(afterIdem?.resolution_history.length).toBe(2);

      // A subsequent resolve must still work and append a third entry.
      const reResolve = await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/resolve`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(reResolve.status).toBe(200);
      expect(typeof reResolve.body.resolvedAt).toBe("string");
      const afterReResolve = await readFailure(failureId);
      expect(afterReResolve?.resolved_at).not.toBeNull();
      expect(afterReResolve?.resolution_history.length).toBe(3);
      expect(afterReResolve?.resolution_history[2]?.action).toBe("resolved");
    } finally {
      await cleanup();
    }
  });

  it("returns 404 for a non-existent failure id", async () => {
    const admin = await makeUser("super_admin");
    const res = await request(app)
      .post("/api/diagnostics/migration-failures/999999999/unresolve")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(404);
  });

  it("returns 404 for a non-numeric / zero failure id", async () => {
    const admin = await makeUser("super_admin");
    const bogus = await request(app)
      .post("/api/diagnostics/migration-failures/not-a-number/unresolve")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(bogus.status).toBe(404);
    const zero = await request(app)
      .post("/api/diagnostics/migration-failures/0/unresolve")
      .set("Authorization", `Bearer ${admin.token}`);
    expect(zero.status).toBe(404);
  });

  it("requires authentication", async () => {
    const res = await request(app).post(
      "/api/diagnostics/migration-failures/1/unresolve",
    );
    expect(res.status).toBe(401);
  });

  it("forbids roles without diagnostics:write", async () => {
    const admin = await makeUser("super_admin");
    const officer = await makeUser("field_officer");
    const { id: failureId, cleanup } = await seedFailure("unresolve_perm");
    try {
      // Resolve via admin so the row is in a state where an unauthorized
      // unresolve would actually mutate it if the gate were missing.
      await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/resolve`)
        .set("Authorization", `Bearer ${admin.token}`);

      const res = await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/unresolve`)
        .set("Authorization", `Bearer ${officer.token}`);
      expect(res.status).toBe(403);
      const row = await readFailure(failureId);
      expect(row?.resolved_at).not.toBeNull();
      expect(row?.resolution_history.length).toBe(1);
    } finally {
      await cleanup();
    }
  });
});

describe("POST /api/diagnostics/migration-failures/:id/resolve attribution", () => {
  it("stamps the acting admin's id and surfaces their name in the history", async () => {
    const admin = await makeUser("super_admin");

    // Seed a failure attached to our synthetic boot so the resolve
    // endpoint has something concrete to ack.
    let failureId: number | null = null;
    const client = await pool.connect();
    try {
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
           ADD COLUMN IF NOT EXISTS resolved_at timestamptz`,
      );
      await client.query(
        `ALTER TABLE "drizzle"."__rahma_migration_failures"
           ADD COLUMN IF NOT EXISTS resolved_by_user_id varchar(36)`,
      );
      const ins = await client.query<{ id: number }>(
        `INSERT INTO "drizzle"."__rahma_migration_failures"
           (boot_id, tag, error_message)
         VALUES ($1, $2, $3) RETURNING id`,
        [insertedBootId, `${TEST_TAG}_failmig`, "boom"],
      );
      failureId = ins.rows[0]!.id;
    } finally {
      client.release();
    }

    try {
      const resolveRes = await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/resolve`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(resolveRes.status).toBe(200);
      expect(resolveRes.body.resolvedByUserId).toBe(admin.id);
      expect(resolveRes.body.resolvedByName).toBe(`super_admin ${TEST_TAG}`);
      expect(typeof resolveRes.body.resolvedAt).toBe("string");

      // Idempotent re-resolve from a *different* admin keeps the
      // original resolver — the audit trail must not be rewritten.
      const otherAdmin = await makeUser("super_admin");
      const second = await request(app)
        .post(`/api/diagnostics/migration-failures/${failureId}/resolve`)
        .set("Authorization", `Bearer ${otherAdmin.token}`);
      expect(second.status).toBe(200);
      expect(second.body.resolvedByUserId).toBe(admin.id);
      // The endpoint only fills resolvedByName when it matches the
      // requesting actor; since the second click came from a different
      // admin, the name comes back null and clients refetch the
      // history for the canonical value.
      expect(second.body.resolvedByName).toBeNull();
      expect(second.body.resolvedAt).toBe(resolveRes.body.resolvedAt);

      // The migration-history endpoint should now expose both the id
      // and the joined display name on the failure row.
      const histRes = await request(app)
        .get("/api/diagnostics/migrations")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(histRes.status).toBe(200);
      const failures: Array<{
        id: number;
        resolvedByUserId: string | null;
        resolvedByName: string | null;
      }> = histRes.body.boots.flatMap(
        (b: { failures: unknown[] }) => b.failures,
      );
      const found = failures.find((f) => f.id === failureId);
      expect(found).toBeDefined();
      expect(found!.resolvedByUserId).toBe(admin.id);
      expect(found!.resolvedByName).toBe(`super_admin ${TEST_TAG}`);
    } finally {
      if (failureId != null) {
        const c = await pool.connect();
        try {
          await c.query(
            `DELETE FROM "drizzle"."__rahma_migration_failures" WHERE id = $1`,
            [failureId],
          );
        } finally {
          c.release();
        }
      }
    }
  });
});
