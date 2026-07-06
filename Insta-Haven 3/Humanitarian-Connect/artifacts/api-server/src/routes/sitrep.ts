import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { and, desc, eq, gte, isNotNull, ne, sql } from "drizzle-orm";
import {
  db,
  casesTable,
  martyrsTable,
  missingPersonsTable,
  medicalEvacuationsTable,
  serviceLocationsTable,
  caseEventsTable,
} from "@workspace/db";
import { logger } from "../lib/logger.js";
import {
  AiSitrepBriefingInvalidResponseError,
  AiSitrepBriefingUnavailableError,
  generateAiSitrepBriefing,
  hashBriefingInput,
  type AiSitrepBriefing,
  type SitrepBriefingInput,
} from "../lib/ai-sitrep-briefing.js";

const router = Router();

const sitrepLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

type GovCount = { gov: string; count: number };

type SitRep = {
  generatedAt: string;
  windowHours: number;
  cases: {
    newToday: number;
    inProgress: number;
    closedToday: number;
    byGovernorate: GovCount[];
  };
  martyrs: {
    totalVerified: number;
    addedToday: number;
    byGovernorate: GovCount[];
  };
  missing: {
    lookingFor: number;
    iAmHere: number;
    matchedToday: number;
  };
  medical: {
    criticalOpen: number;
    totalOpen: number;
    approvedToday: number;
    rejectedToday: number;
  };
  services: {
    totalActive: number;
    openNow: number;
    partialNow: number;
    closedNow: number;
    freshChecksLast24h: number;
  };
  activityLast24h: {
    totalEvents: number;
  };
};

const CLOSED_CASE_STATUSES = ["resolved", "rejected"] as const;
const IN_PROGRESS_CASE_STATUSES = [
  "new",
  "under_review",
  "verified",
  "assigned",
  "escalated",
] as const;

const OPEN_MEDEVAC_STATUSES = [
  "submitted",
  "reviewing",
  "awaiting_coord",
  "in_transit",
] as const;

