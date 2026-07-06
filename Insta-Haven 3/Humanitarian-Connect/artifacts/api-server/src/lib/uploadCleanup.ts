import crypto from "crypto";
import { db, usersTable, activityLogsTable } from "@workspace/db";
import {
  and,
  desc,
  eq,
  gte,
  isNull,
  lte,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { logger } from "./logger.js";
import {
  deleteObject,
  getPrivateObjectDir,
  listUploadObjects,
  parseObjectPath,
} from "./objectStorage.js";

const ABANDON_AGE_MS = 24 * 60 * 60 * 1000;
export const ABANDONED_UPLOAD_CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;

// Action used in activity_logs to record each cleanup run, so admins can
// review a rolling history (timestamp, source, rows removed) instead of just
// the most recent snapshot.
export const ABANDONED_UPLOAD_CLEANUP_ACTION = "abandoned_upload_cleanup";

// Action used in activity_logs to record each time an admin lands on an empty
// filtered view of the cleanup-runs widget. Recording these lets us tune the
// default filter window later by looking at which combinations show up empty
// most often.
export const ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION =
  "abandoned_upload_cleanup_empty_view";

// Number of run rows we keep in activity_logs for this action. Older entries
// are pruned automatically each time we record a new run so the table doesn't
// grow without bound.
const RECENT_RUNS_CAP = 50;

// Number of empty-view rows we keep in activity_logs. The 30-day digest only
// needs entries from the last month, so capping at 500 keeps the table small
// while still giving us a useful sample.
const EMPTY_VIEW_ROW_CAP = 500;

// Dedupe window for empty-view recording: the same actor hitting the same
// filter combo within this window is only counted once. Without this an
// occasional refetch (e.g. tab focus) would inflate the metric.
const EMPTY_VIEW_DEDUPE_MS = 60 * 60 * 1000;

function extractObjectIdentifiers(raw: string): string[] {
  const value = raw.trim();
  if (!value) return [];
  const ids = new Set<string>([value]);
  try {
    const url = new URL(value);
    ids.add(url.pathname);
    const segments = url.pathname.split("/").filter((s) => s.length > 0);
    if (segments.length > 0) ids.add(segments[segments.length - 1]!);
  } catch {
    const segments = value.split("/").filter((s) => s.length > 0);
    if (segments.length > 0) ids.add(segments[segments.length - 1]!);
  }
  return Array.from(ids);
}

async function collectReferencedObjectMarkers(): Promise<Set<string>> {
  const rows = await db
    .select({ verificationDocuments: usersTable.verificationDocuments })
    .from(usersTable);
  const referenced = new Set<string>();
  for (const row of rows) {
    const raw = row.verificationDocuments;
    if (!raw) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }
    if (!Array.isArray(parsed)) continue;
    for (const entry of parsed) {
      if (typeof entry !== "string") continue;
      for (const id of extractObjectIdentifiers(entry)) {
        referenced.add(id);
      }
    }
  }
  return referenced;
}

function isReferenced(objectName: string, referenced: Set<string>): boolean {
  if (referenced.has(objectName)) return true;
  if (referenced.has(`/${objectName}`)) return true;
  const tail = objectName.split("/").pop();
  if (tail && referenced.has(tail)) return true;
  for (const ref of referenced) {
    if (ref.length > 8 && objectName.includes(ref)) return true;
  }
  return false;
}

export interface CleanupResult {
  scanned: number;
  deleted: number;
  skippedRecent: number;
  skippedReferenced: number;
  errors: number;
  // Total bytes of objects this run actually deleted. Best-effort: contributes
  // only sizes the storage backend reported for the deleted objects, so this
  // is a lower bound rather than an exact figure when size is missing.
  bytesFreed: number;
}

export interface AbandonedUploadCleanupRunRecord {
  id: string;
  ranAt: Date;
  scanned: number;
  deleted: number;
  skippedRecent: number;
  skippedReferenced: number;
  errors: number;
  bytesFreed: number;
  source: "scheduled" | "manual";
  actorName: string | null;
}

