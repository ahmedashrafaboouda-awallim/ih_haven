import { Router } from "express";
import { ipKeyGenerator } from "express-rate-limit";
import { createHmac, randomUUID } from "node:crypto";
import {
  db,
  partnerAppealsTable,
  appealResponsesTable,
  respondersTable,
  activityLogsTable,
  APPEAL_STATUSES,
  APPEAL_URGENCIES,
  APPEAL_CATEGORIES,
  type AppealStatus,
  type PartnerAppeal,
} from "@workspace/db";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod/v4";
import {
  requireAuth,
  requireRole,
  type AuthedRequest,
} from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { crisisAwareLimiter } from "../lib/crisis-aware-limiter.js";
import { getSessionSecret } from "../lib/secrets.js";

const router = Router();

// Prefer a dedicated HMAC key, falling back to the session secret helper.
// SECURITY: never fall back to a hard-coded literal — getSessionSecret()
// fails closed in production (throws if SESSION_SECRET is unset) and only
// mints an ephemeral per-process secret in dev/test.
function getAppealHmacKey(): string {
  return (
    process.env.APPEAL_HMAC_KEY ||
    process.env.PLEDGE_HMAC_KEY ||
    getSessionSecret()
  );
}

const STATUS_SET = new Set<AppealStatus>(APPEAL_STATUSES);
const URGENCY_SET = new Set<string>(APPEAL_URGENCIES);
const CATEGORY_SET = new Set<string>(APPEAL_CATEGORIES);

// Server-side state machine. Each action lists statuses it is allowed to be
// invoked from. Anything else returns 409 Conflict.
const ALLOWED_TRANSITIONS = {
  patch: new Set<AppealStatus>(["draft", "pending_review", "published", "withdrawn"]),
  withdraw: new Set<AppealStatus>(["pending_review", "published"]),
  fulfill: new Set<AppealStatus>(["published"]),
  publish: new Set<AppealStatus>(["pending_review"]),
  reject: new Set<AppealStatus>(["pending_review", "published"]),
} as const;

function transitionDenied(action: keyof typeof ALLOWED_TRANSITIONS, status: string) {
  if (!ALLOWED_TRANSITIONS[action].has(status as AppealStatus)) {
    return {
      error: "InvalidTransition",
      message: {
        ar: "لا يمكن تنفيذ هذا الإجراء على المناشدة في حالتها الحاليّة.",
        en: "This action is not allowed for the appeal in its current state.",
      },
      currentStatus: status,
    };
  }
  return null;
}

function hmacIp(ip: string): string {
  return createHmac("sha256", getAppealHmacKey()).update(ip).digest("hex");
}

function clientIp(req: { ip?: string; headers: Record<string, unknown> }): string {
  const xff = (req.headers["x-forwarded-for"] as string | undefined) ?? "";
  const first = xff.split(",")[0]?.trim();
  return first || req.ip || "0.0.0.0";
}

const publicReadLimiter = crisisAwareLimiter({
  windowMs: 60_000,
  baseMax: 90,
  message: { error: "TooManyRequests" },
});

const respondLimiter = crisisAwareLimiter({
  windowMs: 10 * 60_000,
  baseMax: 8,
  keyGenerator: (req) => ipKeyGenerator(clientIp(req)),
  message: { error: "TooManyRequests" },
});

// Schemas ----------------------------------------------------------------

const createSchema = z.object({
  titleAr: z.string().trim().max(255).default(""),
  titleEn: z.string().trim().max(255).default(""),
  bodyAr: z.string().trim().max(4000).default(""),
  bodyEn: z.string().trim().max(4000).default(""),
  urgency: z.enum(APPEAL_URGENCIES).default("medium"),
  categories: z.array(z.enum(APPEAL_CATEGORIES)).max(8).default([]),
  targetGovernorate: z.string().trim().max(50).default(""),
  targetQuantity: z.string().trim().max(255).default(""),
  deadline: z
    .string()
    .datetime({ offset: true })
    .nullable()
    .optional(),
  contactPhone: z.string().trim().max(50).default(""),
  contactEmail: z.string().trim().max(255).default(""),
  contactNotes: z.string().trim().max(500).default(""),
  submitForReview: z.boolean().default(false),
});

const updateSchema = createSchema.partial();

const respondSchema = z.object({
  helperName: z.string().trim().min(1).max(120),
  helperContact: z.string().trim().max(255).default(""),
  message: z.string().trim().max(500).default(""),
  countryCode: z
    .string()
    .trim()
    .length(2)
    .regex(/^[A-Z]{2}$/i)
    .optional(),
});

// Helpers ----------------------------------------------------------------

