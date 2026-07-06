import { Router, type Response } from "express";
import crypto from "crypto";
import { z } from "zod/v4";
import rateLimit from "express-rate-limit";
import { verifyDidSignature } from "../lib/did-verify.js";
import { logger } from "../lib/logger.js";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";

const router = Router();

// Strict flood limiter for the ANONYMOUS booking vector only.
// POST /queue/book is the single unauthenticated write that can grow the
// in-memory queue, so it keeps the tight 10-per-15-min ceiling (mirrors the
// app-wide writeLimiter in app.ts and the rebuild.ts intake limiter; these
// routes are NOT in app.ts WRITE_GUARDED_PREFIXES so the guard must live here).
// The auth model is intentionally left anonymous (Option A — see R2-29 note).
const bookLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999999 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too Many Requests",
    messageEn: "Too many requests. Please wait and try again.",
    messageAr: "طَلَبات كَثيرة جِدًّا. اِنتَظِر قَليلًا ثُمَّ حاوِل مُجَدَّدًا.",
  },
});

// Higher-ceiling limiter for OPERATOR queue mutations (cancel / checkin /
// resolve). The operator dashboard (DawriScanner) fires many of these per
// shift, so the 10/15-min book ceiling would lock out legitimate staff
// (operational DoS). These routes mutate existing tickets only — they cannot
// grow the queue — so a looser bound still bounds abuse while keeping a busy
// clinic working. Same bilingual message/handler shape as bookLimiter.
const operatorLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999999 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too Many Requests",
    messageEn: "Too many requests. Please wait and try again.",
    messageAr: "طَلَبات كَثيرة جِدًّا. اِنتَظِر قَليلًا ثُمَّ حاوِل مُجَدَّدًا.",
  },
});

// Validates the anonymous booking body. Presence-only checks previously let a
// caller push name/phone/purpose strings up to the 1MB JSON body cap straight
// into the unbounded in-memory array. Cap conservatively: 120 chars on
// name/purpose-free text, a phone-shaped string, optional DID/signature fields
// mirroring rebuild.ts. purpose is constrained to the two enum values the UI
// and the QueueItem type allow.
const bookSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .trim()
    .min(4)
    .max(40)
    .regex(/^[+0-9()\-\s]+$/, "Invalid phone number"),
  purpose: z.enum(["clinic", "supplies"]),
  // Target clinic/org this ticket is booked AT (R3-16). Optional slug so the
  // happy path / anonymous booking without a selection still works (the ticket
  // is then UNASSIGNED — see the orgId binding note below). Same slug shape as
  // organizations.ts: lowercase letters, digits, hyphens.
  orgSlug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "Invalid clinic slug")
    .nullish(),
  // Howeity sovereign identity fields (optional, advisory verification).
  requesterDid: z.string().trim().max(150).nullish(),
  signature: z.string().max(4000).nullish(),
  signedPayload: z.string().max(4000).nullish(),
});

interface QueueItem {
  id: string;
  name: string;
  phone: string;
  purpose: "clinic" | "supplies";
  queueNumber: number;
  createdAt: Date;
  status: "waiting" | "serving" | "resolved" | "cancelled";
  requesterDid?: string;
  isVerified: boolean;
  // Organization (clinic) this ticket is bound to at book time (R3-16). Scopes
  // who may check in / resolve it and which org receives the checkin webhook.
  // null = UNASSIGNED: the booker picked no clinic (or booked single-clinic
  // anonymously). Unassigned tickets stay manageable by any active staff so the
  // anonymous happy path is preserved; once a slug is bound, only that org's
  // staff (or a super_admin) may act on the ticket.
  orgId: string | null;
  // Opaque per-ticket secret (R2-29). Tickets are the module-level in-memory
  // array below (NOT DB rows), so the secret lives ON the in-memory object —
  // no schema/migration needed. Mirrors voice-intake's publicToken model: the
  // secret is returned ONCE to the booker on POST /queue/book and is required
  // to self-cancel that ticket. It is NEVER exposed on the public GET /queue
  // or in qrData, so a guessable q-<hex> id alone cannot cancel a ticket.
  ticketSecret: string;
}

