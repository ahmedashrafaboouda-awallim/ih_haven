import { Router } from "express";
import crypto from "crypto";
import { z } from "zod/v4";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import {
  db,
  trustMetricsTable,
  trustChallengesTable,
  activityLogsTable,
  TRUST_CONFIDENCE_LEVELS,
  TRUST_METRIC_SOURCES,
  TRUST_CHALLENGE_STATUSES,
} from "@workspace/db";
import { requireAuth, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
import { getIpHashKey } from "../lib/secrets.js";
import { isSafeUrlOrPath, URL_SAFETY_MESSAGE } from "../lib/url-safety.js";
import { withCache } from "../lib/cache.js";

const router = Router();

const publicLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const challengeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const xf = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim();
    return ipKeyGenerator(xf || req.ip || "unknown");
  },
});

// ---------------------------------------------------------------------------
// Live value computation. Each metric key is mapped to a SQL probe that
// returns either a numeric value or a formatted string. Each probe is wrapped
// in try/catch so an unknown column or table never breaks the metrics list.
// ---------------------------------------------------------------------------
type LiveValue = { value: string | null; error?: string };

async function computeLive(key: string): Promise<LiveValue | null> {
  try {
    if (key === "cases_open") {
      const r = await db.execute(sql`
        SELECT COUNT(*)::int AS c FROM cases
        WHERE status IN ('submitted','triaged','assigned','accepted','en_route','on_scene','new','under_review')
      `);
      const c = (r.rows[0] as { c?: number } | undefined)?.c ?? 0;
      return { value: String(c) };
    }
    if (key === "orgs_verified") {
      const r = await db.execute(sql`
        SELECT COUNT(*)::int AS c FROM organizations
        WHERE verification_status = 'verified' AND is_active = true
      `);
      const c = (r.rows[0] as { c?: number } | undefined)?.c ?? 0;
      return { value: String(c) };
    }
    if (key === "services_active") {
      // service_locations doesn't have an `is_active` column; use updated_at
      // freshness as the activity proxy and fall back to total count if the
      // freshness window matches nothing.
      const r = await db.execute(sql`
        SELECT COUNT(*)::int AS c FROM service_locations
        WHERE updated_at > NOW() - INTERVAL '24 hours'
      `);
      const c = (r.rows[0] as { c?: number } | undefined)?.c ?? 0;
      if (c > 0) return { value: String(c) };
      const r2 = await db.execute(sql`SELECT COUNT(*)::int AS c FROM service_locations`);
      return { value: String((r2.rows[0] as { c?: number } | undefined)?.c ?? 0) };
    }
    if (key === "aid_delivered_today") {
      const r = await db.execute(sql`
        SELECT COUNT(*)::int AS c FROM cases
        WHERE status IN ('delivered','verified','resolved')
          AND updated_at >= date_trunc('day', NOW())
      `);
      const c = (r.rows[0] as { c?: number } | undefined)?.c ?? 0;
      return { value: String(c) };
    }
    if (key === "response_time_avg") {
      // Average minutes between case created_at and the first activity_log
      // row tagged to that case in the last 7 days. activity_logs.case_id is
      // nullable and may not match every case; we silently average the cases
      // that did get a response.
      const r = await db.execute(sql`
        SELECT AVG(EXTRACT(EPOCH FROM (first_act - created_at)) / 60.0) AS m
        FROM (
          SELECT c.id, c.created_at, MIN(a.created_at) AS first_act
          FROM cases c
          JOIN activity_logs a ON a.case_id = c.id
          WHERE c.created_at >= NOW() - INTERVAL '7 days'
          GROUP BY c.id, c.created_at
          HAVING MIN(a.created_at) IS NOT NULL
        ) t
      `);
      const m = (r.rows[0] as { m?: string | number | null } | undefined)?.m;
      if (m == null) return { value: null };
      const minutes = Math.round(Number(m));
      return { value: `${minutes} min` };
    }
    if (key === "martyrs_verified") {
      const r = await db.execute(sql`
        SELECT COUNT(*)::int AS c FROM martyrs
        WHERE verification_status = 'verified'
      `);
      const c = (r.rows[0] as { c?: number } | undefined)?.c ?? 0;
      return { value: String(c) };
    }
    return null;
  } catch (err) {
    return {
      value: null,
      error: err instanceof Error ? err.message : "live_query_failed",
    };
  }
}

