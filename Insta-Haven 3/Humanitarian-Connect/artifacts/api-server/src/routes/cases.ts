import { Router } from "express";
import { db, casesTable, caseNotesTable, activityLogsTable, assignmentsTable, caseTranslationsTable, caseEventsTable, caseOutcomesTable, donationsTable, organizationMembersTable, CASE_STATUSES, AID_CARGO_CATEGORIES, AID_REPORTER_ROLES } from "@workspace/db";
import { eq, desc, and, or, ilike, sql, inArray } from "drizzle-orm";
import { z } from "zod/v4";
import { requireAuth, requirePermission, requireRole } from "../middlewares/auth.js";
import { computePriority } from "../lib/prioritization.js";
import { generateId, generateCaseId } from "../lib/id.js";
import { enqueue } from "../lib/queue.js";
import { JOB_CASE_ESCALATION } from "../lib/jobs.js";
import { logger } from "../lib/logger.js";
import {
  generateAiTriage,
  AiTriageUnavailableError,
  AiTriageInvalidResponseError,
  VALID_NEED_TYPES,
  VALID_URGENCY,
  type AiTriageSuggestion,
} from "../lib/ai-triage.js";
import {
  generateAiDuplicateCheck,
  AiDuplicateCheckUnavailableError,
  AiDuplicateCheckInvalidResponseError,
  type AiDuplicatesResult,
  type DuplicateCheckCandidate,
} from "../lib/ai-duplicate-check.js";
import {
  generateAiResponderMatch,
  AiResponderMatchUnavailableError,
  AiResponderMatchInvalidResponseError,
  type AiResponderMatchResult,
  type ResponderMatchCandidate,
} from "../lib/ai-responder-match.js";
import {
  generateAiAuditorSummary,
  AiAuditorSummaryUnavailableError,
  AiAuditorSummaryInvalidResponseError,
  type AiAuditorSummary,
} from "../lib/ai-auditor-summary.js";
import {
  generateAiTranslation,
  AiTranslateUnavailableError,
  AiTranslateInvalidResponseError,
  hashTranslationSource,
  TRANSLATE_LANGS,
  type TranslateLang,
} from "../lib/ai-translate.js";
import {
  retrieveChunksForCase,
  type CasePanelKind,
} from "../lib/ai-grounding.js";
import { respondersTable } from "@workspace/db";
import rateLimit from "express-rate-limit";
import { crisisAwareLimiter } from "../lib/crisis-aware-limiter.js";
import {
  extractAidRequestFromTranscript,
  AiVoiceExtractUnavailableError,
  AiVoiceExtractInvalidResponseError,
} from "../lib/ai-voice-extract.js";
import { verifyDidSignature } from "../lib/did-verify.js";
import { consumeNonce, canonicalPayload } from "../lib/did-challenge.js";

const router = Router();

// Tracking-code shape for owner-managed (signed) case lookups. Mirrors the
// public /track + passport regexes: 2–4 alpha prefix, a year-ish block, then an
// alnum tail. Used by POST /consent to validate the caller-supplied caseId
// BEFORE any DB read.
const MANAGE_TRACK_CODE_RE = /^[A-Z]{2,4}-[A-Z0-9-]{4,16}$/;

function parseJson<T>(val: string, fallback: T): T {
  try { return JSON.parse(val) as T; } catch { return fallback; }
}

// Roles permitted to SEE the AI auditor summary on a case. Mirrors the
// generation route's allow-list — see POST /:id/ai-auditor-summary. Field
// officers, verifiers, donor viewers, and volunteer coordinators all have
// `cases:read`, so we cannot rely on the permission check alone to keep
// AI-synthesized case summaries out of their hands; we redact the field
// at serialization time instead.
const AUDITOR_SUMMARY_VIEWER_ROLES = new Set<string>([
  "super_admin",
  "org_admin",
  "auditor",
]);

// Roles permitted to SEE identifying beneficiary PII on a case (full name,
// phone, exact area, free-text description, contact method, vulnerability
// counts/flags). Every authenticated role has `cases:read`, so the permission
// gate alone lets low-trust roles (donor_viewer, auditor, volunteer_coordinator)
// read every case row — including the raw identifying fields the beneficiary
// trusted us with. We therefore redact those fields at serialization time for
// any role OUTSIDE this set, mirroring how the AI auditor summary is gated
// above. Non-identifying fields (id, caseId, status, priority, needTypes,
// governorate, timestamps) are KEPT for every role so dashboards still
// function. NOTE: this is FIELD-level redaction only — list scoping (which
// rows a role sees at all) is a separate threat-model decision left unchanged.
const CASE_PII_VIEWER_ROLES = new Set<string>([
  "super_admin",
  "org_admin",
  "field_officer",
  "verifier",
]);

function viewerRoleFromReq(req: { user?: { role?: string } }): string | undefined {
  return req.user?.role;
}

// LIST-level (row) scoping for GET / — a SEPARATE threat-model decision from the
// field-level PII redaction above. The shared `cases` table has NO org column
// (intentional shared operational triage surface), so "which rows a role sees"
// is governed here.
//
// OPERATIONAL / OVERSIGHT roles keep the full cross-org list (PII still redacted
// per CASE_PII_VIEWER_ROLES):
//   - super_admin, org_admin, field_officer, verifier — run the shared triage
//     queue and need the platform-wide surface to do their jobs.
//   - auditor — a deliberately PLATFORM-WIDE integrity/oversight role (it also
//     holds audit:read / users:read, is the audience for the AI auditor summary,
//     and is documented as cross-org oversight in ai-grounding P03). Scoping it
//     to a single org would defeat its purpose, and its PII is already redacted.
//     read_only API keys are downgraded to `auditor` (see auth.ts) and are
//     org-scoped system users, but they are integration/oversight clients, not a
//     funder enumerating beneficiaries; leaving them on the full (PII-redacted)
//     list preserves their existing read behaviour.
//
// FUNDER / VIEWER role does NOT get the cross-org beneficiary roster:
//   - donor_viewer — a pure funder. Even with PII field-redaction, the unscoped
//     list leaks the EXISTENCE + metadata of every beneficiary case platform-wide
//     (a cross-org enumeration). We scope its list to cases LINKED to the donor's
//     own active org(s) via an assignment (assignments.organization_id). See the
//     LINKAGE note in the GET / handler for why we use the direct assignment org
//     column rather than the fragile responder→membership fallback.
const CASE_LIST_FULL_SCOPE_ROLES = new Set<string>([
  "super_admin",
  "org_admin",
  "field_officer",
  "verifier",
  "auditor",
]);

// Roles permitted to CLOSE a case WITHOUT recording a verified outcome
// (closeWithoutOutcome=true). The impact-loop spine requires an outcome on every
// close so a "resolved" case can never exist without a recorded result — but a
// case can legitimately resolve with nothing delivered (duplicate, withdrawn,
// referred elsewhere), and forcing a fake outcome would be dishonest. We let
// only the oversight roles bypass the outcome requirement, mirroring the
// requireRole("super_admin","org_admin") gate used elsewhere for privileged
// case-admin actions. Field officers / verifiers must record an honest outcome.
const CLOSE_WITHOUT_OUTCOME_ROLES = new Set<string>(["super_admin", "org_admin"]);

// Validated close-with-outcome payload. deliveredCategory reuses
// AID_CARGO_CATEGORIES and confirmedBy reuses AID_REPORTER_ROLES so the impact
// loop speaks the same vocabulary as aid distributions. deliveredSummary is a
// single bilingual-agnostic string the caller supplies (mirrored into both
// AR/EN columns) OR explicit deliveredSummaryAr/En; quantity/value/distribution
// are optional. All bilingual case_event copy is generated server-side below.
const closeOutcomeSchema = z.object({
  deliveredCategory: z.enum(AID_CARGO_CATEGORIES),
  deliveredSummary: z.string().trim().max(2000).optional(),
  deliveredSummaryAr: z.string().trim().max(2000).optional(),
  deliveredSummaryEn: z.string().trim().max(2000).optional(),
  metNeed: z.boolean(),
  confirmedBy: z.enum(AID_REPORTER_ROLES).optional(),
  quantity: z.number().int().min(0).max(10_000_000).optional(),
  estimatedValueUsd: z.number().int().min(0).max(1_000_000_000).optional(),
  distributionId: z.string().trim().max(36).optional(),
});

function formatCase(
  c: typeof casesTable.$inferSelect,
  viewerRole?: string,
) {
  const canSeeAuditorSummary =
    viewerRole != null && AUDITOR_SUMMARY_VIEWER_ROLES.has(viewerRole);
  // Default to redacted when the role is unknown/absent (fail closed): only an
  // explicitly allow-listed role gets the identifying fields.
  const canSeePii =
    viewerRole != null && CASE_PII_VIEWER_ROLES.has(viewerRole);

  const needTypes = parseJson<string[]>(c.needTypes, []);
  const groundingInput = {
    needTypes,
    urgencyLevel: c.urgencyLevel,
    governorate: c.governorate,
    area: c.area,
    hasPregnancy: c.hasPregnancy,
    hasChronicIllness: c.hasChronicIllness,
    status: c.status,
  };
  const grounding = (panel: CasePanelKind) => ({
    chunks: retrieveChunksForCase(panel, groundingInput).map((ch) => ({
      id: ch.id,
      source: ch.source,
      title: ch.title,
    })),
  });

  return {
    // Explicit allowlist instead of `...c`: never spread the raw row, so a
    // future PII column added to the schema cannot silently leak to every
    // role. Non-identifying, always-safe fields first.
    id: c.id,
    caseId: c.caseId,
    governorate: c.governorate,
    familySize: c.familySize,
    urgencyLevel: c.urgencyLevel,
    shelterCondition: c.shelterCondition,
    consentGiven: c.consentGiven,
    status: c.status,
    priorityScore: c.priorityScore,
    priorityLevel: c.priorityLevel,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    needTypes,
    priorityReasons: parseJson<string[]>(c.priorityReasons, []),

    // Identifying PII — only for the authorized roles. For everyone else we
    // emit a non-identifying placeholder/null so the shape stays stable but
    // nothing identifying ships on the wire.
    fullName: canSeePii ? c.fullName : null,
    phone: canSeePii ? c.phone : null,
    area: canSeePii ? c.area : null,
    description: canSeePii ? c.description : null,
    contactMethod: canSeePii ? c.contactMethod : null,
    childrenCount: canSeePii ? c.childrenCount : null,
    elderlyCount: canSeePii ? c.elderlyCount : null,
    disabilityCount: canSeePii ? c.disabilityCount : null,
    hasPregnancy: canSeePii ? c.hasPregnancy : null,
    hasChronicIllness: canSeePii ? c.hasChronicIllness : null,
    // Honesty flag so the UI can render a "details hidden for your role"
    // affordance instead of pretending the case has no identifying data.
    piiRedacted: !canSeePii,

    aiTriageSuggestion: c.aiTriageSuggestion as AiTriageSuggestion | null,
    aiTriageGeneratedAt: c.aiTriageGeneratedAt,
    aiTriageModel: c.aiTriageModel,
    aiTriageGrounding: c.aiTriageSuggestion ? grounding("triage") : null,
    aiDuplicatesCheck: c.aiDuplicatesCheck as AiDuplicatesResult | null,
    aiDuplicatesGeneratedAt: c.aiDuplicatesGeneratedAt,
    aiDuplicatesModel: c.aiDuplicatesModel,
    aiDuplicatesGrounding: c.aiDuplicatesCheck ? grounding("duplicates") : null,
    aiResponderMatch: c.aiResponderMatch as AiResponderMatchResult | null,
    aiResponderMatchGeneratedAt: c.aiResponderMatchGeneratedAt,
    aiResponderMatchModel: c.aiResponderMatchModel,
    aiResponderMatchGrounding: c.aiResponderMatch
      ? grounding("responder_match")
      : null,
    aiAuditorSummary: canSeeAuditorSummary
      ? (c.aiAuditorSummary as AiAuditorSummary | null)
      : null,
    aiAuditorSummaryGeneratedAt: canSeeAuditorSummary
      ? c.aiAuditorSummaryGeneratedAt
      : null,
    aiAuditorSummaryModel: canSeeAuditorSummary
      ? c.aiAuditorSummaryModel
      : null,
    aiAuditorSummaryGrounding:
      canSeeAuditorSummary && c.aiAuditorSummary ? grounding("auditor") : null,
  };
}

// Voice extraction is AI-expensive; keep at 6/min base but let it scale
// to 30/min at sev=5 so field teams can process call recordings in bulk.
const voiceExtractLimiter = crisisAwareLimiter({ windowMs: 60_000, baseMax: 6 });

