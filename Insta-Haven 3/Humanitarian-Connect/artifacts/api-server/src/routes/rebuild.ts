import { Router, type Response } from "express";
import crypto from "crypto";
import { z } from "zod/v4";
import rateLimit from "express-rate-limit";
import { eq, and, desc, sql, inArray } from "drizzle-orm";
import OpenAI from "openai";
import {
  db,
  rebuildRequestsTable,
  aidBlockDeliveriesTable,
  organizationsTable,
  organizationMembersTable,
  usersTable,
} from "@workspace/db";
import { requireAuth, type AuthedRequest } from "../middlewares/auth.js";
import { verifyDidSignature } from "../lib/did-verify.js";
import { isSafeUrlOrPath } from "../lib/url-safety.js";
import { logger } from "../lib/logger.js";

const router = Router();

// Strict write rate-limiter for the public intake POST /requests. Mirrors the
// app-wide writeLimiter (app.ts: 15-min window, 10 writes, DISABLE_RATE_LIMIT
// bypass for tests/ops). Attached locally on this route to keep the change
// contained to this file rather than extending WRITE_GUARDED_PREFIXES.
const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999999 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too Many Requests",
    messageEn: "Too many requests. Please wait and try again.",
    messageAr: "طَلَبات كَثيرة جِدًّا. اِنتَظِر قَليلًا ثُمَّ حاوِل مُجَدَّدًا.",
  },
});

// Canonical enums consumed by this file's scoring/stats/neighborhood logic and
// by the RahmaCare UI (RebuildPermit form options + RebuildOS statusMeta keys).
// urgencyLevel: scoring branches above use critical/high/medium (+ low = no bonus).
// buildingType: family_home/residential_apartment/commercial/public_facility/
//   infrastructure (the last two get the community-facility bonus).
// damageType: the six form options.
const URGENCY_LEVELS = ["low", "medium", "high", "critical"] as const;
const BUILDING_TYPES = [
  "family_home",
  "residential_apartment",
  "commercial",
  "public_facility",
  "infrastructure",
] as const;
const DAMAGE_TYPES = [
  "structural",
  "roof_walls",
  "windows_doors",
  "water_sanitation",
  "electricity",
  "total_destruction",
] as const;
// Canonical status set the stats/neighborhood FILTER aggregates and the
// RebuildOS UI selector (statusMeta) consume. No 'rejected' state exists in the
// UI or aggregates, so it is intentionally excluded.
const REBUILD_STATUSES = [
  "pending",
  "approved",
  "in_progress",
  "completed",
  "blocked",
] as const;

// Vulnerability counters are scored as non-negative integers (Number(x) > 0).
const nonNegInt = z.coerce.number().int().min(0).max(1000).default(0);

// Preserve the original truthiness semantics for the two vulnerability flags:
// the handler treated a value as true iff (value === true || String(value) === "true").
// This accepts boolean true and the literal string "true"; everything else
// (including the string "false") is false.
const flexibleBool = z
  .union([z.boolean(), z.string(), z.undefined(), z.null()])
  .transform((v) => v === true || String(v) === "true")
  .default(false);

// Validates the public intake body. Text caps mirror rebuild_os.ts varchar
// lengths (name/phone <= 50/255, governorate <= 100, area <= 255, block <= 100,
// damageDescription is text). We cap conservatively per the task: 120 on short
// fields, 4000 on the description.
const createRequestSchema = z.object({
  requesterName: z.string().trim().min(1).max(120),
  requesterPhone: z
    .string()
    .trim()
    .min(4)
    .max(120)
    .regex(/^[+0-9()\-\s]+$/, "Invalid phone number"),
  governorate: z.string().trim().min(1).max(120),
  area: z.string().trim().min(1).max(120),
  block: z.string().trim().max(120).nullish(),
  buildingType: z.enum(BUILDING_TYPES),
  damageType: z.enum(DAMAGE_TYPES),
  damageDescription: z.string().trim().min(1).max(4000),
  imageUrl: z.string().max(4000).nullish(),
  familySize: z.coerce.number().int().min(1).max(100),
  urgencyLevel: z.enum(URGENCY_LEVELS),
  ageOver60: nonNegInt,
  childrenUnder5: nonNegInt,
  chronicConditions: flexibleBool,
  lossOfIncome: flexibleBool,
  // Howeity sovereign identity fields (optional, advisory verification).
  requesterDid: z.string().trim().max(150).nullish(),
  signature: z.string().nullish(),
  signedPayload: z.string().nullish(),
});

