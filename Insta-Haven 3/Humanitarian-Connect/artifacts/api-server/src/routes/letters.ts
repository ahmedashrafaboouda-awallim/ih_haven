import { Router } from "express";
import rateLimit from "express-rate-limit";
import { createHash, randomUUID } from "node:crypto";
import {
  db,
  lettersToGazaTable,
  letterEchoesTable,
  activityLogsTable,
  LETTER_STATUSES,
  LETTER_LANGUAGES,
  type LetterStatus,
  type LetterLanguage,
  type LetterToGaza,
} from "@workspace/db";
import { and, desc, eq, gte, sql, count } from "drizzle-orm";
import { z } from "zod/v4";
import {
  requireAuth,
  requireRole,
  type AuthedRequest,
} from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";

const router = Router();

const STATUS_SET = new Set<LetterStatus>(LETTER_STATUSES);
const LANG_SET = new Set<LetterLanguage>(LETTER_LANGUAGES);

const ALLOWED_TRANSITIONS = {
  approve: new Set<LetterStatus>(["pending", "rejected"]),
  reject: new Set<LetterStatus>(["pending", "approved"]),
  unapprove: new Set<LetterStatus>(["approved"]),
} as const;

const ADMIN_ROLES = ["super_admin", "org_admin", "volunteer_coordinator"] as const;

const publicReadLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const submissionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
});

const echoLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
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
    authorName: z.string().trim().max(100).default(""),
    authorCountry: z.string().trim().min(2).max(100),
    authorCity: z.string().trim().max(100).default(""),
    language: z.enum(LETTER_LANGUAGES),
    messageAr: z.string().trim().max(800).default(""),
    messageEn: z.string().trim().max(800).default(""),
  })
  .refine(
    (d) => {
      if (d.language === "ar") return d.messageAr.length >= 8;
      if (d.language === "en") return d.messageEn.length >= 8;
      return d.messageAr.length >= 8 && d.messageEn.length >= 8;
    },
    { message: "Message text required for the selected language" },
  );

const rejectSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

function ipHashOf(req: AuthedRequest): string {
  const ip = (req.ip ?? req.headers["x-forwarded-for"] ?? "unknown")
    .toString()
    .split(",")[0]
    ?.trim();
  return createHash("sha256").update(`letters:${ip ?? "unknown"}`).digest("hex").slice(0, 64);
}

type LetterPublic = {
  id: string;
  authorName: string;
  authorCountry: string;
  authorCity: string;
  language: LetterLanguage;
  messageAr: string;
  messageEn: string;
  echoCount: number;
  createdAt: string;
};

function publicShape(l: LetterToGaza): LetterPublic {
  const name = l.authorName.trim();
  const parts = name ? name.split(/\s+/).filter(Boolean) : [];
  const initial = parts[0]?.charAt(0) ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1] : "";
  const masked =
    !name || name.length <= 2 || !initial
      ? "Anonymous"
      : last
        ? `${initial}. ${last}`
        : `${initial}.`;
  return {
    id: l.id,
    authorName: masked,
    authorCountry: l.authorCountry,
    authorCity: l.authorCity,
    language: l.language as LetterLanguage,
    messageAr: l.messageAr,
    messageEn: l.messageEn,
    echoCount: l.echoCount,
    createdAt: l.createdAt.toISOString(),
  };
}

function adminShape(l: LetterToGaza) {
  return {
    id: l.id,
    authorName: l.authorName,
    authorCountry: l.authorCountry,
    authorCity: l.authorCity,
    language: l.language as LetterLanguage,
    messageAr: l.messageAr,
    messageEn: l.messageEn,
    status: l.status as LetterStatus,
    rejectionReason: l.rejectionReason,
    echoCount: l.echoCount,
    moderatedAt: l.moderatedAt?.toISOString() ?? null,
    createdAt: l.createdAt.toISOString(),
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
    });
  } catch (err) {
    logger.warn({ err, action, targetId }, "letters: failed to write activity log");
  }
}