router.post("/voice-extract", voiceExtractLimiter, async (req, res) => {
  const transcript = typeof req.body?.transcript === "string" ? req.body.transcript.trim() : "";
  if (!transcript) {
    res.status(400).json({ error: "Bad Request", message: "transcript is required" });
    return;
  }
  if (transcript.length > 4000) {
    res.status(400).json({ error: "Bad Request", message: "transcript too long" });
    return;
  }
  try {
    const { extraction, model } = await extractAidRequestFromTranscript(transcript);
    res.json({ extraction, model });
  } catch (err) {
    if (err instanceof AiVoiceExtractUnavailableError) {
      res.status(503).json({ error: "Service Unavailable", message: "AI voice extraction is not configured." });
      return;
    }
    if (err instanceof AiVoiceExtractInvalidResponseError) {
      logger.warn({ err: err.message, raw: err.raw.slice(0, 400) }, "voice extraction invalid response");
      res.status(502).json({ error: "Bad Gateway", message: "AI returned an unexpected response. Please try again." });
      return;
    }
    logger.error({ err }, "voice extraction failed");
    res.status(500).json({ error: "Internal Server Error", message: "Voice extraction failed." });
  }
});

router.post("/", async (req, res) => {
  const body = req.body;
  if (!body.fullName || !body.phone || !body.governorate || !body.area || !body.description || !body.needTypes) {
    res.status(400).json({ error: "Bad Request", message: "Missing required fields" });
    return;
  }
  if (!body.consentGiven) {
    res.status(400).json({ error: "Bad Request", message: "Consent is required" });
    return;
  }

  // ── OPTIONAL sovereign-identity anchor (Impact-Loop Phase 3b) ──────────────
  // A beneficiary with an unlocked Howeity identity MAY anchor this case to their
  // DID. This is purely additive: if the three signing fields are absent the flow
  // is EXACTLY as before (no submitterDid, referralConsent stays false, no crypto
  // touched) so the low-friction PUBLIC path for the vast majority is untouched.
  //
  // When all three signing fields are present we prove DID control before storing
  // anything: atomically consume the single-use nonce, then verify the Ed25519
  // signature over canonicalPayload("case_submit", did, nonce) against the DID's
  // STORED key. A failure is a hard 401 — we NEVER silently store an unverified
  // DID (that would let anyone claim another person's identity on a case).
  let anchoredDid: string | null = null;
  let anchoredReferralConsent = false;
  const submitterDid = typeof body.submitterDid === "string" ? body.submitterDid.trim() : "";
  const submitterNonce = typeof body.submitterNonce === "string" ? body.submitterNonce : "";
  const submitterSignature = typeof body.submitterSignature === "string" ? body.submitterSignature : "";
  if (submitterDid && submitterNonce && submitterSignature) {
    const now = Date.now();
    if (!(await consumeNonce(submitterDid, submitterNonce, now))) {
      res.status(401).json({
        error: "InvalidNonce",
        message: {
          ar: "تعذّر ربط الطلب بهويّتك: رمز التحدّي غير صالح أو منتهٍ أو مستُخدَم.",
          en: "Could not anchor the case to your identity: the challenge nonce is invalid, expired, or already used.",
        },
      });
      return;
    }
    if (!(await verifyDidSignature(submitterDid, submitterSignature, canonicalPayload("case_submit", submitterDid, submitterNonce)))) {
      res.status(401).json({
        error: "SignatureInvalid",
        message: {
          ar: "تعذّر ربط الطلب بهويّتك: لم يتحقّق التوقيع.",
          en: "Could not anchor the case to your identity: the signature did not verify.",
        },
      });
      return;
    }
    anchoredDid = submitterDid;
    // Only honour referralConsent when the anchor is proven; default false.
    anchoredReferralConsent = body.referralConsent === true;
  }

  // Coerce the optional household counts defensively: a truthy non-numeric
  // value (e.g. "abc") would otherwise reach the integer columns and throw a
  // 500 on this PUBLIC endpoint. Numeric strings ("3") are still accepted to
  // match prior behavior; absent/empty values fall back to their defaults.
  const toCount = (v: unknown, def: number): number | null => {
    if (v === undefined || v === null || v === "") return def;
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 && n <= 100000 ? n : null;
  };
  const familySize = toCount(body.familySize, 1);
  const childrenCount = toCount(body.childrenCount, 0);
  const elderlyCount = toCount(body.elderlyCount, 0);
  const disabilityCount = toCount(body.disabilityCount, 0);
  if (familySize === null || childrenCount === null || elderlyCount === null || disabilityCount === null) {
    res.status(400).json({ error: "Bad Request", message: "Household counts must be non-negative whole numbers" });
    return;
  }

  const priority = computePriority({
    urgencyLevel: body.urgencyLevel || "medium",
    needTypes: Array.isArray(body.needTypes) ? body.needTypes : [],
    familySize,
    childrenCount,
    elderlyCount,
    disabilityCount,
    hasPregnancy: !!body.hasPregnancy,
    hasChronicIllness: !!body.hasChronicIllness,
    shelterCondition: body.shelterCondition,
  });

  const id = generateId();
  const caseId = generateCaseId();
  const now = new Date();

  await db.insert(casesTable).values({
    id,
    caseId,
    fullName: String(body.fullName).trim().slice(0, 255),
    phone: String(body.phone).trim().slice(0, 50),
    governorate: body.governorate,
    area: String(body.area).trim().slice(0, 255),
    familySize,
    childrenCount,
    elderlyCount,
    disabilityCount,
    urgencyLevel: body.urgencyLevel || "medium",
    needTypes: JSON.stringify(Array.isArray(body.needTypes) ? body.needTypes : []),
    description: body.description.trim(),
    contactMethod: body.contactMethod || "phone",
    shelterCondition: body.shelterCondition || null,
    hasPregnancy: !!body.hasPregnancy,
    hasChronicIllness: !!body.hasChronicIllness,
    consentGiven: !!body.consentGiven,
    // Anchor + recorded referral consent. NULL/false for the non-anchored path.
    submitterDid: anchoredDid,
    referralConsent: anchoredReferralConsent,
    status: "new",
    priorityScore: priority.score,
    priorityLevel: priority.level,
    priorityReasons: JSON.stringify(priority.reasons),
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(activityLogsTable).values({
    id: generateId(),
    caseId: id,
    action: "case_submitted",
    description: `New aid request submitted with case ID ${caseId}`,
    actorName: String(body.fullName).slice(0, 255),
    createdAt: now,
  });

  const [created] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
  res.status(201).json(formatCase(created!, viewerRoleFromReq(req as { user?: { role?: string } })));
});

// Public case tracking — scale up during crisis so families can check
// status without hitting limits at the worst possible time.
const trackLimiter = crisisAwareLimiter({ windowMs: 60_000, baseMax: 20 });

const TRACK_CODE_RE = /^[A-Z]{2,4}-\d{4}-[A-Z0-9]{4,12}$/;

router.get("/track/:caseId", trackLimiter, async (req, res) => {
  const caseId = String(req.params.caseId).trim().toUpperCase();
  if (!TRACK_CODE_RE.test(caseId)) {
    res.status(404).json({ error: "Not Found", message: "Case not found" });
    return;
  }
  const [c] = await db
    .select({
      caseId: casesTable.caseId,
      status: casesTable.status,
      priorityLevel: casesTable.priorityLevel,
      governorate: casesTable.governorate,
      createdAt: casesTable.createdAt,
      updatedAt: casesTable.updatedAt,
    })
    .from(casesTable)
    .where(eq(casesTable.caseId, caseId.toUpperCase()))
    .limit(1);

  if (!c) {
    res.status(404).json({ error: "Not Found", message: "Case not found" });
    return;
  }

  // Public, unauthenticated lookup over a guessable tracking URL returning
  // beneficiary status/governorate — never let a shared cache or proxy retain
  // it. Mirrors civil-registry.ts.
  res.set("Cache-Control", "no-store");
  res.json(c);
});

// Forwarding request — a STAFF-mediated action. Real forwarding to partner
// registries (UNRWA / Red Crescent / WFP) is done MANUALLY by the team; this
// endpoint only RECORDS that a forwarding request exists so it surfaces on the
// public passport/timeline truthfully. It makes ZERO outbound calls and must
// never claim submission, verification, or success to any partner.
//
// Gated on requireAuth + cases:update (the same model as every mutating case
// action below), so the beneficiary-facing panel does NOT call it directly —
// the beneficiary instead sees the honest "recorded / pending forwarding"
// state for the request they already submitted.
// Idempotent: a repeated call on a case that already has a pending-forwarding
// event is a no-op so the timeline never accumulates duplicate forwarding rows.
const forwardingLimiter = crisisAwareLimiter({ windowMs: 60_000, baseMax: 20 });

router.post(
  "/track/:caseId/auto-apply",
  forwardingLimiter,
  requireAuth,
  requirePermission("cases:update"),
  async (req, res) => {
    const user = (req as unknown as { user: { id: string; name: string } }).user;
    const caseId = String(req.params.caseId).trim().toUpperCase();
    const [existing] = await db.select().from(casesTable).where(eq(casesTable.caseId, caseId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Not Found", message: "Case not found" });
      return;
    }

    // ── Referral consent GATE (Impact-Loop Phase 3b) ─────────────────────────
    // Redeems Trust.tsx: referring a beneficiary's data requires their RECORDED
    // consent, withdrawable at any time. The gate applies ONLY to cases the
    // beneficiary anchored to a sovereign DID: if such a case has not granted
    // referral consent (or withdrew it), block the forwarding and record NOTHING.
    //
    // Non-anchored cases (submitterDid IS NULL) are the vast majority and keep the
    // EXISTING staff-discretion behavior unchanged — no regression. Anchored cases
    // WITH consent also proceed unchanged.
    if (existing.submitterDid != null && existing.referralConsent !== true) {
      res.status(403).json({
        error: "ConsentRequired",
        message: {
          ar: "ربط صاحب الطلب هذه الحالة بهويّته السيادية، ولم يمنح موافقته على الإحالة (أو سحبها). لا يمكن إحالتها إلى جهات شريكة حتى يمنح موافقته.",
          en: "The beneficiary anchored this case to their sovereign identity and has not consented to referral (or withdrew it).",
        },
      });
      return;
    }

    // Idempotency guard: if a forwarding request was already recorded for this
    // case, do not pile on another event. Surface the same honest response.
    const [alreadyRequested] = await db
      .select({ id: caseEventsTable.id })
      .from(caseEventsTable)
      .where(
        and(
          eq(caseEventsTable.trackingCode, caseId),
          eq(caseEventsTable.kind, "forwarding_requested"),
        ),
      )
      .limit(1);

    if (alreadyRequested) {
      res.json({
        success: true,
        message: "Forwarding request already recorded — pending manual review",
        alreadyRequested: true,
      });
      return;
    }

    const now = new Date();
    // Single, truthful, bilingual event. No "successfully", no per-registry
    // submission, no verification — just that the request was recorded and the
    // team will forward it manually. Title is safe to show on the public
    // passport/timeline; body is redacted there unless the kind is allow-listed.
    await db.insert(caseEventsTable).values({
      id: generateId(),
      trackingCode: caseId,
      kind: "forwarding_requested",
      titleAr: "تم تسجيل طلب الإحالة — قيد المراجعة اليدوية",
      titleEn: "Forwarding requested — pending manual review",
      bodyAr: "تم تسجيل طلب لإحالة هذه الحالة إلى الجهات الشريكة. سيقوم الفريق بمراجعة الطلب وإحالته يدويًا عند توفّر تطابق مناسب. لم يتم بعد التقديم إلى أيّ جهة.",
      bodyEn: "A request to forward this case to partner organizations has been recorded. The team will review it and forward it manually when a suitable match is available. No application has been submitted to any partner yet.",
      createdAt: now,
    });

    await db.update(casesTable).set({
      updatedAt: now,
    }).where(eq(casesTable.id, existing.id));

    await db.insert(activityLogsTable).values({
      id: generateId(),
      caseId: existing.id,
      action: "forwarding_requested",
      description: "Forwarding request recorded — pending manual review and forwarding to partner organizations.",
      actorId: user.id,
      actorName: user.name,
      createdAt: now,
    });

    res.json({ success: true, message: "Forwarding request recorded — pending manual review" });
  },
);

// ---------------------------------------------------------------------------
// Sovereign-owner case management (Impact-Loop Phase 3b).
//
// Two owner-only, signature-gated endpoints that mirror the exact challenge flow
// of the civil-registry signed writes (consumeNonce → verifyDidSignature over a
// fixed canonical payload). They let a beneficiary who anchored a case to their
// DID (1) see the PII-SAFE list of their own anchored cases and (2) grant or
// withdraw referral consent per case. No auth/staff role is involved — control
// rests entirely with the key-holder. Both are crisis-scalable rate-limited and
// always no-store. Bad signature / replayed-or-expired nonce → 401.
// ---------------------------------------------------------------------------
const ownerCasesLimiter = crisisAwareLimiter({ windowMs: 60_000, baseMax: 20 });

// POST /mine — the caller's OWN anchored cases. The DID owner signs
// case_manage:${did}:${nonce}; we return only non-identifying fields (tracking
// code, coarse status/priority, createdAt, referralConsent). NEVER fullName /
// phone / area / description / vulnerability data crosses this boundary.
router.post("/mine", ownerCasesLimiter, async (req, res) => {
  try {
    const did = String(req.body?.did ?? "").trim();
    const nonce = String(req.body?.nonce ?? "");
    const signature = String(req.body?.signature ?? "");
    if (!did || !nonce || !signature) {
      res.status(400).json({ error: "BadRequest", message: "did, nonce, and signature are required." });
      return;
    }

    const now = Date.now();
    if (!(await consumeNonce(did, nonce, now))) {
      res.status(401).json({ error: "InvalidNonce", message: "Challenge nonce is invalid, expired, or already used." });
      return;
    }
    if (!(await verifyDidSignature(did, signature, canonicalPayload("case_manage", did, nonce)))) {
      res.status(401).json({ error: "SignatureInvalid", message: "Signature did not verify for this DID." });
      return;
    }

    const rows = await db
      .select({
        caseId: casesTable.caseId,
        status: casesTable.status,
        priorityLevel: casesTable.priorityLevel,
        createdAt: casesTable.createdAt,
        referralConsent: casesTable.referralConsent,
      })
      .from(casesTable)
      .where(eq(casesTable.submitterDid, did))
      .orderBy(desc(casesTable.createdAt))
      .limit(200);

    res.set("Cache-Control", "no-store");
    res.json({ cases: rows });
  } catch (err) {
    logger.error({ err }, "Error listing owner's anchored cases");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

// POST /consent — grant/withdraw referral consent on ONE of the caller's own
// anchored cases. The DID owner signs case_manage:${did}:${nonce}. We load the
// case by its tracking code; 404 if unknown; 403 (IDOR guard) if its submitterDid
// is not the signed DID — you may only manage YOUR OWN anchored case. On success
// we set referralConsent and append a PII-FREE bilingual 'consent_updated' event
// to the public timeline so the audit trail is honest and complete.
router.post("/consent", ownerCasesLimiter, async (req, res) => {
  try {
    const did = String(req.body?.did ?? "").trim();
    const nonce = String(req.body?.nonce ?? "");
    const signature = String(req.body?.signature ?? "");
    const caseId = String(req.body?.caseId ?? "").trim().toUpperCase();
    const grant = req.body?.grant === true;
    if (!did || !nonce || !signature || !caseId) {
      res.status(400).json({ error: "BadRequest", message: "did, nonce, signature, and caseId are required." });
      return;
    }

    const now = Date.now();
    if (!(await consumeNonce(did, nonce, now))) {
      res.status(401).json({ error: "InvalidNonce", message: "Challenge nonce is invalid, expired, or already used." });
      return;
    }
    if (!(await verifyDidSignature(did, signature, canonicalPayload("case_manage", did, nonce)))) {
      res.status(401).json({ error: "SignatureInvalid", message: "Signature did not verify for this DID." });
      return;
    }

    // Reject an obviously malformed tracking code before the read (cheap guard;
    // a well-formed-but-unknown code still yields the honest 404 below).
    if (!MANAGE_TRACK_CODE_RE.test(caseId)) {
      res.status(404).json({ error: "NotFound", message: "Case not found." });
      return;
    }

    const [existing] = await db
      .select({ id: casesTable.id, caseId: casesTable.caseId, submitterDid: casesTable.submitterDid })
      .from(casesTable)
      .where(eq(casesTable.caseId, caseId))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: "NotFound", message: "Case not found." });
      return;
    }
    // IDOR guard: only the DID that anchored this case may manage its consent.
    if (existing.submitterDid !== did) {
      res.status(403).json({
        error: "Forbidden",
        message: {
          ar: "لا يمكنك إدارة موافقة الإحالة إلا لحالاتك المرتبطة بهويّتك أنت.",
          en: "You may only manage referral consent for your own anchored cases.",
        },
      });
      return;
    }

    await db
      .update(casesTable)
      .set({ referralConsent: grant, updatedAt: new Date() })
      .where(eq(casesTable.id, existing.id));

    // Honest, PII-free audit event on the public timeline. Title is structural +
    // bilingual; body carries NO identifying data — only the consent transition.
    try {
      await db.insert(caseEventsTable).values({
        id: generateId(),
        trackingCode: String(existing.caseId).toUpperCase(),
        kind: "consent_updated",
        titleAr: grant ? "مُنِحت موافقة الإحالة" : "سُحِبت موافقة الإحالة",
        titleEn: grant ? "Referral consent granted" : "Referral consent withdrawn",
        bodyAr: grant
          ? "وافق صاحب الطلب على إحالة هذه الحالة إلى الجهات الشريكة، بتوقيع مفتاحه السيادي."
          : "سحب صاحب الطلب موافقته على إحالة هذه الحالة إلى الجهات الشريكة، بتوقيع مفتاحه السيادي.",
        bodyEn: grant
          ? "The beneficiary consented, with their sovereign key, to referring this case to partner organizations."
          : "The beneficiary withdrew, with their sovereign key, their consent to refer this case to partner organizations.",
      });
    } catch (err) {
      logger.error({ err }, "consent_updated case_event insert failed (non-fatal)");
    }

    res.set("Cache-Control", "no-store");
    res.json({ ok: true, referralConsent: grant });
  } catch (err) {
    logger.error({ err }, "Error updating referral consent");
    res.status(500).json({ error: "InternalServerError", message: "Failed to process request" });
  }
});

// Public Case Passport — read-only "what-the-public-sees" view of a single
// case. Joins the existing /track row with the public case_events timeline
// (kind/title_ar/title_en/body_ar/body_en/created_at). Strict no-PII: we
// NEVER select full_name, phone, description or any other identifying field.
// This is the spine of the OS primitive "Case Passport" — meant to be
// linkable, citable, and dignified.
//
// Body-redaction: uses the shared allowlist from public-body-redaction.ts.
// See that file for the full audit trail.
import { isBodyPublic } from "../lib/public-body-redaction.js";

const PASSPORT_TRACKING_CODE_RE = /^[A-Z]{2,4}-[A-Z0-9-]{4,16}$/;

// Passport is a public dignity link — generous base but crisis-scalable.
const passportLimiter = crisisAwareLimiter({ windowMs: 60_000, baseMax: 60 });

router.get("/passport/:trackingCode", passportLimiter, async (req, res) => {
  const trackingCode = String(req.params.trackingCode || "").trim().toUpperCase();
  if (!PASSPORT_TRACKING_CODE_RE.test(trackingCode)) {
    res.status(404).json({ error: "Not Found", message: "Case not found" });
    return;
  }
  const [c] = await db
    .select({
      trackingCode: casesTable.caseId,
      status: casesTable.status,
      priorityLevel: casesTable.priorityLevel,
      governorate: casesTable.governorate,
      createdAt: casesTable.createdAt,
      updatedAt: casesTable.updatedAt,
    })
    .from(casesTable)
    .where(eq(casesTable.caseId, trackingCode))
    .limit(1);

  if (!c) {
    res.status(404).json({ error: "Not Found", message: "Case not found" });
    return;
  }

  // Public timeline. Hard cap at 50 events to keep the payload bounded; if
  // a case ever accumulates more, the dashboard view (private) is the right
  // surface. We return them oldest→newest so the UI can render a journey.
  const events = await db
    .select({
      id: caseEventsTable.id,
      kind: caseEventsTable.kind,
      titleAr: caseEventsTable.titleAr,
      titleEn: caseEventsTable.titleEn,
      bodyAr: caseEventsTable.bodyAr,
      bodyEn: caseEventsTable.bodyEn,
      occurredAt: caseEventsTable.createdAt,
    })
    .from(caseEventsTable)
    .where(eq(caseEventsTable.trackingCode, trackingCode))
    .orderBy(desc(caseEventsTable.createdAt))
    .limit(50);

  // Timeline ordering: the SELECT above sorts newest-first
  // (`desc(createdAt)`) to mirror /track. The frontend expects newest-first
  // and renders downward; if a future change wants oldest→newest journey
  // rendering, flip the orderBy AND update the UI in lockstep.
  //
  // Per-event body redaction: only events whose `kind` is in the audited
  // safe-list ship their body to the public wire. Everything else gets
  // `bodyAr/bodyEn = null` plus an explicit `bodyIsPublic = false` flag so
  // the UI can render an honest "private detail" placeholder instead of
  // pretending nothing happened.
  const redactedTimeline = events.map((e) => {
    const isSafe = isBodyPublic(e.kind);
    return {
      id: e.id,
      kind: e.kind,
      titleAr: e.titleAr,
      titleEn: e.titleEn,
      bodyAr: isSafe ? e.bodyAr : null,
      bodyEn: isSafe ? e.bodyEn : null,
      bodyIsPublic: isSafe,
      occurredAt: e.occurredAt,
    };
  });

  // Public dignity link returning beneficiary status/governorate + timeline
  // over an unauthenticated URL — keep it out of shared caches/proxies.
  // Mirrors civil-registry.ts and the /track endpoint above.
  res.set("Cache-Control", "no-store");
  res.json({
    trackingCode: c.trackingCode,
    status: c.status,
    priorityLevel: c.priorityLevel,
    governorate: c.governorate,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    timeline: redactedTimeline,
    // Honesty meta — what is and isn't in this view. Mirrors the
    // contract enforced by the SELECT + redaction above so the UI can
    // render a truthful "what oversight sees / what is hidden" panel.
    // The two lists are EXAMPLES of the contract, not exhaustive — the
    // server is the source of truth and may add more excluded fields
    // over time without notice. The UI surfaces this caveat verbatim.
    visibility: {
      includes: [
        "tracking_code",
        "status",
        "priority_level",
        "governorate",
        "created_at",
        "updated_at",
        "public_timeline_events (titles always; bodies only when bodyIsPublic)",
      ],
      excludes: [
        "full_name",
        "phone",
        "exact_address",
        "free_text_description",
        "ai_auditor_summary",
        "internal_notes",
        "claimer_name",
        "decline_reason",
        "staff_notes",
      ],
      note: "Lists are examples of the contract, not exhaustive. The server redacts free-text event bodies by default and only forwards them for a small audited allowlist of structural event kinds.",
    },
  });
});

router.get("/", requireAuth, requirePermission("cases:read"), async (req, res) => {
  const { status, priority, needType, area, search, page = "1", limit = "20" } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));
  const offset = (pageNum - 1) * limitNum;

  const conditions: ReturnType<typeof eq>[] = [];
  if (status) conditions.push(eq(casesTable.status, status));
  if (priority) conditions.push(eq(casesTable.priorityLevel, priority));
  if (area) conditions.push(eq(casesTable.governorate, area));

  // Row-level scoping (see CASE_LIST_FULL_SCOPE_ROLES). Operational/oversight
  // roles see the full cross-org list; a pure funder (donor_viewer / any role
  // NOT in the full-scope set) is scoped to cases linked to its own org(s) so it
  // cannot enumerate every beneficiary platform-wide.
  //
  // LINKAGE: cases have no org column. The clean, indexable case→org link is
  // assignments.organization_id (set when a case is assigned/closed — see the
  // PATCH close handler). We scope donor_viewer to cases that have at least one
  // assignment whose organization_id is one of the donor's active orgs, via a
  // case_id sub-select. We intentionally do NOT chase the responder→membership
  // fallback the close handler uses for attribution: that is a per-row imperative
  // chain, not a clean set-membership join, and assignments created by the assign
  // flow carry organization_id directly. The limitation: a case assigned to a
  // responder with a NULL assignments.organization_id won't surface for its
  // funder here — a conservative under-inclusion (a funder sees fewer rows, never
  // another org's), which is the safe direction for this fix.
  const viewerRole = viewerRoleFromReq(req as { user?: { role?: string } });
  const viewerUserId = (req as unknown as { user?: { id?: string } }).user?.id;
  // Fail closed: only an explicitly allow-listed role gets the full list.
  const isFullScope = viewerRole != null && CASE_LIST_FULL_SCOPE_ROLES.has(viewerRole);

  if (!isFullScope) {
    // Funder/viewer path. Resolve the viewer's active org(s); if none, they have
    // nothing to be scoped to — return an empty, shape-compatible page rather
    // than the full roster.
    const memberOrgRows = viewerUserId
      ? await db
          .select({ orgId: organizationMembersTable.organizationId })
          .from(organizationMembersTable)
          .where(
            and(
              eq(organizationMembersTable.userId, viewerUserId),
              eq(organizationMembersTable.status, "active"),
            ),
          )
      : [];
    const orgIds = memberOrgRows.map((r) => r.orgId);

    if (orgIds.length === 0) {
      res.json({ cases: [], total: 0, page: pageNum, limit: limitNum, totalPages: 0 });
      return;
    }

    // Restrict to cases with an assignment to one of the viewer's org(s).
    const scopedCaseIds = db
      .selectDistinct({ caseId: assignmentsTable.caseId })
      .from(assignmentsTable)
      .where(inArray(assignmentsTable.organizationId, orgIds));
    conditions.push(inArray(casesTable.id, scopedCaseIds) as ReturnType<typeof eq>);
  }

  let query = db.select().from(casesTable);
  let countQuery = db.select({ count: sql<number>`count(*)` }).from(casesTable);

  if (search) {
    const searchCondition = or(
      ilike(casesTable.fullName, `%${search}%`),
      ilike(casesTable.phone, `%${search}%`),
      ilike(casesTable.caseId, `%${search}%`),
    )!;
    const finalCondition = conditions.length > 0 ? and(searchCondition, ...conditions) : searchCondition;
    query = query.where(finalCondition) as typeof query;
    countQuery = countQuery.where(finalCondition) as typeof countQuery;
  } else if (conditions.length > 0) {
    const finalCondition = and(...conditions)!;
    query = query.where(finalCondition) as typeof query;
    countQuery = countQuery.where(finalCondition) as typeof countQuery;
  }

  const [rows, countRows] = await Promise.all([
    query.orderBy(desc(casesTable.createdAt)).limit(limitNum).offset(offset),
    countQuery,
  ]);

  const total = Number(countRows[0]?.count ?? 0);

  res.json({
    cases: rows.map((c) => formatCase(c, viewerRoleFromReq(req as { user?: { role?: string } }))),
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum),
  });
});