async function buildSitRep(windowHours: number): Promise<SitRep> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowHours * 3600 * 1000);

  // Cases
  const [casesNewRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(casesTable)
    .where(gte(casesTable.createdAt, cutoff));

  const [casesInProgressRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(casesTable)
    .where(sql`${casesTable.status} IN ('new','under_review','verified','assigned','escalated')`);

  const [casesClosedRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(casesTable)
    .where(
      and(
        sql`${casesTable.status} IN ('resolved','rejected')`,
        gte(casesTable.updatedAt, cutoff),
      ),
    );

  const casesByGov = await db
    .select({
      gov: casesTable.governorate,
      c: sql<number>`count(*)::int`,
    })
    .from(casesTable)
    .where(gte(casesTable.createdAt, cutoff))
    .groupBy(casesTable.governorate)
    // k-anonymity: suppress cells < 5 (parity with public-stats / decision-map)
    // so a 1-of-N recent-case count can't re-identify a beneficiary by location.
    .having(sql`count(*) >= 5`)
    .orderBy(desc(sql`count(*)`));

  // Martyrs
  const [martyrsTotalRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(martyrsTable)
    .where(isNotNull(martyrsTable.verifiedAt));

  const [martyrsAddedRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(martyrsTable)
    .where(and(isNotNull(martyrsTable.verifiedAt), gte(martyrsTable.verifiedAt, cutoff)));

  const martyrsByGov = await db
    .select({
      gov: martyrsTable.governorate,
      c: sql<number>`count(*)::int`,
    })
    .from(martyrsTable)
    .where(isNotNull(martyrsTable.verifiedAt))
    .groupBy(martyrsTable.governorate)
    .orderBy(desc(sql`count(*)`));

  // Missing persons
  const [lookingForRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(missingPersonsTable)
    .where(
      and(
        eq(missingPersonsTable.entryType, "looking_for"),
        eq(missingPersonsTable.status, "open"),
      ),
    );

  const [iAmHereRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(missingPersonsTable)
    .where(
      and(
        eq(missingPersonsTable.entryType, "i_am_here"),
        eq(missingPersonsTable.status, "open"),
      ),
    );

  const [matchedTodayRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(missingPersonsTable)
    .where(
      and(
        eq(missingPersonsTable.status, "matched"),
        gte(missingPersonsTable.updatedAt, cutoff),
      ),
    );

  // Medical evacuations
  const [criticalOpenRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(medicalEvacuationsTable)
    .where(
      and(
        eq(medicalEvacuationsTable.urgencyLevel, "critical"),
        sql`${medicalEvacuationsTable.status} IN ('submitted','reviewing','awaiting_coord','in_transit')`,
      ),
    );

  const [totalOpenRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(medicalEvacuationsTable)
    .where(
      sql`${medicalEvacuationsTable.status} IN ('submitted','reviewing','awaiting_coord','in_transit')`,
    );

  const [approvedTodayRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(medicalEvacuationsTable)
    .where(
      and(
        eq(medicalEvacuationsTable.status, "completed"),
        gte(medicalEvacuationsTable.updatedAt, cutoff),
      ),
    );

  const [rejectedTodayRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(medicalEvacuationsTable)
    .where(
      and(
        eq(medicalEvacuationsTable.status, "declined"),
        gte(medicalEvacuationsTable.updatedAt, cutoff),
      ),
    );

  // Services
  const servicesByStatus = await db
    .select({
      status: serviceLocationsTable.status,
      c: sql<number>`count(*)::int`,
    })
    .from(serviceLocationsTable)
    .groupBy(serviceLocationsTable.status);

  let openNow = 0;
  let partialNow = 0;
  let closedNow = 0;
  for (const r of servicesByStatus) {
    const n = Number(r.c);
    if (r.status === "open") openNow += n;
    else if (r.status === "partial") partialNow += n;
    else if (r.status === "closed") closedNow += n;
  }
  const totalActive = openNow + partialNow;

  const [freshChecksRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(serviceLocationsTable)
    .where(
      and(
        isNotNull(serviceLocationsTable.lastVerifiedAt),
        gte(serviceLocationsTable.lastVerifiedAt, cutoff),
      ),
    );

  // Activity
  const [activityRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(caseEventsTable)
    .where(gte(caseEventsTable.createdAt, cutoff));

  return {
    generatedAt: now.toISOString(),
    windowHours,
    cases: {
      newToday: Number(casesNewRow?.c ?? 0),
      inProgress: Number(casesInProgressRow?.c ?? 0),
      closedToday: Number(casesClosedRow?.c ?? 0),
      byGovernorate: casesByGov.map((r) => ({ gov: r.gov, count: Number(r.c) })),
    },
    martyrs: {
      totalVerified: Number(martyrsTotalRow?.c ?? 0),
      addedToday: Number(martyrsAddedRow?.c ?? 0),
      byGovernorate: martyrsByGov.map((r) => ({ gov: r.gov, count: Number(r.c) })),
    },
    missing: {
      lookingFor: Number(lookingForRow?.c ?? 0),
      iAmHere: Number(iAmHereRow?.c ?? 0),
      matchedToday: Number(matchedTodayRow?.c ?? 0),
    },
    medical: {
      criticalOpen: Number(criticalOpenRow?.c ?? 0),
      totalOpen: Number(totalOpenRow?.c ?? 0),
      approvedToday: Number(approvedTodayRow?.c ?? 0),
      rejectedToday: Number(rejectedTodayRow?.c ?? 0),
    },
    services: {
      totalActive,
      openNow,
      partialNow,
      closedNow,
      freshChecksLast24h: Number(freshChecksRow?.c ?? 0),
    },
    activityLast24h: {
      totalEvents: Number(activityRow?.c ?? 0),
    },
  };
}

async function handle(res: Response, windowHours: number): Promise<void> {
  try {
    const data = await buildSitRep(windowHours);
    res.set("Cache-Control", "public, max-age=30");
    res.json(data);
  } catch (err) {
    logger.error({ err }, "sitrep_build_failed");
    res.status(500).json({ error: "InternalError", message: "Failed to build situation report." });
  }
}

router.get("/today", sitrepLimiter, async (_req: Request, res: Response) => {
  await handle(res, 24);
});

router.get("/window", sitrepLimiter, async (req: Request, res: Response) => {
  const raw = Number.parseInt(String(req.query.hours ?? "24"), 10);
  const hours = Number.isFinite(raw) ? Math.min(168, Math.max(1, raw)) : 24;
  await handle(res, hours);
});

router.get("/embed.json", sitrepLimiter, async (_req: Request, res: Response) => {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET");
  await handle(res, 24);
});

router.options("/embed.json", (_req, res) => {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET");
  res.status(204).end();
});

// -------- AI-Assisted bilingual situation briefing --------
//
// Generated by Claude from the same numbers /today returns. We cache by a
// content hash of the rounded input so repeated callers in the same hour
// share a single model call. We also enforce per-process single-flight so a
// burst of cold requests doesn't dogpile the model. Tighter user-facing
// rate limit (10/min) than the raw stats endpoints (120/min) because every
// miss costs an LLM call.

type BriefingCacheEntry = {
  briefing: AiSitrepBriefing;
  model: string;
  generatedAt: number;
  dataHash: string;
  windowHours: number;
};

const BRIEFING_TTL_MS = 60 * 60 * 1000; // 1 hour
const briefingCache = new Map<string, BriefingCacheEntry>();
let briefingInflight: Map<string, Promise<BriefingCacheEntry>> = new Map();

const briefingLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

function topGov(items: GovCount[], n: number): GovCount[] {
  return items.slice(0, n).map((i) => ({ gov: i.gov || "—", count: i.count }));
}

async function buildBriefingInput(windowHours: number): Promise<SitrepBriefingInput> {
  const sit = await buildSitRep(windowHours);
  return {
    windowHours: sit.windowHours,
    cases: {
      newToday: sit.cases.newToday,
      inProgress: sit.cases.inProgress,
      closedToday: sit.cases.closedToday,
    },
    martyrs: {
      totalVerified: sit.martyrs.totalVerified,
      addedToday: sit.martyrs.addedToday,
    },
    missing: sit.missing,
    medical: sit.medical,
    services: sit.services,
    activityLast24h: sit.activityLast24h,
    topCaseGovernorates: topGov(sit.cases.byGovernorate, 5),
    topMartyrGovernorates: topGov(sit.martyrs.byGovernorate, 5),
  };
}

async function getOrCreateBriefing(windowHours: number): Promise<BriefingCacheEntry> {
  const input = await buildBriefingInput(windowHours);
  const dataHash = hashBriefingInput(input);
  const now = Date.now();

  const cached = briefingCache.get(dataHash);
  if (cached && now - cached.generatedAt < BRIEFING_TTL_MS) {
    return cached;
  }

  const inflight = briefingInflight.get(dataHash);
  if (inflight) return inflight;

  const promise = (async () => {
    const { briefing, model } = await generateAiSitrepBriefing(input);
    const entry: BriefingCacheEntry = {
      briefing,
      model,
      generatedAt: Date.now(),
      dataHash,
      windowHours,
    };
    briefingCache.set(dataHash, entry);
    // Keep the cache from growing unbounded — we only ever need the most
    // recent dozen distinct hashes (humanitarian numbers move slowly).
    if (briefingCache.size > 24) {
      const oldest = [...briefingCache.entries()].sort(
        (a, b) => a[1].generatedAt - b[1].generatedAt,
      )[0];
      if (oldest) briefingCache.delete(oldest[0]);
    }
    return entry;
  })();

  briefingInflight.set(dataHash, promise);
  try {
    return await promise;
  } finally {
    briefingInflight.delete(dataHash);
  }
}

router.get("/briefing", briefingLimiter, async (req: Request, res: Response) => {
  const raw = Number.parseInt(String(req.query.hours ?? "24"), 10);
  const hours = Number.isFinite(raw) ? Math.min(168, Math.max(1, raw)) : 24;
  try {
    const entry = await getOrCreateBriefing(hours);
    res.set("Cache-Control", "public, max-age=120");
    res.json({
      generatedAt: new Date(entry.generatedAt).toISOString(),
      windowHours: entry.windowHours,
      dataHash: entry.dataHash,
      model: entry.model,
      ...entry.briefing,
    });
  } catch (err) {
    if (err instanceof AiSitrepBriefingUnavailableError) {
      // Don't 500 — the page can still render the raw stats. Tell the client
      // gently so it can hide the AI card.
      res.status(503).json({
        error: "AiUnavailable",
        message: "AI briefing is not configured on this deployment.",
      });
      return;
    }
    if (err instanceof AiSitrepBriefingInvalidResponseError) {
      logger.warn({ err }, "sitrep_briefing_invalid_response");
      res.status(502).json({
        error: "AiInvalidResponse",
        message: "AI briefing produced an invalid response.",
      });
      return;
    }
    logger.error({ err }, "sitrep_briefing_failed");
    res.status(500).json({ error: "InternalError" });
  }
});

export default router;
