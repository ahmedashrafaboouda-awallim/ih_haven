import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { db, feedbackDispatchesTable, type FeedbackDispatch } from "@workspace/db";
import { logger } from "./logger.js";

const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 25;
const BASE_BACKOFF_MS = 30_000;
// Send-side timeout MUST be shorter than the lease window so a hung
// provider cannot let another worker re-claim mid-send.
const SEND_TIMEOUT_MS = 20_000;
const LEASE_WINDOW_MS = 60_000;

export interface DispatchProvider {
  send(d: FeedbackDispatch): Promise<{ ok: true } | { ok: false; error: string }>;
}

function maskPhone(p: string): string {
  return p.replace(/\d(?=\d{4})/g, "*");
}

class ConsoleProvider implements DispatchProvider {
  async send(d: FeedbackDispatch) {
    // SECURITY: never log message_preview — it contains PII (beneficiary name)
    // and the raw feedback bearer token. Log only the dispatch metadata.
    logger.info(
      { dispatchId: d.id, channel: d.channel, recipient: maskPhone(d.recipient) },
      "[feedback-dispatch:dev] would deliver feedback link (body redacted)",
    );

    try {
      const scratchDir = path.resolve(process.cwd(), "../../scratch/sms");
      await fs.mkdir(scratchDir, { recursive: true });
      const filename = `sms-${Date.now()}-${d.id}.json`;
      const filepath = path.join(scratchDir, filename);

      const data = {
        id: d.id,
        channel: d.channel,
        recipient: d.recipient,
        messagePreview: d.messagePreview ?? (d as any).message_preview,
        timestamp: new Date().toISOString(),
      };
      await fs.writeFile(filepath, JSON.stringify(data, null, 2), "utf8");
    } catch (err) {
      logger.error({ err, dispatchId: d.id }, "Failed to write mock SMS dispatch");
    }

    return { ok: true as const };
  }
}

class TwilioProvider implements DispatchProvider {
  constructor(
    private sid: string,
    private token: string,
    private from: string,
  ) {}
  async send(d: FeedbackDispatch) {
    const to = d.channel === "whatsapp" ? `whatsapp:${d.recipient}` : d.recipient;
    const body = new URLSearchParams({ To: to, From: this.from, Body: d.messagePreview ?? (d as any).message_preview ?? "" });
    const auth = Buffer.from(`${this.sid}:${this.token}`).toString("base64");
    // Bound the call so it cannot hang past our lease window.
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), SEND_TIMEOUT_MS);
    try {
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${this.sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
        signal: ac.signal,
      });
      if (!res.ok) {
        const text = await res.text();
        return { ok: false as const, error: `twilio_${res.status}: ${text.slice(0, 200)}` };
      }
      return { ok: true as const };
    } catch (err) {
      const msg = (err as { name?: string })?.name === "AbortError" ? "twilio_timeout" : String(err).slice(0, 300);
      return { ok: false as const, error: msg };
    } finally {
      clearTimeout(t);
    }
  }
}

let provider: DispatchProvider | null = null;

export function getDispatchProvider(): DispatchProvider {
  if (provider) return provider;
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (sid && token && from) {
    logger.info("Feedback dispatch provider: twilio");
    provider = new TwilioProvider(sid, token, from);
  } else {
    logger.info("Feedback dispatch provider: console (dev mode — set TWILIO_* env vars for real delivery)");
    provider = new ConsoleProvider();
  }
  return provider;
}

export function setDispatchProvider(p: DispatchProvider | null): void {
  provider = p;
}

function backoffMs(attempts: number): number {
  // Exponential with jitter: 30s, 1m, 2m, 4m, 8m (+/- 25%).
  const base = BASE_BACKOFF_MS * Math.pow(2, Math.max(0, attempts - 1));
  const jitter = base * 0.25 * (Math.random() * 2 - 1);
  return Math.round(base + jitter);
}

/**
 * Outbox worker tick. Atomically claims a batch of due rows using
 * `FOR UPDATE SKIP LOCKED` so multiple processes (and the inline trigger
 * fired from case-close) cannot send the same row twice. Failed sends are
 * rescheduled with exponential backoff via `next_attempt_at`.
 */