// Configure NVIDIA NIM AI Client
const NVIDIA_BASE_URL = process.env.NVIDIA_BASE_URL ?? "https://integrate.api.nvidia.com/v1";
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY;
const ASSISTANT_MODEL = process.env.ASSISTANT_MODEL ?? "z-ai/glm4.7";

const aiClient = NVIDIA_API_KEY
  ? new OpenAI({
      baseURL: NVIDIA_BASE_URL,
      apiKey: NVIDIA_API_KEY,
    })
  : null;

// Helper to generate a unique case ID
function generateRebuildCaseId(): string {
  const year = new Date().getFullYear();
  const bytes = crypto.randomBytes(5);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let token = "";
  for (const byte of bytes) {
    token += chars[byte % chars.length];
  }
  return `RC-RB-${year}-${token}`;
}

// DID signature verification now lives in the shared, hash-correct helper
// imported above (lib/did-verify.ts). The previous local copy verified the RAW
// payload instead of SHA-256(payload), so it never validated a real client
// signature (harmless only because isVerified here is advisory).

// Damage-to-Decision AI helper using NVIDIA NIM
function localDamageAssessor(description: string, buildingType: string, damageType: string): {
  severity: "minor" | "moderate" | "severe" | "catastrophic";
  safetyRisk: "low" | "medium" | "high";
  priorityScore: number;
  recommendedMaterials: string[];
  reasoning: string;
} {
  const desc = (description || "").toLowerCase();
  
  let severity: "minor" | "moderate" | "severe" | "catastrophic" = "minor";
  let safetyRisk: "low" | "medium" | "high" = "low";
  let priorityScore = 20;
  let reasoning = "تقييم محلي احتياطي (Local Fallback Evaluation)";

  // Check catastrophic indicators
  if (
    /collapse|destroy|crater|pulverized|complete|total|انهيار كامل|دمار كلي|ركام|سقوط|مدمر بالكامل/i.test(desc) ||
    /catastrophic|major collapse/i.test(desc)
  ) {
    severity = "catastrophic";
    safetyRisk = "high";
    priorityScore = 90;
    reasoning = "تقييم محلي: دمار هيكلي كامل أو خطر انهيار وشيك (Catastrophic structural damage)";
  }
  // Check severe indicators
  else if (
    /severe|heavily damaged|unstable|foundation|roof collapse|انهيار جزئي|متضرر بشكل كبير|غير مستقر/i.test(desc) ||
    /cracked walls|structural damage/i.test(desc)
  ) {
    severity = "severe";
    safetyRisk = "high";
    priorityScore = 70;
    reasoning = "تقييم محلي: أضرار إنشائية جسيمة تهدد سلامة الهيكل (Severe structural damage)";
  }
  // Check moderate indicators
  else if (
    /moderate|cracked|holes|broken windows|doors|أضرار متوسطة|تصدعات|نوافذ/i.test(desc)
  ) {
    severity = "moderate";
    safetyRisk = "medium";
    priorityScore = 45;
    reasoning = "تقييم محلي: أضرار متوسطة قابلة للإصلاح الفوري (Moderate damage)";
  }
  // Minor indicators
  else {
    severity = "minor";
    safetyRisk = "low";
    priorityScore = 20;
    reasoning = "تقييم محلي: أضرار طفيفة أو تصليحات تجميلية (Minor cosmetic damage)";
  }

  // Recommended materials based on damage type and building type
  const recommendedMaterials: string[] = [];
  if (severity === "catastrophic" || severity === "severe") {
    recommendedMaterials.push("أسمنت (Cement)", "حديد تسليح (Reinforcement Steel)", "خرسانة جاهزة (Concrete Blocks)");
  } else {
    recommendedMaterials.push("أخشاب (Timber)", "أنابيب مياه (Water Pipes)", "أسلاك كهربائية (Electrical Cables)");
  }

  return {
    severity,
    safetyRisk,
    priorityScore,
    recommendedMaterials,
    reasoning
  };
}