function metricBase(row: typeof trustMetricsTable.$inferSelect) {
  return {
    id: row.id,
    key: row.key,
    labelAr: row.labelAr,
    labelEn: row.labelEn,
    value: row.value,
    valueNumeric: row.valueNumeric,
    unit: row.unit,
    source: row.source,
    sourceLabelAr: row.sourceLabelAr,
    sourceLabelEn: row.sourceLabelEn,
    methodologyAr: row.methodologyAr,
    methodologyEn: row.methodologyEn,
    confidence: row.confidence,
    lastVerifiedAt: row.lastVerifiedAt,
    lastVerifiedByName: row.lastVerifiedByName,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// GET /metrics — public list with live-value augmentation.
// ---------------------------------------------------------------------------
router.get("/metrics", publicLimiter, async (_req, res) => {
  // Public, no per-user variation, and every row runs a live aggregate probe
  // (computeLive) over cases/orgs/martyrs — expensive to recompute per request
  // at scale. Cache the whole enriched list behind the shared cache (Redis when
  // configured, so the fleet computes it at most once per TTL) with a short TTL,
  // and set a matching Cache-Control so a CDN can absorb the public traffic.
  const enriched = await withCache("trust:metrics:public", 30, async () => {
    const rows = await db
      .select()
      .from(trustMetricsTable)
      .where(eq(trustMetricsTable.isPublic, 1))
      .orderBy(asc(trustMetricsTable.sortOrder), asc(trustMetricsTable.key));

    return Promise.all(
      rows.map(async (row) => {
        const base = metricBase(row);
        const live = await computeLive(row.key);
        if (!live) return base;
        return {
          ...base,
          liveValue: live.value,
          ...(live.error ? { liveError: true } : {}),
        };
      }),
    );
  });

  res.set("Cache-Control", "public, max-age=30");
  res.json({ metrics: enriched });
});

// ---------------------------------------------------------------------------
// GET /metrics/:key — public detail (provenance, history, challenge count)
// ---------------------------------------------------------------------------
router.get("/metrics/:key", publicLimiter, async (req, res) => {
  const key = String(req.params.key ?? "").trim().slice(0, 80);
  if (!key) {
    res.status(400).json({ error: "BadRequest", message: "key required" });
    return;
  }
  const [row] = await db
    .select()
    .from(trustMetricsTable)
    .where(and(eq(trustMetricsTable.key, key), eq(trustMetricsTable.isPublic, 1)))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "NotFound", message: "Metric not found" });
    return;
  }
  const live = await computeLive(row.key);
  const challengesCountRow = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(trustChallengesTable)
    .where(eq(trustChallengesTable.metricKey, row.key));
  const recentChallenges = await db
    .select({
      id: trustChallengesTable.id,
      status: trustChallengesTable.status,
      createdAt: trustChallengesTable.createdAt,
    })
    .from(trustChallengesTable)
    .where(eq(trustChallengesTable.metricKey, row.key))
    .orderBy(desc(trustChallengesTable.createdAt))
    .limit(5);

  // History is a JSONB array of `{ value, changedAt, changedBy?, note? }`
  // entries. We surface the last 5 in chronological order.
  const historyRaw = Array.isArray(row.history) ? (row.history as unknown[]) : [];
  const history = historyRaw.slice(-5);

  res.json({
    metric: {
      ...metricBase(row),
      ...(live ? { liveValue: live.value, ...(live.error ? { liveError: true } : {}) } : {}),
    },
    history,
    challengesCount: challengesCountRow[0]?.c ?? 0,
    recentChallenges,
  });
});

