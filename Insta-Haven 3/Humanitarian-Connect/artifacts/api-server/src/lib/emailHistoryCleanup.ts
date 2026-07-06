import {
  db,
  emailDeliveriesTable,
  appSettingsTable,
  APP_SETTINGS_SINGLETON_ID,
  DEFAULT_EMAIL_HISTORY_RETENTION_DAYS,
  MIN_EMAIL_HISTORY_RETENTION_DAYS,
  MAX_EMAIL_HISTORY_RETENTION_DAYS,
  type AppSettings,
} from "@workspace/db";
import { eq, lt } from "drizzle-orm";
import { logger } from "./logger.js";

const RUN_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface EmailHistoryCleanupResult {
  retentionDays: number;
  deleted: number;
  cutoff: Date;
}

function clampRetentionDays(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_EMAIL_HISTORY_RETENTION_DAYS;
  const rounded = Math.floor(value);
  if (rounded < MIN_EMAIL_HISTORY_RETENTION_DAYS) return MIN_EMAIL_HISTORY_RETENTION_DAYS;
  if (rounded > MAX_EMAIL_HISTORY_RETENTION_DAYS) return MAX_EMAIL_HISTORY_RETENTION_DAYS;
  return rounded;
}

async function readOrCreateSettings(): Promise<AppSettings> {
  const [existing] = await db
    .select()
    .from(appSettingsTable)
    .where(eq(appSettingsTable.id, APP_SETTINGS_SINGLETON_ID))
    .limit(1);
  if (existing) return existing;
  const now = new Date();
  await db
    .insert(appSettingsTable)
    .values({
      id: APP_SETTINGS_SINGLETON_ID,
      emailHistoryRetentionDays: DEFAULT_EMAIL_HISTORY_RETENTION_DAYS,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing({ target: appSettingsTable.id });
  const [row] = await db
    .select()
    .from(appSettingsTable)
    .where(eq(appSettingsTable.id, APP_SETTINGS_SINGLETON_ID))
    .limit(1);
  return row!;
}

export async function getAppSettings(): Promise<AppSettings> {
  return readOrCreateSettings();
}

export async function getEmailHistoryRetentionDays(): Promise<number> {
  const settings = await readOrCreateSettings();
  return clampRetentionDays(settings.emailHistoryRetentionDays);
}

export async function updateEmailHistoryRetentionDays(params: {
  days: number;
  actorId: string;
}): Promise<AppSettings> {
  const clamped = clampRetentionDays(params.days);
  await readOrCreateSettings();
  const now = new Date();
  await db
    .update(appSettingsTable)
    .set({
      emailHistoryRetentionDays: clamped,
      updatedById: params.actorId,
      updatedAt: now,
    })
    .where(eq(appSettingsTable.id, APP_SETTINGS_SINGLETON_ID));
  const [row] = await db
    .select()
    .from(appSettingsTable)
    .where(eq(appSettingsTable.id, APP_SETTINGS_SINGLETON_ID))
    .limit(1);
  return row!;
}

export async function runEmailHistoryCleanup(): Promise<EmailHistoryCleanupResult> {
  await readOrCreateSettings();
  const retentionDays = await getEmailHistoryRetentionDays();
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const deleted = await db
    .delete(emailDeliveriesTable)
    .where(lt(emailDeliveriesTable.lastAttemptAt, cutoff))
    .returning({ id: emailDeliveriesTable.id });
  const result: EmailHistoryCleanupResult = {
    retentionDays,
    deleted: deleted.length,
    cutoff,
  };
  await db
    .update(appSettingsTable)
    .set({
      lastEmailHistoryCleanupAt: new Date(),
      lastEmailHistoryCleanupDeleted: result.deleted,
      lastEmailHistoryCleanupRetentionDays: retentionDays,
    })
    .where(eq(appSettingsTable.id, APP_SETTINGS_SINGLETON_ID));
  logger.info(
    { retentionDays, deleted: result.deleted, cutoff },
    `Email history cleanup complete: deleted ${result.deleted} rows older than ${retentionDays} days`,
  );
  return result;
}

let started = false;

export function startEmailHistoryCleanupSchedule(): void {
  if (started) return;
  started = true;
  const run = () => {
    runEmailHistoryCleanup().catch((err) => {
      logger.error({ err }, "Email history cleanup threw unexpectedly");
    });
  };
  setTimeout(run, 60_000);
  setInterval(run, RUN_INTERVAL_MS).unref();
}

export {
  DEFAULT_EMAIL_HISTORY_RETENTION_DAYS,
  MIN_EMAIL_HISTORY_RETENTION_DAYS,
  MAX_EMAIL_HISTORY_RETENTION_DAYS,
};
