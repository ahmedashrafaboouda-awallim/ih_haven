import { Router } from "express";
import rateLimit from "express-rate-limit";
import { createHash, randomUUID } from "node:crypto";
import {
  db,
  organizationsTable,
  organizationMembersTable,
  orgIntakeSubmissionsTable,
  casesTable,
  activityLogsTable,
} from "@workspace/db";
import { and, desc, eq, gte } from "drizzle-orm";
import { z } from "zod/v4";
import { computePriority } from "../lib/prioritization.js";
import { generateId, generateCaseId } from "../lib/id.js";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";

const router = Router();

// Public intake door — strict rate limit (per-IP). A motivated abuser can
// rotate IPs but this stops the obvious "submit 10k fake cases from one
// machine" failure mode. Real fraud detection happens downstream in triage.
const intakeLimiter = rateLimit({
  windowMs: 60 * 60_000, // 1 hour
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

const exportLimiter = rateLimit({ windowMs: 60_000, max: 12 });

const intakeBodySchema = z.object({
  fullName: z.string().trim().min(2).max(255),
  phone: z.string().trim().min(4).max(50),
  governorate: z.string().trim().min(1).max(100),
  area: z.string().trim().min(1).max(255),
  familySize: z.number().int().min(1).max(50).default(1),
  childrenCount: z.number().int().min(0).max(50).default(0),
  elderlyCount: z.number().int().min(0).max(50).default(0),
  disabilityCount: z.number().int().min(0).max(50).default(0),
  urgencyLevel: z.enum(["critical", "high", "medium", "low"]).default("medium"),
  needTypes: z.array(z.string().trim().min(1).max(40)).min(1).max(15),
  description: z.string().trim().min(5).max(5000),
  contactMethod: z.string().trim().max(50).default("phone"),
  shelterCondition: z.string().trim().max(500).optional().nullable(),
  hasPregnancy: z.boolean().default(false),
  hasChronicIllness: z.boolean().default(false),
  consentGiven: z.literal(true),
});

function hashIp(ip: string | undefined): string | null {
  if (!ip) return null;
  // Daily-rotating salt: keeps repeat-submitter detection possible without
  // storing a stable identifier across days.
  const salt = new Date().toISOString().slice(0, 10);
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 64);
}

async function loadOrgBySlug(slug: string) {
  const rows = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.slug, slug.toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}

async function isActiveMember(orgId: string, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: organizationMembersTable.id })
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

// ---------------------------------------------------------------------------
// POST /api/orgs/:slug/intake — public, rate-limited beneficiary intake.
// Creates a case + ties it to this org via org_intake_submissions.
// ---------------------------------------------------------------------------
router.post("/:slug/intake", intakeLimiter, async (req, res) => {
  const slug = String(req.params.slug || "").toLowerCase();
  const org = await loadOrgBySlug(slug);
  if (!org || !org.isActive) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }

  const parsed = intakeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const data = parsed.data;

  try {
    const priority = computePriority({
      urgencyLevel: data.urgencyLevel,
      needTypes: data.needTypes,
      familySize: data.familySize,
      childrenCount: data.childrenCount,
      elderlyCount: data.elderlyCount,
      disabilityCount: data.disabilityCount,
      hasPregnancy: data.hasPregnancy,
      hasChronicIllness: data.hasChronicIllness,
      shelterCondition: data.shelterCondition ?? undefined,
    });

    const caseRowId = generateId();
    const now = new Date();
    // Atomic + collision-safe: the case row, the intake-submission audit row,
    // and the activity-log row commit together (no orphan case on a partial
    // failure), and a generateCaseId() collision (23505 on case_id) is retried
    // with a fresh code rather than surfacing as an uncaught 500.
    let caseId = generateCaseId();
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await db.transaction(async (tx) => {
          await tx.insert(casesTable).values({
            id: caseRowId,
            caseId,
            fullName: data.fullName,
            phone: data.phone,
            governorate: data.governorate,
            area: data.area,
            familySize: data.familySize,
            childrenCount: data.childrenCount,
            elderlyCount: data.elderlyCount,
            disabilityCount: data.disabilityCount,
            urgencyLevel: data.urgencyLevel,
            needTypes: JSON.stringify(data.needTypes),
            description: data.description,
            contactMethod: data.contactMethod,
            shelterCondition: data.shelterCondition ?? null,
            hasPregnancy: data.hasPregnancy,
            hasChronicIllness: data.hasChronicIllness,
            consentGiven: true,
            status: "new",
            priorityScore: priority.score,
            priorityLevel: priority.level,
            priorityReasons: JSON.stringify(priority.reasons),
            createdAt: now,
            updatedAt: now,
          });
          await tx.insert(orgIntakeSubmissionsTable).values({
            id: randomUUID(),
            organizationId: org.id,
            caseId: caseRowId,
            sourcePath: `/r/${org.slug}`,
            submitterIpHash: hashIp(req.ip),
            userAgentExcerpt: (req.get("user-agent") || "").slice(0, 255) || null,
          });
          await tx.insert(activityLogsTable).values({
            id: generateId(),
            caseId: caseRowId,
            action: "case_submitted_via_org_intake",
            description: `Submitted via ${org.slug} intake link. Tracking code: ${caseId}`,
            actorName: data.fullName,
            createdAt: now,
          });
        });
        break;
      } catch (e) {
        const code = (e as { code?: string }).code;
        const target = String(
          (e as { constraint?: string }).constraint ?? (e as { detail?: string }).detail ?? "",
        );
        if (code === "23505" && /case_id/.test(target) && attempt < 2) {
          caseId = generateCaseId();
          continue;
        }
        throw e;
      }
    }

    res.status(201).json({
      ok: true,
      trackingCode: caseId,
      organizationName: { ar: org.nameAr, en: org.nameEn },
    });
  } catch (err) {
    req.log?.error({ err, slug }, "org intake failed");
    res.status(500).json({ error: "Intake failed" });
  }
});

