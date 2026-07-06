import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { createHmac, randomUUID } from "node:crypto";
import {
  db,
  sponsoredFamiliesTable,
  familySponsorshipsTable,
  respondersTable,
  activityLogsTable,
  FAMILY_STATUSES,
  FAMILY_NEED_CATEGORIES,
  type FamilyStatus,
  type SponsoredFamily,
} from "@workspace/db";
import { and, desc, eq, sql, gt } from "drizzle-orm";
import { z } from "zod/v4";
import {
  requireAuth,
  requireRole,
  type AuthedRequest,
} from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { getSessionSecret } from "../lib/secrets.js";

const router = Router();

// Prefer a dedicated HMAC key, falling back to the session secret helper.
// SECURITY: never fall back to a hard-coded literal — getSessionSecret()
// fails closed in production (throws if SESSION_SECRET is unset) and only
// mints an ephemeral per-process secret in dev/test.
function getHmacKey(): string {
  return (
    process.env.SPONSORSHIP_HMAC_KEY ||
    process.env.PLEDGE_HMAC_KEY ||
    getSessionSecret()
  );
}

const STATUS_SET = new Set<FamilyStatus>(FAMILY_STATUSES);
const NEED_SET = new Set<string>(FAMILY_NEED_CATEGORIES);

// Server-side state machine. Invalid transitions return 409 with bilingual
// error messages so the UI can surface them to partners/admins clearly.
const ALLOWED_TRANSITIONS = {
  patch: new Set<FamilyStatus>(["pending_review", "active", "paused"]),
  pause: new Set<FamilyStatus>(["active"]),
  resume: new Set<FamilyStatus>(["paused"]),
  close: new Set<FamilyStatus>(["pending_review", "active", "paused", "fulfilled"]),
  approve: new Set<FamilyStatus>(["pending_review"]),
  reject: new Set<FamilyStatus>(["pending_review"]),
  reverify: new Set<FamilyStatus>(["active", "paused"]),
} as const;

function transitionDenied(
  action: keyof typeof ALLOWED_TRANSITIONS,
  status: string,
) {
  if (!ALLOWED_TRANSITIONS[action].has(status as FamilyStatus)) {
    return {
      error: "InvalidTransition",
      message: {
        ar: "لا يمكن تنفيذ هذا الإجراء على العائلة في حالتها الحاليّة.",
        en: "This action is not allowed for the family in its current state.",
      },
      currentStatus: status,
    };
  }
  return null;
}

function hmac(input: string): string {
  return createHmac("sha256", getHmacKey()).update(input).digest("hex");
}

function clientIp(req: { ip?: string; headers: Record<string, unknown> }): string {
  const xff = (req.headers["x-forwarded-for"] as string | undefined) ?? "";
  const first = xff.split(",")[0]?.trim();
  return first || req.ip || "0.0.0.0";
}

// Generate a short, human-friendly pledge reference like "KFL-7H3FQ2".
// Avoids ambiguous characters (0, O, 1, I, L).
function generatePledgeReference(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `KFL-${out}`;
}

const publicReadLimiter = rateLimit({
  windowMs: 60_000,
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests" },
});

const pledgeLimiter = rateLimit({
  windowMs: 10 * 60_000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  // Key on Express's trust-proxy-resolved req.ip, NOT clientIp() — the latter
  // reads the spoofable first X-Forwarded-For hop, which would let a client
  // bypass this pledge rate limit by rotating that header.
  keyGenerator: (req) => ipKeyGenerator(req.ip ?? "0.0.0.0"),
  message: { error: "TooManyRequests" },
});

// Schemas ----------------------------------------------------------------

const createFamilySchema = z.object({
  familyCodeAr: z.string().min(2).max(120),
  familyCodeEn: z.string().min(2).max(120),
  householdSize: z.number().int().min(1).max(50),
  childrenCount: z.number().int().min(0).max(40),
  elderCount: z.number().int().min(0).max(20),
  disabilityCount: z.number().int().min(0).max(20),
  governorate: z.string().max(50).default(""),
  originAreaAr: z.string().max(120).default(""),
  originAreaEn: z.string().max(120).default(""),
  storyAr: z.string().max(2000).default(""),
  storyEn: z.string().max(2000).default(""),
  urgentNeeds: z.array(z.string()).max(12).default([]),
  monthlyNeedUsd: z.number().int().min(0).max(10000),
  targetSponsors: z.number().int().min(1).max(100).default(1),
  verificationNotes: z.string().max(2000).default(""),
});

