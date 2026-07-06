import { Router, type Request } from "express";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";

import {
  db,
  solidarityBridgesTable,
  type BridgeStatus,
  lettersToGazaTable,
  type LetterToGaza,
  voicesFromGazaTable,
  type VoiceFromGaza,
  activityLogsTable,
} from "@workspace/db";
import { logger } from "../lib/logger.js";
import {
  requireAuth,
  requireRole,
  type AuthedRequest,
} from "../middlewares/auth.js";

const ADMIN_ROLES = ["super_admin", "org_admin", "volunteer_coordinator"] as const;

type BridgeRow = typeof solidarityBridgesTable.$inferSelect;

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
      description: `[${targetType}:${targetId}] ${description}`,
    });
  } catch (err) {
    logger.warn({ err, action, targetId }, "bridges: failed to write activity log");
  }
}

import { crisisAwareLimiter } from "../lib/crisis-aware-limiter.js";

const STATUS_SET = new Set<BridgeStatus>(["pending", "approved", "rejected"]);

const router = Router();

const publicReadLimiter = crisisAwareLimiter({
  windowMs: 60_000,
  baseMax: 120,
});

const publicWriteLimiter = crisisAwareLimiter({
  windowMs: 10 * 60_000,
  baseMax: 8,
  message: {
    ok: false,
    error: "RateLimited",
    error_ar: "لقد تجاوزت الحدّ المسموح، حاول لاحقًا",
  },
});

const adminWriteLimiter = crisisAwareLimiter({
  windowMs: 60_000,
  baseMax: 60,
});

const ALLOWED_TRANSITIONS: Record<BridgeStatus, BridgeStatus[]> = {
  pending: ["approved", "rejected"],
  approved: ["rejected", "pending"],
  rejected: ["approved", "pending"],
};

const MOOD_VALUES = new Set<string>([
  "hope",
  "grief",
  "urgency",
  "gratitude",
  "prayer",
]);
const GOV_VALUES = new Set<string>([
  "north_gaza",
  "gaza_city",
  "deir_al_balah",
  "khan_younis",
  "rafah",
]);

const buildBridgeSchema = z
  .object({
    letterId: z.string().uuid(),
    voiceId: z.string().uuid(),
    noteAr: z.string().trim().max(300).default(""),
    noteEn: z.string().trim().max(300).default(""),
    noteLanguage: z.enum(["ar", "en", "both", "none"]).default("none"),
  })
  .refine(
    (d) => {
      if (d.noteLanguage === "none") return true;
      if (d.noteLanguage === "ar") return d.noteAr.length >= 6;
      if (d.noteLanguage === "en") return d.noteEn.length >= 6;
      return d.noteAr.length >= 6 && d.noteEn.length >= 6;
    },
    { message: "Note must be ≥6 characters in the selected language" },
  );

const rejectSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

function ipHashOf(req: Request): string {
  const ip = (req.ip ?? req.headers["x-forwarded-for"] ?? "unknown")
    .toString()
    .split(",")[0]
    ?.trim();
  return createHash("sha256")
    .update(`bridges:${ip ?? "unknown"}`)
    .digest("hex")
    .slice(0, 64);
}

type BridgePublic = {
  id: string;
  noteAr: string;
  noteEn: string;
  noteLanguage: string;
  featured: boolean;
  createdAt: string;
  letter: {
    id: string;
    authorName: string;
    authorCountry: string;
    authorCity: string;
    language: string;
    messageAr: string;
    messageEn: string;
  };
  voice: {
    id: string;
    authorDisplayName: string;
    authorOrgAr: string;
    authorOrgEn: string;
    governorate: string;
    mood: string;
    language: string;
    bodyAr: string;
    bodyEn: string;
  };
};

function maskName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "";
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 1) + ".";
  const first = parts[0].slice(0, 1) + ".";
  const last = parts[parts.length - 1];
  return `${first} ${last}`;
}

function publicShape(b: BridgeRow, l: LetterToGaza, v: VoiceFromGaza): BridgePublic {
  return {
    id: b.id,
    noteAr: b.noteAr,
    noteEn: b.noteEn,
    noteLanguage: b.noteLanguage,
    featured: b.featuredAt !== null,
    createdAt: b.createdAt.toISOString(),
    letter: {
      id: l.id,
      authorName: maskName(l.authorName),
      authorCountry: l.authorCountry,
      authorCity: l.authorCity,
      language: l.language,
      messageAr: l.messageAr,
      messageEn: l.messageEn,
    },
    voice: {
      id: v.id,
      authorDisplayName: v.authorDisplayName,
      authorOrgAr: v.authorOrgAr,
      authorOrgEn: v.authorOrgEn,
      governorate: v.governorate,
      mood: v.mood,
      language: v.language,
      bodyAr: v.bodyAr,
      bodyEn: v.bodyEn,
    },
  };
}

