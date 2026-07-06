import type { Request, Response, NextFunction } from "express";
import { and, eq } from "drizzle-orm";
import {
  db,
  organizationsTable,
  organizationMembersTable,
  SUBSCRIPTION_TIERS,
  type SubscriptionTier,
} from "@workspace/db";
import type { AuthedRequest } from "../middlewares/auth.js";

// ---------------------------------------------------------------------------
// Tier limits — per-tier ceilings used to gate feature access. The values
// live in code (not the DB) because they are part of the marketing contract
// for /pricing and must be reviewed in code review when changed.
// ---------------------------------------------------------------------------

export interface TierLimits {
  tier: SubscriptionTier;
  monthlyPriceUsd: number;
  maxMembers: number;
  maxActiveCases: number;
  maxAppealsPerMonth: number;
  maxBridges: number;
  apiRateLimitPerMin: number;
  customDomain: boolean;
  whiteLabel: boolean;
  prioritySupport: boolean;
  exportsAllowed: boolean;
  ledgerHighlights: boolean;
  didExport: boolean;
}

const UNLIMITED = Number.POSITIVE_INFINITY;

export const TIER_LIMITS: Record<SubscriptionTier, TierLimits> = {
  initiator: {
    tier: "initiator",
    monthlyPriceUsd: 0,
    maxMembers: 3,
    maxActiveCases: 25,
    maxAppealsPerMonth: 2,
    maxBridges: 1,
    apiRateLimitPerMin: 30,
    customDomain: false,
    whiteLabel: false,
    prioritySupport: false,
    exportsAllowed: false,
    ledgerHighlights: false,
    didExport: false,
  },
  verified_initiator: {
    tier: "verified_initiator",
    monthlyPriceUsd: 0,
    maxMembers: 8,
    maxActiveCases: 100,
    maxAppealsPerMonth: 8,
    maxBridges: 3,
    apiRateLimitPerMin: 60,
    customDomain: false,
    whiteLabel: false,
    prioritySupport: false,
    exportsAllowed: true,
    ledgerHighlights: false,
    didExport: true,
  },
  local_org: {
    tier: "local_org",
    monthlyPriceUsd: 49,
    maxMembers: 25,
    maxActiveCases: 500,
    maxAppealsPerMonth: 25,
    maxBridges: 10,
    apiRateLimitPerMin: 120,
    customDomain: false,
    whiteLabel: false,
    prioritySupport: false,
    exportsAllowed: true,
    ledgerHighlights: true,
    didExport: true,
  },
  national_ngo: {
    tier: "national_ngo",
    monthlyPriceUsd: 199,
    maxMembers: 100,
    maxActiveCases: 5000,
    maxAppealsPerMonth: 100,
    maxBridges: 50,
    apiRateLimitPerMin: 600,
    customDomain: true,
    whiteLabel: false,
    prioritySupport: true,
    exportsAllowed: true,
    ledgerHighlights: true,
    didExport: true,
  },
  international: {
    tier: "international",
    monthlyPriceUsd: 999,
    maxMembers: 500,
    maxActiveCases: 50000,
    maxAppealsPerMonth: 500,
    maxBridges: 250,
    apiRateLimitPerMin: 3000,
    customDomain: true,
    whiteLabel: true,
    prioritySupport: true,
    exportsAllowed: true,
    ledgerHighlights: true,
    didExport: true,
  },
  sovereign: {
    tier: "sovereign",
    monthlyPriceUsd: 0,
    maxMembers: UNLIMITED,
    maxActiveCases: UNLIMITED,
    maxAppealsPerMonth: UNLIMITED,
    maxBridges: UNLIMITED,
    apiRateLimitPerMin: UNLIMITED,
    customDomain: true,
    whiteLabel: true,
    prioritySupport: true,
    exportsAllowed: true,
    ledgerHighlights: true,
    didExport: true,
  },
};

export function getTierLimits(tier: string | null | undefined): TierLimits {
  const safe = (SUBSCRIPTION_TIERS as readonly string[]).includes(tier ?? "")
    ? (tier as SubscriptionTier)
    : "initiator";
  return TIER_LIMITS[safe];
}

export function compareTier(
  a: SubscriptionTier,
  b: SubscriptionTier,
): number {
  return SUBSCRIPTION_TIERS.indexOf(a) - SUBSCRIPTION_TIERS.indexOf(b);
}

