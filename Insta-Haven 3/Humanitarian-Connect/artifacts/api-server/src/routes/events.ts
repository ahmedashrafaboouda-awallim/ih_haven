import { Router, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { bus, type BusEvent } from "../lib/events.js";
import { logger } from "../lib/logger.js";
import { crisisAwareLimiter } from "../lib/crisis-aware-limiter.js";

// /events/ack is a write-ish endpoint (clients call it every 25s per
// connection). Apply the same crisis-aware rate envelope used elsewhere so
// it behaves consistently under load and emits X-Crisis-Mode-Multiplier.
const ackLimiter = crisisAwareLimiter({ windowMs: 60_000, baseMax: 240 });

const router: Router = Router();

// ---------------------------------------------------------------------------
// /api/events/stream — Server-Sent Events.
//
// Forwards `network.*`, `crisis.*`, and `ledger.*` topics — all three are
// public-by-design (the ledger is independently exposed via /api/ledger and
// is the source of truth for "don't trust, verify"). Internal topics
// (`dsar.*`, `feedback.*`) stay server-side for audit logging only.
//
// Heartbeat-ack lifecycle:
//   - On connect, server mints a connectionId and emits it in the `hello`
//     event payload.
//   - Client POSTs /api/events/ack { connectionId } every ACK_INTERVAL_MS.
//   - Server reaps any connection whose last ack is older than
//     IDLE_TIMEOUT_MS — this is genuine client liveness (a half-open TCP
//     socket can keep server writes "succeeding" indefinitely).
//
// Polling fallback:
//   - Each event is appended to a small ring buffer keyed by emittedAt.
//   - GET /api/events/recent?since=<isoTs> serves the buffer for clients
//     without EventSource (or behind proxies that strip SSE).
// ---------------------------------------------------------------------------

const PUBLIC_TOPIC_PREFIXES = ["network.", "crisis.", "ledger."];
const PER_IP_CAP = 5;
const HEARTBEAT_MS = 30_000;
const IDLE_TIMEOUT_MS = 60_000;
const ACK_INTERVAL_MS = 25_000; // client should ack at least this often
const RING_BUFFER_SIZE = 200;
const RING_BUFFER_TTL_MS = 5 * 60_000;

const ipConnections = new Map<string, number>();
const ackRegistry = new Map<string, number>(); // connectionId → last ack ms
const ringBuffer: BusEvent[] = [];

bus.on("event", (evt: BusEvent) => {
  if (!isPublicTopic(evt.topic)) return;
  ringBuffer.push(evt);
  if (ringBuffer.length > RING_BUFFER_SIZE) ringBuffer.shift();
});

function clientIp(req: Request): string {
  // req.ip is populated by Express based on `trust proxy` (set in
  // index.ts). Do NOT trust raw x-forwarded-for here — it would let
  // any caller spoof the header and bypass PER_IP_CAP.
  return req.ip || req.socket.remoteAddress || "unknown";
}

function isPublicTopic(topic: string): boolean {
  return PUBLIC_TOPIC_PREFIXES.some((p) => topic.startsWith(p));
}

router.get("/stream", (req: Request, res: Response) => {
  const ip = clientIp(req);
  const current = ipConnections.get(ip) ?? 0;
  if (current >= PER_IP_CAP) {
    res.status(429).json({ error: "too_many_connections", limit: PER_IP_CAP });
    return;
  }
  ipConnections.set(ip, current + 1);

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const connectionId = randomUUID();
  ackRegistry.set(connectionId, Date.now());
  let cleaned = false;
  let heartbeat: NodeJS.Timeout | null = null;
  let idleCheck: NodeJS.Timeout | null = null;

  const safeWrite = (chunk: string): boolean => {
    try {
      return res.write(chunk);
    } catch (err) {
      logger.debug({ err, connectionId }, "SSE write failed (client gone?)");
      cleanup();
      return false;
    }
  };

  const send = (event: BusEvent) => {
    if (!isPublicTopic(event.topic)) return;
    safeWrite(`event: ${event.topic}\n`);
    safeWrite(`data: ${JSON.stringify(event.payload)}\n\n`);
  };

  // Hello event carries the connectionId so the client can begin acking.
  safeWrite(`event: hello\n`);
  safeWrite(
    `data: ${JSON.stringify({
      ok: true,
      connectionId,
      ackEveryMs: ACK_INTERVAL_MS,
      topics: PUBLIC_TOPIC_PREFIXES,
      ts: Date.now(),
    })}\n\n`,
  );

  bus.on("event", send);

  heartbeat = setInterval(() => {
    if (cleaned) return;
    safeWrite(`: keepalive ${Date.now()}\n\n`);
  }, HEARTBEAT_MS);

  // Reaper: client must ack within IDLE_TIMEOUT_MS or we drop the
  // connection. This is true liveness — the ack is a fresh HTTP request
  // from the client, so a half-open TCP socket cannot mask a dead client.
  idleCheck = setInterval(() => {
    if (cleaned) return;
    const lastAck = ackRegistry.get(connectionId) ?? 0;
    if (Date.now() - lastAck > IDLE_TIMEOUT_MS) {
      logger.debug({ ip, connectionId }, "SSE no client ack — reaping");
      cleanup();
    }
  }, Math.min(IDLE_TIMEOUT_MS, HEARTBEAT_MS));

  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    bus.off("event", send);
    ackRegistry.delete(connectionId);
    if (heartbeat) clearInterval(heartbeat);
    if (idleCheck) clearInterval(idleCheck);
    const c = ipConnections.get(ip) ?? 1;
    if (c <= 1) ipConnections.delete(ip);
    else ipConnections.set(ip, c - 1);
    try {
      res.end();
    } catch {
      // ignore
    }
  }

  req.on("close", cleanup);
  req.on("error", cleanup);
  res.on("close", cleanup);
  res.on("error", cleanup);
});

// POST /api/events/ack — client liveness ping.
router.post("/ack", ackLimiter, (req, res) => {
  const id = String(req.body?.connectionId ?? "");
  if (!id || id.length > 64) {
    res.status(400).json({ error: "invalid_connection_id" });
    return;
  }
  if (!ackRegistry.has(id)) {
    // Stream was already reaped; tell client to reconnect.
    res.status(410).json({ error: "stream_gone" });
    return;
  }
  ackRegistry.set(id, Date.now());
  res.json({ ok: true });
});

// GET /api/events/recent?since=<isoTs> — polling fallback.
// Returns events from the ring buffer newer than `since` (default: 60s).
router.get("/recent", (req, res) => {
  const sinceRaw = String(req.query.since ?? "");
  const sinceMs = sinceRaw
    ? new Date(sinceRaw).getTime()
    : Date.now() - 60_000;
  const cutoff = Math.max(sinceMs, Date.now() - RING_BUFFER_TTL_MS);
  const out = ringBuffer.filter((e) => new Date(e.emittedAt).getTime() > cutoff);
  res.json({ events: out, serverTime: new Date().toISOString() });
});

export default router;
