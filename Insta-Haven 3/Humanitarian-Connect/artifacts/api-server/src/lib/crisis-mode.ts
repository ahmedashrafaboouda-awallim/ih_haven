import { eq } from "drizzle-orm";
import { db, crisisEventsTable, type CrisisEvent } from "@workspace/db";

let cache: { events: CrisisEvent[]; expiresAt: number } | null = null;
let inflight: Promise<CrisisEvent[]> | null = null;
const TTL_MS = 30_000;

export async function getActiveCrises(): Promise<CrisisEvent[]> {
  const now = Date.now();
  if (cache && cache.expiresAt > now) return cache.events;
  // De-dupe concurrent fetches so a crisis spike doesn't stampede the DB.
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const events = await db
        .select()
        .from(crisisEventsTable)
        .where(eq(crisisEventsTable.isActive, true));
      cache = { events, expiresAt: Date.now() + TTL_MS };
      return events;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export function clearCrisisCache(): void {
  cache = null;
  inflight = null;
}

/**
 * Returns a multiplier applied to per-tier rate limits when at least one
 * crisis with severity >= 4 is active. The Trust Infrastructure Layer
 * promises that during major crises, partner orgs get higher API ceilings
 * so they can move data without throttling.
 */
export async function getCrisisRateMultiplier(): Promise<number> {
  const events = await getActiveCrises();
  const top = events.reduce((m, e) => Math.max(m, e.severity), 0);
  if (top >= 5) return 5;
  if (top >= 4) return 3;
  if (top >= 3) return 2;
  return 1;
}

/**
 * Returns a shorter verification window in days when crisis mode is on.
 * Normal: 14 days. Severity 4: 5 days. Severity 5: 2 days.
 */
export async function getVerificationWindowDays(): Promise<number> {
  const events = await getActiveCrises();
  const top = events.reduce((m, e) => Math.max(m, e.severity), 0);
  if (top >= 5) return 2;
  if (top >= 4) return 5;
  return 14;
}

export async function getCrisisModeSummary() {
  const events = await getActiveCrises();
  const top = events.reduce((m, e) => Math.max(m, e.severity), 0);
  return {
    isActive: events.length > 0,
    activeCount: events.length,
    topSeverity: top,
    rateMultiplier: top >= 5 ? 5 : top >= 4 ? 3 : top >= 3 ? 2 : 1,
    verificationWindowDays: top >= 5 ? 2 : top >= 4 ? 5 : 14,
    events: events.map((e) => ({
      slug: e.slug,
      kind: e.kind,
      regionAr: e.regionAr,
      regionEn: e.regionEn,
      headlineAr: e.headlineAr,
      headlineEn: e.headlineEn,
      severity: e.severity,
      startedAt: e.startedAt,
    })),
  };
}