export async function processFeedbackDispatchQueue(): Promise<{ sent: number; failed: number }> {
  // Lease-based atomic claim. Each worker generates a unique lease_owner
  // and grabs at most BATCH_SIZE due rows, transitioning them to
  // status='processing' under FOR UPDATE SKIP LOCKED. Two paths feed
  // "due rows":
  //   - status='queued' and next_attempt_at <= now() (normal flow)
  //   - status='processing' and lease_until < now() (recover from a
  //     crashed/hung worker — its lease has expired so we may steal it)
  // Final UPDATEs are guarded by (status='processing' AND lease_owner=me)
  // so a stolen lease cannot be overwritten by the original worker after
  // it eventually returns from a hung send.
  const leaseOwner = randomUUID();
  const claimed = await db.execute<FeedbackDispatch>(sql`
    WITH due AS (
      SELECT id FROM feedback_dispatches
       WHERE attempts < ${MAX_ATTEMPTS}
         AND (
              (status = 'queued' AND next_attempt_at <= now())
           OR (status = 'processing' AND lease_until < now())
         )
       ORDER BY next_attempt_at ASC
       FOR UPDATE SKIP LOCKED
       LIMIT ${BATCH_SIZE}
    )
    UPDATE feedback_dispatches d
       SET status = 'processing',
           lease_owner = ${leaseOwner},
           lease_until = now() + (${LEASE_WINDOW_MS} || ' milliseconds')::interval
      FROM due
     WHERE d.id = due.id
    RETURNING d.*;
  `);
  const due = (claimed.rows ?? []) as unknown as FeedbackDispatch[];

  let sent = 0;
  let failed = 0;
  const p = getDispatchProvider();
  for (const d of due) {
    // Refresh lease right before each send so the lease window covers
    // *this* row's send, not the cumulative batch processing time.
    // Without this, later rows in a large batch could have expired
    // leases before their send starts, and a parallel worker could
    // reclaim and double-send them. The refresh is itself guarded by
    // lease_owner = me — if the lease was already stolen we abort
    // sending this row entirely.
    const refresh = await db.execute(sql`
      UPDATE feedback_dispatches
         SET lease_until = now() + (${LEASE_WINDOW_MS} || ' milliseconds')::interval
       WHERE id = ${d.id}
         AND status = 'processing'
         AND lease_owner = ${leaseOwner}
      RETURNING id
    `);
    if ((refresh.rowCount ?? 0) === 0) {
      logger.warn({ dispatchId: d.id }, "lease lost before send (skipping row)");
      continue;
    }
    const result = await p.send(d);
    if (result.ok) {
      // Guarded finalize: only commit success if WE still own the lease.
      // If the lease was stolen (we ran past lease_until), another worker
      // is responsible and our completion is silently discarded.
      const upd = await db.execute(sql`
        UPDATE feedback_dispatches
           SET status = 'sent',
               sent_at = now(),
               attempts = attempts + 1,
               lease_owner = NULL,
               lease_until = NULL
         WHERE id = ${d.id}
           AND status = 'processing'
           AND lease_owner = ${leaseOwner}
        RETURNING id
      `);
      if ((upd.rowCount ?? 0) > 0) sent += 1;
      else logger.warn({ dispatchId: d.id }, "lease lost during send (success discarded)");
    } else {
      const nextAttempts = d.attempts + 1;
      const isFinal = nextAttempts >= MAX_ATTEMPTS;
      const delay = backoffMs(nextAttempts);
      const upd = await db.execute(sql`
        UPDATE feedback_dispatches
           SET status = ${isFinal ? "failed" : "queued"},
               attempts = ${nextAttempts},
               last_error = ${result.error},
               failed_at = ${isFinal ? sql`now()` : sql`NULL`},
               next_attempt_at = now() + (${delay} || ' milliseconds')::interval,
               lease_owner = NULL,
               lease_until = NULL
         WHERE id = ${d.id}
           AND status = 'processing'
           AND lease_owner = ${leaseOwner}
        RETURNING id
      `);
      if ((upd.rowCount ?? 0) > 0) failed += 1;
      else logger.warn({ dispatchId: d.id }, "lease lost during send (failure discarded)");
    }
  }
  return { sent, failed };
}

let timer: NodeJS.Timeout | null = null;
let inFlight = false;

export function startFeedbackDispatchWorker(intervalMs = 30_000): void {
  if (timer) return;
  timer = setInterval(async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      const r = await processFeedbackDispatchQueue();
      if (r.sent || r.failed) logger.info(r, "feedback dispatch worker tick");
    } catch (err) {
      logger.error({ err }, "feedback dispatch worker error");
    } finally {
      inFlight = false;
    }
  }, intervalMs);
}

export function stopFeedbackDispatchWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
