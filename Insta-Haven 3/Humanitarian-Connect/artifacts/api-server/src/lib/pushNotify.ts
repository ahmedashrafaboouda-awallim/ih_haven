import webpush from "web-push";
import { eq, sql } from "drizzle-orm";
import { db, pushSubscriptionsTable } from "@workspace/db";
import { logger } from "./logger.js";

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY ?? "";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY ?? "";
const VAPID_SUBJECT =
  process.env.VAPID_SUBJECT ?? "mailto:contact@rahmacare.org";

let vapidConfigured = false;
if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    vapidConfigured = true;
  } catch (err) {
    logger.warn(
      { err },
      "vapid_setup_failed_push_disabled",
    );
  }
} else {
  logger.warn(
    "VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY missing — web push notifications disabled",
  );
}

export function isPushConfigured(): boolean {
  return vapidConfigured;
}

export type PushPayload = {
  titleAr?: string;
  titleEn?: string;
  bodyAr?: string;
  bodyEn?: string;
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
};

type Subscription = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

async function sendOne(sub: Subscription, payload: PushPayload): Promise<void> {
  if (!vapidConfigured) return;
  try {
    await webpush.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      },
      JSON.stringify(payload),
      { TTL: 60 * 60 * 24 },
    );
    await db
      .update(pushSubscriptionsTable)
      .set({ lastNotifiedAt: new Date() })
      .where(eq(pushSubscriptionsTable.id, sub.id));
  } catch (err) {
    const status =
      typeof err === "object" && err !== null && "statusCode" in err
        ? (err as { statusCode?: number }).statusCode
        : undefined;
    if (status === 404 || status === 410) {
      // Endpoint expired/unregistered — clean up.
      try {
        await db
          .delete(pushSubscriptionsTable)
          .where(eq(pushSubscriptionsTable.id, sub.id));
      } catch (cleanupErr) {
        logger.warn({ err: cleanupErr, id: sub.id }, "push_cleanup_failed");
      }
      return;
    }
    logger.warn({ err, status, endpoint: sub.endpoint }, "push_send_failed");
  }
}

async function fanOut(
  subs: Subscription[],
  payload: PushPayload,
): Promise<{ sent: number }> {
  if (!vapidConfigured || subs.length === 0) return { sent: 0 };
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      await sendOne(s, payload);
      sent += 1;
    }),
  );
  return { sent };
}

export async function pushToTrackingCode(
  code: string,
  payload: PushPayload,
): Promise<{ sent: number }> {
  if (!vapidConfigured) return { sent: 0 };
  try {
    const rows = await db
      .select({
        id: pushSubscriptionsTable.id,
        endpoint: pushSubscriptionsTable.endpoint,
        p256dh: pushSubscriptionsTable.p256dh,
        auth: pushSubscriptionsTable.auth,
      })
      .from(pushSubscriptionsTable)
      .where(eq(pushSubscriptionsTable.trackingCode, code))
      .limit(500);
    return fanOut(rows, payload);
  } catch (err) {
    logger.warn({ err, code }, "push_to_tracking_code_failed");
    return { sent: 0 };
  }
}

export async function pushToGovernorate(
  governorate: string,
  topic: string,
  payload: PushPayload,
): Promise<{ sent: number }> {
  if (!vapidConfigured) return { sent: 0 };
  try {
    const rows = await db
      .select({
        id: pushSubscriptionsTable.id,
        endpoint: pushSubscriptionsTable.endpoint,
        p256dh: pushSubscriptionsTable.p256dh,
        auth: pushSubscriptionsTable.auth,
      })
      .from(pushSubscriptionsTable)
      .where(
        sql`${pushSubscriptionsTable.savedGovernorate} = ${governorate} AND position(${topic} in ${pushSubscriptionsTable.topics}) > 0`,
      )
      .limit(2000);
    return fanOut(rows, payload);
  } catch (err) {
    logger.warn({ err, governorate, topic }, "push_to_governorate_failed");
    return { sent: 0 };
  }
}

export async function pushToEndpoint(
  endpoint: string,
  payload: PushPayload,
): Promise<{ sent: number }> {
  if (!vapidConfigured) return { sent: 0 };
  try {
    const rows = await db
      .select({
        id: pushSubscriptionsTable.id,
        endpoint: pushSubscriptionsTable.endpoint,
        p256dh: pushSubscriptionsTable.p256dh,
        auth: pushSubscriptionsTable.auth,
      })
      .from(pushSubscriptionsTable)
      .where(eq(pushSubscriptionsTable.endpoint, endpoint))
      .limit(1);
    return fanOut(rows, payload);
  } catch (err) {
    logger.warn({ err, endpoint }, "push_to_endpoint_failed");
    return { sent: 0 };
  }
}
