import { Router } from "express";
import { z } from "zod/v4";
import { randomUUID, createHash } from "node:crypto";
import rateLimit from "express-rate-limit";

/**
 * Family Bridge — Privacy-preserving Set Intersection (PSI) lite for
 * family reunification.
 *
 * The conventional reunification flow stores names + last-known location
 * in the database for staff-mediated matching. Many displaced families
 * cannot or will not surrender that information to a server they don't
 * control — they fear it could be subpoenaed, leaked, or weaponised.
 *
 * Family Bridge accepts only client-side hashes of "match keys" (e.g.
 * canonicalised first-name + father-name + birth-year + last-area). Two
 * sides reach the same hash if and only if they describe the same person.
 * The server never sees the underlying values; it only checks for hash
 * collisions in a short-lived in-memory pool.
 *
 * Storage characteristics:
 *  - Pure in-memory; nothing persisted, nothing logged.
 *  - 24h TTL per submission, swept lazily on read/write.
 *  - Each submission gets an opaque `sessionToken` the client polls with.
 *
 * This is intentionally lighter than full cryptographic PSI (we don't
 * need oblivious transfer for a humanitarian demo), but the privacy
 * guarantee — "the server never learns identities of non-matched
 * submitters" — is preserved as long as clients use a sufficient number
 * of bits in their match-key.
 */

const router = Router();

const submitLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});
const pollLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_POOL = 5000;
const MAX_HASHES_PER_SUBMISSION = 8;

type Side = "looking_for" | "i_am_here";

interface Submission {
  sessionToken: string;
  side: Side;
  hashes: string[]; // 64-char hex sha-256
  hint: string; // optional non-PII region/age-bucket for display only
  createdAt: number;
  matches: string[]; // sessionTokens of opposite-side hits
}

const pool = new Map<string, Submission>();

function sweep(): void {
  const cutoff = Date.now() - TTL_MS;
  for (const [k, v] of pool) {
    if (v.createdAt < cutoff) pool.delete(k);
  }
  // Hard cap to defend against accidental flooding
  if (pool.size > MAX_POOL) {
    const sorted = Array.from(pool.entries()).sort(
      (a, b) => a[1].createdAt - b[1].createdAt,
    );
    const drop = sorted.slice(0, pool.size - MAX_POOL);
    for (const [k] of drop) pool.delete(k);
  }
}

function rebuildMatches(sub: Submission): void {
  const hits = new Set<string>();
  for (const other of pool.values()) {
    if (other.sessionToken === sub.sessionToken) continue;
    if (other.side === sub.side) continue;
    for (const h of sub.hashes) {
      if (other.hashes.includes(h)) {
        hits.add(other.sessionToken);
        // Also surface this submission to the other side
        if (!other.matches.includes(sub.sessionToken)) {
          other.matches.push(sub.sessionToken);
        }
        break;
      }
    }
  }
  sub.matches = Array.from(hits);
}

const submitSchema = z.object({
  side: z.enum(["looking_for", "i_am_here"]),
  hashes: z
    .array(
      z
        .string()
        .regex(/^[a-f0-9]{64}$/i, "must be 64-char hex sha-256"),
    )
    .min(1)
    .max(MAX_HASHES_PER_SUBMISSION),
  hint: z.string().trim().max(120).optional().default(""),
});

router.post("/submit", submitLimiter, (req, res) => {
  const parsed = submitSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  sweep();
  const sessionToken = createHash("sha256")
    .update(randomUUID() + ":" + Date.now())
    .digest("hex")
    .slice(0, 32);
  const sub: Submission = {
    sessionToken,
    side: parsed.data.side,
    hashes: parsed.data.hashes.map((h) => h.toLowerCase()),
    hint: parsed.data.hint,
    createdAt: Date.now(),
    matches: [],
  };
  pool.set(sessionToken, sub);
  rebuildMatches(sub);
  res.status(201).json({
    sessionToken,
    expiresAt: new Date(sub.createdAt + TTL_MS).toISOString(),
    matchCount: sub.matches.length,
    poolSize: pool.size,
  });
});

router.get("/poll/:sessionToken", pollLimiter, (req, res) => {
  sweep();
  const token = String(req.params.sessionToken || "").toLowerCase();
  const sub = pool.get(token);
  if (!sub) {
    res.status(404).json({ error: "NotFound", message: "Session expired or never existed" });
    return;
  }
  // Re-scan in case new opposite-side hashes arrived after submission
  rebuildMatches(sub);
  const counterparties = sub.matches
    .map((t) => pool.get(t))
    .filter((m): m is Submission => !!m)
    .map((m) => ({
      counterpartyToken: m.sessionToken,
      side: m.side,
      hint: m.hint,
      sharedHashCount: m.hashes.filter((h) => sub.hashes.includes(h)).length,
      submittedAt: new Date(m.createdAt).toISOString(),
    }));
  res.json({
    sessionToken: sub.sessionToken,
    side: sub.side,
    matchCount: counterparties.length,
    counterparties,
    expiresAt: new Date(sub.createdAt + TTL_MS).toISOString(),
  });
});

router.delete("/:sessionToken", pollLimiter, (req, res) => {
  const token = String(req.params.sessionToken || "").toLowerCase();
  const existed = pool.delete(token);
  res.json({ deleted: existed });
});

router.get("/stats", pollLimiter, (_req, res) => {
  sweep();
  let lookingFor = 0;
  let iAmHere = 0;
  for (const s of pool.values()) {
    if (s.side === "looking_for") lookingFor++;
    else iAmHere++;
  }
  res.json({
    activeSubmissions: pool.size,
    lookingFor,
    iAmHere,
    ttlHours: 24,
  });
});

export default router;