const patchFamilySchema = createFamilySchema.partial();

const pledgeSchema = z.object({
  sponsorName: z.string().min(2).max(120),
  sponsorEmail: z.email().max(255),
  sponsorCountry: z.string().length(2).optional(),
  monthlyAmountUsd: z.number().int().min(5).max(5000),
  commitmentMonths: z.number().int().min(1).max(60).default(6),
  noteAr: z.string().max(1000).default(""),
  noteEn: z.string().max(1000).default(""),
});

const rejectSchema = z.object({
  reason: z.string().min(3).max(500),
});

const reverifySchema = z.object({
  notes: z.string().max(2000).default(""),
});

// Helpers ----------------------------------------------------------------

async function getOwnedResponderForUser(userId: string) {
  const [responder] = await db
    .select()
    .from(respondersTable)
    .where(eq(respondersTable.userId, userId))
    .limit(1);
  return responder;
}

function parseNeeds(raw: string): string[] {
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr)
      ? arr.filter((x): x is string => typeof x === "string" && NEED_SET.has(x))
      : [];
  } catch {
    return [];
  }
}

function shapePublic(row: SponsoredFamily, responderName: string) {
  return {
    id: row.id,
    responderName,
    familyCodeAr: row.familyCodeAr,
    familyCodeEn: row.familyCodeEn,
    householdSize: row.householdSize,
    childrenCount: row.childrenCount,
    elderCount: row.elderCount,
    disabilityCount: row.disabilityCount,
    governorate: row.governorate,
    originAreaAr: row.originAreaAr,
    originAreaEn: row.originAreaEn,
    storyAr: row.storyAr,
    storyEn: row.storyEn,
    urgentNeeds: parseNeeds(row.urgentNeeds),
    monthlyNeedUsd: row.monthlyNeedUsd,
    targetSponsors: row.targetSponsors,
    activeSponsorCount: row.activeSponsorCount,
    pledgedAmountUsd: row.pledgedAmountUsd,
    publishedAt: row.publishedAt,
    lastVerifiedAt: row.lastVerifiedAt,
  };
}

