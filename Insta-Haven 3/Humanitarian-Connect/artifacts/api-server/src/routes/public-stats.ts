import { Router } from "express";
import { db, casesTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import rateLimit from "express-rate-limit";
import { logger } from "../lib/logger.js";

const router = Router();

const NEEDS_CACHE_TTL_MS = 5 * 60 * 1000;
const MIN_CELL_SIZE = 5;

type NeedsRow = {
  governorate: string;
  needType: string;
  urgencyLevel: string;
  count: number;
};
type NeedsResponse = {
  generatedAt: string;
  totals: { totalCases: number; totalPeople: number; criticalCount: number };
  byGovernorate: Array<{ governorate: string; count: number; people: number }>;
  byNeedType: Array<{ needType: string; count: number }>;
  byUrgency: Array<{ urgencyLevel: string; count: number }>;
  matrix: NeedsRow[];
};

let cache: { data: NeedsResponse; expiresAt: number } | null = null;

async function buildAggregation(): Promise<NeedsResponse> {
  const totalsRow = await db.execute(sql`
    SELECT
      COUNT(*)::bigint AS total_cases,
      COALESCE(SUM(family_size), 0)::bigint AS total_people,
      COUNT(*) FILTER (WHERE priority_level = 'critical')::bigint AS critical_count
    FROM cases
    WHERE status NOT IN ('rejected', 'withdrawn')
  `);
  const t = (totalsRow.rows[0] ?? {}) as { total_cases?: string; total_people?: string; critical_count?: string };

  const govRows = await db.execute(sql`
    SELECT governorate, COUNT(*)::bigint AS c, COALESCE(SUM(family_size),0)::bigint AS p
    FROM cases
    WHERE status NOT IN ('rejected', 'withdrawn')
    GROUP BY governorate
    HAVING COUNT(*) >= ${MIN_CELL_SIZE}
    ORDER BY COUNT(*) DESC
  `);

  const urgencyRows = await db.execute(sql`
    SELECT urgency_level, COUNT(*)::bigint AS c
    FROM cases
    WHERE status NOT IN ('rejected', 'withdrawn')
    GROUP BY urgency_level
    HAVING COUNT(*) >= ${MIN_CELL_SIZE}
    ORDER BY c DESC
  `);

  // need_types is stored as a JSON-encoded text array per case. Unnest it
  // server-side to count by need type honoring the min-cell-size privacy floor.
  const needTypeRows = await db.execute(sql`
    SELECT nt AS need_type, COUNT(DISTINCT cases.id)::bigint AS c
    FROM cases
    CROSS JOIN LATERAL jsonb_array_elements_text(need_types::jsonb) AS nt
    WHERE status NOT IN ('rejected', 'withdrawn')
    GROUP BY nt
    HAVING COUNT(DISTINCT cases.id) >= ${MIN_CELL_SIZE}
    ORDER BY c DESC
  `);

  const matrixRows = await db.execute(sql`
    SELECT governorate, nt AS need_type, urgency_level, COUNT(DISTINCT cases.id)::bigint AS c
    FROM cases
    CROSS JOIN LATERAL jsonb_array_elements_text(need_types::jsonb) AS nt
    WHERE status NOT IN ('rejected', 'withdrawn')
    GROUP BY governorate, nt, urgency_level
    HAVING COUNT(DISTINCT cases.id) >= ${MIN_CELL_SIZE}
    ORDER BY c DESC
  `);

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      totalCases: Number(t.total_cases ?? 0),
      totalPeople: Number(t.total_people ?? 0),
      criticalCount: Number(t.critical_count ?? 0),
    },
    byGovernorate: govRows.rows.map((r) => {
      const x = r as { governorate: string; c: string; p: string };
      return { governorate: x.governorate, count: Number(x.c), people: Number(x.p) };
    }),
    byNeedType: needTypeRows.rows.map((r) => {
      const x = r as { need_type: string; c: string };
      return { needType: x.need_type, count: Number(x.c) };
    }),
    byUrgency: urgencyRows.rows.map((r) => {
      const x = r as { urgency_level: string; c: string };
      return { urgencyLevel: x.urgency_level, count: Number(x.c) };
    }),
    matrix: matrixRows.rows.map((r) => {
      const x = r as { governorate: string; need_type: string; urgency_level: string; c: string };
      return {
        governorate: x.governorate,
        needType: x.need_type,
        urgencyLevel: x.urgency_level,
        count: Number(x.c),
      };
    }),
  };
}

const publicLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

