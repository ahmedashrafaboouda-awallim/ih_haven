import { Router } from "express";
import rateLimit from "express-rate-limit";
import { randomUUID } from "node:crypto";
import {
  db,
  voicesFromGazaTable,
  respondersTable,
  activityLogsTable,
  VOICE_STATUSES,
  VOICE_LANGUAGES,
  VOICE_MOODS,
  GAZA_GOVERNORATES,
  type VoiceStatus,
  type VoiceLanguage,
  type VoiceMood,
  type GazaGovernorate,
  type VoiceFromGaza,
  type Responder,
} from "@workspace/db";
import { and, desc, eq, gte, isNotNull, sql, count } from "drizzle-orm";
import { z } from "zod/v4";
import {
  requireAuth,
  requireRole,
  type AuthedRequest,
} from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";

const router = Router();

const STATUS_SET = new Set<VoiceStatus>(VOICE_STATUSES);
const LANG_SET = new Set<VoiceLanguage>(VOICE_LANGUAGES);
const MOOD_SET = new Set<VoiceMood>(VOICE_MOODS);
const GOV_SET = new Set<GazaGovernorate>(GAZA_GOVERNORATES);

const ADMIN_ROLES = ["super_admin", "org_admin", "volunteer_coordinator"] as const;

const ALLOWED_TRANSITIONS = {
  approve: new Set<VoiceStatus>(["pending", "rejected"]),
  reject: new Set<VoiceStatus>(["pending", "approved"]),
  unapprove: new Set<VoiceStatus>(["approved"]),
} as const;

const DAILY_VOICE_LIMIT = 5;

const publicReadLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const partnerWriteLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const adminWriteLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const submitSchema = z
  .object({
    governorate: z.enum(GAZA_GOVERNORATES),
    mood: z.enum(VOICE_MOODS),
    language: z.enum(VOICE_LANGUAGES),
    bodyAr: z.string().trim().max(600).default(""),
    bodyEn: z.string().trim().max(600).default(""),
  })
  .refine(
    (d) => {
      if (d.language === "ar") return d.bodyAr.length >= 10;
      if (d.language === "en") return d.bodyEn.length >= 10;
      return d.bodyAr.length >= 10 && d.bodyEn.length >= 10;
    },
    { message: "Body text must be at least 10 characters for the selected language" },
  );

const rejectSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

async function getOwnedResponderForUser(userId: string): Promise<Responder | null> {
  const [r] = await db
    .select()
    .from(respondersTable)
    .where(eq(respondersTable.userId, userId))
    .limit(1);
  return r ?? null;
}

type VoicePublic = {
  id: string;
  authorDisplayName: string;
  authorOrgAr: string;
  authorOrgEn: string;
  governorate: GazaGovernorate;
  mood: VoiceMood;
  language: VoiceLanguage;
  bodyAr: string;
  bodyEn: string;
  viewCount: number;
  featured: boolean;
  createdAt: string;
};

function publicShape(v: VoiceFromGaza): VoicePublic {
  return {
    id: v.id,
    authorDisplayName: v.authorDisplayName,
    authorOrgAr: v.authorOrgAr,
    authorOrgEn: v.authorOrgEn,
    governorate: v.governorate as GazaGovernorate,
    mood: v.mood as VoiceMood,
    language: v.language as VoiceLanguage,
    bodyAr: v.bodyAr,
    bodyEn: v.bodyEn,
    viewCount: v.viewCount,
    featured: v.featuredAt !== null,
    createdAt: v.createdAt.toISOString(),
  };
}

function adminShape(v: VoiceFromGaza) {
  return {
    id: v.id,
    authorResponderId: v.authorResponderId,
    authorDisplayName: v.authorDisplayName,
    authorOrgAr: v.authorOrgAr,
    authorOrgEn: v.authorOrgEn,
    governorate: v.governorate as GazaGovernorate,
    mood: v.mood as VoiceMood,
    language: v.language as VoiceLanguage,
    bodyAr: v.bodyAr,
    bodyEn: v.bodyEn,
    status: v.status as VoiceStatus,
    rejectionReason: v.rejectionReason,
    viewCount: v.viewCount,
    featured: v.featuredAt !== null,
    moderatedAt: v.moderatedAt?.toISOString() ?? null,
    createdAt: v.createdAt.toISOString(),
  };
}

