import { Router } from "express";
import { z } from "zod/v4";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import crypto from "node:crypto";
import {
  db,
  martyrsTable,
  martyrPledgesTable,
  MARTYR_GENDERS,
  MARTYR_CAUSES,
  MARTYR_RELATIONS,
} from "@workspace/db";
import { requireAuth, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
import { getIpHashKey } from "../lib/secrets.js";
import rateLimit from "express-rate-limit";

// Pledge IP hashing — uses a dedicated PLEDGE_IP_SALT (falling back to the
// session secret) as the HMAC key, never a guessable constant. The hash is
// only used for per-IP dedup so a visitor cannot spam-carry the same name.

function hashPledgeIp(ip: string): string {
  return crypto
    .createHmac("sha256", getIpHashKey())
    .update(ip || "unknown")
    .digest("hex");
}

function clientIp(req: { ip?: string; headers: Record<string, unknown> }): string {
  // Do NOT trust the raw x-forwarded-for first hop — a client can spoof it to
  // defeat the per-IP pledge dedup (unique martyr_id+ip_hash) and the pledge
  // rate limit. req.ip is resolved via `trust proxy = 1` (app.ts), exactly as
  // voice-intake.ts / family-sponsorships.ts already do.
  return req.ip ?? "unknown";
}

const router = Router();

const publicReadLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const publicWriteLimiter = rateLimit({
  windowMs: 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

const submitSchema = z.object({
  fullName: z.string().trim().min(2).max(255),
  ageAtMartyrdom: z.number().int().min(0).max(120).nullable().optional(),
  gender: z.enum(MARTYR_GENDERS).default("unknown"),
  governorate: z.string().trim().min(1).max(100),
  area: z.string().trim().max(255).default(""),
  dateOfMartyrdom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
    .nullable()
    .optional(),
  causeBrief: z
    .union([z.enum(MARTYR_CAUSES), z.literal("")])
    .default(""),
  submittedByName: z.string().trim().max(255).default(""),
  submittedByContact: z.string().trim().max(50).default(""),
  relationToSubmitter: z
    .union([z.enum(MARTYR_RELATIONS), z.literal("")])
    .default(""),
  memorialNoteAr: z.string().max(2000).default(""),
  memorialNoteEn: z.string().max(2000).default(""),
});

type MartyrRow = typeof martyrsTable.$inferSelect;

function toPublic(row: MartyrRow) {
  // Public memorial view — NEVER include submitter PII (name, contact, relationship).
  return {
    id: row.id,
    fullName: row.fullName,
    ageAtMartyrdom: row.ageAtMartyrdom,
    gender: row.gender,
    governorate: row.governorate,
    area: row.area,
    dateOfMartyrdom: row.dateOfMartyrdom,
    causeBrief: row.causeBrief,
    memorialNoteAr: row.memorialNoteAr,
    memorialNoteEn: row.memorialNoteEn,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toAdmin(row: MartyrRow) {
  return {
    id: row.id,
    fullName: row.fullName,
    ageAtMartyrdom: row.ageAtMartyrdom,
    gender: row.gender,
    governorate: row.governorate,
    area: row.area,
    dateOfMartyrdom: row.dateOfMartyrdom,
    causeBrief: row.causeBrief,
    submittedByName: row.submittedByName,
    submittedByContact: row.submittedByContact,
    relationToSubmitter: row.relationToSubmitter,
    memorialNoteAr: row.memorialNoteAr,
    memorialNoteEn: row.memorialNoteEn,
    verificationStatus: row.verificationStatus,
    verifiedById: row.verifiedById,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// POST /api/martyrs — public submission.
router.post("/", publicWriteLimiter, async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const id = generateId();
  await db.insert(martyrsTable).values({
    id,
    fullName: d.fullName,
    ageAtMartyrdom: d.ageAtMartyrdom ?? null,
    gender: d.gender,
    governorate: d.governorate,
    area: d.area ?? "",
    dateOfMartyrdom: d.dateOfMartyrdom ?? null,
    causeBrief: d.causeBrief ?? "",
    submittedByName: d.submittedByName ?? "",
    submittedByContact: d.submittedByContact ?? "",
    relationToSubmitter: d.relationToSubmitter ?? "",
    memorialNoteAr: d.memorialNoteAr ?? "",
    memorialNoteEn: d.memorialNoteEn ?? "",
    verificationStatus: "pending",
  });
  logger.info({ martyrId: id }, "martyr_submission_received");
  res.status(201).json({
    id,
    message: {
      ar: "تم استلام الاسم بكلّ احترام. سيراجع فريق التوثيق المُدخَل خلال 48 ساعة قبل نشره على الجدار التذكاري. رحمهم الله.",
      en: "We have received this name with respect. Our verification team will review it within 48 hours before publishing it on the memorial wall. May they rest in peace.",
    },
  });
});

// GET /api/martyrs/stats — public aggregate stats (verified only).
router.get("/stats", publicReadLimiter, async (_req, res) => {
  const totalRow = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(martyrsTable)
    .where(eq(martyrsTable.verificationStatus, "verified"));
  const total = Number(totalRow[0]?.c ?? 0);

  const byGov = await db
    .select({ governorate: martyrsTable.governorate, c: sql<number>`count(*)::int` })
    .from(martyrsTable)
    .where(eq(martyrsTable.verificationStatus, "verified"))
    .groupBy(martyrsTable.governorate)
    .orderBy(desc(sql`count(*)`));

  const byYearRows = await db.execute(sql`
    SELECT EXTRACT(YEAR FROM date_of_martyrdom)::int AS year, COUNT(*)::int AS c
    FROM martyrs
    WHERE verification_status = 'verified' AND date_of_martyrdom IS NOT NULL
    GROUP BY year
    ORDER BY year DESC
  `);

  res.json({
    total,
    byGovernorate: byGov.map((g) => ({ governorate: g.governorate, count: Number(g.c) })),
    byYear: byYearRows.rows.map((r) => {
      const x = r as { year: number | string; c: number | string };
      return { year: Number(x.year), count: Number(x.c) };
    }),
  });
});

// GET /api/martyrs/admin/queue — admin moderation queue.
router.get(
  "/admin/queue",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const status = (req.query.status as string | undefined) ?? "pending";
    const allowed = new Set(["pending", "rejected", "verified", "all"]);
    if (!allowed.has(status)) {
      res.status(400).json({ error: "InvalidStatus" });
      return;
    }
    const where =
      status === "all"
        ? undefined
        : eq(martyrsTable.verificationStatus, status);
    const rows = await db
      .select()
      .from(martyrsTable)
      .where(where)
      .orderBy(desc(martyrsTable.createdAt))
      .limit(500);
    res.json({ entries: rows.map(toAdmin) });
  },
);

// GET /api/martyrs — public verified-only memorial wall.
router.get("/", publicReadLimiter, async (req, res) => {
  const q = (req.query.q as string | undefined)?.trim() ?? "";
  const gov = (req.query.gov as string | undefined)?.trim() ?? "";
  const page = Math.max(1, Number.parseInt((req.query.page as string) ?? "1", 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt((req.query.pageSize as string) ?? "50", 10) || 50),
  );

  const conds = [eq(martyrsTable.verificationStatus, "verified")];
  if (gov) conds.push(eq(martyrsTable.governorate, gov));
  if (q) {
    const like = `%${q}%`;
    const cond = or(
      ilike(martyrsTable.fullName, like),
      ilike(martyrsTable.area, like),
    );
    if (cond) conds.push(cond);
  }
  const where = and(...conds);

  const totalRow = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(martyrsTable)
    .where(where);
  const total = Number(totalRow[0]?.c ?? 0);

  const rows = await db
    .select()
    .from(martyrsTable)
    .where(where)
    .orderBy(desc(martyrsTable.dateOfMartyrdom), asc(martyrsTable.fullName))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  res.json({
    total,
    page,
    pageSize,
    entries: rows.map(toPublic),
  });
});

// GET /api/martyrs/:id — public single (verified only).
router.get("/:id", publicReadLimiter, async (req, res) => {
  const [row] = await db
    .select()
    .from(martyrsTable)
    .where(eq(martyrsTable.id, req.params.id))
    .limit(1);
  if (!row || row.verificationStatus !== "verified") {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  res.json(toPublic(row));
});

// POST /api/martyrs/:id/verify — admin verifies.
router.post(
  "/:id/verify",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const { user } = req as AuthedRequest;
    const [row] = await db
      .update(martyrsTable)
      .set({
        verificationStatus: "verified",
        verifiedById: user.id,
        verifiedAt: new Date(),
        rejectionReason: "",
        updatedAt: new Date(),
      })
      .where(eq(martyrsTable.id, req.params.id))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    logger.info({ martyrId: row.id, actorId: user.id }, "martyr_verified");
    res.json(toAdmin(row));
  },
);

const rejectSchema = z.object({
  reason: z.string().trim().min(1).max(1000),
});

// POST /api/martyrs/:id/reject — admin rejects with reason.
router.post(
  "/:id/reject",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = rejectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const { user } = req as AuthedRequest;
    const [row] = await db
      .update(martyrsTable)
      .set({
        verificationStatus: "rejected",
        rejectionReason: parsed.data.reason,
        verifiedById: user.id,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(martyrsTable.id, req.params.id))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    logger.info({ martyrId: row.id, actorId: user.id }, "martyr_rejected");
    res.json(toAdmin(row));
  },
);

// =====================================================================
// "Carry a Name" — public memorial pledges.
// =====================================================================
//
// Anyone in the world can pledge to remember a verified martyr by name.
// One pledge per IP per martyr (enforced by unique index + HMAC IP hash).
// Carrier first name + city + ISO country code + 240-char message are
// all optional — a wordless pledge is still honored and counted.

// Custom key generator that uses our own clientIp() helper. This avoids
// express-rate-limit's strict X-Forwarded-For validation (which throws
// when `trust proxy` is unset) since the API runs behind Replit's proxy.
const pledgeKeyGenerator = (req: import("express").Request) =>
  hashPledgeIp(clientIp(req));

const pledgeWriteLimiter = rateLimit({
  windowMs: 60_000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests" },
  keyGenerator: pledgeKeyGenerator,
  validate: false,
});

const pledgeAggLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: pledgeKeyGenerator,
  validate: false,
});

const pledgeSchema = z.object({
  carrierFirstName: z.string().trim().max(60).default(""),
  city: z.string().trim().max(80).default(""),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$|^$/, "Expected ISO 3166-1 alpha-2")
    .default(""),
  message: z.string().trim().max(240).default(""),
});

// GET /api/martyrs/aggregate/pledges — global counters across all martyrs.
router.get("/aggregate/pledges", pledgeAggLimiter, async (_req, res) => {
  const [totalRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(martyrPledgesTable);
  const [countriesRow] = await db
    .select({
      c: sql<number>`count(distinct nullif(${martyrPledgesTable.countryCode}, ''))::int`,
    })
    .from(martyrPledgesTable);
  const [namesRow] = await db
    .select({ c: sql<number>`count(distinct ${martyrPledgesTable.martyrId})::int` })
    .from(martyrPledgesTable);

  const topRows = await db
    .select({
      martyrId: martyrPledgesTable.martyrId,
      pledgeCount: sql<number>`count(*)::int`,
    })
    .from(martyrPledgesTable)
    .groupBy(martyrPledgesTable.martyrId)
    .orderBy(desc(sql`count(*)`))
    .limit(5);

  let topCarried: Array<{ id: string; fullName: string; pledgeCount: number }> = [];
  if (topRows.length > 0) {
    const ids = topRows.map((r) => r.martyrId);
    const martyrs = await db
      .select({ id: martyrsTable.id, fullName: martyrsTable.fullName })
      .from(martyrsTable)
      .where(
        and(
          eq(martyrsTable.verificationStatus, "verified"),
          inArray(martyrsTable.id, ids),
        ),
      );
    const byId = new Map(martyrs.map((m) => [m.id, m.fullName]));
    topCarried = topRows
      .map((r) => ({
        id: r.martyrId,
        fullName: byId.get(r.martyrId) ?? "",
        pledgeCount: Number(r.pledgeCount),
      }))
      .filter((r) => r.fullName);
  }

  res.json({
    totalPledges: Number(totalRow?.c ?? 0),
    distinctCountries: Number(countriesRow?.c ?? 0),
    distinctNamesCarried: Number(namesRow?.c ?? 0),
    topCarried,
  });
});

// GET /api/martyrs/aggregate/pledges/by-country — country breakdown for the
// global Solidarity Wall map. Returns ISO-3166-alpha-2 → pledge count and
// distinct-name count, ordered by pledge count desc. Empty country codes
// (anonymous pledges that did not provide a country) are bucketed as "??"
// so the wall can still acknowledge them honestly without leaking PII.
router.get("/aggregate/pledges/by-country", pledgeAggLimiter, async (_req, res) => {
  const rows = await db
    .select({
      countryCode: sql<string>`coalesce(nullif(${martyrPledgesTable.countryCode}, ''), '??')`,
      pledgeCount: sql<number>`count(*)::int`,
      distinctNames: sql<number>`count(distinct ${martyrPledgesTable.martyrId})::int`,
    })
    .from(martyrPledgesTable)
    .groupBy(sql`coalesce(nullif(${martyrPledgesTable.countryCode}, ''), '??')`)
    .orderBy(desc(sql`count(*)`));

  res.json({
    countries: rows.map((r) => ({
      countryCode: r.countryCode,
      pledgeCount: Number(r.pledgeCount),
      distinctNames: Number(r.distinctNames),
    })),
  });
});

// GET /api/martyrs/aggregate/pledges/recent — newest 50 pledges across all
// martyrs for the Solidarity Wall live feed. Joined with the martyr name
// (verified-only) so each row is a single human sentence: "<carrier> in
// <city>, <country> is carrying <name>". Pledges whose linked martyr is
// not in the verified set are excluded — never surface unverified names.
router.get("/aggregate/pledges/recent", pledgeAggLimiter, async (req, res) => {
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt((req.query.limit as string) ?? "50", 10) || 50),
  );
  const rows = await db
    .select({
      martyrId: martyrPledgesTable.martyrId,
      martyrName: martyrsTable.fullName,
      carrierFirstName: martyrPledgesTable.carrierFirstName,
      city: martyrPledgesTable.city,
      countryCode: martyrPledgesTable.countryCode,
      message: martyrPledgesTable.message,
      createdAt: martyrPledgesTable.createdAt,
    })
    .from(martyrPledgesTable)
    .innerJoin(martyrsTable, eq(martyrsTable.id, martyrPledgesTable.martyrId))
    .where(eq(martyrsTable.verificationStatus, "verified"))
    .orderBy(desc(martyrPledgesTable.createdAt))
    .limit(limit);

  res.json({
    recent: rows.map((p) => ({
      martyrId: p.martyrId,
      martyrName: p.martyrName,
      carrierFirstName: p.carrierFirstName,
      city: p.city,
      countryCode: p.countryCode,
      message: p.message,
      createdAt: p.createdAt.toISOString(),
    })),
  });
});

// GET /api/martyrs/:id/pledges — public list of carriers (anonymized).
router.get("/:id/pledges", pledgeAggLimiter, async (req, res) => {
  const martyrId = req.params.id;
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt((req.query.limit as string) ?? "20", 10) || 20),
  );

  const [martyr] = await db
    .select({
      id: martyrsTable.id,
      verificationStatus: martyrsTable.verificationStatus,
    })
    .from(martyrsTable)
    .where(eq(martyrsTable.id, martyrId))
    .limit(1);
  if (!martyr || martyr.verificationStatus !== "verified") {
    res.status(404).json({ error: "NotFound" });
    return;
  }

  const [countRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(martyrPledgesTable)
    .where(eq(martyrPledgesTable.martyrId, martyrId));
  const [countriesRow] = await db
    .select({
      c: sql<number>`count(distinct nullif(${martyrPledgesTable.countryCode}, ''))::int`,
    })
    .from(martyrPledgesTable)
    .where(eq(martyrPledgesTable.martyrId, martyrId));

  const recent = await db
    .select({
      carrierFirstName: martyrPledgesTable.carrierFirstName,
      city: martyrPledgesTable.city,
      countryCode: martyrPledgesTable.countryCode,
      message: martyrPledgesTable.message,
      createdAt: martyrPledgesTable.createdAt,
    })
    .from(martyrPledgesTable)
    .where(eq(martyrPledgesTable.martyrId, martyrId))
    .orderBy(desc(martyrPledgesTable.createdAt))
    .limit(limit);

  res.json({
    martyrId,
    totalPledges: Number(countRow?.c ?? 0),
    distinctCountries: Number(countriesRow?.c ?? 0),
    recent: recent.map((p) => ({
      carrierFirstName: p.carrierFirstName,
      city: p.city,
      countryCode: p.countryCode,
      message: p.message,
      createdAt: p.createdAt.toISOString(),
    })),
  });
});