// ---------------------------------------------------------------------------
// POST /metrics — super_admin only.
// ---------------------------------------------------------------------------
const createMetricSchema = z.object({
  key: z.string().trim().min(1).max(80),
  labelAr: z.string().trim().min(1),
  labelEn: z.string().trim().min(1),
  value: z.string().trim().min(1),
  valueNumeric: z.number().int().nullable().optional(),
  unit: z.string().max(30).nullable().optional(),
  source: z.enum(TRUST_METRIC_SOURCES).default("system"),
  sourceLabelAr: z.string().nullable().optional(),
  sourceLabelEn: z.string().nullable().optional(),
  methodologyAr: z.string().nullable().optional(),
  methodologyEn: z.string().nullable().optional(),
  confidence: z.enum(TRUST_CONFIDENCE_LEVELS).default("partial"),
  isPublic: z.number().int().min(0).max(1).default(1),
  sortOrder: z.number().int().default(0),
});

router.post(
  "/metrics",
  requireAuth,
  requireRole("super_admin"),
  async (req, res) => {
    const parsed = createMetricSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "BadRequest", message: parsed.error.message });
      return;
    }
    const u = (req as AuthedRequest).user;
    const id = generateId();
    const now = new Date();
    const initial = {
      value: parsed.data.value,
      changedAt: now.toISOString(),
      changedBy: u.name ?? u.email ?? u.id,
      note: "created",
    };
    try {
      await db.insert(trustMetricsTable).values({
        id,
        key: parsed.data.key,
        labelAr: parsed.data.labelAr,
        labelEn: parsed.data.labelEn,
        value: parsed.data.value,
        valueNumeric: parsed.data.valueNumeric ?? null,
        unit: parsed.data.unit ?? null,
        source: parsed.data.source,
        sourceLabelAr: parsed.data.sourceLabelAr ?? null,
        sourceLabelEn: parsed.data.sourceLabelEn ?? null,
        methodologyAr: parsed.data.methodologyAr ?? null,
        methodologyEn: parsed.data.methodologyEn ?? null,
        confidence: parsed.data.confidence,
        history: [initial],
        lastVerifiedAt: now,
        lastVerifiedById: u.id,
        lastVerifiedByName: u.name ?? null,
        isPublic: parsed.data.isPublic,
        sortOrder: parsed.data.sortOrder,
      });
    } catch (err) {
      res.status(409).json({
        error: "Conflict",
        message: err instanceof Error ? err.message : "Could not create metric",
      });
      return;
    }
    res.status(201).json({ id, key: parsed.data.key });
  },
);

// ---------------------------------------------------------------------------
// PATCH /metrics/:key — super_admin only. Appends to history JSONB array.
// ---------------------------------------------------------------------------
const patchMetricSchema = z.object({
  value: z.string().trim().min(1).optional(),
  valueNumeric: z.number().int().nullable().optional(),
  unit: z.string().max(30).nullable().optional(),
  methodologyAr: z.string().nullable().optional(),
  methodologyEn: z.string().nullable().optional(),
  confidence: z.enum(TRUST_CONFIDENCE_LEVELS).optional(),
  source: z.enum(TRUST_METRIC_SOURCES).optional(),
  sourceLabelAr: z.string().nullable().optional(),
  sourceLabelEn: z.string().nullable().optional(),
  note: z.string().max(500).optional(),
});

