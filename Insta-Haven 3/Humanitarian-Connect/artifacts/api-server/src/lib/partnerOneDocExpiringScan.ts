import crypto from "crypto";
import { db, usersTable, activityLogsTable } from "@workspace/db";
import { and, eq, isNotNull } from "drizzle-orm";
import { logger } from "./logger.js";
import { normalizeStoredDocuments } from "./verification-docs.js";
import { notifyAdminsOfPartnerOneDocExpiring } from "./notifications.js";

export const PARTNER_ONE_DOC_EXPIRING_ALERT_ACTION =
  "partner_one_doc_expiring_alert";
export const PARTNER_ONE_DOC_EXPIRING_SCAN_ACTION =
  "partner_one_doc_expiring_scan";

const DEFAULT_WARNING_DAYS = 30;
const RUN_INTERVAL_MS = 24 * 60 * 60 * 1000;
const STARTUP_DELAY_MS = 120_000;

export interface PartnerOneDocExpiringScanResult {
  ranAt: Date;
  scannedPartners: number;
  alertsSent: number;
  alertsSkippedAlreadyNotified: number;
  warningDays: number;
}

interface RunOptions {
  warningDays?: number;
  // Optional fixed "now" — primarily used by tests to deterministically
  // place a doc inside or outside the warning window.
  now?: Date;
}

interface AlertMetadata {
  partnerId: string;
  url: string;
  expiresAt: string;
}

/**
 * Returns whole-day delta between `target` and `now`. Both inputs are
 * truncated to UTC midnight so a doc expiring "today" reports 0 instead
 * of a fractional value that depends on time-of-day.
 */
function daysBetweenUtc(now: Date, target: Date): number {
  const a = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const b = Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate(),
  );
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

/**
 * Idempotency: did we already record an alert for this exact
 * (partnerId, docUrl, expiresAt) triple? If the partner refreshes the
 * doc (different URL) or pushes its expiry date forward, the metadata
 * triple changes and a fresh alert can fire — which is exactly the
 * behavior reviewers want.
 */
async function hasExistingAlert(meta: AlertMetadata): Promise<boolean> {
  const rows = await db
    .select({ metadata: activityLogsTable.metadata })
    .from(activityLogsTable)
    .where(eq(activityLogsTable.action, PARTNER_ONE_DOC_EXPIRING_ALERT_ACTION));
  for (const row of rows) {
    if (!row.metadata) continue;
    try {
      const parsed = JSON.parse(row.metadata) as Partial<AlertMetadata>;
      if (
        parsed?.partnerId === meta.partnerId &&
        parsed?.url === meta.url &&
        parsed?.expiresAt === meta.expiresAt
      ) {
        return true;
      }
    } catch {
      // ignore malformed metadata rows
    }
  }
  return false;
}

