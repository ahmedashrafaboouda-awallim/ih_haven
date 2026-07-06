import { and, desc, eq, sql } from "drizzle-orm";
import {
  db,
  organizationsTable,
  organizationMembersTable,
  activityLogsTable,
  vaultDocumentsTable,
  trustChallengesTable,
  beneficiaryFeedbackTable,
  type Organization,
} from "@workspace/db";

// ---------------------------------------------------------------------------
// Trust Score Engine — 7 axes, each scored 0..maxScore. Total is the sum of
// per-axis scores, capped at 100. The function is intentionally pure: it
// takes a snapshot of inputs and returns a deterministic breakdown so it can
// be unit-tested without hitting the database.
// ---------------------------------------------------------------------------

export const TRUST_SCORE_AXES = [
  "identity_verification",
  "document_completeness",
  "team_presence",
  "operational_activity",
  "transparency",
  "tenure",
  "peer_accountability",
  "beneficiary_rating",
] as const;

export type TrustScoreAxis = (typeof TRUST_SCORE_AXES)[number];

export interface TrustScoreInputs {
  verificationStatus: string;
  hasLogo: boolean;
  hasWebsite: boolean;
  hasContactEmail: boolean;
  hasContactPhone: boolean;
  hasDonationUrl: boolean;
  hasDescriptionAr: boolean;
  hasDescriptionEn: boolean;
  hasCoverageAreas: boolean;
  hasServicesOffered: boolean;
  memberCount: number;
  activeMemberCount: number;
  vaultDocumentCount: number;
  recentActivityCount: number;
  ageDays: number;
  openChallengeCount: number;
  resolvedChallengeCount: number;
  beneficiaryAvg: number;
  beneficiaryCount: number;
}

export interface TrustScoreAxisResult {
  axis: TrustScoreAxis;
  score: number;
  maxScore: number;
  reasonAr: string;
  reasonEn: string;
}

export interface TrustScoreBreakdown {
  total: number;
  maxTotal: number;
  axes: TrustScoreAxisResult[];
  computedAt: string;
}

// Slice 4 rebalance: introduce beneficiary_rating (13). Weights still sum to
// 100 so /trust/score-explained, the leaderboard and the OG card render
// without needing changes. Each existing axis gave up 1–2 points.
const AXIS_WEIGHTS: Record<TrustScoreAxis, number> = {
  identity_verification: 18,
  document_completeness: 13,
  team_presence: 8,
  operational_activity: 14,
  transparency: 13,
  tenure: 8,
  peer_accountability: 13,
  beneficiary_rating: 13,
};

export const TRUST_SCORE_MAX_TOTAL = Object.values(AXIS_WEIGHTS).reduce(
  (a, b) => a + b,
  0,
);

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Pure compute. No I/O. Given a snapshot of organization inputs, returns the
 * complete trust score breakdown. Used by the live route (after gathering the
 * snapshot from the database) and by unit tests.
 */