router.patch(
  "/metrics/:key",
  requireAuth,
  requireRole("super_admin"),
  async (req, res) => {
    const key = String(req.params.key ?? "").trim().slice(0, 80);
    const parsed = patchMetricSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "BadRequest", message: parsed.error.message });
      return;
    }
    const [existing] = await db
      .select()
      .from(trustMetricsTable)
      .where(eq(trustMetricsTable.key, key))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: "NotFound", message: "Metric not found" });
      return;
    }
    const u = (req as AuthedRequest).user;
    const now = new Date();
    const prevHistory = Array.isArray(existing.history) ? (existing.history as unknown[]) : [];
    const updates: Record<string, unknown> = { updatedAt: now };
    let trackedChange = false;
    if (parsed.data.value !== undefined && parsed.data.value !== existing.value) {
      updates.value = parsed.data.value;
      trackedChange = true;
    }
    if (parsed.data.valueNumeric !== undefined) updates.valueNumeric = parsed.data.valueNumeric;
    if (parsed.data.unit !== undefined) updates.unit = parsed.data.unit;
    if (parsed.data.methodologyAr !== undefined) {
      updates.methodologyAr = parsed.data.methodologyAr;
      trackedChange = true;
    }
    if (parsed.data.methodologyEn !== undefined) {
      updates.methodologyEn = parsed.data.methodologyEn;
      trackedChange = true;
    }
    if (parsed.data.confidence !== undefined && parsed.data.confidence !== existing.confidence) {
      updates.confidence = parsed.data.confidence;
      trackedChange = true;
    }
    if (parsed.data.source !== undefined) {
      updates.source = parsed.data.source;
      trackedChange = true;
    }
    if (parsed.data.sourceLabelAr !== undefined) updates.sourceLabelAr = parsed.data.sourceLabelAr;
    if (parsed.data.sourceLabelEn !== undefined) updates.sourceLabelEn = parsed.data.sourceLabelEn;

    if (trackedChange) {
      const entry = {
        value: parsed.data.value ?? existing.value,
        confidence: parsed.data.confidence ?? existing.confidence,
        changedAt: now.toISOString(),
        changedBy: u.name ?? u.email ?? u.id,
        note: parsed.data.note ?? "updated",
      };
      updates.history = [...prevHistory, entry];
      updates.lastVerifiedAt = now;
      updates.lastVerifiedById = u.id;
      updates.lastVerifiedByName = u.name ?? null;
    }

    await db.update(trustMetricsTable).set(updates).where(eq(trustMetricsTable.key, key));
    const [next] = await db
      .select()
      .from(trustMetricsTable)
      .where(eq(trustMetricsTable.key, key))
      .limit(1);
    res.json({ metric: next ? metricBase(next) : null });
  },
);

// ---------------------------------------------------------------------------
// POST /challenges — public, no auth, IP-rate-limited (5/hour).
// ---------------------------------------------------------------------------
const createChallengeSchema = z.object({
  metricKey: z.string().trim().min(1).max(80),
  claimedValue: z.string().max(255).optional(),
  challengeText: z.string().trim().min(5).max(4000),
  // Zod's .url() accepts javascript:/data:/vbscript: schemes; without the
  // scheme refine, a malicious evidenceUrl would later render as an <a href>
  // in the public/admin challenges view (stored XSS → token theft).
  evidenceUrl: z.string().url().max(1000).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional(),
  submitterName: z.string().max(120).optional(),
  submitterEmail: z.string().email().max(255).optional(),
});

function hashIp(ip: string): string {
  const secret = getIpHashKey();
  return crypto.createHash("sha256").update(`${ip}|${secret}`).digest("hex").slice(0, 64);
}

router.post("/challenges", challengeLimiter, async (req, res) => {
  const parsed = createChallengeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "BadRequest", message: parsed.error.message });
    return;
  }
  // Reject challenges against unknown metric keys so the table stays clean.
  const [metric] = await db
    .select({ key: trustMetricsTable.key })
    .from(trustMetricsTable)
    .where(eq(trustMetricsTable.key, parsed.data.metricKey))
    .limit(1);
  if (!metric) {
    res.status(404).json({ error: "NotFound", message: "Metric not found" });
    return;
  }
  const xf = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim();
  const ip = xf || req.ip || "unknown";
  const id = generateId();
  try {
    await db.insert(trustChallengesTable).values({
      id,
      metricKey: parsed.data.metricKey,
      claimedValue: parsed.data.claimedValue ?? null,
      challengeText: parsed.data.challengeText,
      evidenceUrl: parsed.data.evidenceUrl ?? null,
      submitterName: parsed.data.submitterName ?? null,
      submitterEmail: parsed.data.submitterEmail ?? null,
      submitterIpHash: hashIp(ip),
      status: "open",
    });
  } catch (err) {
    logger?.error?.({ err }, "trust_challenge_insert_failed");
    res.status(500).json({ error: "InternalError", message: "Could not record challenge" });
    return;
  }
  res.status(201).json({ id, status: "open" });
});

// ---------------------------------------------------------------------------
// GET /challenges — public, anonymized, paginated.
// ---------------------------------------------------------------------------
function anonymizeName(name: string | null): string | null {
  if (!name) return null;
  const trimmed = name.trim();
  if (!trimmed) return null;
  // First letter + period; the rest of the surname is replaced with a
  // generic placeholder so we never echo back a full name.
  const first = trimmed.charAt(0);
  return `${first}.`;
}

