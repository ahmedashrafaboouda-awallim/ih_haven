import { Router } from "express";
import { randomUUID } from "node:crypto";
import { db, organizationsTable, orgAttendanceLogsTable, usersTable, organizationMembersTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";
import { z } from "zod/v4";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";

const router = Router();

const punchSchema = z.object({
  punchType: z.enum(["check_in", "check_out"]),
  verificationMethod: z.string().default("fingerprint"),
  biometricAccuracy: z.string().default("99.8%"),
  locationName: z.string().trim().nullable(),
});

async function loadOrgBySlug(slug: string) {
  const rows = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.slug, slug.toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}

async function isOrgMember(orgId: string, userId: string): Promise<boolean> {
  const rows = await db
    .select()
    .from(organizationMembersTable)
    .where(
      and(
        eq(organizationMembersTable.organizationId, orgId),
        eq(organizationMembersTable.userId, userId),
        eq(organizationMembersTable.status, "active"),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

// POST /api/orgs/:slug/attendance/punch
router.post("/:slug/attendance/punch", requireAuth, async (req: AuthedRequest, res) => {
  const parsed = punchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }

  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    if (req.user.role !== "super_admin" && !(await isOrgMember(org.id, req.user.id))) {
      res.status(403).json({ error: "Forbidden: Not an active member of this organization" });
      return;
    }

    const { punchType, verificationMethod, biometricAccuracy, locationName } = parsed.data;
    const ipAddress = req.ip || req.headers["x-forwarded-for"] as string || "127.0.0.1";

    const id = randomUUID();
    await db.insert(orgAttendanceLogsTable).values({
      id,
      organizationId: org.id,
      userId: req.user.id,
      punchType,
      verificationMethod,
      biometricAccuracy,
      ipAddress,
      locationName,
    });

    const insertedLog = await db
      .select({
        id: orgAttendanceLogsTable.id,
        punchType: orgAttendanceLogsTable.punchType,
        verificationMethod: orgAttendanceLogsTable.verificationMethod,
        biometricAccuracy: orgAttendanceLogsTable.biometricAccuracy,
        ipAddress: orgAttendanceLogsTable.ipAddress,
        locationName: orgAttendanceLogsTable.locationName,
        createdAt: orgAttendanceLogsTable.createdAt,
        name: usersTable.name,
      })
      .from(orgAttendanceLogsTable)
      .innerJoin(usersTable, eq(orgAttendanceLogsTable.userId, usersTable.id))
      .where(eq(orgAttendanceLogsTable.id, id))
      .limit(1);

    res.status(201).json({ log: insertedLog[0] });
  } catch (err) {
    req.log?.error({ err }, "Failed to process attendance punch");
    res.status(500).json({ error: "Failed to record biometric clock activity" });
  }
});

// GET /api/orgs/:slug/attendance/logs
router.get("/:slug/attendance/logs", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const org = await loadOrgBySlug(req.params.slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }

    if (req.user.role !== "super_admin" && !(await isOrgMember(org.id, req.user.id))) {
      res.status(403).json({ error: "Forbidden: Not an active member of this organization" });
      return;
    }

    const logs = await db
      .select({
        id: orgAttendanceLogsTable.id,
        punchType: orgAttendanceLogsTable.punchType,
        verificationMethod: orgAttendanceLogsTable.verificationMethod,
        biometricAccuracy: orgAttendanceLogsTable.biometricAccuracy,
        ipAddress: orgAttendanceLogsTable.ipAddress,
        locationName: orgAttendanceLogsTable.locationName,
        createdAt: orgAttendanceLogsTable.createdAt,
        name: usersTable.name,
      })
      .from(orgAttendanceLogsTable)
      .innerJoin(usersTable, eq(orgAttendanceLogsTable.userId, usersTable.id))
      .where(eq(orgAttendanceLogsTable.organizationId, org.id))
      .orderBy(desc(orgAttendanceLogsTable.createdAt))
      .limit(100);

    res.json({ logs });
  } catch (err) {
    req.log?.error({ err }, "Failed to fetch attendance logs");
    res.status(500).json({ error: "Failed to retrieve attendance logs" });
  }
});

export default router;
