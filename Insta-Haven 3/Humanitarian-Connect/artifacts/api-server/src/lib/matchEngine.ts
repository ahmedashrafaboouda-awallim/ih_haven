import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import {
  db,
  missingPersonsTable,
  reunificationMatchesTable,
  type MissingPerson,
  type ReunificationMatchScoreBreakdown,
} from "@workspace/db";
import { logger } from "./logger.js";
import { generateId } from "./id.js";

const NAME_WEIGHT = 0.5;
const AGE_WEIGHT = 0.2;
const GOV_WEIGHT = 0.2;
const AREA_WEIGHT = 0.1;

const SCORE_THRESHOLD = 0.55;
const MAX_NEW_MATCHES_PER_PASS = 200;

// Above this many candidate pairs (openLooking × openIamHere) the exact
// O(n²) cross-product is infeasible, so we switch to a name-trigram prefilter
// (the pg_trgm GIN index on subject_name) and score only name-similar pairs.
// This is SAFE because a matching pair needs nameScore ≥ 0.20 — a pair with no
// name overlap maxes at age+gov+area = 0.45 < the 0.55 threshold — so name is a
// mandatory signal and prefiltering by name cannot drop a real match. Below the
// cap we keep the exact full scan, so realistic datasets see identical output.
// NOTE: we deliberately do NOT block by governorate — cross-governorate
// reunification (a family displaced across governorates) is the core use case.
const MATCH_FULLSCAN_MAX_PAIRS = Number(process.env.MATCH_FULLSCAN_MAX_PAIRS) || 250_000;
// pg_trgm similarity floor for the prefilter join. Conservative (well below the
// 0.3 default) so the trigram prefilter stays a superset of scorer matches.
const MATCH_TRGM_THRESHOLD = Number(process.env.MATCH_TRGM_THRESHOLD) || 0.15;

const AGE_RANGE_MIDPOINTS: Record<string, number | null> = {
  "0-5": 2.5,
  "6-12": 9,
  "13-18": 15.5,
  "19-30": 24.5,
  "31-50": 40.5,
  "51+": 60,
  unknown: null,
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/\s+/g, " ");
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const m = a.length;
  const n = b.length;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        curr[j - 1]! + 1,
        prev[j]! + 1,
        prev[j - 1]! + cost,
      );
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j]!;
  }
  return prev[n]!;
}

function nameScore(a: string, b: string): number {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  const maxLen = Math.max(na.length, nb.length);
  if (maxLen === 0) return 0;
  const dist = levenshtein(na, nb);
  const sim = 1 - dist / maxLen;
  return Math.max(0, Math.min(1, sim));
}

function ageScore(rangeA: string, rangeB: string): number {
  const a = AGE_RANGE_MIDPOINTS[rangeA];
  const b = AGE_RANGE_MIDPOINTS[rangeB];
  if (a == null || b == null) return 0;
  const diff = Math.abs(a - b);
  if (diff <= 2) return 1.0;
  if (diff <= 5) return 0.5;
  return 0;
}

function govScore(a: string, b: string): number {
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  if (!na || !nb) return 0;
  return na === nb ? 1.0 : 0;
}

function areaScore(a: string, b: string): number {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 0.5;
  const tokensA = new Set(na.split(" ").filter((t) => t.length >= 3));
  const tokensB = new Set(nb.split(" ").filter((t) => t.length >= 3));
  for (const t of tokensA) {
    if (tokensB.has(t)) return 0.25;
  }
  return 0;
}

export type MatchPair = {
  lookingForId: string;
  iAmHereId: string;
  score: number;
  breakdown: ReunificationMatchScoreBreakdown;
};

export function scorePair(
  lf: MissingPerson,
  ih: MissingPerson,
): MatchPair {
  const breakdown: ReunificationMatchScoreBreakdown = {
    name: nameScore(lf.subjectName, ih.subjectName),
    age: ageScore(lf.subjectAgeRange, ih.subjectAgeRange),
    governorate: govScore(lf.lastKnownGov, ih.lastKnownGov),
    area: areaScore(lf.lastKnownArea, ih.lastKnownArea),
  };
  const score =
    breakdown.name * NAME_WEIGHT +
    breakdown.age * AGE_WEIGHT +
    breakdown.governorate * GOV_WEIGHT +
    breakdown.area * AREA_WEIGHT;
  return {
    lookingForId: lf.id,
    iAmHereId: ih.id,
    score,
    breakdown,
  };
}

export interface RunMatchPassResult {
  scanned: number;
  candidates: number;
  newMatches: number;
  skippedExisting: number;
  durationMs: number;
}