// Window the dashboard banner uses to decide whether a recent failed cleanup
// run is "still relevant". Failures older than this drop off so admins
// aren't pestered about ancient incidents that have likely been triaged.
export const ABANDONED_UPLOAD_CLEANUP_FAILURE_NOTIFY_WINDOW_MS =
  7 * 24 * 60 * 60 * 1000;

async function recordCleanupRun(
  result: CleanupResult,
  actor: { id: string; name: string } | null,
): Promise<void> {
  const ranAt = new Date();
  const manual = actor !== null;
  try {
    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: ABANDONED_UPLOAD_CLEANUP_ACTION,
      description: manual
        ? `${actor!.name} ran the abandoned upload cleanup (deleted ${result.deleted} of ${result.scanned} scanned object${result.scanned === 1 ? "" : "s"})`
        : result.deleted === 0
          ? `Abandoned upload cleanup ran; no objects were deleted (scanned ${result.scanned}).`
          : `Abandoned upload cleanup removed ${result.deleted} of ${result.scanned} scanned object${result.scanned === 1 ? "" : "s"}.`,
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? "system",
      metadata: JSON.stringify({
        scanned: result.scanned,
        deleted: result.deleted,
        skippedRecent: result.skippedRecent,
        skippedReferenced: result.skippedReferenced,
        errors: result.errors,
        bytesFreed: result.bytesFreed,
        ranAt: ranAt.toISOString(),
        manual,
      }),
      createdAt: ranAt,
    });
  } catch (err) {
    logger.error({ err }, "Failed to record abandoned upload cleanup activity log");
    return;
  }
  // Prune older entries for this action beyond the cap. We compute the IDs to
  // keep first, then delete anything else with this action — this keeps the
  // history bounded without affecting unrelated activity log rows.
  try {
    const keep = await db
      .select({ id: activityLogsTable.id })
      .from(activityLogsTable)
      .where(eq(activityLogsTable.action, ABANDONED_UPLOAD_CLEANUP_ACTION))
      .orderBy(desc(activityLogsTable.createdAt))
      .limit(RECENT_RUNS_CAP);
    if (keep.length >= RECENT_RUNS_CAP) {
      await db
        .delete(activityLogsTable)
        .where(
          and(
            eq(activityLogsTable.action, ABANDONED_UPLOAD_CLEANUP_ACTION),
            notInArray(
              activityLogsTable.id,
              keep.map((r) => r.id),
            ),
          ),
        );
    }
  } catch (err) {
    logger.warn(
      { err },
      "Failed to prune older abandoned upload cleanup activity log entries",
    );
  }
}

function parseRunRow(row: {
  id: string;
  createdAt: Date;
  metadata: string | null;
  actorName: string | null;
}): AbandonedUploadCleanupRunRecord {
  let parsed: Record<string, unknown> = {};
  if (row.metadata) {
    try {
      const m: unknown = JSON.parse(row.metadata);
      if (m && typeof m === "object") parsed = m as Record<string, unknown>;
    } catch {
      // ignore malformed metadata
    }
  }
  const num = (k: string): number =>
    typeof parsed[k] === "number" ? (parsed[k] as number) : 0;
  const source: "scheduled" | "manual" =
    row.actorName && row.actorName !== "system" ? "manual" : "scheduled";
  return {
    id: row.id,
    ranAt: row.createdAt,
    scanned: num("scanned"),
    deleted: num("deleted"),
    skippedRecent: num("skippedRecent"),
    skippedReferenced: num("skippedReferenced"),
    errors: num("errors"),
    // Older runs predate this field and will report 0 reclaimed bytes; the
    // UI is responsible for hiding the value when it's 0 alongside a
    // non-zero deleted count to avoid implying nothing was reclaimed.
    bytesFreed: num("bytesFreed"),
    source,
    actorName: row.actorName,
  };
}

export type AbandonedUploadCleanupSourceFilter =
  | "scheduled"
  | "manual"
  | "all";

export interface AbandonedUploadCleanupFilters {
  source?: AbandonedUploadCleanupSourceFilter;
  startDate?: Date;
  endDate?: Date;
}

