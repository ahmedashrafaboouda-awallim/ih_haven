import { Queue, Worker, type Job } from "bullmq";
import IORedis from "ioredis";
import { logger } from "./logger.js";

// ---------------------------------------------------------------------------
// Background job queue (BullMQ).
//
// The web process ENQUEUES jobs; a separate dedicated worker process (worker.ts)
// CONSUMES them, keeping heavy work (email fan-out, exports, the match engine)
// off the request path and off the autoscaled web dynos.
//
// Graceful fallback: when REDIS_URL is unset there is no queue, so `enqueue`
// RUNS THE JOB INLINE in-process — identical to the previous fire-and-forget
// behaviour — so local dev and the test suite need no Redis and no worker.
//
// Payloads MUST be JSON-serialisable (they round-trip through Redis). Register a
// handler per job name (see lib/jobs.ts); the same registry drives both the
// inline fallback and the worker.
// ---------------------------------------------------------------------------

const REDIS_URL = process.env.REDIS_URL;
const QUEUE_NAME = "rahmacare-jobs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type JobHandler = (data: any) => Promise<void>;

const handlers = new Map<string, JobHandler>();

/** Register the async handler for a job name. Idempotent (last wins). */
export function registerJobHandler(name: string, handler: JobHandler): void {
  handlers.set(name, handler);
}

export function registeredJobNames(): string[] {
  return [...handlers.keys()];
}

// BullMQ requires a connection with maxRetriesPerRequest: null (it issues
// blocking BRPOPLPUSH-style commands that must not be capped). This is a
// SEPARATE connection from lib/cache's (which caps retries) by design.
let connection: IORedis | null = null;
let queue: Queue | null = null;

if (REDIS_URL) {
  connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
  connection.on("error", (err) => logger.warn({ err: err?.message }, "[queue] redis error"));
  queue = new Queue(QUEUE_NAME, { connection });
  logger.info("[queue] REDIS_URL set — background jobs enqueued to BullMQ");
} else {
  logger.info("[queue] REDIS_URL not set — background jobs run inline in-process");
}

export const isQueueEnabled = (): boolean => queue != null;

async function runInline(name: string, data: unknown): Promise<void> {
  const handler = handlers.get(name);
  if (!handler) {
    logger.error({ name }, "[queue] no handler registered for inline job");
    return;
  }
  try {
    await handler(data);
  } catch (err) {
    logger.error({ err: (err as Error)?.message, name }, "[queue] inline job failed");
  }
}

/**
 * Enqueue a background job, or run it inline when there is no queue (dev/tests +
 * graceful degradation if Redis is unreachable). Safe to `void` — it never
 * rejects; failures are logged. Data must be JSON-serialisable.
 */
export async function enqueue(name: string, data: unknown): Promise<void> {
  if (queue) {
    try {
      await queue.add(name, data, {
        attempts: 5,
        backoff: { type: "exponential", delay: 5_000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      });
      return;
    } catch (err) {
      logger.warn({ err: (err as Error)?.message, name }, "[queue] enqueue failed — running inline");
    }
  }
  await runInline(name, data);
}

/**
 * Start consuming jobs. Called ONLY from the dedicated worker process — never in
 * the web process. Returns null when there is no Redis to connect to.
 */
export function startWorker(concurrency = 5): Worker | null {
  if (!connection) {
    logger.warn("[worker] REDIS_URL not set — no queue to process");
    return null;
  }
  const worker = new Worker(
    QUEUE_NAME,
    async (job: Job) => {
      const handler = handlers.get(job.name);
      if (!handler) throw new Error(`No handler registered for job '${job.name}'`);
      await handler(job.data);
    },
    { connection, concurrency },
  );
  worker.on("failed", (job, err) =>
    logger.error({ jobId: job?.id, name: job?.name, err: err?.message }, "[worker] job failed"),
  );
  worker.on("completed", (job) =>
    logger.info({ jobId: job.id, name: job.name }, "[worker] job completed"),
  );
  logger.info({ concurrency, jobs: registeredJobNames() }, "[worker] processing background jobs");
  return worker;
}

/** Close queue/worker connections (graceful shutdown / test teardown). */
export async function closeQueue(): Promise<void> {
  await queue?.close().catch(() => {});
  await connection?.quit().catch(() => {});
  queue = null;
  connection = null;
}