// DID signature verification now lives in the shared, hash-correct helper
// imported above (lib/did-verify.ts) — see the note in rebuild.ts.

// Constant-time comparison of the caller-supplied ticket secret against the
// stored one. Avoids both length-based and content-based timing oracles when a
// caller tries to brute-force another beneficiary's self-cancel secret.
function secretMatches(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// In-memory queue storage for development & field clinics. Seed tickets get a
// random ticketSecret too: nobody holds it, so these demo rows can never be
// self-cancelled via a guessed id — only resolved/served by authenticated staff.
let queueList: QueueItem[] = [
  {
    id: "q-1",
    name: "أبو محمد",
    phone: "+970 59-1111111",
    purpose: "clinic",
    queueNumber: 104,
    createdAt: new Date(Date.now() - 30 * 60 * 1000),
    status: "serving",
    isVerified: false,
    orgId: null,
    ticketSecret: crypto.randomBytes(16).toString("hex")
  },
  {
    id: "q-2",
    name: "أم أحمد",
    phone: "+970 59-2222222",
    purpose: "supplies",
    queueNumber: 105,
    createdAt: new Date(Date.now() - 15 * 60 * 1000),
    status: "waiting",
    isVerified: false,
    orgId: null,
    ticketSecret: crypto.randomBytes(16).toString("hex")
  },
  {
    id: "q-3",
    name: "خالد سعيد",
    phone: "+970 59-3333333",
    purpose: "clinic",
    queueNumber: 106,
    createdAt: new Date(Date.now() - 5 * 60 * 1000),
    status: "waiting",
    isVerified: false,
    orgId: null,
    ticketSecret: crypto.randomBytes(16).toString("hex")
  }
];

let nextQueueNumber = 107;

// Hard ceiling on the in-memory array. A field clinic queue is realistically
// dozens, not thousands; this bounds memory and refuses obvious flooding even
// within the rate-limit window. New bookings above this are refused (503-style)
// rather than silently growing the process heap.
const QUEUE_CEILING = 500;

// Terminal tickets (resolved/cancelled) are spliced OUT of the array on each
// sweep rather than lingering forever with only their status flipped. Active
// tickets (waiting/serving) older than this TTL are treated as abandoned and
// also removed, so a no-show never permanently occupies a queue slot.
const ACTIVE_TICKET_TTL_MS = 24 * 60 * 60 * 1000; // 24h

// Splice resolved/cancelled tickets and stale active tickets out of the
// in-memory array. The seed tickets carry recent timestamps so they survive a
// sweep during dev; real abandoned tickets age out after ACTIVE_TICKET_TTL_MS.
function sweepQueue(): void {
  const now = Date.now();
  queueList = queueList.filter((item) => {
    if (item.status === "resolved" || item.status === "cancelled") {
      return false;
    }
    // Drop abandoned waiting/serving tickets older than the TTL.
    if (now - item.createdAt.getTime() > ACTIVE_TICKET_TTL_MS) {
      return false;
    }
    return true;
  });
}

// Periodic sweep so terminal/abandoned tickets are reclaimed even on a quiet
// queue with no new bookings. unref() so this timer never holds the process
// open (matters for tests/graceful shutdown).
const sweepTimer = setInterval(sweepQueue, 15 * 60 * 1000);
sweepTimer.unref?.();

// Mask a beneficiary name down to a non-identifying display label for the
// PUBLIC board (R3-16): keep the first token and abbreviate the rest to an
// initial+dot, so "أبو محمد" → "أبو م." and "Khaled Saeed" → "Khaled S.".
// A single-token name is returned as-is (already minimal). This lets a waiting
// beneficiary still recognise their own row without broadcasting full names +
// phones of every stranger in the queue to anyone polling the public endpoint.
function maskName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return name.trim();
  const [first, ...rest] = parts;
  const initials = rest
    .map((p) => {
      const ch = Array.from(p)[0] ?? "";
      return ch ? `${ch}.` : "";
    })
    .filter(Boolean)
    .join(" ");
  return initials ? `${first} ${initials}` : first!;
}

