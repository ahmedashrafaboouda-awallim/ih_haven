import { Router } from "express";
import { z } from "zod/v4";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  db,
  missingPersonsTable,
  reunificationMatchesTable,
  caseEventsTable,
  type MissingPerson,
  type ReunificationMatch,
} from "@workspace/db";
import { requireAuth, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";
import { logger } from "../lib/logger.js";
import { runMatchPass } from "../lib/matchEngine.js";
import rateLimit from "express-rate-limit";

const router = Router();

const adminLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const runLimiter = rateLimit({
  windowMs: 60_000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
});

function trackingCodeFor(id: string): string {
  return `REU-${id.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
}

function publicEntrySummary(row: MissingPerson) {
  return {
    id: row.id,
    entryType: row.entryType,
    subjectName: row.subjectName,
    subjectAgeRange: row.subjectAgeRange,
    subjectGender: row.subjectGender,
    lastKnownGov: row.lastKnownGov,
    lastKnownArea: row.lastKnownArea,
    lastSeenDate: row.lastSeenDate,
    relation: row.relation,
    contactName: row.contactPhoneVisible ? row.contactName : "",
    contactPhone: row.contactPhoneVisible ? row.contactPhone : "",
    contactPhoneVisible: row.contactPhoneVisible,
    additionalInfo: row.additionalInfo,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    trackingCode: trackingCodeFor(row.id),
  };
}

function fullEntry(row: MissingPerson) {
  return {
    id: row.id,
    entryType: row.entryType,
    subjectName: row.subjectName,
    subjectAgeRange: row.subjectAgeRange,
    subjectGender: row.subjectGender,
    lastKnownGov: row.lastKnownGov,
    lastKnownArea: row.lastKnownArea,
    lastSeenDate: row.lastSeenDate,
    relation: row.relation,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    contactPhoneVisible: row.contactPhoneVisible,
    additionalInfo: row.additionalInfo,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    trackingCode: trackingCodeFor(row.id),
  };
}

function formatMatch(
  match: ReunificationMatch,
  lf: MissingPerson | undefined,
  ih: MissingPerson | undefined,
  full = false,
) {
  return {
    id: match.id,
    score: Number(match.score),
    scoreBreakdown: match.scoreBreakdown,
    status: match.status,
    reviewedByUserId: match.reviewedByUserId,
    reviewedAt: match.reviewedAt ? match.reviewedAt.toISOString() : null,
    reviewerNote: match.reviewerNote,
    createdAt: match.createdAt.toISOString(),
    updatedAt: match.updatedAt.toISOString(),
    lookingFor: lf ? (full ? fullEntry(lf) : publicEntrySummary(lf)) : null,
    iAmHere: ih ? (full ? fullEntry(ih) : publicEntrySummary(ih)) : null,
  };
}

const listQuerySchema = z.object({
  status: z.enum(["suggested", "confirmed", "rejected", "duplicate"]).optional(),
  minScore: z.coerce.number().min(0).max(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
});

router.get(
  "/",
  adminLimiter,
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const { status, minScore, page, pageSize } = parsed.data;
    const where = [];
    if (status) where.push(eq(reunificationMatchesTable.status, status));
    if (typeof minScore === "number") {
      where.push(gte(reunificationMatchesTable.score, minScore.toFixed(2)));
    }

    const offset = (page - 1) * pageSize;
    const matches = await db
      .select()
      .from(reunificationMatchesTable)
      .where(where.length > 0 ? and(...where) : undefined)
      .orderBy(desc(reunificationMatchesTable.score), desc(reunificationMatchesTable.createdAt))
      .limit(pageSize)
      .offset(offset);

    const totalRow = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(reunificationMatchesTable)
      .where(where.length > 0 ? and(...where) : undefined);
    const total = Number(totalRow[0]?.c ?? 0);

    const entryIds = Array.from(
      new Set(matches.flatMap((m) => [m.lookingForId, m.iAmHereId])),
    );
    const entries =
      entryIds.length > 0
        ? await db
            .select()
            .from(missingPersonsTable)
            .where(inArray(missingPersonsTable.id, entryIds))
        : [];
    const entryMap = new Map(entries.map((e) => [e.id, e] as const));

    res.json({
      matches: matches.map((m) =>
        formatMatch(m, entryMap.get(m.lookingForId), entryMap.get(m.iAmHereId), false),
      ),
      page,
      pageSize,
      total,
    });
  },
);

router.get(
  "/:id",
  adminLimiter,
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const id = String(req.params.id);
    const [match] = await db
      .select()
      .from(reunificationMatchesTable)
      .where(eq(reunificationMatchesTable.id, id))
      .limit(1);
    if (!match) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const entries = await db
      .select()
      .from(missingPersonsTable)
      .where(inArray(missingPersonsTable.id, [match.lookingForId, match.iAmHereId]));
    const entryMap = new Map(entries.map((e) => [e.id, e] as const));
    res.json(
      formatMatch(match, entryMap.get(match.lookingForId), entryMap.get(match.iAmHereId), true),
    );
  },
);

const patchSchema = z.object({
  status: z.enum(["confirmed", "rejected", "duplicate"]),
  reviewerNote: z.string().max(2000).optional(),
});

router.patch(
  "/:id",
  adminLimiter,
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (req, res) => {
    const parsed = patchSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
      return;
    }
    const id = String(req.params.id);
    const user = (req as AuthedRequest).user;
    const [existing] = await db
      .select()
      .from(reunificationMatchesTable)
      .where(eq(reunificationMatchesTable.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: "NotFound" });
      return;
    }
    const now = new Date();
    // All writes run inside one transaction so the match-status update and its
    // confirm side effects (marking both persons 'matched' + emitting case
    // events) commit or roll back together. The status update is a
    // compare-and-set guarded on status='suggested': if zero rows are claimed,
    // another request already reviewed this match, so we bail to a 409 WITHOUT
    // running side effects. A side-effect failure is allowed to throw so the
    // transaction rolls back — we no longer silently catch-and-continue, which
    // previously could leave a "confirmed" match while persons stayed unmatched.
    let updated: ReunificationMatch | undefined;
    await db.transaction(async (tx) => {
      const claimed = await tx
        .update(reunificationMatchesTable)
        .set({
          status: parsed.data.status,
          reviewerNote: parsed.data.reviewerNote ?? null,
          reviewedByUserId: user.id,
          reviewedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(reunificationMatchesTable.id, id),
            eq(reunificationMatchesTable.status, "suggested"),
          ),
        )
        .returning();
      if (claimed.length === 0) {
        return;
      }
      updated = claimed[0];

      if (parsed.data.status === "confirmed") {
        const ids = [existing.lookingForId, existing.iAmHereId];
        await tx
          .update(missingPersonsTable)
          .set({ status: "matched", updatedAt: now })
          .where(inArray(missingPersonsTable.id, ids));
        for (const entryId of ids) {
          const trackingCode = trackingCodeFor(entryId);
          await tx.insert(caseEventsTable).values({
            id: generateId(),
            trackingCode,
            kind: "reunification_match",
            titleAr: "تأكيد تطابق محتمل لمّ شمل",
            titleEn: "Reunification match confirmed",
            bodyAr:
              "أكّد فريق رحمة كير وجود تطابق محتمل بين بلاغك وبلاغ آخر. سيتواصل معك المراجع لاستكمال لمّ الشمل.",
            bodyEn:
              "Rahma Care reviewers confirmed a likely match between your listing and another. The reviewer will reach out to help complete the reunification.",
          });
        }
      }
    });

    if (!updated) {
      res.status(409).json({ error: "Conflict", message: "match already confirmed/processed" });
      return;
    }

    const entries = await db
      .select()
      .from(missingPersonsTable)
      .where(inArray(missingPersonsTable.id, [existing.lookingForId, existing.iAmHereId]));
    const entryMap = new Map(entries.map((e) => [e.id, e] as const));
    res.json(
      formatMatch(updated!, entryMap.get(existing.lookingForId), entryMap.get(existing.iAmHereId), true),
    );
  },
);

router.post(
  "/run",
  runLimiter,
  requireAuth,
  requireRole("super_admin", "org_admin"),
  async (_req, res) => {
    try {
      const result = await runMatchPass();
      res.json({
        newMatches: result.newMatches,
        candidates: result.candidates,
        scanned: result.scanned,
        skippedExisting: result.skippedExisting,
        durationMs: result.durationMs,
      });
    } catch (err) {
      logger.error({ err }, "manual_match_pass_failed");
      res.status(500).json({ error: "MatchPassFailed" });
    }
  },
);

export default router;