router.get("/:id", requireAuth, requirePermission("cases:read"), async (req, res) => {
  const id = String(req.params.id);
  const [c] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
  if (!c) {
    res.status(404).json({ error: "Not Found", message: "Case not found" });
    return;
  }
  const [notes, activity, assignments] = await Promise.all([
    db.select().from(caseNotesTable).where(eq(caseNotesTable.caseId, id)).orderBy(desc(caseNotesTable.createdAt)),
    db.select().from(activityLogsTable).where(eq(activityLogsTable.caseId, id)).orderBy(desc(activityLogsTable.createdAt)),
    db.select().from(assignmentsTable).where(eq(assignmentsTable.caseId, id)).orderBy(desc(assignmentsTable.createdAt)).limit(1),
  ]);

  const detailViewerRole = viewerRoleFromReq(req as { user?: { role?: string } });
  const detailCanSeePii = detailViewerRole != null && CASE_PII_VIEWER_ROLES.has(detailViewerRole);
  res.json({
    ...formatCase(c, detailViewerRole),
    // Internal case notes are free-text staff content that routinely carries
    // beneficiary PII (names, phones, medical detail). Gate the raw array behind
    // the same PII allow-list as fullName/phone — non-PII roles (donor_viewer,
    // auditor) get an empty array, matching formatCase's fail-closed redaction.
    notes: detailCanSeePii ? notes : [],
    // actorName on the 'case_submitted' row is the beneficiary's own name —
    // redact it for non-PII-viewer roles, mirroring formatCase's fullName redaction.
    activityLog: detailCanSeePii ? activity : activity.map((a) => ({ ...a, actorName: null })),
    assignment: assignments[0] ?? null,
  });
});