function shapePublic(row: PartnerAppeal, responderName: string) {
  return {
    id: row.id,
    responderName,
    titleAr: row.titleAr,
    titleEn: row.titleEn,
    bodyAr: row.bodyAr,
    bodyEn: row.bodyEn,
    urgency: row.urgency,
    categories: JSON.parse(row.categories || "[]") as string[],
    targetGovernorate: row.targetGovernorate,
    targetQuantity: row.targetQuantity,
    deadline: row.deadline ? row.deadline.toISOString() : null,
    contactPhone: row.contactPhone,
    contactEmail: row.contactEmail,
    contactNotes: row.contactNotes,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    fulfilledAt: row.fulfilledAt ? row.fulfilledAt.toISOString() : null,
    responseCount: row.responseCount,
    viewCount: row.viewCount,
  };
}

function shapeOwn(row: PartnerAppeal) {
  return {
    id: row.id,
    responderId: row.responderId,
    titleAr: row.titleAr,
    titleEn: row.titleEn,
    bodyAr: row.bodyAr,
    bodyEn: row.bodyEn,
    urgency: row.urgency,
    categories: JSON.parse(row.categories || "[]") as string[],
    targetGovernorate: row.targetGovernorate,
    targetQuantity: row.targetQuantity,
    deadline: row.deadline ? row.deadline.toISOString() : null,
    contactPhone: row.contactPhone,
    contactEmail: row.contactEmail,
    contactNotes: row.contactNotes,
    status: row.status as AppealStatus,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    fulfilledAt: row.fulfilledAt ? row.fulfilledAt.toISOString() : null,
    rejectionReason: row.rejectionReason,
    responseCount: row.responseCount,
    viewCount: row.viewCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function shapeAdmin(row: PartnerAppeal, responderName: string | null) {
  return { ...shapeOwn(row), responderName: responderName ?? "" };
}

async function getOwnedResponderForUser(userId: string) {
  const [r] = await db
    .select()
    .from(respondersTable)
    .where(eq(respondersTable.userId, userId))
    .limit(1);
  return r ?? null;
}

// PUBLIC -----------------------------------------------------------------

// GET /api/appeals/public — public, paginated, only published.
router.get("/public", publicReadLimiter, async (req, res) => {
  const urgency = (req.query.urgency as string | undefined)?.trim() ?? "";
  const category = (req.query.category as string | undefined)?.trim() ?? "";
  const governorate =
    (req.query.governorate as string | undefined)?.trim() ?? "";
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt((req.query.limit as string) ?? "30", 10) || 30),
  );

  const conds = [eq(partnerAppealsTable.status, "published")];
  if (urgency && URGENCY_SET.has(urgency)) {
    conds.push(eq(partnerAppealsTable.urgency, urgency));
  }
  if (governorate) {
    conds.push(eq(partnerAppealsTable.targetGovernorate, governorate));
  }

  const rows = await db
    .select({
      appeal: partnerAppealsTable,
      responderName: respondersTable.name,
    })
    .from(partnerAppealsTable)
    .leftJoin(
      respondersTable,
      eq(respondersTable.id, partnerAppealsTable.responderId),
    )
    .where(and(...conds))
    .orderBy(desc(partnerAppealsTable.publishedAt))
    .limit(limit);

  let entries = rows.map((r) =>
    shapePublic(r.appeal, r.responderName ?? "—"),
  );
  if (category && CATEGORY_SET.has(category)) {
    entries = entries.filter((a) => a.categories.includes(category));
  }
  res.json({ entries });
});

