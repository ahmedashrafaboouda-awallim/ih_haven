import { Router } from "express";
import crypto from "crypto";
import rateLimit from "express-rate-limit";
import { db, partnershipSubmissionsTable, activityLogsTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { requireAuth, requirePermission, type AuthedRequest } from "../middlewares/auth.js";

const router = Router();

const PARTNER_TYPES = new Set(["ngo", "volunteer", "clinic", "food_provider", "shelter_provider", "donor", "other"]);
const VALID_STATUSES = new Set(["new", "contacted", "converted", "declined"]);

const submissionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "TooManyRequests", message: "Too many submissions. Please try again later." },
});

router.post("/", submissionLimiter, async (req, res) => {
  const { name, email, partnerType, message } = req.body ?? {};
  if (!name || !email || !partnerType || typeof name !== "string" || typeof email !== "string" || typeof partnerType !== "string") {
    res.status(400).json({ error: "BadRequest", message: "name, email, partnerType are required" });
    return;
  }
  if (!PARTNER_TYPES.has(partnerType)) {
    res.status(400).json({ error: "BadRequest", message: "Invalid partner type" });
    return;
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    res.status(400).json({ error: "BadRequest", message: "Invalid email" });
    return;
  }
  const id = crypto.randomUUID();
  await db.insert(partnershipSubmissionsTable).values({
    id,
    name: name.trim().slice(0, 255),
    email: email.toLowerCase().trim().slice(0, 255),
    partnerType,
    message: typeof message === "string" ? message.trim().slice(0, 4000) : null,
    status: "new",
    ipAddress: req.ip?.slice(0, 64) ?? null,
  });
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "partnership_submitted",
    description: `New partnership inquiry from ${email} (${partnerType})`,
    actorName: name,
    metadata: JSON.stringify({ partnershipId: id }),
    createdAt: new Date(),
  });
  res.status(201).json({ success: true, id });
});

router.get("/", requireAuth, requirePermission("partnerships:read"), async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  const rows = await db
    .select()
    .from(partnershipSubmissionsTable)
    .orderBy(desc(partnershipSubmissionsTable.createdAt))
    .limit(limit)
    .offset(offset);
  res.json(rows);
});

router.patch("/:id", requireAuth, requirePermission("partnerships:write"), async (req, res) => {
  const actor = (req as AuthedRequest).user;
  const id = String(req.params.id);
  const { status, reviewerNotes } = req.body ?? {};
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (status) {
    if (!VALID_STATUSES.has(status)) {
      res.status(400).json({ error: "BadRequest", message: "Invalid status" });
      return;
    }
    updates.status = status;
    updates.reviewerId = actor.id;
  }
  if (typeof reviewerNotes === "string") {
    updates.reviewerNotes = reviewerNotes.slice(0, 4000);
    updates.reviewerId = actor.id;
  }
  const [target] = await db.select().from(partnershipSubmissionsTable).where(eq(partnershipSubmissionsTable.id, id)).limit(1);
  if (!target) {
    res.status(404).json({ error: "NotFound", message: "Submission not found" });
    return;
  }
  await db.update(partnershipSubmissionsTable).set(updates).where(eq(partnershipSubmissionsTable.id, id));
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "partnership_updated",
    description: `Partnership ${target.email} updated`,
    actorId: actor.id,
    actorName: actor.name,
    metadata: JSON.stringify({ partnershipId: id, updates }),
    createdAt: new Date(),
  });
  const [updated] = await db.select().from(partnershipSubmissionsTable).where(eq(partnershipSubmissionsTable.id, id));
  res.json(updated);
});

export default router;