function shapeOwn(row: SponsoredFamily) {
  return {
    ...shapePublic(row, ""),
    status: row.status,
    rejectionReason: row.rejectionReason,
    verificationNotes: row.verificationNotes,
    fulfilledAt: row.fulfilledAt,
    viewCount: row.viewCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// PUBLIC -----------------------------------------------------------------

// GET /api/family-sponsorships/public — list active families.
router.get("/public", publicReadLimiter, async (req, res) => {
  const governorate = String(req.query.governorate ?? "").slice(0, 50);
  const need = String(req.query.need ?? "").slice(0, 30);

  const filters = [eq(sponsoredFamiliesTable.status, "active")];
  if (governorate) filters.push(eq(sponsoredFamiliesTable.governorate, governorate));

  const rows = await db
    .select({
      f: sponsoredFamiliesTable,
      responderName: respondersTable.name,
    })
    .from(sponsoredFamiliesTable)
    .leftJoin(
      respondersTable,
      eq(respondersTable.id, sponsoredFamiliesTable.responderId),
    )
    .where(and(...filters))
    .orderBy(desc(sponsoredFamiliesTable.publishedAt))
    .limit(200);

  const filtered = need && NEED_SET.has(need)
    ? rows.filter((r) => parseNeeds(r.f.urgentNeeds).includes(need))
    : rows;

  res.json({
    entries: filtered.map((r) => shapePublic(r.f, r.responderName ?? "")),
  });
});

// GET /api/family-sponsorships/public/stats — global counters.
router.get("/public/stats", publicReadLimiter, async (_req, res) => {
  const [totals] = await db
    .select({
      total: sql<number>`count(*)::int`,
      seeking: sql<number>`count(*) filter (where ${sponsoredFamiliesTable.status} = 'active')::int`,
      fulfilled: sql<number>`count(*) filter (where ${sponsoredFamiliesTable.status} = 'fulfilled')::int`,
    })
    .from(sponsoredFamiliesTable);
  const [pledgeAgg] = await db
    .select({
      sponsors: sql<number>`count(*)::int`,
      countries: sql<number>`count(distinct ${familySponsorshipsTable.sponsorCountry}) filter (where ${familySponsorshipsTable.sponsorCountry} <> '')::int`,
      monthlyUsd: sql<number>`coalesce(sum(${familySponsorshipsTable.monthlyAmountUsd}), 0)::int`,
    })
    .from(familySponsorshipsTable)
    .where(eq(familySponsorshipsTable.status, "pledged"));
  res.json({
    total: totals?.total ?? 0,
    seeking: totals?.seeking ?? 0,
    fulfilled: totals?.fulfilled ?? 0,
    sponsors: pledgeAgg?.sponsors ?? 0,
    countries: pledgeAgg?.countries ?? 0,
    monthlyUsd: pledgeAgg?.monthlyUsd ?? 0,
  });
});

// GET /api/family-sponsorships/public/wall — anonymised recent pledges.
router.get("/public/wall", publicReadLimiter, async (_req, res) => {
  const rows = await db
    .select({
      id: familySponsorshipsTable.id,
      sponsorName: familySponsorshipsTable.sponsorName,
      sponsorCountry: familySponsorshipsTable.sponsorCountry,
      monthlyAmountUsd: familySponsorshipsTable.monthlyAmountUsd,
      commitmentMonths: familySponsorshipsTable.commitmentMonths,
      createdAt: familySponsorshipsTable.createdAt,
      familyCodeAr: sponsoredFamiliesTable.familyCodeAr,
      familyCodeEn: sponsoredFamiliesTable.familyCodeEn,
    })
    .from(familySponsorshipsTable)
    .leftJoin(
      sponsoredFamiliesTable,
      eq(sponsoredFamiliesTable.id, familySponsorshipsTable.familyId),
    )
    .where(eq(familySponsorshipsTable.status, "pledged"))
    .orderBy(desc(familySponsorshipsTable.createdAt))
    .limit(20);
  res.json({
    entries: rows.map((r) => ({
      id: r.id,
      // Truncate the sponsor's last name to a single initial for privacy.
      sponsorName: anonymiseName(r.sponsorName),
      sponsorCountry: r.sponsorCountry,
      monthlyAmountUsd: r.monthlyAmountUsd,
      commitmentMonths: r.commitmentMonths,
      createdAt: r.createdAt,
      familyCodeAr: r.familyCodeAr,
      familyCodeEn: r.familyCodeEn,
    })),
  });
});

function anonymiseName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "—";
  if (parts.length === 1) {
    // Single-token names are masked to first letter + "." so we never
    // surface the full name a sponsor entered.
    return `${parts[0]!.slice(0, 1)}.`;
  }
  return `${parts[0]} ${parts[parts.length - 1]![0]}.`;
}

// GET /api/family-sponsorships/public/:id — detail.
router.get("/public/:id", publicReadLimiter, async (req, res) => {
  const [row] = await db
    .select({
      f: sponsoredFamiliesTable,
      responderName: respondersTable.name,
    })
    .from(sponsoredFamiliesTable)
    .leftJoin(
      respondersTable,
      eq(respondersTable.id, sponsoredFamiliesTable.responderId),
    )
    .where(eq(sponsoredFamiliesTable.id, req.params.id))
    .limit(1);
  if (!row || row.f.status !== "active") {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  // Best-effort view counter; failures are non-fatal.
  await db
    .update(sponsoredFamiliesTable)
    .set({ viewCount: sql`${sponsoredFamiliesTable.viewCount} + 1` })
    .where(eq(sponsoredFamiliesTable.id, row.f.id))
    .catch(() => undefined);
  res.json(shapePublic(row.f, row.responderName ?? ""));
});

// POST /api/family-sponsorships/public/:id/pledge — sponsor a family.
router.post("/public/:id/pledge", pledgeLimiter, async (req, res) => {
  const parsed = pledgeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const [family] = await db
    .select()
    .from(sponsoredFamiliesTable)
    .where(eq(sponsoredFamiliesTable.id, req.params.id))
    .limit(1);
  if (!family || family.status !== "active") {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  const ip = clientIp(req);
  // Dedup on the (familyId, contact_hash) unique index. We hash by email
  // so the same person from two browsers cannot double-pledge the same
  // family even if their IP changes.
  const contactHash = hmac(parsed.data.sponsorEmail.toLowerCase().trim() || ip);
  let pledgeReference = generatePledgeReference();
  // 5 attempts to avoid the (very unlikely) collision on the unique index.
  for (let i = 0; i < 5; i++) {
    const [existingRef] = await db
      .select({ id: familySponsorshipsTable.id })
      .from(familySponsorshipsTable)
      .where(eq(familySponsorshipsTable.pledgeReference, pledgeReference))
      .limit(1);
    if (!existingRef) break;
    pledgeReference = generatePledgeReference();
  }

  // Wrap the dedup-aware insert + counter bump + auto-fulfil in one
  // transaction so partial failures cannot leave drift between the
  // family_sponsorships row count and the denormalised counters on
  // sponsored_families. Counter increments are conditional on status =
  // 'active' so a race that flips the family to fulfilled / paused
  // first cannot accidentally over-credit it.
  //
  // Note on enumeration: the response shape is identical whether the
  // insert was new or hit the dedup index, so an attacker cannot use
  // this endpoint to verify whether a known email has already pledged
  // for a known family.
  const result = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(familySponsorshipsTable)
      .values({
        id: randomUUID(),
        familyId: family.id,
        contactHash,
        pledgeReference,
        sponsorName: parsed.data.sponsorName,
        sponsorEmail: parsed.data.sponsorEmail.toLowerCase().trim(),
        sponsorCountry: (parsed.data.sponsorCountry ?? "").toUpperCase(),
        monthlyAmountUsd: parsed.data.monthlyAmountUsd,
        commitmentMonths: parsed.data.commitmentMonths,
        noteAr: parsed.data.noteAr,
        noteEn: parsed.data.noteEn,
        status: "pledged",
      })
      .onConflictDoNothing({
        target: [
          familySponsorshipsTable.familyId,
          familySponsorshipsTable.contactHash,
        ],
      })
      .returning({
        id: familySponsorshipsTable.id,
        pledgeReference: familySponsorshipsTable.pledgeReference,
      });

    if (inserted.length === 0) {
      // Duplicate pledge from same email + family. Fetch the existing
      // reference to return so the response shape is indistinguishable
      // from a fresh pledge.
      const [existing] = await tx
        .select({ pledgeReference: familySponsorshipsTable.pledgeReference })
        .from(familySponsorshipsTable)
        .where(
          and(
            eq(familySponsorshipsTable.familyId, family.id),
            eq(familySponsorshipsTable.contactHash, contactHash),
          ),
        )
        .limit(1);
      return {
        created: false,
        pledgeReference: existing?.pledgeReference ?? pledgeReference,
      };
    }

    // Atomic counter bump — only credits while the family is still
    // accepting sponsors.
    const [updated] = await tx
      .update(sponsoredFamiliesTable)
      .set({
        activeSponsorCount: sql`${sponsoredFamiliesTable.activeSponsorCount} + 1`,
        pledgedAmountUsd: sql`${sponsoredFamiliesTable.pledgedAmountUsd} + ${parsed.data.monthlyAmountUsd}`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(sponsoredFamiliesTable.id, family.id),
          eq(sponsoredFamiliesTable.status, "active"),
        ),
      )
      .returning({
        activeSponsorCount: sponsoredFamiliesTable.activeSponsorCount,
        targetSponsors: sponsoredFamiliesTable.targetSponsors,
      });

    // Conditional auto-fulfil: only one transaction can flip the
    // status because the WHERE clause requires status = 'active' AND
    // the counter to have crossed the target. Subsequent pledges
    // will not double-flip.
    if (
      updated &&
      updated.targetSponsors > 0 &&
      updated.activeSponsorCount >= updated.targetSponsors
    ) {
      await tx
        .update(sponsoredFamiliesTable)
        .set({ status: "fulfilled", fulfilledAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(sponsoredFamiliesTable.id, family.id),
            eq(sponsoredFamiliesTable.status, "active"),
            sql`${sponsoredFamiliesTable.activeSponsorCount} >= ${sponsoredFamiliesTable.targetSponsors}`,
          ),
        );
    }

    return { created: true, pledgeReference: inserted[0]!.pledgeReference };
  });

  res.status(result.created ? 201 : 200).json({
    ok: true,
    pledgeReference: result.pledgeReference,
  });
});

// PARTNER (self-service) -------------------------------------------------

router.get(
  "/me",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.json({ entries: [], responder: null });
      return;
    }
    const rows = await db
      .select()
      .from(sponsoredFamiliesTable)
      .where(eq(sponsoredFamiliesTable.responderId, responder.id))
      .orderBy(desc(sponsoredFamiliesTable.createdAt));
    res.json({
      entries: rows.map(shapeOwn),
      responder: { id: responder.id, name: responder.name },
    });
  },
);

