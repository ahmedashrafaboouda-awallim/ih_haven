import { Router } from "express";
import { desc, eq } from "drizzle-orm";
import { db, caseEventsTable } from "@workspace/db";
import rateLimit from "express-rate-limit";
import { isBodyPublic } from "../lib/public-body-redaction.js";

const router = Router();

const readLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const TRACKING_CODE_RE = /^[A-Z]{2,4}-[A-Z0-9-]{4,16}$/;

router.get("/:trackingCode", readLimiter, async (req, res) => {
  const code = String(req.params.trackingCode || "").trim().toUpperCase();
  if (!TRACKING_CODE_RE.test(code)) {
    res.json({ events: [] });
    return;
  }
  const rows = await db
    .select({
      id: caseEventsTable.id,
      kind: caseEventsTable.kind,
      titleAr: caseEventsTable.titleAr,
      titleEn: caseEventsTable.titleEn,
      bodyAr: caseEventsTable.bodyAr,
      bodyEn: caseEventsTable.bodyEn,
      createdAt: caseEventsTable.createdAt,
    })
    .from(caseEventsTable)
    .where(eq(caseEventsTable.trackingCode, code))
    .orderBy(desc(caseEventsTable.createdAt))
    .limit(50);

  res.json({
    events: rows.map((r) => {
      const isSafe = isBodyPublic(r.kind);
      return {
        id: r.id,
        kind: r.kind,
        titleAr: r.titleAr,
        titleEn: r.titleEn,
        // Body is only forwarded when the writer is in the audited
        // safe-list. Everything else is blanked on the wire so the
        // public /track surface can never accidentally leak free-text
        // staff notes, claimer names, or decline reasons.
        bodyAr: isSafe ? r.bodyAr : null,
        bodyEn: isSafe ? r.bodyEn : null,
        bodyIsPublic: isSafe,
        createdAt: r.createdAt.toISOString(),
      };
    }),
  });
});

export default router;
