import { Router } from "express";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  councilProposalsTable,
  councilVotesTable,
  organizationsTable,
  organizationMembersTable,
  COUNCIL_PROPOSAL_KINDS,
  COUNCIL_VOTE_VALUES,
  type SubscriptionTier,
} from "@workspace/db";
import { requireAuth, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { crisisAwareLimiter } from "../lib/crisis-aware-limiter.js";
import { publishEvent } from "../lib/events.js";

const router: Router = Router();

const readLimiter = crisisAwareLimiter({ baseMax: 120 });
const writeLimiter = crisisAwareLimiter({ baseMax: 30 });

const TIER_RANK: Record<SubscriptionTier, number> = {
  initiator: 0,
  verified_initiator: 1,
  local_org: 2,
  national_ngo: 3,
  international: 4,
  sovereign: 5,
};

async function isOrgAdmin(orgId: string, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: organizationMembersTable.id })
    .from(organizationMembersTable)
    .where(
      and(
        eq(organizationMembersTable.organizationId, orgId),
        eq(organizationMembersTable.userId, userId),
        eq(organizationMembersTable.status, "active"),
        eq(organizationMembersTable.orgRole, "org_admin"),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function isUserCouncilMember(userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: organizationsTable.id })
    .from(organizationsTable)
    .innerJoin(
      organizationMembersTable,
      eq(organizationMembersTable.organizationId, organizationsTable.id),
    )
    .where(
      and(
        eq(organizationMembersTable.userId, userId),
        eq(organizationMembersTable.status, "active"),
        eq(organizationMembersTable.orgRole, "org_admin"),
        eq(organizationsTable.isCouncilMember, true),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function tallyVotes(proposalIds: string[]) {
  if (proposalIds.length === 0) return new Map<string, { yes: number; no: number; abstain: number }>();
  const rows = await db
    .select({
      proposalId: councilVotesTable.proposalId,
      vote: councilVotesTable.vote,
      count: sql<number>`cast(count(*) as int)`,
    })
    .from(councilVotesTable)
    .where(inArray(councilVotesTable.proposalId, proposalIds))
    .groupBy(councilVotesTable.proposalId, councilVotesTable.vote);
  const map = new Map<string, { yes: number; no: number; abstain: number }>();
  for (const id of proposalIds) map.set(id, { yes: 0, no: 0, abstain: 0 });
  for (const r of rows) {
    const t = map.get(r.proposalId)!;
    if (r.vote === "yes") t.yes = r.count;
    else if (r.vote === "no") t.no = r.count;
    else if (r.vote === "abstain") t.abstain = r.count;
  }
  return map;
}

router.get("/proposals", readLimiter, async (req, res) => {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const conds = [] as ReturnType<typeof eq>[];
    if (status === "open" || status === "passed" || status === "rejected" || status === "withdrawn") {
      conds.push(eq(councilProposalsTable.status, status));
    }
    const rows = await db
      .select()
      .from(councilProposalsTable)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(councilProposalsTable.openedAt))
      .limit(100);
    const tallies = await tallyVotes(rows.map((r) => r.id));
    const proposals = rows.map((p) => {
      // Strip the internal opener user id — this is a fully PUBLIC governance
      // surface and no client consumes openedById.
      const { openedById: _openedById, ...pub } = p;
      return { ...pub, tally: tallies.get(p.id) ?? { yes: 0, no: 0, abstain: 0 } };
    });
    res.json({ proposals });
  } catch (err) {
    req.log?.error({ err }, "Failed to list proposals");
    res.status(500).json({ error: "Failed to list proposals" });
  }
});

router.get("/proposals/:slug", readLimiter, async (req, res) => {
  try {
    const slug = String(req.params.slug || "").toLowerCase();
    const rows = await db
      .select()
      .from(councilProposalsTable)
      .where(eq(councilProposalsTable.slug, slug))
      .limit(1);
    const p = rows[0];
    if (!p) {
      res.status(404).json({ error: "proposal_not_found" });
      return;
    }
    const tallies = await tallyVotes([p.id]);
    const { openedById: _openedById, ...pub } = p;
    res.json({
      proposal: { ...pub, tally: tallies.get(p.id) ?? { yes: 0, no: 0, abstain: 0 } },
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to load proposal");
    res.status(500).json({ error: "Failed to load proposal" });
  }
});

const createProposalSchema = z.object({
  slug: z.string().min(3).max(120).regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/),
  kind: z.enum(COUNCIL_PROPOSAL_KINDS).default("policy"),
  titleAr: z.string().trim().min(2).max(300),
  titleEn: z.string().trim().min(2).max(300),
  summaryAr: z.string().trim().max(1000).default(""),
  summaryEn: z.string().trim().max(1000).default(""),
  bodyAr: z.string().trim().max(20_000).default(""),
  bodyEn: z.string().trim().max(20_000).default(""),
  targetOrgSlug: z.string().min(1).max(120).optional(),
  targetCrisisSlug: z.string().min(1).max(80).optional(),
  closesInDays: z.number().int().min(1).max(60).default(14),
});

router.post(
  "/proposals",
  requireAuth,
  writeLimiter,
  async (req: AuthedRequest, res) => {
    const parsed = createProposalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
      return;
    }
    const data = parsed.data;
    try {
      const isSuperAdmin = req.user.role === "super_admin";
      const isCouncil = !isSuperAdmin && (await isUserCouncilMember(req.user.id));

      let targetOrgId: string | null = null;
      if (data.targetOrgSlug) {
        const orgRows = await db
          .select()
          .from(organizationsTable)
          .where(eq(organizationsTable.slug, data.targetOrgSlug.toLowerCase()))
          .limit(1);
        const org = orgRows[0];
        if (!org) {
          res.status(404).json({ error: "target_org_not_found" });
          return;
        }
        targetOrgId = org.id;

        if (data.kind === "council_seat_application") {
          const isAuthorized = isSuperAdmin || (await isOrgAdmin(org.id, req.user.id));
          if (!isAuthorized) {
            res.status(403).json({ error: "forbidden", message: "Must be admin of the organization applying" });
            return;
          }
          const tier = (org.subscriptionTier as SubscriptionTier) ?? "initiator";
          if (TIER_RANK[tier] < TIER_RANK.local_org) {
            res.status(403).json({
              error: "tier_too_low",
              messageEn: "Council seat applications require Local Organization tier or higher.",
              messageAr: "الترشح لعضوية المجلس يتطلب مستوى «منظمة محلية» أو أعلى.",
            });
            return;
          }
        }
      }

      if (data.kind !== "council_seat_application") {
        if (!isSuperAdmin && !isCouncil) {
          res.status(403).json({ error: "forbidden", message: "Only Council Members or super admins can open proposals" });
          return;
        }
      } else {
        if (!data.targetOrgSlug) {
          res.status(400).json({ error: "target_org_slug_required_for_seat_application" });
          return;
        }
      }
      const slug = data.slug.toLowerCase();
      const existing = await db
        .select({ id: councilProposalsTable.id })
        .from(councilProposalsTable)
        .where(eq(councilProposalsTable.slug, slug))
        .limit(1);
      if (existing.length) {
        res.status(409).json({ error: "slug_taken" });
        return;
      }
      const id = randomUUID();
      const now = new Date();
      const closesAt = new Date(now.getTime() + data.closesInDays * 24 * 60 * 60 * 1000);
      await db.insert(councilProposalsTable).values({
        id,
        slug,
        kind: data.kind,
        titleAr: data.titleAr,
        titleEn: data.titleEn,
        summaryAr: data.summaryAr,
        summaryEn: data.summaryEn,
        bodyAr: data.bodyAr,
        bodyEn: data.bodyEn,
        targetOrgId,
        targetCrisisSlug: data.targetCrisisSlug ?? null,
        status: "open",
        openedById: req.user.id,
        openedAt: now,
        closesAt,
        createdAt: now,
        updatedAt: now,
      });
      req.log?.info({ proposalId: id, slug, kind: data.kind }, "Council proposal opened");
      res.status(201).json({ proposal: { id, slug } });
    } catch (err) {
      req.log?.error({ err }, "Failed to create proposal");
      res.status(500).json({ error: "Failed to create proposal" });
    }
  },
);

const voteSchema = z.object({
  vote: z.enum(COUNCIL_VOTE_VALUES),
  reason: z.string().trim().max(1000).default(""),
  organizationSlug: z.string().min(1).max(120).optional(),
});

router.post(
  "/proposals/:slug/vote",
  requireAuth,
  writeLimiter,
  async (req: AuthedRequest, res) => {
    const parsed = voteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
      return;
    }
    try {
      const slug = String(req.params.slug || "").toLowerCase();
      const propRows = await db
        .select()
        .from(councilProposalsTable)
        .where(eq(councilProposalsTable.slug, slug))
        .limit(1);
      const proposal = propRows[0];
      if (!proposal) {
        res.status(404).json({ error: "proposal_not_found" });
        return;
      }
      if (proposal.status !== "open") {
        res.status(409).json({ error: "proposal_closed" });
        return;
      }
      if (proposal.closesAt.getTime() <= Date.now()) {
        res.status(409).json({ error: "voting_window_ended" });
        return;
      }

      let voterOrgId: string | null = null;
      if (req.user.role !== "super_admin") {
        if (!parsed.data.organizationSlug) {
          res.status(400).json({
            error: "organization_required",
            messageEn: "You must vote on behalf of an organization (Local tier or higher).",
            messageAr: "يَجِب أَن تُصَوِّت بِاسم مُنَظَّمة (مَحَلِّيّ أَو أَعلى).",
          });
          return;
        }
        const orgRows = await db
          .select()
          .from(organizationsTable)
          .where(eq(organizationsTable.slug, parsed.data.organizationSlug.toLowerCase()))
          .limit(1);
        const org = orgRows[0];
        if (!org) {
          res.status(404).json({ error: "organization_not_found" });
          return;
        }
        const memRows = await db
          .select({ id: organizationMembersTable.id })
          .from(organizationMembersTable)
          .where(
            and(
              eq(organizationMembersTable.organizationId, org.id),
              eq(organizationMembersTable.userId, req.user.id),
              eq(organizationMembersTable.status, "active"),
              eq(organizationMembersTable.orgRole, "org_admin"),
            ),
          )
          .limit(1);
        if (!memRows.length) {
          res.status(403).json({ error: "forbidden", message: "org_admin role required" });
          return;
        }
        const tier = (org.subscriptionTier as SubscriptionTier) ?? "initiator";
        if (TIER_RANK[tier] < TIER_RANK.local_org) {
          res.status(403).json({
            error: "tier_too_low",
            messageEn: "Voting requires Local Organization tier or higher.",
            messageAr: "التَّصويت يَتَطَلَّب مُستَوى «مُنَظَّمة مَحَلِّيّة» أَو أَعلى.",
          });
          return;
        }
        voterOrgId = org.id;
      }

      try {
        await db.insert(councilVotesTable).values({
          id: randomUUID(),
          proposalId: proposal.id,
          voterUserId: req.user.id,
          voterOrgId,
          vote: parsed.data.vote,
          reason: parsed.data.reason,
          votedAt: new Date(),
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "";
        if (
          msg.includes("council_votes_unique_voter") ||
          msg.includes("council_votes_unique_org") ||
          msg.toLowerCase().includes("duplicate")
        ) {
          res.status(409).json({
            error: "already_voted",
            messageEn: msg.includes("council_votes_unique_org")
              ? "Your organization has already voted on this proposal."
              : "You have already voted on this proposal.",
            messageAr: msg.includes("council_votes_unique_org")
              ? "مُنَظَّمَتُك صَوَّتَت بِالفِعل على هذا المُقتَرَح."
              : "لَقَد صَوَّتَّ بِالفِعل على هذا المُقتَرَح.",
          });
          return;
        }
        throw err;
      }
      publishEvent("network.proposal_voted", {
        proposalSlug: proposal.slug,
        proposalId: proposal.id,
        vote: parsed.data.vote,
        voterOrgId,
      });
      res.status(201).json({ ok: true });
    } catch (err) {
      req.log?.error({ err }, "Failed to vote");
      res.status(500).json({ error: "Failed to vote" });
    }
  },
);

const closeSchema = z.object({
  decision: z.enum(["passed", "rejected", "withdrawn"]),
  reasonAr: z.string().trim().min(2).max(2000),
  reasonEn: z.string().trim().min(2).max(2000),
});

router.post(
  "/proposals/:slug/close",
  requireAuth,
  requireRole("super_admin"),
  writeLimiter,
  async (req: AuthedRequest, res) => {
    const parsed = closeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
      return;
    }
    try {
      const slug = String(req.params.slug || "").toLowerCase();
      // Flip the proposal and (for a passed seat application) grant the
      // org its council seat atomically. The status-guarded CAS still
      // preserves double-close protection; wrapping both writes in one
      // transaction means a crash can't leave a 'passed' proposal whose
      // target org never received its isCouncilMember seat.
      const txOutcome = await db.transaction(async (tx) => {
        const closed = await tx
          .update(councilProposalsTable)
          .set({
            status: parsed.data.decision,
            decidedAt: new Date(),
            decisionReasonAr: parsed.data.reasonAr,
            decisionReasonEn: parsed.data.reasonEn,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(councilProposalsTable.slug, slug),
              eq(councilProposalsTable.status, "open"),
            )
          )
          .returning({
            id: councilProposalsTable.id,
            kind: councilProposalsTable.kind,
            targetOrgId: councilProposalsTable.targetOrgId,
          });
        const prop = closed[0];
        // null     -> not a passed seat-application grant (no seat decision to make)
        // "granted" -> seat granted
        // "skipped_tier_too_low" -> org no longer meets the tier bar; grant skipped
        let seatGrant: null | "granted" | "skipped_tier_too_low" = null;
        let grantedTier: SubscriptionTier | null = null;
        // Distinguishes "org row gone" from "org present but tier too low" when
        // a seat grant is skipped, so maintainers can triage the warn log.
        let orgMissing = false;
        if (
          prop &&
          prop.kind === "council_seat_application" &&
          parsed.data.decision === "passed" &&
          prop.targetOrgId
        ) {
          // R2-15: the tier gate is enforced when the seat application is
          // OPENED, but an org can drop below the bar (e.g. subscription
          // downgrade) between opening and close. RE-READ the target org and
          // RE-ASSERT the tier bar inside this same transaction before
          // granting the seat — never grant unconditionally at close.
          const orgRows = await tx
            .select({ subscriptionTier: organizationsTable.subscriptionTier })
            .from(organizationsTable)
            .where(eq(organizationsTable.id, prop.targetOrgId))
            .limit(1);
          const org = orgRows[0];
          const tier = (org?.subscriptionTier as SubscriptionTier) ?? "initiator";
          if (org && TIER_RANK[tier] >= TIER_RANK.local_org) {
            await tx
              .update(organizationsTable)
              .set({ isCouncilMember: true })
              .where(eq(organizationsTable.id, prop.targetOrgId));
            seatGrant = "granted";
            grantedTier = tier;
          } else {
            // Org no longer meets the bar (or vanished): skip the grant.
            // The proposal still records as "passed" (the council's decision
            // stands), but no seat is conferred. Flagged below for follow-up.
            // grantedTier reflects the org's actual tier ONLY when the org row
            // still exists; if the org is gone there is no tier to report, so
            // null it out and rely on the orgMissing discriminator in the log.
            seatGrant = "skipped_tier_too_low";
            grantedTier = org ? tier : null;
            orgMissing = !org;
          }
        }
        return { closed, seatGrant, grantedTier, orgMissing, targetOrgId: prop?.targetOrgId ?? null };
      });
      const result = txOutcome.closed;
      if (!result.length) {
        res.status(404).json({ error: "proposal_not_found_or_already_closed" });
        return;
      }
      const closedProp = result[0];
      if (txOutcome.seatGrant === "skipped_tier_too_low") {
        // Record/flag: the council passed the application but the org had
        // dropped below local_org tier by close time, so the seat was NOT
        // granted. Surfaced in logs for governance follow-up.
        req.log?.warn(
          {
            proposalId: closedProp.id,
            slug,
            targetOrgId: txOutcome.targetOrgId,
            // null when the org row is gone (see orgMissing); otherwise the
            // org's actual tier at close time.
            orgTier: txOutcome.grantedTier,
            orgMissing: txOutcome.orgMissing,
            requiredTier: "local_org",
          },
          "Council seat NOT granted at close: org below tier bar or missing (proposal passed but seat withheld)",
        );
      }
      req.log?.info(
        {
          proposalId: closedProp.id,
          slug,
          decision: parsed.data.decision,
          seatGrant: txOutcome.seatGrant,
        },
        "Council proposal closed",
      );
      publishEvent("network.proposal_closed", {
        proposalSlug: slug,
        proposalId: result[0].id,
        decision: parsed.data.decision,
      });
      // Public ledger: governance decisions are first-class transparency
      // events. They're already public on /council, so no PII concern.
      const { emitSafe } = await import("../lib/ledger/service.js");
      emitSafe({
        type: "governance_decision",
        actorOrgSlug: "rahmacare-council",
        subject: {
          proposalSlug: slug,
          proposalId: result[0].id,
          decision: parsed.data.decision,
        },
      });
      if (txOutcome.seatGrant === "skipped_tier_too_low") {
        res.json({
          ok: true,
          seatGranted: false,
          seatWithheld: "tier_too_low",
          messageEn:
            "Proposal closed as passed, but the council seat was NOT granted: the organization no longer meets the Local Organization tier or higher.",
          messageAr:
            "تَم إغلاق المُقتَرَح كَمَقبول، لكِن لَم يُمنَح مَقعَد المجلس: لَم تَعُد المُنَظَّمة تَستَوفي مُستَوى «مُنَظَّمة مَحَلِّيّة» أَو أَعلى.",
        });
        return;
      }
      res.json({
        ok: true,
        ...(txOutcome.seatGrant === "granted" ? { seatGranted: true } : {}),
      });
    } catch (err) {
      req.log?.error({ err }, "Failed to close proposal");
      res.status(500).json({ error: "Failed to close proposal" });
    }
  },
);

export default router;
