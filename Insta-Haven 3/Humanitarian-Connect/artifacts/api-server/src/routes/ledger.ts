import { Router, type Request, type Response } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import {
  db,
  ledgerEventsTable,
  merkleAnchorsTable,
  platformKeysTable,
  LEDGER_EVENT_TYPES,
} from "@workspace/db";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import { logger } from "../lib/logger.js";
import { bus, type BusEvent } from "../lib/events.js";
import { recomputeHash } from "../lib/ledger/service.js";
import { verifyHex } from "../lib/ledger/crypto.js";
import { anchorDate } from "../lib/ledger/anchor.js";
import { buildInclusionProof, verifyInclusion } from "../lib/ledger/merkle.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";

const router: Router = Router();

const listLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const verifyLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

// ---------------------------------------------------------------------------
// GET /api/ledger
//
// Public, paginated descending list of events. Cursor-based: pass the
// `sequenceNumber` of the last item you saw in `?before=`.
// ---------------------------------------------------------------------------
const listQuery = z.object({
  type: z.enum(LEDGER_EVENT_TYPES).optional(),
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

router.get("/", listLimiter, async (req: Request, res: Response) => {
  const parsed = listQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_query", issues: parsed.error.issues });
    return;
  }
  const { type, before, limit } = parsed.data;
  const conds = [];
  if (type) conds.push(eq(ledgerEventsTable.type, type));
  if (before) conds.push(lt(ledgerEventsTable.sequenceNumber, before));
  const rows = await db
    .select()
    .from(ledgerEventsTable)
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(desc(ledgerEventsTable.sequenceNumber))
    .limit(limit);

  const headRow = await db
    .select({ seq: ledgerEventsTable.sequenceNumber })
    .from(ledgerEventsTable)
    .orderBy(desc(ledgerEventsTable.sequenceNumber))
    .limit(1);

  res.json({
    events: rows,
    nextCursor: rows.length === limit ? rows[rows.length - 1]!.sequenceNumber : null,
    headSequence: headRow[0]?.seq ?? 0,
  });
});

// ---------------------------------------------------------------------------
// GET /api/ledger/stream
//
// Dedicated SSE stream for ledger events. On connect, replays the most
// recent 50 events as `event: ledger.<type>` then forwards live emits.
//
// Defenses against half-open / hostile clients:
//   - Per-IP concurrency cap (refused with 429 when exceeded).
//   - Per-connection absolute idle reap (closes if a write hasn't been
//     ack'd by the kernel within IDLE_REAP_MS).
//   - Hard maximum lifetime so even cooperative clients reconnect and
//     release the bus listener periodically.
// ---------------------------------------------------------------------------
const STREAM_BACKFILL = 50;
const HEARTBEAT_MS = 30_000;
const IDLE_REAP_MS = 90_000;
const MAX_LIFETIME_MS = 60 * 60_000; // 1 hour
const MAX_CONNECTIONS_PER_IP = 4;
const MAX_TOTAL_CONNECTIONS = 500;

const sseConnectionsByIp = new Map<string, number>();
let sseTotalConnections = 0;

function clientIp(req: Request): string {
  // req.ip is resolved by Express via `trust proxy = 1` (app.ts). Do NOT trust
  // raw x-forwarded-for — a client could spoof its first hop to bypass the
  // per-IP SSE connection cap. Mirrors routes/events.ts.
  return req.ip || req.socket.remoteAddress || "unknown";
}

router.get("/stream", async (req: Request, res: Response) => {
  const ip = clientIp(req);
  const ipCount = sseConnectionsByIp.get(ip) ?? 0;
  if (sseTotalConnections >= MAX_TOTAL_CONNECTIONS || ipCount >= MAX_CONNECTIONS_PER_IP) {
    res.status(429).json({ error: "too_many_connections" });
    return;
  }
  sseConnectionsByIp.set(ip, ipCount + 1);
  sseTotalConnections += 1;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let cleaned = false;
  let heartbeat: NodeJS.Timeout | null = null;
  let idleReaper: NodeJS.Timeout | null = null;
  let lifetimeReaper: NodeJS.Timeout | null = null;
  let lastFlushOk = Date.now();

  const safeWrite = (chunk: string): boolean => {
    try {
      const ok = res.write(chunk);
      // res.write returns false when the kernel buffer is full. A healthy
      // client drains and emits 'drain'; a half-open one never does, and
      // the idle reaper below catches it.
      if (ok) lastFlushOk = Date.now();
      return ok;
    } catch (err) {
      logger.debug({ err }, "ledger SSE write failed (client gone?)");
      cleanup();
      return false;
    }
  };

  const send = (evt: BusEvent) => {
    if (!evt.topic.startsWith("ledger.")) return;
    safeWrite(`event: ${evt.topic}\n`);
    safeWrite(`data: ${JSON.stringify(evt.payload)}\n\n`);
  };

  res.on("drain", () => {
    lastFlushOk = Date.now();
  });

  try {
    const backfill = await db
      .select()
      .from(ledgerEventsTable)
      .orderBy(desc(ledgerEventsTable.sequenceNumber))
      .limit(STREAM_BACKFILL);
    safeWrite(`event: ledger.backfill\n`);
    safeWrite(`data: ${JSON.stringify({ events: backfill })}\n\n`);
  } catch (err) {
    logger.error({ err }, "ledger backfill failed");
  }

  bus.on("event", send);

  heartbeat = setInterval(() => {
    if (cleaned) return;
    safeWrite(`: keepalive ${Date.now()}\n\n`);
  }, HEARTBEAT_MS);

  idleReaper = setInterval(() => {
    if (cleaned) return;
    if (Date.now() - lastFlushOk > IDLE_REAP_MS) {
      logger.debug({ ip }, "ledger SSE idle-reaped");
      cleanup();
    }
  }, IDLE_REAP_MS / 2);

  lifetimeReaper = setTimeout(() => {
    logger.debug({ ip }, "ledger SSE max-lifetime reached, closing");
    cleanup();
  }, MAX_LIFETIME_MS);

  function cleanup(): void {
    if (cleaned) return;
    cleaned = true;
    if (heartbeat) clearInterval(heartbeat);
    if (idleReaper) clearInterval(idleReaper);
    if (lifetimeReaper) clearTimeout(lifetimeReaper);
    bus.off("event", send);
    sseTotalConnections = Math.max(0, sseTotalConnections - 1);
    const cur = sseConnectionsByIp.get(ip) ?? 0;
    if (cur <= 1) sseConnectionsByIp.delete(ip);
    else sseConnectionsByIp.set(ip, cur - 1);
    try {
      res.end();
    } catch {
      /* socket already closed */
    }
  }

  req.on("close", cleanup);
  req.on("error", cleanup);
});

// ---------------------------------------------------------------------------
// GET /api/ledger/anchors
// GET /api/ledger/anchors/:date/proof/:eventId
// ---------------------------------------------------------------------------
router.get("/anchors", listLimiter, async (_req, res) => {
  const rows = await db
    .select()
    .from(merkleAnchorsTable)
    .orderBy(desc(merkleAnchorsTable.anchorDate))
    .limit(180);
  res.json({ anchors: rows });
});

router.get("/anchors/:date/proof/:eventId", verifyLimiter, async (req, res) => {
  const dateIso = String(req.params.date);
  const eventId = String(req.params.eventId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    res.status(400).json({ error: "invalid_date" });
    return;
  }
  const anchorRows = await db
    .select()
    .from(merkleAnchorsTable)
    .where(eq(merkleAnchorsTable.anchorDate, dateIso))
    .limit(1);
  const anchor = anchorRows[0];
  if (!anchor) {
    res.status(404).json({ error: "anchor_not_found" });
    return;
  }
  const start = new Date(`${dateIso}T00:00:00.000Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60_000);
  const events = await db
    .select({ id: ledgerEventsTable.id, hash: ledgerEventsTable.hash, sequenceNumber: ledgerEventsTable.sequenceNumber })
    .from(ledgerEventsTable)
    .where(
      and(
        sql`${ledgerEventsTable.createdAt} >= ${start}`,
        sql`${ledgerEventsTable.createdAt} < ${end}`,
      ),
    )
    .orderBy(ledgerEventsTable.sequenceNumber);
  const idx = events.findIndex((e) => e.id === eventId);
  if (idx < 0) {
    res.status(404).json({ error: "event_not_in_anchor" });
    return;
  }
  const leafHash = events[idx]!.hash;
  const proof = buildInclusionProof(events.map((e) => e.hash), idx);
  const ok = verifyInclusion(leafHash, proof, anchor.rootHash);
  res.json({
    anchorDate: dateIso,
    rootHash: anchor.rootHash,
    eventId,
    leafHash,
    proof: proof.steps,
    valid: ok,
  });
});

// ---------------------------------------------------------------------------
// GET /.well-known/rahmacare-pubkey
// (mounted on the app root, not under /api)
// ---------------------------------------------------------------------------
export const wellKnownRouter: Router = Router();
wellKnownRouter.get("/rahmacare-pubkey", async (_req, res) => {
  const keys = await db
    .select()
    .from(platformKeysTable)
    .orderBy(desc(platformKeysTable.createdAt));
  res.json({
    keys: keys.map((k) => ({
      id: k.id,
      algorithm: k.algorithm,
      publicKeyHex: k.publicKeyHex,
      status: k.status,
      createdAt: k.createdAt,
      rotatedAt: k.rotatedAt,
    })),
  });
});

// ---------------------------------------------------------------------------
// GET /api/ledger/:id  (must come AFTER the named routes above)
// GET /api/ledger/:id/verify
// ---------------------------------------------------------------------------
router.get("/:id/verify", verifyLimiter, async (req, res) => {
  const id = String(req.params.id);
  const rows = await db.select().from(ledgerEventsTable).where(eq(ledgerEventsTable.id, id)).limit(1);
  const event = rows[0];
  if (!event) {
    res.status(404).json({ error: "event_not_found" });
    return;
  }
  const recomputed = recomputeHash({
    sequenceNumber: event.sequenceNumber,
    type: event.type,
    actorOrgId: event.actorOrgId,
    subject: event.subject,
    previousHash: event.previousHash,
  });
  const hashOk = recomputed === event.hash;
  const keyRows = await db
    .select()
    .from(platformKeysTable)
    .where(eq(platformKeysTable.id, event.signingKeyId))
    .limit(1);
  const signingKey = keyRows[0];
  const signatureOk = signingKey
    ? await verifyHex(signingKey.publicKeyHex, event.signature, event.hash)
    : false;
  res.json({
    id: event.id,
    sequenceNumber: event.sequenceNumber,
    storedHash: event.hash,
    recomputedHash: recomputed,
    hashOk,
    signatureOk,
    chainOk: hashOk && signatureOk,
    signingKey: signingKey
      ? { id: signingKey.id, publicKeyHex: signingKey.publicKeyHex, status: signingKey.status }
      : null,
  });
});

router.get("/:id", listLimiter, async (req, res) => {
  const id = String(req.params.id);
  const rows = await db.select().from(ledgerEventsTable).where(eq(ledgerEventsTable.id, id)).limit(1);
  const event = rows[0];
  if (!event) {
    res.status(404).json({ error: "event_not_found" });
    return;
  }
  res.json({ event });
});

// Admin: trigger an anchor build for a specific date (idempotent). Mostly
// useful for backfill testing. Gated to super_admin to prevent
// unauthenticated callers from triggering signing work or overwriting
// anchor state.
router.post(
  "/anchors/:date/build",
  requireAuth,
  requireRole("super_admin"),
  verifyLimiter,
  async (req, res) => {
    const dateIso = String(req.params.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
      res.status(400).json({ error: "invalid_date" });
      return;
    }
    const result = await anchorDate(dateIso);
    res.json({ date: dateIso, ...result });
  },
);

export default router;