router.get("/public", publicReadLimiter, async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? "30"), 10) || 30, 1), 100);
    const sort = String(req.query.sort ?? "recent");
    const country = req.query.country ? String(req.query.country).trim() : "";
    const language = req.query.language ? String(req.query.language).trim() : "";

    const conditions = [eq(lettersToGazaTable.status, "approved")];
    if (country) conditions.push(eq(lettersToGazaTable.authorCountry, country));
    if (language && LANG_SET.has(language as LetterLanguage)) {
      conditions.push(eq(lettersToGazaTable.language, language));
    }

    const orderBy =
      sort === "echoes"
        ? [desc(lettersToGazaTable.echoCount), desc(lettersToGazaTable.createdAt)]
        : [desc(lettersToGazaTable.createdAt)];

    const items = await db
      .select()
      .from(lettersToGazaTable)
      .where(and(...conditions))
      .orderBy(...orderBy)
      .limit(limit);

    const [{ value: total }] = await db
      .select({ value: count() })
      .from(lettersToGazaTable)
      .where(and(...conditions));

    res.json({ ok: true, items: items.map(publicShape), total });
  } catch (err) {
    logger.error({ err }, "letters list public failed");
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
        echoes: sql<number>`COALESCE(SUM(${lettersToGazaTable.echoCount}), 0)::int`,
      })
      .from(lettersToGazaTable)
      .where(eq(lettersToGazaTable.status, "approved"));

    const countryRows = await db
      .selectDistinct({ country: lettersToGazaTable.authorCountry })
      .from(lettersToGazaTable)
      .where(
        and(
          eq(lettersToGazaTable.status, "approved"),
          sql`${lettersToGazaTable.authorCountry} <> ''`,
        ),
      );

    const [todayRow] = await db
      .select({ value: count() })
      .from(lettersToGazaTable)
      .where(
        and(
          eq(lettersToGazaTable.status, "approved"),
          gte(lettersToGazaTable.createdAt, since),
        ),
      );

    res.json({
      ok: true,
      stats: {
        totalApproved: totals?.approved ?? 0,
        totalEchoes: Number(totals?.echoes ?? 0),
        countries: countryRows.length,
        approvedToday: todayRow?.value ?? 0,
      },
    });
  } catch (err) {
    logger.error({ err }, "letters stats failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.get("/public/featured", publicReadLimiter, async (_req, res) => {
  try {
    const items = await db
      .select()
      .from(lettersToGazaTable)
      .where(eq(lettersToGazaTable.status, "approved"))
      .orderBy(desc(lettersToGazaTable.echoCount), desc(lettersToGazaTable.createdAt))
      .limit(3);
    res.json({ ok: true, items: items.map(publicShape) });
  } catch (err) {
    logger.error({ err }, "letters featured failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.get("/public/countries", publicReadLimiter, async (_req, res) => {
  try {
    const rows = await db
      .select({
        country: lettersToGazaTable.authorCountry,
        value: count(),
      })
      .from(lettersToGazaTable)
      .where(
        and(
          eq(lettersToGazaTable.status, "approved"),
          sql`${lettersToGazaTable.authorCountry} <> ''`,
        ),
      )
      .groupBy(lettersToGazaTable.authorCountry)
      .orderBy(desc(count()))
      .limit(40);
    res.json({
      ok: true,
      countries: rows.map((r) => ({ country: r.country, count: r.value })),
    });
  } catch (err) {
    logger.error({ err }, "letters countries failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.post("/public", submissionLimiter, async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "ValidationError",
      error_ar: "بيانات غير صالحة",
      details: parsed.error.issues,
    });
  }
  const data = parsed.data;
  try {
    const ipHash = ipHashOf(req as AuthedRequest);
    const [row] = await db
      .insert(lettersToGazaTable)
      .values({
        authorName: data.authorName,
        authorCountry: data.authorCountry,
        authorCity: data.authorCity,
        language: data.language,
        messageAr: data.language === "en" ? "" : data.messageAr,
        messageEn: data.language === "ar" ? "" : data.messageEn,
        ipHash,
        status: "pending",
      })
      .returning();
    res.json({ ok: true, id: row.id, status: row.status });
  } catch (err) {
    logger.error({ err }, "letters submit failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
  return;
});

router.post("/public/:id/echo", echoLimiter, async (req, res) => {
  const id = String(req.params.id);
  try {
    const [letter] = await db
      .select({ id: lettersToGazaTable.id, status: lettersToGazaTable.status, echoCount: lettersToGazaTable.echoCount })
      .from(lettersToGazaTable)
      .where(eq(lettersToGazaTable.id, id))
      .limit(1);
    if (!letter) {
      return res
        .status(404)
        .json({ ok: false, error: "NotFound", error_ar: "الرسالة غير موجودة" });
    }
    if (letter.status !== "approved") {
      return res
        .status(409)
        .json({ ok: false, error: "NotEchoable", error_ar: "لا يمكن دعم هذه الرسالة" });
    }
    const ipHash = ipHashOf(req as AuthedRequest);

    const result = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(letterEchoesTable)
        .values({ letterId: id, ipHash })
        .onConflictDoNothing({ target: [letterEchoesTable.letterId, letterEchoesTable.ipHash] })
        .returning({ id: letterEchoesTable.id });

      if (inserted.length === 0) {
        return { alreadyEchoed: true, echoCount: letter.echoCount };
      }

      const [updated] = await tx
        .update(lettersToGazaTable)
        .set({
          echoCount: sql`${lettersToGazaTable.echoCount} + 1`,
          updatedAt: sql`now()`,
        })
        .where(eq(lettersToGazaTable.id, id))
        .returning({ echoCount: lettersToGazaTable.echoCount });

      return { alreadyEchoed: false, echoCount: updated?.echoCount ?? letter.echoCount + 1 };
    });

    res.json({ ok: true, ...result });
  } catch (err) {
    logger.error({ err, id }, "letter echo failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
  return;
});

router.get(
  "/admin/queue",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  publicReadLimiter,
  async (req, res) => {
    try {
      const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? "100"), 10) || 100, 1), 500);
      const status = String(req.query.status ?? "pending");
      if (!STATUS_SET.has(status as LetterStatus)) {
        return res.status(400).json({
          ok: false,
          error: "InvalidStatus",
          error_ar: "حالة غير صالحة",
        });
      }
      const items = await db
        .select()
        .from(lettersToGazaTable)
        .where(eq(lettersToGazaTable.status, status))
        .orderBy(desc(lettersToGazaTable.createdAt))
        .limit(limit);

      const counts = await db
        .select({
          status: lettersToGazaTable.status,
          value: count(),
        })
        .from(lettersToGazaTable)
        .groupBy(lettersToGazaTable.status);

      const countsMap: Record<string, number> = { pending: 0, approved: 0, rejected: 0 };
      for (const c of counts) countsMap[c.status] = c.value;

      res.json({ ok: true, items: items.map(adminShape), counts: countsMap });
    } catch (err) {
      logger.error({ err }, "letters admin queue failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
    return;
  },
);

async function transitionStatus(
  id: string,
  action: "approve" | "reject" | "unapprove",
  actorId: string,
  rejectionReason?: string,
) {
  const allowed = ALLOWED_TRANSITIONS[action];
  const targetStatus: LetterStatus =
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
    .update(lettersToGazaTable)
    .set(updates)
    .where(
      and(
        eq(lettersToGazaTable.id, id),
        sql`${lettersToGazaTable.status} IN (${sql.join(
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
        return res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "لا يمكن اعتماد الرسالة في حالتها الحاليّة",
        });
      }
      await logActivity(
        (req as AuthedRequest).user!.id,
        "letter.approve",
        "letter_to_gaza",
        id,
        `Approved letter from ${updated.authorCountry || "unknown"}`,
      );
      res.json({ ok: true, letter: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "letter approve failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
    return;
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
      return res.status(400).json({
        ok: false,
        error: "ValidationError",
        error_ar: "سبب الرفض مطلوب",
      });
    }
    try {
      const updated = await transitionStatus(
        id,
        "reject",
        (req as AuthedRequest).user!.id,
        parsed.data.reason,
      );
      if (!updated) {
        return res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "لا يمكن رفض الرسالة في حالتها الحاليّة",
        });
      }
      await logActivity(
        (req as AuthedRequest).user!.id,
        "letter.reject",
        "letter_to_gaza",
        id,
        `Rejected letter: ${parsed.data.reason}`,
      );
      res.json({ ok: true, letter: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "letter reject failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
    return;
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
        return res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "لا يمكن إرجاع الرسالة لحالتها السابقة",
        });
      }
      await logActivity(
        (req as AuthedRequest).user!.id,
        "letter.unapprove",
        "letter_to_gaza",
        id,
        `Unapproved letter, sent back to pending`,
      );
      res.json({ ok: true, letter: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "letter unapprove failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
    return;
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
        .delete(lettersToGazaTable)
        .where(eq(lettersToGazaTable.id, id))
        .returning({ id: lettersToGazaTable.id });
      if (result.length === 0) {
        return res
          .status(404)
          .json({ ok: false, error: "NotFound", error_ar: "الرسالة غير موجودة" });
      }
      await logActivity(
        (req as AuthedRequest).user!.id,
        "letter.delete",
        "letter_to_gaza",
        id,
        `Deleted letter`,
      );
      res.json({ ok: true });
    } catch (err) {
      logger.error({ err, id }, "letter delete failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
    return;
  },
);

export default router;