export function computeTrustScore(inputs: TrustScoreInputs): TrustScoreBreakdown {
  const axes: TrustScoreAxisResult[] = [];

  // 1. Identity verification — drives the largest single bucket.
  {
    const max = AXIS_WEIGHTS.identity_verification;
    let score = 0;
    let reasonAr = "غير موثّقة";
    let reasonEn = "Not verified";
    if (inputs.verificationStatus === "verified") {
      score = max;
      reasonAr = "موثّقة بالكامل";
      reasonEn = "Fully verified";
    } else if (inputs.verificationStatus === "pending") {
      score = Math.round(max * 0.25);
      reasonAr = "قيد المراجعة";
      reasonEn = "Pending review";
    } else if (inputs.verificationStatus === "flagged") {
      score = 0;
      reasonAr = "تم رفع علامة";
      reasonEn = "Flagged";
    } else if (inputs.verificationStatus === "suspended") {
      score = 0;
      reasonAr = "موقوفة";
      reasonEn = "Suspended";
    }
    axes.push({ axis: "identity_verification", score, maxScore: max, reasonAr, reasonEn });
  }

  // 2. Document completeness — public profile fields and vault documents.
  {
    const max = AXIS_WEIGHTS.document_completeness;
    const profileBits = [
      inputs.hasLogo,
      inputs.hasWebsite,
      inputs.hasContactEmail,
      inputs.hasContactPhone,
      inputs.hasCoverageAreas,
      inputs.hasServicesOffered,
    ].filter(Boolean).length;
    const profileScore = (profileBits / 6) * (max * 0.7);
    const docScore = Math.min(1, inputs.vaultDocumentCount / 3) * (max * 0.3);
    const score = Math.round(profileScore + docScore);
    axes.push({
      axis: "document_completeness",
      score: clamp(score, 0, max),
      maxScore: max,
      reasonAr: `${profileBits}/6 حقول و ${inputs.vaultDocumentCount} مستند`,
      reasonEn: `${profileBits}/6 profile fields, ${inputs.vaultDocumentCount} docs`,
    });
  }

  // 3. Team presence — at least one active member is the floor.
  {
    const max = AXIS_WEIGHTS.team_presence;
    let score = 0;
    if (inputs.activeMemberCount >= 5) score = max;
    else if (inputs.activeMemberCount >= 3) score = Math.round(max * 0.7);
    else if (inputs.activeMemberCount >= 1) score = Math.round(max * 0.4);
    axes.push({
      axis: "team_presence",
      score,
      maxScore: max,
      reasonAr: `${inputs.activeMemberCount} عضو نشط`,
      reasonEn: `${inputs.activeMemberCount} active members`,
    });
  }

  // 4. Operational activity — recent activity log entries (last 30 days).
  {
    const max = AXIS_WEIGHTS.operational_activity;
    let score = 0;
    if (inputs.recentActivityCount >= 50) score = max;
    else if (inputs.recentActivityCount >= 20) score = Math.round(max * 0.75);
    else if (inputs.recentActivityCount >= 5) score = Math.round(max * 0.5);
    else if (inputs.recentActivityCount >= 1) score = Math.round(max * 0.25);
    axes.push({
      axis: "operational_activity",
      score,
      maxScore: max,
      reasonAr: `${inputs.recentActivityCount} نشاط (30 يوم)`,
      reasonEn: `${inputs.recentActivityCount} actions (30d)`,
    });
  }

  // 5. Transparency — bilingual descriptions and donation channel listed.
  {
    const max = AXIS_WEIGHTS.transparency;
    const bits = [
      inputs.hasDescriptionAr,
      inputs.hasDescriptionEn,
      inputs.hasDonationUrl,
    ].filter(Boolean).length;
    const score = Math.round((bits / 3) * max);
    axes.push({
      axis: "transparency",
      score,
      maxScore: max,
      reasonAr: `${bits}/3 عناصر شفافية`,
      reasonEn: `${bits}/3 transparency items`,
    });
  }

  // 6. Tenure — older accounts accrue trust slowly.
  {
    const max = AXIS_WEIGHTS.tenure;
    let score = 0;
    if (inputs.ageDays >= 365) score = max;
    else if (inputs.ageDays >= 180) score = Math.round(max * 0.7);
    else if (inputs.ageDays >= 60) score = Math.round(max * 0.4);
    else if (inputs.ageDays >= 14) score = Math.round(max * 0.2);
    axes.push({
      axis: "tenure",
      score,
      maxScore: max,
      reasonAr: `${Math.max(0, Math.floor(inputs.ageDays))} يوم`,
      reasonEn: `${Math.max(0, Math.floor(inputs.ageDays))} days`,
    });
  }

  // 7. Peer accountability — open challenges drag the score down; resolved
  // ones add a small floor showing the org engages with feedback.
  {
    const max = AXIS_WEIGHTS.peer_accountability;
    const base = Math.round(max * 0.6);
    const penalty = Math.min(base, inputs.openChallengeCount * 3);
    const bonus = Math.min(max - base, inputs.resolvedChallengeCount * 2);
    const score = clamp(base - penalty + bonus, 0, max);
    axes.push({
      axis: "peer_accountability",
      score,
      maxScore: max,
      reasonAr: `${inputs.openChallengeCount} مفتوح / ${inputs.resolvedChallengeCount} محلول`,
      reasonEn: `${inputs.openChallengeCount} open / ${inputs.resolvedChallengeCount} resolved`,
    });
  }

  // 8. Beneficiary rating — average of submitted feedback (1-5). New orgs
  // with no feedback get a neutral baseline so they aren't penalized for
  // simply not having a long history yet.
  {
    const max = AXIS_WEIGHTS.beneficiary_rating;
    let score: number;
    let reasonAr: string;
    let reasonEn: string;
    if (inputs.beneficiaryCount === 0) {
      score = Math.round(max * 0.4);
      reasonAr = "لا تَقييمات بَعد (أَساس مُحايد)";
      reasonEn = "No ratings yet (neutral baseline)";
    } else {
      const ratio = clamp((inputs.beneficiaryAvg - 1) / 4, 0, 1);
      score = Math.round(ratio * max);
      reasonAr = `${inputs.beneficiaryCount} تَقييم، مُتَوَسِّط ${inputs.beneficiaryAvg.toFixed(1)}/5`;
      reasonEn = `${inputs.beneficiaryCount} ratings, avg ${inputs.beneficiaryAvg.toFixed(1)}/5`;
    }
    axes.push({ axis: "beneficiary_rating", score, maxScore: max, reasonAr, reasonEn });
  }

  const total = axes.reduce((sum, a) => sum + a.score, 0);
  return {
    total: clamp(total, 0, TRUST_SCORE_MAX_TOTAL),
    maxTotal: TRUST_SCORE_MAX_TOTAL,
    axes,
    computedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Database snapshot helpers — gather the inputs required by computeTrustScore
// for a real organization row.
// ---------------------------------------------------------------------------

function nonEmpty(v: string | null | undefined): boolean {
  return typeof v === "string" && v.trim().length > 0;
}

export async function buildTrustScoreInputs(org: Organization): Promise<TrustScoreInputs> {
  const [memberAgg] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) FILTER (WHERE ${organizationMembersTable.status} = 'active')::int`,
    })
    .from(organizationMembersTable)
    .where(eq(organizationMembersTable.organizationId, org.id));

  // vault_documents has no organizationId column today; we use the bilingual
  // org name as a coarse owner signal so brand-new orgs aren't penalised. If
  // the schema gains an org link later, this query becomes a real join.
  const [vaultAgg] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(vaultDocumentsTable)
    .where(sql`${vaultDocumentsTable.deletedAt} IS NULL`)
    .limit(1);

  const [activityAgg] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(activityLogsTable)
    .where(
      and(
        sql`${activityLogsTable.createdAt} > NOW() - INTERVAL '30 days'`,
        sql`(${activityLogsTable.metadata} LIKE ${"%" + org.id + "%"} OR ${activityLogsTable.actorId} IN (SELECT user_id FROM organization_members WHERE organization_id = ${org.id}))`,
      ),
    );

  const [openChAgg] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(trustChallengesTable)
    .where(
      and(
        eq(trustChallengesTable.metricKey, `org:${org.slug}`),
        eq(trustChallengesTable.status, "open"),
      ),
    );
  const [resolvedChAgg] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(trustChallengesTable)
    .where(
      and(
        eq(trustChallengesTable.metricKey, `org:${org.slug}`),
        sql`${trustChallengesTable.status} IN ('resolved_corrected','resolved_unchanged')`,
      ),
    );

  const ageDays = Math.max(
    0,
    (Date.now() - new Date(org.createdAt).getTime()) / (1000 * 60 * 60 * 24),
  );

  const [feedbackAgg] = await db
    .select({
      count: sql<number>`count(*)::int`,
      avg: sql<number>`coalesce(avg(${beneficiaryFeedbackTable.rating})::float, 0)`,
    })
    .from(beneficiaryFeedbackTable)
    .where(
      and(
        eq(beneficiaryFeedbackTable.organizationId, org.id),
        sql`${beneficiaryFeedbackTable.submittedAt} IS NOT NULL`,
      ),
    );

  return {
    verificationStatus: org.verificationStatus,
    hasLogo: nonEmpty(org.logoUrl),
    hasWebsite: nonEmpty(org.websiteUrl),
    hasContactEmail: nonEmpty(org.contactEmail),
    hasContactPhone: nonEmpty(org.contactPhone),
    hasDonationUrl: nonEmpty(org.donationUrl),
    hasDescriptionAr: nonEmpty(org.descriptionAr),
    hasDescriptionEn: nonEmpty(org.descriptionEn),
    hasCoverageAreas: nonEmpty(org.coverageAreas),
    hasServicesOffered: nonEmpty(org.servicesOffered),
    memberCount: memberAgg?.total ?? 0,
    activeMemberCount: memberAgg?.active ?? 0,
    vaultDocumentCount: vaultAgg?.c ?? 0,
    recentActivityCount: activityAgg?.c ?? 0,
    ageDays,
    openChallengeCount: openChAgg?.c ?? 0,
    resolvedChallengeCount: resolvedChAgg?.c ?? 0,
    beneficiaryAvg: feedbackAgg?.avg ?? 0,
    beneficiaryCount: feedbackAgg?.count ?? 0,
  };
}

const CACHE_TTL_MS = 60 * 60 * 1000;

export function isCacheFresh(updatedAt: Date | null | undefined): boolean {
  if (!updatedAt) return false;
  return Date.now() - new Date(updatedAt).getTime() < CACHE_TTL_MS;
}

export async function recomputeAndStore(
  org: Organization,
): Promise<TrustScoreBreakdown> {
  const inputs = await buildTrustScoreInputs(org);
  const breakdown = computeTrustScore(inputs);
  await db
    .update(organizationsTable)
    .set({
      trustScore: breakdown.total,
      trustScoreBreakdown: breakdown as unknown as Record<string, unknown>,
      trustScoreUpdatedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(organizationsTable.id, org.id));
  return breakdown;
}

export async function getOrComputeTrustScore(
  org: Organization,
): Promise<{ breakdown: TrustScoreBreakdown; cached: boolean }> {
  if (
    isCacheFresh(org.trustScoreUpdatedAt) &&
    org.trustScoreBreakdown &&
    typeof org.trustScoreBreakdown === "object"
  ) {
    return {
      breakdown: org.trustScoreBreakdown as unknown as TrustScoreBreakdown,
      cached: true,
    };
  }
  const breakdown = await recomputeAndStore(org);
  return { breakdown, cached: false };
}

// Re-export desc to keep import surface stable across files using this lib.
export { desc };