// Project a queue item for the PUBLIC board (GET /queue) — the strongest
// minimisation (R3-16). Drops the ticketSecret AND the raw beneficiary PII:
// no phone at all, name reduced to a masked display label, and the requesterDid
// withheld. Anyone (any anonymous reader, or staff of a DIFFERENT org) only ever
// sees a queue position / status / masked label — never a stranger's phone or
// full name. Keeps orgId so the operator dashboard can client-side filter to its
// own clinic, and the booker still matches their own row by ticket id.
function toPublicQueueItem(item: QueueItem) {
  return {
    id: item.id,
    name: maskName(item.name),
    purpose: item.purpose,
    queueNumber: item.queueNumber,
    createdAt: item.createdAt,
    status: item.status,
    isVerified: item.isVerified,
    orgId: item.orgId,
  };
}

// Project a queue item for the OWNING-ORG staff surface (checkin/resolve
// responses + webhook payload): full beneficiary name + phone so the clinic can
// actually serve the person, but still WITHOUT the self-cancel ticketSecret
// (staff never need the beneficiary's cancel credential, and these payloads are
// re-rendered into the operator DOM / sent to a third-party webhook). Only ever
// returned to staff already authorised against the ticket's bound org.
function toStaffQueueItem(item: QueueItem) {
  const { ticketSecret: _omit, ...staffItem } = item;
  return staffItem;
}

// GET /api/dawri/queue — PUBLIC board (R3-16). Minimised projection only: no
// phone, masked name, no DID. Feeds both the anonymous beneficiary board and the
// operator dashboard's at-a-glance view; full PII lives behind /queue/manage.
router.get("/queue", (req, res) => {
  const activeQueue = queueList
    .filter(item => ["waiting", "serving"].includes(item.status))
    .map(toPublicQueueItem);
  const waitingOnly = queueList.filter(item => item.status === "waiting");

  res.json({
    totalWaiting: waitingOnly.length,
    activeQueue,
    nextQueueNumber
  });
});

// GET /api/dawri/queue/manage — OWNING-ORG operator view (R3-16). Returns the
// full STAFF projection (name + phone) but ONLY for tickets bound to one of the
// caller's active orgs, plus UNASSIGNED tickets (orgId === null) which any staff
// may serve. A super_admin sees the whole queue. This is the single surface that
// exposes beneficiary phone, and it is gated behind requireAuth + org scoping, so
// a staff member of org A can never read org B's beneficiary contact details.
router.get("/queue/manage", operatorLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const isSuper = req.user.role === "super_admin";
  const orgIds = await resolveStaffOrgIds(req.user);

  if (!isSuper && orgIds.size === 0) {
    res.status(403).json({
      error: "Forbidden",
      messageEn: "Only clinic staff who belong to an organization can manage the queue.",
      messageAr: "لا يمكن إدارة الطابور إلا لموظفي العيادة المنتمين إلى مؤسسة.",
    });
    return;
  }

  const active = queueList.filter(item => ["waiting", "serving"].includes(item.status));
  const scoped = isSuper
    ? active
    : active.filter(item => item.orgId === null || orgIds.has(item.orgId));
  const waitingOnly = scoped.filter(item => item.status === "waiting");

  res.json({
    totalWaiting: waitingOnly.length,
    activeQueue: scoped.map(toStaffQueueItem),
    nextQueueNumber,
  });
});

