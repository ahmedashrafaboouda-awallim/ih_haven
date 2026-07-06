import { Router } from "express";
import crypto from "crypto";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import OpenAI from "openai";
import { eq, desc, and, isNull } from "drizzle-orm";
import { db, voiceIntakesTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { type AuthedRequest } from "../middlewares/auth.js";
import { fetchLatestKeys } from "../lib/ai-assistant.js";
import { logger } from "../lib/logger.js";

const router = Router();

// Clinical/operational staff allowed to run the expensive AI clinical-intake
// extraction and read full clinical transcripts. These are the roles that
// handle cases / medical intake. Read-only / non-clinical roles
// (donor_viewer, content_writer, auditor) are deliberately EXCLUDED — they get
// a 403 from requireRole even though they are authenticated.
const CLINICAL_ROLES = [
  "super_admin",
  "org_admin",
  "field_officer",
  "verifier",
] as const;

// Dedicated tight limiter for the expensive AI extraction route. POST /process
// fans out to an upstream LLM (and a key-rotated fallback pool in dev), so it is
// far costlier than an ordinary write and warrants its own ceiling rather than
// the app-wide writeLimiter. Mirrors the og.ts limiter shape + DISABLE_RATE_LIMIT
// dev/test escape hatch, attached locally so app.ts stays untouched.
const aiProcessLimiter = rateLimit({
  windowMs: 60_000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999_999 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too Many Requests",
    messageEn: "Too many AI requests. Please wait a moment and try again.",
    messageAr: "طَلَبات ذَكاء اِصطِناعي كَثيرة جِدًّا. اِنتَظِر لَحظة ثُمَّ حاوِل مُجَدَّدًا.",
  },
});

// Clinical notes are forwarded verbatim into an LLM prompt; cap their length to
// bound prompt cost and reject obviously abusive payloads with a clean 400.
const processSchema = z.object({
  notes: z.string().trim().min(1).max(8000),
});

// List pagination clamp — mirrors the martyrs/rebuild/voices pattern
// (limit default 50, hard max 100; offset >= 0).
const LIST_DEFAULT_LIMIT = 50;
const LIST_MAX_LIMIT = 100;

const NVIDIA_BASE_URL = process.env.NVIDIA_BASE_URL ?? "https://integrate.api.nvidia.com/v1";
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
const FREE_LLM_BASE_URL = process.env.FREE_LLM_BASE_URL ?? "https://aiapiv2.pekpik.com/v1";
const isGemini = !NVIDIA_API_KEY && !!GEMINI_API_KEY;
const DEFAULT_MODEL = isGemini ? "gemini-1.5-flash" : "z-ai/glm4.7";
const ASSISTANT_MODEL = process.env.ASSISTANT_MODEL ?? DEFAULT_MODEL;

const aiClient = NVIDIA_API_KEY
  ? new OpenAI({
      baseURL: NVIDIA_BASE_URL,
      apiKey: NVIDIA_API_KEY,
    })
  : GEMINI_API_KEY
  ? new OpenAI({
      baseURL: GEMINI_BASE_URL,
      apiKey: GEMINI_API_KEY,
    })
  : null;

