import { Router } from "express";
import { z } from "zod/v4";
import { db, assignmentsTable, casesTable, respondersTable, activityLogsTable, organizationMembersTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth, requirePermission } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";

const router = Router();

// Canonical assignment-status set. The DB column is a plain varchar (no
// pgEnum), so the status here is validated in-app. Derived from: the schema
// default ("active") + POST insert ("active"); the PATCH activity-log branch
// keying off "completed"/"cancelled"; the generated AssignmentStatus const
// ({ active, completed, cancelled }); and the dashboard Assignments view
// (STATUS_COLORS keys + the only actions it sends are completed/cancelled).
const ASSIGNMENT_STATUSES = ["active", "completed", "cancelled"] as const;
const assignmentStatusSchema = z.enum(ASSIGNMENT_STATUSES);

router.get("/", requireAuth, requirePermission("assignments:read"), async (req, res) => {
  const { caseId, responderId, status } = req.query as Record<string, string>;
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 200);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  const conditions = [];
  if (caseId) conditions.push(eq(assignmentsTable.caseId, caseId));
  if (responderId) conditions.push(eq(assignmentsTable.responderId, responderId));
  if (status) conditions.push(eq(assignmentsTable.status, status));

  const rows = conditions.length > 0
    ? await db.select().from(assignmentsTable).where(and(...conditions)).orderBy(desc(assignmentsTable.createdAt)).limit(limit).offset(offset)
    : await db.select().from(assignmentsTable).orderBy(desc(assignmentsTable.createdAt)).limit(limit).offset(offset);
  res.json(rows);
});

router.post("/", requireAuth, requirePermission("assignments:write"), async (req, res) => {
  const user = (req as unknown as { user: { id: string; name: string } }).user;
  const { caseId, responderId, notes } = req.body;
  if (!caseId || !responderId) {
    res.status(400).json({ error: "Bad Request", message: "caseId and responderId are required" });
    return;
  }
  if (notes !== undefined && notes !== null && (typeof notes !== "string" || notes.length > 5000)) {
    res.status(400).json({ error: "Bad Request", message: "notes must be a string up to 5000 characters" });
    return;
  }

  const [responder] = await db.select().from(respondersTable).where(eq(respondersTable.id, responderId)).limit(1);
  if (!responder) {
    res.status(404).json({ error: "Not Found", message: "Responder not found" });
    return;
  }

  // Query the active organization ID of the responder
  let responderOrgId: string | null = null;
  if (responder.userId) {
    const [memberRow] = await db
      .select({ orgId: organizationMembersTable.organizationId })
      .from(organizationMembersTable)
      .where(
        and(
          eq(organizationMembersTable.userId, responder.userId),
          eq(organizationMembersTable.status, "active"),
        ),
      )
      .orderBy(desc(organizationMembersTable.joinedAt))
      .limit(1);
    if (memberRow?.orgId) {
      responderOrgId = memberRow.orgId;
    }
  }

  // Verify the case exists before the transaction — otherwise the assignment
  // insert hits a FK violation and 500s (symmetric with the responder check).
  const [caseRow] = await db.select({ id: casesTable.id }).from(casesTable).where(eq(casesTable.id, caseId)).limit(1);
  if (!caseRow) {
    res.status(404).json({ error: "Not Found", message: "Case not found" });
    return;
  }

  const now = new Date();
  const id = generateId();
  // Assignment insert + case status flip + activity log run inside one
  // transaction so they commit or roll back together — a crash can no longer
  // leave an 'active' assignment with the case still in its old status (or
  // vice versa).
  //
  // NOTE: this does NOT prevent a case from receiving multiple concurrent
  // (co-)responder assignments. Whether duplicate active assignments should be
  // rejected (e.g. a partial unique index / 409-on-duplicate) is a deferred
  // product decision and intentionally left out here.
  await db.transaction(async (tx) => {
    await tx.insert(assignmentsTable).values({
      id,
      caseId,
      responderId,
      responderName: responder.name,
      assignedById: user.id,
      assignedByName: user.name,
      organizationId: responderOrgId,
      status: "active",
      notes: notes || null,
      createdAt: now,
      updatedAt: now,
    });

    await tx.update(casesTable).set({ status: "assigned", updatedAt: now }).where(eq(casesTable.id, caseId));

    await tx.insert(activityLogsTable).values({
      id: generateId(),
      caseId,
      action: "case_assigned",
      description: `Case assigned to ${responder.name}`,
      actorId: user.id,
      actorName: user.name,
      metadata: JSON.stringify({ responderId, responderName: responder.name }),
      createdAt: now,
    });
  });

  const [created] = await db.select().from(assignmentsTable).where(eq(assignmentsTable.id, id)).limit(1);
  res.status(201).json(created);
});