router.patch("/:id", requireAuth, requirePermission("cases:update"), async (req, res) => {
  const id = String(req.params.id);
  const user = (req as unknown as { user: { id: string; name: string; role?: string } }).user;
  const { status, note } = req.body;

  // Validate an incoming status against the canonical lifecycle BEFORE any
  // read/write. The assign-only path (no status in the body) is untouched: a
  // missing status skips this check entirely. An unknown status is a 400 at
  // the edge so we never write a junk value or 409 on a state-equality CAS for
  // a value that could never have matched.
  if (status !== undefined && status !== null) {
    const parsedStatus = z.enum(CASE_STATUSES).safeParse(status);
    if (!parsedStatus.success) {
      res.status(400).json({
        error: "Bad Request",
        message: {
          ar: "حالة غير صالحة لطلب المساعدة.",
          en: "Invalid case status.",
        },
      });
      return;
    }
  }

  const [existing] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Not Found", message: "Case not found" });
    return;
  }

  const now = new Date();
  const isClosing =
    status === "resolved" && existing.status !== "resolved" && !!existing.caseId;

  // Impact-loop gate. Closing a case (→ 'resolved') now REQUIRES a verified
  // outcome so a "resolved" case can never exist without a recorded result —
  // UNLESS the actor explicitly opts out via closeWithoutOutcome=true AND holds
  // an oversight role (super_admin/org_admin). The validated payload is built
  // here, BEFORE the transaction, so a malformed outcome is a 400 at the edge
  // and never opens (then rolls back) the close transaction.
  let outcomeData:
    | {
        deliveredCategory: string;
        deliveredSummaryAr: string;
        deliveredSummaryEn: string;
        quantity: number | null;
        estimatedValueUsd: number | null;
        distributionId: string | null;
        metNeed: boolean;
        confirmedBy: string | null;
      }
    | null = null;
  if (isClosing) {
    // An actor may force-close WITHOUT an outcome either by explicitly passing
    // closeWithoutOutcome=true, or — for oversight roles — implicitly by closing
    // a case with no outcome payload at all (administrative closes: duplicate,
    // withdrawn, referred elsewhere, where forcing a fabricated outcome would be
    // dishonest). Only CLOSE_WITHOUT_OUTCOME_ROLES may do either; everyone else
    // (field_officer / verifier — the roles that actually deliver aid) MUST
    // record a verified outcome.
    const hasOutcomePayload =
      req.body?.outcome != null ||
      req.body?.deliveredCategory != null ||
      req.body?.metNeed != null;
    const explicitForce = req.body?.closeWithoutOutcome === true;
    const isOversight = user.role != null && CLOSE_WITHOUT_OUTCOME_ROLES.has(user.role);
    const wantsForceClose = explicitForce || (isOversight && !hasOutcomePayload);

    if (wantsForceClose) {
      if (!isOversight) {
        res.status(403).json({
          error: "Forbidden",
          message: {
            ar: "ليست لديك صلاحية إغلاق طلب المساعدة دون تسجيل نتيجة موثّقة.",
            en: "You are not permitted to close a case without recording a verified outcome.",
          },
        });
        return;
      }
      // Authorized force-close: no outcome row is written (outcomeData stays null).
    } else {
      const parsedOutcome = closeOutcomeSchema.safeParse(req.body?.outcome ?? req.body);
      if (!parsedOutcome.success) {
        res.status(400).json({
          error: "Bad Request",
          message: {
            ar: "يجب تسجيل نتيجة موثّقة لإغلاق طلب المساعدة (الفئة المُسلّمة، ووصفها، وهل لُبّيت الحاجة).",
            en: "A verified outcome (delivered category, summary, and whether the need was met) is required to close a case.",
          },
          details: parsedOutcome.error.issues,
        });
        return;
      }
      const o = parsedOutcome.data;
      // Caller may pass a single `deliveredSummary` (mirrored into both AR/EN)
      // or explicit per-language summaries; default to "".
      const summaryAr = o.deliveredSummaryAr ?? o.deliveredSummary ?? "";
      const summaryEn = o.deliveredSummaryEn ?? o.deliveredSummary ?? "";
      outcomeData = {
        deliveredCategory: o.deliveredCategory,
        deliveredSummaryAr: summaryAr,
        deliveredSummaryEn: summaryEn,
        quantity: o.quantity ?? null,
        estimatedValueUsd: o.estimatedValueUsd ?? null,
        distributionId: o.distributionId ?? null,
        metNeed: o.metNeed,
        confirmedBy: o.confirmedBy ?? null,
      };
    }
  }

  // Slice 4 voice loop. When a case is being closed, the status update,
  // activity log, feedback-token mint, and dispatch-queue insert all run
  // in one transaction so a "closed" case cannot exist without a feedback
  // row. organization_id is nullable; if the closer has no active org
  // membership we still issue the token (attribution = NULL) so the loop
  // is never broken by attribution gaps.
  let feedbackTokenForResponse:
    | { url: string; expiresAt: string; alreadyExists: boolean }
    | null = null;

  if (isClosing) {
    const { generateFeedbackToken, FEEDBACK_TOKEN_TTL_MS } = await import(
      "../lib/feedback-token.js"
    );
    const { beneficiaryFeedbackTable, organizationMembersTable, feedbackDispatchesTable, assignmentsTable, respondersTable } =
      await import("@workspace/db");

    const tok = generateFeedbackToken();
    const expiresAt = new Date(Date.now() + FEEDBACK_TOKEN_TTL_MS);

    // Sentinel thrown to roll the whole close transaction back when the
    // optimistic status CAS loses the race (another actor moved the row
    // between our SELECT and UPDATE). Caught right after the transaction.
    const STATUS_CAS_CONFLICT = Symbol("status_cas_conflict");

    let txResult: { wasFreshIssue: boolean; dispatchQueued: boolean; resolvedOrgId: string | null; linkedGiftRefs: string[] };
    try {
      txResult = await db.transaction(async (tx) => {
      // Status-guarded UPDATE: only flips the row if its status is still the
      // one we read. If the row already moved, .returning() is empty and we
      // abort the close (no feedback row, no dispatch) with a 409.
      const statusUpdated = await tx
        .update(casesTable)
        .set({ status, updatedAt: now })
        .where(and(eq(casesTable.id, id), eq(casesTable.status, existing.status)))
        .returning({ id: casesTable.id });
      if (statusUpdated.length === 0) {
        throw STATUS_CAS_CONFLICT;
      }
      await tx.insert(activityLogsTable).values({
        id: generateId(),
        caseId: id,
        action: "status_changed",
        description: `Status changed from ${existing.status} to ${status}`,
        actorId: user.id,
        actorName: user.name,
        metadata: JSON.stringify({ from: existing.status, to: status }),
        createdAt: now,
      });

      const caseContactRows = await tx
        .select({
          phone: casesTable.phone,
          contactMethod: casesTable.contactMethod,
          fullName: casesTable.fullName,
        })
        .from(casesTable)
        .where(eq(casesTable.id, id))
        .limit(1);
      const caseContact = caseContactRows[0];

      // Fetch active assignment for this case to get responder's organization
      const activeAssignments = await tx
        .select({ 
          responderId: assignmentsTable.responderId,
          organizationId: assignmentsTable.organizationId,
        })
        .from(assignmentsTable)
        .where(
          and(
            eq(assignmentsTable.caseId, id),
            eq(assignmentsTable.status, "active"),
          ),
        )
        .orderBy(desc(assignmentsTable.createdAt))
        .limit(1);

      let assignedOrgId: string | null = null;

      if (activeAssignments[0]) {
        if (activeAssignments[0].organizationId) {
          assignedOrgId = activeAssignments[0].organizationId;
        } else {
          const responderRows = await tx
            .select({ userId: respondersTable.userId })
            .from(respondersTable)
            .where(eq(respondersTable.id, activeAssignments[0].responderId))
            .limit(1);

          if (responderRows[0]?.userId) {
            const responderOrgRows = await tx
              .select({ orgId: organizationMembersTable.organizationId })
              .from(organizationMembersTable)
              .where(
                and(
                  eq(organizationMembersTable.userId, responderRows[0].userId),
                  eq(organizationMembersTable.status, "active"),
                ),
              )
              .orderBy(desc(organizationMembersTable.joinedAt))
              .limit(1);

            if (responderOrgRows[0]?.orgId) {
              assignedOrgId = responderOrgRows[0].orgId;
            }
          }
        }
      }

      // Fallback to latest historical assignment of any status if no active assignment organization found
      if (!assignedOrgId) {
        const latestAssignments = await tx
          .select({
            responderId: assignmentsTable.responderId,
            organizationId: assignmentsTable.organizationId,
          })
          .from(assignmentsTable)
          .where(eq(assignmentsTable.caseId, id))
          .orderBy(desc(assignmentsTable.createdAt))
          .limit(1);

        if (latestAssignments[0]) {
          if (latestAssignments[0].organizationId) {
            assignedOrgId = latestAssignments[0].organizationId;
          } else {
            const responderRows = await tx
              .select({ userId: respondersTable.userId })
              .from(respondersTable)
              .where(eq(respondersTable.id, latestAssignments[0].responderId))
              .limit(1);

            if (responderRows[0]?.userId) {
              const responderOrgRows = await tx
                .select({ orgId: organizationMembersTable.organizationId })
                .from(organizationMembersTable)
                .where(
                  and(
                    eq(organizationMembersTable.userId, responderRows[0].userId),
                    eq(organizationMembersTable.status, "active"),
                  ),
                )
                .orderBy(desc(organizationMembersTable.joinedAt))
                .limit(1);

              if (responderOrgRows[0]?.orgId) {
                assignedOrgId = responderOrgRows[0].orgId;
              }
            }
          }
        }
      }

      // Fallback: If no assigned org found, default to closer's org
      let resolvedOrgId = assignedOrgId;
      if (!resolvedOrgId) {
        const orgRows = await tx
          .select({ orgId: organizationMembersTable.organizationId })
          .from(organizationMembersTable)
          .where(
            and(
              eq(organizationMembersTable.userId, user.id),
              eq(organizationMembersTable.status, "active"),
            ),
          )
          .orderBy(desc(organizationMembersTable.joinedAt))
          .limit(1);
        resolvedOrgId = orgRows[0]?.orgId ?? null;
      }

      // ON CONFLICT (case_id) DO NOTHING. The unique index from
      // migration 0043 makes this the single source of truth: the loop
      // is minted exactly once per case lifecycle even under concurrent
      // PATCHes or accidental re-closes.
      const feedbackId = generateId();
      const inserted = await tx
        .insert(beneficiaryFeedbackTable)
        .values({
          id: feedbackId,
          caseId: id,
          organizationId: resolvedOrgId,
          rating: null,
          note: "",
          submittedVia: "link",
          tokenHash: tok.hash,
          tokenExpiresAt: expiresAt,
        })
        .onConflictDoNothing({ target: beneficiaryFeedbackTable.caseId })
        .returning({ id: beneficiaryFeedbackTable.id });

      const wasFreshIssue = inserted.length > 0;
      const insertedFeedbackId = inserted[0]?.id ?? null;

      let dispatchQueued = false;
      // Only queue a dispatch when this transaction actually minted the
      // feedback row. A second close attempt must NOT re-send.
      if (wasFreshIssue && insertedFeedbackId && caseContact?.phone) {
        const rawMethod = (caseContact.contactMethod || "").toLowerCase();
        let channel: "sms" | "whatsapp" | "email" = "whatsapp";
        if (rawMethod.includes("sms")) channel = "sms";
        else if (rawMethod.includes("email") || rawMethod.includes("بريد")) channel = "email";
        else if (rawMethod.includes("whatsapp") || rawMethod.includes("واتس"))
          channel = "whatsapp";
        const linkPath = `/feedback/${tok.raw}`;
        await tx.insert(feedbackDispatchesTable).values({
          id: generateId(),
          caseId: id,
          feedbackId: insertedFeedbackId,
          channel,
          recipient: caseContact.phone,
          language: "ar",
          messagePreview: `سَلامٌ عَلَيكُم ${caseContact.fullName ?? ""}، مِن فَضلِكُم شارِكونا تَجرِبَتَكُم: ${linkPath} (صالِح ٣٠ يَوماً)`,
          status: "queued",
        });
        dispatchQueued = true;
      }

      // Impact-loop outcome + causal link. Only on the FIRST close (wasFreshIssue)
      // so a re-close never writes a second outcome, duplicate timeline event, or
      // re-flips donations. All of this commits atomically with the status flip —
      // a "resolved" case cannot exist without its outcome (when one is required)
      // and the give→outcome link is consistent.
      let linkedGiftRefs: string[] = [];
      if (wasFreshIssue) {
        if (outcomeData) {
          await tx.insert(caseOutcomesTable).values({
            id: generateId(),
            caseId: id,
            deliveredCategory: outcomeData.deliveredCategory,
            deliveredSummaryAr: outcomeData.deliveredSummaryAr,
            deliveredSummaryEn: outcomeData.deliveredSummaryEn,
            quantity: outcomeData.quantity,
            estimatedValueUsd: outcomeData.estimatedValueUsd,
            distributionId: outcomeData.distributionId,
            metNeed: outcomeData.metNeed,
            confirmedBy: outcomeData.confirmedBy,
            confirmedAt: outcomeData.confirmedBy ? now : null,
            recordedByUserId: user.id,
            organizationId: resolvedOrgId,
          });

          // Public timeline row so TrackCase / the case passport shows the
          // delivered outcome. The TITLE is structural/bilingual and safe to
          // surface; the BODY (free-text deliveredSummary) is intentionally
          // redacted on the public passport — 'outcome' is deliberately kept OUT
          // of PUBLIC_BODY_SAFE_KINDS (public-body-redaction.ts). Do not add it
          // there without first confirming the summary carries no PII.
          await tx.insert(caseEventsTable).values({
            id: generateId(),
            trackingCode: String(existing.caseId).toUpperCase(),
            kind: "outcome",
            titleAr: outcomeData.metNeed
              ? "تم تسليم المساعدة وتلبية الحاجة"
              : "تم إغلاق الطلب — لم تُلبَّ الحاجة بالكامل",
            titleEn: outcomeData.metNeed
              ? "Aid delivered — need met"
              : "Case closed — need not fully met",
            bodyAr: outcomeData.deliveredSummaryAr,
            bodyEn: outcomeData.deliveredSummaryEn,
          });
        }

        // Causal ledger proof at the data layer: every gift earmarked for this
        // case is now provably tied to a delivered, confirmed result — flip it
        // to 'confirmed'. We capture the affected gift references so the
        // outcome_verified ledger event can name them (PII-free). This runs on
        // any first close (even a force-close) so allocations don't dangle.
        const confirmedGifts = await tx
          .update(donationsTable)
          .set({ allocationStatus: "confirmed" })
          .where(eq(donationsTable.allocatedCaseId, id))
          .returning({ reference: donationsTable.reference });
        linkedGiftRefs = confirmedGifts.map((g) => g.reference);
      }

      return { wasFreshIssue, dispatchQueued, resolvedOrgId, linkedGiftRefs };
      });
    } catch (err) {
      if (err === STATUS_CAS_CONFLICT) {
        res.status(409).json({
          error: "Conflict",
          message: {
            ar: "تغيّرت حالة طلب المساعدة قبل تنفيذ الإجراء. أعِد التحميل وحاول مرّة أخرى.",
            en: "The case status changed before this action ran. Reload and try again.",
          },
        });
        return;
      }
      throw err;
    }

    if (txResult.wasFreshIssue) {
      feedbackTokenForResponse = {
        url: `/feedback/${tok.raw}`,
        expiresAt: expiresAt.toISOString(),
        alreadyExists: false,
      };
    } else {
      // Loop already issued earlier; we cannot recover the raw token (only
      // its hash is stored). Surface that fact honestly so the UI does not
      // pretend a new link was minted.
      feedbackTokenForResponse = {
        url: "",
        expiresAt: "",
        alreadyExists: true,
      };
    }

    if (txResult.dispatchQueued) {
      // Trigger immediate delivery; failure is retried by the worker.
      import("../lib/feedback-dispatch.js")
        .then((m) => m.processFeedbackDispatchQueue())
        .catch((err) => logger.error({ err, caseId: id }, "Inline dispatch trigger failed"));
    }
    logger.info(
      {
        caseId: id,
        orgId: txResult.resolvedOrgId,
        dispatchQueued: txResult.dispatchQueued,
        wasFreshIssue: txResult.wasFreshIssue,
      },
      "Case closed",
    );
    // Public ledger: emit only on the FIRST close so re-closes don't pollute
    // the chain with duplicates. Subject is PII-free — caseId is the public
    // tracking code, not the internal numeric primary key.
    if (txResult.wasFreshIssue) {
      const { emitSafe } = await import("../lib/ledger/service.js");
      const needTypes = parseJson<string[]>(existing.needTypes, []);
      // Retain the existing case_closed event (back-compat for ledger consumers
      // / the public chain that already keys on it).
      emitSafe({
        type: "case_closed",
        actorOrgId: txResult.resolvedOrgId ?? null,
        subject: {
          caseRef: existing.caseId,
          category: needTypes[0] ?? null,
          outcome: status,
        },
      });
      // Impact-loop spine: when a verified outcome was recorded, emit the
      // causal-proof event tying the case's delivered result to the gifts that
      // funded it. Subject is PII-free — only the public case tracking code, the
      // delivered category, whether the need was met, who confirmed it, and the
      // GIVE-* references of the linked gifts (no donor identity, no amounts).
      if (outcomeData) {
        emitSafe({
          type: "outcome_verified",
          actorOrgId: txResult.resolvedOrgId ?? null,
          subject: {
            caseRef: existing.caseId,
            deliveredCategory: outcomeData.deliveredCategory,
            metNeed: outcomeData.metNeed,
            confirmedBy: outcomeData.confirmedBy,
            linkedGiftRefs: txResult.linkedGiftRefs,
          },
        });
      }
    }
  } else {
    // Atomic: the status update and its audit-log row must commit together,
    // otherwise a failed insert leaves the case in the new status with no
    // activity record (broken audit trail).
    //
    // Status-guarded CAS: when a status is supplied, the UPDATE only flips the
    // row if its status is still the one we read. A lost race yields an empty
    // .returning() → 409 'reload'. The no-status assign-only path keeps the
    // original behaviour (drizzle drops the undefined status from the SET, so
    // only updatedAt changes) and is never subject to the CAS.
    const STATUS_CAS_CONFLICT = Symbol("status_cas_conflict");
    try {
      await db.transaction(async (tx) => {
        const updated = await tx
          .update(casesTable)
          .set({ status, updatedAt: now })
          .where(
            status !== undefined && status !== null
              ? and(eq(casesTable.id, id), eq(casesTable.status, existing.status))
              : eq(casesTable.id, id),
          )
          .returning({ id: casesTable.id });
        if ((status !== undefined && status !== null) && updated.length === 0) {
          throw STATUS_CAS_CONFLICT;
        }
        await tx.insert(activityLogsTable).values({
          id: generateId(),
          caseId: id,
          action: "status_changed",
          description: `Status changed from ${existing.status} to ${status}`,
          actorId: user.id,
          actorName: user.name,
          metadata: JSON.stringify({ from: existing.status, to: status }),
          createdAt: now,
        });
      });
    } catch (err) {
      if (err === STATUS_CAS_CONFLICT) {
        res.status(409).json({
          error: "Conflict",
          message: {
            ar: "تغيّرت حالة طلب المساعدة قبل تنفيذ الإجراء. أعِد التحميل وحاول مرّة أخرى.",
            en: "The case status changed before this action ran. Reload and try again.",
          },
        });
        return;
      }
      throw err;
    }
  }

  if (status && status !== existing.status && existing.caseId) {
    // Keyed by CaseStatus so the type checker forces a translation for every
    // status in CASE_STATUSES — a new lifecycle status cannot ship without
    // its bilingual label. CASE_STATUSES is the single source of truth.
    const STATUS_AR: Record<(typeof CASE_STATUSES)[number], string> = {
      new: "جديد",
      under_review: "قيد المراجعة",
      verified: "تم التحقق",
      assigned: "تم الإسناد",
      resolved: "تم الإنجاز",
      rejected: "مرفوض",
      escalated: "تصعيد",
    };
    const STATUS_EN: Record<(typeof CASE_STATUSES)[number], string> = {
      new: "New",
      under_review: "Under review",
      verified: "Verified",
      assigned: "Assigned",
      resolved: "Resolved",
      rejected: "Rejected",
      escalated: "Escalated",
    };
    const statusKey = status as (typeof CASE_STATUSES)[number];
    try {
      await db.insert(caseEventsTable).values({
        id: generateId(),
        trackingCode: String(existing.caseId).toUpperCase(),
        kind: "status_change",
        titleAr: `تحديث حالة طلب المساعدة: ${STATUS_AR[statusKey] ?? status}`,
        titleEn: `Aid request status: ${STATUS_EN[statusKey] ?? status}`,
        bodyAr: note ?? "",
        bodyEn: note ?? "",
      });
    } catch (err) {
      logger.error({ err }, "case_event_insert_failed_cases");
    }
  }

  if (note) {
    await db.insert(caseNotesTable).values({
      id: generateId(),
      caseId: id,
      content: note,
      authorId: user.id,
      authorName: user.name,
      createdAt: now,
    });
  }

  const [updated] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);

  if (
    status &&
    existing.status !== "escalated" &&
    status === "escalated"
  ) {
    // Off-request: enqueue the admin fan-out so the worker sends the emails
    // instead of this web dyno. Falls back to an inline send when there is no
    // queue (dev/tests). Fire-and-forget — enqueue never rejects and logs on
    // its own; the JSON-safe payload round-trips through Redis unchanged.
    void enqueue(JOB_CASE_ESCALATION, {
      caseRowId: id,
      caseId: existing.caseId,
      fullName: existing.fullName,
      governorate: existing.governorate,
      area: existing.area,
      previousStatus: existing.status,
      newStatus: status,
      previousPriorityLevel: existing.priorityLevel,
      newPriorityLevel: updated?.priorityLevel ?? existing.priorityLevel,
      triggeredByName: user.name,
    });
  }

  if (status && status !== existing.status) {
    const activeAssignments = await db
      .select({ organizationId: assignmentsTable.organizationId })
      .from(assignmentsTable)
      .where(
        and(
          eq(assignmentsTable.caseId, id),
          eq(assignmentsTable.status, "active"),
        )
      )
      .orderBy(desc(assignmentsTable.createdAt))
      .limit(1);
    
    const orgId = activeAssignments[0]?.organizationId;
    if (orgId) {
      import("../lib/webhooks.js")
        .then((m) => {
          m.triggerWebhook(orgId, "case.status_updated", {
            caseId: existing.caseId,
            id,
            status,
            previousStatus: existing.status,
            updatedAt: now.toISOString(),
          });
        })
        .catch((err) => {
          logger.error({ err, caseId: id }, "Failed to load webhook trigger for case status update");
        });
    }
  }

  const formatted = formatCase(updated!, viewerRoleFromReq(req as { user?: { role?: string } }));
  if (feedbackTokenForResponse) {
    (formatted as Record<string, unknown>).feedbackToken = feedbackTokenForResponse;
  }
  res.json(formatted);
});

