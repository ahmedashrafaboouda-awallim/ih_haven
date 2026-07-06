import crypto from "crypto";
import {
  db,
  activityLogsTable,
  appSettingsTable,
  partnerDocumentReviewAcksTable,
  APP_SETTINGS_SINGLETON_ID,
  DEFAULT_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
  MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
  MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
} from "@workspace/db";
import {
  and,
  desc,
  eq,
  gte,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { logger } from "./logger.js";
import { getAppSettings } from "./emailHistoryCleanup.js";

const RUN_INTERVAL_MS = 24 * 60 * 60 * 1000;

export const PARTNER_DOC_REVIEW_ACK_CLEANUP_ACTION =
  "partner_doc_review_ack_cleanup";
export {
  DEFAULT_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
  MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
  MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS,
};

export interface PartnerDocReviewAckCleanupResult {
  deleted: number;
  cutoff: Date;
  ranAt: Date;
  retentionDays: number;
}

interface RunOptions {
  retentionDays?: number;
  actor?: { id: string; name: string } | null;
}

function clampRetentionDays(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS;
  }
  const rounded = Math.floor(value);
  if (rounded < MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS) {
    return MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS;
  }
  if (rounded > MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS) {
    return MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS;
  }
  return rounded;
}

export async function getPartnerDocReviewAckRetentionDays(): Promise<number> {
  const settings = await getAppSettings();
  return clampRetentionDays(settings.partnerDocReviewAckRetentionDays);
}

export async function updatePartnerDocReviewAckRetentionDays(params: {
  days: number;
  actorId: string;
}): Promise<number> {
  const clamped = clampRetentionDays(params.days);
  // Make sure the singleton row exists before updating.
  await getAppSettings();
  const now = new Date();
  await db
    .update(appSettingsTable)
    .set({
      partnerDocReviewAckRetentionDays: clamped,
      updatedById: params.actorId,
      updatedAt: now,
    })
    .where(eq(appSettingsTable.id, APP_SETTINGS_SINGLETON_ID));
  return clamped;
}

export async function runPartnerDocReviewAckCleanup(
  options: RunOptions = {},
): Promise<PartnerDocReviewAckCleanupResult> {
  let requestedDays: number;
  if (options.retentionDays !== undefined) {
    requestedDays = options.retentionDays;
    if (
      !Number.isFinite(requestedDays) ||
      requestedDays < MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS
    ) {
      throw new Error(
        `retentionDays must be a positive integer >= ${MIN_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS}`,
      );
    }
    if (requestedDays > MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS) {
      throw new Error(
        `retentionDays must be <= ${MAX_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS}`,
      );
    }
  } else {
    requestedDays = await getPartnerDocReviewAckRetentionDays();
  }
  const days = Math.floor(requestedDays);
  const ranAt = new Date();
  const cutoff = new Date(ranAt.getTime() - days * 24 * 60 * 60 * 1000);

  let deletedRows: { id: string }[] = [];
  try {
    deletedRows = await db
      .delete(partnerDocumentReviewAcksTable)
      .where(lt(partnerDocumentReviewAcksTable.acknowledgedThrough, cutoff))
      .returning({ id: partnerDocumentReviewAcksTable.id });
  } catch (err) {
    logger.error(
      { err, cutoff, retentionDays: days },
      "Partner document review ack cleanup failed",
    );
    throw err;
  }

  const deleted = deletedRows.length;
  const actor = options.actor ?? null;
  const manual = actor !== null;

  logger.info(
    {
      deleted,
      cutoff: cutoff.toISOString(),
      retentionDays: days,
      manual,
    },
    `Partner document review ack cleanup complete: removed ${deleted} row(s) older than ${days} day(s)`,
  );

  try {
    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: PARTNER_DOC_REVIEW_ACK_CLEANUP_ACTION,
      description: manual
        ? `${actor!.name} ran the partner document review ack cleanup (deleted ${deleted} row${
            deleted === 1 ? "" : "s"
          } older than ${days} day${days === 1 ? "" : "s"})`
        : deleted === 0
          ? `Partner document review ack cleanup ran; no rows older than ${days} days were found.`
          : `Partner document review ack cleanup removed ${deleted} row(s) older than ${days} days.`,
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? "system",
      metadata: JSON.stringify({
        deleted,
        retentionDays: days,
        cutoff: cutoff.toISOString(),
        ranAt: ranAt.toISOString(),
        manual,
      }),
      createdAt: ranAt,
    });
  } catch (err) {
    logger.error(
      { err },
      "Failed to record partner document review ack cleanup activity log",
    );
  }

  return { deleted, cutoff, ranAt, retentionDays: days };
}