router.patch("/:id", requireAuth, requirePermission("assignments:write"), async (req, res) => {
  const id = String(req.params.id);
  const user = (req as unknown as { user: { id: string; name: string } }).user;
  const { status, notes, completionOutcome } = req.body;

  // Validate the status against the canonical set before touching the DB so an
  // unknown value can never land in the column (it has no pgEnum guard).
  if (status !== undefined) {
    const parsedStatus = assignmentStatusSchema.safeParse(status);
    if (!parsedStatus.success) {
      res.status(400).json({
        error: "ValidationFailed",
        message: {
          ar: "حالة التكليف غير صالحة.",
          en: "Invalid assignment status.",
        },
      });
      return;
    }
  }

  // Free-text columns have no DB length guard, so bound them here before they
  // can land in the row (mirrors the POST notes check).
  if (notes !== undefined && notes !== null && (typeof notes !== "string" || notes.length > 5000)) {
    res.status(400).json({ error: "Bad Request", message: "notes must be a string up to 5000 characters" });
    return;
  }
  if (
    completionOutcome !== undefined &&
    completionOutcome !== null &&
    (typeof completionOutcome !== "string" || completionOutcome.length > 5000)
  ) {
    res.status(400).json({ error: "Bad Request", message: "completionOutcome must be a string up to 5000 characters" });
    return;
  }

  const [existing] = await db.select().from(assignmentsTable).where(eq(assignmentsTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Not Found", message: "Assignment not found" });
    return;
  }

  const now = new Date();
  const updates: Partial<typeof assignmentsTable.$inferInsert> = { updatedAt: now };
  if (status !== undefined) updates.status = status;
  if (notes !== undefined) updates.notes = notes;
  if (completionOutcome !== undefined) updates.completionOutcome = completionOutcome;

  // Row UPDATE + activity-log insert run inside one transaction with a
  // status-equality CAS, so a concurrent PATCH that already moved the row
  // cannot be silently overwritten and the log is emitted at most once per
  // real transition. The CAS pins the status we read above; if it changed
  // underneath us, .returning() is empty and we surface 409.
  const isTransition = status !== undefined && status !== existing.status;
  const result = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(assignmentsTable)
      .set(updates)
      .where(
        and(
          eq(assignmentsTable.id, id),
          eq(assignmentsTable.status, existing.status),
        ),
      )
      .returning();
    if (!row) return null;

    // Emit the activity log only when .returning() confirms a real status
    // transition, using the actual prior status for the 'from'.
    if (isTransition && (status === "completed" || status === "cancelled")) {
      await tx.insert(activityLogsTable).values({
        id: generateId(),
        caseId: existing.caseId,
        action: `assignment_${status}`,
        description: `Assignment ${status}`,
        actorId: user.id,
        actorName: user.name,
        metadata: JSON.stringify({ from: existing.status, to: status }),
        createdAt: now,
      });
    }
    return row;
  });

  if (!result) {
    res.status(409).json({
      error: "Conflict",
      message: {
        ar: "تغيّرت حالة التكليف قبل تنفيذ الإجراء. أعِد التحميل.",
        en: "Assignment state changed before the action ran. Reload and retry.",
      },
    });
    return;
  }

  res.json(result);
});

export default router;
