import { Router } from "express";
import { z } from "zod/v4";
import { and, desc, eq, ilike, or, sql, inArray } from "drizzle-orm";
import {
  db,
  personalNeedsTable,
  caseEventsTable,
  PERSONAL_NEED_CATEGORIES,
  PERSONAL_NEED_URGENCY_LEVELS,
  PERSONAL_NEED_STATUSES,
} from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
import rateLimit from "express-rate-limit";

const router = Router();

const publicReadLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const publicWriteLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

const submitSchema = z.object({
  familyName: z.string().trim().max(160).default(""),
  requesterName: z.string().trim().max(120).default(""),
  requesterContact: z.string().trim().max(120).default(""),
  requesterContactVisible: z.boolean().default(false),
  governorate: z.string().trim().min(1).max(60),
  area: z.string().trim().max(120).default(""),
  needCategoryKey: z.enum(PERSONAL_NEED_CATEGORIES).default("other"),
  needTitleAr: z.string().trim().min(2).max(200),
  needDescriptionAr: z.string().max(2000).default(""),
  needDescriptionEn: z.string().max(2000).default(""),
  urgencyLevel: z.enum(PERSONAL_NEED_URGENCY_LEVELS).default("important"),
  childrenAffected: z.number().int().min(0).max(100).default(0),
  elderlyAffected: z.number().int().min(0).max(100).default(0),
});

const claimSchema = z.object({
  claimerName: z.string().trim().min(2).max(120),
  claimerContact: z.string().trim().min(3).max(120),
  intendedAction: z.string().trim().max(500).default(""),
});

const statusUpdateSchema = z.object({
  status: z.enum(PERSONAL_NEED_STATUSES),
  note: z.string().trim().max(500).default(""),
});

type Row = typeof personalNeedsTable.$inferSelect;