async function analyzeDamageWithAi(description: string, buildingType: string, damageType: string): Promise<{
  severity: "minor" | "moderate" | "severe" | "catastrophic";
  safetyRisk: "low" | "medium" | "high";
  priorityScore: number;
  recommendedMaterials: string[];
  reasoning: string;
}> {
  if (!aiClient) {
    return localDamageAssessor(description, buildingType, damageType);
  }

  try {
    const prompt = `You are a professional building safety and damage assessment AI assistant for RahmaCare's Gaza Rebuild OS.
Evaluate the following request to repair/reconstruct a building and return a structured JSON response.

Building Type: ${buildingType}
Damage Type: ${damageType}
Description of Damage: ${description}

Analyze the request and return ONLY a valid JSON object matching this schema (do not wrap in markdown code blocks, do not include any other text, just raw JSON):
{
  "severity": "minor" | "moderate" | "severe" | "catastrophic",
  "safetyRisk": "low" | "medium" | "high",
  "priorityScore": number (1 to 100 representing urgency and safety hazard),
  "recommendedMaterials": string[] (list of key building materials needed, e.g. ["cement", "gravel", "timber", "steel bars", "bricks", "cables", "water pipes"]),
  "reasoning": "brief summary explanation in Arabic explaining the evaluation"
}`;

    const response = await aiClient.chat.completions.create({
      model: ASSISTANT_MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
      max_tokens: 800,
    });

    const content = response.choices?.[0]?.message?.content?.trim() ?? "";
    const jsonString = content.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
    const parsed = JSON.parse(jsonString);

    return {
      severity: ["minor", "moderate", "severe", "catastrophic"].includes(parsed.severity) ? parsed.severity : "moderate",
      safetyRisk: ["low", "medium", "high"].includes(parsed.safetyRisk) ? parsed.safetyRisk : "medium",
      priorityScore: typeof parsed.priorityScore === "number" ? Math.max(1, Math.min(100, parsed.priorityScore)) : 50,
      recommendedMaterials: Array.isArray(parsed.recommendedMaterials) ? parsed.recommendedMaterials : ["مواد بناء عامة"],
      reasoning: typeof parsed.reasoning === "string" ? parsed.reasoning : "تم التقييم بنجاح."
    };
  } catch (err) {
    logger.error({ err }, "Damage AI evaluation failed, using local fallback");
    return localDamageAssessor(description, buildingType, damageType);
  }
}