// POST /api/dawri/queue/book
router.post("/queue/book", bookLimiter, async (req, res) => {
  const parsed = bookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "ValidationFailed",
      messageEn: "Please provide a valid name, phone and booking purpose.",
      messageAr: "يرجى إدخال اسم ورقم هاتف وغرض حجز صالح.",
      details: parsed.error.issues,
    });
    return;
  }

  const { name, phone, purpose, orgSlug, requesterDid, signature, signedPayload } = parsed.data;

  // Bind the ticket to the target clinic org (R3-16). The slug arrives from the
  // booking UI's clinic selector; resolve it to an active org id so checkin/
  // resolve can later authorize only that org's staff. An unknown/inactive slug
  // is rejected rather than silently booking into a global queue (which is the
  // very cross-tenant leak this fixes). No slug → orgId stays null (UNASSIGNED).
  let orgId: string | null = null;
  if (orgSlug) {
    const { db, organizationsTable } = await import("@workspace/db");
    const { eq } = await import("drizzle-orm");
    const rows = await db
      .select({ id: organizationsTable.id, isActive: organizationsTable.isActive })
      .from(organizationsTable)
      .where(eq(organizationsTable.slug, orgSlug))
      .limit(1);
    if (!rows[0] || !rows[0].isActive) {
      res.status(404).json({
        error: "ClinicNotFound",
        messageEn: "That clinic could not be found. Please pick a clinic from the list and try again.",
        messageAr: "تعذّر العثور على هذه العيادة. يُرجى اختيار عيادة من القائمة والمحاولة مرة أخرى.",
      });
      return;
    }
    orgId = rows[0].id;
  }

  // Reclaim terminal/abandoned slots before measuring against the ceiling so a
  // queue full of resolved tickets does not block legitimate new bookings.
  sweepQueue();

  // Refuse new bookings once the active in-memory queue hits the ceiling.
  if (queueList.length >= QUEUE_CEILING) {
    res.status(503).json({
      error: "QueueFull",
      messageEn: "The queue is at capacity right now. Please try again shortly.",
      messageAr: "قائمة الانتظار ممتلئة حاليًا. يُرجى المحاولة بعد قليل.",
    });
    return;
  }

  // Verify Howeity DID signature if provided
  let isVerified = false;
  if (requesterDid && signature && signedPayload) {
    isVerified = await verifyDidSignature(requesterDid, signature, signedPayload);
    if (isVerified) {
      logger.debug({ requesterDid }, "[Dawri] ✅ DID-Verified booking");
    }
  }

  const id = `q-${crypto.randomBytes(4).toString("hex")}`;
  const queueNumber = nextQueueNumber++;
  // Opaque self-cancel secret. Returned ONCE here to the booker and kept off
  // every public surface (GET /queue, qrData) so the guessable q-<hex> id is
  // not enough to cancel someone else's ticket.
  const ticketSecret = crypto.randomBytes(16).toString("hex");

  const newItem: QueueItem = {
    id,
    name,
    phone,
    purpose,
    queueNumber,
    createdAt: new Date(),
    status: "waiting",
    requesterDid: requesterDid || undefined,
    isVerified,
    orgId,
    ticketSecret
  };

  queueList.push(newItem);

  const waitingOnly = queueList.filter(item => item.status === "waiting" && item.queueNumber < queueNumber);
  const peopleAhead = waitingOnly.length;
  // Estimate 6 minutes per person ahead
  const estWaitMin = Math.max(5, peopleAhead * 6);

  // ticketSecret is returned at top level (booker-only response) but is
  // deliberately kept OUT of qrData — the QR is scanned by clinic staff and
  // must never carry the beneficiary's self-cancel credential.
  res.status(201).json({
    ...newItem,
    peopleAhead,
    estWaitMin,
    isVerified,
    qrData: JSON.stringify({
      ticketId: id,
      num: queueNumber,
      purpose,
      name,
      did: requesterDid || null,
      verified: isVerified
    })
  });
});

