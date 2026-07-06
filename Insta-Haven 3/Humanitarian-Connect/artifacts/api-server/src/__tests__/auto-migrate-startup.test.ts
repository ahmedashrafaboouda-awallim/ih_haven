import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";
import pg from "pg";

// ---------------------------------------------------------------------------
// End-to-end check that the api-server's auto-migrate startup path
// (`pnpm --filter @workspace/db migrate && node ./dist/index.mjs`) actually
// applies pending migrations on a fresh database, and that a broken
// migration aborts startup with a non-zero exit before any port is bound.
// ---------------------------------------------------------------------------

const { Client } = pg;

const HERE = path.dirname(fileURLToPath(import.meta.url));
const API_SERVER_DIR = path.resolve(HERE, "../..");
const REPO_ROOT = path.resolve(API_SERVER_DIR, "../..");
const MIGRATIONS_DIR = path.join(REPO_ROOT, "lib/db/migrations");
const DIST_ENTRY = path.join(API_SERVER_DIR, "dist/index.mjs");

interface JournalEntry {
  idx: number;
  version: string;
  when: number;
  tag: string;
  breakpoints: boolean;
}

interface Journal {
  version: string;
  dialect: string;
  entries: JournalEntry[];
}

function adminConnectionUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL must be set for this test");
  return url;
}

async function withAdminClient<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new Client({ connectionString: adminConnectionUrl() });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