router.get("/:id/notes", requireAuth, requirePermission("cases:read"), async (req, res) => {
  const id = String(req.params.id);
  // Same PII gate as the case-detail `notes` field: raw staff notes may carry
  // beneficiary PII, so non-PII roles (donor_viewer, auditor) get an empty array
  // rather than the internal triage thread. Fail closed on unknown role.
  const notesViewerRole = viewerRoleFromReq(req as { user?: { role?: string } });
  const notesCanSeePii = notesViewerRole != null && CASE_PII_VIEWER_ROLES.has(notesViewerRole);
  if (!notesCanSeePii) {
    res.json([]);
    return;
  }
  const notes = await db.select().from(caseNotesTable).where(eq(caseNotesTable.caseId, id)).orderBy(desc(caseNotesTable.createdAt));
  res.json(notes);
});

router.post("/:id/notes", requireAuth, requirePermission("cases:update"), async (req, res) => {
  const id = String(req.params.id);
  const user = (req as unknown as { user: { id: string; name: string } }).user;
  const { content } = req.body;
  if (!content?.trim()) {
    res.status(400).json({ error: "Bad Request", message: "Note content is required" });
    return;
  }
  const now = new Date();
  const noteId = generateId();
  await db.insert(caseNotesTable).values({
    id: noteId,
    caseId: id,
    content: content.trim(),
    authorId: user.id,
    authorName: user.name,
    createdAt: now,
  });
  await db.insert(activityLogsTable).values({
    id: generateId(),
    caseId: id,
    action: "note_added",
    description: "Internal note added",
    actorId: user.id,
    actorName: user.name,
    createdAt: now,
  });
  const [note] = await db.select().from(caseNotesTable).where(eq(caseNotesTable.id, noteId)).limit(1);
  res.status(201).json(note);
});