// ---------------------------------------------------------------------------
// GET /api/orgs/:slug/intake/recent — auth, must be a member.
// Used by OrgAdmin to show "submissions through this org's link today".
// ---------------------------------------------------------------------------
router.get(
  "/:slug/intake/recent",
  requireAuth,
  async (req: AuthedRequest, res) => {
    const slug = String(req.params.slug || "").toLowerCase();
    const org = await loadOrgBySlug(slug);
    if (!org) {
      res.status(404).json({ error: "Organization not found" });
      return;
    }
    const isSuper = req.user.role === "super_admin";
    if (!isSuper && !(await isActiveMember(org.id, req.user.id))) {
      res.status(403).json({ error: "Not a member of this organization" });
      return;
    }

    const since = new Date(Date.now() - 24 * 60 * 60_000);
    const rows = await db
      .select({
        id: orgIntakeSubmissionsTable.id,
        submittedAt: orgIntakeSubmissionsTable.createdAt,
        caseId: casesTable.caseId,
        priorityLevel: casesTable.priorityLevel,
        urgencyLevel: casesTable.urgencyLevel,
        governorate: casesTable.governorate,
        status: casesTable.status,
      })
      .from(orgIntakeSubmissionsTable)
      .innerJoin(casesTable, eq(orgIntakeSubmissionsTable.caseId, casesTable.id))
      .where(
        and(
          eq(orgIntakeSubmissionsTable.organizationId, org.id),
          gte(orgIntakeSubmissionsTable.createdAt, since),
        ),
      )
      .orderBy(desc(orgIntakeSubmissionsTable.createdAt))
      .limit(100);

    res.json({ submissions: rows, since: since.toISOString() });
  },
);