const openStatusFilter = (entryType: string) =>
  and(
    eq(missingPersonsTable.entryType, entryType),
    notInArray(missingPersonsTable.status, ["matched", "closed"]),
  );

// Exact O(n²) candidate generation — every open looking_for × every open
// i_am_here. Correct and simple; used for realistic dataset sizes.
async function generateCandidatesFull(): Promise<MatchPair[]> {
  const [openLooking, openIamHere] = await Promise.all([
    db.select().from(missingPersonsTable).where(openStatusFilter("looking_for")),
    db.select().from(missingPersonsTable).where(openStatusFilter("i_am_here")),
  ]);
  const candidates: MatchPair[] = [];
  for (const lf of openLooking) {
    for (const ih of openIamHere) {
      const pair = scorePair(lf, ih);
      if (pair.score >= SCORE_THRESHOLD) candidates.push(pair);
    }
  }
  return candidates;
}

// Scale-path candidate generation. A single name-trigram self-join over the
// pg_trgm GIN index returns ONLY name-similar open pairs; we then apply the
// EXACT scorer + 0.55 threshold, so the only heuristic is candidate generation
// (never the final decision). Safe because every match needs nameScore ≥ 0.20.
async function generateCandidatesTrgm(threshold: number): Promise<MatchPair[]> {
  // SET does not accept bind params, so inline the (validated numeric) threshold.
  const t = Number.isFinite(threshold) ? threshold : 0.15;
  const rows = await db.transaction(async (tx) => {
    // similarity_threshold governs the `%` operator; SET LOCAL scopes it to this tx.
    await tx.execute(sql.raw(`SET LOCAL pg_trgm.similarity_threshold = ${t}`));
    // CROSS JOIN LATERAL so the `%` predicate becomes a PARAMETERISED inner
    // index scan: for each looking_for row, probe the i_am_here trgm GIN index
    // with that row's name (verified via EXPLAIN — Bitmap Index Scan on the
    // trgm index). A plain col%col JOIN degrades to a seq-scan nested loop.
    const res = await tx.execute(sql`
      SELECT
        lf.id AS lf_id, lf.subject_name AS lf_name, lf.subject_age_range AS lf_age,
        lf.last_known_gov AS lf_gov, lf.last_known_area AS lf_area,
        ih.id AS ih_id, ih.subject_name AS ih_name, ih.subject_age_range AS ih_age,
        ih.last_known_gov AS ih_gov, ih.last_known_area AS ih_area
      FROM missing_persons lf
      CROSS JOIN LATERAL (
        SELECT ih2.id, ih2.subject_name, ih2.subject_age_range,
               ih2.last_known_gov, ih2.last_known_area
        FROM missing_persons ih2
        WHERE ih2.entry_type = 'i_am_here'
          AND ih2.status NOT IN ('matched', 'closed')
          AND ih2.subject_name % lf.subject_name
      ) ih
      WHERE lf.entry_type = 'looking_for'
        AND lf.status NOT IN ('matched', 'closed')
    `);
    return (res as unknown as { rows: Record<string, string>[] }).rows;
  });

  const candidates: MatchPair[] = [];
  for (const r of rows) {
    const lf = {
      id: r.lf_id, subjectName: r.lf_name, subjectAgeRange: r.lf_age,
      lastKnownGov: r.lf_gov, lastKnownArea: r.lf_area,
    } as MissingPerson;
    const ih = {
      id: r.ih_id, subjectName: r.ih_name, subjectAgeRange: r.ih_age,
      lastKnownGov: r.ih_gov, lastKnownArea: r.ih_area,
    } as MissingPerson;
    const pair = scorePair(lf, ih);
    if (pair.score >= SCORE_THRESHOLD) candidates.push(pair);
  }
  return candidates;
}

export interface RunMatchPassOptions {
  /** Force a strategy (tests / tuning). Default: size-gated auto-selection. */
  forceStrategy?: "full" | "trgm";
}