router.get("/challenges", publicLimiter, async (req, res) => {
  const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(String(req.query.pageSize ?? "20"), 10) || 20));
  const metricKey = typeof req.query.metricKey === "string" ? req.query.metricKey.trim().slice(0, 80) : "";
  const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
  const conditions: SQL[] = [];
  if (metricKey) conditions.push(eq(trustChallengesTable.metricKey, metricKey));
  if (status && (TRUST_CHALLENGE_STATUSES as readonly string[]).includes(status)) {
    conditions.push(eq(trustChallengesTable.status, status));
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ c: total = 0 } = { c: 0 }] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(trustChallengesTable)
    .where(where);

  const rows = await db
    .select({
      id: trustChallengesTable.id,
      metricKey: trustChallengesTable.metricKey,
      claimedValue: trustChallengesTable.claimedValue,
      challengeText: trustChallengesTable.challengeText,
      evidenceUrl: trustChallengesTable.evidenceUrl,
      submitterName: trustChallengesTable.submitterName,
      status: trustChallengesTable.status,
      createdAt: trustChallengesTable.createdAt,
      resolvedAt: trustChallengesTable.resolvedAt,
      resolutionNoteAr: trustChallengesTable.resolutionNoteAr,
      resolutionNoteEn: trustChallengesTable.resolutionNoteEn,
    })
    .from(trustChallengesTable)
    .where(where)
    .orderBy(desc(trustChallengesTable.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const items = rows.map((r) => ({
    id: r.id,
    metricKey: r.metricKey,
    claimedValue: r.claimedValue,
    challengeText: r.challengeText,
    evidenceUrl: r.evidenceUrl,
    submitterInitial: anonymizeName(r.submitterName),
    status: r.status,
    createdAt: r.createdAt,
    resolvedAt: r.resolvedAt,
    resolutionNoteAr: r.resolutionNoteAr,
    resolutionNoteEn: r.resolutionNoteEn,
  }));

  res.json({ items, page, pageSize, total });
});

// ---------------------------------------------------------------------------
// GET /audit — public anonymized activity_logs (last 200 max, paginated).
// ---------------------------------------------------------------------------
const ROLE_LABELS: Record<string, { ar: string; en: string }> = {
  super_admin: { ar: "إدارة", en: "Administrator" },
  org_admin: { ar: "مسؤول مؤسسة", en: "Organization admin" },
  field_officer: { ar: "مُنَسِّق ميداني", en: "Coordinator" },
  verifier: { ar: "مُراجِع", en: "Verifier" },
  donor_viewer: { ar: "مُتَبَرِّع", en: "Donor" },
  volunteer_coordinator: { ar: "مُنَسِّق مُتَطَوِّعين", en: "Volunteer coordinator" },
  applicant: { ar: "مُتَقَدِّم", en: "Applicant" },
  auditor: { ar: "مُدَقِّق", en: "Auditor" },
  content_writer: { ar: "مُحَرِّر مُحتَوى", en: "Content writer" },
};