function buildAbandonedCleanupFilterConditions(
  filters: AbandonedUploadCleanupFilters | undefined,
): SQL[] {
  const conditions: SQL[] = [
    eq(activityLogsTable.action, ABANDONED_UPLOAD_CLEANUP_ACTION),
  ];
  if (filters?.source === "scheduled") {
    const scheduledCond = or(
      isNull(activityLogsTable.actorName),
      eq(activityLogsTable.actorName, "system"),
    );
    if (scheduledCond) conditions.push(scheduledCond);
  } else if (filters?.source === "manual") {
    conditions.push(ne(activityLogsTable.actorName, "system"));
    conditions.push(sql`${activityLogsTable.actorName} IS NOT NULL`);
  }
  if (filters?.startDate) {
    conditions.push(gte(activityLogsTable.createdAt, filters.startDate));
  }
  if (filters?.endDate) {
    conditions.push(lte(activityLogsTable.createdAt, filters.endDate));
  }
  return conditions;
}

export async function getRecentAbandonedUploadCleanups(
  limit = 10,
  offset = 0,
  filters?: AbandonedUploadCleanupFilters,
): Promise<AbandonedUploadCleanupRunRecord[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  const safeOffset = Math.max(0, Math.floor(offset));
  const conditions = buildAbandonedCleanupFilterConditions(filters);
  const rows = await db
    .select({
      id: activityLogsTable.id,
      createdAt: activityLogsTable.createdAt,
      metadata: activityLogsTable.metadata,
      actorName: activityLogsTable.actorName,
    })
    .from(activityLogsTable)
    .where(and(...conditions))
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(safeLimit)
    .offset(safeOffset);
  return rows.map(parseRunRow);
}

export async function getAbandonedUploadCleanupCount(
  filters?: AbandonedUploadCleanupFilters,
): Promise<number> {
  const conditions = buildAbandonedCleanupFilterConditions(filters);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(activityLogsTable)
    .where(and(...conditions));
  return row?.count ?? 0;
}

export async function getNearestAbandonedUploadCleanup(
  filters: Pick<AbandonedUploadCleanupFilters, "source"> = {},
): Promise<AbandonedUploadCleanupRunRecord | null> {
  const conditions = buildAbandonedCleanupFilterConditions({ source: filters.source });
  const [row] = await db
    .select({
      id: activityLogsTable.id,
      createdAt: activityLogsTable.createdAt,
      metadata: activityLogsTable.metadata,
      actorName: activityLogsTable.actorName,
    })
    .from(activityLogsTable)
    .where(and(...conditions))
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(1);
  if (!row) return null;
  return parseRunRow(row);
}

// Returns the most recent cleanup run within the past `windowMs` whose
// metadata reports `errors > 0`. Backs the dashboard banner that nudges
// admins when a recent run failed so they don't have to remember to open
// the Settings page to notice. Returns null if no failed runs are recent.
export async function getMostRecentFailedAbandonedUploadCleanup(
  windowMs: number = ABANDONED_UPLOAD_CLEANUP_FAILURE_NOTIFY_WINDOW_MS,
): Promise<AbandonedUploadCleanupRunRecord | null> {
  const since = new Date(Date.now() - Math.max(0, windowMs));
  // We can't filter the JSON metadata `errors` field server-side cheaply
  // without a tailored index, so we pull the recent rows (capped) and pick
  // the first failed one. The cap mirrors RECENT_RUNS_CAP which already
  // bounds total rows, so this stays small in practice.
  const rows = await db
    .select({
      id: activityLogsTable.id,
      createdAt: activityLogsTable.createdAt,
      metadata: activityLogsTable.metadata,
      actorName: activityLogsTable.actorName,
    })
    .from(activityLogsTable)
    .where(
      and(
        eq(activityLogsTable.action, ABANDONED_UPLOAD_CLEANUP_ACTION),
        gte(activityLogsTable.createdAt, since),
      ),
    )
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(RECENT_RUNS_CAP);
  for (const row of rows) {
    const parsed = parseRunRow(row);
    if (parsed.errors > 0) return parsed;
  }
  return null;
}