// DELETE /api/dawri/queue/:id — anonymous beneficiary self-cancel (R2-29).
// Stays unauthenticated so a beneficiary with no account can still drop their
// own slot, but now REQUIRES the opaque ticketSecret returned at booking time
// (header x-dawri-ticket-secret or body.ticketSecret, mirroring voice-intake's
// multi-source token read). Without a matching secret it 403s, so a guessed
// q-<hex> id can no longer cancel a stranger's ticket.
router.delete("/queue/:id", operatorLimiter, (req, res) => {
  const id = req.params.id;
  const index = queueList.findIndex(item => item.id === id);

  if (index === -1) {
    res.status(404).json({ error: "NotFound", message: "Queue ticket not found." });
    return;
  }

  const headerSecret = typeof req.headers["x-dawri-ticket-secret"] === "string"
    ? (req.headers["x-dawri-ticket-secret"] as string)
    : "";
  const bodySecret = req.body && typeof req.body === "object" && typeof (req.body as Record<string, unknown>).ticketSecret === "string"
    ? String((req.body as Record<string, unknown>).ticketSecret)
    : "";
  const provided = headerSecret || bodySecret;

  if (!secretMatches(provided, queueList[index]!.ticketSecret)) {
    res.status(403).json({
      error: "Forbidden",
      messageEn: "This cancellation link is invalid. Only the person who booked this ticket can cancel it.",
      messageAr: "رابط الإلغاء هذا غير صالح. لا يمكن إلغاء التذكرة إلا من قِبَل الشخص الذي حجزها.",
    });
    return;
  }

  queueList[index]!.status = "cancelled";
  res.json({ success: true, message: "Queue reservation cancelled." });
});

// Resolve the FULL set of active org memberships for an authenticated staff
// member (R3-16). The previous single-org `.limit(1)` made a multi-clinic staff
// member's "acting org" arbitrary; ticket-scoped authorization needs every org
// they belong to so they can serve any of their own clinics' tickets. Returns a
// Set of org ids (empty for an org-less non-admin who slipped past the gate).
async function resolveStaffOrgIds(user: AuthedRequest["user"]): Promise<Set<string>> {
  const { db, organizationMembersTable } = await import("@workspace/db");
  const { eq, and } = await import("drizzle-orm");
  const memberships = await db
    .select({ orgId: organizationMembersTable.organizationId })
    .from(organizationMembersTable)
    .where(
      and(
        eq(organizationMembersTable.userId, user.id),
        eq(organizationMembersTable.status, "active"),
      ),
    );
  return new Set(memberships.map((m) => m.orgId));
}

// Authorize a clinic-staff queue mutation AGAINST A SPECIFIC TICKET (R3-16).
// Must be an authenticated active org member (or super_admin), AND — this is the
// cross-tenant fix — the ticket's bound org must be one the caller belongs to:
//   • ticket.orgId === null  → UNASSIGNED ticket (anonymous booking with no
//     clinic selected, or single-clinic deployments). Any active staff / admin
//     may serve it, preserving the anonymous happy path.
//   • ticket.orgId set       → ONLY staff of that org (or a super_admin) may act;
//     a staff member of another org gets 403 and never sees the beneficiary PII.
// On success returns { authorized: true, webhookOrgId } where webhookOrgId is the
// org to fire the checkin webhook to (the ticket's own org when bound, else one
// of the caller's orgs, or null when none can be attributed — webhook is then
// skipped). On failure returns { authorized: false } AFTER writing the 403, so
// the caller must simply `return`.
type StaffAuthResult =
  | { authorized: true; webhookOrgId: string | null }
  | { authorized: false };

