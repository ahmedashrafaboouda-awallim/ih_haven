import { Router } from "express";
import rateLimit from "express-rate-limit";
import { randomUUID } from "node:crypto";
import {
  db,
  dailyBriefsTable,
  activityLogsTable,
  DAILY_BRIEF_STATUSES,
  type DailyBriefStatus,
  type DailyBrief,
} from "@workspace/db";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { z } from "zod/v4";
import {
  requireAuth,
  requireRole,
  type AuthedRequest,
} from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";

const router = Router();

const STATUS_SET = new Set<DailyBriefStatus>(DAILY_BRIEF_STATUSES);

const ALLOWED_TRANSITIONS = {
  patch: new Set<DailyBriefStatus>(["draft"]),
  publish: new Set<DailyBriefStatus>(["draft"]),
  unpublish: new Set<DailyBriefStatus>(["published"]),
  archive: new Set<DailyBriefStatus>(["draft", "published"]),
} as const;

const ADMIN_ROLES = ["super_admin", "org_admin", "volunteer_coordinator"] as const;

const publicReadLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const adminWriteLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const URL_PATTERN = /^https?:\/\//i;

const briefBodySchema = z.object({
  briefDate: z
    .string()
    .regex(ISO_DATE, "briefDate must be YYYY-MM-DD")
    .refine((val) => {
      const d = new Date(`${val}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === val;
    }, "briefDate must be a valid calendar date"),
  titleAr: z.string().trim().min(3).max(240),
  titleEn: z.string().trim().min(3).max(240),
  summaryAr: z.string().trim().max(600).default(""),
  summaryEn: z.string().trim().max(600).default(""),
  bodyAr: z.string().trim().max(20_000).default(""),
  bodyEn: z.string().trim().max(20_000).default(""),
  martyrsToday: z.number().int().min(0).max(100_000).default(0),
  injuredToday: z.number().int().min(0).max(1_000_000).default(0),
  displacedToday: z.number().int().min(0).max(10_000_000).default(0),
  aidTrucksEntered: z.number().int().min(0).max(100_000).default(0),
  governoratesAffected: z.array(z.string().trim().min(1).max(60)).max(8).default([]),
  sourceUrls: z
    .array(z.string().trim().regex(URL_PATTERN, "must start with http(s)://").max(500))
    .max(20)
    .default([]),
  pullQuoteAr: z.string().trim().max(500).default(""),
  pullQuoteEn: z.string().trim().max(500).default(""),
  pullQuoteAttribution: z.string().trim().max(200).default(""),
});

const patchBodySchema = briefBodySchema.partial();

type BriefForPublic = {
  id: string;
  briefDate: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  bodyAr: string;
  bodyEn: string;
  martyrsToday: number;
  injuredToday: number;
  displacedToday: number;
  aidTrucksEntered: number;
  governoratesAffected: string[];
  sourceUrls: string[];
  pullQuoteAr: string;
  pullQuoteEn: string;
  pullQuoteAttribution: string;
  publishedAt: string | null;
  viewCount: number;
};

function safeJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function publicShape(b: DailyBrief): BriefForPublic {
  return {
    id: b.id,
    briefDate: b.briefDate,
    titleAr: b.titleAr,
    titleEn: b.titleEn,
    summaryAr: b.summaryAr,
    summaryEn: b.summaryEn,
    bodyAr: b.bodyAr,
    bodyEn: b.bodyEn,
    martyrsToday: b.martyrsToday,
    injuredToday: b.injuredToday,
    displacedToday: b.displacedToday,
    aidTrucksEntered: b.aidTrucksEntered,
    governoratesAffected: safeJsonArray(b.governoratesAffected),
    sourceUrls: safeJsonArray(b.sourceUrls),
    pullQuoteAr: b.pullQuoteAr,
    pullQuoteEn: b.pullQuoteEn,
    pullQuoteAttribution: b.pullQuoteAttribution,
    publishedAt: b.publishedAt ? b.publishedAt.toISOString() : null,
    viewCount: b.viewCount,
  };
}

function adminShape(b: DailyBrief) {
  return {
    ...publicShape(b),
    status: b.status as DailyBriefStatus,
    authoredByUserId: b.authoredByUserId,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

function invalidTransition(reason: string) {
  return {
    ok: false as const,
    code: "InvalidTransition" as const,
    error: reason,
    error_ar: "حالة المُلَخَّص لا تسمح بهذا الإجراء.",
  };
}

// ========== PUBLIC ENDPOINTS ==========

router.get("/public", publicReadLimiter, async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 60);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const rows = await db
      .select()
      .from(dailyBriefsTable)
      .where(eq(dailyBriefsTable.status, "published"))
      .orderBy(desc(dailyBriefsTable.briefDate), desc(dailyBriefsTable.publishedAt))
      .limit(limit)
      .offset(offset);
    const totalRow = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(dailyBriefsTable)
      .where(eq(dailyBriefsTable.status, "published"));
    res.json({ ok: true, items: rows.map(publicShape), total: totalRow[0]?.c ?? 0 });
  } catch (err) {
    logger.error({ err }, "[daily-briefs] /public failed");
    res.status(500).json({ ok: false, error: "InternalError" });
  }
});

router.get("/public/latest", publicReadLimiter, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(dailyBriefsTable)
      .where(eq(dailyBriefsTable.status, "published"))
      .orderBy(desc(dailyBriefsTable.briefDate), desc(dailyBriefsTable.publishedAt))
      .limit(1);
    if (rows.length === 0) {
      res.json({ ok: true, brief: null });
      return;
    }
    res.json({ ok: true, brief: publicShape(rows[0]) });
  } catch (err) {
    logger.error({ err }, "[daily-briefs] /public/latest failed");
    res.status(500).json({ ok: false, error: "InternalError" });
  }
});

router.get("/public/stats", publicReadLimiter, async (_req, res) => {
  try {
    const last30 = new Date();
    last30.setDate(last30.getDate() - 30);
    const last30Iso = last30.toISOString().slice(0, 10);

    const [totalRow] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(dailyBriefsTable)
      .where(eq(dailyBriefsTable.status, "published"));

    const [sumsRow] = await db
      .select({
        martyrs: sql<number>`COALESCE(SUM(${dailyBriefsTable.martyrsToday}), 0)::int`,
        injured: sql<number>`COALESCE(SUM(${dailyBriefsTable.injuredToday}), 0)::int`,
        displaced: sql<number>`COALESCE(SUM(${dailyBriefsTable.displacedToday}), 0)::int`,
        trucks: sql<number>`COALESCE(SUM(${dailyBriefsTable.aidTrucksEntered}), 0)::int`,
      })
      .from(dailyBriefsTable)
      .where(
        and(
          eq(dailyBriefsTable.status, "published"),
          gte(dailyBriefsTable.briefDate, last30Iso),
        ),
      );

    const [latestRow] = await db
      .select({ d: dailyBriefsTable.briefDate, t: dailyBriefsTable.publishedAt })
      .from(dailyBriefsTable)
      .where(eq(dailyBriefsTable.status, "published"))
      .orderBy(desc(dailyBriefsTable.briefDate), desc(dailyBriefsTable.publishedAt))
      .limit(1);

    res.json({
      ok: true,
      stats: {
        totalBriefs: totalRow?.c ?? 0,
        last30Days: {
          martyrs: sumsRow?.martyrs ?? 0,
          injured: sumsRow?.injured ?? 0,
          displaced: sumsRow?.displaced ?? 0,
          aidTrucks: sumsRow?.trucks ?? 0,
        },
        latestBriefDate: latestRow?.d ?? null,
        latestPublishedAt: latestRow?.t ? latestRow.t.toISOString() : null,
      },
    });
  } catch (err) {
    logger.error({ err }, "[daily-briefs] /public/stats failed");
    res.status(500).json({ ok: false, error: "InternalError" });
  }
});

router.get("/public/by-date/:date", publicReadLimiter, async (req, res) => {
  const date = req.params.date;
  if (!ISO_DATE.test(date)) {
    res.status(400).json({ ok: false, error: "InvalidDate" });
    return;
  }
  try {
    const rows = await db
      .select()
      .from(dailyBriefsTable)
      .where(
        and(
          eq(dailyBriefsTable.briefDate, date),
          eq(dailyBriefsTable.status, "published"),
        ),
      )
      .limit(1);
    if (rows.length === 0) {
      res.status(404).json({ ok: false, error: "NotFound" });
      return;
    }
    await db
      .update(dailyBriefsTable)
      .set({ viewCount: sql`${dailyBriefsTable.viewCount} + 1` })
      .where(eq(dailyBriefsTable.id, rows[0].id));
    res.json({ ok: true, brief: publicShape(rows[0]) });
  } catch (err) {
    logger.error({ err }, "[daily-briefs] /public/by-date failed");
    res.status(500).json({ ok: false, error: "InternalError" });
  }
});

router.get("/public/:id", publicReadLimiter, async (req, res) => {
  const id = String(req.params.id || "").trim();
  if (id.length === 0 || id.length > 36) {
    res.status(400).json({ ok: false, error: "InvalidId" });
    return;
  }
  try {
    const rows = await db
      .select()
      .from(dailyBriefsTable)
      .where(
        and(eq(dailyBriefsTable.id, id), eq(dailyBriefsTable.status, "published")),
      )
      .limit(1);
    if (rows.length === 0) {
      res.status(404).json({ ok: false, error: "NotFound" });
      return;
    }
    await db
      .update(dailyBriefsTable)
      .set({ viewCount: sql`${dailyBriefsTable.viewCount} + 1` })
      .where(eq(dailyBriefsTable.id, id));
    res.json({ ok: true, brief: publicShape(rows[0]) });
  } catch (err) {
    logger.error({ err }, "[daily-briefs] /public/:id failed");
    res.status(500).json({ ok: false, error: "InternalError" });
  }
});

// ========== ADMIN ENDPOINTS ==========

router.get(
  "/admin/queue",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  async (req: AuthedRequest, res) => {
    try {
      const statusFilter = String(req.query.status || "").trim();
      const where = STATUS_SET.has(statusFilter as DailyBriefStatus)
        ? eq(dailyBriefsTable.status, statusFilter as DailyBriefStatus)
        : undefined;
      const rows = await db
        .select()
        .from(dailyBriefsTable)
        .where(where as any)
        .orderBy(desc(dailyBriefsTable.briefDate), desc(dailyBriefsTable.updatedAt))
        .limit(200);
      res.json({ ok: true, items: rows.map(adminShape) });
    } catch (err) {
      logger.error({ err }, "[daily-briefs] /admin/queue failed");
      res.status(500).json({ ok: false, error: "InternalError" });
    }
  },
);

router.get(
  "/admin/:id",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  async (req: AuthedRequest, res) => {
    const id = String(req.params.id || "").trim();
    try {
      const rows = await db
        .select()
        .from(dailyBriefsTable)
        .where(eq(dailyBriefsTable.id, id))
        .limit(1);
      if (rows.length === 0) {
        res.status(404).json({ ok: false, error: "NotFound" });
        return;
      }
      res.json({ ok: true, brief: adminShape(rows[0]) });
    } catch (err) {
      logger.error({ err }, "[daily-briefs] /admin/:id failed");
      res.status(500).json({ ok: false, error: "InternalError" });
    }
  },
);

router.post(
  "/admin",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req: AuthedRequest, res) => {
    const parsed = briefBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const userId = req.user?.id ?? null;
    const data = parsed.data;
    try {
      const [inserted] = await db
        .insert(dailyBriefsTable)
        .values({
          briefDate: data.briefDate,
          titleAr: data.titleAr,
          titleEn: data.titleEn,
          summaryAr: data.summaryAr,
          summaryEn: data.summaryEn,
          bodyAr: data.bodyAr,
          bodyEn: data.bodyEn,
          martyrsToday: data.martyrsToday,
          injuredToday: data.injuredToday,
          displacedToday: data.displacedToday,
          aidTrucksEntered: data.aidTrucksEntered,
          governoratesAffected: JSON.stringify(data.governoratesAffected),
          sourceUrls: JSON.stringify(data.sourceUrls),
          pullQuoteAr: data.pullQuoteAr,
          pullQuoteEn: data.pullQuoteEn,
          pullQuoteAttribution: data.pullQuoteAttribution,
          status: "draft",
          authoredByUserId: userId,
        })
        .returning();
      await db.insert(activityLogsTable).values({
        id: randomUUID(),
        actorId: userId,
        action: "daily_brief_created",
        description: `Daily brief draft created for ${data.briefDate}.`,
        metadata: JSON.stringify({ briefId: inserted.id, briefDate: data.briefDate }),
      });
      res.status(201).json({ ok: true, brief: adminShape(inserted) });
    } catch (err: any) {
      const msg = String(err?.message ?? err);
      if (msg.includes("daily_briefs_brief_date_unique") || msg.includes("duplicate key")) {
        res.status(409).json({
          ok: false,
          error: "DuplicateDate",
          error_ar: "يوجد مُلَخَّص لهذا التاريخ بالفعل.",
        });
        return;
      }
      logger.error({ err }, "[daily-briefs] POST /admin failed");
      res.status(500).json({ ok: false, error: "InternalError" });
    }
  },
);

router.patch(
  "/admin/:id",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req: AuthedRequest, res) => {
    const id = String(req.params.id || "").trim();
    const parsed = patchBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const data = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (data.briefDate !== undefined) updates.briefDate = data.briefDate;
    if (data.titleAr !== undefined) updates.titleAr = data.titleAr;
    if (data.titleEn !== undefined) updates.titleEn = data.titleEn;
    if (data.summaryAr !== undefined) updates.summaryAr = data.summaryAr;
    if (data.summaryEn !== undefined) updates.summaryEn = data.summaryEn;
    if (data.bodyAr !== undefined) updates.bodyAr = data.bodyAr;
    if (data.bodyEn !== undefined) updates.bodyEn = data.bodyEn;
    if (data.martyrsToday !== undefined) updates.martyrsToday = data.martyrsToday;
    if (data.injuredToday !== undefined) updates.injuredToday = data.injuredToday;
    if (data.displacedToday !== undefined) updates.displacedToday = data.displacedToday;
    if (data.aidTrucksEntered !== undefined) updates.aidTrucksEntered = data.aidTrucksEntered;
    if (data.governoratesAffected !== undefined)
      updates.governoratesAffected = JSON.stringify(data.governoratesAffected);
    if (data.sourceUrls !== undefined) updates.sourceUrls = JSON.stringify(data.sourceUrls);
    if (data.pullQuoteAr !== undefined) updates.pullQuoteAr = data.pullQuoteAr;
    if (data.pullQuoteEn !== undefined) updates.pullQuoteEn = data.pullQuoteEn;
    if (data.pullQuoteAttribution !== undefined)
      updates.pullQuoteAttribution = data.pullQuoteAttribution;

    try {
      const allowed = Array.from(ALLOWED_TRANSITIONS.patch);
      const result = await db
        .update(dailyBriefsTable)
        .set(updates)
        .where(
          and(
            eq(dailyBriefsTable.id, id),
            sql`${dailyBriefsTable.status} IN (${sql.join(
              allowed.map((s) => sql`${s}`),
              sql`, `,
            )})`,
          ),
        )
        .returning();
      if (result.length === 0) {
        const [exists] = await db
          .select({ s: dailyBriefsTable.status })
          .from(dailyBriefsTable)
          .where(eq(dailyBriefsTable.id, id))
          .limit(1);
        if (!exists) {
          res.status(404).json({ ok: false, error: "NotFound" });
          return;
        }
        res
          .status(409)
          .json(invalidTransition(`Cannot edit a brief in status ${exists.s}.`));
        return;
      }
      res.json({ ok: true, brief: adminShape(result[0]) });
    } catch (err: any) {
      const msg = String(err?.message ?? err);
      if (msg.includes("daily_briefs_brief_date_unique") || msg.includes("duplicate key")) {
        res.status(409).json({
          ok: false,
          error: "DuplicateDate",
          error_ar: "يوجد مُلَخَّص لهذا التاريخ بالفعل.",
        });
        return;
      }
      logger.error({ err }, "[daily-briefs] PATCH failed");
      res.status(500).json({ ok: false, error: "InternalError" });
    }
  },
);

async function transitionStatus(
  id: string,
  fromStatuses: ReadonlySet<DailyBriefStatus>,
  toStatus: DailyBriefStatus,
  extras: Record<string, unknown> = {},
) {
  const allowed = Array.from(fromStatuses);
  const result = await db
    .update(dailyBriefsTable)
    .set({ status: toStatus, updatedAt: new Date(), ...extras })
    .where(
      and(
        eq(dailyBriefsTable.id, id),
        sql`${dailyBriefsTable.status} IN (${sql.join(
          allowed.map((s) => sql`${s}`),
          sql`, `,
        )})`,
      ),
    )
    .returning();
  return result[0] ?? null;
}

router.post(
  "/admin/:id/publish",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req: AuthedRequest, res) => {
    const id = String(req.params.id || "").trim();
    try {
      const updated = await transitionStatus(id, ALLOWED_TRANSITIONS.publish, "published", {
        publishedAt: new Date(),
      });
      if (!updated) {
        const [exists] = await db
          .select({ s: dailyBriefsTable.status })
          .from(dailyBriefsTable)
          .where(eq(dailyBriefsTable.id, id))
          .limit(1);
        if (!exists) {
          res.status(404).json({ ok: false, error: "NotFound" });
          return;
        }
        res
          .status(409)
          .json(invalidTransition(`Cannot publish a brief in status ${exists.s}.`));
        return;
      }
      await db.insert(activityLogsTable).values({
        id: randomUUID(),
        actorId: req.user?.id ?? null,
        action: "daily_brief_published",
        description: `Daily brief for ${updated.briefDate} was published.`,
        metadata: JSON.stringify({ briefId: id, briefDate: updated.briefDate }),
      });
      res.json({ ok: true, brief: adminShape(updated) });
    } catch (err) {
      logger.error({ err }, "[daily-briefs] publish failed");
      res.status(500).json({ ok: false, error: "InternalError" });
    }
  },
);

router.post(
  "/admin/:id/unpublish",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req: AuthedRequest, res) => {
    const id = String(req.params.id || "").trim();
    try {
      const updated = await transitionStatus(id, ALLOWED_TRANSITIONS.unpublish, "draft", {
        publishedAt: null,
      });
      if (!updated) {
        const [exists] = await db
          .select({ s: dailyBriefsTable.status })
          .from(dailyBriefsTable)
          .where(eq(dailyBriefsTable.id, id))
          .limit(1);
        if (!exists) {
          res.status(404).json({ ok: false, error: "NotFound" });
          return;
        }
        res
          .status(409)
          .json(invalidTransition(`Cannot unpublish a brief in status ${exists.s}.`));
        return;
      }
      await db.insert(activityLogsTable).values({
        id: randomUUID(),
        actorId: req.user?.id ?? null,
        action: "daily_brief_unpublished",
        description: `Daily brief for ${updated.briefDate} reverted to draft.`,
        metadata: JSON.stringify({ briefId: id, briefDate: updated.briefDate }),
      });
      res.json({ ok: true, brief: adminShape(updated) });
    } catch (err) {
      logger.error({ err }, "[daily-briefs] unpublish failed");
      res.status(500).json({ ok: false, error: "InternalError" });
    }
  },
);

router.post(
  "/admin/:id/archive",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req: AuthedRequest, res) => {
    const id = String(req.params.id || "").trim();
    try {
      const updated = await transitionStatus(id, ALLOWED_TRANSITIONS.archive, "archived");
      if (!updated) {
        const [exists] = await db
          .select({ s: dailyBriefsTable.status })
          .from(dailyBriefsTable)
          .where(eq(dailyBriefsTable.id, id))
          .limit(1);
        if (!exists) {
          res.status(404).json({ ok: false, error: "NotFound" });
          return;
        }
        res
          .status(409)
          .json(invalidTransition(`Cannot archive a brief in status ${exists.s}.`));
        return;
      }
      await db.insert(activityLogsTable).values({
        id: randomUUID(),
        actorId: req.user?.id ?? null,
        action: "daily_brief_archived",
        description: `Daily brief for ${updated.briefDate} archived.`,
        metadata: JSON.stringify({ briefId: id, briefDate: updated.briefDate }),
      });
      res.json({ ok: true, brief: adminShape(updated) });
    } catch (err) {
      logger.error({ err }, "[daily-briefs] archive failed");
      res.status(500).json({ ok: false, error: "InternalError" });
    }
  },
);

router.delete(
  "/admin/:id",
  requireAuth,
  requireRole("super_admin"),
  adminWriteLimiter,
  async (req: AuthedRequest, res) => {
    const id = String(req.params.id || "").trim();
    try {
      const result = await db
        .delete(dailyBriefsTable)
        .where(and(eq(dailyBriefsTable.id, id), eq(dailyBriefsTable.status, "draft")))
        .returning({ id: dailyBriefsTable.id });
      if (result.length === 0) {
        res.status(409).json(invalidTransition("Only draft briefs can be deleted."));
        return;
      }
      await db.insert(activityLogsTable).values({
        id: randomUUID(),
        actorId: req.user?.id ?? null,
        action: "daily_brief_deleted",
        description: `Daily brief draft ${id} deleted.`,
        metadata: JSON.stringify({ briefId: id }),
      });
      res.json({ ok: true });
    } catch (err) {
      logger.error({ err }, "[daily-briefs] delete failed");
      res.status(500).json({ ok: false, error: "InternalError" });
    }
  },
);

export default router;