interface EmptyViewMetadata {
  source: AbandonedUploadCleanupSourceFilter;
  startDate: string | null;
  endDate: string | null;
  hasDateFilter: boolean;
  // Window length in whole days between startDate and endDate. Null when the
  // admin only set one bound (open-ended window) or no date filter at all.
  // Persisting this lets the digest bucket empty hits by window length later
  // even after legacy code was deployed without buckets.
  windowDays: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function computeWindowDays(
  startDate: Date | null,
  endDate: Date | null,
): number | null {
  if (!startDate || !endDate) return null;
  const diff = endDate.getTime() - startDate.getTime();
  if (!Number.isFinite(diff) || diff < 0) return null;
  // Round up so a partial day still counts as a day, and clamp to >=1 to
  // avoid zero-length windows when an admin picks the same start/end day.
  return Math.max(1, Math.ceil(diff / DAY_MS));
}

function buildEmptyViewMetadata(
  filters: AbandonedUploadCleanupFilters,
): EmptyViewMetadata {
  const source = filters.source ?? "all";
  const startDate = filters.startDate ? filters.startDate.toISOString() : null;
  const endDate = filters.endDate ? filters.endDate.toISOString() : null;
  return {
    source,
    startDate,
    endDate,
    hasDateFilter: Boolean(startDate || endDate),
    windowDays: computeWindowDays(
      filters.startDate ?? null,
      filters.endDate ?? null,
    ),
  };
}

export async function recordAbandonedUploadCleanupEmptyView(params: {
  actor: { id: string; name: string };
  filters: AbandonedUploadCleanupFilters;
}): Promise<void> {
  const meta = buildEmptyViewMetadata(params.filters);
  // Dedupe: skip if the same actor recorded the same combo recently.
  try {
    const cutoff = new Date(Date.now() - EMPTY_VIEW_DEDUPE_MS);
    const recent = await db
      .select({
        id: activityLogsTable.id,
        metadata: activityLogsTable.metadata,
      })
      .from(activityLogsTable)
      .where(
        and(
          eq(
            activityLogsTable.action,
            ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
          ),
          eq(activityLogsTable.actorId, params.actor.id),
          gte(activityLogsTable.createdAt, cutoff),
        ),
      )
      .orderBy(desc(activityLogsTable.createdAt))
      .limit(20);
    for (const r of recent) {
      const parsed = safeParseEmptyViewMetadata(r.metadata);
      if (
        parsed &&
        parsed.source === meta.source &&
        parsed.startDate === meta.startDate &&
        parsed.endDate === meta.endDate
      ) {
        return;
      }
    }
  } catch (err) {
    logger.warn(
      { err },
      "Failed to dedupe abandoned upload cleanup empty-view recording; proceeding to insert",
    );
  }
  const ranAt = new Date();
  try {
    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
      description: `${params.actor.name} viewed the abandoned upload cleanup widget with no matching runs (source=${meta.source}${meta.hasDateFilter ? ", date filter set" : ""})`,
      actorId: params.actor.id,
      actorName: params.actor.name,
      metadata: JSON.stringify(meta),
      createdAt: ranAt,
    });
  } catch (err) {
    logger.warn(
      { err },
      "Failed to record abandoned upload cleanup empty-view activity log",
    );
    return;
  }
  // Prune older entries beyond the cap.
  try {
    const keep = await db
      .select({ id: activityLogsTable.id })
      .from(activityLogsTable)
      .where(
        eq(
          activityLogsTable.action,
          ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
        ),
      )
      .orderBy(desc(activityLogsTable.createdAt))
      .limit(EMPTY_VIEW_ROW_CAP);
    if (keep.length >= EMPTY_VIEW_ROW_CAP) {
      await db
        .delete(activityLogsTable)
        .where(
          and(
            eq(
              activityLogsTable.action,
              ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
            ),
            notInArray(
              activityLogsTable.id,
              keep.map((r) => r.id),
            ),
          ),
        );
    }
  } catch (err) {
    logger.warn(
      { err },
      "Failed to prune older abandoned upload cleanup empty-view entries",
    );
  }
}

