import { Router } from "express";
import { z } from "zod/v4";
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import {
  db,
  aidDistributionsTable,
  distributionConfirmationsTable,
  casesTable,
  caseEventsTable,
  AID_DISTRIBUTION_STATUSES,
  AID_CARGO_CATEGORIES,
  AID_REPORTER_ROLES,
  AID_CONFIRMATION_KINDS,
} from "@workspace/db";
import { requireAuth, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
import { crisisAwareLimiter } from "../lib/crisis-aware-limiter.js";
import { isSafeUrlOrPath, URL_SAFETY_MESSAGE } from "../lib/url-safety.js";

const router = Router();

const readLimiter = crisisAwareLimiter({ baseMax: 120 });
const writeLimiter = crisisAwareLimiter({ baseMax: 30 });
const confirmationLimiter = crisisAwareLimiter({ baseMax: 20 });

type DistRow = typeof aidDistributionsTable.$inferSelect;
type ConfRow = typeof distributionConfirmationsTable.$inferSelect;

function toPublic(row: DistRow, counts?: { received: number; partial: number; not_received: number }) {
  return {
    id: row.id,
    orgName: row.orgName,
    convoyTitleAr: row.convoyTitleAr,
    convoyTitleEn: row.convoyTitleEn,
    cargoSummaryAr: row.cargoSummaryAr,
    cargoSummaryEn: row.cargoSummaryEn,
    cargoCategories: row.cargoCategories ?? [],
    plannedDate: row.plannedDate,
    targetGovernorate: row.targetGovernorate,
    targetArea: row.targetArea,
    estimatedBeneficiaries: row.estimatedBeneficiaries,
    status: row.status,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    confirmationCounts: counts ?? { received: 0, partial: 0, not_received: 0 },
  };
}

function toAdmin(row: DistRow, counts?: { received: number; partial: number; not_received: number }) {
  return {
    ...toPublic(row, counts),
    orgContact: row.orgContact,
    submittedByUserId: row.submittedByUserId,
    verifiedByUserId: row.verifiedByUserId,
  };
}

function publicConfirmation(row: ConfRow) {
  return {
    id: row.id,
    distributionId: row.distributionId,
    reporterRole: row.reporterRole,
    locationDescription: row.locationDescription,
    reportedAt: row.reportedAt.toISOString(),
    kind: row.kind,
    notesAr: row.notesAr,
    notesEn: row.notesEn,
    photoUrl: row.photoUrl,
    createdAt: row.createdAt.toISOString(),
  };
}

const createSchema = z.object({
  orgName: z.string().trim().min(1).max(160),
  orgContact: z.string().trim().max(120).default(""),
  convoyTitleAr: z.string().trim().max(200).default(""),
  convoyTitleEn: z.string().trim().max(200).default(""),
  cargoSummaryAr: z.string().max(4000).default(""),
  cargoSummaryEn: z.string().max(4000).default(""),
  cargoCategories: z.array(z.enum(AID_CARGO_CATEGORIES)).max(10).default([]),
  plannedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
    .nullable()
    .optional(),
  targetGovernorate: z.string().trim().max(60).default(""),
  targetArea: z.string().trim().max(120).default(""),
  estimatedBeneficiaries: z.number().int().min(0).max(10_000_000).nullable().optional(),
  status: z.enum(AID_DISTRIBUTION_STATUSES).default("planned"),
  // Impact-loop link: optionally tie this distribution to a specific case
  // (cases.id) so the case's verified outcome can later cite this distribution
  // as the delivery (case_outcomes.distributionId). Additive + optional — every
  // existing caller that omits it is unaffected. We DO NOT persist it on the
  // aid_distributions row (that table is out of scope / has no such column);
  // instead, when present, we record the link on the case timeline so it is
  // discoverable and the closer can reference this distribution id at close time.
  caseId: z.string().trim().max(36).optional(),
});

const confirmationSchema = z.object({
  reporterRole: z.enum(AID_REPORTER_ROLES).default("observer"),
  reporterName: z.string().trim().max(120).optional(),
  reporterContact: z.string().trim().max(120).optional(),
  locationDescription: z.string().trim().max(200).default(""),
  kind: z.enum(AID_CONFIRMATION_KINDS),
  notesAr: z.string().max(2000).default(""),
  notesEn: z.string().max(2000).default(""),
  photoUrl: z.string().trim().max(500).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional(),
});

const statusUpdateSchema = z.object({
  status: z.enum(AID_DISTRIBUTION_STATUSES),
  verify: z.boolean().optional(),
});

async function getCountsByDistribution(distributionIds: string[]) {
  if (distributionIds.length === 0) return new Map<string, { received: number; partial: number; not_received: number }>();
  const rows = await db
    .select({
      distributionId: distributionConfirmationsTable.distributionId,
      kind: distributionConfirmationsTable.kind,
      c: sql<number>`count(*)::int`,
    })
    .from(distributionConfirmationsTable)
    .where(inArray(distributionConfirmationsTable.distributionId, distributionIds))
    .groupBy(distributionConfirmationsTable.distributionId, distributionConfirmationsTable.kind);
  const map = new Map<string, { received: number; partial: number; not_received: number }>();
  for (const id of distributionIds) {
    map.set(id, { received: 0, partial: 0, not_received: 0 });
  }
  for (const r of rows) {
    const m = map.get(r.distributionId);
    if (!m) continue;
    if (r.kind === "received") m.received = Number(r.c);
    else if (r.kind === "partial") m.partial = Number(r.c);
    else if (r.kind === "not_received") m.not_received = Number(r.c);
  }
  return map;
}

// GET /api/aid-distributions/stats/summary — public stats.
router.get("/stats/summary", readLimiter, async (_req, res) => {
  const [verifiedRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(aidDistributionsTable)
    .where(sql`${aidDistributionsTable.verifiedAt} is not null`);
  const verified = Number(verifiedRow?.c ?? 0);

  const [deliveredRow] = await db
    .select({
      c: sql<number>`count(*)::int`,
      beneficiaries: sql<number>`coalesce(sum(${aidDistributionsTable.estimatedBeneficiaries}), 0)::int`,
    })
    .from(aidDistributionsTable)
    .where(eq(aidDistributionsTable.status, "delivered"));

  const topGovs = await db
    .select({
      governorate: aidDistributionsTable.targetGovernorate,
      c: sql<number>`count(*)::int`,
    })
    .from(aidDistributionsTable)
    .where(eq(aidDistributionsTable.status, "delivered"))
    .groupBy(aidDistributionsTable.targetGovernorate)
    .orderBy(desc(sql`count(*)`))
    .limit(5);

  res.json({
    totalVerified: verified,
    totalDelivered: Number(deliveredRow?.c ?? 0),
    totalBeneficiariesServed: Number(deliveredRow?.beneficiaries ?? 0),
    topGovernorates: topGovs.map((g) => ({
      governorate: g.governorate,
      count: Number(g.c),
    })),
  });
});

// GET /api/aid-distributions — public list with filters.
router.get("/", readLimiter, async (req, res) => {
  const status = (req.query.status as string | undefined)?.trim();
  const governorate = (req.query.governorate as string | undefined)?.trim();
  const dateFrom = (req.query.dateFrom as string | undefined)?.trim();
  const dateTo = (req.query.dateTo as string | undefined)?.trim();
  const q = (req.query.q as string | undefined)?.trim() ?? "";
  const page = Math.max(1, Number.parseInt((req.query.page as string) ?? "1", 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt((req.query.pageSize as string) ?? "30", 10) || 30),
  );

  const conds = [] as ReturnType<typeof eq>[];
  if (status && (AID_DISTRIBUTION_STATUSES as readonly string[]).includes(status)) {
    conds.push(eq(aidDistributionsTable.status, status));
  }
  if (governorate) conds.push(eq(aidDistributionsTable.targetGovernorate, governorate));
  if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
    conds.push(gte(aidDistributionsTable.plannedDate, dateFrom));
  }
  if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
    conds.push(lte(aidDistributionsTable.plannedDate, dateTo));
  }
  if (q) {
    const like = `%${q}%`;
    const cond = or(
      ilike(aidDistributionsTable.orgName, like),
      ilike(aidDistributionsTable.convoyTitleAr, like),
      ilike(aidDistributionsTable.convoyTitleEn, like),
    );
    if (cond) conds.push(cond);
  }
  const where = conds.length > 0 ? and(...conds) : undefined;

  const [{ c: total }] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(aidDistributionsTable)
    .where(where);

  const rows = await db
    .select()
    .from(aidDistributionsTable)
    .where(where)
    .orderBy(desc(aidDistributionsTable.plannedDate), desc(aidDistributionsTable.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const counts = await getCountsByDistribution(rows.map((r) => r.id));

  res.json({
    total: Number(total ?? 0),
    page,
    pageSize,
    entries: rows.map((r) => toPublic(r, counts.get(r.id))),
  });
});

// GET /api/aid-distributions/:id — public detail.
router.get("/:id", readLimiter, async (req, res) => {
  const [row] = await db
    .select()
    .from(aidDistributionsTable)
    .where(eq(aidDistributionsTable.id, req.params.id))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  const confirmations = await db
    .select()
    .from(distributionConfirmationsTable)
    .where(eq(distributionConfirmationsTable.distributionId, row.id))
    .orderBy(desc(distributionConfirmationsTable.reportedAt))
    .limit(200);
  const counts = { received: 0, partial: 0, not_received: 0 };
  for (const c of confirmations) {
    if (c.kind === "received") counts.received++;
    else if (c.kind === "partial") counts.partial++;
    else if (c.kind === "not_received") counts.not_received++;
  }
  res.json({
    ...toPublic(row, counts),
    confirmations: confirmations.map(publicConfirmation),
  });
});

// POST /api/aid-distributions — auth required (any logged-in partner).
router.post("/", writeLimiter, requireAuth, async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const { user } = req as AuthedRequest;
  const d = parsed.data;
  const id = generateId();
  await db.insert(aidDistributionsTable).values({
    id,
    orgName: d.orgName,
    orgContact: d.orgContact,
    convoyTitleAr: d.convoyTitleAr,
    convoyTitleEn: d.convoyTitleEn,
    cargoSummaryAr: d.cargoSummaryAr,
    cargoSummaryEn: d.cargoSummaryEn,
    cargoCategories: d.cargoCategories,
    plannedDate: d.plannedDate ?? null,
    targetGovernorate: d.targetGovernorate,
    targetArea: d.targetArea,
    estimatedBeneficiaries: d.estimatedBeneficiaries ?? null,
    status: d.status,
    submittedByUserId: user.id,
  });

  // Impact-loop link: if this distribution was tied to a case, record the link
  // on that case's public timeline (kind 'distribution_linked') so the closer
  // can cite this distribution id in the verified outcome at close time, and the
  // case passport shows the convoy that served it. Best-effort + additive: a
  // missing/unknown caseId never fails the distribution create.
  if (d.caseId) {
    try {
      const [linkedCase] = await db
        .select({ caseId: casesTable.caseId })
        .from(casesTable)
        .where(eq(casesTable.id, d.caseId))
        .limit(1);
      if (linkedCase?.caseId) {
        await db.insert(caseEventsTable).values({
          id: generateId(),
          trackingCode: String(linkedCase.caseId).toUpperCase(),
          kind: "distribution_linked",
          titleAr: "تم ربط قافلة مساعدات بهذا الطلب",
          titleEn: "An aid convoy was linked to this case",
          bodyAr: d.convoyTitleAr || d.cargoSummaryAr,
          bodyEn: d.convoyTitleEn || d.cargoSummaryEn,
        });
      }
    } catch (err) {
      logger.warn({ err, distributionId: id, caseId: d.caseId }, "aid_distribution_case_link_failed (non-fatal)");
    }
  }

  logger.info({ distributionId: id, actorId: user.id }, "aid_distribution_created");
  res.status(201).json({
    id,
    message: {
      ar: "تم تسجيل القافلة. سيتم نشرها للجمهور وتتبّع التأكيدات بشأنها.",
      en: "Convoy registered. It will be published publicly and tracked for confirmations.",
    },
  });
});

// POST /api/aid-distributions/:id/confirmations — public submission.
router.post("/:id/confirmations", confirmationLimiter, async (req, res) => {
  const parsed = confirmationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const [dist] = await db
    .select({ id: aidDistributionsTable.id })
    .from(aidDistributionsTable)
    .where(eq(aidDistributionsTable.id, req.params.id))
    .limit(1);
  if (!dist) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  const d = parsed.data;
  const id = generateId();
  await db.insert(distributionConfirmationsTable).values({
    id,
    distributionId: dist.id,
    reporterRole: d.reporterRole,
    reporterName: d.reporterName?.trim() || null,
    reporterContact: d.reporterContact?.trim() || null,
    locationDescription: d.locationDescription,
    kind: d.kind,
    notesAr: d.notesAr,
    notesEn: d.notesEn,
    photoUrl: d.photoUrl?.trim() || null,
  });
  logger.info({ distributionId: dist.id, confirmationId: id, kind: d.kind }, "aid_confirmation_received");
  res.status(201).json({
    id,
    message: {
      ar: "شكرًا لإبلاغك. سجّلنا الإفادة وسنُحدّث صفحة القافلة.",
      en: "Thank you for reporting. Your confirmation has been recorded and the convoy page will be updated.",
    },
  });
});

// PATCH /api/aid-distributions/:id/status — admin.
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
    const { user } = req as AuthedRequest;
    const update: Record<string, unknown> = {
      status: parsed.data.status,
      updatedAt: new Date(),
    };
    if (parsed.data.verify) {
      update.verifiedAt = new Date();
      update.verifiedByUserId = user.id;
    }
    const [row] = await db
      .update(aidDistributionsTable)
      .set(update)
      .where(eq(aidDistributionsTable.id, req.params.id))
      .returning();
    if (!row) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    logger.info({ distributionId: row.id, actorId: user.id, status: row.status }, "aid_distribution_status_updated");
    res.json(toAdmin(row));
  },
);

// DELETE /api/aid-distributions/:id — admin.
router.delete(
  "/:id",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const result = await db
      .delete(aidDistributionsTable)
      .where(eq(aidDistributionsTable.id, req.params.id))
      .returning({ id: aidDistributionsTable.id });
    if (result.length === 0) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    res.status(204).end();
  },
);

export default router;