router.get("/:id/activity", requireAuth, requirePermission("cases:read"), async (req, res) => {
  const id = String(req.params.id);
  const logs = await db.select().from(activityLogsTable).where(eq(activityLogsTable.caseId, id)).orderBy(desc(activityLogsTable.createdAt));
  const activityViewerRole = viewerRoleFromReq(req as { user?: { role?: string } });
  const activityCanSeePii = activityViewerRole != null && CASE_PII_VIEWER_ROLES.has(activityViewerRole);
  // Redact beneficiary actorName (case_submitted) for non-PII-viewer roles.
  res.json(activityCanSeePii ? logs : logs.map((a) => ({ ...a, actorName: null })));
});

// ---------------------------------------------------------------------------
// AI-Assisted Triage
// Real LLM call (Claude via Replit AI Integrations). The model returns a
// structured suggestion which is STORED but NEVER auto-applied. A human with
// cases:update must explicitly opt-in via the /apply endpoint.
// ---------------------------------------------------------------------------

router.post("/:id/ai-triage", requireAuth, requirePermission("cases:update"), async (req, res) => {
  const id = String(req.params.id);
  const user = (req as unknown as { user: { id: string; name: string } }).user;

  const [existing] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Not Found", message: "Case not found" });
    return;
  }

  const startedAt = Date.now();
  let suggestion;
  let model;
  try {
    const result = await generateAiTriage({
      fullName: existing.fullName,
      governorate: existing.governorate,
      area: existing.area,
      familySize: existing.familySize,
      childrenCount: existing.childrenCount,
      elderlyCount: existing.elderlyCount,
      disabilityCount: existing.disabilityCount,
      hasPregnancy: existing.hasPregnancy,
      hasChronicIllness: existing.hasChronicIllness,
      shelterCondition: existing.shelterCondition,
      description: existing.description,
      currentNeedTypes: parseJson<string[]>(existing.needTypes, []),
      currentUrgency: existing.urgencyLevel,
    });
    suggestion = result.suggestion;
    model = result.model;
  } catch (err) {
    if (err instanceof AiTriageUnavailableError) {
      logger.warn({ caseId: existing.caseId }, "AI triage requested but integration not configured");
      res.status(503).json({
        error: "Service Unavailable",
        message: "AI triage is not configured on this server.",
      });
      return;
    }
    if (err instanceof AiTriageInvalidResponseError) {
      logger.error({ err, caseId: existing.caseId }, "AI triage returned invalid output");
      res.status(502).json({
        error: "Bad Gateway",
        message: "The AI model returned a response we could not parse. Please try again.",
      });
      return;
    }
    logger.error({ err, caseId: existing.caseId }, "AI triage call failed");
    res.status(500).json({ error: "Internal Server Error", message: "AI triage failed" });
    return;
  }

  const now = new Date();
  await db
    .update(casesTable)
    .set({
      aiTriageSuggestion: suggestion,
      aiTriageGeneratedAt: now,
      aiTriageModel: model,
      updatedAt: now,
    })
    .where(eq(casesTable.id, id));

  await db.insert(activityLogsTable).values({
    id: generateId(),
    caseId: id,
    action: "ai_triage_generated",
    description: `AI triage suggestion generated by ${model}`,
    actorId: user.id,
    actorName: user.name,
    metadata: JSON.stringify({
      model,
      durationMs: Date.now() - startedAt,
      suggestedUrgency: suggestion.suggestedUrgency,
      suggestedNeedTypes: suggestion.suggestedNeedTypes,
      riskFlagCount: suggestion.riskFlags.length,
    }),
    createdAt: now,
  });

  const [updated] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
  res.json(formatCase(updated!, viewerRoleFromReq(req as { user?: { role?: string } })));
});

router.post(
  "/:id/ai-triage/apply",
  requireAuth,
  requirePermission("cases:update"),
  async (req, res) => {
    const id = String(req.params.id);
    const user = (req as unknown as { user: { id: string; name: string } }).user;
    const applyNeedTypes = req.body?.applyNeedTypes === true;
    const applyUrgency = req.body?.applyUrgency === true;
    const expectedGeneratedAt = typeof req.body?.expectedGeneratedAt === "string"
      ? req.body.expectedGeneratedAt
      : null;

    if (!applyNeedTypes && !applyUrgency) {
      res
        .status(400)
        .json({ error: "Bad Request", message: "At least one field must be selected to apply" });
      return;
    }
    if (!expectedGeneratedAt) {
      res.status(400).json({
        error: "Bad Request",
        message: "expectedGeneratedAt is required to prevent applying a stale suggestion",
      });
      return;
    }

    const [existing] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Not Found", message: "Case not found" });
      return;
    }
    if (!existing.aiTriageSuggestion || !existing.aiTriageGeneratedAt) {
      res.status(409).json({
        error: "Conflict",
        message: "No AI triage suggestion exists for this case. Generate one first.",
      });
      return;
    }
    // Optimistic concurrency check — reject if a new suggestion was generated
    // after the one the reviewer saw in the UI.
    if (existing.aiTriageGeneratedAt.toISOString() !== expectedGeneratedAt) {
      res.status(409).json({
        error: "Conflict",
        message:
          "The AI suggestion has been regenerated since you opened this case. Please refresh and review the new suggestion before applying.",
      });
      return;
    }

    const sugg = existing.aiTriageSuggestion as AiTriageSuggestion;

    // Validate the stored suggestion against the current enums (defensive — in case
    // valid values changed since the suggestion was generated).
    if (
      applyNeedTypes &&
      !sugg.suggestedNeedTypes.every((t) => (VALID_NEED_TYPES as readonly string[]).includes(t))
    ) {
      res.status(409).json({
        error: "Conflict",
        message: "Stored suggestion contains need types that are no longer valid. Regenerate.",
      });
      return;
    }
    if (
      applyUrgency &&
      !(VALID_URGENCY as readonly string[]).includes(sugg.suggestedUrgency)
    ) {
      res.status(409).json({
        error: "Conflict",
        message: "Stored suggestion contains an invalid urgency value. Regenerate.",
      });
      return;
    }

    const newNeedTypes = applyNeedTypes
      ? sugg.suggestedNeedTypes
      : parseJson<string[]>(existing.needTypes, []);
    const newUrgency = applyUrgency ? sugg.suggestedUrgency : existing.urgencyLevel;

    // Recompute priority so any cascading effects mirror a normal edit.
    const priority = computePriority({
      urgencyLevel: newUrgency,
      needTypes: newNeedTypes,
      familySize: existing.familySize,
      childrenCount: existing.childrenCount,
      elderlyCount: existing.elderlyCount,
      disabilityCount: existing.disabilityCount,
      hasPregnancy: existing.hasPregnancy,
      hasChronicIllness: existing.hasChronicIllness,
      shelterCondition: existing.shelterCondition,
    });

    const now = new Date();
    const changed: Record<string, { from: unknown; to: unknown }> = {};
    if (applyNeedTypes) {
      changed.needTypes = {
        from: parseJson<string[]>(existing.needTypes, []),
        to: newNeedTypes,
      };
    }
    if (applyUrgency) {
      changed.urgencyLevel = { from: existing.urgencyLevel, to: newUrgency };
    }

    await db
      .update(casesTable)
      .set({
        needTypes: JSON.stringify(newNeedTypes),
        urgencyLevel: newUrgency,
        priorityScore: priority.score,
        priorityLevel: priority.level,
        priorityReasons: JSON.stringify(priority.reasons),
        updatedAt: now,
      })
      .where(eq(casesTable.id, id));

    await db.insert(activityLogsTable).values({
      id: generateId(),
      caseId: id,
      action: "ai_triage_applied",
      description: `AI triage suggestion applied to ${Object.keys(changed).join(", ")}`,
      actorId: user.id,
      actorName: user.name,
      metadata: JSON.stringify({
        model: existing.aiTriageModel,
        changed,
      }),
      createdAt: now,
    });

    const [updated] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
    res.json(formatCase(updated!, viewerRoleFromReq(req as { user?: { role?: string } })));
  },
);