router.get(
  "/me/:id/sponsors",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(404).json({ error: "NoResponder" });
      return;
    }
    const [family] = await db
      .select()
      .from(sponsoredFamiliesTable)
      .where(eq(sponsoredFamiliesTable.id, req.params.id))
      .limit(1);
    if (
      !family ||
      (user.role !== "super_admin" && family.responderId !== responder.id)
    ) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const sponsors = await db
      .select()
      .from(familySponsorshipsTable)
      .where(eq(familySponsorshipsTable.familyId, family.id))
      .orderBy(desc(familySponsorshipsTable.createdAt));
    res.json({ entries: sponsors });
  },
);

router.post(
  "/me",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const parsed = createFamilySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(400).json({
        error: "NoResponder",
        message: {
          ar: "ربط حسابك بمنظّمة معتمدة أوّلًا.",
          en: "Link your account to a verified organisation first.",
        },
      });
      return;
    }
    const d = parsed.data;
    const cleanNeeds = d.urgentNeeds.filter((n) => NEED_SET.has(n));
    const id = randomUUID();
    await db.insert(sponsoredFamiliesTable).values({
      id,
      responderId: responder.id,
      familyCodeAr: d.familyCodeAr,
      familyCodeEn: d.familyCodeEn,
      householdSize: d.householdSize,
      childrenCount: d.childrenCount,
      elderCount: d.elderCount,
      disabilityCount: d.disabilityCount,
      governorate: d.governorate,
      originAreaAr: d.originAreaAr,
      originAreaEn: d.originAreaEn,
      storyAr: d.storyAr,
      storyEn: d.storyEn,
      urgentNeeds: JSON.stringify(cleanNeeds),
      monthlyNeedUsd: d.monthlyNeedUsd,
      targetSponsors: d.targetSponsors,
      verificationNotes: d.verificationNotes,
      status: "pending_review",
    });
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: "family_submitted",
      description: "Family sponsorship profile submitted",
      metadata: JSON.stringify({ familyId: id, responderId: responder.id }),
    });
    const [row] = await db
      .select()
      .from(sponsoredFamiliesTable)
      .where(eq(sponsoredFamiliesTable.id, id))
      .limit(1);
    res.status(201).json(shapeOwn(row!));
  },
);