async function parseClinicalNotes(notes: string): Promise<{
  patientName: string;
  observations: string;
  diagnosis: string;
  actionItems: string[];
  tickets: { category: string; description: string }[];
}> {
  const fallback = {
    patientName: "غير محدد (Unspecified)",
    observations: "تنبؤ احتياطي: تم استخراج الملاحظات مبدئياً.",
    diagnosis: "تعذر الاتصال بذكاء التشخيص. يرجى مراجعة الملاحظات يدوياً.",
    actionItems: ["مراجعة المريض سريرياً خلال 24 ساعة"],
    tickets: [{ category: "medical", description: "مستلزمات طبية عامة" }]
  };

  const prompt = `You are a world-class Telehealth clinical note-taking AI agent for RahmaCare's Ather AI system.
Evaluate the following raw vocal note from a field doctor/coordinator in Gaza and convert it into a structured JSON response.

Doctor Note: ${notes}

Analyze the note and return ONLY a valid JSON object matching this schema (do not wrap in markdown code blocks, do not include any other text, just raw JSON):
{
  "patientName": "string (name of patient mentioned, or 'Unspecified' in Arabic)",
  "observations": "string (summary of clinical observations and symptoms in Arabic)",
  "diagnosis": "string (preliminary diagnosis or clinical evaluation summary in Arabic)",
  "actionItems": ["string (list of medical follow-up tasks or clinical action items in Arabic)"],
  "tickets": [
    {
      "category": "medical" | "food" | "water" | "shelter" | "hygiene",
      "description": "string (description of aid or medicine dispatch ticket needed in Arabic)"
    }
  ]
}`;

  // 1. Try static configured aiClient if available
  if (aiClient) {
    try {
      const response = await aiClient.chat.completions.create({
        model: ASSISTANT_MODEL,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1,
        max_tokens: 1000,
      });

      const content = response.choices?.[0]?.message?.content?.trim() ?? "";
      const jsonString = content.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
      const parsed = JSON.parse(jsonString);

      return {
        patientName: typeof parsed.patientName === "string" ? parsed.patientName : "غير محدد",
        observations: typeof parsed.observations === "string" ? parsed.observations : "غير محدد",
        diagnosis: typeof parsed.diagnosis === "string" ? parsed.diagnosis : "غير محدد",
        actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
        tickets: Array.isArray(parsed.tickets) ? parsed.tickets : []
      };
    } catch (err) {
      logger.error({ err }, "Static Ather AI clinical parsing failed, trying free keys");
    }
  }

  // 2. Try free LLM API key pool — DEV-ONLY. Never in production (would ship
  // request content to an untrusted third-party LLM); production falls through
  // to the local fallback below.
  if (process.env.NODE_ENV !== "test" && process.env.NODE_ENV !== "production") {
    try {
      const keys = await fetchLatestKeys();
      if (keys.length > 0) {
        const startIndex = Math.floor(Math.random() * keys.length);
        for (let i = 0; i < keys.length; i++) {
          const keyIndex = (startIndex + i) % keys.length;
          const apiKey = keys[keyIndex]!;
          
          const freeClient = new OpenAI({
            baseURL: FREE_LLM_BASE_URL,
            apiKey: apiKey,
          });

          const model = process.env.ASSISTANT_MODEL ?? "gemini-2.5-flash";

          try {
            const response = await freeClient.chat.completions.create({
              model,
              messages: [{ role: "user", content: prompt }],
              temperature: 0.1,
              max_tokens: 1000,
            });

            const content = response.choices?.[0]?.message?.content?.trim() ?? "";
            const jsonString = content.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
            const parsed = JSON.parse(jsonString);

            return {
              patientName: typeof parsed.patientName === "string" ? parsed.patientName : "غير محدد",
              observations: typeof parsed.observations === "string" ? parsed.observations : "غير محدد",
              diagnosis: typeof parsed.diagnosis === "string" ? parsed.diagnosis : "غير محدد",
              actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
              tickets: Array.isArray(parsed.tickets) ? parsed.tickets : []
            };
          } catch (err) {
            logger.warn({ keyIndex, err }, "Free Ather AI clinical parsing failed");
          }
        }
      }
    } catch (err) {
      logger.error({ err }, "Error retrieving free keys for Ather AI");
    }
  }

  // 3. Fallback to local regex-based logic if all API options fail
  try {
    const patientMatch = notes.match(/(?:المريض|مريض)\s+([\u0600-\u06FF\w\s]+?)(?:\s+يعاني|\s+عمره|\s+من|\s+بسبب|\s+لديه|$)/i);
    const name = patientMatch ? patientMatch[1]!.trim() : "غير محدد (Unspecified)";
    
    return {
      patientName: name,
      observations: notes,
      diagnosis: "تم استخراج التشخيص احتياطياً (محلية سيادية).",
      actionItems: ["صرف الأدوية المذكورة في الملاحظات", "متابعة الحالة الصحية دورياً"],
      tickets: [
        { category: "medical", description: "صرف أدوية ومسكنات للألم" }
      ]
    };
  } catch (err) {
    logger.error({ err }, "Ather AI local fallback parsing failed");
    return fallback;
  }
}