// GET /api/public-stats/gaza-needs
// Aggregated, k-anonymized (min cell size = 5) view of active aid requests.
// Cached in-memory for 5 minutes. Used by the public "Reality in Gaza" page.
router.get("/gaza-needs", publicLimiter, async (_req, res) => {
  try {
    const now = Date.now();
    if (cache && cache.expiresAt > now) {
      res.json({ ...cache.data, cached: true });
      return;
    }
    const data = await buildAggregation();
    cache = { data, expiresAt: now + NEEDS_CACHE_TTL_MS };
    res.json({ ...data, cached: false });
  } catch (err) {
    logger.error({ err }, "[gaza-needs] failed");
    res.status(500).json({ error: "AggregationFailed", message: "Could not load aggregated needs." });
  }
});

// GET /api/public-stats/field-context
// Curated humanitarian context numbers. Source-of-truth lives in this file
// so admins/maintainers can update via PR with attribution. NOT real-time.
const FIELD_CONTEXT = {
  asOf: "2026-04",
  sources: [
    { id: "ocha", labelEn: "UN OCHA Humanitarian Snapshot", labelAr: "التقرير الإنساني للأمم المتحدة (أوتشا)" },
    { id: "moh-gaza", labelEn: "Gaza Ministry of Health bulletins", labelAr: "نشرات وزارة الصحة في غزة" },
  ],
  metrics: [
    {
      id: "population",
      labelEn: "Population of Gaza",
      labelAr: "عدد سكان غزة",
      value: 2_300_000,
      unitEn: "people",
      unitAr: "نسمة",
    },
    {
      id: "displaced",
      labelEn: "Internally displaced",
      labelAr: "النازحون داخليًا",
      value: 1_900_000,
      unitEn: "people",
      unitAr: "نسمة",
    },
    {
      id: "food-insecure",
      labelEn: "Facing acute food insecurity",
      labelAr: "يعانون انعدامًا حادًا في الغذاء",
      value: 2_100_000,
      unitEn: "people",
      unitAr: "نسمة",
    },
    {
      id: "water-gap",
      labelEn: "Below safe-water minimum (15 L/person/day)",
      labelAr: "تحت الحد الأدنى للمياه الآمنة (١٥ لتر/شخص/يوم)",
      value: 90,
      unitEn: "%",
      unitAr: "٪",
    },
    {
      id: "hospitals-partial",
      labelEn: "Hospitals operating at partial capacity or worse",
      labelAr: "مستشفيات تعمل بطاقة جزئية أو أقل",
      value: 70,
      unitEn: "%",
      unitAr: "٪",
    },
    {
      id: "schools-damaged",
      labelEn: "School buildings damaged or destroyed",
      labelAr: "مبانٍ مدرسية متضررة أو مدمرة",
      value: 85,
      unitEn: "%",
      unitAr: "٪",
    },
  ],
  disclaimerEn:
    "These are curated reference figures aggregated from public humanitarian reports as of the listed month. They are intended as context for decision-making, not as a real-time feed. Verify against the cited sources before quoting.",
  disclaimerAr:
    "هذه أرقام مرجعية مُجمّعة من تقارير إنسانية عامة حتى الشهر المذكور أعلاه. تُستخدم لسياق اتخاذ القرار وليست بثًا لحظيًا. يُرجى التحقق من المصادر قبل الاقتباس.",
};

router.get("/field-context", publicLimiter, (_req, res) => {
  res.json(FIELD_CONTEXT);
});

// GET /api/public-stats/impact
// Real, live "impact" counters sourced from the operational tables (NOT
// fabricated). Powers the public impact ticker on the landing page. Cached
// in-memory for 5 minutes. Honest counts are deliberately preferred over
// inflated demo numbers — credibility matters for a humanitarian platform.
type ImpactMetric = {
  id: string;
  value: number;
  labelAr: string;
  labelEn: string;
  icon: string; // lucide-react icon name; the client maps it to a component
};
type ImpactResponse = { generatedAt: string; metrics: ImpactMetric[] };

const IMPACT_CACHE_TTL_MS = 5 * 60 * 1000;
let impactCache: { data: ImpactResponse; expiresAt: number } | null = null;