// AI-Assisted duplicate-application check ----------------------------------
//
// Pre-filters the cases table for plausible candidates (same phone, similar
// name, or same governorate+area+familySize), then asks the LLM to rank them.
// The result is a SUGGESTION — humans must investigate before any case is
// marked as a duplicate. No case fields are mutated by this endpoint.
router.post(
  "/:id/ai-duplicate-check",
  requireAuth,
  requirePermission("cases:update"),
  async (req, res) => {
    const id = String(req.params.id);
    const user = (req as unknown as { user: { id: string; name: string } }).user;
    const startedAt = Date.now();

    const [existing] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Not Found", message: "Case not found" });
      return;
    }

    // Cheap SQL pre-filter: candidates must NOT be the source case itself,
    // and must match on phone OR name fragment OR (governorate + area + familySize).
    // Cap at 20 to bound the LLM input.
    const namePattern = `%${existing.fullName.split(/\s+/)[0] ?? existing.fullName}%`;
    const candidateRows = await db
      .select({
        id: casesTable.id,
        caseId: casesTable.caseId,
        fullName: casesTable.fullName,
        phone: casesTable.phone,
        governorate: casesTable.governorate,
        area: casesTable.area,
        familySize: casesTable.familySize,
        description: casesTable.description,
        status: casesTable.status,
        createdAt: casesTable.createdAt,
      })
      .from(casesTable)
      .where(
        and(
          sql`${casesTable.id} <> ${id}`,
          or(
            eq(casesTable.phone, existing.phone),
            ilike(casesTable.fullName, namePattern),
            and(
              eq(casesTable.governorate, existing.governorate),
              eq(casesTable.area, existing.area),
              eq(casesTable.familySize, existing.familySize),
            ),
          ),
        ),
      )
      .orderBy(desc(casesTable.createdAt))
      .limit(20);

    const now = new Date();

    // Empty-candidate fast path: skip the LLM call entirely.
    if (candidateRows.length === 0) {
      const emptyResult: AiDuplicatesResult = {
        matches: [],
        conclusionAr: "لا توجد حالات مشابهة في قاعدة البيانات لمقارنتها.",
        conclusionEn: "No similar cases were found in the database to compare against.",
      };
      await db
        .update(casesTable)
        .set({
          aiDuplicatesCheck: emptyResult,
          aiDuplicatesGeneratedAt: now,
          aiDuplicatesModel: "(no-llm-call: 0 candidates)",
          updatedAt: now,
        })
        .where(eq(casesTable.id, id));

      await db.insert(activityLogsTable).values({
        id: generateId(),
        caseId: id,
        action: "ai_duplicate_check_generated",
        description: "AI duplicate check ran with 0 candidate cases (no LLM call)",
        actorId: user.id,
        actorName: user.name,
        metadata: JSON.stringify({
          candidateCount: 0,
          matchCount: 0,
          durationMs: Date.now() - startedAt,
        }),
        createdAt: now,
      });

      const [updated] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
      res.json(formatCase(updated!, viewerRoleFromReq(req as { user?: { role?: string } })));
      return;
    }

    const candidates: DuplicateCheckCandidate[] = candidateRows.map((c) => ({
      caseId: c.caseId,
      fullName: c.fullName,
      phone: c.phone,
      governorate: c.governorate,
      area: c.area,
      familySize: c.familySize,
      description: c.description,
      status: c.status,
      createdAt: c.createdAt.toISOString(),
    }));

    let result: AiDuplicatesResult;
    let model: string;
    try {
      const out = await generateAiDuplicateCheck(
        {
          caseId: existing.caseId,
          fullName: existing.fullName,
          phone: existing.phone,
          governorate: existing.governorate,
          area: existing.area,
          familySize: existing.familySize,
          description: existing.description,
        },
        candidates,
      );
      result = out.result;
      model = out.model;
    } catch (err) {
      if (err instanceof AiDuplicateCheckUnavailableError) {
        logger.warn(
          { caseId: existing.caseId },
          "AI duplicate check requested but integration not configured",
        );
        res.status(503).json({
          error: "Service Unavailable",
          message: "AI duplicate check is not configured on this server.",
        });
        return;
      }
      if (err instanceof AiDuplicateCheckInvalidResponseError) {
        logger.error(
          { err, caseId: existing.caseId },
          "AI duplicate check returned invalid output",
        );
        res.status(502).json({
          error: "Bad Gateway",
          message: "The AI model returned a response we could not parse. Please try again.",
        });
        return;
      }
      logger.error({ err, caseId: existing.caseId }, "AI duplicate check call failed");
      res
        .status(500)
        .json({ error: "Internal Server Error", message: "AI duplicate check failed" });
      return;
    }

    await db
      .update(casesTable)
      .set({
        aiDuplicatesCheck: result,
        aiDuplicatesGeneratedAt: now,
        aiDuplicatesModel: model,
        updatedAt: now,
      })
      .where(eq(casesTable.id, id));

    await db.insert(activityLogsTable).values({
      id: generateId(),
      caseId: id,
      action: "ai_duplicate_check_generated",
      description: `AI duplicate check generated by ${model} (${candidates.length} candidates, ${result.matches.length} flagged)`,
      actorId: user.id,
      actorName: user.name,
      metadata: JSON.stringify({
        model,
        candidateCount: candidates.length,
        matchCount: result.matches.length,
        topScore: result.matches[0]?.similarityScore ?? null,
        durationMs: Date.now() - startedAt,
      }),
      createdAt: now,
    });

    const [updated] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
    res.json(formatCase(updated!, viewerRoleFromReq(req as { user?: { role?: string } })));
  },
);

// AI-Assisted responder match -----------------------------------------------
//
// Loads the case and the active responders, asks the LLM to rank the best
// 3 responders for this case, and STORES the ranking on the case. NEVER
// creates an assignment by itself — that requires a human coordinator with
// `assignments:write` to confirm via the existing assignment flow.
// Mirrors OWNER_SCOPED_ROLES in routes/responders.ts. Roles in this set only
// see the responders they personally own when listing/matching.
const RESPONDER_OWNER_SCOPED_ROLES = new Set(["org_admin", "volunteer_coordinator"]);

router.post(
  "/:id/ai-responder-match",
  requireAuth,
  requirePermission("cases:update"),
  // Also require the responder-read scope: this endpoint exposes responder
  // names + coverage to the LLM and persists those into the case row, so the
  // caller must be allowed to see responders in the first place.
  requirePermission("responders:read"),
  async (req, res) => {
    const id = String(req.params.id);
    const user = (req as unknown as { user: { id: string; name: string; role: string } }).user;
    const startedAt = Date.now();

    const [existing] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Not Found", message: "Case not found" });
      return;
    }

    // Pull active responders, scoped to the same set this user can see via
    // /api/responders. Prevents the AI from leaking out-of-scope partners
    // into the persisted suggestion.
    const ownerScopeId = RESPONDER_OWNER_SCOPED_ROLES.has(user.role) ? user.id : null;
    const responderWhere = ownerScopeId
      ? and(eq(respondersTable.isActive, true), eq(respondersTable.userId, ownerScopeId))
      : eq(respondersTable.isActive, true);
    const responderRows = await db
      .select({
        id: respondersTable.id,
        name: respondersTable.name,
        type: respondersTable.type,
        coverageAreas: respondersTable.coverageAreas,
        supportTypes: respondersTable.supportTypes,
        isActive: respondersTable.isActive,
      })
      .from(respondersTable)
      .where(responderWhere)
      .limit(25);

    const now = new Date();

    // Empty-candidate fast path: skip the LLM call entirely.
    if (responderRows.length === 0) {
      const emptyResult: AiResponderMatchResult = {
        matches: [],
        conclusionAr: "لا يوجد مستجيبون نشطون في النظام للمطابقة معهم.",
        conclusionEn: "No active responders are registered in the system to match against.",
      };
      await db
        .update(casesTable)
        .set({
          aiResponderMatch: emptyResult,
          aiResponderMatchGeneratedAt: now,
          aiResponderMatchModel: "(no-llm-call: 0 candidates)",
          updatedAt: now,
        })
        .where(eq(casesTable.id, id));

      await db.insert(activityLogsTable).values({
        id: generateId(),
        caseId: id,
        action: "ai_responder_match_generated",
        description: "AI responder match ran with 0 active responders (no LLM call)",
        actorId: user.id,
        actorName: user.name,
        metadata: JSON.stringify({
          candidateCount: 0,
          matchCount: 0,
          durationMs: Date.now() - startedAt,
        }),
        createdAt: now,
      });

      const [updated] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
      res.json(formatCase(updated!, viewerRoleFromReq(req as { user?: { role?: string } })));
      return;
    }

    const candidates: ResponderMatchCandidate[] = responderRows.map((r) => ({
      responderId: r.id,
      name: r.name,
      type: r.type,
      coverageAreas: parseJson<string[]>(r.coverageAreas, []),
      supportTypes: parseJson<string[]>(r.supportTypes, []),
      isActive: r.isActive,
    }));

    let result: AiResponderMatchResult;
    let model: string;
    try {
      const out = await generateAiResponderMatch(
        {
          caseId: existing.caseId,
          needTypes: parseJson<string[]>(existing.needTypes, []),
          urgencyLevel: existing.urgencyLevel,
          governorate: existing.governorate,
          area: existing.area,
          familySize: existing.familySize,
          childrenCount: existing.childrenCount,
          elderlyCount: existing.elderlyCount,
          disabilityCount: existing.disabilityCount,
          hasPregnancy: existing.hasPregnancy,
          hasChronicIllness: existing.hasChronicIllness,
          description: existing.description,
        },
        candidates,
      );
      result = out.result;
      model = out.model;
    } catch (err) {
      if (err instanceof AiResponderMatchUnavailableError) {
        logger.warn(
          { caseId: existing.caseId },
          "AI responder match requested but integration not configured",
        );
        res.status(503).json({
          error: "Service Unavailable",
          message: "AI responder match is not configured on this server.",
        });
        return;
      }
      if (err instanceof AiResponderMatchInvalidResponseError) {
        logger.error(
          { err, caseId: existing.caseId },
          "AI responder match returned invalid output",
        );
        res.status(502).json({
          error: "Bad Gateway",
          message: "The AI model returned a response we could not parse. Please try again.",
        });
        return;
      }
      logger.error({ err, caseId: existing.caseId }, "AI responder match call failed");
      res
        .status(500)
        .json({ error: "Internal Server Error", message: "AI responder match failed" });
      return;
    }

    await db
      .update(casesTable)
      .set({
        aiResponderMatch: result,
        aiResponderMatchGeneratedAt: now,
        aiResponderMatchModel: model,
        updatedAt: now,
      })
      .where(eq(casesTable.id, id));

    await db.insert(activityLogsTable).values({
      id: generateId(),
      caseId: id,
      action: "ai_responder_match_generated",
      description: `AI responder match generated by ${model} (${candidates.length} candidates, ${result.matches.length} ranked)`,
      actorId: user.id,
      actorName: user.name,
      metadata: JSON.stringify({
        model,
        candidateCount: candidates.length,
        matchCount: result.matches.length,
        topScore: result.matches[0]?.fitScore ?? null,
        topResponderId: result.matches[0]?.responderId ?? null,
        durationMs: Date.now() - startedAt,
      }),
      createdAt: now,
    });

    const [updated] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
    res.json(formatCase(updated!, viewerRoleFromReq(req as { user?: { role?: string } })));
  },
);