// GET /api/appeals/public/:id — public single (increments view).
router.get("/public/:id", publicReadLimiter, async (req, res) => {
  const [row] = await db
    .select({
      appeal: partnerAppealsTable,
      responderName: respondersTable.name,
    })
    .from(partnerAppealsTable)
    .leftJoin(
      respondersTable,
      eq(respondersTable.id, partnerAppealsTable.responderId),
    )
    .where(eq(partnerAppealsTable.id, req.params.id))
    .limit(1);
  if (!row || row.appeal.status !== "published") {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  await db
    .update(partnerAppealsTable)
    .set({ viewCount: sql`${partnerAppealsTable.viewCount} + 1` })
    .where(eq(partnerAppealsTable.id, row.appeal.id));
  res.json(shapePublic(row.appeal, row.responderName ?? "—"));
});

// POST /api/appeals/public/:id/respond — anyone can offer help. IP-deduped.
router.post("/public/:id/respond", respondLimiter, async (req, res) => {
  const parsed = respondSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const [appeal] = await db
    .select()
    .from(partnerAppealsTable)
    .where(eq(partnerAppealsTable.id, req.params.id))
    .limit(1);
  if (!appeal || appeal.status !== "published") {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  const ip = clientIp(req);
  const contactHash = hmacIp(ip);
  // Wrap the dedup-aware insert + counter bump in one transaction so the
  // denormalised responseCount on partner_appeals can never drift from the
  // true appeal_responses total. The insert dedups atomically via the
  // (appeal_id, contact_hash) unique index — concurrent duplicate
  // submissions race-safely no-op — and responseCount is incremented ONLY
  // when a genuinely new response was inserted, all-or-nothing.
  const recorded = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(appealResponsesTable)
      .values({
        id: randomUUID(),
        appealId: appeal.id,
        contactHash,
        contactKind: "ip",
        helperName: parsed.data.helperName,
        helperContact: parsed.data.helperContact,
        message: parsed.data.message,
        countryCode: (parsed.data.countryCode ?? "").toUpperCase(),
      })
      .onConflictDoNothing({
        target: [appealResponsesTable.appealId, appealResponsesTable.contactHash],
      })
      .returning({ id: appealResponsesTable.id });
    if (inserted.length === 0) {
      // Duplicate response from the same contact — counter stays put.
      return false;
    }
    await tx
      .update(partnerAppealsTable)
      .set({ responseCount: sql`${partnerAppealsTable.responseCount} + 1` })
      .where(eq(partnerAppealsTable.id, appeal.id));
    return true;
  });
  if (!recorded) {
    res.json({ ok: true, alreadyRecorded: true });
    return;
  }
  res.status(201).json({ ok: true, alreadyRecorded: false });
});

// PARTNER (self-service) -------------------------------------------------

// GET /api/appeals/me — partner's own appeals (any status).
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
      .from(partnerAppealsTable)
      .where(eq(partnerAppealsTable.responderId, responder.id))
      .orderBy(desc(partnerAppealsTable.createdAt));
    res.json({
      entries: rows.map(shapeOwn),
      responder: { id: responder.id, name: responder.name },
    });
  },
);

// GET /api/appeals/me/:id/responses — list helpers for one of my appeals.
router.get(
  "/me/:id/responses",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const [appeal] = await db
      .select()
      .from(partnerAppealsTable)
      .where(eq(partnerAppealsTable.id, req.params.id))
      .limit(1);
    if (
      !appeal ||
      (user.role !== "super_admin" && appeal.responderId !== responder.id)
    ) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const rows = await db
      .select()
      .from(appealResponsesTable)
      .where(eq(appealResponsesTable.appealId, appeal.id))
      .orderBy(desc(appealResponsesTable.createdAt))
      .limit(200);
    res.json({
      entries: rows.map((r) => ({
        id: r.id,
        helperName: r.helperName,
        helperContact: r.helperContact,
        message: r.message,
        countryCode: r.countryCode,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  },
);

// POST /api/appeals — partner creates a draft (or submits for review).
router.post(
  "/",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(403).json({
        error: "NoResponderProfile",
        message: {
          ar: "تحتاج إلى ملفّ شريك معتمد قبل إنشاء المناشدات.",
          en: "You need an approved responder profile before creating appeals.",
        },
      });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const status: AppealStatus = d.submitForReview ? "pending_review" : "draft";
    const [row] = await db
      .insert(partnerAppealsTable)
      .values({
        id,
        responderId: responder.id,
        titleAr: d.titleAr,
        titleEn: d.titleEn,
        bodyAr: d.bodyAr,
        bodyEn: d.bodyEn,
        urgency: d.urgency,
        categories: JSON.stringify(d.categories),
        targetGovernorate: d.targetGovernorate,
        targetQuantity: d.targetQuantity,
        deadline: d.deadline ? new Date(d.deadline) : null,
        contactPhone: d.contactPhone || responder.contactPhone || "",
        contactEmail: d.contactEmail || responder.contactEmail || "",
        contactNotes: d.contactNotes,
        status,
      })
      .returning();
    if (!row) {
      res.status(500).json({ error: "InsertFailed" });
      return;
    }
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: status === "pending_review" ? "appeal_submitted" : "appeal_drafted",
      description: status === "pending_review" ? "Appeal submitted for review" : "Appeal drafted",
      metadata: JSON.stringify({ appealId: id, responderId: responder.id }),
    });
    logger.info({ appealId: id, responderId: responder.id, status }, "appeal_created");
    res.status(201).json(shapeOwn(row));
  },
);

// PATCH /api/appeals/me/:id — partner edits own appeal.
router.patch(
  "/me/:id",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(403).json({ error: "NoResponderProfile" });
      return;
    }
    const [appeal] = await db
      .select()
      .from(partnerAppealsTable)
      .where(eq(partnerAppealsTable.id, req.params.id))
      .limit(1);
    if (
      !appeal ||
      (user.role !== "super_admin" && appeal.responderId !== responder.id)
    ) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("patch", appeal.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    const d = parsed.data;
    const update: Partial<PartnerAppeal> = { updatedAt: new Date() };
    if (d.titleAr !== undefined) update.titleAr = d.titleAr;
    if (d.titleEn !== undefined) update.titleEn = d.titleEn;
    if (d.bodyAr !== undefined) update.bodyAr = d.bodyAr;
    if (d.bodyEn !== undefined) update.bodyEn = d.bodyEn;
    if (d.urgency !== undefined) update.urgency = d.urgency;
    if (d.categories !== undefined)
      update.categories = JSON.stringify(d.categories);
    if (d.targetGovernorate !== undefined)
      update.targetGovernorate = d.targetGovernorate;
    if (d.targetQuantity !== undefined)
      update.targetQuantity = d.targetQuantity;
    if (d.deadline !== undefined) {
      update.deadline = d.deadline ? new Date(d.deadline) : null;
    }
    if (d.contactPhone !== undefined) update.contactPhone = d.contactPhone;
    if (d.contactEmail !== undefined) update.contactEmail = d.contactEmail;
    if (d.contactNotes !== undefined) update.contactNotes = d.contactNotes;
    if (d.submitForReview && (appeal.status === "draft" || appeal.status === "withdrawn")) {
      update.status = "pending_review";
    }
    const [row] = await db
      .update(partnerAppealsTable)
      .set(update)
      .where(eq(partnerAppealsTable.id, appeal.id))
      .returning();
    res.json(shapeOwn(row!));
  },
);

