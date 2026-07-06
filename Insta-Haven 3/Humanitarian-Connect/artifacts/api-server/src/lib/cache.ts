import Redis from "ioredis";
import { logger } from "./logger.js";

// ---------------------------------------------------------------------------
// Shared application cache with a graceful in-memory fallback.
//
// When REDIS_URL is set we use ONE ioredis connection so cache values AND
// rate-limit counters are shared across every autoscaled instance (the reason
// the per-process Maps used before don't cut it at scale — each instance kept
// its own copy and rebuilt/limited independently). When REDIS_URL is unset,
// every helper degrades to a bounded per-process Map so local dev and the test
// suite run with ZERO external dependencies and identical semantics to before.
//
// Every Redis call is wrapped so a transient Redis outage degrades to a cache
// miss / in-memory write instead of failing the request.
// ---------------------------------------------------------------------------

const REDIS_URL = process.env.REDIS_URL;
// Hard ceiling on the in-memory fallback so a wide key space can't grow the map
// without bound. Insertion order is stable in a Map → oldest-first FIFO evict.
const MEM_MAX_ENTRIES = 5000;

let redis: Redis | null = null;
if (REDIS_URL) {
  redis = new Redis(REDIS_URL, {
    // Keep the offline queue ON (ioredis default) so commands issued during the
    // brief cold-start connect window — including rate-limit-redis's eager Lua
    // script load in RedisStore.init() — queue and flush on connect instead of
    // failing. maxRetriesPerRequest keeps a genuine OUTAGE bounded: a command is
    // rejected after one failed retry (~200ms) rather than hanging, and the
    // try/catch wrappers (cache) + failOpen store (rate limit) then degrade
    // gracefully to in-memory / allow.
    maxRetriesPerRequest: 1,
    connectTimeout: 10_000,
    retryStrategy: (times) => Math.min(times * 200, 5_000),
  });
  redis.on("error", (err) => {
    // Throttled by ioredis internally; log at warn so a Redis blip is visible
    // but never crashes the process (unhandled 'error' on a client would).
    logger.warn({ err: err?.message }, "[cache] redis connection error");
  });
  redis.on("connect", () => logger.info("[cache] redis connected"));
  logger.info("[cache] REDIS_URL set — using shared Redis cache + rate-limit store");
} else {
  logger.info("[cache] REDIS_URL not set — using in-process cache fallback");
}

/** The shared ioredis client, or null when running without Redis. */
export function getRedis(): Redis | null {
  return redis;
}

/** True when a Redis backend is configured (cache + rate-limit are shared). */
export const isRedisEnabled = (): boolean => redis != null;

// ---- in-memory fallback (TTL-aware, FIFO-bounded) -------------------------
const mem = new Map<string, { value: string; expiresAt: number }>();

function memGet(key: string): string | null {
  const hit = mem.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    mem.delete(key);
    return null;
  }
  return hit.value;
}

function memSet(key: string, value: string, ttlSec: number): void {
  mem.delete(key);
  mem.set(key, { value, expiresAt: Date.now() + ttlSec * 1000 });
  while (mem.size > MEM_MAX_ENTRIES) {
    const oldest = mem.keys().next().value;
    if (oldest === undefined) break;
    mem.delete(oldest);
  }
}

/**
 * Read a JSON value. Returns null on miss OR on any Redis error (treated as a
 * miss so the caller recomputes). Note: a cached literal `null` is
 * indistinguishable from a miss — only cache non-null values.
 */
export async function getJSON<T>(key: string): Promise<T | null> {
  try {
    if (redis) {
      const raw = await redis.get(key);
      return raw != null ? (JSON.parse(raw) as T) : null;
    }
  } catch (err) {
    logger.warn({ err: (err as Error)?.message, key }, "[cache] get failed — miss");
    return null;
  }
  const raw = memGet(key);
  return raw != null ? (JSON.parse(raw) as T) : null;
}

/** Write a JSON value with a TTL (seconds). Falls back to in-memory on error. */
export async function setJSON(key: string, value: unknown, ttlSec: number): Promise<void> {
  const raw = JSON.stringify(value);
  try {
    if (redis) {
      await redis.set(key, raw, "EX", ttlSec);
      return;
    }
  } catch (err) {
    logger.warn({ err: (err as Error)?.message, key }, "[cache] set failed — in-memory fallback");
  }
  memSet(key, raw, ttlSec);
}

/** Delete a key (used to bust a cached read after a write). */
export async function del(key: string): Promise<void> {
  try {
    if (redis) {
      await redis.del(key);
      return;
    }
  } catch (err) {
    logger.warn({ err: (err as Error)?.message, key }, "[cache] del failed");
  }
  mem.delete(key);
}

// Per-process single-flight: concurrent callers for the same key await ONE
// build. With the shared value store this bounds cross-instance duplication to
// at most one rebuild per instance per TTL.
const inflight = new Map<string, Promise<unknown>>();

/**
 * Read-through cache: return the cached value, else build it once (deduped
 * per process), store it with the given TTL, and return it. A build error
 * rejects the callers but is never cached.
 */
export async function withCache<T>(key: string, ttlSec: number, build: () => Promise<T>): Promise<T> {
  const cached = await getJSON<T>(key);
  if (cached !== null) return cached;

  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const p = (async () => {
    try {
      const value = await build();
      // Only cache non-null (getJSON can't distinguish null from a miss).
      if (value !== null && value !== undefined) {
        await setJSON(key, value, ttlSec);
      }
      return value;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

/** Close the Redis connection (graceful shutdown / test teardown). */
export async function closeCache(): Promise<void> {
  if (redis) {
    await redis.quit().catch(() => {});
    redis = null;
  }
}
