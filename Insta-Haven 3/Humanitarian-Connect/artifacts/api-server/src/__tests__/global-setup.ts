import pg from "pg";

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}

const { Client, Pool } = pg;

function uniqueDbName(): string {
  return `vitest_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
}

async function createIsolatedDatabase(adminUrl: string): Promise<{ name: string; url: string }> {
  const name = uniqueDbName();
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
  } finally {
    await admin.end();
  }
  const u = new URL(adminUrl);
  u.pathname = `/${name}`;
  return { name, url: u.toString() };
}

async function dropIsolatedDatabase(adminUrl: string, name: string): Promise<void> {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(
      `SELECT pg_terminate_backend(pid)
         FROM pg_stat_activity
        WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [name],
    );
    await admin.query(`DROP DATABASE IF EXISTS "${name}"`);
  } finally {
    await admin.end();
  }
}

export default async function setup({
  provide,
}: {
  provide: <K extends "testDatabaseUrl">(key: K, value: string) => void;
}): Promise<() => Promise<void>> {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) {
    throw new Error(
      "DATABASE_URL must be set so vitest can provision an isolated test database. " +
        "Provision a database first (e.g. via Replit's Postgres add-on) and re-run.",
    );
  }

  const { name, url } = await createIsolatedDatabase(adminUrl);

  // Apply the full migration history to the freshly-created database so test
  // suites see the same schema as production. We import @workspace/db lazily
  // *after* the URL is set so its module-scoped Pool binds to the new DB.
  process.env.DATABASE_URL = url;

  const migratePool = new Pool({ connectionString: url });
  try {
    const { runMigrations } = await import("@workspace/db");
    await runMigrations(migratePool, {
      log: () => {
        // Suppress migration noise during test setup; failures still throw.
      },
    });
  } catch (err) {
    // Make sure we don't leak the test database when setup fails.
    await migratePool.end().catch(() => {});
    await dropIsolatedDatabase(adminUrl, name).catch(() => {});
    throw err;
  }
  await migratePool.end();

  // Expose the URL via vitest's `provide` channel as a belt-and-braces
  // backup in case any consumer reads it via `inject("testDatabaseUrl")`
  // instead of relying on inherited environment variables.
  provide("testDatabaseUrl", url);

  return async () => {
    await dropIsolatedDatabase(adminUrl, name);
  };
}
