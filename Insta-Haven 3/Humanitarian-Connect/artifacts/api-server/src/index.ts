import { createRequire } from "node:module";
import path from "node:path";
import {
  pool,
  runMigrations,
  verifyMigrationsApplied,
  MigrationsHashMismatchError,
  MigrationsOutOfDateError,
  EXPECTED_MIGRATION_COUNT,
} from "@workspace/db";
import app from "./app";
import { logger } from "./lib/logger";
import { notifyAdminsOfStaleSchemaDeploy } from "./lib/notifications";
import { registerJobs } from "./lib/jobs.js";
import { isQueueEnabled } from "./lib/queue.js";
import { startPeriodicSchedulers } from "./lib/schedulers.js";
import { seedDemoLedgerIfEmpty } from "./lib/ledger/seed";

const require = createRequire(import.meta.url);
const dbPackageJsonPath = require.resolve("@workspace/db/package.json");
const migrationsFolder = path.join(
  path.dirname(dbPackageJsonPath),
  "migrations",
);

const ARTIFACT_NAME = "api-server";
// How long to give the alert dispatch (admin lookup + email send + retries)
// before we exit anyway. Without this, `process.exit(1)` would race ahead of
// the in-flight HTTP request to Resend and the alert would never leave the
// box. Sized generously to cover sendEmailWithRetry's worst case
// (3 attempts × ~1.5s backoff).
const STALE_SCHEMA_ALERT_TIMEOUT_MS = 15_000;

async function dispatchStaleSchemaAlert(
  err: unknown,
  fallbackReason: "migration_apply_failed",
): Promise<void> {
  let reason: "ledger_mismatch" | "hash_mismatch" | "migration_apply_failed" =
    fallbackReason;
  let expected: number | null = EXPECTED_MIGRATION_COUNT;
  let applied: number | null = null;

  if (err instanceof MigrationsOutOfDateError) {
    reason = "ledger_mismatch";
    expected = err.expected;
    applied = err.applied;
  } else if (err instanceof MigrationsHashMismatchError) {
    reason = "hash_mismatch";
    // The verifier's hash comparison only runs after the row-count check
    // passes, so by definition applied === expected when we land here.
    // Surface that explicitly so the alert email is consistent across
    // failure reasons instead of rendering "Applied migrations:" only
    // for ledger_mismatch.
    applied = EXPECTED_MIGRATION_COUNT;
  }

  const errorMessage = err instanceof Error ? err.message : String(err);

  const dispatch = notifyAdminsOfStaleSchemaDeploy({
    artifact: ARTIFACT_NAME,
    reason,
    expectedMigrationCount: expected,
    appliedMigrationCount: applied,
    errorMessage,
    occurredAt: new Date(),
  }).catch((alertErr) => {
    // Never let the alert path mask the original migration error or
    // prevent the process from exiting — just log loudly.
    logger.error(
      { err: alertErr },
      "Failed to dispatch stale-schema deploy alert to admins",
    );
  });

  // Race the dispatch against a hard timeout so a wedged Resend call
  // can't keep the failed deploy hanging open indefinitely.
  await Promise.race([
    dispatch,
    new Promise<void>((resolve) =>
      setTimeout(() => {
        logger.warn(
          { timeoutMs: STALE_SCHEMA_ALERT_TIMEOUT_MS },
          "Stale-schema deploy alert dispatch did not finish before timeout; exiting anyway",
        );
        resolve();
      }, STALE_SCHEMA_ALERT_TIMEOUT_MS),
    ),
  ]);
}

try {
  await runMigrations(pool, {
    migrationsFolder,
    log: (msg) => logger.info(msg),
  });
} catch (err) {
  logger.fatal(
    { err },
    "Database migrations failed - refusing to start server",
  );
  await dispatchStaleSchemaAlert(err, "migration_apply_failed");
  process.exit(1);
}