export function tierMeets(
  current: string | null | undefined,
  required: SubscriptionTier,
): boolean {
  const c = (SUBSCRIPTION_TIERS as readonly string[]).includes(current ?? "")
    ? (current as SubscriptionTier)
    : "initiator";
  return compareTier(c, required) >= 0;
}

// ---------------------------------------------------------------------------
// Express middleware — resolves the org by `:slug` (or query param) and
// asserts the org's subscription_tier meets the required minimum. Attaches
// the resolved org and tier limits to the request for downstream handlers.
// ---------------------------------------------------------------------------

export type TieredRequest = AuthedRequest & {
  org: typeof organizationsTable.$inferSelect;
  tierLimits: TierLimits;
};

interface RequireTierOptions {
  /** Where to read the org slug from. Defaults to `params.slug`. */
  source?: "params" | "query";
  paramName?: string;
}

export function requireTier(
  minTier: SubscriptionTier,
  options: RequireTierOptions = {},
) {
  const source = options.source ?? "params";
  const paramName = options.paramName ?? "slug";

  return async function requireTierMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ) {
    // Auth required — never disclose tier/existence to anonymous callers.
    const u = (req as AuthedRequest).user;
    if (!u) {
      res.status(401).json({ error: "Unauthorized", message: "Authentication required" });
      return;
    }
    const slug =
      source === "params"
        ? String((req.params as Record<string, string>)[paramName] ?? "")
        : String((req.query as Record<string, string>)[paramName] ?? "");
    if (!slug) {
      res.status(400).json({ error: "BadRequest", message: "Organization slug required" });
      return;
    }
    const [org] = await db
      .select()
      .from(organizationsTable)
      .where(eq(organizationsTable.slug, slug))
      .limit(1);
    // Generic 404 whether the org doesn't exist OR the caller has no access
    // to it. Avoids leaking org existence + tier to outsiders via probing.
    const notFound = () => res.status(404).json({ error: "NotFound", message: "Organization not found" });
    if (!org) {
      notFound();
      return;
    }
    const isSuper = u.role === "super_admin";
    if (!isSuper) {
      const [membership] = await db
        .select({ id: organizationMembersTable.id })
        .from(organizationMembersTable)
        .where(
          and(
            eq(organizationMembersTable.organizationId, org.id),
            eq(organizationMembersTable.userId, u.id),
          ),
        )
        .limit(1);
      if (!membership) {
        notFound();
        return;
      }
    }
    if (!tierMeets(org.subscriptionTier, minTier)) {
      res.status(402).json({
        error: "TierUpgradeRequired",
        message: `This feature requires the ${minTier} tier or higher.`,
        currentTier: org.subscriptionTier,
        requiredTier: minTier,
      });
      return;
    }
    (req as TieredRequest).org = org;
    (req as TieredRequest).tierLimits = getTierLimits(org.subscriptionTier);
    next();
  };
}

/**
 * Membership guard — verifies the authed user belongs to the org carried on
 * the request (set by `requireTier`). super_admins always pass.
 */
export function requireOrgMembership(
  ...allowedRoles: string[]
) {
  return async function requireOrgMembershipMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ) {
    const u = (req as AuthedRequest).user;
    const org = (req as TieredRequest).org;
    if (!u) {
      res.status(401).json({ error: "Unauthorized", message: "Authentication required" });
      return;
    }
    if (!org) {
      res.status(500).json({ error: "InternalError", message: "Org not resolved" });
      return;
    }
    if (u.role === "super_admin") {
      next();
      return;
    }
    const [membership] = await db
      .select()
      .from(organizationMembersTable)
      .where(eq(organizationMembersTable.organizationId, org.id))
      .limit(50);
    if (!membership || membership.userId !== u.id) {
      const memberships = await db
        .select()
        .from(organizationMembersTable)
        .where(eq(organizationMembersTable.organizationId, org.id));
      const own = memberships.find(
        (m) => m.userId === u.id && m.status === "active",
      );
      if (!own) {
        res.status(403).json({ error: "Forbidden", message: "Not a member of this organization" });
        return;
      }
      if (allowedRoles.length > 0 && !allowedRoles.includes(own.orgRole)) {
        res.status(403).json({
          error: "Forbidden",
          message: "Insufficient organization role",
        });
        return;
      }
    }
    next();
  };
}

export function listTierLimits(): TierLimits[] {
  return SUBSCRIPTION_TIERS.map((t) => TIER_LIMITS[t]);
}