async function logActivity(
  actorId: string,
  action: string,
  targetType: string,
  targetId: string,
  description: string,
) {
  try {
    await db.insert(activityLogsTable).values({
      id: randomUUID(),
      actorId,
      action,
      description,
      metadata: JSON.stringify({ targetType, targetId }),
      createdAt: new Date(),
    });
  } catch (err) {
    logger.warn({ err, action, targetId }, "voices: failed to write activity log");
  }
}

// PUBLIC -------------------------------------------------------------------

router.get("/public", publicReadLimiter, async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? "30"), 10) || 30, 1), 100);
    const sort = String(req.query.sort ?? "recent");
    const mood = req.query.mood ? String(req.query.mood).trim() : "";
    const governorate = req.query.governorate ? String(req.query.governorate).trim() : "";
    const language = req.query.language ? String(req.query.language).trim() : "";

    const conditions = [eq(voicesFromGazaTable.status, "approved")];
    if (mood && MOOD_SET.has(mood as VoiceMood)) {
      conditions.push(eq(voicesFromGazaTable.mood, mood));
    }
    if (governorate && GOV_SET.has(governorate as GazaGovernorate)) {
      conditions.push(eq(voicesFromGazaTable.governorate, governorate));
    }
    if (language && LANG_SET.has(language as VoiceLanguage)) {
      conditions.push(eq(voicesFromGazaTable.language, language));
    }

    const orderBy =
      sort === "views"
        ? [desc(voicesFromGazaTable.viewCount), desc(voicesFromGazaTable.createdAt)]
        : sort === "featured"
          ? [
              sql`${voicesFromGazaTable.featuredAt} DESC NULLS LAST`,
              desc(voicesFromGazaTable.createdAt),
            ]
          : [desc(voicesFromGazaTable.createdAt)];

    const items = await db
      .select()
      .from(voicesFromGazaTable)
      .where(and(...conditions))
      .orderBy(...orderBy)
      .limit(limit);

    const [{ value: total }] = await db
      .select({ value: count() })
      .from(voicesFromGazaTable)
      .where(and(...conditions));

    res.json({ ok: true, items: items.map(publicShape), total });
  } catch (err) {
    logger.error({ err }, "voices list public failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.get("/public/stats", publicReadLimiter, async (_req, res) => {
  try {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);

    const [totals] = await db
      .select({
        approved: count(),
        views: sql<number>`COALESCE(SUM(${voicesFromGazaTable.viewCount}), 0)::int`,
      })
      .from(voicesFromGazaTable)
      .where(eq(voicesFromGazaTable.status, "approved"));

    const govRows = await db
      .selectDistinct({ governorate: voicesFromGazaTable.governorate })
      .from(voicesFromGazaTable)
      .where(eq(voicesFromGazaTable.status, "approved"));

    const [todayRow] = await db
      .select({ value: count() })
      .from(voicesFromGazaTable)
      .where(
        and(
          eq(voicesFromGazaTable.status, "approved"),
          gte(voicesFromGazaTable.createdAt, since),
        ),
      );

    const moodRows = await db
      .select({
        mood: voicesFromGazaTable.mood,
        value: count(),
      })
      .from(voicesFromGazaTable)
      .where(eq(voicesFromGazaTable.status, "approved"))
      .groupBy(voicesFromGazaTable.mood);

    const moodCounts: Record<string, number> = {};
    for (const m of VOICE_MOODS) moodCounts[m] = 0;
    for (const r of moodRows) moodCounts[r.mood] = r.value;

    res.json({
      ok: true,
      stats: {
        totalApproved: totals?.approved ?? 0,
        totalViews: Number(totals?.views ?? 0),
        governorates: govRows.length,
        approvedToday: todayRow?.value ?? 0,
        moodCounts,
      },
    });
  } catch (err) {
    logger.error({ err }, "voices stats failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.get("/public/featured", publicReadLimiter, async (_req, res) => {
  try {
    const featured = await db
      .select()
      .from(voicesFromGazaTable)
      .where(
        and(
          eq(voicesFromGazaTable.status, "approved"),
          isNotNull(voicesFromGazaTable.featuredAt),
        ),
      )
      .orderBy(sql`${voicesFromGazaTable.featuredAt} DESC NULLS LAST`)
      .limit(3);

    if (featured.length >= 3) {
      res.json({ ok: true, items: featured.map(publicShape) }); return;
    }

    const fillCount = 3 - featured.length;
    const featuredIds = featured.map((f) => f.id);
    const fillerConds = [eq(voicesFromGazaTable.status, "approved")];
    if (featuredIds.length > 0) {
      fillerConds.push(
        sql`${voicesFromGazaTable.id} NOT IN (${sql.join(
          featuredIds.map((id) => sql`${id}`),
          sql`, `,
        )})`,
      );
    }
    const fillers = await db
      .select()
      .from(voicesFromGazaTable)
      .where(and(...fillerConds))
      .orderBy(desc(voicesFromGazaTable.viewCount), desc(voicesFromGazaTable.createdAt))
      .limit(fillCount);

    res.json({ ok: true, items: [...featured, ...fillers].map(publicShape) });
  } catch (err) {
    logger.error({ err }, "voices featured failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.get("/public/governorates", publicReadLimiter, async (_req, res) => {
  try {
    const rows = await db
      .select({
        governorate: voicesFromGazaTable.governorate,
        value: count(),
      })
      .from(voicesFromGazaTable)
      .where(eq(voicesFromGazaTable.status, "approved"))
      .groupBy(voicesFromGazaTable.governorate);

    const result: Record<string, number> = {};
    for (const g of GAZA_GOVERNORATES) result[g] = 0;
    for (const r of rows) result[r.governorate] = r.value;

    res.json({ ok: true, governorates: result });
  } catch (err) {
    logger.error({ err }, "voices governorates failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.get("/public/:id", publicReadLimiter, async (req, res) => {
  const id = String(req.params.id);
  try {
    const [updated] = await db
      .update(voicesFromGazaTable)
      .set({ viewCount: sql`${voicesFromGazaTable.viewCount} + 1` })
      .where(
        and(
          eq(voicesFromGazaTable.id, id),
          eq(voicesFromGazaTable.status, "approved"),
        ),
      )
      .returning();
    if (!updated) {
      res.status(404).json({ ok: false, error: "NotFound", error_ar: "الصوت غير موجود" }); return;
    }
    res.json({ ok: true, voice: publicShape(updated) });
  } catch (err) {
    logger.error({ err, id }, "voice fetch failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

// PARTNER (authenticated responder) ----------------------------------------

router.get("/me", requireAuth, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const responder = await getOwnedResponderForUser(user.id);
    if (!responder) {
      res.status(403).json({
        ok: false,
        error: "NotAResponder",
        error_ar: "هذه الميزة للشركاء المعتمدين داخل غزّة فقط",
      }); return;
    }
    const items = await db
      .select()
      .from(voicesFromGazaTable)
      .where(eq(voicesFromGazaTable.authorResponderId, responder.id))
      .orderBy(desc(voicesFromGazaTable.createdAt))
      .limit(100);

    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    const [today] = await db
      .select({ value: count() })
      .from(voicesFromGazaTable)
      .where(
        and(
          eq(voicesFromGazaTable.authorResponderId, responder.id),
          gte(voicesFromGazaTable.createdAt, since),
        ),
      );

    res.json({
      ok: true,
      items: items.map(adminShape),
      submittedToday: today?.value ?? 0,
      dailyLimit: DAILY_VOICE_LIMIT,
      responder: { id: responder.id, name: responder.name },
    });
  } catch (err) {
    logger.error({ err }, "voices me list failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.post("/me", requireAuth, partnerWriteLimiter, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const responder = await getOwnedResponderForUser(user.id);
  if (!responder) {
    res.status(403).json({
      ok: false,
      error: "NotAResponder",
      error_ar: "هذه الميزة للشركاء المعتمدين داخل غزّة فقط",
    }); return;
  }
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      error: "ValidationError",
      error_ar: "بيانات غير صالحة",
      details: parsed.error.issues,
    }); return;
  }
  const data = parsed.data;
  try {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);

    const { row, limitReached } = await db.transaction(async (tx) => {
      // Per-responder advisory lock: serialises concurrent submissions from
      // the same responder so the count→insert window is race-free.
      // hashtextextended yields a stable bigint key from the responder id.
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${responder.id}, 0))`,
      );
      const [today] = await tx
        .select({ value: count() })
        .from(voicesFromGazaTable)
        .where(
          and(
            eq(voicesFromGazaTable.authorResponderId, responder.id),
            gte(voicesFromGazaTable.createdAt, since),
          ),
        );
      if ((today?.value ?? 0) >= DAILY_VOICE_LIMIT) {
        return { row: null, limitReached: true as const };
      }
      const [inserted] = await tx
        .insert(voicesFromGazaTable)
        .values({
          authorResponderId: responder.id,
          authorDisplayName: (user.name ?? responder.contactName).slice(0, 100),
          authorOrgAr: responder.name.slice(0, 160),
          authorOrgEn: responder.name.slice(0, 160),
          governorate: data.governorate,
          mood: data.mood,
          language: data.language,
          bodyAr: data.language === "en" ? "" : data.bodyAr,
          bodyEn: data.language === "ar" ? "" : data.bodyEn,
          status: "pending",
        })
        .returning();
      return { row: inserted, limitReached: false as const };
    });

    if (limitReached || !row) {
      res.status(429).json({
        ok: false,
        error: "DailyLimitReached",
        error_ar: `بلغت الحدّ اليومي (${DAILY_VOICE_LIMIT} أصوات)`,
        dailyLimit: DAILY_VOICE_LIMIT,
      }); return;
    }

    await logActivity(
      user.id,
      "voice.submit",
      "voice_from_gaza",
      row.id,
      `Voice submitted from ${data.governorate} (mood=${data.mood})`,
    );

    res.json({ ok: true, voice: adminShape(row) });
  } catch (err) {
    logger.error({ err }, "voice submit failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

// ADMIN --------------------------------------------------------------------

router.get(
  "/admin/queue",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  publicReadLimiter,
  async (req, res) => {
    try {
      const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? "100"), 10) || 100, 1), 500);
      const status = String(req.query.status ?? "pending");
      if (!STATUS_SET.has(status as VoiceStatus)) {
        res.status(400).json({
          ok: false,
          error: "InvalidStatus",
          error_ar: "حالة غير صالحة",
        }); return;
      }
      const items = await db
        .select()
        .from(voicesFromGazaTable)
        .where(eq(voicesFromGazaTable.status, status))
        .orderBy(desc(voicesFromGazaTable.createdAt))
        .limit(limit);

      const counts = await db
        .select({ status: voicesFromGazaTable.status, value: count() })
        .from(voicesFromGazaTable)
        .groupBy(voicesFromGazaTable.status);

      const countsMap: Record<string, number> = { pending: 0, approved: 0, rejected: 0 };
      for (const c of counts) countsMap[c.status] = c.value;

      res.json({ ok: true, items: items.map(adminShape), counts: countsMap });
    } catch (err) {
      logger.error({ err }, "voices admin queue failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
  },
);

async function transitionStatus(
  id: string,
  action: "approve" | "reject" | "unapprove",
  actorId: string,
  rejectionReason?: string,
) {
  const allowed = ALLOWED_TRANSITIONS[action];
  const targetStatus: VoiceStatus =
    action === "approve" ? "approved" : action === "reject" ? "rejected" : "pending";
  const updates: Record<string, unknown> = {
    status: targetStatus,
    moderatedByUserId: actorId,
    moderatedAt: sql`now()`,
    updatedAt: sql`now()`,
  };
  if (action === "reject") updates.rejectionReason = rejectionReason ?? "";
  if (action !== "reject") updates.rejectionReason = "";

  const allowedArr = Array.from(allowed);
  const result = await db
    .update(voicesFromGazaTable)
    .set(updates)
    .where(
      and(
        eq(voicesFromGazaTable.id, id),
        sql`${voicesFromGazaTable.status} IN (${sql.join(
          allowedArr.map((s) => sql`${s}`),
          sql`, `,
        )})`,
      ),
    )
    .returning();
  return result[0] ?? null;
}

router.post(
  "/admin/:id/approve",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req, res) => {
    const id = String(req.params.id);
    try {
      const updated = await transitionStatus(id, "approve", (req as AuthedRequest).user!.id);
      if (!updated) {
        res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "لا يمكن اعتماد الصوت في حالته الحاليّة",
        }); return;
      }
      await logActivity(
        (req as AuthedRequest).user!.id,
        "voice.approve",
        "voice_from_gaza",
        id,
        `Approved voice from ${updated.governorate}`,
      );
      res.json({ ok: true, voice: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "voice approve failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
  },
);

router.post(
  "/admin/:id/reject",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req, res) => {
    const id = String(req.params.id);
    const parsed = rejectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: "ValidationError",
        error_ar: "سبب الرفض مطلوب",
      }); return;
    }
    try {
      const updated = await transitionStatus(
        id,
        "reject",
        (req as AuthedRequest).user!.id,
        parsed.data.reason,
      );
      if (!updated) {
        res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "لا يمكن رفض الصوت في حالته الحاليّة",
        }); return;
      }
      await logActivity(
        (req as AuthedRequest).user!.id,
        "voice.reject",
        "voice_from_gaza",
        id,
        `Rejected voice: ${parsed.data.reason}`,
      );
      res.json({ ok: true, voice: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "voice reject failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
  },
);

router.post(
  "/admin/:id/unapprove",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req, res) => {
    const id = String(req.params.id);
    try {
      const updated = await transitionStatus(id, "unapprove", (req as AuthedRequest).user!.id);
      if (!updated) {
        res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "لا يمكن إرجاع الصوت لحالته السابقة",
        }); return;
      }
      await logActivity(
        (req as AuthedRequest).user!.id,
        "voice.unapprove",
        "voice_from_gaza",
        id,
        `Unapproved voice, sent back to pending`,
      );
      res.json({ ok: true, voice: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "voice unapprove failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
  },
);

router.post(
  "/admin/:id/feature",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req, res) => {
    const id = String(req.params.id);
    try {
      const [updated] = await db
        .update(voicesFromGazaTable)
        .set({ featuredAt: sql`now()`, updatedAt: sql`now()` })
        .where(
          and(
            eq(voicesFromGazaTable.id, id),
            eq(voicesFromGazaTable.status, "approved"),
          ),
        )
        .returning();
      if (!updated) {
        res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "يجب اعتماد الصوت قبل تمييزه",
        }); return;
      }
      await logActivity(
        (req as AuthedRequest).user!.id,
        "voice.feature",
        "voice_from_gaza",
        id,
        `Featured voice`,
      );
      res.json({ ok: true, voice: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "voice feature failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
  },
);

router.post(
  "/admin/:id/unfeature",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req, res) => {
    const id = String(req.params.id);
    try {
      const [updated] = await db
        .update(voicesFromGazaTable)
        .set({ featuredAt: null, updatedAt: sql`now()` })
        .where(eq(voicesFromGazaTable.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ ok: false, error: "NotFound", error_ar: "الصوت غير موجود" }); return;
      }
      await logActivity(
        (req as AuthedRequest).user!.id,
        "voice.unfeature",
        "voice_from_gaza",
        id,
        `Unfeatured voice`,
      );
      res.json({ ok: true, voice: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "voice unfeature failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
  },
);

router.delete(
  "/admin/:id",
  requireAuth,
  requireRole("super_admin"),
  adminWriteLimiter,
  async (req, res) => {
    const id = String(req.params.id);
    try {
      const result = await db
        .delete(voicesFromGazaTable)
        .where(eq(voicesFromGazaTable.id, id))
        .returning({ id: voicesFromGazaTable.id });
      if (result.length === 0) {
        res.status(404).json({ ok: false, error: "NotFound", error_ar: "الصوت غير موجود" }); return;
      }
      await logActivity(
        (req as AuthedRequest).user!.id,
        "voice.delete",
        "voice_from_gaza",
        id,
        `Deleted voice`,
      );
      res.json({ ok: true });
    } catch (err) {
      logger.error({ err, id }, "voice delete failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
  },
);

export default router;