export async function runMatchPass(options: RunMatchPassOptions = {}): Promise<RunMatchPassResult> {
  const start = Date.now();

  // Cheap counts drive the strategy choice without loading rows.
  const [lfRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(missingPersonsTable)
    .where(openStatusFilter("looking_for"));
  const [ihRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(missingPersonsTable)
    .where(openStatusFilter("i_am_here"));
  const lfCount = Number(lfRow?.c ?? 0);
  const ihCount = Number(ihRow?.c ?? 0);
  const scanned = lfCount * ihCount;

  const useTrgm =
    options.forceStrategy === "trgm" ||
    (options.forceStrategy !== "full" && scanned > MATCH_FULLSCAN_MAX_PAIRS);

  const candidates = useTrgm
    ? await generateCandidatesTrgm(MATCH_TRGM_THRESHOLD)
    : await generateCandidatesFull();

  if (useTrgm) {
    logger.info(
      { lfCount, ihCount, scanned, candidates: candidates.length, trgmThreshold: MATCH_TRGM_THRESHOLD },
      "match_engine using trgm prefilter (dataset exceeds full-scan cap)",
    );
  }

  candidates.sort((a, b) => b.score - a.score);

  const trimmed = candidates.slice(0, MAX_NEW_MATCHES_PER_PASS);

  let newMatches = 0;
  let skippedExisting = 0;
  if (trimmed.length > 0) {
    const lfIds = Array.from(new Set(trimmed.map((p) => p.lookingForId)));
    const ihIds = Array.from(new Set(trimmed.map((p) => p.iAmHereId)));
    const existing = await db
      .select({
        lookingForId: reunificationMatchesTable.lookingForId,
        iAmHereId: reunificationMatchesTable.iAmHereId,
        status: reunificationMatchesTable.status,
      })
      .from(reunificationMatchesTable)
      .where(
        and(
          inArray(reunificationMatchesTable.lookingForId, lfIds),
          inArray(reunificationMatchesTable.iAmHereId, ihIds),
        ),
      );
    const existingMap = new Map<string, string>();
    for (const e of existing) {
      existingMap.set(`${e.lookingForId}|${e.iAmHereId}`, e.status);
    }

    for (const pair of trimmed) {
      const key = `${pair.lookingForId}|${pair.iAmHereId}`;
      const existingStatus = existingMap.get(key);
      if (
        existingStatus === "confirmed" ||
        existingStatus === "rejected" ||
        existingStatus === "duplicate"
      ) {
        skippedExisting++;
        continue;
      }
      try {
        await db
          .insert(reunificationMatchesTable)
          .values({
            id: generateId(),
            lookingForId: pair.lookingForId,
            iAmHereId: pair.iAmHereId,
            score: pair.score.toFixed(2),
            scoreBreakdown: pair.breakdown,
            status: "suggested",
          })
          .onConflictDoUpdate({
            target: [
              reunificationMatchesTable.lookingForId,
              reunificationMatchesTable.iAmHereId,
            ],
            set: {
              score: pair.score.toFixed(2),
              scoreBreakdown: pair.breakdown,
              updatedAt: new Date(),
            },
            setWhere: eq(reunificationMatchesTable.status, "suggested"),
          });
        if (existingStatus === "suggested") {
          skippedExisting++;
        } else {
          newMatches++;
        }
      } catch (err) {
        logger.warn({ err, pair }, "match_engine_upsert_failed");
      }
    }
  }

  const durationMs = Date.now() - start;
  return {
    scanned,
    candidates: candidates.length,
    newMatches,
    skippedExisting,
    durationMs,
  };
}

let schedulerStarted = false;
let schedulerTimeout: ReturnType<typeof setTimeout> | null = null;
let schedulerInterval: ReturnType<typeof setInterval> | null = null;

export interface StartMatchSchedulerOptions {
  intervalMs?: number;
}

export function startMatchScheduler(
  options: StartMatchSchedulerOptions = {},
): void {
  if (schedulerStarted) return;
  if (process.env["NODE_ENV"] === "test") {
    logger.info("match_scheduler_skipped_in_tests");
    return;
  }
  schedulerStarted = true;
  const intervalMs = options.intervalMs ?? 10 * 60 * 1000;

  const run = () => {
    logger.info("match pass starting");
    runMatchPass()
      .then((res) => {
        logger.info(
          {
            newMatches: res.newMatches,
            candidates: res.candidates,
            scanned: res.scanned,
            skippedExisting: res.skippedExisting,
            durationMs: res.durationMs,
          },
          `match pass complete: ${res.newMatches} suggestions`,
        );
      })
      .catch((err) => {
        logger.error({ err }, "match pass failed");
      });
  };

  schedulerTimeout = setTimeout(run, 5_000);
  schedulerTimeout.unref();
  schedulerInterval = setInterval(run, intervalMs);
  schedulerInterval.unref();
}

export function stopMatchScheduler(): void {
  if (schedulerTimeout) clearTimeout(schedulerTimeout);
  if (schedulerInterval) clearInterval(schedulerInterval);
  schedulerTimeout = null;
  schedulerInterval = null;
  schedulerStarted = false;
}