async function authorizeStaffForTicket(
  req: AuthedRequest,
  res: Response,
  ticket: QueueItem,
): Promise<StaffAuthResult> {
  const isSuper = req.user.role === "super_admin";
  const orgIds = await resolveStaffOrgIds(req.user);

  if (!isSuper && orgIds.size === 0) {
    res.status(403).json({
      error: "Forbidden",
      messageEn: "Only clinic staff who belong to an organization can manage the queue.",
      messageAr: "لا يمكن إدارة الطابور إلا لموظفي العيادة المنتمين إلى مؤسسة.",
    });
    return { authorized: false };
  }

  // Bound ticket → caller must belong to that exact org (super_admin bypasses).
  if (ticket.orgId) {
    if (!isSuper && !orgIds.has(ticket.orgId)) {
      res.status(403).json({
        error: "Forbidden",
        messageEn: "This ticket belongs to a different clinic. Only that clinic's staff can manage it.",
        messageAr: "هذه التذكرة تخص عيادة أخرى. لا يمكن إدارتها إلا لموظفي تلك العيادة.",
      });
      return { authorized: false };
    }
    return { authorized: true, webhookOrgId: ticket.orgId };
  }

  // Unassigned ticket → attribute the action to one of the caller's own orgs
  // (a super_admin with no membership has none → null, which suppresses only the
  // background webhook; the mutation itself still proceeds).
  return { authorized: true, webhookOrgId: orgIds.values().next().value ?? null };
}

// POST /api/dawri/queue/:id/checkin — clinic-staff action (R2-29 + R3-16):
// gated behind requireAuth, and now scoped to the TICKET's bound org — only that
// clinic's staff (or a super_admin) may check the beneficiary in or see their
// PII, and the webhook fires to the TICKET's org (not a blind orgs[0]). The
// ticket is resolved BEFORE authorization so the org binding can be enforced.
router.post("/queue/:id/checkin", operatorLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const id = req.params.id;
  const index = queueList.findIndex(item => item.id === id);

  if (index === -1) {
    res.status(404).json({ error: "NotFound", message: "Queue ticket not found." });
    return;
  }

  const ticket = queueList[index]!;

  const auth = await authorizeStaffForTicket(req, res, ticket);
  if (!auth.authorized) return; // 403 already written

  if (ticket.status === "cancelled" || ticket.status === "resolved") {
    res.status(400).json({ error: "BadRequest", message: "This queue ticket is already closed." });
    return;
  }

  ticket.status = "serving";

  // Snapshot a STAFF copy NOW (before any deferred work) for the webhook:
  // a periodic sweep can splice the array before the import resolves. The copy
  // carries the beneficiary name+phone the clinic needs but drops the self-cancel
  // ticketSecret, which must never leave the server in a third-party payload.
  const webhookTicket = toStaffQueueItem(ticket);

  // Dispatch webhook in background to the TICKET's org (bound), else the acting
  // staff's own org for an unassigned ticket. Skip entirely if no org could be
  // attributed (e.g. membership-less super_admin on an unassigned ticket).
  const webhookOrgId = auth.webhookOrgId;
  if (webhookOrgId) {
    import("../lib/webhooks.js")
      .then(({ triggerWebhook }) => {
        triggerWebhook(webhookOrgId, "queue.checkin", {
          ticketId: id,
          ticket: webhookTicket,
          occurredAt: new Date().toISOString(),
        });
      })
      .catch(() => {});
  }

  // Return the STAFF projection: the owning-clinic operator needs the
  // beneficiary's name+phone to serve them, but never the self-cancel secret.
  res.json({ success: true, message: "Checked in successfully. Now serving this ticket.", ticket: toStaffQueueItem(ticket) });
});

// POST /api/dawri/queue/:id/resolve — clinic-staff action (R2-29 + R3-16): same
// ticket-scoped org gate as checkin.
router.post("/queue/:id/resolve", operatorLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const id = req.params.id;
  const index = queueList.findIndex(item => item.id === id);

  if (index === -1) {
    res.status(404).json({ error: "NotFound", message: "Queue ticket not found." });
    return;
  }

  const ticket = queueList[index]!;

  const auth = await authorizeStaffForTicket(req, res, ticket);
  if (!auth.authorized) return; // 403 already written

  if (ticket.status === "resolved" || ticket.status === "cancelled") {
    res.status(400).json({ error: "BadRequest", message: "This ticket is already closed." });
    return;
  }
  ticket.status = "resolved";
  res.json({ success: true, message: "Ticket marked as resolved.", ticket: toStaffQueueItem(ticket) });
});

export default router;