function safeParseEmptyViewMetadata(
  raw: string | null,
): EmptyViewMetadata | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Record<string, unknown>;
    const sourceRaw = obj.source;
    const source: AbandonedUploadCleanupSourceFilter =
      sourceRaw === "scheduled" || sourceRaw === "manual"
        ? sourceRaw
        : "all";
    const startDate =
      typeof obj.startDate === "string" ? obj.startDate : null;
    const endDate = typeof obj.endDate === "string" ? obj.endDate : null;
    // Prefer the persisted windowDays when present (newer entries) but fall
    // back to deriving it from startDate/endDate so legacy rows recorded
    // before this field existed still bucket correctly.
    let windowDays: number | null = null;
    if (typeof obj.windowDays === "number" && Number.isFinite(obj.windowDays)) {
      windowDays = Math.max(1, Math.floor(obj.windowDays));
    } else {
      const startParsed = startDate ? new Date(startDate) : null;
      const endParsed = endDate ? new Date(endDate) : null;
      windowDays = computeWindowDays(
        startParsed && !Number.isNaN(startParsed.getTime()) ? startParsed : null,
        endParsed && !Number.isNaN(endParsed.getTime()) ? endParsed : null,
      );
    }
    return {
      source,
      startDate,
      endDate,
      hasDateFilter: Boolean(startDate || endDate),
      windowDays,
    };
  } catch {
    return null;
  }
}

// Buckets surfaced to admins so they can spot whether short or wide windows
// most often produce empty views. Kept small on purpose so the digest stays
// scannable.
export type AbandonedUploadCleanupEmptyViewWindowBucket =
  | "none"
  | "open"
  | "le7"
  | "8to30"
  | "gt30";

function bucketForEmptyViewMetadata(
  meta: EmptyViewMetadata,
): AbandonedUploadCleanupEmptyViewWindowBucket {
  if (!meta.hasDateFilter) return "none";
  if (meta.windowDays == null) return "open";
  if (meta.windowDays <= 7) return "le7";
  if (meta.windowDays <= 30) return "8to30";
  return "gt30";
}

export interface AbandonedUploadCleanupEmptyViewSummaryEntry {
  source: AbandonedUploadCleanupSourceFilter;
  hasDateFilter: boolean;
  count: number;
}

export interface AbandonedUploadCleanupEmptyViewWindowBucketEntry {
  bucket: AbandonedUploadCleanupEmptyViewWindowBucket;
  count: number;
}

export interface AbandonedUploadCleanupEmptyViewDigest {
  windowDays: number;
  totalEmptyViews: number;
  combos: AbandonedUploadCleanupEmptyViewSummaryEntry[];
  windowBuckets: AbandonedUploadCleanupEmptyViewWindowBucketEntry[];
}

// Stable display order so the UI doesn't flap between renders when two
// buckets have the same count.
const WINDOW_BUCKET_ORDER: AbandonedUploadCleanupEmptyViewWindowBucket[] = [
  "le7",
  "8to30",
  "gt30",
  "open",
  "none",
];

export async function getAbandonedUploadCleanupEmptyViewDigest(
  windowDays = 30,
): Promise<AbandonedUploadCleanupEmptyViewDigest> {
  const safeDays = Math.max(1, Math.min(365, Math.floor(windowDays)));
  const cutoff = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({ metadata: activityLogsTable.metadata })
    .from(activityLogsTable)
    .where(
      and(
        eq(
          activityLogsTable.action,
          ABANDONED_UPLOAD_CLEANUP_EMPTY_VIEW_ACTION,
        ),
        gte(activityLogsTable.createdAt, cutoff),
      ),
    );
  const counts = new Map<string, AbandonedUploadCleanupEmptyViewSummaryEntry>();
  const bucketCounts = new Map<
    AbandonedUploadCleanupEmptyViewWindowBucket,
    number
  >();
  for (const r of rows) {
    const meta = safeParseEmptyViewMetadata(r.metadata) ?? {
      source: "all" as AbandonedUploadCleanupSourceFilter,
      startDate: null,
      endDate: null,
      hasDateFilter: false,
      windowDays: null,
    };
    const key = `${meta.source}|${meta.hasDateFilter ? "1" : "0"}`;
    const existing = counts.get(key);
    if (existing) {
      existing.count++;
    } else {
      counts.set(key, {
        source: meta.source,
        hasDateFilter: meta.hasDateFilter,
        count: 1,
      });
    }
    const bucket = bucketForEmptyViewMetadata(meta);
    bucketCounts.set(bucket, (bucketCounts.get(bucket) ?? 0) + 1);
  }
  const combos = Array.from(counts.values()).sort(
    (a, b) => b.count - a.count,
  );
  // Sort buckets by count desc, breaking ties using the canonical display
  // order so admins always see short → wide → open → none for equal counts.
  const windowBuckets: AbandonedUploadCleanupEmptyViewWindowBucketEntry[] =
    Array.from(bucketCounts.entries())
      .map(([bucket, count]) => ({ bucket, count }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return (
          WINDOW_BUCKET_ORDER.indexOf(a.bucket) -
          WINDOW_BUCKET_ORDER.indexOf(b.bucket)
        );
      });
  return {
    windowDays: safeDays,
    totalEmptyViews: rows.length,
    combos,
    windowBuckets,
  };
}