// POST /api/ather-ai/process
router.post("/process", aiProcessLimiter, requireAuth, requireRole(...CLINICAL_ROLES), async (req: AuthedRequest, res) => {
  try {
    const parsed = processSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "BadRequest",
        message: "Clinical notes string is required (1–8000 characters).",
        issues: parsed.error.issues.slice(0, 5),
      });
      return;
    }
    const { notes } = parsed.data;

    const structuredNotes = await parseClinicalNotes(notes);
    
    // Save report in the database using the existing voice_intakes table
    const reportId = crypto.randomUUID();
    const publicToken = crypto.randomBytes(16).toString("hex");
    
    await db.insert(voiceIntakesTable).values({
      id: reportId,
      publicToken,
      transcript: notes,
      transcriptSource: "server",
      extracted: structuredNotes,
      status: "extracted",
      createdAt: new Date(),
      updatedAt: new Date()
    });

    res.status(200).json({
      id: reportId,
      createdAt: new Date(),
      ...structuredNotes
    });
  } catch (err) {
    logger.error({ err }, "Failed in Ather AI processor");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// GET /api/ather-ai/reports - Retrieve structured reports history
//
// LIST projection is deliberately lightweight: it returns ONLY the columns the
// list view needs (id, createdAt) plus the two short summary scalars from the
// extracted payload (patientName, diagnosis). The full `transcript` (raw,
// potentially-sensitive clinical PII) and the rest of the `extracted` payload
// (observations / actionItems / tickets) are NOT included here — fetch those
// per-report via GET /reports/:id. Paginated with a clamped limit/offset.
router.get("/reports", requireAuth, requireRole(...CLINICAL_ROLES), async (req: AuthedRequest, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || LIST_DEFAULT_LIMIT, 1), LIST_MAX_LIMIT);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const reports = await db
      .select({
        id: voiceIntakesTable.id,
        createdAt: voiceIntakesTable.createdAt,
        extracted: voiceIntakesTable.extracted,
      })
      .from(voiceIntakesTable)
      // voice_intakes is shared: the PUBLIC voice-intake flow also sets
      // status='extracted' (with a beneficiary transcript + submitterIpHash).
      // Clinical /process rows have NO submitterIpHash, so scope the clinical
      // reports to those only — otherwise public beneficiaries' PII leaks here.
      .where(and(eq(voiceIntakesTable.status, "extracted"), isNull(voiceIntakesTable.submitterIpHash)))
      .orderBy(desc(voiceIntakesTable.createdAt))
      .limit(limit)
      .offset(offset);

    const results = reports.map(r => {
      const extracted = (r.extracted ?? {}) as { patientName?: unknown; diagnosis?: unknown };
      return {
        id: r.id,
        createdAt: r.createdAt,
        patientName: typeof extracted.patientName === "string" ? extracted.patientName : "غير محدد",
        diagnosis: typeof extracted.diagnosis === "string" ? extracted.diagnosis : "",
      };
    });

    res.json(results);
  } catch (err) {
    logger.error({ err }, "Failed to fetch clinical reports");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// GET /api/ather-ai/reports/:id - Fetch details of a specific report
router.get("/reports/:id", requireAuth, requireRole(...CLINICAL_ROLES), async (req: AuthedRequest, res) => {
  try {
    const id = req.params.id;
    const [report] = await db
      .select()
      .from(voiceIntakesTable)
      .where(eq(voiceIntakesTable.id, id))
      .limit(1);
    
    // Treat any row carrying a submitterIpHash as a PUBLIC voice-intake row, not
    // a clinical report — 404 so its beneficiary transcript can't be read here.
    if (!report || report.status !== "extracted" || report.submitterIpHash !== null) {
      res.status(404).json({ error: "NotFound", message: "Clinical report not found." });
      return;
    }
    
    res.json({
      id: report.id,
      createdAt: report.createdAt,
      transcript: report.transcript,
      ...(report.extracted as any)
    });
  } catch (err) {
    logger.error({ err }, "Failed to fetch clinical report details");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