// Public audit shows a humanized, bilingual, PII-FREE label derived from the
// (PII-free) action key — NEVER the raw activity-log `description`, which is
// free text that embeds names/emails (e.g. "Email for <name> changed …") and
// would leak PII on this fully public surface. Unmapped actions fall back to a
// humanized form of the key, which is still PII-free.
const AUDIT_ACTION_LABELS: Record<string, { ar: string; en: string }> = {
  account_locked: { ar: "تأمين حساب", en: "Account locked" },
  ai_auditor_summary_generated: { ar: "إنشاء ملخّص تدقيق بالذكاء الاصطناعي", en: "AI auditor summary generated" },
  ai_duplicate_check_generated: { ar: "فحص تكرار بالذكاء الاصطناعي", en: "AI duplicate check" },
  ai_responder_match_generated: { ar: "مطابقة مستجيب بالذكاء الاصطناعي", en: "AI responder match" },
  ai_translation_generated: { ar: "ترجمة بالذكاء الاصطناعي", en: "AI translation generated" },
  ai_triage_applied: { ar: "تطبيق فرز بالذكاء الاصطناعي", en: "AI triage applied" },
  ai_triage_generated: { ar: "إنشاء فرز بالذكاء الاصطناعي", en: "AI triage generated" },
  appeal_fulfilled: { ar: "تلبية مناشدة", en: "Appeal fulfilled" },
  appeal_published: { ar: "نشر مناشدة", en: "Appeal published" },
  appeal_rejected: { ar: "رفض مناشدة", en: "Appeal rejected" },
  appeal_withdrawn: { ar: "سحب مناشدة", en: "Appeal withdrawn" },
  approve: { ar: "موافقة", en: "Approved" },
  case_assigned: { ar: "إسناد حالة", en: "Case assigned" },
  case_submitted: { ar: "تقديم حالة", en: "Case submitted" },
  case_submitted_via_org_intake: { ar: "تقديم حالة عبر منظمة", en: "Case submitted via organization" },
  daily_brief_archived: { ar: "أرشفة موجز يومي", en: "Daily brief archived" },
  daily_brief_created: { ar: "إنشاء موجز يومي", en: "Daily brief created" },
  daily_brief_deleted: { ar: "حذف موجز يومي", en: "Daily brief deleted" },
  daily_brief_published: { ar: "نشر موجز يومي", en: "Daily brief published" },
  daily_brief_unpublished: { ar: "إلغاء نشر موجز يومي", en: "Daily brief unpublished" },
  email_change_cancelled: { ar: "إلغاء تغيير البريد", en: "Email change cancelled" },
  email_change_confirmed: { ar: "تأكيد تغيير البريد", en: "Email change confirmed" },
  email_change_expired: { ar: "انتهاء طلب تغيير البريد", en: "Email change expired" },
  email_change_requested: { ar: "طلب تغيير البريد", en: "Email change requested" },
  email_change_resend: { ar: "إعادة إرسال تغيير البريد", en: "Email change resent" },
  email_change_revoked: { ar: "إبطال تغيير البريد", en: "Email change revoked" },
  email_history_retention_changed: { ar: "تغيير سياسة حفظ سجلّ البريد", en: "Email history retention changed" },
  family_approved: { ar: "اعتماد عائلة", en: "Family approved" },
  family_closed: { ar: "إغلاق ملفّ عائلة", en: "Family closed" },
  family_paused: { ar: "تعليق ملفّ عائلة", en: "Family paused" },
  family_rejected: { ar: "رفض عائلة", en: "Family rejected" },
  family_resumed: { ar: "استئناف ملفّ عائلة", en: "Family resumed" },
  family_submitted: { ar: "تقديم عائلة", en: "Family submitted" },
  forwarding_requested: { ar: "طلب إحالة", en: "Forwarding requested" },
  incident_submitted: { ar: "تقديم بلاغ حادثة", en: "Incident submitted" },
  migration_apply_times_refined: { ar: "تحسين توقيت الترحيل", en: "Migration timing refined" },
  migration_failure_resolved: { ar: "حلّ فشل ترحيل", en: "Migration failure resolved" },
  migration_failure_unresolved: { ar: "فشل ترحيل غير محلول", en: "Migration failure flagged" },
  note_added: { ar: "إضافة ملاحظة", en: "Note added" },
  partner_doc_review_ack_retention_changed: { ar: "تغيير سياسة حفظ مراجعة المستندات", en: "Document-review retention changed" },
  partner_documents_acknowledged: { ar: "الإقرار بمستندات شريك", en: "Partner documents acknowledged" },
  partner_documents_pair_rejected: { ar: "رفض مستندات شريك", en: "Partner documents rejected" },
  partner_documents_pair_restored: { ar: "استعادة مستندات شريك", en: "Partner documents restored" },
  partnership_submitted: { ar: "تقديم طلب شراكة", en: "Partnership submitted" },
  partnership_updated: { ar: "تحديث شراكة", en: "Partnership updated" },
  password_changed: { ar: "تغيير كلمة المرور", en: "Password changed" },
  password_reset: { ar: "إعادة تعيين كلمة المرور", en: "Password reset" },
  profile_view: { ar: "عرض ملفّ", en: "Profile viewed" },
  registration_approved: { ar: "اعتماد تسجيل", en: "Registration approved" },
  registration_rejected: { ar: "رفض تسجيل", en: "Registration rejected" },
  registration_submitted: { ar: "تقديم تسجيل", en: "Registration submitted" },
  responder_contact_visibility_changed: { ar: "تغيير ظهور تواصل المستجيب", en: "Responder contact visibility changed" },
  responder_self_deactivated: { ar: "إلغاء تفعيل ذاتي لمستجيب", en: "Responder self-deactivated" },
  status_changed: { ar: "تغيير الحالة", en: "Status changed" },
  user_created: { ar: "إنشاء مستخدم", en: "User created" },
  user_login: { ar: "تسجيل دخول", en: "User login" },
  user_role_changed: { ar: "تغيير دور مستخدم", en: "User role changed" },
  user_self_profile_updated: { ar: "تحديث ملفّ ذاتي", en: "Profile updated" },
  user_self_updated: { ar: "تحديث حساب ذاتي", en: "Account updated" },
  user_updated: { ar: "تحديث مستخدم", en: "User updated" },
  verification_document_added: { ar: "إضافة مستند تحقّق", en: "Verification document added" },
  verification_document_expiry_updated: { ar: "تحديث انتهاء مستند تحقّق", en: "Document expiry updated" },
  verification_document_removed: { ar: "إزالة مستند تحقّق", en: "Verification document removed" },
};

