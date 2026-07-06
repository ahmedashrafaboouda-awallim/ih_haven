import crypto from "crypto";
import { db, auditAlertDeliveriesTable, activityLogsTable } from "@workspace/db";
import { lt } from "drizzle-orm";
import { logger } from "./logger.js";

const RUN_INTERVAL_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_AUDIT_ALERT_DELIVERY_RETENTION_DAYS = 90;

export const AUDIT_ALERT_DELIVERY_CLEANUP_ACTION = "audit_alert_delivery_cleanup";

export function getAuditAlertDeliveryRetentionDays(): number {
  const envVal = process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"];
  if (envVal) {
    if (/^\d+$/.test(envVal.trim())) {
      const parsed = parseInt(envVal.trim(), 10);
      if (parsed > 0) return parsed;
    }
  }
  return DEFAULT_AUDIT_ALERT_DELIVERY_RETENTION_DAYS;
}

export interface AuditAlertDeliveryCleanupResult {
  deleted: number;
  cutoff: Date;
  retentionDays: number;
}

export async function runAuditAlertDeliveryCleanup(): Promise<AuditAlertDeliveryCleanupResult> {
  const retentionDays = getAuditAlertDeliveryRetentionDays();
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  const deletedRows = await db
    .delete(auditAlertDeliveriesTable)
    .where(lt(auditAlertDeliveriesTable.sentAt, cutoff))
    .returning({ id: auditAlertDeliveriesTable.id });

  const result: AuditAlertDeliveryCleanupResult = {
    deleted: deletedRows.length,
    cutoff,
    retentionDays,
  };

  logger.info(
    { retentionDays, deleted: result.deleted, cutoff },
    `Audit alert delivery cleanup complete: deleted ${result.deleted} rows older than ${retentionDays} days`,
  );

  try {
    await db.insert(activityLogsTable).values({
      id: crypto.randomUUID(),
      action: AUDIT_ALERT_DELIVERY_CLEANUP_ACTION,
      description:
        result.deleted === 0
          ? `Audit alert delivery cleanup ran; no rows older than ${retentionDays} days were found.`
          : `Audit alert delivery cleanup removed ${result.deleted} row(s) older than ${retentionDays} days.`,
      actorId: null,
      actorName: "system",
      metadata: JSON.stringify({
        deleted: result.deleted,
        retentionDays,
        cutoff: cutoff.toISOString(),
      }),
      createdAt: new Date(),
    });
  } catch (err) {
    logger.error(
      { err },
      "Failed to record audit alert delivery cleanup activity log",
    );
  }

  return result;
}

let started = false;

export function startAuditAlertDeliveryCleanupSchedule(): void {
  if (started) return;
  started = true;
  const run = () => {
    runAuditAlertDeliveryCleanup().catch((err) => {
      logger.error({ err }, "Audit alert delivery cleanup threw unexpectedly");
    });
  };
  setTimeout(run, 150_000);
  setInterval(run, RUN_INTERVAL_MS).unref();
}
