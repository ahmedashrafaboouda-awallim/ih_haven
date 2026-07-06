import { Router } from "express";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { z } from "zod";
import PDFDocument from "pdfkit";
import { processBidiText } from "../lib/arabic-shaper.js";
import { ensureAmiriFont } from "../lib/pdf-font-downloader.js";
import {
  db,
  dsarRequestsTable,
  activityLogsTable,
  type DsarRequest,
} from "@workspace/db";
import { requireAuth, requireRole, type AuthedRequest } from "../middlewares/auth.js";
import { crisisAwareLimiter } from "../lib/crisis-aware-limiter.js";
import {
  buildExportBundle,
  hardDeleteUser,
  DSAR_GRACE_DAYS,
  DSAR_DOWNLOAD_TTL_HOURS,
  DsarPartialExportError,
  type DsarExportBundle,
} from "../lib/dsar.js";
import { logger } from "../lib/logger.js";
import { publishEvent } from "../lib/events.js";
import { getJSON, setJSON, del } from "../lib/cache.js";

const router: Router = Router();

const readLimiter = crisisAwareLimiter({ baseMax: 60 });
const writeLimiter = crisisAwareLimiter({ baseMax: 5 });

// Generated export bundles live in the SHARED cache (Redis when configured,
// else an in-process fallback), keyed by the sha256 of the download token, with
// a TTL aligned to the row's download_expires_at. Shared storage is REQUIRED so
// GET /download works no matter which autoscaled instance served POST /export —
// a per-process Map would 404 on any other instance. Re-exportable on expiry.
const bundleKey = (tokenHash: string) => `dsar:bundle:${tokenHash}`;

function logActivity(
  actorId: string,
  action: string,
  metadata: Record<string, unknown> = {},
): Promise<unknown> {
  return db.insert(activityLogsTable).values({
    id: randomUUID(),
    actorId,
    action,
    description: action,
    metadata: JSON.stringify(metadata),
  });
}

function serializeRequest(r: DsarRequest) {
  return {
    id: r.id,
    kind: r.kind,
    status: r.status,
    requestedAt: r.requestedAt,
    resolvedAt: r.resolvedAt,
    graceUntil: r.graceUntil,
    downloadAvailable: Boolean(r.downloadTokenHash) && (r.downloadExpiresAt?.getTime() ?? 0) > Date.now(),
    downloadExpiresAt: r.downloadExpiresAt,
    notes: r.notes,
  };
}

// ─── User-facing endpoints ───────────────────────────────────────────────

router.get("/my-requests", requireAuth, readLimiter, async (req: AuthedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(dsarRequestsTable)
      .where(eq(dsarRequestsTable.userId, req.user.id))
      .orderBy(desc(dsarRequestsTable.requestedAt))
      .limit(50);
    res.json({ requests: rows.map(serializeRequest) });
  } catch (err) {
    req.log?.error({ err }, "Failed to list DSAR requests");
    res.status(500).json({ error: "Failed to list DSAR requests" });
  }
});