// ---------------------------------------------------------------------------
// GET /api/orgs/:slug/export.csv — auth, must be a member.
// Daily-data-export. Returns a single CSV containing two sections:
//   1) Members of this organization (no passwords, no sessions).
//   2) Cases that came through this org's public intake link.
// Why one file with two sections: org admins want ONE thing they can save
// to their laptop and work on offline. Two endpoints would invite "did I
// forget to download the other one?" failures.
// ---------------------------------------------------------------------------
function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  // Per RFC 4180: wrap in quotes if it contains comma/quote/newline/CR;
  // double any embedded quotes. Also escape leading =, +, -, @ to defuse
  // CSV-injection in spreadsheets (Excel/Sheets/LibreOffice).
  const needsQuote = /[",\n\r]/.test(s);
  let body = s.replace(/"/g, '""');
  if (/^[=+\-@]/.test(body)) body = `'${body}`;
  return needsQuote ? `"${body}"` : body;
}

function csvRow(cells: unknown[]): string {
  return cells.map(csvEscape).join(",") + "\r\n";
}

router.get(
  "/:slug/export.csv",
  exportLimiter,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const slug = String(req.params.slug || "").toLowerCase();
    const org = await loadOrgBySlug(slug);
    if (!org) {
      res.status(404).type("text/plain").send("Organization not found");
      return;
    }
    const isSuper = req.user.role === "super_admin";
    if (!isSuper && !(await isActiveMember(org.id, req.user.id))) {
      res.status(403).type("text/plain").send("Not a member of this organization");
      return;
    }

    try {
      // Section 1: members
      const members = await db
        .select({
          memberId: organizationMembersTable.id,
          orgRole: organizationMembersTable.orgRole,
          status: organizationMembersTable.status,
          title: organizationMembersTable.title,
          joinedAt: organizationMembersTable.joinedAt,
        })
        .from(organizationMembersTable)
        .where(eq(organizationMembersTable.organizationId, org.id));

      // Section 2: intake-submitted cases
      const cases = await db
        .select({
          submittedAt: orgIntakeSubmissionsTable.createdAt,
          trackingCode: casesTable.caseId,
          status: casesTable.status,
          priorityLevel: casesTable.priorityLevel,
          urgencyLevel: casesTable.urgencyLevel,
          governorate: casesTable.governorate,
          area: casesTable.area,
          familySize: casesTable.familySize,
          childrenCount: casesTable.childrenCount,
          elderlyCount: casesTable.elderlyCount,
          disabilityCount: casesTable.disabilityCount,
          needTypes: casesTable.needTypes,
        })
        .from(orgIntakeSubmissionsTable)
        .innerJoin(casesTable, eq(orgIntakeSubmissionsTable.caseId, casesTable.id))
        .where(eq(orgIntakeSubmissionsTable.organizationId, org.id))
        .orderBy(desc(orgIntakeSubmissionsTable.createdAt));

      const stamp = new Date().toISOString();
      let body = "";
      // BOM so Excel opens UTF-8 (Arabic) correctly.
      body += "\uFEFF";
      body += csvRow([`# RahmaCare export for organization`, org.slug, stamp]);
      body += csvRow([
        `# Note: PII (full name, phone, free-text description) is intentionally`,
        `# omitted from CSV exports. Use the case-detail screens with audit`,
        `# logging for individual records.`,
      ]);
      body += "\r\n";
      body += csvRow(["section", "members"]);
      body += csvRow(["member_id", "org_role", "status", "title", "joined_at"]);
      for (const m of members) {
        body += csvRow([
          m.memberId,
          m.orgRole,
          m.status,
          m.title ?? "",
          m.joinedAt instanceof Date ? m.joinedAt.toISOString() : m.joinedAt,
        ]);
      }
      body += "\r\n";
      body += csvRow(["section", "intake_cases"]);
      body += csvRow([
        "submitted_at",
        "tracking_code",
        "status",
        "priority_level",
        "urgency_level",
        "governorate",
        "area",
        "family_size",
        "children_count",
        "elderly_count",
        "disability_count",
        "need_types",
      ]);
      for (const c of cases) {
        let needs = c.needTypes;
        try {
          const arr = JSON.parse(needs);
          if (Array.isArray(arr)) needs = arr.join("|");
        } catch {
          /* leave raw */
        }
        body += csvRow([
          c.submittedAt instanceof Date ? c.submittedAt.toISOString() : c.submittedAt,
          c.trackingCode,
          c.status,
          c.priorityLevel,
          c.urgencyLevel,
          c.governorate,
          c.area,
          c.familySize,
          c.childrenCount,
          c.elderlyCount,
          c.disabilityCount,
          needs,
        ]);
      }

      const filename = `rahmacare-${org.slug}-${stamp.slice(0, 10)}.csv`;
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`,
      );
      res.setHeader("Cache-Control", "no-store");
      res.send(body);
    } catch (err) {
      req.log?.error({ err, slug }, "org export failed");
      res.status(500).type("text/plain").send("Export failed");
    }
  },
);

export default router;