function adminShape(b: BridgeRow) {
  return {
    id: b.id,
    letterId: b.letterId,
    voiceId: b.voiceId,
    noteAr: b.noteAr,
    noteEn: b.noteEn,
    noteLanguage: b.noteLanguage,
    status: b.status as BridgeStatus,
    rejectionReason: b.rejectionReason,
    moderatedByUserId: b.moderatedByUserId,
    moderatedAt: b.moderatedAt?.toISOString() ?? null,
    featured: b.featuredAt !== null,
    featuredAt: b.featuredAt?.toISOString() ?? null,
    createdAt: b.createdAt.toISOString(),
  };
}

// PUBLIC -------------------------------------------------------------------

router.get("/public", publicReadLimiter, async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(60, Number(req.query.limit ?? 30) || 30));
    const sort = String(req.query.sort ?? "recent");
    const moodRaw = req.query.mood ? String(req.query.mood).trim() : "";
    const govRaw = req.query.governorate ? String(req.query.governorate).trim() : "";
    const countryRaw = req.query.country
      ? String(req.query.country).trim().slice(0, 80)
      : "";
    const mood = MOOD_VALUES.has(moodRaw) ? moodRaw : "";
    const governorate = GOV_VALUES.has(govRaw) ? govRaw : "";
    const country = countryRaw;

    const whereExpr = and(
      eq(solidarityBridgesTable.status, "approved"),
      eq(lettersToGazaTable.status, "approved"),
      eq(voicesFromGazaTable.status, "approved"),
      mood ? eq(voicesFromGazaTable.mood, mood) : undefined,
      governorate ? eq(voicesFromGazaTable.governorate, governorate) : undefined,
      country ? eq(lettersToGazaTable.authorCountry, country) : undefined,
    );

    const [rows, totalRow] = await Promise.all([
      db
        .select({ b: solidarityBridgesTable, l: lettersToGazaTable, v: voicesFromGazaTable })
        .from(solidarityBridgesTable)
        .innerJoin(lettersToGazaTable, eq(solidarityBridgesTable.letterId, lettersToGazaTable.id))
        .innerJoin(voicesFromGazaTable, eq(solidarityBridgesTable.voiceId, voicesFromGazaTable.id))
        .where(whereExpr)
        .orderBy(
          ...(sort === "featured"
            ? [
                sql`${solidarityBridgesTable.featuredAt} DESC NULLS LAST`,
                desc(solidarityBridgesTable.createdAt),
              ]
            : [desc(solidarityBridgesTable.createdAt)]),
        )
        .limit(limit),
      db
        .select({ value: count() })
        .from(solidarityBridgesTable)
        .innerJoin(lettersToGazaTable, eq(solidarityBridgesTable.letterId, lettersToGazaTable.id))
        .innerJoin(voicesFromGazaTable, eq(solidarityBridgesTable.voiceId, voicesFromGazaTable.id))
        .where(whereExpr),
    ]);

    const items = rows.map(({ b, l, v }) => publicShape(b, l, v));
    res.json({ ok: true, items, total: totalRow[0]?.value ?? 0 });
  } catch (err) {
    logger.error({ err }, "bridges public list failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.get("/public/stats", publicReadLimiter, async (_req, res) => {
  try {
    const [{ value: totalApproved }] = await db
      .select({ value: count() })
      .from(solidarityBridgesTable)
      .where(eq(solidarityBridgesTable.status, "approved"));

    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    const [{ value: today }] = await db
      .select({ value: count() })
      .from(solidarityBridgesTable)
      .where(
        and(
          eq(solidarityBridgesTable.status, "approved"),
          gte(solidarityBridgesTable.createdAt, since),
        ),
      );

    const countries = await db
      .select({
        country: lettersToGazaTable.authorCountry,
        n: count(),
      })
      .from(solidarityBridgesTable)
      .innerJoin(lettersToGazaTable, eq(solidarityBridgesTable.letterId, lettersToGazaTable.id))
      .where(eq(solidarityBridgesTable.status, "approved"))
      .groupBy(lettersToGazaTable.authorCountry)
      .orderBy(sql`count(*) desc`)
      .limit(5);

    const governorates = await db
      .select({
        governorate: voicesFromGazaTable.governorate,
        n: count(),
      })
      .from(solidarityBridgesTable)
      .innerJoin(voicesFromGazaTable, eq(solidarityBridgesTable.voiceId, voicesFromGazaTable.id))
      .where(eq(solidarityBridgesTable.status, "approved"))
      .groupBy(voicesFromGazaTable.governorate)
      .orderBy(sql`count(*) desc`);

    res.json({
      ok: true,
      stats: {
        totalApproved,
        approvedToday: today,
        topCountries: countries.map((c) => ({
          country: c.country,
          count: Number(c.n),
        })),
        governorateCounts: governorates.map((g) => ({
          governorate: g.governorate,
          count: Number(g.n),
        })),
      },
    });
  } catch (err) {
    logger.error({ err }, "bridges stats failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.get("/public/featured", publicReadLimiter, async (_req, res) => {
  try {
    const featured = await db
      .select({ b: solidarityBridgesTable, l: lettersToGazaTable, v: voicesFromGazaTable })
      .from(solidarityBridgesTable)
      .innerJoin(lettersToGazaTable, eq(solidarityBridgesTable.letterId, lettersToGazaTable.id))
      .innerJoin(voicesFromGazaTable, eq(solidarityBridgesTable.voiceId, voicesFromGazaTable.id))
      .where(
        and(
          eq(solidarityBridgesTable.status, "approved"),
          eq(lettersToGazaTable.status, "approved"),
          eq(voicesFromGazaTable.status, "approved"),
        ),
      )
      .orderBy(
        sql`${solidarityBridgesTable.featuredAt} DESC NULLS LAST`,
        desc(solidarityBridgesTable.createdAt),
      )
      .limit(3);
    res.json({
      ok: true,
      items: featured.map(({ b, l, v }) => publicShape(b, l, v)),
    });
  } catch (err) {
    logger.error({ err }, "bridges featured failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
});

router.get("/public/suggest/by-letter/:letterId", publicReadLimiter, async (req, res) => {
  const letterId = String(req.params.letterId);
  try {
    const [letter] = await db
      .select()
      .from(lettersToGazaTable)
      .where(
        and(eq(lettersToGazaTable.id, letterId), eq(lettersToGazaTable.status, "approved")),
      )
      .limit(1);
    if (!letter) {
      return res
        .status(404)
        .json({ ok: false, error: "LetterNotFound", error_ar: "الرسالة غير موجودة" });
    }

    // Already-bridged voices for this letter (from this IP) are filtered out
    const ipHash = ipHashOf(req);
    const alreadyBridged = await db
      .select({ voiceId: solidarityBridgesTable.voiceId })
      .from(solidarityBridgesTable)
      .where(
        and(
          eq(solidarityBridgesTable.letterId, letterId),
          eq(solidarityBridgesTable.bridgedByIpHash, ipHash),
        ),
      );
    const excludeIds = alreadyBridged.map((r) => r.voiceId);

    const suggestions = await db
      .select()
      .from(voicesFromGazaTable)
      .where(
        and(
          eq(voicesFromGazaTable.status, "approved"),
          excludeIds.length > 0
            ? sql`${voicesFromGazaTable.id} NOT IN (${sql.join(
                excludeIds.map((id) => sql`${id}`),
                sql`, `,
              )})`
            : undefined,
        ),
      )
      .orderBy(desc(voicesFromGazaTable.createdAt))
      .limit(12);

    res.json({
      ok: true,
      letter: {
        id: letter.id,
        authorName: maskName(letter.authorName),
        authorCountry: letter.authorCountry,
        authorCity: letter.authorCity,
        language: letter.language,
        messageAr: letter.messageAr,
        messageEn: letter.messageEn,
      },
      suggestions: suggestions.map((v) => ({
        id: v.id,
        authorDisplayName: v.authorDisplayName,
        authorOrgAr: v.authorOrgAr,
        authorOrgEn: v.authorOrgEn,
        governorate: v.governorate,
        mood: v.mood,
        language: v.language,
        bodyAr: v.bodyAr,
        bodyEn: v.bodyEn,
        createdAt: v.createdAt.toISOString(),
      })),
      alreadyBridgedCount: excludeIds.length,
    });
  } catch (err) {
    logger.error({ err, letterId }, "bridges suggest failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
  return;
});

router.post("/public", publicWriteLimiter, async (req, res) => {
  const parsed = buildBridgeSchema.safeParse(req.body);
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
    // Verify both letter and voice exist and are approved
    const [letter] = await db
      .select()
      .from(lettersToGazaTable)
      .where(
        and(
          eq(lettersToGazaTable.id, data.letterId),
          eq(lettersToGazaTable.status, "approved"),
        ),
      )
      .limit(1);
    if (!letter) {
      return res
        .status(404)
        .json({ ok: false, error: "LetterNotFound", error_ar: "الرسالة غير موجودة" });
    }
    const [voice] = await db
      .select()
      .from(voicesFromGazaTable)
      .where(
        and(
          eq(voicesFromGazaTable.id, data.voiceId),
          eq(voicesFromGazaTable.status, "approved"),
        ),
      )
      .limit(1);
    if (!voice) {
      return res
        .status(404)
        .json({ ok: false, error: "VoiceNotFound", error_ar: "الصوت غير موجود" });
    }

    const ipHash = ipHashOf(req);
    const [row] = await db
      .insert(solidarityBridgesTable)
      .values({
        letterId: data.letterId,
        voiceId: data.voiceId,
        bridgedByIpHash: ipHash,
        noteAr: data.noteLanguage === "en" ? "" : data.noteAr,
        noteEn: data.noteLanguage === "ar" ? "" : data.noteEn,
        noteLanguage: data.noteLanguage,
        status: "pending",
      })
      .onConflictDoNothing({
        target: [
          solidarityBridgesTable.letterId,
          solidarityBridgesTable.voiceId,
          solidarityBridgesTable.bridgedByIpHash,
        ],
      })
      .returning();

    if (!row) {
      return res.json({
        ok: true,
        alreadyBridged: true,
        message_ar: "لقد بنيت هذا الجسر سابقًا",
        message_en: "You have already built this bridge",
      });
    }

    res.json({
      ok: true,
      bridge: { id: row.id, status: row.status, createdAt: row.createdAt.toISOString() },
      message_ar: "تَمّ بِناء الجسر — قَيد المُراجَعة",
      message_en: "Bridge built — pending review",
    });
  } catch (err) {
    logger.error({ err }, "bridge create failed");
    res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
  }
  return;
});

// ADMIN --------------------------------------------------------------------

router.get(
  "/admin/queue",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  publicReadLimiter,
  async (req, res) => {
    try {
      const status = String(req.query.status ?? "pending");
      if (!STATUS_SET.has(status as BridgeStatus)) {
        return res.status(400).json({
          ok: false,
          error: "InvalidStatus",
          error_ar: "حالة غير صالحة",
        });
      }
      const limit = Math.max(1, Math.min(120, Number(req.query.limit ?? 60) || 60));
      const [rows, statusCounts] = await Promise.all([
        db
          .select({ b: solidarityBridgesTable, l: lettersToGazaTable, v: voicesFromGazaTable })
          .from(solidarityBridgesTable)
          .innerJoin(
            lettersToGazaTable,
            eq(solidarityBridgesTable.letterId, lettersToGazaTable.id),
          )
          .innerJoin(
            voicesFromGazaTable,
            eq(solidarityBridgesTable.voiceId, voicesFromGazaTable.id),
          )
          .where(eq(solidarityBridgesTable.status, status))
          .orderBy(desc(solidarityBridgesTable.createdAt))
          .limit(limit),
        db
          .select({ status: solidarityBridgesTable.status, value: count() })
          .from(solidarityBridgesTable)
          .groupBy(solidarityBridgesTable.status),
      ]);

      const counts: Record<string, number> = { pending: 0, approved: 0, rejected: 0 };
      for (const c of statusCounts) counts[c.status] = c.value;
      res.json({
        ok: true,
        items: rows.map(({ b, l, v }) => ({
          ...adminShape(b),
          letter: {
            id: l.id,
            authorName: l.authorName,
            authorCountry: l.authorCountry,
            authorCity: l.authorCity,
            language: l.language,
            messageAr: l.messageAr,
            messageEn: l.messageEn,
          },
          voice: {
            id: v.id,
            authorDisplayName: v.authorDisplayName,
            authorOrgAr: v.authorOrgAr,
            authorOrgEn: v.authorOrgEn,
            governorate: v.governorate,
            mood: v.mood,
            language: v.language,
            bodyAr: v.bodyAr,
            bodyEn: v.bodyEn,
          },
        })),
      });
    } catch (err) {
      logger.error({ err }, "bridges admin queue failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
    return;
  },
);

async function transitionStatus(
  id: string,
  to: BridgeStatus,
  user: { id: string; name?: string | null },
  reason: string,
) {
  const allowedFrom = (Object.entries(ALLOWED_TRANSITIONS) as [BridgeStatus, BridgeStatus[]][])
    .filter(([, list]) => list.includes(to))
    .map(([from]) => from);
  const [updated] = await db
    .update(solidarityBridgesTable)
    .set({
      status: to,
      moderatedByUserId: user.id,
      moderatedAt: sql`now()`,
      rejectionReason: to === "rejected" ? reason : "",
      // Featured ⟹ approved: clear featuredAt on any non-approved transition
      // (reject / unapprove) so an un-approved bridge can't linger as "featured".
      // (re-)approval leaves it untouched via a no-op self-write.
      featuredAt: to === "approved" ? sql`featured_at` : null,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(solidarityBridgesTable.id, id),
        inArray(solidarityBridgesTable.status, allowedFrom),
      ),
    )
    .returning();
  return updated;
}

router.post(
  "/admin/:id/approve",
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminWriteLimiter,
  async (req, res) => {
    const id = String(req.params.id);
    try {
      const user = (req as AuthedRequest).user!;
      const updated = await transitionStatus(id, "approved", user, "");
      if (!updated) {
        return res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "لا يُمكن اعتماد هذا الجسر في حالته الحاليّة",
        });
      }
      await logActivity(
        user.id,
        "bridge.approve",
        "solidarity_bridge",
        id,
        "Solidarity bridge approved",
      );
      res.json({ ok: true, bridge: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "bridge approve failed");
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
        error_ar: "سبب الرفض مطلوب (٣ أحرف على الأقل)",
      });
    }
    try {
      const user = (req as AuthedRequest).user!;
      const updated = await transitionStatus(id, "rejected", user, parsed.data.reason);
      if (!updated) {
        return res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "لا يُمكن رفض هذا الجسر في حالته الحاليّة",
        });
      }
      await logActivity(
        user.id,
        "bridge.reject",
        "solidarity_bridge",
        id,
        `Bridge rejected: ${parsed.data.reason}`,
      );
      res.json({ ok: true, bridge: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "bridge reject failed");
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
      const user = (req as AuthedRequest).user!;
      const updated = await transitionStatus(id, "pending", user, "");
      if (!updated) {
        return res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "لا يُمكن إِعادة هذا الجِسر إلى المُراجَعة في حالَتِه الحالِيّة",
        });
      }
      await logActivity(
        user.id,
        "bridge.unapprove",
        "solidarity_bridge",
        id,
        "Bridge unapproved (returned to pending)",
      );
      res.json({ ok: true, bridge: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "bridge unapprove failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
    return;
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
      const user = (req as AuthedRequest).user!;
      const [updated] = await db
        .update(solidarityBridgesTable)
        .set({ featuredAt: sql`now()`, updatedAt: sql`now()` })
        .where(
          and(
            eq(solidarityBridgesTable.id, id),
            eq(solidarityBridgesTable.status, "approved"),
          ),
        )
        .returning();
      if (!updated) {
        return res.status(409).json({
          ok: false,
          error: "InvalidTransition",
          error_ar: "يُمكن تمييز الجسور المعتمدة فقط",
        });
      }
      await logActivity(
        user.id,
        "bridge.feature",
        "solidarity_bridge",
        id,
        "Bridge featured",
      );
      res.json({ ok: true, bridge: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "bridge feature failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
    return;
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
      const user = (req as AuthedRequest).user!;
      const [updated] = await db
        .update(solidarityBridgesTable)
        .set({ featuredAt: null, updatedAt: sql`now()` })
        .where(eq(solidarityBridgesTable.id, id))
        .returning();
      if (!updated) {
        return res
          .status(404)
          .json({ ok: false, error: "NotFound", error_ar: "الجسر غير موجود" });
      }
      await logActivity(
        user.id,
        "bridge.unfeature",
        "solidarity_bridge",
        id,
        "Bridge unfeatured",
      );
      res.json({ ok: true, bridge: adminShape(updated) });
    } catch (err) {
      logger.error({ err, id }, "bridge unfeature failed");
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
      const user = (req as AuthedRequest).user!;
      const [deleted] = await db
        .delete(solidarityBridgesTable)
        .where(eq(solidarityBridgesTable.id, id))
        .returning();
      if (!deleted) {
        return res
          .status(404)
          .json({ ok: false, error: "NotFound", error_ar: "الجسر غير موجود" });
      }
      await logActivity(
        user.id,
        "bridge.delete",
        "solidarity_bridge",
        id,
        "Bridge deleted",
      );
      res.json({ ok: true });
    } catch (err) {
      logger.error({ err, id }, "bridge delete failed");
      res.status(500).json({ ok: false, error: "InternalError", error_ar: "خطأ داخليّ" });
    }
    return;
  },
);

export default router;