function trackingCodeFor(id: string): string {
  return `NEED-${id.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
}

function urgencyOrderSql() {
  return sql`CASE ${personalNeedsTable.urgencyLevel}
    WHEN 'life_critical' THEN 1
    WHEN 'urgent' THEN 2
    WHEN 'important' THEN 3
    WHEN 'routine' THEN 4
    ELSE 5
  END`;
}

function toPublic(row: Row) {
  return {
    id: row.id,
    familyName: row.familyName,
    requesterName: row.requesterContactVisible ? row.requesterName : null,
    requesterContact: row.requesterContactVisible ? row.requesterContact : null,
    governorate: row.governorate,
    area: row.area,
    needCategoryKey: row.needCategoryKey,
    needTitleAr: row.needTitleAr,
    needDescriptionAr: row.needDescriptionAr,
    needDescriptionEn: row.needDescriptionEn,
    urgencyLevel: row.urgencyLevel,
    childrenAffected: row.childrenAffected,
    elderlyAffected: row.elderlyAffected,
    status: row.status,
    claimedAt: row.claimedAt ? row.claimedAt.toISOString() : null,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    trackingCode: trackingCodeFor(row.id),
  };
}

function toAdmin(row: Row) {
  return {
    ...toPublic(row),
    requesterName: row.requesterName,
    requesterContact: row.requesterContact,
    requesterContactVisible: row.requesterContactVisible,
    claimedByContact: row.claimedByContact,
    updatedAt: row.updatedAt.toISOString(),
  };
}

// POST /api/personal-needs — public submission
router.post("/", publicWriteLimiter, async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const id = generateId();
  await db.insert(personalNeedsTable).values({
    id,
    familyName: d.familyName ?? "",
    requesterName: d.requesterName ?? "",
    requesterContact: d.requesterContact ?? "",
    requesterContactVisible: d.requesterContactVisible,
    governorate: d.governorate,
    area: d.area ?? "",
    needCategoryKey: d.needCategoryKey,
    needTitleAr: d.needTitleAr,
    needDescriptionAr: d.needDescriptionAr ?? "",
    needDescriptionEn: d.needDescriptionEn ?? "",
    urgencyLevel: d.urgencyLevel,
    childrenAffected: d.childrenAffected,
    elderlyAffected: d.elderlyAffected,
    status: "open",
  });

  const code = trackingCodeFor(id);
  await db.insert(caseEventsTable).values({
    id: generateId(),
    trackingCode: code,
    kind: "need_posted",
    titleAr: "تمّ نشر الاحتياج",
    titleEn: "Need posted",
    bodyAr:
      "تمّ استلام الاحتياج وسيكون مرئيًا للمتبرّعين والمنظّمات. يمكنك متابعة التحديثات بهذا الرمز.",
    bodyEn:
      "Your need has been received and is visible to donors and organizations. Track updates with this code.",
  });

  logger.info({ needId: id, trackingCode: code }, "personal_need_submitted");
  res.status(201).json({
    id,
    trackingCode: code,
    message: {
      ar: "تمّ استلام الاحتياج. احتفظ برمز المتابعة لرؤية التحديثات في صندوق الوارد.",
      en: "Your need has been received. Keep the tracking code to see updates in your inbox.",
    },
  });
});

// GET /api/personal-needs/admin/queue
router.get(
  "/admin/queue",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const status = (req.query.status as string | undefined) ?? "open";
    const allowed = new Set(["open", "claimed", "fulfilled", "closed", "all"]);
    if (!allowed.has(status)) {
      res.status(400).json({ error: "InvalidStatus" });
      return;
    }
    const where = status === "all" ? undefined : eq(personalNeedsTable.status, status);
    const rows = await db
      .select()
      .from(personalNeedsTable)
      .where(where)
      .orderBy(urgencyOrderSql(), desc(personalNeedsTable.createdAt))
      .limit(500);
    res.json({ entries: rows.map(toAdmin) });
  },
);

// GET /api/personal-needs — public list
router.get("/", publicReadLimiter, async (req, res) => {
  const q = (req.query.q as string | undefined)?.trim() ?? "";
  const gov = (req.query.governorate as string | undefined)?.trim() ?? "";
  const cat = (req.query.needCategoryKey as string | undefined)?.trim() ?? "";
  const urgency = (req.query.urgencyLevel as string | undefined)?.trim() ?? "";
  const statusParam = (req.query.status as string | undefined)?.trim() ?? "";
  const page = Math.max(1, Number.parseInt((req.query.page as string) ?? "1", 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt((req.query.pageSize as string) ?? "50", 10) || 50),
  );

  const visibleStatuses = ["open", "claimed"];
  const statusList =
    statusParam && visibleStatuses.includes(statusParam) ? [statusParam] : visibleStatuses;
  const conds = [inArray(personalNeedsTable.status, statusList)];
  if (gov) conds.push(eq(personalNeedsTable.governorate, gov));
  if (cat) conds.push(eq(personalNeedsTable.needCategoryKey, cat));
  if (urgency) conds.push(eq(personalNeedsTable.urgencyLevel, urgency));
  if (q) {
    const like = `%${q}%`;
    const cond = or(
      ilike(personalNeedsTable.needTitleAr, like),
      ilike(personalNeedsTable.needDescriptionAr, like),
      ilike(personalNeedsTable.needDescriptionEn, like),
      ilike(personalNeedsTable.familyName, like),
      ilike(personalNeedsTable.area, like),
    );
    if (cond) conds.push(cond);
  }
  const where = and(...conds);

  const totalRow = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(personalNeedsTable)
    .where(where);
  const total = Number(totalRow[0]?.c ?? 0);

  const rows = await db
    .select()
    .from(personalNeedsTable)
    .where(where)
    .orderBy(urgencyOrderSql(), desc(personalNeedsTable.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  res.json({ total, page, pageSize, entries: rows.map(toPublic) });
});

// GET /api/personal-needs/:id — public detail (only open/claimed)
router.get("/:id", publicReadLimiter, async (req, res) => {
  const [row] = await db
    .select()
    .from(personalNeedsTable)
    .where(eq(personalNeedsTable.id, req.params.id))
    .limit(1);
  if (!row || (row.status !== "open" && row.status !== "claimed")) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  res.json(toPublic(row));
});

// POST /api/personal-needs/:id/claim — public claim
router.post("/:id/claim", publicWriteLimiter, async (req, res) => {
  const parsed = claimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const [existing] = await db
    .select()
    .from(personalNeedsTable)
    .where(eq(personalNeedsTable.id, req.params.id))
    .limit(1);
  if (!existing || existing.status !== "open") {
    res.status(404).json({ error: "NotAvailable" });
    return;
  }

  const now = new Date();
  const [row] = await db
    .update(personalNeedsTable)
    .set({
      status: "claimed",
      claimedByName: d.claimerName,
      claimedByContact: d.claimerContact,
      claimedAt: now,
      updatedAt: now,
    })
    // Atomic claim: the status="open" precondition makes this a compare-and-set,
    // so concurrent claims can't both win — only the first matches a row; a
    // racing second claim gets no row back and is rejected below (TOCTOU fix).
    .where(and(eq(personalNeedsTable.id, req.params.id), eq(personalNeedsTable.status, "open")))
    .returning();
  if (!row) {
    res.status(409).json({ error: "AlreadyClaimed" });
    return;
  }

  const code = trackingCodeFor(row.id);
  await db.insert(caseEventsTable).values({
    id: generateId(),
    trackingCode: code,
    kind: "need_claimed",
    titleAr: "تعهّد متبرّع بتلبية الاحتياج",
    titleEn: "A donor has committed to this need",
    bodyAr: `تعهّد ${d.claimerName} بمتابعة هذا الاحتياج. سيتم التواصل قريبًا.`,
    bodyEn: `${d.claimerName} has committed to follow up on this need. They will be in touch soon.`,
  });

  logger.info({ needId: row.id, trackingCode: code }, "personal_need_claimed");
  res.status(200).json({
    id: row.id,
    trackingCode: code,
    message: {
      ar: "شكرًا لك. تمّ تسجيل تعهّدك وسنُبلِغ العائلة.",
      en: "Thank you. Your commitment has been recorded and the family will be notified.",
    },
  });
});

// PATCH /api/personal-needs/:id/status — admin
router.patch(
  "/:id/status",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const d = parsed.data;
    const updates: Record<string, unknown> = { status: d.status, updatedAt: new Date() };
    if (d.status === "fulfilled" || d.status === "closed") {
      updates.verifiedAt = new Date();
    }
    const [row] = await db
      .update(personalNeedsTable)
      .set(updates)
      .where(eq(personalNeedsTable.id, req.params.id))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }

    const code = trackingCodeFor(row.id);
    const titleByStatus: Record<string, { ar: string; en: string }> = {
      open: { ar: "أُعيد فتح الاحتياج", en: "Need reopened" },
      claimed: { ar: "تمّ تعيين الاحتياج", en: "Need assigned" },
      fulfilled: { ar: "تمّت تلبية الاحتياج", en: "Need fulfilled" },
      closed: { ar: "تمّ إغلاق الاحتياج", en: "Need closed" },
    };
    const titles = titleByStatus[d.status]!;
    await db.insert(caseEventsTable).values({
      id: generateId(),
      trackingCode: code,
      kind: `need_${d.status}`,
      titleAr: titles.ar,
      titleEn: titles.en,
      bodyAr: d.note || "",
      bodyEn: d.note || "",
    });

    res.json(toAdmin(row));
  },
);

// DELETE /api/personal-needs/:id — admin
router.delete(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const result = await db
      .delete(personalNeedsTable)
      .where(eq(personalNeedsTable.id, req.params.id))
      .returning({ id: personalNeedsTable.id });
    if (result.length === 0) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.status(204).end();
  },
);

export default router;