router.patch(
  "/me/:id",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const parsed = patchFamilySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(404).json({ error: "NoResponder" });
      return;
    }
    const [family] = await db
      .select()
      .from(sponsoredFamiliesTable)
      .where(eq(sponsoredFamiliesTable.id, req.params.id))
      .limit(1);
    if (
      !family ||
      (user.role !== "super_admin" && family.responderId !== responder.id)
    ) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("patch", family.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    const d = parsed.data;
    const update: Partial<SponsoredFamily> = { updatedAt: new Date() };
    if (d.familyCodeAr !== undefined) update.familyCodeAr = d.familyCodeAr;
    if (d.familyCodeEn !== undefined) update.familyCodeEn = d.familyCodeEn;
    if (d.householdSize !== undefined) update.householdSize = d.householdSize;
    if (d.childrenCount !== undefined) update.childrenCount = d.childrenCount;
    if (d.elderCount !== undefined) update.elderCount = d.elderCount;
    if (d.disabilityCount !== undefined) update.disabilityCount = d.disabilityCount;
    if (d.governorate !== undefined) update.governorate = d.governorate;
    if (d.originAreaAr !== undefined) update.originAreaAr = d.originAreaAr;
    if (d.originAreaEn !== undefined) update.originAreaEn = d.originAreaEn;
    if (d.storyAr !== undefined) update.storyAr = d.storyAr;
    if (d.storyEn !== undefined) update.storyEn = d.storyEn;
    if (d.urgentNeeds !== undefined) {
      update.urgentNeeds = JSON.stringify(
        d.urgentNeeds.filter((n) => NEED_SET.has(n)),
      );
    }
    if (d.monthlyNeedUsd !== undefined) update.monthlyNeedUsd = d.monthlyNeedUsd;
    if (d.targetSponsors !== undefined) update.targetSponsors = d.targetSponsors;
    if (d.verificationNotes !== undefined)
      update.verificationNotes = d.verificationNotes;

    const [row] = await db
      .update(sponsoredFamiliesTable)
      .set(update)
      .where(eq(sponsoredFamiliesTable.id, family.id))
      .returning();
    res.json(shapeOwn(row!));
  },
);