// POST /api/appeals/me/:id/withdraw — partner withdraws.
router.post(
  "/me/:id/withdraw",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(403).json({ error: "NoResponderProfile" });
      return;
    }
    const [appeal] = await db
      .select()
      .from(partnerAppealsTable)
      .where(eq(partnerAppealsTable.id, req.params.id))
      .limit(1);
    if (
      !appeal ||
      (user.role !== "super_admin" && appeal.responderId !== responder.id)
    ) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("withdraw", appeal.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    // Status-guarded UPDATE prevents the TOCTOU race where another
    // actor already moved the row between our SELECT and UPDATE.
    const [row] = await db
      .update(partnerAppealsTable)
      .set({ status: "withdrawn", updatedAt: new Date() })
      .where(
        and(
          eq(partnerAppealsTable.id, appeal.id),
          eq(partnerAppealsTable.status, appeal.status),
        ),
      )
      .returning();
    if (!row) {
      res.status(409).json({
        error: "InvalidTransition",
        message: {
          ar: "تغيّرت حالة المناشدة قبل تنفيذ الإجراء. أعِد التحميل.",
          en: "Appeal state changed before the action ran. Reload and retry.",
        },
      });
      return;
    }
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: "appeal_withdrawn",
      description: "Appeal withdrawn by responder",
      metadata: JSON.stringify({ appealId: appeal.id }),
    });
    res.json(shapeOwn(row!));
  },
);

// POST /api/appeals/me/:id/fulfill — partner marks fulfilled.
router.post(
  "/me/:id/fulfill",
  requireAuth,
  requireRole("super_admin", "org_admin", "volunteer_coordinator"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(403).json({ error: "NoResponderProfile" });
      return;
    }
    const [appeal] = await db
      .select()
      .from(partnerAppealsTable)
      .where(eq(partnerAppealsTable.id, req.params.id))
      .limit(1);
    if (
      !appeal ||
      (user.role !== "super_admin" && appeal.responderId !== responder.id)
    ) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("fulfill", appeal.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    // Status-guarded UPDATE prevents the TOCTOU race where another
    // actor already moved the row between our SELECT and UPDATE.
    const [row] = await db
      .update(partnerAppealsTable)
      .set({ status: "fulfilled", fulfilledAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(partnerAppealsTable.id, appeal.id),
          eq(partnerAppealsTable.status, "published"),
        ),
      )
      .returning();
    if (!row) {
      res.status(409).json({
        error: "InvalidTransition",
        message: {
          ar: "تغيّرت حالة المناشدة قبل تنفيذ الإجراء. أعِد التحميل.",
          en: "Appeal state changed before the action ran. Reload and retry.",
        },
      });
      return;
    }
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: "appeal_fulfilled",
      description: "Appeal marked as fulfilled",
      metadata: JSON.stringify({ appealId: appeal.id }),
    });
    res.json(shapeOwn(row!));
  },
);