function uniqueDbName(): string {
  return `test_automigrate_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
}

async function createTempDb(): Promise<{ name: string; url: string }> {
  const name = uniqueDbName();
  await withAdminClient(async (c) => {
    await c.query(`CREATE DATABASE "${name}"`);
  });
  const u = new URL(adminConnectionUrl());
  u.pathname = `/${name}`;
  return { name, url: u.toString() };
}

async function dropTempDb(name: string): Promise<void> {
  await withAdminClient(async (c) => {
    await c.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [name],
    );
    await c.query(`DROP DATABASE IF EXISTS "${name}"`);
  });
}

async function findFreePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (addr && typeof addr === "object") {
        const port = addr.port;
        srv.close(() => resolve(port));
      } else {
        srv.close(() => reject(new Error("Could not determine free port")));
      }
    });
  });
}

interface SpawnOutcome {
  proc: ChildProcess;
  stdout: string;
  stderr: string;
  combined: string;
  exitCode: number | null;
}

interface RunStartOptions {
  url: string;
  port: number;
  migrationsFolder?: string;
  waitForListening?: boolean;
  killAfterListening?: boolean;
  overallTimeoutMs?: number;
}

function runStart(opts: RunStartOptions): Promise<SpawnOutcome> {
  // Mirror the api-server's `start` script exactly: apply migrations, then
  // boot the bundled dist/index.mjs. We use `bash -c` so we honor the same
  // `&&` short-circuit the package.json start script relies on.
  const cmd = `pnpm --filter @workspace/db migrate && exec node --enable-source-maps ${JSON.stringify(DIST_ENTRY)}`;

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: opts.url,
    PORT: String(opts.port),
    NODE_ENV: "production",
    LOG_LEVEL: "info",
    SESSION_SECRET: process.env.SESSION_SECRET || "test-session-secret-key-at-least-some-chars",
    VAULT_IP_SALT: process.env.VAULT_IP_SALT || "test-vault-ip-salt-at-least-16-chars",
    VAULT_ANSWER_SALT: process.env.VAULT_ANSWER_SALT || "test-vault-answer-salt-at-least-16-chars",
    VAULT_NAME_SALT: process.env.VAULT_NAME_SALT || "test-vault-name-salt-at-least-16-chars",
  };
  if (opts.migrationsFolder) env.MIGRATIONS_FOLDER = opts.migrationsFolder;
  else delete env.MIGRATIONS_FOLDER;
  // This test boots a *production* server. Dev-only flags inherited from the
  // vitest setup (DISABLE_RATE_LIMIT etc.) must be scrubbed, or the prod boot
  // guard (DANGEROUS_DEV_FLAGS) correctly refuses to start.
  delete env.DISABLE_RATE_LIMIT;
  delete env.BILLING_MOCK;
  delete env.EMAIL_MOCK;

  const proc = spawn("bash", ["-c", cmd], {
    cwd: REPO_ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdout = "";
  let stderr = "";
  let combined = "";

  proc.stdout?.on("data", (b: Buffer) => {
    const s = b.toString();
    stdout += s;
    combined += s;
  });
  proc.stderr?.on("data", (b: Buffer) => {
    const s = b.toString();
    stderr += s;
    combined += s;
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      resolve({ proc, stdout, stderr, combined, exitCode });
    };

    const overallTimer = setTimeout(() => {
      if (settled) return;
      try {
        proc.kill("SIGKILL");
      } catch {}
      reject(
        new Error(
          `runStart timed out after ${opts.overallTimeoutMs ?? 60000}ms\n--- stdout ---\n${stdout}\n--- stderr ---\n${stderr}`,
        ),
      );
    }, opts.overallTimeoutMs ?? 60000);

    if (opts.waitForListening) {
      const checkInterval = setInterval(() => {
        if (combined.includes("Server listening")) {
          clearInterval(checkInterval);
          if (opts.killAfterListening) {
            try {
              proc.kill("SIGTERM");
            } catch {}
          }
        }
      }, 50);

      proc.on("close", (code) => {
        clearInterval(checkInterval);
        clearTimeout(overallTimer);
        finish(code);
      });
    } else {
      proc.on("close", (code) => {
        clearTimeout(overallTimer);
        finish(code);
      });
    }
  });
}

// Skip if there's no database wired up (e.g. running locally without DB).
const hasDb = Boolean(process.env.DATABASE_URL);
const d = hasDb ? describe : describe.skip;

d("api-server auto-migrate startup", () => {
  const createdDbs: string[] = [];
  const tempDirs: string[] = [];

  beforeAll(() => {
    // The bundled entry must exist; build is produced by `pnpm build`.
    if (!isFile(DIST_ENTRY)) {
      throw new Error(
        `Expected bundled entry at ${DIST_ENTRY}. Run \`pnpm --filter @workspace/api-server build\` first.`,
      );
    }
  });

  afterAll(async () => {
    for (const name of createdDbs) {
      try {
        await dropTempDb(name);
      } catch {
        // ignore cleanup failures so we don't mask a real test failure
      }
    }
    for (const dir of tempDirs) {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  });

  it(
    "applies pending migrations on a fresh database and starts the server",
    async () => {
      const { name, url } = await createTempDb();
      createdDbs.push(name);

      // Sanity: brand new DB has no `users` table yet.
      await assertUsersTable(url, false);

      const port = await findFreePort();
      const outcome = await runStart({
        url,
        port,
        waitForListening: true,
        killAfterListening: true,
        overallTimeoutMs: 150_000,
      });

      // The process should have been terminated by us after it bound, so the
      // exit code is whatever bash reports for a SIGTERM'd child. What we
      // really care about is that the migration & startup logs both fired.
      expect(
        outcome.combined,
        `expected migrate output\n${outcome.combined}`,
      ).toContain("Migrations applied");
      expect(
        outcome.combined,
        `expected server to bind\n${outcome.combined}`,
      ).toContain("Server listening");

      // And the schema must actually exist after the start command ran.
      await assertUsersTable(url, true);
    },
    180_000,
  );

  it(
    "is a no-op for migrations on the second start when the schema is already current",
    async () => {
      const { name, url } = await createTempDb();
      createdDbs.push(name);

      // First start: applies all pending migrations from a fresh DB and
      // binds. We immediately tear it down once we see the listening log.
      const firstPort = await findFreePort();
      const first = await runStart({
        url,
        port: firstPort,
        waitForListening: true,
        killAfterListening: true,
        overallTimeoutMs: 150_000,
      });
      expect(
        first.combined,
        `expected first start to apply migrations\n${first.combined}`,
      ).toContain("Migrations applied");
      expect(
        first.combined,
        `expected first start to bind\n${first.combined}`,
      ).toContain("Server listening");

      // Snapshot the ledger after the first run. The second run must not
      // touch any of these rows (no new inserts, no changes to applied_at).
      const beforeLedger = await readMigrationLedger(url);
      expect(beforeLedger.length).toBeGreaterThan(0);

      // Second start: nothing should be pending. Server must still come up
      // and bind, but the migrate phase should report 0 new and N skipped.
      const secondPort = await findFreePort();
      const second = await runStart({
        url,
        port: secondPort,
        waitForListening: true,
        killAfterListening: true,
        overallTimeoutMs: 150_000,
      });
      expect(
        second.combined,
        `expected second start to bind\n${second.combined}`,
      ).toContain("Server listening");
      // The summary log is `Migrations applied. N new, M already present.`
      // — assert exactly 0 new and that M matches the ledger snapshot.
      expect(
        second.combined,
        `expected second start to apply zero new migrations\n${second.combined}`,
      ).toContain(
        `Migrations applied. 0 new, ${beforeLedger.length} already present.`,
      );
      // And no per-file `Applying migration ...` log line should appear,
      // since every entry is supposed to be skipped via its existing hash.
      expect(
        second.combined,
        `expected no migrations to be applied on second start\n${second.combined}`,
      ).not.toMatch(/Applying migration \S+ \(\d+ statement/);

      // Verify the ledger itself: same rows, same hashes, same applied_at
      // timestamps (none of them should have been re-inserted).
      const afterLedger = await readMigrationLedger(url);
      expect(afterLedger).toEqual(beforeLedger);
    },
    300_000,
  );

  it(
    "exits non-zero before binding when a migration fails",
    async () => {
      const { name, url } = await createTempDb();
      createdDbs.push(name);

      const tempMigrations = mkdtempSync(
        path.join(tmpdir(), "automigrate-broken-"),
      );
      tempDirs.push(tempMigrations);
      cpSync(MIGRATIONS_DIR, tempMigrations, { recursive: true });

      // Append a deliberately broken migration.
      const journalPath = path.join(tempMigrations, "meta", "_journal.json");
      const journal = JSON.parse(
        readFileSync(journalPath, "utf-8"),
      ) as Journal;
      const last = journal.entries[journal.entries.length - 1];
      const nextIdx = (last?.idx ?? -1) + 1;
      const tag = `${String(nextIdx).padStart(4, "0")}_intentional_break`;
      journal.entries.push({
        idx: nextIdx,
        version: last?.version ?? "7",
        when: Date.now(),
        tag,
        breakpoints: true,
      });
      writeFileSync(journalPath, JSON.stringify(journal, null, 2));
      // Reference a column that does not exist so PG rejects the migration.
      writeFileSync(
        path.join(tempMigrations, `${tag}.sql`),
        `ALTER TABLE "users" ADD COLUMN "definitely_not_a_real_col" int NOT NULL DEFAULT (1/0);`,
      );

      const port = await findFreePort();
      const outcome = await runStart({
        url,
        port,
        migrationsFolder: tempMigrations,
        waitForListening: false,
        overallTimeoutMs: 150_000,
      });

      expect(
        outcome.exitCode,
        `expected non-zero exit, got ${outcome.exitCode}\n${outcome.combined}`,
      ).not.toBe(0);
      expect(outcome.exitCode).not.toBeNull();
      // Server must never have advertised that it bound to the port.
      expect(outcome.combined).not.toContain("Server listening");
      // And nothing should actually be listening on the port we picked.
      await expect(isPortAcceptingConnections(port)).resolves.toBe(false);
    },
    180_000,
  );
});