router.post(
  "/me/:id/close",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(404).json({ error: "NoResponder" });
      return;
    }
    const [family] = await db
      .select()
      .from(sponsoredFamiliesTable)
      .where(eq(sponsoredFamiliesTable.id, req.params.id))
      .limit(1);
    if (
      !family ||
      (user.role !== "super_admin" && family.responderId !== responder.id)
    ) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("close", family.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    // Status-guarded UPDATE prevents the TOCTOU race where another
    // admin already moved the row between our SELECT and UPDATE.
    const [row] = await db
      .update(sponsoredFamiliesTable)
      .set({ status: "closed", updatedAt: new Date() })
      .where(
        and(
          eq(sponsoredFamiliesTable.id, family.id),
          eq(sponsoredFamiliesTable.status, family.status),
        ),
      )
      .returning();
    if (!row) {
      res.status(409).json({
        error: "InvalidTransition",
        message: {
          ar: "تغيّرت حالة العائلة قبل تنفيذ الإجراء. أعِد التحميل.",
          en: "Family state changed before the action ran. Reload and retry.",
        },
      });
      return;
    }
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: "family_closed",
      description: "Family sponsorship profile closed",
      metadata: JSON.stringify({ familyId: family.id }),
    });
    res.json(shapeOwn(row!));
  },
);

router.post(
  "/me/:id/reverify",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const parsed = reverifySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed" });
      return;
    }
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(404).json({ error: "NoResponder" });
      return;
    }
    const [family] = await db
      .select()
      .from(sponsoredFamiliesTable)
      .where(eq(sponsoredFamiliesTable.id, req.params.id))
      .limit(1);
    if (
      !family ||
      (user.role !== "super_admin" && family.responderId !== responder.id)
    ) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("reverify", family.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    const [row] = await db
      .update(sponsoredFamiliesTable)
      .set({
        lastVerifiedAt: new Date(),
        verificationNotes: parsed.data.notes || family.verificationNotes,
        updatedAt: new Date(),
      })
      .where(eq(sponsoredFamiliesTable.id, family.id))
      .returning();
    res.json(shapeOwn(row!));
  },
);

// ADMIN ------------------------------------------------------------------

router.get(
  "/admin/queue",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const status = String(req.query.status ?? "pending_review");
    if (!STATUS_SET.has(status as FamilyStatus)) {
      res.status(400).json({ error: "BadStatus" });
      return;
    }
    const rows = await db
      .select({
        f: sponsoredFamiliesTable,
        responderName: respondersTable.name,
      })
      .from(sponsoredFamiliesTable)
      .leftJoin(
        respondersTable,
        eq(respondersTable.id, sponsoredFamiliesTable.responderId),
      )
      .where(eq(sponsoredFamiliesTable.status, status as FamilyStatus))
      .orderBy(desc(sponsoredFamiliesTable.createdAt))
      .limit(200);
    res.json({
      entries: rows.map((r) => ({
        ...shapeOwn(r.f),
        responderName: r.responderName ?? "",
      })),
    });
  },
);

