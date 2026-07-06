import { Router, type IRouter, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { and, eq, gte, isNotNull, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  casesTable,
  incidentsTable,
  serviceLocationsTable,
  respondersTable,
} from "@workspace/db";
import { logger } from "../lib/logger.js";
import { withCache } from "../lib/cache.js";

const router: IRouter = Router();

// Public, read-only humanitarian decision surface.
// All endpoints below are PUBLIC but only return AGGREGATED data (counts and
// area-level grouping). No PII, no individual case ids, no submitter names,
// no precise per-person coordinates — only neighborhood / governorate level
// roll-ups.
const decisionMapLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(decisionMapLimiter);

// Aligned with the canonical CASE_STATUSES (lib/db/src/schema/cases.ts):
// new, under_review, verified, assigned, escalated, resolved, rejected.
// (Previously these listed non-existent statuses — pending/in_review/in_progress
// and closed/completed/delivered — and missed real ones [under_review, verified,
// escalated, rejected], so every active/resolved/stale/hotspot aggregate below
// was computed over the wrong set.)
const ACTIVE_STATUSES = ["new", "under_review", "verified", "assigned", "escalated"] as const;
const RESOLVED_STATUSES = ["resolved", "rejected"] as const;
const STALE_DAYS = 7;
const HOTSPOT_DAYS = 30;

// Canonical filter allowlists (mirror VALID_NEED_TYPES / VALID_URGENCY in
// lib/ai-triage.ts and the local copies in routes/voice-intake.ts — kept in
// sync). Used to drop attacker-controlled garbage from the public /summary
// filter params before they reach the cache key, so distinct junk values can't
// accumulate unbounded cache entries.
const VALID_NEED_TYPES = new Set<string>([
  "medical",
  "shelter",
  "water",
  "food",
  "disability_support",
  "baby_supplies",
  "cash",
  "hygiene",
  "other",
]);
const VALID_URGENCY = new Set<string>(["critical", "high", "medium", "low"]);

// Approximate centers for the 5 Gaza governorates (also defined in the
// frontend in artifacts/rahma-care/src/lib/gaza-geo.ts — kept in sync).
const GOV_CENTERS: Record<string, { lat: number; lng: number }> = {
  "North Gaza": { lat: 31.5469, lng: 34.4956 },
  "Gaza": { lat: 31.5017, lng: 34.4668 },
  "Gaza City": { lat: 31.5017, lng: 34.4668 },
  "Deir al-Balah": { lat: 31.4181, lng: 34.3517 },
  "Deir Al Balah": { lat: 31.4181, lng: 34.3517 },
  "Khan Yunis": { lat: 31.3469, lng: 34.3061 },
  "Rafah": { lat: 31.2867, lng: 34.2400 },
};

function centerForGovernorate(name: string | null | undefined): { lat: number; lng: number } | null {
  if (!name) return null;
  const direct = GOV_CENTERS[name];
  if (direct) return direct;
  const norm = name.trim().toLowerCase();
  for (const [key, val] of Object.entries(GOV_CENTERS)) {
    if (key.toLowerCase() === norm) return val;
  }
  return null;
}

function parseSince(since: unknown): Date | null {
  if (typeof since !== "string" || since === "all") return null;
  if (since === "24h") return new Date(Date.now() - 24 * 3600 * 1000);
  if (since === "7d") return new Date(Date.now() - 7 * 24 * 3600 * 1000);
  return null;
}

function parseList(v: unknown): string[] {
  if (typeof v !== "string" || !v.trim()) return [];
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

// Keep only values present in `allowed`, de-duplicated and sorted so that
// permutations/duplicates collapse to a single canonical cache key. Unknown
// (attacker-supplied) values are dropped before composing the key, bounding
// the number of distinct keys the summary cache can ever hold.
function normalizeAgainst(values: string[], allowed: Set<string>): string[] {
  const seen = new Set<string>();
  for (const v of values) {
    if (allowed.has(v)) seen.add(v);
  }
  return Array.from(seen).sort();
}

function parseNeedTypes(text: string | null | undefined): string[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// Build the active-status WHERE expression
function activeWhere() {
  return sql`${casesTable.status} = ANY(ARRAY[${sql.join(
    ACTIVE_STATUSES.map((s) => sql`${s}`),
    sql`, `,
  )}]::text[])`;
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

function computeGapScore(openCases: number, responders: number): number {
  const denom = Math.max(openCases, 1);
  return clamp01(Math.max(0, openCases - 2 * responders) / denom);
}

// Shared-cache memoization. These endpoints are public and read aggregated
// counts that don't need per-request freshness, so each builder's result is
// cached under a namespaced key for a short TTL via lib/cache — Redis when
// REDIS_URL is set (shared across ALL autoscaled instances, so the fleet no
// longer rebuilds independently), else a bounded per-process fallback with
// identical semantics. withCache dedups concurrent rebuilds per process. The
// Cache-Control header on each route remains the second (HTTP) layer.
const BUILDER_TTL_SEC = 60;

function memoizeBuilder<T>(name: string, builder: (key: string) => Promise<T>) {
  return (key: string): Promise<T> =>
    withCache<T>(`dm:${name}:${key}`, BUILDER_TTL_SEC, () => builder(key));
}

// -------------------- /summary --------------------
async function buildSummary(since: Date | null, types: string[], urgency: string[]) {
  const conds: ReturnType<typeof sql>[] = [activeWhere()];
  if (since) conds.push(sql`${casesTable.createdAt} >= ${since.toISOString()}`);
  if (urgency.length) {
    conds.push(
      sql`${casesTable.urgencyLevel} = ANY(ARRAY[${sql.join(
        urgency.map((u) => sql`${u}`),
        sql`, `,
      )}]::text[])`,
    );
  }
  if (types.length) {
    const ors = types.map((t) => sql`${casesTable.needTypes} LIKE ${"%" + JSON.stringify(t).slice(1, -1) + "%"}`);
    conds.push(sql`(${sql.join(ors, sql` OR `)})`);
  }

  // These 3 selects have no data dependency on one another, so run them in
  // parallel and do the JS post-processing once they all resolve (mirrors the
  // Promise.all fan-out in buildSnapshot below). Output/semantics are unchanged.
  const [caseRows, svcRows, respRows] = await Promise.all([
    db
      .select({ governorate: casesTable.governorate, c: sql<number>`count(*)::int` })
      .from(casesTable)
      .where(and(...conds))
      .groupBy(casesTable.governorate),
    db
      .select({ governorate: serviceLocationsTable.governorate, c: sql<number>`count(*)::int` })
      .from(serviceLocationsTable)
      .where(sql`${serviceLocationsTable.status} <> 'closed'`)
      .groupBy(serviceLocationsTable.governorate),
    // Responder coverage by governorate (parsed from JSON-text coverageAreas)
    db
      .select({
        id: respondersTable.id,
        coverageAreas: respondersTable.coverageAreas,
        isActive: respondersTable.isActive,
      })
      .from(respondersTable)
      .where(eq(respondersTable.isActive, true)),
  ]);

  const respByGov = new Map<string, number>();
  let totalActiveResponders = 0;
  for (const r of respRows) {
    if (!r.isActive) continue;
    totalActiveResponders++;
    const areas = parseNeedTypes(r.coverageAreas);
    const govs = new Set<string>();
    for (const a of areas) {
      // coverage entries may be governorate name or "gov / area"
      const gov = a.split("/")[0]?.trim();
      if (gov) govs.add(gov);
    }
    for (const g of govs) respByGov.set(g, (respByGov.get(g) ?? 0) + 1);
  }

  const caseByGov = new Map<string, number>();
  for (const r of caseRows) {
    if (r.governorate) caseByGov.set(String(r.governorate), Number(r.c ?? 0));
  }
  const svcByGov = new Map<string, number>();
  for (const r of svcRows) {
    if (r.governorate) svcByGov.set(String(r.governorate), Number(r.c ?? 0));
  }

  const allGovs = new Set<string>([
    ...caseByGov.keys(),
    ...svcByGov.keys(),
    ...respByGov.keys(),
    ...Object.keys(GOV_CENTERS),
  ]);

  const byGovernorate = Array.from(allGovs).map((governorate) => {
    const openCases = caseByGov.get(governorate) ?? 0;
    const services = svcByGov.get(governorate) ?? 0;
    const responders = respByGov.get(governorate) ?? 0;
    return {
      governorate,
      openCases,
      services,
      responders,
      gapScore: computeGapScore(openCases, responders),
    };
  });

  const totals = {
    openCases: Array.from(caseByGov.values()).reduce((a, b) => a + b, 0),
    services: Array.from(svcByGov.values()).reduce((a, b) => a + b, 0),
    responders: totalActiveResponders,
  };

  return { totals, byGovernorate };
}

const summaryCache = memoizeBuilder<Awaited<ReturnType<typeof buildSummary>>>("summary", (key) => {
  const { since, types, urgency } = JSON.parse(key) as {
    since: string; // stable window token: '24h' | '7d' | 'all'
    types: string[];
    urgency: string[];
  };
  // Resolve the window token at build time (on a cache miss) so a stable key
  // like '24h' is shared across requests within the TTL, instead of a
  // per-request resolved timestamp that never repeats.
  return buildSummary(parseSince(since), types, urgency);
});

router.get("/summary", async (req: Request, res: Response) => {
  try {
    // Key the cache on the STABLE window token ('24h'|'7d'|'all'), not a
    // per-request resolved timestamp — otherwise time-windowed queries never
    // share a cache entry. The builder resolves the token to a Date on a miss.
    const sinceToken =
      req.query.since === "24h" || req.query.since === "7d" ? req.query.since : "all";
    // Validate/normalize against the known allowlists BEFORE building the cache
    // key so unknown (attacker-controlled) values can't spawn unbounded cache
    // entries. Valid queries are unaffected; this also collapses duplicate /
    // reordered params to one canonical key.
    const types = normalizeAgainst(parseList(req.query.types), VALID_NEED_TYPES);
    const urgency = normalizeAgainst(parseList(req.query.urgency), VALID_URGENCY);
    const key = JSON.stringify({ since: sinceToken, types, urgency });
    const data = await summaryCache(key);
    res.set("Cache-Control", "public, max-age=60");
    res.json(data);
  } catch (err) {
    logger.error({ err }, "decision_map_summary_failed");
    res.status(500).json({ error: "InternalError", message: "Failed to build summary." });
  }
});

// -------------------- /cases (aggregated points, no PII) --------------------
router.get("/cases", async (req: Request, res: Response) => {
  try {
    const since = parseSince(req.query.since);
    const types = parseList(req.query.types);
    const urgency = parseList(req.query.urgency);
    const governorate = typeof req.query.governorate === "string" ? req.query.governorate : null;

    const conds: ReturnType<typeof sql>[] = [activeWhere()];
    if (since) conds.push(sql`${casesTable.createdAt} >= ${since.toISOString()}`);
    if (governorate) conds.push(sql`${casesTable.governorate} = ${governorate}`);
    if (urgency.length) {
      conds.push(
        sql`${casesTable.urgencyLevel} = ANY(ARRAY[${sql.join(
          urgency.map((u) => sql`${u}`),
          sql`, `,
        )}]::text[])`,
      );
    }
    if (types.length) {
      const ors = types.map((t) => sql`${casesTable.needTypes} LIKE ${"%" + JSON.stringify(t).slice(1, -1) + "%"}`);
      conds.push(sql`(${sql.join(ors, sql` OR `)})`);
    }

    // Group by governorate + area; never select identifying fields.
    const rows = await db
      .select({
        governorate: casesTable.governorate,
        area: casesTable.area,
        count: sql<number>`count(*)::int`,
        latestAt: sql<Date | null>`max(${casesTable.createdAt})`,
        // aggregate need types as a json array of all rows' need_types text
        needs: sql<string>`string_agg(${casesTable.needTypes}, '|')`,
      })
      .from(casesTable)
      .where(and(...conds))
      .groupBy(casesTable.governorate, casesTable.area)
      // k-anonymity: never expose a neighborhood cell with fewer than 5 cases
      // (parity with public-stats MIN_CELL_SIZE) — a count of 1 could
      // re-identify a specific family on this public map.
      .having(sql`count(*) >= 5`);

    const points = rows
      .filter((r) => r.governorate)
      .map((r) => {
        const center = centerForGovernorate(r.governorate);
        // tally need types
        const tally = new Map<string, number>();
        for (const chunk of (r.needs ?? "").split("|")) {
          for (const need of parseNeedTypes(chunk)) {
            tally.set(need, (tally.get(need) ?? 0) + 1);
          }
        }
        let topNeed: string | null = null;
        let topCount = -1;
        for (const [need, c] of tally) {
          if (c > topCount) {
            topCount = c;
            topNeed = need;
          }
        }
        return {
          neighborhood: r.area || null,
          governorate: String(r.governorate),
          lat: center?.lat ?? null,
          lng: center?.lng ?? null,
          count: Number(r.count ?? 0),
          topNeed,
          latestAt: r.latestAt ? new Date(r.latestAt).toISOString() : null,
        };
      })
      .filter((p) => p.lat !== null && p.lng !== null && p.count >= 5);

    res.set("Cache-Control", "public, max-age=60");
    res.json(points);
  } catch (err) {
    logger.error({ err }, "decision_map_cases_failed");
    res.status(500).json({ error: "InternalError", message: "Failed to load case points." });
  }
});

// -------------------- /services --------------------
router.get("/services", async (req: Request, res: Response) => {
  try {
    const governorate = typeof req.query.governorate === "string" ? req.query.governorate : null;
    const type = typeof req.query.type === "string" ? req.query.type : null;

    const conds: ReturnType<typeof sql>[] = [
      isNotNull(serviceLocationsTable.lat),
      isNotNull(serviceLocationsTable.lng),
      sql`${serviceLocationsTable.status} <> 'closed'`,
    ];
    if (governorate) conds.push(sql`${serviceLocationsTable.governorate} = ${governorate}`);
    if (type) conds.push(sql`${serviceLocationsTable.type} = ${type}`);

    const rows = await db
      .select({
        id: serviceLocationsTable.id,
        type: serviceLocationsTable.type,
        nameEn: serviceLocationsTable.nameEn,
        nameAr: serviceLocationsTable.nameAr,
        lat: serviceLocationsTable.lat,
        lng: serviceLocationsTable.lng,
        governorate: serviceLocationsTable.governorate,
        lastVerifiedAt: serviceLocationsTable.lastVerifiedAt,
      })
      .from(serviceLocationsTable)
      .where(and(...conds));

    const out = rows.map((r) => ({
      id: r.id,
      type: r.type,
      name: r.nameEn || r.nameAr,
      nameAr: r.nameAr,
      nameEn: r.nameEn,
      lat: r.lat,
      lng: r.lng,
      governorate: r.governorate,
      lastVerifiedAt: r.lastVerifiedAt ? new Date(r.lastVerifiedAt).toISOString() : null,
    }));

    res.set("Cache-Control", "public, max-age=120");
    res.json(out);
  } catch (err) {
    logger.error({ err }, "decision_map_services_failed");
    res.status(500).json({ error: "InternalError", message: "Failed to load services." });
  }
});

// -------------------- /coverage --------------------
async function buildCoverage() {
  const respRows = await db
    .select({
      coverageAreas: respondersTable.coverageAreas,
      isActive: respondersTable.isActive,
    })
    .from(respondersTable)
    .where(eq(respondersTable.isActive, true));

  const byGov = new Map<string, { active: number; areas: Set<string> }>();
  for (const r of respRows) {
    if (!r.isActive) continue;
    const areas = parseNeedTypes(r.coverageAreas);
    const seenGov = new Set<string>();
    for (const a of areas) {
      const parts = a.split("/").map((s) => s.trim());
      const gov = parts[0];
      const sub = parts[1] ?? "";
      if (!gov) continue;
      seenGov.add(gov);
      if (!byGov.has(gov)) byGov.set(gov, { active: 0, areas: new Set() });
      if (sub) byGov.get(gov)!.areas.add(sub);
    }
    for (const g of seenGov) {
      byGov.get(g)!.active += 1;
    }
  }

  return Array.from(byGov.entries()).map(([governorate, v]) => ({
    governorate,
    activeResponders: v.active,
    neighborhoodsCovered: v.areas.size,
  }));
}

const coverageCache = memoizeBuilder<Awaited<ReturnType<typeof buildCoverage>>>("coverage", () => buildCoverage());

router.get("/coverage", async (_req: Request, res: Response) => {
  try {
    const out = await coverageCache("");
    res.set("Cache-Control", "public, max-age=60");
    res.json(out);
  } catch (err) {
    logger.error({ err }, "decision_map_coverage_failed");
    res.status(500).json({ error: "InternalError", message: "Failed to load coverage." });
  }
});

// -------------------- /gaps --------------------
async function buildGaps() {
  // Open cases per gov + need-type tally
  const caseRows = await db
    .select({
      governorate: casesTable.governorate,
      needs: casesTable.needTypes,
    })
    .from(casesTable)
    .where(activeWhere());

  const needsByGov = new Map<string, Map<string, number>>();
  const openByGov = new Map<string, number>();
  for (const r of caseRows) {
    if (!r.governorate) continue;
    const gov = String(r.governorate);
    openByGov.set(gov, (openByGov.get(gov) ?? 0) + 1);
    if (!needsByGov.has(gov)) needsByGov.set(gov, new Map());
    const tally = needsByGov.get(gov)!;
    for (const n of parseNeedTypes(r.needs)) {
      tally.set(n, (tally.get(n) ?? 0) + 1);
    }
  }

  // Responder support types per gov
  const respRows = await db
    .select({
      coverageAreas: respondersTable.coverageAreas,
      supportTypes: respondersTable.supportTypes,
      isActive: respondersTable.isActive,
    })
    .from(respondersTable)
    .where(eq(respondersTable.isActive, true));

  const supportByGov = new Map<string, Set<string>>();
  const respCountByGov = new Map<string, number>();
  for (const r of respRows) {
    if (!r.isActive) continue;
    const govs = new Set<string>();
    for (const a of parseNeedTypes(r.coverageAreas)) {
      const g = a.split("/")[0]?.trim();
      if (g) govs.add(g);
    }
    const supports = parseNeedTypes(r.supportTypes);
    for (const g of govs) {
      respCountByGov.set(g, (respCountByGov.get(g) ?? 0) + 1);
      if (!supportByGov.has(g)) supportByGov.set(g, new Set());
      for (const s of supports) supportByGov.get(g)!.add(s);
    }
  }

  const allGovs = new Set<string>([
    ...needsByGov.keys(),
    ...openByGov.keys(),
    ...supportByGov.keys(),
    ...Object.keys(GOV_CENTERS),
  ]);

  const byGovernorate = Array.from(allGovs).map((governorate) => {
    const openCases = openByGov.get(governorate) ?? 0;
    const responders = respCountByGov.get(governorate) ?? 0;
    const gapScore = computeGapScore(openCases, responders);
    const supports = supportByGov.get(governorate) ?? new Set<string>();
    const needs = needsByGov.get(governorate) ?? new Map<string, number>();
    const missingNeedTypes = Array.from(needs.keys()).filter((n) => !supports.has(n));
    return { governorate, gapScore, missingNeedTypes };
  });

  return { byGovernorate };
}

const gapsCache = memoizeBuilder<Awaited<ReturnType<typeof buildGaps>>>("gaps", () => buildGaps());

router.get("/gaps", async (_req: Request, res: Response) => {
  try {
    const data = await gapsCache("");
    res.set("Cache-Control", "public, max-age=60");
    res.json(data);
  } catch (err) {
    logger.error({ err }, "decision_map_gaps_failed");
    res.status(500).json({ error: "InternalError", message: "Failed to load gaps." });
  }
});

// -------------------- /snapshot (legacy quadrant view, retained) --------------------
type Quadrant = { governorate: string; bucket: string; count: number };
type CoverageRow = {
  governorate: string;
  staleCount: number;
  totalActive: number;
  oldestDays: number;
};

async function buildSnapshot() {
  const now = new Date();
  const hotspotCutoff = new Date(now.getTime() - HOTSPOT_DAYS * 24 * 3600 * 1000);
  const staleCutoff = new Date(now.getTime() - STALE_DAYS * 24 * 3600 * 1000);

  // These 7 selects have no data dependency on one another, so run them in
  // parallel and do the JS post-processing once they all resolve (mirrors the
  // Promise.all fan-out in dashboard.ts). Output/semantics are unchanged.
  const [
    urgencyRows,
    sevRows,
    totalActiveRows,
    staleRows,
    [totalActive],
    [totalResolved30d],
    [totalIncidents30d],
  ] = await Promise.all([
    db
      .select({
        governorate: casesTable.governorate,
        urgency: casesTable.urgencyLevel,
        c: sql<number>`count(*)::int`,
      })
      .from(casesTable)
      .where(activeWhere())
      .groupBy(casesTable.governorate, casesTable.urgencyLevel),
    db
      .select({
        governorate: incidentsTable.governorate,
        severity: incidentsTable.severity,
        c: sql<number>`count(*)::int`,
      })
      .from(incidentsTable)
      .where(and(gte(incidentsTable.createdAt, hotspotCutoff), isNotNull(incidentsTable.governorate)))
      .groupBy(incidentsTable.governorate, incidentsTable.severity),
    db
      .select({ governorate: casesTable.governorate, c: sql<number>`count(*)::int` })
      .from(casesTable)
      .where(activeWhere())
      .groupBy(casesTable.governorate),
    db
      .select({
        governorate: casesTable.governorate,
        c: sql<number>`count(*)::int`,
        oldest: sql<Date | null>`min(${casesTable.createdAt})`,
      })
      .from(casesTable)
      .where(and(sql`${casesTable.createdAt} < ${staleCutoff.toISOString()}`, activeWhere()))
      .groupBy(casesTable.governorate),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(casesTable)
      .where(activeWhere()),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(casesTable)
      .where(
        and(
          gte(casesTable.updatedAt, hotspotCutoff),
          sql`${casesTable.status} = ANY(ARRAY[${sql.join(
            RESOLVED_STATUSES.map((s) => sql`${s}`),
            sql`, `,
          )}]::text[])`,
        ),
      ),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(incidentsTable)
      .where(gte(incidentsTable.createdAt, hotspotCutoff)),
  ]);

  const topNeeds: Quadrant[] = urgencyRows
    .filter((r) => r.governorate && r.urgency)
    .map((r) => ({
      governorate: String(r.governorate),
      bucket: String(r.urgency),
      count: Number(r.c ?? 0),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const hotspots: Quadrant[] = sevRows
    .filter((r) => r.governorate && r.severity)
    .map((r) => ({
      governorate: String(r.governorate),
      bucket: String(r.severity),
      count: Number(r.c ?? 0),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const totalByGov = new Map<string, number>();
  for (const r of totalActiveRows) {
    if (r.governorate) totalByGov.set(String(r.governorate), Number(r.c ?? 0));
  }
  const coverage: CoverageRow[] = staleRows
    .filter((r) => r.governorate)
    .map((r) => {
      const gov = String(r.governorate);
      const oldestDays = r.oldest
        ? Math.floor((now.getTime() - new Date(r.oldest).getTime()) / (24 * 3600 * 1000))
        : 0;
      return {
        governorate: gov,
        staleCount: Number(r.c ?? 0),
        totalActive: totalByGov.get(gov) ?? 0,
        oldestDays,
      };
    })
    .sort((a, b) => b.staleCount - a.staleCount)
    .slice(0, 10);

  return {
    generatedAt: new Date().toISOString(),
    windowDays: { hotspots: HOTSPOT_DAYS, stale: STALE_DAYS },
    totals: {
      activeCases: Number(totalActive?.c ?? 0),
      resolvedLast30d: Number(totalResolved30d?.c ?? 0),
      incidentsLast30d: Number(totalIncidents30d?.c ?? 0),
    },
    topNeeds,
    hotspots,
    coverage,
    notes: {
      ar: "هذه الأرقام تجميعات حية من الحالات والبلاغات. لا تتضمَّن أيَّ بيانات شخصية. الفجوة = حالة فعَّالة لم تُغلَق خلال ٧ أيام.",
      en: "Live counts aggregated from cases and incidents. No PII. A 'gap' is an active case still open after 7 days.",
    },
  };
}

const snapshotCache = memoizeBuilder<Awaited<ReturnType<typeof buildSnapshot>>>("snapshot", () => buildSnapshot());

router.get("/snapshot", async (_req: Request, res: Response) => {
  try {
    const data = await snapshotCache("");
    res.set("Cache-Control", "public, max-age=60");
    res.json(data);
  } catch (err) {
    logger.error({ err }, "decision_map_snapshot_failed");
    res.status(500).json({ error: "InternalError", message: "Failed to build decision map." });
  }
});

export default router;
