import { Router } from "express";
import { z } from "zod/v4";
import { db, tasksTable, taskCommentsTable, taskActivityTable } from "@workspace/db";
import { eq, asc, desc, inArray, sql } from "drizzle-orm";
import { requireAuth, requirePermission } from "../middlewares/auth.js";
import { generateId } from "../lib/id.js";

/**
 * Internal task & communication system (staff-only). Kanban board + threaded
 * comments + an immutable activity log. Mounted at /api/tasks. Every route
 * behind requireAuth + requirePermission("tasks:read" | "tasks:write").
 *
 * Status/priority are plain varchars validated here (matching the
 * assignments/cases convention of not using pgEnum).
 */
const router = Router();

const TASK_STATUSES = ["backlog", "todo", "in_progress", "review", "done", "cancelled"] as const;
const TASK_PRIORITIES = ["urgent", "high", "medium", "low"] as const;

type CurrentUser = { id: string; name: string; role: string };
const currentUser = (req: unknown): CurrentUser =>
  (req as { user: CurrentUser }).user;

function serialize(row: typeof tasksTable.$inferSelect) {
  return { ...row, tags: row.tags ? row.tags.split(",").filter(Boolean) : [] };
}

async function logActivity(taskId: string, actor: string, action: string, from = "", to = "") {
  await db.insert(taskActivityTable).values({
    id: generateId(),
    taskId,
    actor: (actor || "system").slice(0, 255),
    action,
    fromValue: String(from).slice(0, 255),
    toValue: String(to).slice(0, 255),
  });
}

const dueDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();

const createSchema = z.object({
  title: z.string().trim().min(2).max(255),
  description: z.string().max(8000).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  category: z.string().max(80).optional(),
  assignee: z.string().max(255).optional(),
  dueDate: dueDateSchema,
  tags: z.array(z.string().max(60)).max(20).optional(),
});

const patchSchema = z.object({
  title: z.string().trim().min(2).max(255).optional(),
  description: z.string().max(8000).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  category: z.string().max(80).optional(),
  assignee: z.string().max(255).optional(),
  dueDate: dueDateSchema,
  tags: z.array(z.string().max(60)).max(20).optional(),
  orderIndex: z.number().int().optional(),
});

// ── GET /api/tasks ───────────────────────────────────────────────────────────
router.get("/", requireAuth, requirePermission("tasks:read"), async (_req, res) => {
  const tasks = await db
    .select()
    .from(tasksTable)
    .orderBy(asc(tasksTable.orderIndex), desc(tasksTable.createdAt));

  const ids = tasks.map((t) => t.id);
  const counts = ids.length
    ? await db
        .select({ taskId: taskCommentsTable.taskId, cnt: sql<number>`count(*)::int` })
        .from(taskCommentsTable)
        .where(inArray(taskCommentsTable.taskId, ids))
        .groupBy(taskCommentsTable.taskId)
    : [];
  const countMap = new Map(counts.map((c) => [c.taskId, Number(c.cnt)]));
  const assignees = [...new Set(tasks.map((t) => t.assignee).filter(Boolean))].sort();

  res.json({
    tasks: tasks.map((t) => ({ ...serialize(t), commentCount: countMap.get(t.id) ?? 0 })),
    assignees,
  });
});

// ── POST /api/tasks ──────────────────────────────────────────────────────────
router.post("/", requireAuth, requirePermission("tasks:write"), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Bad Request", message: "title is required (2–255 chars)" });
    return;
  }
  const user = currentUser(req);
  const { tags, dueDate, ...rest } = parsed.data;
  const id = generateId();
  const [task] = await db
    .insert(tasksTable)
    .values({
      id,
      ...rest,
      dueDate: dueDate ?? null,
      tags: (tags ?? []).join(","),
      createdById: user.id,
      createdByName: user.name,
    })
    .returning();
  await logActivity(id, user.name, "created", "", task.title);
  res.status(201).json({ task: serialize(task) });
});