// Belt-and-braces probe: even when runMigrations() reports success, the
// bundled journal may not match the ledger (e.g. devDependencies got
// pruned so the migrations folder shipped without recent files, or a row
// was hand-inserted into __drizzle_migrations). Refuse to start in that
// case and alert admins out-of-band so the broken deploy is visible
// without anyone tailing the deploy logs.
//
// In non-production we DOWNGRADE the failure to a loud warning. Local
// dev databases routinely accumulate orphan ledger rows (rolled-back
// branches, deleted migrations during prototyping, schema squashes)
// that have no operational impact, and refusing to boot the dev API
// server every time would block all downstream work without giving
// developers a quick recovery path. Production keeps the original
// fatal-exit + admin-alert behaviour from task #142.
const verifyIsFatal = process.env["NODE_ENV"] === "production";
try {
  await verifyMigrationsApplied(pool, { migrationsFolder });
} catch (err) {
  if (verifyIsFatal) {
    logger.fatal(
      { err },
      "Database schema verification failed - refusing to start server",
    );
    await dispatchStaleSchemaAlert(err, "migration_apply_failed");
    process.exit(1);
  }
  logger.warn(
    { err },
    "Database schema verification reported drift; continuing because NODE_ENV !== 'production'. Resolve the drift before deploying.",
  );
}

if (process.env["NODE_ENV"] === "production") {
  const REQUIRED_ENV_VARS = [
    "DATABASE_URL",
    "SESSION_SECRET",
    "PORT",
  ];
  const missing = REQUIRED_ENV_VARS.filter((k) => !process.env[k]);
  if (missing.length > 0) {
    logger.fatal(
      { missing },
      "Required environment variables are not set — refusing to start in production",
    );
    process.exit(1);
  }

  // Dev-only escape hatches must never be active in production. A leaked dev
  // .env (DISABLE_RATE_LIMIT / BILLING_MOCK / EMAIL_MOCK = true) would silently
  // disable all rate limiting, stop charging customers, or divert every
  // security/transactional email to a scratch dir, so refuse to boot instead.
  const DANGEROUS_DEV_FLAGS = [
    "DISABLE_RATE_LIMIT",
    "BILLING_MOCK",
    "EMAIL_MOCK",
  ];
  const enabledDevFlags = DANGEROUS_DEV_FLAGS.filter(
    (k) => process.env[k] === "true",
  );
  if (enabledDevFlags.length > 0) {
    logger.fatal(
      { enabledDevFlags },
      "Dev-only flags are enabled in production — refusing to start. Unset them.",
    );
    process.exit(1);
  }

  const RECOMMENDED_ENV_VARS = [
    "PRIVATE_OBJECT_DIR",
    "AI_INTEGRATIONS_ANTHROPIC_API_KEY",
    "NVIDIA_API_KEY",
    // Without these, every transactional/security email (password reset,
    // email-change verification, partner approval) is silently dropped.
    "RESEND_API_KEY",
    "NOTIFICATION_FROM_EMAIL",
    // Without this the public /donate path falls back to a mock that records
    // donations as 'paid' (a simulated demo gift) WITHOUT charging and emails a
    // receipt — set it (or disable public giving) before taking real donations
    // in production.
    "STRIPE_SECRET_KEY",
  ];
  const unset = RECOMMENDED_ENV_VARS.filter((k) => !process.env[k]);
  if (unset.length > 0) {
    logger.warn(
      { unset },
      "Recommended environment variables are not set — some features will be unavailable",
    );
  }

  // If real Stripe billing is wired up (STRIPE_SECRET_KEY present and the mock
  // escape hatch is off), STRIPE_WEBHOOK_SECRET is mandatory: without it the
  // /api/giving/webhook handler can't HMAC-verify Stripe's signature, so the
  // checkout.session.completed event is rejected and the donation row is never
  // promoted out of 'pending' — the gift is charged but stays stuck forever.
  // Treat the misconfiguration as fatal at boot, mirroring the required-secret
  // checks above, rather than discovering it only after a donor pays.
  if (
    process.env["STRIPE_SECRET_KEY"] &&
    process.env["BILLING_MOCK"] !== "true" &&
    !process.env["STRIPE_WEBHOOK_SECRET"]
  ) {
    logger.fatal(
      "STRIPE_SECRET_KEY is set with live billing but STRIPE_WEBHOOK_SECRET is missing — the donation webhook cannot verify Stripe signatures and donations would stay 'pending' forever. Refusing to start in production.",
    );
    process.exit(1);
  }
}

const rawPort = process.env["PORT"];

if (!rawPort) {
  logger.error("PORT environment variable is required");
  process.exit(1);
}