// AI-Assisted auditor summary -----------------------------------------------
//
// Generates a bilingual 3-5 sentence executive summary of the case's full
// activity timeline (status changes, notes, assignments, prior AI suggestions)
// for auditors and reviewers. Read-only output: persists to dedicated AI
// columns ONLY; never mutates other case fields and never creates assignments.
// Gated on `cases:read` so the auditor role (read-only) can use it.
router.post(
  "/:id/ai-auditor-summary",
  requireAuth,
  // Defensive layered authorization: require BOTH the baseline case-read
  // permission AND the explicit role allow-list. The permission check
  // matches the rest of the case-routes' contract; the role allow-list
  // narrows further so that loosening any unrelated permission elsewhere
  // can't accidentally widen access to this AI feature. Field officers,
  // verifiers, and donor viewers are excluded by role even though they
  // currently hold cases:read.
  requirePermission("cases:read"),
  requireRole("super_admin", "org_admin", "auditor"),
  async (req, res) => {
    const id = String(req.params.id);
    const user = (req as unknown as { user: { id: string; name: string } }).user;
    const startedAt = Date.now();

    const [existing] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Not Found", message: "Case not found" });
      return;
    }

    const [notes, activity, assignments] = await Promise.all([
      db
        .select({
          authorName: caseNotesTable.authorName,
          content: caseNotesTable.content,
          createdAt: caseNotesTable.createdAt,
        })
        .from(caseNotesTable)
        .where(eq(caseNotesTable.caseId, id))
        .orderBy(desc(caseNotesTable.createdAt))
        .limit(30),
      db
        .select({
          action: activityLogsTable.action,
          description: activityLogsTable.description,
          actorName: activityLogsTable.actorName,
          createdAt: activityLogsTable.createdAt,
        })
        .from(activityLogsTable)
        .where(eq(activityLogsTable.caseId, id))
        .orderBy(desc(activityLogsTable.createdAt))
        .limit(60),
      db
        .select({
          responderId: assignmentsTable.responderId,
          status: assignmentsTable.status,
          createdAt: assignmentsTable.createdAt,
        })
        .from(assignmentsTable)
        .where(eq(assignmentsTable.caseId, id))
        .orderBy(desc(assignmentsTable.createdAt))
        .limit(10),
    ]);

    // Resolve responder names for both the assignments slice AND the
    // prior AI responder-match candidates (so the auditor summary's
    // `topResponderName` is populated even when the highest-fit
    // candidate has not actually been assigned yet — a common case
    // since responder-match runs *before* a coordinator commits to an
    // assignment).
    const triageSugg = existing.aiTriageSuggestion as AiTriageSuggestion | null;
    const dupCheck = existing.aiDuplicatesCheck as AiDuplicatesResult | null;
    const respMatch = existing.aiResponderMatch as AiResponderMatchResult | null;
    const responderIds = Array.from(
      new Set([
        ...assignments.map((a) => a.responderId),
        ...(respMatch?.matches.map((m) => m.responderId) ?? []),
      ]),
    );
    const responderRows = responderIds.length
      ? await db
          .select({ id: respondersTable.id, name: respondersTable.name })
          .from(respondersTable)
          .where(inArray(respondersTable.id, responderIds))
      : [];
    const responderNameById = new Map(responderRows.map((r) => [r.id, r.name]));

    const topResponderName =
      respMatch && respMatch.matches[0]
        ? responderNameById.get(respMatch.matches[0].responderId) ?? null
        : null;

    let summary: AiAuditorSummary;
    let model: string;
    try {
      const out = await generateAiAuditorSummary({
        source: {
          caseId: existing.caseId,
          status: existing.status,
          priorityLevel: existing.priorityLevel,
          governorate: existing.governorate,
          area: existing.area,
          needTypes: parseJson<string[]>(existing.needTypes, []),
          urgencyLevel: existing.urgencyLevel,
          familySize: existing.familySize,
          childrenCount: existing.childrenCount,
          elderlyCount: existing.elderlyCount,
          disabilityCount: existing.disabilityCount,
          hasPregnancy: existing.hasPregnancy,
          hasChronicIllness: existing.hasChronicIllness,
          description: existing.description,
          createdAt: existing.createdAt.toISOString(),
          updatedAt: existing.updatedAt.toISOString(),
        },
        // Reverse the DESC-ordered DB results so the model sees the
        // case's timeline oldest-first. Improves narrative coherence in
        // the generated summary and lets `keyEvents` come out in the
        // sequence they actually occurred (a small-but-real fidelity
        // win flagged by code review). The DB queries above stay DESC
        // because the LIMITs cap us to the most-recent N items.
        notes: [...notes].reverse().map((n) => ({
          authorName: n.authorName ?? null,
          content: n.content,
          createdAt: n.createdAt.toISOString(),
        })),
        activity: [...activity].reverse().map((a) => ({
          action: a.action,
          description: a.description ?? null,
          actorName: a.actorName ?? null,
          createdAt: a.createdAt.toISOString(),
        })),
        assignments: [...assignments].reverse().map((a) => ({
          responderName: responderNameById.get(a.responderId) ?? null,
          status: a.status,
          assignedAt: a.createdAt.toISOString(),
        })),
        priorAi: {
          triage: triageSugg
            ? {
                suggestedUrgency: triageSugg.suggestedUrgency,
                suggestedNeedTypes: triageSugg.suggestedNeedTypes,
                riskFlags: triageSugg.riskFlags,
              }
            : null,
          duplicates: dupCheck
            ? {
                matchCount: dupCheck.matches.length,
                topScore: dupCheck.matches[0]?.similarityScore ?? null,
              }
            : null,
          responderMatch: respMatch
            ? {
                matchCount: respMatch.matches.length,
                topResponderName,
                topScore: respMatch.matches[0]?.fitScore ?? null,
              }
            : null,
        },
      });
      summary = out.summary;
      model = out.model;
    } catch (err) {
      if (err instanceof AiAuditorSummaryUnavailableError) {
        logger.warn(
          { caseId: existing.caseId },
          "AI auditor summary requested but integration not configured",
        );
        res.status(503).json({
          error: "Service Unavailable",
          message: "AI auditor summary is not configured on this server.",
        });
        return;
      }
      if (err instanceof AiAuditorSummaryInvalidResponseError) {
        logger.error(
          { err, caseId: existing.caseId },
          "AI auditor summary returned invalid output",
        );
        res.status(502).json({
          error: "Bad Gateway",
          message: "The AI model returned a response we could not parse. Please try again.",
        });
        return;
      }
      logger.error({ err, caseId: existing.caseId }, "AI auditor summary call failed");
      res
        .status(500)
        .json({ error: "Internal Server Error", message: "AI auditor summary failed" });
      return;
    }

    const now = new Date();
    await db
      .update(casesTable)
      .set({
        aiAuditorSummary: summary,
        aiAuditorSummaryGeneratedAt: now,
        aiAuditorSummaryModel: model,
        updatedAt: now,
      })
      .where(eq(casesTable.id, id));

    await db.insert(activityLogsTable).values({
      id: generateId(),
      caseId: id,
      action: "ai_auditor_summary_generated",
      description: `AI auditor summary generated by ${model}`,
      actorId: user.id,
      actorName: user.name,
      metadata: JSON.stringify({
        model,
        durationMs: Date.now() - startedAt,
        noteCount: notes.length,
        activityCount: activity.length,
        assignmentCount: assignments.length,
        keyEventCount: summary.keyEvents.length,
        openQuestionCount: summary.openQuestions.length,
      }),
      createdAt: now,
    });

    const [updated] = await db.select().from(casesTable).where(eq(casesTable.id, id)).limit(1);
    res.json(formatCase(updated!, viewerRoleFromReq(req as { user?: { role?: string } })));
  },
);

// AI-Assisted Translation (AR <-> EN) ---------------------------------------
//
// On-demand translation of one of a case's free-text fields (currently the
// case description and individual notes) cached on the
// (caseId, field, sourceLang, targetLang, sourceHash) key. A second viewer
// of the same translation gets it instantly with no model re-bill. If the
// underlying source field is edited, its hash changes and the next request
// triggers a fresh model call.
//
// Authorization is `cases:read` — the same scope that lets the user see the
// source text in the first place. Translation never reveals data they
// cannot already see in the case detail view.
router.post(
  "/:id/ai-translate",
  requireAuth,
  // ai-translate returns the RAW field text (including the PII description),
  // so — unlike ai-auditor-summary, whose output is redacted — it must be
  // restricted to the PII-viewer roles. auditor/donor_viewer hold cases:read
  // but are PII-redacted everywhere else (formatCase), so they are excluded
  // here to avoid defeating that redaction.
  requirePermission("cases:read"),
  requireRole("super_admin", "org_admin", "field_officer", "verifier"),
  async (req, res) => {
    const id = String(req.params.id);
    const user = (req as unknown as { user: { id: string; name: string } }).user;
    const startedAt = Date.now();

    const field = typeof req.body?.field === "string" ? req.body.field.trim() : "";
    const sourceLang = req.body?.sourceLang;
    const targetLang = req.body?.targetLang;

    if (
      !field ||
      typeof sourceLang !== "string" ||
      typeof targetLang !== "string" ||
      !(TRANSLATE_LANGS as readonly string[]).includes(sourceLang) ||
      !(TRANSLATE_LANGS as readonly string[]).includes(targetLang)
    ) {
      res.status(400).json({
        error: "Bad Request",
        message:
          "field, sourceLang, and targetLang are required; sourceLang/targetLang must each be 'ar' or 'en'.",
      });
      return;
    }
    if (sourceLang === targetLang) {
      res.status(400).json({
        error: "Bad Request",
        message: "sourceLang and targetLang must differ.",
      });
      return;
    }

    const [existing] = await db
      .select()
      .from(casesTable)
      .where(eq(casesTable.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: "Not Found", message: "Case not found" });
      return;
    }

    // Resolve the source text from the field identifier. We deliberately
    // restrict to a small allow-list of fields so the route can never be
    // tricked into reading some other case row, an arbitrary user record,
    // etc. by passing a clever `field` value.
    let sourceText: string;
    if (field === "case.description") {
      sourceText = existing.description;
    } else if (field.startsWith("case.note:")) {
      const noteId = field.slice("case.note:".length);
      if (!noteId) {
        res.status(400).json({ error: "Bad Request", message: "Missing note id" });
        return;
      }
      const [note] = await db
        .select({ id: caseNotesTable.id, content: caseNotesTable.content })
        .from(caseNotesTable)
        .where(and(eq(caseNotesTable.id, noteId), eq(caseNotesTable.caseId, id)))
        .limit(1);
      if (!note) {
        res
          .status(404)
          .json({ error: "Not Found", message: "Note not found on this case" });
        return;
      }
      sourceText = note.content;
    } else {
      res.status(400).json({
        error: "Bad Request",
        message:
          "Unsupported field. Allowed: 'case.description' or 'case.note:<noteId>'.",
      });
      return;
    }

    const trimmedSource = sourceText ?? "";
    if (trimmedSource.trim().length === 0) {
      res.status(400).json({
        error: "Bad Request",
        message: "Cannot translate empty text.",
      });
      return;
    }

    const sourceHash = hashTranslationSource(trimmedSource, sourceLang, targetLang);

    // Cache lookup. If the (case, field, source→target, source-hash) tuple
    // matches a row, return it without calling the model. The unique index
    // on case_translations_cache_key_idx makes this O(1).
    const [cached] = await db
      .select()
      .from(caseTranslationsTable)
      .where(
        and(
          eq(caseTranslationsTable.caseId, id),
          eq(caseTranslationsTable.field, field),
          eq(caseTranslationsTable.sourceLang, sourceLang),
          eq(caseTranslationsTable.targetLang, targetLang),
          eq(caseTranslationsTable.sourceHash, sourceHash),
        ),
      )
      .limit(1);

    if (cached) {
      res.json({
        id: cached.id,
        caseId: cached.caseId,
        field: cached.field,
        sourceLang: cached.sourceLang,
        targetLang: cached.targetLang,
        sourceText: cached.sourceText,
        translatedText: cached.translatedText,
        model: cached.model,
        cached: true,
        createdAt: cached.createdAt.toISOString(),
      });
      return;
    }

    // Cache miss → call the model.
    let translatedText: string;
    let model: string;
    try {
      const out = await generateAiTranslation({
        sourceText: trimmedSource,
        sourceLang: sourceLang as TranslateLang,
        targetLang: targetLang as TranslateLang,
      });
      translatedText = out.translation.translatedText;
      model = out.model;
    } catch (err) {
      if (err instanceof AiTranslateUnavailableError) {
        logger.warn(
          { caseId: existing.caseId, field, sourceLang, targetLang },
          "AI translation requested but integration not configured",
        );
        res.status(503).json({
          error: "Service Unavailable",
          message: "AI translation is not configured on this server.",
        });
        return;
      }
      if (err instanceof AiTranslateInvalidResponseError) {
        logger.error(
          { err, caseId: existing.caseId, field, sourceLang, targetLang },
          "AI translation returned invalid output",
        );
        res.status(502).json({
          error: "Bad Gateway",
          message:
            "The AI model returned a response we could not parse. Please try again.",
        });
        return;
      }
      logger.error(
        { err, caseId: existing.caseId, field, sourceLang, targetLang },
        "AI translation call failed",
      );
      res
        .status(500)
        .json({ error: "Internal Server Error", message: "AI translation failed" });
      return;
    }

    const now = new Date();
    const cacheId = generateId();

    // INSERT … ON CONFLICT DO NOTHING on the unique index lets us race
    // gracefully: if two viewers translate the same field at the same time,
    // both LLM calls succeed but only one row is inserted, and the second
    // request falls back to reading the canonical row below.
    await db
      .insert(caseTranslationsTable)
      .values({
        id: cacheId,
        caseId: id,
        field,
        sourceLang,
        targetLang,
        sourceHash,
        sourceText: trimmedSource,
        translatedText,
        model,
        requestedById: user.id,
        requestedByName: user.name,
      })
      .onConflictDoNothing({
        target: [
          caseTranslationsTable.caseId,
          caseTranslationsTable.field,
          caseTranslationsTable.sourceLang,
          caseTranslationsTable.targetLang,
          caseTranslationsTable.sourceHash,
        ],
      });

    // Re-read to grab whichever row actually won the race.
    const [persisted] = await db
      .select()
      .from(caseTranslationsTable)
      .where(
        and(
          eq(caseTranslationsTable.caseId, id),
          eq(caseTranslationsTable.field, field),
          eq(caseTranslationsTable.sourceLang, sourceLang),
          eq(caseTranslationsTable.targetLang, targetLang),
          eq(caseTranslationsTable.sourceHash, sourceHash),
        ),
      )
      .limit(1);

    // Audit log: every model call (cache miss) lands an entry. Cache hits
    // are intentionally NOT logged — they are simply reads.
    await db.insert(activityLogsTable).values({
      id: generateId(),
      caseId: id,
      action: "ai_translation_generated",
      description: `AI translation generated by ${model} for ${field} (${sourceLang}→${targetLang})`,
      actorId: user.id,
      actorName: user.name,
      metadata: JSON.stringify({
        model,
        field,
        sourceLang,
        targetLang,
        sourceLength: trimmedSource.length,
        durationMs: Date.now() - startedAt,
      }),
      createdAt: now,
    });

    const row = persisted!;
    res.json({
      id: row.id,
      caseId: row.caseId,
      field: row.field,
      sourceLang: row.sourceLang,
      targetLang: row.targetLang,
      sourceText: row.sourceText,
      translatedText: row.translatedText,
      model: row.model,
      cached: false,
      createdAt: row.createdAt.toISOString(),
    });
  },
);

export default router;