export async function runAbandonedUploadCleanup(
  options: { actor?: { id: string; name: string } | null } = {},
): Promise<CleanupResult | null> {
  const privateDir = getPrivateObjectDir();
  if (!privateDir) {
    logger.info("Abandoned upload cleanup skipped: PRIVATE_OBJECT_DIR not configured");
    return null;
  }

  const uploadsPrefix = `${privateDir}/uploads/`;
  let bucketName: string;
  try {
    ({ bucketName } = parseObjectPath(uploadsPrefix));
  } catch (err) {
    logger.warn({ err, uploadsPrefix }, "Abandoned upload cleanup skipped: invalid PRIVATE_OBJECT_DIR");
    return null;
  }

  const cutoff = Date.now() - ABANDON_AGE_MS;
  const result: CleanupResult = {
    scanned: 0,
    deleted: 0,
    skippedRecent: 0,
    skippedReferenced: 0,
    errors: 0,
    bytesFreed: 0,
  };

  let objects;
  try {
    objects = await listUploadObjects(uploadsPrefix);
  } catch (err) {
    logger.error({ err }, "Abandoned upload cleanup failed to list objects");
    return null;
  }

  result.scanned = objects.length;
  if (objects.length === 0) {
    logger.info("Abandoned upload cleanup: no objects under uploads/ prefix");
    await recordCleanupRun(result, options.actor ?? null);
    return result;
  }

  const referenced = await collectReferencedObjectMarkers();

  for (const obj of objects) {
    if (!obj.timeCreated || obj.timeCreated.getTime() > cutoff) {
      result.skippedRecent++;
      continue;
    }
    if (isReferenced(obj.name, referenced)) {
      result.skippedReferenced++;
      continue;
    }
    try {
      await deleteObject(bucketName, obj.name);
      result.deleted++;
      // Sum the size we saw at list-time. Doing it after a successful delete
      // (and only when the storage backend reported a numeric size) keeps
      // the total honest — partial failures don't inflate the figure.
      if (typeof obj.size === "number" && Number.isFinite(obj.size) && obj.size > 0) {
        result.bytesFreed += obj.size;
      }
    } catch (err) {
      result.errors++;
      logger.warn({ err, objectName: obj.name }, "Failed to delete abandoned upload");
    }
  }

  logger.info(
    {
      scanned: result.scanned,
      deleted: result.deleted,
      skippedRecent: result.skippedRecent,
      skippedReferenced: result.skippedReferenced,
      errors: result.errors,
      bytesFreed: result.bytesFreed,
    },
    `Abandoned upload cleanup complete: deleted ${result.deleted} of ${result.scanned} objects (${result.bytesFreed} bytes reclaimed)`,
  );
  await recordCleanupRun(result, options.actor ?? null);
  return result;
}

let started = false;

export function startAbandonedUploadCleanupSchedule(): void {
  if (started) return;
  started = true;

  const run = () => {
    runAbandonedUploadCleanup().catch((err) => {
      logger.error({ err }, "Abandoned upload cleanup threw unexpectedly");
    });
  };

  setTimeout(run, 30_000);
  setInterval(run, ABANDONED_UPLOAD_CLEANUP_INTERVAL_MS).unref();
}