// ADMIN ------------------------------------------------------------------

// GET /api/appeals/admin/queue — admin moderation list.
router.get(
  "/admin/queue",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const status = ((req.query.status as string | undefined) ?? "pending_review").trim();
    const allowed = new Set([...APPEAL_STATUSES, "all"]);
    if (!allowed.has(status as AppealStatus | "all")) {
      res.status(400).json({ error: "InvalidStatus" });
      return;
    }
    const rows = await db
      .select({
        appeal: partnerAppealsTable,
        responderName: respondersTable.name,
      })
      .from(partnerAppealsTable)
      .leftJoin(
        respondersTable,
        eq(respondersTable.id, partnerAppealsTable.responderId),
      )
      .where(
        status === "all"
          ? undefined
          : eq(partnerAppealsTable.status, status),
      )
      .orderBy(desc(partnerAppealsTable.createdAt))
      .limit(500);
    res.json({
      entries: rows.map((r) => shapeAdmin(r.appeal, r.responderName)),
    });
  },
);

// POST /api/appeals/admin/:id/publish — admin publishes (verified responders only).
router.post(
  "/admin/:id/publish",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const [appeal] = await db
      .select()
      .from(partnerAppealsTable)
      .where(eq(partnerAppealsTable.id, req.params.id))
      .limit(1);
    if (!appeal) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("publish", appeal.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    const [responder] = await db
      .select()
      .from(respondersTable)
      .where(eq(respondersTable.id, appeal.responderId))
      .limit(1);
    if (!responder || !responder.isActive) {
      res.status(400).json({
        error: "ResponderInactive",
        message: {
          ar: "ملفّ الشريك غير مُفَعَّل. يجب اعتماد الشريك قبل نشر المناشدة.",
          en: "Responder profile is inactive. Approve the responder before publishing the appeal.",
        },
      });
      return;
    }
    // Status-guarded UPDATE prevents the TOCTOU race where another
    // actor already moved the row between our SELECT and UPDATE.
    const [row] = await db
      .update(partnerAppealsTable)
      .set({
        status: "published",
        publishedAt: new Date(),
        rejectionReason: "",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(partnerAppealsTable.id, appeal.id),
          eq(partnerAppealsTable.status, "pending_review"),
        ),
      )
      .returning();
    if (!row) {
      res.status(409).json({
        error: "InvalidTransition",
        message: {
          ar: "تغيّرت حالة المناشدة قبل تنفيذ الإجراء. أعِد التحميل.",
          en: "Appeal state changed before the action ran. Reload and retry.",
        },
      });
      return;
    }
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: "appeal_published",
      description: "Appeal published by admin",
      metadata: JSON.stringify({ appealId: appeal.id }),
    });
    logger.info({ appealId: appeal.id, actorId: user.id }, "appeal_published");
    res.json(shapeAdmin(row!, responder.name));
  },
);

// POST /api/appeals/admin/:id/reject — admin rejects with reason.
router.post(
  "/admin/:id/reject",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const reason = z
      .object({ reason: z.string().trim().min(1).max(500) })
      .safeParse(req.body);
    if (!reason.success) {
      res.status(400).json({ error: "ReasonRequired" });
      return;
    }
    const { user } = req as AuthedRequest;
    const [appeal] = await db
      .select()
      .from(partnerAppealsTable)
      .where(eq(partnerAppealsTable.id, req.params.id))
      .limit(1);
    if (!appeal) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const denied = transitionDenied("reject", appeal.status);
    if (denied) {
      res.status(409).json(denied);
      return;
    }
    // Status-guarded UPDATE prevents the TOCTOU race where another
    // actor already moved the row between our SELECT and UPDATE.
    const [row] = await db
      .update(partnerAppealsTable)
      .set({
        status: "rejected",
        rejectionReason: reason.data.reason,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(partnerAppealsTable.id, appeal.id),
          eq(partnerAppealsTable.status, appeal.status),
        ),
      )
      .returning();
    if (!row) {
      res.status(409).json({
        error: "InvalidTransition",
        message: {
          ar: "تغيّرت حالة المناشدة قبل تنفيذ الإجراء. أعِد التحميل.",
          en: "Appeal state changed before the action ran. Reload and retry.",
        },
      });
      return;
    }
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId: user.id,
      action: "appeal_rejected",
      description: `Appeal rejected: ${reason.data.reason}`,
      metadata: JSON.stringify({
        appealId: appeal.id,
        reason: reason.data.reason,
      }),
    });
    res.json(shapeOwn(row!));
  },
);

export default router;