// POST /api/martyrs/:id/pledge — public; one per IP per martyr.
router.post("/:id/pledge", pledgeWriteLimiter, async (req, res) => {
  const martyrId = req.params.id;
  const parsed = pledgeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }

  const [martyr] = await db
    .select({
      id: martyrsTable.id,
      verificationStatus: martyrsTable.verificationStatus,
    })
    .from(martyrsTable)
    .where(eq(martyrsTable.id, martyrId))
    .limit(1);
  if (!martyr || martyr.verificationStatus !== "verified") {
    res.status(404).json({ error: "NotFound" });
    return;
  }

  const ipHash = hashPledgeIp(clientIp(req));
  const id = generateId();
  const d = parsed.data;

  try {
    await db.insert(martyrPledgesTable).values({
      id,
      martyrId,
      ipHash,
      carrierFirstName: d.carrierFirstName,
      city: d.city,
      countryCode: d.countryCode,
      message: d.message,
    });
  } catch (err) {
    // drizzle-orm wraps the underlying pg error: the unique-constraint
    // code 23505 may live on err.code, err.cause?.code, or only in the
    // serialized message. Cover all three.
    const e = err as {
      code?: string;
      cause?: { code?: string };
      message?: string;
    };
    const isDuplicate =
      e?.code === "23505" ||
      e?.cause?.code === "23505" ||
      (typeof e?.message === "string" &&
        (e.message.includes("23505") ||
          e.message.includes("duplicate key") ||
          e.message.includes("martyr_pledges_unique_ip_per_martyr")));
    if (isDuplicate) {
      res.status(409).json({
        error: "AlreadyPledged",
        message: {
          ar: "لقد عاهدت على حمل هذا الاسم من قبل. شكرًا لوفائك.",
          en: "You have already pledged to carry this name. Thank you for your faithfulness.",
        },
      });
      return;
    }
    logger.error({ err }, "martyr_pledge_insert_failed");
    res.status(500).json({ error: "PledgeFailed" });
    return;
  }

  const [countRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(martyrPledgesTable)
    .where(eq(martyrPledgesTable.martyrId, martyrId));

  logger.info({ martyrId, pledgeId: id }, "martyr_pledge_recorded");
  res.status(201).json({
    id,
    totalPledges: Number(countRow?.c ?? 0),
    message: {
      ar: "تم تسجيل عهدك. اسمه/اسمها الآن محمولٌ على قلبك.",
      en: "Your pledge is recorded. This name is now carried in your heart.",
    },
  });
});

// DELETE /api/martyrs/:id — admin delete.
router.delete(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const result = await db
      .delete(martyrsTable)
      .where(eq(martyrsTable.id, req.params.id))
      .returning({ id: martyrsTable.id });
    if (result.length === 0) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.status(204).end();
  },
);

export default router;