router.post("/export", requireAuth, writeLimiter, async (req: AuthedRequest, res) => {
  // Declared before the try so the partial-export failure handler (catch) can
  // target this exact request row.
  const id = randomUUID();
  try {
    const now = new Date();
    const downloadExpiresAt = new Date(now.getTime() + DSAR_DOWNLOAD_TTL_HOURS * 3600_000);

    await db.insert(dsarRequestsTable).values({
      id,
      userId: req.user.id,
      kind: "export",
      status: "pending",
      requestedAt: now,
    });

    const bundle = await buildExportBundle(req.user.id);
    const bytesEstimate = String(JSON.stringify(bundle).length);

    const downloadToken = randomBytes(32).toString("base64url");
    const downloadTokenHash = createHash("sha256").update(downloadToken).digest("hex");
    await setJSON(bundleKey(downloadTokenHash), bundle, DSAR_DOWNLOAD_TTL_HOURS * 3600);

    await db
      .update(dsarRequestsTable)
      .set({
        status: "ready",
        resolvedAt: new Date(),
        downloadTokenHash,
        downloadExpiresAt,
        bytesEstimate,
      })
      .where(eq(dsarRequestsTable.id, id));

    await logActivity(req.user.id, "dsar.export.created", {
      requestId: id,
      tablesScanned: bundle.inventoryCount,
      sectionsReturned: bundle.sections.length,
    });

    res.status(201).json({
      requestId: id,
      downloadUrl: `/api/privacy/download/${downloadToken}`,
      expiresAt: downloadExpiresAt.toISOString(),
      sectionsReturned: bundle.sections.length,
      tablesScanned: bundle.inventoryCount,
      bytesEstimate,
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to create export");
    // If pagination surfaced a page failure, mark the request `failed`
    // (rather than leaving it `pending`) so the user sees a clear
    // status and the queue does not look stuck. Any prior `pending`
    // row for this attempt is updated by user_id+kind+status filter.
    if (err instanceof DsarPartialExportError) {
      try {
        await db
          .update(dsarRequestsTable)
          .set({
            status: "failed",
            resolvedAt: new Date(),
            notes: `partial_export: ${err.table}.${err.column} page ${err.page}`,
          })
          // Target ONLY the export row this request created (id from line ~96),
          // never a different concurrent pending export of the same user.
          .where(eq(dsarRequestsTable.id, id));
      } catch (updateErr) {
        req.log?.error({ err: updateErr }, "Failed to mark export as failed");
      }
      res.status(500).json({
        error: "export_incomplete",
        detail: `Export failed on ${err.table} (page ${err.page}); admin notified.`,
      });
      return;
    }
    res.status(500).json({ error: "Failed to create export" });
  }
});

router.get("/download/:token", requireAuth, readLimiter, async (req: AuthedRequest, res) => {
  try {
    const raw = String(req.params.token || "");
    if (raw.length < 16 || raw.length > 200) {
      res.status(400).json({ error: "invalid_token" });
      return;
    }
    const hash = createHash("sha256").update(raw).digest("hex");
    const bundle = await getJSON<DsarExportBundle>(bundleKey(hash));
    if (!bundle) {
      res.status(404).json({ error: "download_expired" });
      return;
    }
    if (bundle.userId !== req.user.id) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    // Build the response body FIRST, BEFORE consuming the one-time token.
    // bundle is held by reference, so the later cache.delete cannot
    // affect it. If body generation fails (e.g. PDF rendering throws), we
    // return 500 WITHOUT burning the token, so the user can retry — rather
    // than consuming the token and leaving them permanently unable to download.
    const format = req.query.format;
    let responseBody: string | Buffer | object;
    let contentType: string;
    let ext: string;
    if (format === "csv") {
      responseBody = convertBundleToCsv(bundle);
      contentType = "text/csv; charset=utf-8";
      ext = "csv";
    } else if (format === "pdf") {
      try {
        responseBody = await convertBundleToPdf(bundle);
      } catch (pdfErr) {
        req.log?.error({ err: pdfErr }, "Failed to generate PDF for DSAR bundle");
        res.status(500).json({ error: "Failed to generate PDF bundle" });
        return;
      }
      contentType = "application/pdf";
      ext = "pdf";
    } else {
      responseBody = bundle;
      contentType = "application/json";
      ext = "json";
    }

    // Body generated successfully — NOW consume the one-time token: invalidate
    // the cache entry and clear the download_token_hash on the row, so any
    // retry of this URL gets download_expired.
    await del(bundleKey(hash));
    await db
      .update(dsarRequestsTable)
      .set({
        status: "downloaded",
        downloadTokenHash: null,
        downloadExpiresAt: null,
      })
      .where(
        and(
          eq(dsarRequestsTable.userId, req.user.id),
          eq(dsarRequestsTable.downloadTokenHash, hash),
        ),
      );
    await logActivity(req.user.id, "dsar.export.downloaded", { hash: hash.slice(0, 8) });

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="rahmacare-data-${req.user.id.slice(0, 8)}.${ext}"`,
    );
    res.setHeader("Content-Type", contentType);
    if (ext === "json") {
      res.json(responseBody);
    } else {
      res.send(responseBody);
    }
  } catch (err) {
    req.log?.error({ err }, "Failed to deliver DSAR bundle");
    res.status(500).json({ error: "Failed to deliver DSAR bundle" });
  }
});

router.post("/delete", requireAuth, writeLimiter, async (req: AuthedRequest, res) => {
  try {
    const existing = await db
      .select()
      .from(dsarRequestsTable)
      .where(
        and(
          eq(dsarRequestsTable.userId, req.user.id),
          eq(dsarRequestsTable.kind, "delete"),
          eq(dsarRequestsTable.status, "scheduled_delete"),
        ),
      )
      .limit(1);
    if (existing[0]) {
      res.status(409).json({
        error: "delete_already_scheduled",
        requestId: existing[0].id,
        graceUntil: existing[0].graceUntil,
      });
      return;
    }
    const id = randomUUID();
    const now = new Date();
    const graceUntil = new Date(now.getTime() + DSAR_GRACE_DAYS * 24 * 3600_000);
    await db.insert(dsarRequestsTable).values({
      id,
      userId: req.user.id,
      kind: "delete",
      status: "scheduled_delete",
      requestedAt: now,
      graceUntil,
    });
    await logActivity(req.user.id, "dsar.delete.scheduled", { requestId: id, graceDays: DSAR_GRACE_DAYS });
    res.status(201).json({
      requestId: id,
      graceUntil: graceUntil.toISOString(),
      graceDays: DSAR_GRACE_DAYS,
      cancellable: true,
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to schedule deletion");
    res.status(500).json({ error: "Failed to schedule deletion" });
  }
});

router.post("/delete/:id/cancel", requireAuth, writeLimiter, async (req: AuthedRequest, res) => {
  try {
    // Cancel is only valid while the grace window is still open. After
    // grace_until passes the sweep may run at any moment, so we reject
    // the cancel deterministically rather than racing the sweep.
    const now = new Date();
    const result = await db
      .update(dsarRequestsTable)
      .set({ status: "cancelled", resolvedAt: now })
      .where(
        and(
          eq(dsarRequestsTable.id, String(req.params.id)),
          eq(dsarRequestsTable.userId, req.user.id),
          eq(dsarRequestsTable.status, "scheduled_delete"),
          gt(dsarRequestsTable.graceUntil, now),
        ),
      )
      .returning({ id: dsarRequestsTable.id });
    if (!result.length) {
      // Surface a more helpful error: distinguish "already past grace" from
      // "no such request" so the UI can explain.
      const stillExists = await db
        .select({ id: dsarRequestsTable.id, graceUntil: dsarRequestsTable.graceUntil })
        .from(dsarRequestsTable)
        .where(
          and(
            eq(dsarRequestsTable.id, String(req.params.id)),
            eq(dsarRequestsTable.userId, req.user.id),
          ),
        )
        .limit(1);
      if (stillExists[0]?.graceUntil && stillExists[0].graceUntil <= now) {
        res.status(409).json({ error: "grace_period_expired" });
        return;
      }
      res.status(404).json({ error: "not_found_or_not_cancellable" });
      return;
    }
    await logActivity(req.user.id, "dsar.delete.cancelled", { requestId: result[0].id });
    res.json({ ok: true });
  } catch (err) {
    req.log?.error({ err }, "Failed to cancel deletion");
    res.status(500).json({ error: "Failed to cancel deletion" });
  }
});

// ─── Admin endpoints ─────────────────────────────────────────────────────

router.get(
  "/admin/dsar",
  requireAuth,
  requireRole("super_admin"),
  readLimiter,
  async (req, res) => {
    try {
      const rows = await db
        .select()
        .from(dsarRequestsTable)
        .orderBy(desc(dsarRequestsTable.requestedAt))
        .limit(200);
      res.json({ requests: rows.map(serializeRequest) });
    } catch (err) {
      req.log?.error({ err }, "Failed to list DSAR queue");
      res.status(500).json({ error: "Failed to list DSAR queue" });
    }
  },
);

const adminActSchema = z.object({
  action: z.enum(["force_resolve", "cancel"]),
});

router.post(
  "/admin/dsar/:id",
  requireAuth,
  requireRole("super_admin"),
  writeLimiter,
  async (req: AuthedRequest, res) => {
    const parsed = adminActSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
      return;
    }
    try {
      const rows = await db
        .select()
        .from(dsarRequestsTable)
        .where(eq(dsarRequestsTable.id, String(req.params.id)))
        .limit(1);
      const r = rows[0];
      if (!r) {
        res.status(404).json({ error: "not_found" });
        return;
      }
      if (parsed.data.action === "cancel") {
        await db
          .update(dsarRequestsTable)
          .set({ status: "cancelled", resolvedAt: new Date() })
          .where(eq(dsarRequestsTable.id, r.id));
        await logActivity(req.user.id, "dsar.admin.cancelled", { requestId: r.id, targetUserId: r.userId });
        res.json({ ok: true });
        return;
      }
      // force_resolve — execute deletion immediately for delete kind
      if (r.kind !== "delete") {
        res.status(400).json({ error: "force_resolve_only_supports_delete" });
        return;
      }
      if (!r.userId) {
        // Already anonymized by a prior sweep — nothing to do.
        res.status(409).json({ error: "user_already_deleted" });
        return;
      }
      const result = await hardDeleteUser(r.userId);
      await db
        .update(dsarRequestsTable)
        .set({ status: "completed", resolvedAt: new Date(), graceUntil: null })
        .where(eq(dsarRequestsTable.id, r.id));
      await logActivity(req.user.id, "dsar.admin.force_resolved", {
        requestId: r.id,
        targetUserId: r.userId,
        deletedTables: result.deletedTables,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      req.log?.error({ err }, "Failed to act on DSAR request");
      res.status(500).json({ error: "Failed to act on DSAR request" });
    }
  },
);

// ─── Daily sweep ─────────────────────────────────────────────────────────

let sweepInterval: NodeJS.Timeout | null = null;
let sweepInFlight = false;

export async function sweepExpiredDsar(): Promise<{ swept: number }> {
  if (sweepInFlight) return { swept: 0 };
  sweepInFlight = true;
  try {
    const now = new Date();
    const due = await db
      .select()
      .from(dsarRequestsTable)
      .where(
        and(
          eq(dsarRequestsTable.kind, "delete"),
          eq(dsarRequestsTable.status, "scheduled_delete"),
          lt(dsarRequestsTable.graceUntil, now),
        ),
      );
    let swept = 0;
    for (const r of due) {
      try {
        if (!r.userId) {
          // Already anonymized — mark as completed and skip.
          await db
            .update(dsarRequestsTable)
            .set({ status: "completed", resolvedAt: new Date(), graceUntil: null })
            .where(eq(dsarRequestsTable.id, r.id));
          continue;
        }
        const result = await hardDeleteUser(r.userId);
        await db
          .update(dsarRequestsTable)
          .set({ status: "completed", resolvedAt: new Date(), graceUntil: null })
          .where(eq(dsarRequestsTable.id, r.id));
        publishEvent("dsar.deleted", {
          requestId: r.id,
          deletedTables: result.deletedTables,
        });
        swept += 1;
        logger.info(
          { requestId: r.id, deletedTables: result.deletedTables },
          "DSAR sweep: hard-deleted user",
        );
      } catch (err) {
        await db
          .update(dsarRequestsTable)
          .set({ status: "failed", notes: String(err).slice(0, 500) })
          .where(eq(dsarRequestsTable.id, r.id));
        logger.error({ err, requestId: r.id }, "DSAR sweep failed for request");
      }
    }
    return { swept };
  } finally {
    sweepInFlight = false;
  }
}

export function startDsarSweep(): void {
  if (sweepInterval) return;
  // Hourly sweep is plenty granular for a 7-day grace window. First run is
  // delayed 60s so app boot isn't blocked on a database round-trip.
  sweepInterval = setInterval(() => {
    sweepExpiredDsar().catch((err) => logger.error({ err }, "DSAR sweep tick failed"));
  }, 60 * 60 * 1000);
  setTimeout(() => {
    sweepExpiredDsar().catch((err) => logger.error({ err }, "DSAR sweep first run failed"));
  }, 60_000);
}

function escapeCsvValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") return `"${JSON.stringify(val).replace(/"/g, '""')}"`;
  return `"${String(val).replace(/"/g, '""')}"`;
}

function convertBundleToCsv(bundle: DsarExportBundle): string {
  let csv = "";

  // User Profile
  csv += "=== USER PROFILE ===\n";
  if (bundle.user) {
    const keys = Object.keys(bundle.user);
    csv += keys.map(escapeCsvValue).join(",") + "\n";
    csv += keys.map((k) => (bundle.user as Record<string, unknown>)[k]).map(escapeCsvValue).join(",") + "\n";
  } else {
    csv += "No profile found\n";
  }
  csv += "\n";

  // Organizations
  csv += "=== ORGANIZATIONS ===\n";
  if (bundle.organizations && bundle.organizations.length > 0) {
    const keys = Object.keys(bundle.organizations[0] as Record<string, unknown>);
    csv += keys.map(escapeCsvValue).join(",") + "\n";
    for (const org of bundle.organizations) {
      csv += keys.map((k) => org[k]).map(escapeCsvValue).join(",") + "\n";
    }
  } else {
    csv += "No organizations found\n";
  }
  csv += "\n";

  // Sections/Tables
  for (const section of bundle.sections) {
    csv += `=== TABLE: ${section.table} (Matched on: ${section.matchedOn}) ===\n`;
    if (section.rows && section.rows.length > 0) {
      const keys = Object.keys(section.rows[0] as Record<string, unknown>);
      csv += keys.map(escapeCsvValue).join(",") + "\n";
      for (const row of section.rows) {
        csv += keys.map((k) => row[k]).map(escapeCsvValue).join(",") + "\n";
      }
    } else {
      csv += "No rows found\n";
    }
    csv += "\n";
  }

  // Sovereign / DID-keyed data the subject can access elsewhere (disclosed, not
  // silently omitted) — mirrors the JSON bundle's `disclosures[]`.
  csv += "=== SOVEREIGN / DID-KEYED DATA (governed separately — see access path) ===\n";
  if (bundle.disclosures && bundle.disclosures.length > 0) {
    csv += ["table", "reason", "accessVia", "note"].map(escapeCsvValue).join(",") + "\n";
    for (const d of bundle.disclosures) {
      csv += [d.table, d.reason, d.accessVia, d.noteEn].map(escapeCsvValue).join(",") + "\n";
    }
  } else {
    csv += "None\n";
  }
  csv += "\n";

  return csv;
}

async function convertBundleToPdf(bundle: DsarExportBundle): Promise<Buffer> {
  const fontPath = await ensureAmiriFont();

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", (err) => reject(err));

    // Register and use Amiri font for Arabic text shaping support
    doc.registerFont("Amiri", fontPath);
    doc.font("Amiri");

    // Cover Title
    doc.fontSize(24).fillColor("#1f2937").text(processBidiText("RahmaCare Data Subject Access Request (DSAR)"), { align: "center" });
    doc.moveDown();
    doc.fontSize(12).fillColor("#4b5563").text(processBidiText(`Export Generated At: ${bundle.generatedAt}`), { align: "center" });
    doc.text(processBidiText(`User ID: ${bundle.userId}`), { align: "center" });
    doc.moveDown(2);

    // Section 1: User Profile
    doc.fontSize(16).fillColor("#111827").text(processBidiText("1. User Profile"), { underline: true });
    doc.moveDown(0.5);
    if (bundle.user) {
      for (const [key, val] of Object.entries(bundle.user)) {
        doc.fontSize(10).fillColor("#374151").text(processBidiText(`  • ${key}: ${val}`));
      }
    } else {
      doc.fontSize(10).fillColor("#9ca3af").text(processBidiText("  No profile found."));
    }
    doc.moveDown(1.5);

    // Section 2: Organizations
    doc.fontSize(16).fillColor("#111827").text(processBidiText("2. Organizations"), { underline: true });
    doc.moveDown(0.5);
    if (bundle.organizations && bundle.organizations.length > 0) {
      for (const org of bundle.organizations) {
        const orgLabel = processBidiText(`  Organization: ${org.name_en || org.name_ar || org.slug || org.id}`);
        doc.fontSize(12).fillColor("#1f2937").text(orgLabel);
        for (const [key, val] of Object.entries(org)) {
          doc.fontSize(10).fillColor("#4b5563").text(processBidiText(`    - ${key}: ${val}`));
        }
        doc.moveDown(0.5);
      }
    } else {
      doc.fontSize(10).fillColor("#9ca3af").text(processBidiText("  No organizations found."));
    }
    doc.moveDown(1.5);

    // Section 3: User Data Tables
    doc.fontSize(16).fillColor("#111827").text(processBidiText("3. User Data Tables"), { underline: true });
    doc.moveDown(0.5);
    for (const sec of bundle.sections) {
      doc.fontSize(12).fillColor("#111827").text(processBidiText(`  Table: ${sec.table} (Matched on: ${sec.matchedOn}, ${sec.rowCount} row(s))`));
      doc.moveDown(0.2);
      for (let i = 0; i < sec.rows.length; i++) {
        doc.fontSize(9).fillColor("#1f2937").text(processBidiText(`    [Row ${i + 1}]`));
        for (const [key, val] of Object.entries(sec.rows[i])) {
          const valStr = typeof val === "object" ? JSON.stringify(val) : String(val);
          doc.fontSize(8).fillColor("#4b5563").text(processBidiText(`      ${key}: ${valStr}`), { width: 450 });
        }
        doc.moveDown(0.3);
      }
      doc.moveDown(1);
    }

    // Section 4: Sovereign / DID-keyed data (disclosed, governed separately)
    doc.fontSize(16).fillColor("#111827").text(processBidiText("4. Sovereign / DID-Keyed Data (Governed Separately)"), { underline: true });
    doc.moveDown(0.5);
    if (bundle.disclosures && bundle.disclosures.length > 0) {
      for (const d of bundle.disclosures) {
        doc.fontSize(11).fillColor("#1f2937").text(processBidiText(`  ${d.table} — ${d.reason}`));
        doc.fontSize(9).fillColor("#4b5563").text(processBidiText(`    Access: ${d.accessVia}`), { width: 450 });
        doc.fontSize(9).fillColor("#4b5563").text(processBidiText(`    ${d.noteEn}`), { width: 450 });
        doc.fontSize(9).fillColor("#4b5563").text(processBidiText(`    ${d.noteAr}`), { width: 450 });
        doc.moveDown(0.4);
      }
    } else {
      doc.fontSize(10).fillColor("#9ca3af").text(processBidiText("  None."));
    }

    doc.end();
  });
}

export default router;