async function buildImpact(): Promise<ImpactResponse> {
  const row = await db.execute(sql`
    SELECT
      (SELECT COUNT(*) FROM cases WHERE status IN ('resolved','assigned','verified'))::bigint AS families_assisted,
      (SELECT COUNT(*) FROM cases WHERE status NOT IN ('rejected','withdrawn'))::bigint AS cases_processed,
      (SELECT COALESCE(SUM(family_size),0) FROM cases WHERE status NOT IN ('rejected','withdrawn'))::bigint AS people_reached,
      (SELECT COUNT(*) FROM organizations WHERE is_active)::bigint AS partner_orgs,
      (SELECT COUNT(*) FROM responders WHERE is_active)::bigint AS field_responders,
      (SELECT COUNT(*) FROM medical_evacuations)::bigint AS medical_referrals
  `);
  const r = (row.rows[0] ?? {}) as Record<string, string>;
  const n = (k: string) => Number(r[k] ?? 0);

  // Ordered, curated set. The client renders these in order and may hide any
  // metric whose value is 0 so the ticker never advertises an empty figure.
  const metrics: ImpactMetric[] = [
    { id: "people_reached", value: n("people_reached"), icon: "Users", labelAr: "فرد مشمول بالاستجابة", labelEn: "People reached" },
    { id: "families_assisted", value: n("families_assisted"), icon: "HandHeart", labelAr: "عائلة تمت مساعدتها", labelEn: "Families assisted" },
    { id: "cases_processed", value: n("cases_processed"), icon: "ClipboardList", labelAr: "حالة تمت معالجتها", labelEn: "Cases processed" },
    { id: "partner_orgs", value: n("partner_orgs"), icon: "Handshake", labelAr: "منظمة شريكة فاعلة", labelEn: "Partner organizations" },
    { id: "field_responders", value: n("field_responders"), icon: "Network", labelAr: "مستجيب ميداني نشط", labelEn: "Active field responders" },
    { id: "medical_referrals", value: n("medical_referrals"), icon: "HeartPulse", labelAr: "إحالة طبية", labelEn: "Medical referrals" },
  ];

  return { generatedAt: new Date().toISOString(), metrics };
}

router.get("/impact", publicLimiter, async (_req, res) => {
  try {
    const now = Date.now();
    if (impactCache && impactCache.expiresAt > now) {
      res.json({ ...impactCache.data, cached: true });
      return;
    }
    const data = await buildImpact();
    impactCache = { data, expiresAt: now + IMPACT_CACHE_TTL_MS };
    res.json({ ...data, cached: false });
  } catch (err) {
    logger.error({ err }, "[impact] failed");
    res.status(500).json({ error: "AggregationFailed", message: "Could not load impact stats." });
  }
});

// ── Impact by sector ───────────────────────────────────────────────────────
// Real "delivered impact per sector" from the verified outcome ledger. Every
// case_outcomes row is written in the same transaction that resolves a case and
// emits an 'outcome_verified' public-ledger event, so these figures are
// auditable — not marketing numbers. Grouped by delivered_category
// (food/water/medicine/blankets/hygiene/other = AID_CARGO_CATEGORIES).
type SectorStat = { sector: string; outcomes: number; needsMet: number; quantity: number; valueUsd: number };
type SectorResponse = { generatedAt: string; sectors: SectorStat[]; totals: { outcomes: number; needsMet: number; valueUsd: number } };

const SECTOR_CACHE_TTL_MS = 5 * 60 * 1000;
let sectorCache: { data: SectorResponse; expiresAt: number } | null = null;

async function buildImpactBySector(): Promise<SectorResponse> {
  const rows = await db.execute(sql`
    SELECT
      delivered_category AS sector,
      COUNT(*)::int AS outcomes,
      COUNT(*) FILTER (WHERE met_need)::int AS needs_met,
      COALESCE(SUM(quantity), 0)::bigint AS quantity,
      COALESCE(SUM(estimated_value_usd) FILTER (WHERE met_need), 0)::bigint AS value_usd
    FROM case_outcomes
    GROUP BY delivered_category
    ORDER BY value_usd DESC, outcomes DESC
  `);
  const sectors: SectorStat[] = rows.rows.map((raw) => {
    const x = raw as Record<string, string>;
    return {
      sector: x.sector ?? "other",
      outcomes: Number(x.outcomes ?? 0),
      needsMet: Number(x.needs_met ?? 0),
      quantity: Number(x.quantity ?? 0),
      valueUsd: Number(x.value_usd ?? 0),
    };
  });
  const totals = sectors.reduce(
    (a, s) => ({ outcomes: a.outcomes + s.outcomes, needsMet: a.needsMet + s.needsMet, valueUsd: a.valueUsd + s.valueUsd }),
    { outcomes: 0, needsMet: 0, valueUsd: 0 },
  );
  return { generatedAt: new Date().toISOString(), sectors, totals };
}

router.get("/impact-by-sector", publicLimiter, async (_req, res) => {
  try {
    const now = Date.now();
    if (sectorCache && sectorCache.expiresAt > now) {
      res.set("Cache-Control", "public, max-age=60");
      res.json({ ...sectorCache.data, cached: true });
      return;
    }
    const data = await buildImpactBySector();
    sectorCache = { data, expiresAt: now + SECTOR_CACHE_TTL_MS };
    res.set("Cache-Control", "public, max-age=60");
    res.json({ ...data, cached: false });
  } catch (err) {
    logger.error({ err }, "[impact-by-sector] failed");
    res.status(500).json({ error: "AggregationFailed", message: "Could not load sector impact." });
  }
});

export default router;
