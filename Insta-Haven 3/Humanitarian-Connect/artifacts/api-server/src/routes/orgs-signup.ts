import { Router } from "express";
import rateLimit from "express-rate-limit";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  organizationsTable,
  organizationMembersTable,
  tierHistoryTable,
  ORGANIZATION_TYPES,
} from "@workspace/db";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";
import { isSafeUrlOrPath, URL_SAFETY_MESSAGE } from "../lib/url-safety.js";

const router: Router = Router();

// Stricter limiter for the signup endpoint: 3 successful or attempted signups per IP per hour.
const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  // Honor the DISABLE_RATE_LIMIT escape hatch (set in the vitest setup and
  // dev .env) so this route is testable, matching app.ts / dawri.ts /
  // organizations.ts. Production keeps the tight 3-per-hour-per-IP ceiling.
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999999 : 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "rate_limited", messageEn: "Too many signups from this IP. Try again later.", messageAr: "مُحاوَلات تَسجيل كَثيرة. أَعِد المُحاوَلة لاحِقًا." },
});

const SIGNUP_TIERS = ["initiator", "verified_initiator"] as const;

const signupSchema = z.object({
  slug: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "slug must be kebab-case lowercase"),
  nameAr: z.string().trim().min(2).max(200),
  nameEn: z.string().trim().min(2).max(200),
  type: z.enum(ORGANIZATION_TYPES),
  descriptionAr: z.string().trim().max(2000).default(""),
  descriptionEn: z.string().trim().max(2000).default(""),
  contactEmail: z.string().trim().email().max(254),
  websiteUrl: z.string().trim().url().max(400).refine(isSafeUrlOrPath, URL_SAFETY_MESSAGE).optional().or(z.literal("")),
  tier: z.enum(SIGNUP_TIERS).default("initiator"),
  acceptTos: z.literal(true),
});

const RESERVED_SLUGS = new Set([
  "admin", "api", "auth", "billing", "dashboard", "developers", "ledger",
  "login", "logout", "marketplace", "org", "orgs", "pricing", "register",
  "signup", "settings", "status", "trust", "trust-room", "federations",
  "council", "case-studies", "crisis-mode", "rahma", "rahma-care", "support",
  "system", "www",
]);

router.post("/signup", signupLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const data = parsed.data;
  const slug = data.slug.toLowerCase();

  if (RESERVED_SLUGS.has(slug)) {
    res.status(409).json({ error: "slug_reserved", messageEn: "That slug is reserved.", messageAr: "هذا المُعَرِّف مَحجوز." });
    return;
  }

  try {
    const existing = await db
      .select({ id: organizationsTable.id })
      .from(organizationsTable)
      .where(eq(organizationsTable.slug, slug))
      .limit(1);
    if (existing.length) {
      res.status(409).json({ error: "slug_taken", messageEn: "That slug is already in use.", messageAr: "هذا المُعَرِّف مُستَخدَم بالفِعل." });
      return;
    }

    const orgId = randomUUID();
    const now = new Date();
    // Atomic: the org row + the creator's admin membership + the tier-history
    // entry commit together, so a failure on any later insert can't orphan an
    // org with no admin member. The unique-slug race (two signups passing the
    // pre-check above) surfaces as a 23505 → clean 409 instead of an uncaught
    // 500. Mirrors organizations.ts / org-intake.ts.
    try {
      await db.transaction(async (tx) => {
        await tx.insert(organizationsTable).values({
          id: orgId,
          slug,
          nameAr: data.nameAr,
          nameEn: data.nameEn,
          descriptionAr: data.descriptionAr,
          descriptionEn: data.descriptionEn,
          type: data.type,
          verificationStatus: "pending",
          contactEmail: data.contactEmail,
          websiteUrl: data.websiteUrl && data.websiteUrl.length ? data.websiteUrl : null,
          isActive: true,
          subscriptionTier: data.tier,
          subscriptionStatus: "active",
          createdById: req.user.id,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insert(organizationMembersTable).values({
          id: randomUUID(),
          organizationId: orgId,
          userId: req.user.id,
          orgRole: "org_admin",
          status: "active",
          invitedById: req.user.id,
          joinedAt: now,
          updatedAt: now,
        });

        await tx.insert(tierHistoryTable).values({
          id: randomUUID(),
          organizationId: orgId,
          fromTier: null,
          toTier: data.tier,
          reason: "self_signup",
          actorUserId: req.user.id,
        });
      });
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        res.status(409).json({ error: "slug_taken", messageEn: "That slug is already in use.", messageAr: "هذا المُعَرِّف مُستَخدَم بالفِعل." });
        return;
      }
      throw err;
    }

    req.log?.info({ orgId, slug, tier: data.tier, userId: req.user.id }, "org signup");
    res.status(201).json({
      organization: {
        id: orgId,
        slug,
        tier: data.tier,
        verificationStatus: "pending",
      },
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to signup organization");
    res.status(500).json({ error: "Failed to create organization" });
  }
});

export default router;
