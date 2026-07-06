// Dedicated background-job worker process.
//
// Run as a SINGLE instance separate from the autoscaled web dynos (see
// docs/caching-and-cdn.md / the deployment notes). It consumes the BullMQ queue
// and, over time, will also own the repeatable/singleton jobs (match engine,
// cleanups) that must run exactly once rather than on every web instance.
//
// Requires REDIS_URL. Without it there is nothing to process and the worker
// exits non-zero so the platform surfaces the misconfiguration.
import { logger } from "./lib/logger.js";
import { startWorker, closeQueue, isQueueEnabled } from "./lib/queue.js";
import { registerJobs } from "./lib/jobs.js";
import { startPeriodicSchedulers } from "./lib/schedulers.js";

registerJobs();

const worker = startWorker(Number(process.env.WORKER_CONCURRENCY) || 5);

if (!worker || !isQueueEnabled()) {
  logger.error("[worker] REDIS_URL is not set — the worker has no queue to process. Exiting.");
  process.exit(1);
}

// The worker is the SINGLE process that owns the periodic schedulers (match
// pass, cleanups, feedback outbox, DSAR sweep, Merkle anchor) — the web dynos
// skip them under autoscale to avoid duplicate runs.
startPeriodicSchedulers("worker");

logger.info("[worker] started");

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "[worker] shutting down");
  try {
    await worker?.close();
    await closeQueue();
  } finally {
    process.exit(0);
  }
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
