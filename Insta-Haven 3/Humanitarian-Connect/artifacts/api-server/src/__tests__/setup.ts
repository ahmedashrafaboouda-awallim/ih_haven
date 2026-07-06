import { inject } from "vitest";
import { registerJobs } from "../lib/jobs.js";

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || "test_resend_key_for_vitest";
process.env.NOTIFICATION_FROM_EMAIL =
  process.env.NOTIFICATION_FROM_EMAIL || "Rahma Care <test@example.com>";
process.env.PORT = process.env.PORT || "0";
process.env.NODE_ENV = "test";
// Tests issue many writes (incl. to write-rate-limited prefixes like
// /api/civil-registry) against a shared in-process limiter; disable rate
// limiting so suites don't spuriously 429. (No test asserts 429.) Must be set
// before app.ts is imported, since the limiter reads it at module load.
process.env.DISABLE_RATE_LIMIT = "true";

// `globalSetup` provisions a throwaway Postgres database and exposes its
// connection URL via `provide("testDatabaseUrl", ...)`. Workers normally
// inherit the mutated DATABASE_URL through the parent vitest process env,
// but we re-apply it here defensively so a misconfigured pool (e.g. a fork
// that was spawned before globalSetup mutated env) can never accidentally
// connect to the dev database.
const testDatabaseUrl = inject("testDatabaseUrl");
if (!testDatabaseUrl) {
  throw new Error(
    "Vitest globalSetup did not provision an isolated test database. " +
      "Refusing to fall back to DATABASE_URL to avoid corrupting dev data.",
  );
}
process.env.DATABASE_URL = testDatabaseUrl;

// Register background-job handlers so the queue's inline fallback (no REDIS_URL
// in tests) runs the real handlers in-process, matching production behaviour.
registerJobs();
