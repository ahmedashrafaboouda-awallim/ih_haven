import crypto from "node:crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  pool,
  db,
  activityLogsTable,
  getMigrationHistory,
  markMigrationFailureResolved,
  unresolveMigrationFailure,
  backfillAppliedAtFromBootHistory,
} from "@workspace/db";
import {
  requireAuth,
  requirePermission,
  type AuthedRequest,
} from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";

const router = Router();

// Admin-only diagnostics endpoints. Currently surfaces the migration ledger
// (drizzle.__drizzle_migrations) plus a flag marking which rows were applied
// during the most recent boot, so admins can audit deploys without grepping
// stdout.
router.get(
  "/migrations",
  requireAuth,
  requirePermission("diagnostics:read"),
  async (_req, res) => {
    const history = await getMigrationHistory(pool);
    res.json(history);
  },
);

// Acknowledge a recorded migration failure once the underlying issue has
// been resolved (e.g. the migration has since re-applied successfully on a
// later boot). The row is kept around so the audit trail survives — only
// its `resolved_at` column is stamped. Idempotent: re-resolving a row
// preserves the original timestamp rather than overwriting history.
router.post(
  "/migration-failures/:id/resolve",
  requireAuth,
  requirePermission("diagnostics:write"),
  async (req, res) => {
    const rawId = req.params.id;
    const idStr = Array.isArray(rawId) ? rawId[0] : rawId;
    const id = Number.parseInt(idStr ?? "", 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(404).json({ error: "Failure not found" });
      return;
    }
    const actor = (req as AuthedRequest).user;
    const result = await markMigrationFailureResolved(pool, id, actor.id);
    if (result == null) {
      res.status(404).json({ error: "Failure not found" });
      return;
    }
    // Mirror the resolve action into the central audit log so it shows
    // up alongside other admin actions in the audit feed and admins can
    // filter by `migration_failure_resolved` to see who toggled which
    // failure when. Best-effort: we don't fail the response on an audit
    // insert error since the underlying state has already been updated.
    try {
      await db.insert(activityLogsTable).values({
        id: crypto.randomUUID(),
        action: "migration_failure_resolved",
        description: `${actor.name} marked migration failure #${id} as resolved`,
        actorId: actor.id,
        actorName: actor.name,
        metadata: JSON.stringify({
          failureId: id,
          resolvedAt: result.resolvedAt,
          // The original resolver may differ from this admin when a
          // double-click hits an already-resolved row — surface the
          // recorded resolver too so the audit row reflects who
          // actually owns the acknowledgement.
          recordedResolverUserId: result.resolvedByUserId,
        }),
      });
    } catch (err) {
      logger.warn(
        { id, err },
        "Failed to write audit log for resolve of migration failure",
      );
    }
    // The resolved_by_user_id returned may differ from actor.id when a
    // second admin clicks "Mark resolved" on an already-resolved row —
    // the COALESCE in markMigrationFailureResolved preserves the original
    // resolver. Pull the matching name (it's almost always actor.name,
    // but fall back to null when the original resolver has been deleted
    // or when the row was resolved before tracking was added).
    const resolvedByName =
      result.resolvedByUserId === actor.id ? actor.name : null;
    res.json({
      id,
      resolvedAt: result.resolvedAt,
      resolvedByUserId: result.resolvedByUserId,
      resolvedByName,
    });
  },
);

// Reopen a previously-resolved migration failure. Used by the diagnostics
// UI's "Unresolve" affordance so an admin who clicked "Mark resolved" by
// mistake (or who is reacting to the underlying issue resurfacing on a
// later boot) can flip the row back to red without going to the database.
// Idempotent: calling on an already-open row succeeds without changing
// anything. The previous resolved timestamp is preserved as an entry in
// `resolution_history` so the toggle audit trail survives the round trip.
router.post(
  "/migration-failures/:id/unresolve",
  requireAuth,
  requirePermission("diagnostics:write"),
  async (req, res) => {
    const rawId = req.params.id;
    const idStr = Array.isArray(rawId) ? rawId[0] : rawId;
    const id = Number.parseInt(idStr ?? "", 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(404).json({ error: "Failure not found" });
      return;
    }
    const actor = (req as AuthedRequest).user;
    const result = await unresolveMigrationFailure(pool, id, actor.id);
    if (!result.ok) {
      res.status(404).json({ error: "Failure not found" });
      return;
    }
    // Mirror the unresolve action into the central audit log too so the
    // toggle history is auditable from the same feed admins already
    // monitor for other administrative actions. Best-effort: log a
    // warning rather than 5xx if the audit insert blows up.
    try {
      await db.insert(activityLogsTable).values({
        id: crypto.randomUUID(),
        action: "migration_failure_unresolved",
        description: `${actor.name} reopened migration failure #${id}`,
        actorId: actor.id,
        actorName: actor.name,
        metadata: JSON.stringify({ failureId: id }),
      });
    } catch (err) {
      logger.warn(
        { id, err },
        "Failed to write audit log for unresolve of migration failure",
      );
    }
    res.json({ id, resolvedAt: null });
  },
);

// Rate-limit the refine endpoint to at most 5 calls per minute per IP.
// This is a server-wide guard against admins accidentally hammering the
// backfill in a tight loop; the underlying SQL is cheap but still runs
// a full-table update on the migration ledger.
const refineLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests — try again after 60 seconds" },
});

// Re-run the apply-time backfill with refineApproximate=true so admins
// can tighten existing approximate timestamps when new boot rows have
// accumulated since the original stamp. Never touches 'exact' rows.
router.post(
  "/migrations/refine-apply-times",
  requireAuth,
  requirePermission("diagnostics:write"),
  refineLimiter,
  async (req, res) => {
    const actor = (req as AuthedRequest).user;
    const refined = await backfillAppliedAtFromBootHistory(pool, {
      refineApproximate: true,
    });
    // Mirror the action into the central audit log so it shows up
    // alongside other admin actions. Best-effort: don't fail the
    // response on an audit insert error.
    try {
      await db.insert(activityLogsTable).values({
        id: crypto.randomUUID(),
        action: "migration_apply_times_refined",
        description: `${actor.name} re-ran the apply-time backfill (${refined} row(s) refined)`,
        actorId: actor.id,
        actorName: actor.name,
        metadata: JSON.stringify({ refined }),
      });
    } catch (err) {
      logger.warn(
        { err },
        "Failed to write audit log for apply-time refinement",
      );
    }
    res.json({ refined });
  },
);

export default router;
