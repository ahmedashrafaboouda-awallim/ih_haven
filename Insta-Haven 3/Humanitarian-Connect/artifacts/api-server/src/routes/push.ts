import { Router } from "express";
import { z } from "zod/v4";
import { eq } from "drizzle-orm";
import rateLimit from "express-rate-limit";
import {
  db,
  pushSubscriptionsTable,
  PUSH_TOPICS,
} from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
import { isSafeUrlOrPath, URL_SAFETY_MESSAGE } from "../lib/url-safety.js";
import {
  isPushConfigured,
  pushToEndpoint,
  pushToGovernorate,
  pushToTrackingCode,
} from "../lib/pushNotify.js";

const router = Router();

const writeLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const subscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().trim().min(8).max(2000),
    keys: z.object({
      p256dh: z.string().trim().min(8).max(120),
      auth: z.string().trim().min(4).max(80),
    }),
  }),
  trackingCode: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((v) => (v ? v.toUpperCase() : null)),
  savedGovernorate: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((v) => (v ? v : null)),
  topics: z
    .array(z.enum(PUSH_TOPICS))
    .max(8)
    .optional()
    .default([]),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().trim().min(8).max(2000),
});

const testSchema = z
  .object({
    endpoint: z.string().trim().max(2000).optional(),
    trackingCode: z.string().trim().max(40).optional(),
    governorate: z.string().trim().max(60).optional(),
    topic: z.enum(PUSH_TOPICS).optional(),
    payload: z.object({
      title: z.string().trim().min(1).max(120),
      body: z.string().trim().max(400).optional().default(""),
      url: z.string().trim().max(400).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().default("/"),
    }),
  })
  .refine(
    (v) => Boolean(v.endpoint || v.trackingCode || v.governorate),
    {
      message: "Provide endpoint, trackingCode, or governorate",
    },
  );

// POST /api/push/subscribe
router.post("/subscribe", writeLimiter, async (req, res) => {
  const parsed = subscribeSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const data = parsed.data;
  const ua = (req.headers["user-agent"] || "").slice(0, 200) || null;
  const topicsCsv = Array.from(new Set(data.topics ?? [])).join(",");

  try {
    const existing = await db
      .select({ id: pushSubscriptionsTable.id })
      .from(pushSubscriptionsTable)
      .where(eq(pushSubscriptionsTable.endpoint, data.subscription.endpoint))
      .limit(1);

    if (existing.length > 0) {
      const id = existing[0].id;
      await db
        .update(pushSubscriptionsTable)
        .set({
          p256dh: data.subscription.keys.p256dh,
          auth: data.subscription.keys.auth,
          userAgent: ua,
          trackingCode: data.trackingCode,
          savedGovernorate: data.savedGovernorate,
          topics: topicsCsv,
        })
        .where(eq(pushSubscriptionsTable.id, id));
      res.status(200).json({
        id,
        message: {
          ar: "تم تحديث اشتراك التنبيهات.",
          en: "Notification subscription updated.",
        },
      });
      return;
    }

    const id = generateId();
    // Atomic upsert: two concurrent NEW subscriptions for the same endpoint can
    // both pass the SELECT above and race the insert. onConflictDoUpdate on the
    // unique endpoint makes the loser update instead of hitting a 23505 → 500.
    await db
      .insert(pushSubscriptionsTable)
      .values({
        id,
        endpoint: data.subscription.endpoint,
        p256dh: data.subscription.keys.p256dh,
        auth: data.subscription.keys.auth,
        userAgent: ua,
        trackingCode: data.trackingCode,
        savedGovernorate: data.savedGovernorate,
        topics: topicsCsv,
      })
      .onConflictDoUpdate({
        target: pushSubscriptionsTable.endpoint,
        set: {
          p256dh: data.subscription.keys.p256dh,
          auth: data.subscription.keys.auth,
          userAgent: ua,
          trackingCode: data.trackingCode,
          savedGovernorate: data.savedGovernorate,
          topics: topicsCsv,
        },
      });
    res.status(201).json({
      id,
      message: {
        ar: "تم تفعيل التنبيهات. سنرسل لك تحديثات عند توفّرها.",
        en: "Notifications activated. You will receive updates as they happen.",
      },
    });
  } catch (err) {
    logger.error({ err }, "push_subscribe_failed");
    res
      .status(500)
      .json({ error: "SubscribeFailed", message: "Could not save subscription." });
  }
});

// DELETE /api/push/subscribe
router.delete("/subscribe", writeLimiter, async (req, res) => {
  const parsed = unsubscribeSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  try {
    const result = await db
      .delete(pushSubscriptionsTable)
      .where(eq(pushSubscriptionsTable.endpoint, parsed.data.endpoint))
      .returning({ id: pushSubscriptionsTable.id });
    res.json({
      removed: result.length,
      message: {
        ar: "تم إلغاء الاشتراك بالتنبيهات.",
        en: "Notification subscription removed.",
      },
    });
  } catch (err) {
    logger.error({ err }, "push_unsubscribe_failed");
    res
      .status(500)
      .json({ error: "UnsubscribeFailed", message: "Could not remove subscription." });
  }
});

// GET /api/push/vapid-public-key — public, returns the VAPID public key
router.get("/vapid-public-key", (_req, res) => {
  res.json({
    key: process.env.VAPID_PUBLIC_KEY ?? "",
    configured: isPushConfigured(),
  });
});

// POST /api/push/test — admin only.
router.post(
  "/test",
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = testSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    if (!isPushConfigured()) {
      res.status(503).json({
        error: "PushNotConfigured",
        message: "VAPID keys are not configured on this server.",
      });
      return;
    }
    const { endpoint, trackingCode, governorate, topic, payload } = parsed.data;
    let result = { sent: 0 };
    try {
      if (endpoint) {
        result = await pushToEndpoint(endpoint, {
          title: payload.title,
          body: payload.body,
          url: payload.url,
        });
      } else if (trackingCode) {
        result = await pushToTrackingCode(trackingCode.toUpperCase(), {
          titleAr: payload.title,
          titleEn: payload.title,
          bodyAr: payload.body,
          bodyEn: payload.body,
          url: payload.url,
        });
      } else if (governorate) {
        result = await pushToGovernorate(governorate, topic ?? "case_status", {
          title: payload.title,
          body: payload.body,
          url: payload.url,
        });
      }
      res.json({ sent: result.sent });
    } catch (err) {
      logger.error({ err }, "push_test_failed");
      res
        .status(500)
        .json({ error: "TestFailed", message: "Could not send test push." });
    }
  },
);

export default router;