export async function runPartnerOneDocExpiringScan(
  options: RunOptions = {},
): Promise<PartnerOneDocExpiringScanResult> {
  const warningDays = options.warningDays ?? DEFAULT_WARNING_DAYS;
  if (!Number.isFinite(warningDays) || warningDays < 0) {
    throw new Error("warningDays must be a non-negative finite number");
  }
  const ranAt = options.now ?? new Date();

  // Approved partners with at least one stored verification doc. The
  // JSON column is filtered in JS — there are tens of approved partners
  // at most so a row scan is cheap and avoids JSONB-flavored SQL that
  // doesn't translate to SQLite (used by some test environments).
  const candidates = await db
    .select({
      id: usersTable.id,
      name: usersTable.name,
      email: usersTable.email,
      organizationName: usersTable.organizationName,
      verificationDocuments: usersTable.verificationDocuments,
    })
    .from(usersTable)
    .where(
      and(
        eq(usersTable.verificationStatus, "approved"),
        eq(usersTable.isActive, true),
        isNotNull(usersTable.verificationDocuments),
      ),
    );

  let alertsSent = 0;
  let alertsSkippedAlreadyNotified = 0;
  let scannedPartners = 0;

  for (const candidate of candidates) {
    const docs = normalizeStoredDocuments(candidate.verificationDocuments);
    if (docs.length !== 1) continue;
    scannedPartners += 1;
    const doc = docs[0]!;
    const rawExpiry = doc.expiresAt;
    if (!rawExpiry) continue;
    const expiry = new Date(rawExpiry);
    if (Number.isNaN(expiry.getTime())) continue;
    const days = daysBetweenUtc(ranAt, expiry);
    // Fire when the doc is expiring within the warning window OR
    // already past expiry. Crucially we do not retry forever for very
    // old expiries — the idempotency check below makes sure each
    // (partner, doc, expiry) gets at most one alert anyway.
    if (days > warningDays) continue;

    const expiresAtIso = expiry.toISOString();
    const meta: AlertMetadata = {
      partnerId: candidate.id,
      url: doc.url,
      expiresAt: expiresAtIso,
    };

    if (await hasExistingAlert(meta)) {
      alertsSkippedAlreadyNotified += 1;
      continue;
    }

    let recipientCount = 0;
    try {
      const result = await notifyAdminsOfPartnerOneDocExpiring({
        partnerId: candidate.id,
        partnerName: candidate.name,
        partnerEmail: candidate.email,
        organizationName: candidate.organizationName,
        filename: doc.filename,
        expiresAt: expiresAtIso,
        daysUntilExpiry: days,
      });
      recipientCount = result.recipientCount;
    } catch (err) {
      logger.error(
        { err, partnerId: candidate.id },
        "[partner-one-doc-expiring] notifyAdmins call threw",
      );
      // Do NOT record an alert log if the dispatch itself blew up — a
      // future scan should retry. Per-recipient send failures are
      // logged inside notifyAdmins and are not propagated here.
      continue;
    }

    // If every admin who could receive this alert has the toggle off,
    // do not burn the (partnerId, url, expiresAt) idempotency key.
    // Otherwise an admin who later opts back in would never see this
    // alert because the activity log row would suppress future scans.
    if (recipientCount === 0) {
      continue;
    }

    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: PARTNER_ONE_DOC_EXPIRING_ALERT_ACTION,
      description:
        days < 0
          ? `Alerted admins: approved partner ${candidate.email} has only one verification document and it expired ${Math.abs(days)} day(s) ago.`
          : `Alerted admins: approved partner ${candidate.email} has only one verification document expiring in ${days} day(s).`,
      actorId: null,
      actorName: "system",
      metadata: JSON.stringify({
        ...meta,
        filename: doc.filename,
        daysUntilExpiry: days,
        warningDays,
        ranAt: ranAt.toISOString(),
      }),
      createdAt: ranAt,
    });
    alertsSent += 1;
  }

  try {
    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: PARTNER_ONE_DOC_EXPIRING_SCAN_ACTION,
      description: `Partner one-doc-expiring scan complete: alerted ${alertsSent}, skipped ${alertsSkippedAlreadyNotified} already-notified.`,
      actorId: null,
      actorName: "system",
      metadata: JSON.stringify({
        scannedPartners,
        alertsSent,
        alertsSkippedAlreadyNotified,
        warningDays,
        ranAt: ranAt.toISOString(),
      }),
      createdAt: ranAt,
    });
  } catch (err) {
    logger.error(
      { err },
      "[partner-one-doc-expiring] failed to write scan summary activity log",
    );
  }

  logger.info(
    {
      scannedPartners,
      alertsSent,
      alertsSkippedAlreadyNotified,
      warningDays,
    },
    "Partner one-doc-expiring scan complete",
  );

  return {
    ranAt,
    scannedPartners,
    alertsSent,
    alertsSkippedAlreadyNotified,
    warningDays,
  };
}

let started = false;

export function startPartnerOneDocExpiringSchedule(): void {
  if (started) return;
  started = true;

  const run = () => {
    runPartnerOneDocExpiringScan().catch((err) => {
      logger.error(
        { err },
        "Partner one-doc-expiring scan threw unexpectedly",
      );
    });
  };

  setTimeout(run, STARTUP_DELAY_MS);
  setInterval(run, RUN_INTERVAL_MS).unref();
}