const port = Number.parseInt(rawPort, 10);

if (Number.isNaN(port) || port <= 0) {
  logger.error({ rawPort }, "PORT must be a positive integer");
  process.exit(1);
}

// Global Express error net. `app` is imported fully configured (all routes +
// the 404 fall-through are registered in app.ts), so mounting this 4-arg
// error-handling middleware here places it AFTER every route — exactly where
// Express requires it. Without it, a synchronous throw or rejected promise
// surfaced via next(err) in any handler would hit Express's default handler,
// which leaks the stack trace in the response body. Log the full error
// server-side and return a generic 500 JSON (no internals in prod), matching
// the i18n error shape used elsewhere (404 handler / rate-limit message).
app.use(
  (
    err: unknown,
    req: import("express").Request,
    res: import("express").Response,
    next: import("express").NextFunction,
  ) => {
    // If headers already went out, defer to Express to close the connection.
    if (res.headersSent) {
      return next(err);
    }
    logger.error({ err, method: req.method, url: req.path }, "Unhandled error in request handler");
    res.status(500).json({
      error: "Internal Server Error",
      messageEn: "Something went wrong. Please try again.",
      messageAr: "حَدَثَ خَطَأ ما. يُرجى المُحاوَلة مُجَدَّدًا.",
    });
  },
);

const server = app.listen(port, () => {
  logger.info({ port }, "Server listening");
  // Register background-job handlers so the inline fallback works when there is
  // no Redis/worker (dev/tests). With a worker running, the web process only
  // enqueues — the worker (which also calls registerJobs) does the work.
  registerJobs();

  // Periodic schedulers must run on exactly one process. If a queue/worker is
  // configured (REDIS_URL), the dedicated worker owns them — skip here so they
  // don't run on every autoscaled web instance. Otherwise run them in-process.
  if (isQueueEnabled()) {
    logger.info("[web] queue configured — periodic schedulers run in the worker process, not here");
  } else {
    startPeriodicSchedulers("web");
  }
  // Demo seed runs after the listener is up so missing platform key in dev
  // surfaces a clear log line rather than blocking boot.
  seedDemoLedgerIfEmpty().catch((err) =>
    logger.error({ err }, "Demo ledger seed failed (non-fatal)"),
  );
});

server.on("error", (err) => {
  logger.error({ err }, "Failed to start server");
  process.exit(1);
});

// Graceful shutdown. Every deploy/rolling-restart sends SIGTERM; without a
// handler the process is hard-killed, severing in-flight requests and leaking
// the pg pool's connections (which Postgres only reaps after its own timeout).
// On signal: stop accepting new connections, let in-flight requests drain via
// server.close(), then end the pool and exit cleanly.
let shuttingDown = false;
const SHUTDOWN_TIMEOUT_MS = 10_000;
const shutdown = (sig: NodeJS.Signals | "uncaughtException", exitCode = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ sig }, "Received shutdown signal — draining connections");
  // Hard ceiling: if draining stalls (e.g. a long-lived/keep-alive request),
  // force-exit so the orchestrator isn't left waiting. unref() so this timer
  // never keeps the process alive on its own once the clean path finishes.
  const forceExit = setTimeout(() => {
    logger.error(
      { timeoutMs: SHUTDOWN_TIMEOUT_MS },
      "Graceful shutdown timed out — forcing exit",
    );
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();
  server.close(async () => {
    try {
      await pool.end();
    } catch (err) {
      logger.error({ err }, "Failed to close database pool during shutdown");
    }
    logger.info("Shutdown complete");
    process.exit(exitCode);
  });
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// Global error net. A single unhandled rejection or uncaught exception would
// otherwise tear the process down with no log line (or, on older Node, leave a
// rejection silently dangling). Log loudly via the structured logger so the
// failure is visible. For uncaughtException the process is in an undefined
// state, so we drain best-effort and exit non-zero to let the orchestrator
// restart a clean instance.
process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason }, "unhandledRejection");
});
process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "uncaughtException — shutting down");
  // Process state is undefined after an uncaught exception — drain best-effort
  // then exit NON-ZERO so the orchestrator restarts a clean instance (the
  // signal path exits 0; this fatal path must not).
  shutdown("uncaughtException", 1);
});