export interface PartnerDocReviewAckCleanupRunRecord {
  id: string;
  ranAt: Date;
  deleted: number;
  retentionDays: number;
  cutoff: string | null;
  source: "scheduled" | "manual";
  actorName: string | null;
}

export type PartnerDocReviewAckCleanupSourceFilter =
  | "scheduled"
  | "manual"
  | "all";

export interface PartnerDocReviewAckCleanupFilters {
  source?: PartnerDocReviewAckCleanupSourceFilter;
  startDate?: Date;
  endDate?: Date;
}

function buildPartnerDocReviewAckCleanupFilterConditions(
  filters: PartnerDocReviewAckCleanupFilters | undefined,
): SQL[] {
  const conditions: SQL[] = [
    eq(activityLogsTable.action, PARTNER_DOC_REVIEW_ACK_CLEANUP_ACTION),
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

function parsePartnerDocReviewAckCleanupRunRow(row: {
  id: string;
  createdAt: Date;
  metadata: string | null;
  actorName: string | null;
}): PartnerDocReviewAckCleanupRunRecord {
  let parsed: Record<string, unknown> = {};
  if (row.metadata) {
    try {
      const m: unknown = JSON.parse(row.metadata);
      if (m && typeof m === "object") parsed = m as Record<string, unknown>;
    } catch {
      // ignore malformed metadata
    }
  }
  const deleted = typeof parsed.deleted === "number" ? parsed.deleted : 0;
  const retentionDays =
    typeof parsed.retentionDays === "number"
      ? parsed.retentionDays
      : DEFAULT_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS;
  const cutoff = typeof parsed.cutoff === "string" ? parsed.cutoff : null;
  const source: "scheduled" | "manual" =
    row.actorName && row.actorName !== "system" ? "manual" : "scheduled";
  return {
    id: row.id,
    ranAt: row.createdAt,
    deleted,
    retentionDays,
    cutoff,
    source,
    actorName: row.actorName,
  };
}

export async function getRecentPartnerDocReviewAckCleanups(
  limit = 10,
  offset = 0,
  filters?: PartnerDocReviewAckCleanupFilters,
): Promise<PartnerDocReviewAckCleanupRunRecord[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  const safeOffset = Math.max(0, Math.floor(offset));
  const conditions = buildPartnerDocReviewAckCleanupFilterConditions(filters);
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
  return rows.map(parsePartnerDocReviewAckCleanupRunRow);
}

export async function getPartnerDocReviewAckCleanupCount(
  filters?: PartnerDocReviewAckCleanupFilters,
): Promise<number> {
  const conditions = buildPartnerDocReviewAckCleanupFilterConditions(filters);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(activityLogsTable)
    .where(and(...conditions));
  return row?.count ?? 0;
}

export async function getNearestPartnerDocReviewAckCleanup(
  filters: Pick<PartnerDocReviewAckCleanupFilters, "source"> = {},
): Promise<PartnerDocReviewAckCleanupRunRecord | null> {
  const conditions = buildPartnerDocReviewAckCleanupFilterConditions({
    source: filters.source,
  });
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
  return parsePartnerDocReviewAckCleanupRunRow(row);
}

export async function getLastPartnerDocReviewAckCleanup(): Promise<{
  ranAt: Date;
  deleted: number;
  cutoff: string | null;
  retentionDays: number;
} | null> {
  const [row] = await db
    .select({
      createdAt: activityLogsTable.createdAt,
      metadata: activityLogsTable.metadata,
    })
    .from(activityLogsTable)
    .where(eq(activityLogsTable.action, PARTNER_DOC_REVIEW_ACK_CLEANUP_ACTION))
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(1);
  if (!row) return null;
  let parsed: Record<string, unknown> = {};
  if (row.metadata) {
    try {
      const m: unknown = JSON.parse(row.metadata);
      if (m && typeof m === "object") parsed = m as Record<string, unknown>;
    } catch {
      // ignore malformed metadata
    }
  }
  const deleted = typeof parsed.deleted === "number" ? parsed.deleted : 0;
  const cutoff = typeof parsed.cutoff === "string" ? parsed.cutoff : null;
  const retentionDays =
    typeof parsed.retentionDays === "number"
      ? parsed.retentionDays
      : DEFAULT_PARTNER_DOC_REVIEW_ACK_RETENTION_DAYS;
  return { ranAt: row.createdAt, deleted, cutoff, retentionDays };
}

let started = false;

export function startPartnerDocReviewAckCleanupSchedule(): void {
  if (started) return;
  started = true;

  const run = () => {
    runPartnerDocReviewAckCleanup().catch((err) => {
      logger.error(
        { err },
        "Partner document review ack cleanup threw unexpectedly",
      );
    });
  };

  setTimeout(run, 90_000);
  setInterval(run, RUN_INTERVAL_MS).unref();
}