function auditActionLabel(action: string): { ar: string; en: string } {
  const mapped = AUDIT_ACTION_LABELS[action];
  if (mapped) return mapped;
  // Fallback: humanize the (PII-free) action key, e.g. "foo_bar" -> "Foo bar".
  const humanized = action.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  return { ar: humanized, en: humanized };
}

const PII_KEYS = new Set([
  "email",
  "phone",
  "name",
  "fullName",
  "full_name",
  "identification",
  "id_number",
  "nationalId",
  "submitterEmail",
  "submitterName",
  "submitter_email",
  "submitter_name",
  "address",
]);

function stripPii(input: unknown): unknown {
  if (Array.isArray(input)) return input.map(stripPii);
  if (input && typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (PII_KEYS.has(k)) continue;
      out[k] = stripPii(v);
    }
    return out;
  }
  return input;
}

router.get("/audit", publicLimiter, async (req, res) => {
  const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(String(req.query.pageSize ?? "25"), 10) || 25));
  const action = typeof req.query.action === "string" ? req.query.action.trim().slice(0, 100) : "";
  const conditions: SQL[] = [];
  if (action) conditions.push(eq(activityLogsTable.action, action));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  // Hard cap of 200 most-recent rows; pagination operates within that window.
  const HARD_CAP = 200;
  const rows = await db
    .select({
      id: activityLogsTable.id,
      action: activityLogsTable.action,
      actorId: activityLogsTable.actorId,
      actorName: activityLogsTable.actorName,
      metadata: activityLogsTable.metadata,
      createdAt: activityLogsTable.createdAt,
    })
    .from(activityLogsTable)
    .where(where)
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(HARD_CAP);

  const total = rows.length;
  const start = (page - 1) * pageSize;
  const slice = rows.slice(start, start + pageSize);

  const items = slice.map((r) => {
    let metadataParsed: unknown = null;
    if (r.metadata) {
      try {
        metadataParsed = stripPii(JSON.parse(r.metadata));
      } catch {
        metadataParsed = null;
      }
    }
    // Coarse role label derived from the actor name when it includes a role
    // hint. Without a JOIN to users we can't always know the role; default
    // to "System" when the actor id is null and "Operator" otherwise so we
    // never echo a real human's name.
    const role = !r.actorId
      ? { ar: "النِّظام", en: "System" }
      : { ar: "مُشَغِّل", en: "Operator" };
    return {
      id: r.id,
      action: r.action,
      // PII-free humanized bilingual label — never the raw free-text description.
      description: auditActionLabel(r.action),
      role,
      createdAt: r.createdAt,
      metadata: metadataParsed,
    };
  });

  res.json({ items, page, pageSize, total, roleLabels: ROLE_LABELS });
});

export default router;