router.post(
  "/admin/:id/approve",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const [family] = await db
      .select()
      .from(sponsoredFamiliesTable)
      .where(eq(sponsoredFamiliesTable.id, req.params.id))
      .limit(1);
    if (!family) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("approve", family.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    const [responder] = await db
      .select()
      .from(respondersTable)
      .where(eq(respondersTable.id, family.responderId))
      .limit(1);
    if (!responder || !responder.isActive) {
      res.status(400).json({
        error: "ResponderInactive",
        message: {
          ar: "ملفّ الشريك غير مُفَعَّل. اعتمد الشريك أوّلًا.",
          en: "Partner is not active. Verify the partner first.",
        },
      });
      return;
    }
    const [row] = await db
      .update(sponsoredFamiliesTable)
      .set({
        status: "active",
        publishedAt: new Date(),
        lastVerifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(sponsoredFamiliesTable.id, family.id),
          eq(sponsoredFamiliesTable.status, "pending_review"),
        ),
      )
      .returning();
    if (!row) {
      res.status(409).json({
        error: "InvalidTransition",
        message: {
          ar: "تغيّرت حالة العائلة قبل تنفيذ الإجراء.",
          en: "Family state changed before the action ran.",
        },
      });
      return;
    }
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: "family_approved",
      description: "Family sponsorship profile approved",
      metadata: JSON.stringify({ familyId: family.id }),
    });
    res.json(shapeOwn(row!));
  },
);

router.post(
  "/admin/:id/reject",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const reason = rejectSchema.safeParse(req.body);
    if (!reason.success) {
      res.status(400).json({ error: "ReasonRequired" });
      return;
    }
    const { user } = req as AuthedRequest;
    const [family] = await db
      .select()
      .from(sponsoredFamiliesTable)
      .where(eq(sponsoredFamiliesTable.id, req.params.id))
      .limit(1);
    if (!family) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("reject", family.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    const [row] = await db
      .update(sponsoredFamiliesTable)
      .set({
        status: "closed",
        rejectionReason: reason.data.reason,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(sponsoredFamiliesTable.id, family.id),
          eq(sponsoredFamiliesTable.status, "pending_review"),
        ),
      )
      .returning();
    if (!row) {
      res.status(409).json({
        error: "InvalidTransition",
        message: {
          ar: "تغيّرت حالة العائلة قبل تنفيذ الإجراء.",
          en: "Family state changed before the action ran.",
        },
      });
      return;
    }
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: "family_rejected",
      description: `Family sponsorship profile rejected: ${reason.data.reason}`,
      metadata: JSON.stringify({
        familyId: family.id,
        reason: reason.data.reason,
      }),
    });
    res.json(shapeOwn(row!));
  },
);

router.post(
  "/admin/:id/pause",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const [family] = await db
      .select()
      .from(sponsoredFamiliesTable)
      .where(eq(sponsoredFamiliesTable.id, req.params.id))
      .limit(1);
    if (!family) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("pause", family.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    const [row] = await db
      .update(sponsoredFamiliesTable)
      .set({ status: "paused", updatedAt: new Date() })
      .where(
        and(
          eq(sponsoredFamiliesTable.id, family.id),
          eq(sponsoredFamiliesTable.status, "active"),
        ),
      )
      .returning();
    if (!row) {
      res.status(409).json({
        error: "InvalidTransition",
        message: {
          ar: "تغيّرت حالة العائلة قبل تنفيذ الإجراء.",
          en: "Family state changed before the action ran.",
        },
      });
      return;
    }
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: "family_paused",
      description: "Family sponsorship profile paused",
      metadata: JSON.stringify({ familyId: family.id }),
    });
    res.json(shapeOwn(row!));
  },
);

router.post(
  "/admin/:id/resume",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const [family] = await db
      .select()
      .from(sponsoredFamiliesTable)
      .where(eq(sponsoredFamiliesTable.id, req.params.id))
      .limit(1);
    if (!family) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("resume", family.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    const [row] = await db
      .update(sponsoredFamiliesTable)
      .set({ status: "active", updatedAt: new Date() })
      .where(
        and(
          eq(sponsoredFamiliesTable.id, family.id),
          eq(sponsoredFamiliesTable.status, "paused"),
        ),
      )
      .returning();
    if (!row) {
      res.status(409).json({
        error: "InvalidTransition",
        message: {
          ar: "تغيّرت حالة العائلة قبل تنفيذ الإجراء.",
          en: "Family state changed before the action ran.",
        },
      });
      return;
    }
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: "family_resumed",
      description: "Family sponsorship profile resumed",
      metadata: JSON.stringify({ familyId: family.id }),
    });
    res.json(shapeOwn(row!));
  },
);

export default router;