// ── GET /api/tasks/activity ──────────────────────────────────────────────────
router.get("/activity", requireAuth, requirePermission("tasks:read"), async (_req, res) => {
  const feed = await db
    .select({
      id: taskActivityTable.id,
      taskId: taskActivityTable.taskId,
      actor: taskActivityTable.actor,
      action: taskActivityTable.action,
      fromValue: taskActivityTable.fromValue,
      toValue: taskActivityTable.toValue,
      createdAt: taskActivityTable.createdAt,
      taskTitle: tasksTable.title,
    })
    .from(taskActivityTable)
    .innerJoin(tasksTable, eq(taskActivityTable.taskId, tasksTable.id))
    .orderBy(desc(taskActivityTable.createdAt))
    .limit(50);
  res.json({ feed });
});

// ── GET /api/tasks/:id/comments ──────────────────────────────────────────────
router.get("/:id/comments", requireAuth, requirePermission("tasks:read"), async (req, res) => {
  const id = req.params.id;
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, id));
  if (!task) {
    res.status(404).json({ error: "Not Found", message: "task not found" });
    return;
  }
  const [comments, activity] = await Promise.all([
    db.select().from(taskCommentsTable).where(eq(taskCommentsTable.taskId, id)).orderBy(asc(taskCommentsTable.createdAt)),
    db.select().from(taskActivityTable).where(eq(taskActivityTable.taskId, id)).orderBy(desc(taskActivityTable.createdAt)).limit(30),
  ]);
  res.json({ task: serialize(task), comments, activity });
});

// ── POST /api/tasks/:id/comments ─────────────────────────────────────────────
router.post("/:id/comments", requireAuth, requirePermission("tasks:write"), async (req, res) => {
  const id = req.params.id;
  const parsed = z.object({ body: z.string().trim().min(1).max(4000) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Bad Request", message: "body is required" });
    return;
  }
  const [task] = await db.select({ id: tasksTable.id }).from(tasksTable).where(eq(tasksTable.id, id));
  if (!task) {
    res.status(404).json({ error: "Not Found", message: "task not found" });
    return;
  }
  const user = currentUser(req);
  const [comment] = await db
    .insert(taskCommentsTable)
    .values({ id: generateId(), taskId: id, author: user.name, body: parsed.data.body })
    .returning();
  await logActivity(id, user.name, "commented", "", parsed.data.body.slice(0, 100));
  res.status(201).json({ comment });
});

// ── PATCH /api/tasks/:id ─────────────────────────────────────────────────────
router.patch("/:id", requireAuth, requirePermission("tasks:write"), async (req, res) => {
  const id = req.params.id;
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Bad Request", message: "invalid task fields" });
    return;
  }
  const [existing] = await db.select().from(tasksTable).where(eq(tasksTable.id, id));
  if (!existing) {
    res.status(404).json({ error: "Not Found", message: "task not found" });
    return;
  }
  const { tags, dueDate, ...rest } = parsed.data;
  const update: Partial<typeof tasksTable.$inferInsert> = { ...rest, updatedAt: new Date() };
  if (tags !== undefined) update.tags = tags.join(",");
  if (dueDate !== undefined) update.dueDate = dueDate ?? null;

  const actor = currentUser(req).name;
  const changes: Array<[string, string, string]> = [];
  if (rest.status && rest.status !== existing.status) changes.push(["status_changed", existing.status, rest.status]);
  if (rest.priority && rest.priority !== existing.priority) changes.push(["priority_changed", existing.priority, rest.priority]);
  if (rest.assignee !== undefined && rest.assignee !== existing.assignee) changes.push(["assigned", existing.assignee, rest.assignee]);

  const [task] = await db.update(tasksTable).set(update).where(eq(tasksTable.id, id)).returning();
  for (const [action, from, to] of changes) await logActivity(id, actor, action, from, to);

  res.json({ task: serialize(task) });
});

// ── DELETE /api/tasks/:id ────────────────────────────────────────────────────
router.delete("/:id", requireAuth, requirePermission("tasks:write"), async (req, res) => {
  await db.delete(tasksTable).where(eq(tasksTable.id, req.params.id));
  res.json({ ok: true });
});

export default router;