function isFile(p: string): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { statSync } = require("node:fs") as typeof import("node:fs");
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

async function assertUsersTable(url: string, expected: boolean): Promise<void> {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    const res = await c.query<{ exists: boolean }>(
      `SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'users'
      ) AS exists`,
    );
    expect(res.rows[0]?.exists).toBe(expected);
  } finally {
    await c.end();
  }
}

interface MigrationLedgerRow {
  hash: string;
  createdAt: string | null;
  appliedAt: string | null;
}

// Read the drizzle migrations ledger as a stable, comparable snapshot. We
// stringify each timestamp so vitest's deep-equality compares values, not
// Date object identities.
async function readMigrationLedger(url: string): Promise<MigrationLedgerRow[]> {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    const res = await c.query<{
      hash: string;
      created_at: string | null;
      applied_at: Date | null;
    }>(
      `SELECT hash, created_at::text AS created_at, applied_at
         FROM "drizzle"."__drizzle_migrations"
        ORDER BY id ASC`,
    );
    return res.rows.map((r) => ({
      hash: r.hash,
      createdAt: r.created_at,
      appliedAt: r.applied_at == null ? null : r.applied_at.toISOString(),
    }));
  } finally {
    await c.end();
  }
}

async function isPortAcceptingConnections(port: number): Promise<boolean> {
  return await new Promise((resolve) => {
    const sock = net.createConnection({ host: "127.0.0.1", port });
    const done = (v: boolean) => {
      try {
        sock.destroy();
      } catch {}
      resolve(v);
    };
    sock.once("connect", () => done(true));
    sock.once("error", () => done(false));
    sock.setTimeout(500, () => done(false));
  });
}
