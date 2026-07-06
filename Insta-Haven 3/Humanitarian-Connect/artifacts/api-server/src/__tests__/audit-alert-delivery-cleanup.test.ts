import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import {
  db,
  usersTable,
  auditAlertDeliveriesTable,
  activityLogsTable,
} from "@workspace/db";
import { inArray, eq } from "drizzle-orm";
import {
  runAuditAlertDeliveryCleanup,
  DEFAULT_AUDIT_ALERT_DELIVERY_RETENTION_DAYS,
  AUDIT_ALERT_DELIVERY_CLEANUP_ACTION,
  getAuditAlertDeliveryRetentionDays,
} from "../lib/auditAlertDeliveryCleanup.js";

// ---------------------------------------------------------------------------
// Integration tests for the audit_alert_deliveries cleanup job.
//
// Verifies that:
//   - runAuditAlertDeliveryCleanup() deletes rows whose sentAt is older than
//     the configured retention window and leaves newer rows untouched.
//   - It records an activity-log entry with the expected metadata.
//   - getAuditAlertDeliveryRetentionDays() returns the default constant when
//     the env var is absent, and parses the env var when present.
// ---------------------------------------------------------------------------

const TEST_TAG = `audit-alert-delivery-cleanup-${crypto.randomBytes(4).toString("hex")}`;
const createdDeliveryIds: string[] = [];
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createAdminUser(): Promise<{ id: string }> {
  const id = crypto.randomUUID();
  await db.insert(usersTable).values({
    id,
    email: makeEmail("admin"),
    name: "Audit Alert Delivery Cleanup Test Admin",
    role: "super_admin",
    isActive: true,
    mustChangePassword: false,
    passwordHash: "unused",
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    partnerType: null,
    verificationStatus: "approved",
    organizationName: null,
  });
  createdUserIds.push(id);
  return { id };
}

async function seedDelivery(params: {
  userId: string;
  sentAt: Date;
}): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(auditAlertDeliveriesTable).values({
    id,
    recipientUserId: params.userId,
    recipientEmail: makeEmail("recipient"),
    action: "user_created",
    subject: "Test audit alert",
    language: "en",
    sentAt: params.sentAt,
  });
  createdDeliveryIds.push(id);
  return id;
}

let adminId: string;

beforeAll(async () => {
  const admin = await createAdminUser();
  adminId = admin.id;
});

afterAll(async () => {
  if (createdDeliveryIds.length > 0) {
    await db
      .delete(auditAlertDeliveriesTable)
      .where(inArray(auditAlertDeliveriesTable.id, createdDeliveryIds));
  }
  await db
    .delete(activityLogsTable)
    .where(eq(activityLogsTable.action, AUDIT_ALERT_DELIVERY_CLEANUP_ACTION));
  if (createdUserIds.length > 0) {
    await db
      .delete(usersTable)
      .where(inArray(usersTable.id, createdUserIds));
  }
});

describe("getAuditAlertDeliveryRetentionDays()", () => {
  it("returns the default constant when the env var is absent", () => {
    const original = process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"];
    delete process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"];
    try {
      expect(getAuditAlertDeliveryRetentionDays()).toBe(
        DEFAULT_AUDIT_ALERT_DELIVERY_RETENTION_DAYS,
      );
    } finally {
      if (original !== undefined) {
        process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"] = original;
      }
    }
  });

  it("parses a valid env var override", () => {
    const original = process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"];
    process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"] = "30";
    try {
      expect(getAuditAlertDeliveryRetentionDays()).toBe(30);
    } finally {
      if (original !== undefined) {
        process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"] = original;
      } else {
        delete process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"];
      }
    }
  });

  it("falls back to the default when the env var is not a valid positive integer", () => {
    const original = process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"];
    process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"] = "not-a-number";
    try {
      expect(getAuditAlertDeliveryRetentionDays()).toBe(
        DEFAULT_AUDIT_ALERT_DELIVERY_RETENTION_DAYS,
      );
    } finally {
      if (original !== undefined) {
        process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"] = original;
      } else {
        delete process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"];
      }
    }
  });
});

describe("runAuditAlertDeliveryCleanup()", () => {
  let savedEnv: string | undefined;

  beforeAll(() => {
    savedEnv = process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"];
    delete process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"];
  });

  afterAll(() => {
    if (savedEnv !== undefined) {
      process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"] = savedEnv;
    } else {
      delete process.env["AUDIT_ALERT_DELIVERY_RETENTION_DAYS"];
    }
  });

  it("deletes rows older than the retention window and leaves newer rows", async () => {
    const retentionDays = DEFAULT_AUDIT_ALERT_DELIVERY_RETENTION_DAYS;
    const now = Date.now();

    const veryOldSentAt = new Date(now - 180 * 24 * 60 * 60 * 1000);
    const justOutsideSentAt = new Date(now - (retentionDays + 1) * 24 * 60 * 60 * 1000);
    const recentSentAt = new Date(now - 5 * 24 * 60 * 60 * 1000);

    const oldIdA = await seedDelivery({ userId: adminId, sentAt: veryOldSentAt });
    const oldIdB = await seedDelivery({ userId: adminId, sentAt: justOutsideSentAt });
    const recentId = await seedDelivery({ userId: adminId, sentAt: recentSentAt });

    const result = await runAuditAlertDeliveryCleanup();

    expect(result.deleted).toBeGreaterThanOrEqual(2);
    expect(result.retentionDays).toBe(DEFAULT_AUDIT_ALERT_DELIVERY_RETENTION_DAYS);
    expect(result.cutoff).toBeInstanceOf(Date);

    const remaining = await db
      .select({ id: auditAlertDeliveriesTable.id })
      .from(auditAlertDeliveriesTable)
      .where(
        inArray(auditAlertDeliveriesTable.id, [oldIdA, oldIdB, recentId]),
      );
    const remainingIds = remaining.map((r) => r.id);

    expect(remainingIds).toContain(recentId);
    expect(remainingIds).not.toContain(oldIdA);
    expect(remainingIds).not.toContain(oldIdB);

    createdDeliveryIds.splice(createdDeliveryIds.indexOf(oldIdA), 1);
    createdDeliveryIds.splice(createdDeliveryIds.indexOf(oldIdB), 1);
  });

  it("writes an activity-log row with the expected metadata", async () => {
    const logsBefore = await db
      .select({ id: activityLogsTable.id })
      .from(activityLogsTable)
      .where(eq(activityLogsTable.action, AUDIT_ALERT_DELIVERY_CLEANUP_ACTION));

    await runAuditAlertDeliveryCleanup();

    const logsAfter = await db
      .select({
        id: activityLogsTable.id,
        actorName: activityLogsTable.actorName,
        metadata: activityLogsTable.metadata,
      })
      .from(activityLogsTable)
      .where(eq(activityLogsTable.action, AUDIT_ALERT_DELIVERY_CLEANUP_ACTION));

    expect(logsAfter.length).toBeGreaterThan(logsBefore.length);

    const newRow = logsAfter.find(
      (r) => !logsBefore.some((b) => b.id === r.id),
    );
    expect(newRow).toBeDefined();
    expect(newRow!.actorName).toBe("system");

    const meta = JSON.parse(newRow!.metadata ?? "{}");
    expect(typeof meta.deleted).toBe("number");
    expect(typeof meta.retentionDays).toBe("number");
    expect(meta.retentionDays).toBe(DEFAULT_AUDIT_ALERT_DELIVERY_RETENTION_DAYS);
    expect(typeof meta.cutoff).toBe("string");
    expect(Number.isFinite(Date.parse(meta.cutoff))).toBe(true);
  });
});