// 1. GET /api/rebuild/stats - Aggregated Metrics
router.get("/stats", async (req, res) => {
  try {
    // JS→SQL mapping (audit rank 29 perf fix): the previous JS loaded the ENTIRE
    // rebuild_requests and aid_block_deliveries tables and counted in Node. Mirror
    // each counter exactly in SQL via FILTER aggregates (status enum strings copied
    // verbatim from the replaced JS — uses idx_rebuild_reqs_status):
    //   totalRequests     = allRequests.length                  -> count(*)
    //   completedRequests = status === 'completed'              -> FILTER status='completed'
    //   activeRequests    = status ∈ {'approved','in_progress'} -> FILTER status IN (...)
    //   blockedRequests   = status === 'blocked'                -> FILTER status='blocked'
    //   totalDeliveries   = deliveries.length                   -> count(*) on deliveries
    // Empty table -> count(*)=0 / FILTER=0 (COALESCE not needed; count never NULL),
    // so the zero-shape ({ ...: 0 }) is byte-identical to the JS on an empty table.
    const [reqRow] = await db
      .select({
        totalRequests: sql<number>`count(*)`,
        completedRequests: sql<number>`count(*) FILTER (WHERE ${rebuildRequestsTable.status} = 'completed')`,
        activeRequests: sql<number>`count(*) FILTER (WHERE ${rebuildRequestsTable.status} IN ('approved', 'in_progress'))`,
        blockedRequests: sql<number>`count(*) FILTER (WHERE ${rebuildRequestsTable.status} = 'blocked')`,
      })
      .from(rebuildRequestsTable);

    const [delRow] = await db
      .select({ totalDeliveries: sql<number>`count(*)` })
      .from(aidBlockDeliveriesTable);

    const stats = {
      totalRequests: Number(reqRow?.totalRequests ?? 0),
      completedRequests: Number(reqRow?.completedRequests ?? 0),
      activeRequests: Number(reqRow?.activeRequests ?? 0),
      blockedRequests: Number(reqRow?.blockedRequests ?? 0),
      totalDeliveries: Number(delRow?.totalDeliveries ?? 0),
    };

    res.json(stats);
  } catch (err) {
    logger.error({ err }, "Failed to fetch rebuild stats");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// 2. GET /api/rebuild/neighborhoods - Neighborhood aggregations for map visualization
router.get("/neighborhoods", async (req, res) => {
  try {
    // JS→SQL mapping (audit rank 29 perf fix): the previous JS loaded the ENTIRE
    // rebuild_requests table and grouped per (governorate, area) in Node. Each
    // emitted object had:
    //   total      = every row in the group              -> count(*)
    //   completed  = status === 'completed'              -> FILTER status='completed'
    //   active     = status ∈ {'approved','in_progress'} -> FILTER status IN (...)
    //   blocked    = status === 'blocked'                -> FILTER status='blocked'
    //   maxPriority= max(priorityScore), seed 0          -> MAX(priority_score)
    // The completed/active/blocked branches are an if/else-if chain, so any other
    // status counts toward `total` only (no sub-bucket) — the FILTER aggregates
    // above replicate that (a status outside the three sets matches no FILTER).
    // priority_score is `integer NOT NULL default 0` and bounded to [1,100] on
    // insert, so it's always >= 0; with >= 1 row per group, MAX(priority_score)
    // equals the JS `max(seed 0, scores...)` exactly (seed 0 only mattered for an
    // empty group, which cannot occur here). Status enum strings copied verbatim
    // from the replaced JS. Uses idx_rebuild_reqs_gov_area / idx_rebuild_reqs_status.
    // Order: GROUP BY governorate, area gives one row per group like Object.values
    // did; added ORDER BY to make ordering deterministic (the JS order was first-
    // seen-key insertion order, not semantically load-bearing for the map client).
    const groups = await db
      .select({
        governorate: rebuildRequestsTable.governorate,
        area: rebuildRequestsTable.area,
        total: sql<number>`count(*)`,
        completed: sql<number>`count(*) FILTER (WHERE ${rebuildRequestsTable.status} = 'completed')`,
        active: sql<number>`count(*) FILTER (WHERE ${rebuildRequestsTable.status} IN ('approved', 'in_progress'))`,
        blocked: sql<number>`count(*) FILTER (WHERE ${rebuildRequestsTable.status} = 'blocked')`,
        maxPriority: sql<number>`max(${rebuildRequestsTable.priorityScore})`,
      })
      .from(rebuildRequestsTable)
      .groupBy(rebuildRequestsTable.governorate, rebuildRequestsTable.area)
      .orderBy(rebuildRequestsTable.governorate, rebuildRequestsTable.area);

    res.json(
      groups.map((g) => ({
        governorate: g.governorate,
        area: g.area,
        total: Number(g.total),
        completed: Number(g.completed),
        active: Number(g.active),
        blocked: Number(g.blocked),
        maxPriority: Number(g.maxPriority),
      }))
    );
  } catch (err) {
    logger.error({ err }, "Failed to fetch neighborhood metrics");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// 3. POST /api/rebuild/requests - Create a rebuild request (BuildPermit Lite)
// PUBLIC by design (beneficiary self-intake). Throttled with the strict write
// limiter and validated with Zod before any AI call or DB write.
router.post("/requests", writeLimiter, async (req, res) => {
  try {
    const parsed = createRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "ValidationFailed",
        messageAr: "يرجى ملء جميع الحقول المطلوبة بشكل صحيح.",
        messageEn: "Please fill all required fields correctly.",
        details: parsed.error.issues,
      });
      return;
    }

    const {
      requesterName,
      requesterPhone,
      governorate,
      area,
      block,
      buildingType,
      damageType,
      damageDescription,
      imageUrl,
      familySize,
      urgencyLevel,
      ageOver60,
      childrenUnder5,
      chronicConditions,
      lossOfIncome,
      // Howeity sovereign identity fields
      requesterDid,
      signature,
      signedPayload,
    } = parsed.data;

    // Defense-in-depth: imageUrl is stored and later rendered. Reject
    // dangerous schemes (javascript:/data:/file:) while allowing http(s)
    // and relative paths.
    if (!isSafeUrlOrPath(imageUrl)) {
      res.status(400).json({ error: "BadRequest", messageAr: "رابط الصورة غير صالح.", messageEn: "Invalid image URL." });
      return;
    }

    // Howeity DID Signature Verification
    let isVerified = false;
    if (requesterDid && signature && signedPayload) {
      isVerified = await verifyDidSignature(requesterDid, signature, signedPayload);
      if (isVerified) {
        logger.debug({ requesterDid }, "[DID] ✅ Signature verified");
      } else {
        logger.warn({ requesterDid }, "[DID] ⚠️ Signature FAILED - proceeding as unverified");
      }
    }

    // Call Damage-to-Decision AI helper
    const aiAnalysis = await analyzeDamageWithAi(damageDescription, buildingType, damageType);

    // Calculate priority score using VulneraMind multi-factor weight engine
    let vulnerabilityScore = 0;
    const reasons: string[] = [];

    // Urgency sub-score (Max 30)
    if (urgencyLevel === "critical") {
      vulnerabilityScore += 30;
      reasons.push("الحالة طارئة وحرجة جداً ميدانياً");
    } else if (urgencyLevel === "high") {
      vulnerabilityScore += 20;
      reasons.push("الأولوية التقديرية مرتفعة");
    } else if (urgencyLevel === "medium") {
      vulnerabilityScore += 10;
    }

    // Age factor (Max 15)
    if (Number(ageOver60) > 0) {
      vulnerabilityScore += 15;
      reasons.push(`وجود كبار سن بالأسرة عدد: ${ageOver60}`);
    }

    // Toddler factor (Max 15)
    if (Number(childrenUnder5) > 0) {
      vulnerabilityScore += 15;
      reasons.push(`وجود أطفال دون سن الخامسة عدد: ${childrenUnder5}`);
    }

    // Medical vulnerability factor (Max 20)
    if (chronicConditions === true || String(chronicConditions) === "true") {
      vulnerabilityScore += 20;
      reasons.push("وجود أمراض مزمنة أو إعاقات تتطلب إعمار فوري لضمان السلامة الصحية");
    }

    // Economic distress factor (Max 20)
    if (lossOfIncome === true || String(lossOfIncome) === "true") {
      vulnerabilityScore += 20;
      reasons.push("فقدان كامل لمصدر الدخل وصعوبة بالغة في توفير مواد البناء ذاتياً");
    }

    // Family size component
    const famSize = Number(familySize) || 1;
    if (famSize >= 8) {
      vulnerabilityScore += 15;
      reasons.push("الأسرة كبيرة جداً (8 أفراد أو أكثر)");
    } else if (famSize >= 5) {
      vulnerabilityScore += 8;
      reasons.push("الأسرة متوسطة الحجم (5-7 أفراد)");
    }

    // Community building type bonus
    if (["public_facility", "infrastructure"].includes(buildingType)) {
      vulnerabilityScore += 20;
      reasons.push("منشأة حيوية عامة تخدم المجتمع أو بنية تحتية أساسية");
    }

    // Bound vulnerabilityScore to [1, 100]
    vulnerabilityScore = Math.max(1, Math.min(100, vulnerabilityScore));

    // VulneraMind Composite prioritisation: 40% AI Damage severity assessment + 60% vulnerability metrics
    const priorityScore = Math.max(1, Math.min(100, Math.round(0.4 * aiAnalysis.priorityScore + 0.6 * vulnerabilityScore)));
    reasons.push(`تقييم سلامة الهيكل الذكي: ${aiAnalysis.reasoning} (درجة الخطورة: ${aiAnalysis.severity})`);

    const id = crypto.randomUUID();
    const caseId = generateRebuildCaseId();

    const fullAiAnalysis = {
      ...aiAnalysis,
      vulnerabilityScore,
      vulnerabilityFactors: {
        ageOver60: Number(ageOver60) || 0,
        childrenUnder5: Number(childrenUnder5) || 0,
        chronicConditions: chronicConditions === true || String(chronicConditions) === "true",
        lossOfIncome: lossOfIncome === true || String(lossOfIncome) === "true"
      }
    };

    const newRequest = {
      id,
      caseId,
      requesterName,
      requesterPhone,
      governorate,
      area,
      block: block || null,
      buildingType,
      damageType,
      damageDescription,
      imageUrl: imageUrl || null,
      familySize: Number(familySize) || 1,
      urgencyLevel,
      priorityScore,
      priorityReasons: JSON.stringify(reasons),
      status: "pending",
      assignedOrgId: null,
      aiAnalysis: fullAiAnalysis,
      // Howeity sovereign identity
      requesterDid: requesterDid || null,
      isVerified,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await db.insert(rebuildRequestsTable).values(newRequest);

    res.status(201).json({ ...newRequest, isVerified });
  } catch (err) {
    logger.error({ err }, "Failed to create rebuild request");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// 4. GET /api/rebuild/requests - Fetch rebuild requests with filters
// LOCKED DOWN: this list exposes applicant PII (requesterName/Phone, precise
// location gov/area/block, damageDescription, familySize) and requesterDid —
// the keystone of a DID -> civil-registry dossier harvest chain. It is gated to
// the SAME authorized responders the PATCH /requests/:id handler allows:
// requireAuth + super_admin OR an active partner-org membership. Filtering /
// pagination are unchanged for authorized callers.
router.get("/requests", requireAuth, async (req: AuthedRequest, res) => {
  try {
    // Mirror the PATCH /requests/:id authorization: super_admins, or users who
    // are active members of at least one registered partner organization, may
    // see the applicant registry. Everyone else (authenticated but unaffiliated)
    // is rejected exactly like the PATCH handler does.
    const isSuperAdmin = req.user.role === "super_admin";
    const userMemberships = await db
      .select()
      .from(organizationMembersTable)
      .where(
        and(
          eq(organizationMembersTable.userId, req.user.id),
          eq(organizationMembersTable.status, "active")
        )
      );
    const userOrgIds = userMemberships.map(m => m.organizationId);

    if (!isSuperAdmin && userOrgIds.length === 0) {
      res.status(403).json({ error: "Forbidden", message: "Only registered partner organizations can view applicant cases." });
      return;
    }

    const { governorate, status, buildingType, assignedOrgId } = req.query;
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    let queries = [];
    if (governorate) queries.push(eq(rebuildRequestsTable.governorate, governorate as string));
    if (status) queries.push(eq(rebuildRequestsTable.status, status as string));
    if (buildingType) queries.push(eq(rebuildRequestsTable.buildingType, buildingType as string));
    if (assignedOrgId) {
      if (assignedOrgId === "null") {
        queries.push(sql`${rebuildRequestsTable.assignedOrgId} IS NULL`);
      } else {
        queries.push(eq(rebuildRequestsTable.assignedOrgId, assignedOrgId as string));
      }
    }

    const requests = await db
      .select()
      .from(rebuildRequestsTable)
      .where(queries.length > 0 ? and(...queries) : undefined)
      .orderBy(desc(rebuildRequestsTable.priorityScore))
      .limit(limit)
      .offset(offset);

    res.json(requests);
  } catch (err) {
    logger.error({ err }, "Failed to query rebuild requests");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// 5. PATCH /api/rebuild/requests/:id - Edit status / assign organization
router.patch("/requests/:id", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const id = req.params.id;
    const { status, assignedOrgId, completionDate } = req.body;

    const [existing] = await db
      .select()
      .from(rebuildRequestsTable)
      .where(eq(rebuildRequestsTable.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "NotFound", message: "Rebuild case not found" });
      return;
    }

    // Role verification
    const isSuperAdmin = req.user.role === "super_admin";
    
    // Check if user is an active org member
    const userMemberships = await db
      .select()
      .from(organizationMembersTable)
      .where(
        and(
          eq(organizationMembersTable.userId, req.user.id),
          eq(organizationMembersTable.status, "active")
        )
      );

    const userOrgIds = userMemberships.map(m => m.organizationId);

    if (!isSuperAdmin && userOrgIds.length === 0) {
      res.status(403).json({ error: "Forbidden", message: "Only registered partner organizations can manage cases." });
      return;
    }

    const updates: Partial<typeof rebuildRequestsTable.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (status) {
      // Reject any status outside the canonical set the stats/neighborhood
      // aggregates and the RebuildOS UI selector understand. Without this an
      // arbitrary string would be persisted and then silently dropped from
      // every FILTER aggregate and rendered with the fallback meta.
      if (!(REBUILD_STATUSES as readonly string[]).includes(status)) {
        res.status(400).json({
          error: "ValidationFailed",
          messageAr: "حالة غير صالحة.",
          messageEn: "Invalid status value.",
        });
        return;
      }
      // Non-super_admins can only change status if their organization is assigned to the request
      if (!isSuperAdmin) {
        const isAssignedToUserOrg = existing.assignedOrgId && userOrgIds.includes(existing.assignedOrgId);
        if (!isAssignedToUserOrg) {
          res.status(403).json({ error: "Forbidden", message: "You can only update cases assigned to your organization." });
          return;
        }
      }
      updates.status = status;
      if (status === "completed") {
        if (completionDate !== undefined && completionDate !== null && completionDate !== "") {
          if (typeof completionDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(completionDate)) {
            res.status(400).json({ error: "BadRequest", message: "completionDate must be YYYY-MM-DD." });
            return;
          }
          updates.completionDate = completionDate;
        } else {
          updates.completionDate = new Date().toISOString().split("T")[0];
        }
      }
    }

    if (assignedOrgId !== undefined) {
      if (assignedOrgId !== null) {
        // Super admin can assign anyone; org admin can only assign to their own organization
        if (!isSuperAdmin && !userOrgIds.includes(assignedOrgId)) {
          res.status(403).json({ error: "Forbidden", message: "You can only assign cases to your own organization." });
          return;
        }
        updates.assignedOrgId = assignedOrgId;
      } else {
        // Unassigning: super admin only, or if user belongs to the currently assigned org
        if (!isSuperAdmin && (!existing.assignedOrgId || !userOrgIds.includes(existing.assignedOrgId))) {
          res.status(403).json({ error: "Forbidden", message: "You cannot unassign this organization." });
          return;
        }
        updates.assignedOrgId = null;
      }
    }

    await db
      .update(rebuildRequestsTable)
      .set(updates)
      .where(eq(rebuildRequestsTable.id, id));

    const [updated] = await db
      .select()
      .from(rebuildRequestsTable)
      .where(eq(rebuildRequestsTable.id, id))
      .limit(1);

    res.json(updated);
  } catch (err) {
    logger.error({ err }, "Failed to update rebuild request");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// 6. POST /api/rebuild/deliveries - Log block-level aid shipment
router.post("/deliveries", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const {
      donorName,
      organizationId,
      governorate,
      area,
      block,
      materialCategory,
      quantity,
      unit,
      deliveryDate,
      rebuildRequestId,
      notes,
    } = req.body;

    if (!donorName || !organizationId || !governorate || !area || !block || !materialCategory || quantity === undefined || !unit || !deliveryDate) {
      res.status(400).json({ error: "BadRequest", message: "Please fill all required delivery details." });
      return;
    }
    // Validate/bound client input so malformed values return 400, not a DB 500
    // (varchar overflow / invalid date / out-of-range int / non-existent FK).
    if (typeof deliveryDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)) {
      res.status(400).json({ error: "BadRequest", message: "deliveryDate must be YYYY-MM-DD." });
      return;
    }
    const qty = Math.trunc(Number(quantity));
    if (!Number.isFinite(qty) || qty < 0 || qty > 2147483647) {
      res.status(400).json({ error: "BadRequest", message: "quantity must be a non-negative whole number." });
      return;
    }
    if (rebuildRequestId !== undefined && rebuildRequestId !== null && rebuildRequestId !== "") {
      if (typeof rebuildRequestId !== "string" || rebuildRequestId.length > 36) {
        res.status(400).json({ error: "BadRequest", message: "Invalid rebuildRequestId." });
        return;
      }
      const [linkedReq] = await db
        .select({ id: rebuildRequestsTable.id })
        .from(rebuildRequestsTable)
        .where(eq(rebuildRequestsTable.id, rebuildRequestId))
        .limit(1);
      if (!linkedReq) {
        res.status(404).json({ error: "NotFound", message: "Linked rebuild request not found." });
        return;
      }
    }

    const isSuperAdmin = req.user.role === "super_admin";
    const userMemberships = await db
      .select()
      .from(organizationMembersTable)
      .where(
        and(
          eq(organizationMembersTable.userId, req.user.id),
          eq(organizationMembersTable.status, "active")
        )
      );

    const userOrgIds = userMemberships.map(m => m.organizationId);

    // Verify deliverer permissions
    if (!isSuperAdmin && !userOrgIds.includes(organizationId)) {
      res.status(403).json({ error: "Forbidden", message: "You can only log shipments delivered by your own organization." });
      return;
    }

    // VulneraMind Duplicate Block-level Delivery Check
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysAgoStr = sevenDaysAgo.toISOString().split("T")[0];

    const duplicateDeliveries = await db
      .select()
      .from(aidBlockDeliveriesTable)
      .where(
        and(
          eq(aidBlockDeliveriesTable.governorate, governorate),
          eq(aidBlockDeliveriesTable.area, area),
          eq(aidBlockDeliveriesTable.block, block),
          eq(aidBlockDeliveriesTable.materialCategory, materialCategory),
          sql`${aidBlockDeliveriesTable.deliveryDate} >= ${sevenDaysAgoStr}`
        )
      );

    let finalNotes = notes || null;
    if (duplicateDeliveries.length > 0) {
      const warningText = `[DUPLICATE_WARNING] A delivery of ${materialCategory} was already logged in this block on ${duplicateDeliveries[0]!.deliveryDate}.`;
      finalNotes = finalNotes ? `${finalNotes} | ${warningText}` : warningText;
    }

    const id = crypto.randomUUID();
    const newDelivery = {
      id,
      donorName: String(donorName).slice(0, 255),
      organizationId,
      governorate: String(governorate).slice(0, 100),
      area: String(area).slice(0, 255),
      block: String(block).slice(0, 100),
      materialCategory: String(materialCategory).slice(0, 50),
      quantity: qty,
      unit: String(unit).slice(0, 50),
      deliveryDate,
      status: "delivered",
      rebuildRequestId: rebuildRequestId || null,
      notes: finalNotes,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await db.insert(aidBlockDeliveriesTable).values(newDelivery);

    res.status(201).json(newDelivery);
  } catch (err) {
    logger.error({ err }, "Failed to log aid delivery");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// 7. GET /api/rebuild/deliveries - List shipments with filters
router.get("/deliveries", async (req, res) => {
  try {
    const { governorate, area, block, materialCategory, organizationId } = req.query;
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    let queries = [];
    if (governorate) queries.push(eq(aidBlockDeliveriesTable.governorate, governorate as string));
    if (area) queries.push(eq(aidBlockDeliveriesTable.area, area as string));
    if (block) queries.push(eq(aidBlockDeliveriesTable.block, block as string));
    if (materialCategory) queries.push(eq(aidBlockDeliveriesTable.materialCategory, materialCategory as string));
    if (organizationId) queries.push(eq(aidBlockDeliveriesTable.organizationId, organizationId as string));

    const deliveries = await db
      .select()
      .from(aidBlockDeliveriesTable)
      .where(queries.length > 0 ? and(...queries) : undefined)
      .orderBy(desc(aidBlockDeliveriesTable.deliveryDate))
      .limit(limit)
      .offset(offset);

    res.json(deliveries);
  } catch (err) {
    logger.error({ err }, "Failed to fetch aid deliveries");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
