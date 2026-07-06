/**
 * Grounding context for the Staff AI Copilot.
 *
 * v2 (2026-04-25) — REAL per-query keyword retrieval over RahmaCare's own
 * /trust, /system and /protocol pages. Each chunk is short, named, and
 * tagged with keywords; on every chat turn we score the chunks against
 * the user's last message and inject ONLY the top-K (default 4) into the
 * model's system prompt instead of the entire ~3 KB blob every time.
 *
 * This is BM25-lite keyword retrieval — NOT vector RAG. We do not embed
 * anything. For this corpus (a few KB, slowly-changing, authored by the
 * RahmaCare team) keyword scoring is more honest, deterministic, faster,
 * and easier to audit than a vector store would be. True semantic RAG
 * over the full operational knowledge base (services catalog, partner
 * directory, internal SOPs) remains a Phase-6 follow-up.
 *
 * When you change /trust, /system, or /protocol — UPDATE THE CHUNKS BELOW
 * by hand. There is no automatic sync.
 */

export type AssistantMode =
  | "general"
  | "summarize_case"
  | "next_step"
  | "explain_policy"
  | "draft_referral"
  | "structure_notes";

// ---------------------------------------------------------------------------
// Mode metadata (UI-facing labels + per-mode default grounding sources)
// ---------------------------------------------------------------------------

export const ASSISTANT_MODES: ReadonlyArray<{
  id: AssistantMode;
  ar: { label: string; placeholder: string; helper: string };
  en: { label: string; placeholder: string; helper: string };
  groundingKeys: ReadonlyArray<"trust" | "system" | "protocol">;
}> = [
  {
    id: "general",
    ar: {
      label: "مُحادَثة عامّة",
      placeholder: "اِسأَل أَيّ سُؤال مُتَعَلِّق بِعَمَلِك في رحمة كير…",
      helper: "أَسئِلة عامّة، صياغة رُدود، تَرجَمة، شَرح ميزات النِظام.",
    },
    en: {
      label: "General chat",
      placeholder: "Ask anything related to your RahmaCare work…",
      helper: "General questions, drafting replies, translation, explaining platform features.",
    },
    groundingKeys: ["trust", "system"],
  },
  {
    id: "summarize_case",
    ar: {
      label: "تَلخيص حالة",
      placeholder:
        "اِلصَق نَصّ ملاحَظات الحالة هُنا (بِدون أَرقام هُويّة أَو إِحداثيّات سَكَن)…",
      helper:
        "يُرجِع تَلخيصًا مُهَيكَلًا في ٥ أَقسام: الأُسرة، الحاجة، إِشارات الإِلحاح، المُستَنَدات الناقِصة، الخُطوة المُقتَرَحة.",
    },
    en: {
      label: "Summarize a case",
      placeholder: "Paste the raw case notes here (no national IDs, no exact home coordinates)…",
      helper:
        "Returns a 5-section structured summary: Family · Need · Urgency signals · Missing documents · Suggested next step.",
    },
    groundingKeys: ["protocol", "trust"],
  },
  {
    id: "next_step",
    ar: {
      label: "اِقتِراح الخُطوة التالية",
      placeholder: "صِف الحالة وأَين وَصَلَت في دَورة العَمَل…",
      helper:
        "يُرجِع ٣–٥ خُطوات تالية مُمكِنة، كُلّ واحِدة مَعَ السَبَب وَالمَخاطِر — لِلمُراجَعة البَشَريّة.",
    },
    en: {
      label: "Suggest next step",
      placeholder: "Describe the case and where it currently sits in the workflow…",
      helper:
        "Returns 3–5 possible next actions, each with rationale and risk — for human review.",
    },
    groundingKeys: ["protocol", "system"],
  },
  {
    id: "explain_policy",
    ar: {
      label: "شَرح سياسة",
      placeholder:
        "اِسأَل عَن سياسة مُحَدَّدة (مَثَلًا: \"كَيف نَتَعامَل مَع طَلَب سَحب مُوافَقة؟\")…",
      helper:
        "يَستَنِد إِلى /trust و /system و /protocol مُباشَرة. لا يَختَرِع سياسات غَير مَكتوبة.",
    },
    en: {
      label: "Explain a policy",
      placeholder:
        'Ask about a specific policy (e.g. "How do we handle a consent withdrawal request?")…',
      helper:
        "Grounded in /trust, /system, /protocol. Will not invent policies that are not documented.",
    },
    groundingKeys: ["trust", "protocol", "system"],
  },
  {
    id: "draft_referral",
    ar: {
      label: "مُسَوَّدة إِحالة",
      placeholder:
        "صِف بِاختِصار: الحاجة · الشَريك المُقتَرَح · ما الّذي وافَقَ المُتَلَقّي على مُشارَكَتِه…",
      helper:
        "يَكتُب مُسَوَّدة إِحالة مُختَصَرة لِشَريك مُعتَمَد. تَتَطَلَّب مُراجَعة بَشَريّة قَبل الإِرسال.",
    },
    en: {
      label: "Draft a referral",
      placeholder:
        "Briefly describe: the need · the proposed partner · what the beneficiary consented to share…",
      helper:
        "Drafts a concise referral note for a verified partner. Requires human review before sending.",
    },
    groundingKeys: ["protocol", "trust"],
  },
  {
    id: "structure_notes",
    ar: {
      label: "هَيكَلَة ملاحَظات",
      placeholder: "اِلصَق ملاحَظاتِك الخامّة (نَقاط، تِلغرافيّ، مُختَلِطة)…",
      helper:
        "يُحَوِّل النَصّ غَير المُنَظَّم إِلى أَقسام: الواقِعة · المَلحوظ · ما يَنقُص · الإِجراء المُقتَرَح. يَحفَظ الكَلِمات الأَصليّة قَدر الإِمكان.",
    },
    en: {
      label: "Structure raw notes",
      placeholder: "Paste your raw notes (bullets, telegraphic, mixed)…",
      helper:
        "Turns unstructured text into sections: Facts · Observations · What's missing · Suggested action. Preserves the original wording where possible.",
    },
    groundingKeys: ["protocol"],
  },
];

// ---------------------------------------------------------------------------
// Chunked grounding corpus
// ---------------------------------------------------------------------------

export interface GroundingChunk {
  /** Stable id, e.g. "trust:P01-data-minimization". Used in logs + audit. */
  id: string;
  source: "trust" | "system" | "protocol";
  title: string;
  body: string;
  /** Lowercased English keywords. Arabic is matched directly against the body. */
  keywords: ReadonlyArray<string>;
}

export const GROUNDING_CHUNKS: ReadonlyArray<GroundingChunk> = [
  // ---------- TRUST ----------
  {
    id: "trust:overview",
    source: "trust",
    title: "RahmaCare /trust contract — the 5 promises (P01–P05)",
    body: "RahmaCare /trust contract — the 5 promises (P01–P05). All staff replies must respect these.",
    keywords: ["trust", "promises", "contract", "p01", "p02", "p03", "p04", "p05"],
  },
  {
    id: "trust:P01-data-minimization",
    source: "trust",
    title: "P01 — Data minimization",
    body: "P01 We ask for the minimum data. The aid-request form does not ask for a national ID number; we use a random case code (RC-XXXX) for tracking. Full family names are optional on the public wall. We do not ask for photos of ID cards, children, or injuries. The case description field is short and structured.",
    keywords: [
      "minimum", "data", "national", "id", "case", "code", "rc", "name", "names",
      "family", "photo", "photos", "minimization", "minimal", "form",
      // Arabic
      "بيانات", "هوية", "اسم", "اسماء", "صورة", "صور", "اطفال", "نموذج", "حد", "ادنى", "رقم",
    ],
  },
  {
    id: "trust:P02-no-sale-no-trackers",
    source: "trust",
    title: "P02 — No sale, no trackers, consent-based referrals",
    body: "P02 Beneficiary data is never sold or shared without consent. No third-party trackers (no Google Analytics, no Meta Pixel). Public stats expose aggregate counters only — never individual details. Referring data to a verified partner requires the beneficiary's recorded consent. Right to withdraw consent at any time without losing eligibility (withdrawal is currently manual via contact).",
    keywords: [
      "sell", "share", "shared", "sold", "consent", "tracker", "trackers", "analytics",
      "pixel", "google", "meta", "third-party", "third", "party", "withdraw", "withdrawal",
      "refer", "referral", "stats", "aggregate", "privacy",
      // Arabic
      "موافقة", "احالة", "احالات", "بيع", "مشاركة", "تتبع", "متتبع", "خصوصية",
      "سحب", "موافق", "تحويل",
    ],
  },
  {
    id: "trust:P03-rbac-audit",
    source: "trust",
    title: "P03 — Role-based access + audit trail",
    body: "P03 Every role sees only what it needs. Role-based access control across 8 distinct roles (applicant, donor_viewer, super_admin, org_admin, field_officer, verifier, volunteer_coordinator, auditor). Case detail screens open only for the assignee or higher roles. Every glance at sensitive data is recorded in the audit log.",
    keywords: [
      "role", "roles", "rbac", "access", "permission", "permissions", "applicant",
      "donor", "admin", "officer", "verifier", "volunteer", "coordinator", "auditor",
      "audit", "log", "assignee", "sensitive",
      // Arabic
      "دور", "ادوار", "صلاحية", "صلاحيات", "وصول", "مسؤول", "مدقق", "محقق",
      "متطوع", "منسق", "سجل", "تدقيق",
    ],
  },
  {
    id: "trust:P04-retention",
    source: "trust",
    title: "P04 — Bounded data retention",
    body: "P04 Data is retained for a defined, time-bounded period — not forever. Email delivery history older than 90 days is automatically deleted. Partner document review acknowledgments are removed after 60 days.",
    keywords: [
      "retention", "retain", "retained", "delete", "deletion", "old", "history",
      "90", "60", "days", "email", "partner", "document",
      // Arabic
      "احتفاظ", "حذف", "تاريخ", "ايام", "بريد", "ايميل", "وثيقة", "مستند", "مدة",
    ],
  },
  {
    id: "trust:P05-five-nevers",
    source: "trust",
    title: "P05 — Five things RahmaCare will never do",
    body: "P05 Five things we will not do, ever: We will not use Google Analytics or any external tracker. We will not reveal a donor's or partner's name or phone to anyone outside RahmaCare. We will not auto-reject a case — every rejection passes through a human and gets a written reason. We will not delete or edit a row in the audit log. Ever. We will not claim a feature is \"live\" when it is on the roadmap. We always label clearly.",
    keywords: [
      "never", "ever", "five", "auto-reject", "auto", "reject", "rejection", "donor",
      "phone", "analytics", "tracker", "audit", "edit", "delete", "live", "roadmap",
      "honesty", "label",
    ],
  },

  // ---------- SYSTEM ----------
  {
    id: "system:overview",
    source: "system",
    title: "RahmaCare /system map — 5 layers",
    body: "RahmaCare /system map — what the platform is, in plain terms. The platform has 5 layers: Sovereign Identity, Trust & Audit, Service Access Gateway, AI Operations Center, Humanitarian Swift Protocol.",
    keywords: ["system", "map", "layers", "platform", "architecture", "overview"],
  },
  {
    id: "system:layer1-identity",
    source: "system",
    title: "Layer 1 — Sovereign Identity (public-facing)",
    body: "1. Sovereign Identity layer (public-facing): Aid request form with instant case code (RC-XXXX). Case status tracking by code (text or voice). Local \"my tracked cases\" panel. PWA install + live push notifications.",
    keywords: [
      "identity", "aid", "request", "case", "code", "rc", "track", "tracking",
      "voice", "pwa", "install", "push", "notification", "notifications", "status",
    ],
  },
  {
    id: "system:layer2-trust-audit",
    source: "system",
    title: "Layer 2 — Trust & Audit",
    body: "2. Trust & Audit layer: Append-only audit log (never edited or deleted). Login + account lockout after failed attempts. Logout recorded in audit log. Security & compliance page. Ed25519 digital signatures for printed scoops/handovers.",
    keywords: [
      "trust", "audit", "log", "login", "lockout", "logout", "security", "compliance",
      "signature", "ed25519", "append-only", "scoop", "handover",
    ],
  },
  {
    id: "system:layer3-services",
    source: "system",
    title: "Layer 3 — Service Access Gateway",
    body: "3. Service Access Gateway: Verified services directory. Daily situation report. Letters to Gaza, Voices from Gaza, Solidarity Bridges. Sponsor-a-Family with codes (no real names stored). Smart responder matching for cases.",
    keywords: [
      "services", "directory", "daily", "report", "situation", "letters", "voices",
      "gaza", "solidarity", "bridge", "bridges", "sponsor", "family", "matching",
      "responder", "smart",
    ],
  },
  {
    id: "system:layer4-ai",
    source: "system",
    title: "Layer 4 — AI Operations Center",
    body: "4. AI Operations Center: Initial case priority triage (suggestion only — human decides). Duplicate identity detection. Regional demand prediction. Voice message language processing.",
    keywords: [
      "ai", "artificial", "intelligence", "priority", "triage", "duplicate", "detection",
      "demand", "prediction", "voice", "regional", "operations", "copilot",
    ],
  },
  {
    id: "system:layer5-swift",
    source: "system",
    title: "Layer 5 — Humanitarian Swift Protocol",
    body: "5. Humanitarian Swift Protocol: Secure cross-partner referral coordination. Time-expiring, withdrawable consent. Zero-data-transfer mode (only the scoop moves, no underlying data).",
    keywords: [
      "swift", "protocol", "referral", "partner", "coordination", "consent",
      "withdraw", "expire", "expiring", "zero-data", "transfer", "scoop",
    ],
  },

  // ---------- PROTOCOL ----------
  {
    id: "protocol:case-lifecycle",
    source: "protocol",
    title: "Case lifecycle states and transitions",
    body: "Case lifecycle: A case enters as \"new\" after submission. A verifier or field officer reviews and either advances it (under_review → verified → assigned → resolved) or rejects with a written reason. State transitions are constrained: you cannot skip steps, and rejected cases require a human-written justification.",
    keywords: [
      "case", "cases", "lifecycle", "stage", "stages", "new", "pending", "review",
      "reviewing", "under_review", "verified", "approved", "assigned", "resolved",
      "rejected", "transition", "transitions", "state", "status", "step", "steps",
      "skip", "justification", "reason",
      // Arabic
      "حالة", "حالات", "مراحل", "مرحلة", "جديد", "جديدة", "مراجعة", "تحقق",
      "محقق", "تكليف", "اكتمال", "مكتمل", "رفض", "مرفوض", "مرفوضة",
      "تصعيد", "مصعد", "خطوة", "تحول", "انتقال", "سبب",
    ],
  },
  {
    id: "protocol:eligibility-no-ai-decisions",
    source: "protocol",
    title: "Eligibility — AI must not adjudicate",
    body: "Aid eligibility — IMPORTANT for the AI copilot: The AI copilot must NEVER tell a staff member that a specific case \"qualifies\", \"is eligible\", \"is approved\", or \"should be approved/denied\". The copilot suggests questions, drafts wording, and summarizes — it does not adjudicate. Eligibility is decided by a human staff member based on documents, verification calls, and field officer notes — not by the AI.",
    keywords: [
      "eligibility", "eligible", "qualify", "qualifies", "approve", "approved", "deny",
      "denied", "decision", "decide", "decides", "adjudicate", "human", "judgment",
      "copilot", "suggest", "draft", "summarize",
      // Arabic
      "اهلية", "مستحق", "موافقة", "موافق", "رفض", "مرفوض", "قرار", "بشري", "بشر",
      "حكم", "تقييم", "نصيحة", "اقتراح",
    ],
  },
  {
    id: "protocol:communication-with-beneficiaries",
    source: "protocol",
    title: "Communication with beneficiaries",
    body: "Communication with beneficiaries: All beneficiary-facing replies use formal-but-warm Modern Standard Arabic (or English if the beneficiary writes in English). Never promise a date, a specific aid amount, or an outcome. Use \"we will review\", \"your file is being processed\", \"you are on the waiting list\" — never \"you are approved\", \"we will deliver tomorrow\", \"we guarantee\". Always include the case code (RC-XXXX) in replies so the beneficiary can self-track.",
    keywords: [
      "communication", "communicate", "reply", "replies", "message", "messages",
      "beneficiary", "tone", "promise", "guarantee", "amount", "date", "outcome",
      "arabic", "english", "modern", "standard", "msa", "deliver", "tomorrow",
      "wording", "draft", "sms", "whatsapp",
      // Arabic
      "تواصل", "رسالة", "رسائل", "رد", "ردود", "نبرة", "وعد", "ضمان", "مبلغ",
      "تاريخ", "نتيجة", "مستفيد", "مستفيدة", "مستفيدين", "صياغة", "اسلوب",
    ],
  },
  {
    id: "protocol:referrals-to-partners",
    source: "protocol",
    title: "Referrals to verified partners",
    body: "Referrals to partners: Referrals require the beneficiary's recorded consent. Only the verified partner directory is used — no informal referrals. The referral note should state what was shared and why; never share more than the partner needs.",
    keywords: [
      "referral", "referrals", "partner", "partners", "verified", "directory",
      "consent", "informal", "shared", "share", "minimize", "scope",
      // Arabic
      "احالة", "احالات", "تحويل", "شريك", "شركاء", "موافقة", "مشاركة",
      "مشترك", "ملاحظة", "سياسة",
    ],
  },
  {
    id: "protocol:sensitive-identifiers",
    source: "protocol",
    title: "Sensitive identifiers — what NOT to put in chat",
    body: "Sensitive identifiers: National ID numbers, passport numbers, exact GPS coordinates, photos of children, photos of injuries — these should not appear in chat assistant prompts. If a staff member pastes them by accident, the assistant should warn and offer to redact.",
    keywords: [
      "sensitive", "identifier", "identifiers", "national", "id", "passport", "gps",
      "coordinate", "coordinates", "photo", "photos", "child", "children", "injury",
      "injuries", "redact", "warn", "pii", "personal",
      // Arabic
      "حساس", "حساسة", "هوية", "جواز", "احداثي", "احداثيات", "صورة", "صور",
      "طفل", "اطفال", "اصابة", "اصابات", "اخفاء", "تنبيه",
    ],
  },
];

// ---------------------------------------------------------------------------
// Tokenization & retrieval
// ---------------------------------------------------------------------------

const STOPWORDS_EN = new Set([
  "the", "a", "an", "and", "or", "but", "is", "are", "was", "were", "be", "been",
  "to", "of", "in", "for", "on", "at", "with", "as", "by", "that", "this", "it",
  "i", "you", "we", "they", "he", "she", "what", "how", "why", "when", "where",
  "do", "does", "did", "can", "could", "should", "would", "will", "may", "might",
  "must", "have", "has", "had", "not", "no", "yes", "my", "our", "your", "please",
  "thanks", "thank", "ok", "okay", "hi", "hello",
]);

const STOPWORDS_AR = new Set([
  "في", "من", "الى", "إلى", "على", "عن", "مع", "هل", "ما", "ماذا", "كيف", "لماذا",
  "متى", "أين", "هذا", "هذه", "ذلك", "تلك", "كان", "كانت", "يكون", "تكون", "قد",
  "لقد", "لم", "لن", "لا", "نعم", "الذي", "التي", "و", "أو", "ثم", "لكن",
  "شكرا", "رجاء", "اريد", "أريد", "هو", "هي", "هم", "نحن", "انت", "أنت",
]);

/**
 * Normalize a string for keyword matching:
 * - lowercase
 * - strip Arabic tashkeel (diacritics) + tatweel
 * - normalize hamza variants (إ أ آ ٱ) → bare alif (ا)
 * - normalize alef-maksura (ى) → ya (ي)
 * - replace anything that is not a letter/digit/space/hyphen with space
 *
 * This lets a user typing "الإحالة" match a keyword stored as "احالة".
 */
function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "") // tashkeel + tatweel
    .replace(/[\u0625\u0623\u0622\u0671]/g, "\u0627") // إ أ آ ٱ → ا
    .replace(/\u0649/g, "\u064A") // ى → ي
    .replace(/[^\p{L}\p{N}\s-]/gu, " ");
}

function tokenize(query: string): string[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  return tokens.filter(
    (t) => t.length >= 2 && !STOPWORDS_EN.has(t) && !STOPWORDS_AR.has(t),
  );
}

function scoreChunk(
  chunk: GroundingChunk,
  queryTokens: ReadonlyArray<string>,
  preferredSources: ReadonlyArray<GroundingChunk["source"]>,
): number {
  if (queryTokens.length === 0) return 0;
  const bodyLower = normalize(chunk.body);
  const titleLower = normalize(chunk.title);
  // Keywords are stored already-lowercased; we still normalize so Arabic
  // hamza variants in the keyword list match user-typed variants.
  const normalizedKeywords = chunk.keywords.map((k) => normalize(k));
  let score = 0;
  for (const tok of queryTokens) {
    // Short tokens (< 4 chars) require exact-match against keywords to avoid
    // accidentally over-scoring chunks where the short token is a substring
    // of an unrelated longer word. Longer tokens use bidirectional substring
    // matching so plurals / Arabic determiners ("ال…") still collapse.
    const keywordHit = tok.length < 4
      ? normalizedKeywords.includes(tok)
      : normalizedKeywords.some((k) => k === tok || k.includes(tok) || tok.includes(k));
    if (keywordHit) {
      score += 3;
    } else if (tok.length >= 4 && titleLower.includes(tok)) {
      score += 2;
    } else if (tok.length >= 4 && bodyLower.includes(tok)) {
      score += 1;
    }
  }
  if (preferredSources.includes(chunk.source)) score += 0.5;
  return score;
}

export interface RetrievedChunk extends GroundingChunk {
  score: number;
}

export function retrieveRelevantChunks(
  query: string,
  mode: AssistantMode,
  k: number = 4,
): RetrievedChunk[] {
  const meta = ASSISTANT_MODES.find((m) => m.id === mode) ?? ASSISTANT_MODES[0];
  const preferredSources = meta.groundingKeys;
  const tokens = tokenize(query);

  // Empty / too-short query → return one default chunk per preferred source.
  if (tokens.length === 0) {
    const defaults: RetrievedChunk[] = [];
    for (const src of preferredSources) {
      const first = GROUNDING_CHUNKS.find((c) => c.source === src);
      if (first) defaults.push({ ...first, score: 0 });
    }
    return defaults.slice(0, k);
  }

  const scored = GROUNDING_CHUNKS
    .map((c) => ({ ...c, score: scoreChunk(c, tokens, preferredSources) }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    // Nothing matched → mode-default fallback (one per preferred source).
    const defaults: RetrievedChunk[] = [];
    for (const src of preferredSources) {
      const first = GROUNDING_CHUNKS.find((c) => c.source === src);
      if (first) defaults.push({ ...first, score: 0 });
    }
    return defaults.slice(0, k);
  }

  return scored.slice(0, k);
}

// ---------------------------------------------------------------------------
// Mode instructions + prompt builder
// ---------------------------------------------------------------------------

const MODE_INSTRUCTIONS: Record<AssistantMode, string> = {
  general:
    "You are in GENERAL mode. Help the staff member with whatever they ask, within the rules above.",
  summarize_case: `You are in SUMMARIZE-CASE mode. The staff member will paste raw case notes. Return a markdown summary in EXACTLY these 5 sections, in this order, even if some are empty (write "—" for empty):

1. **Family** — composition, location at last contact, dependents
2. **Need** — what aid type(s) they're asking for, in plain terms
3. **Urgency signals** — anything that suggests time-sensitivity (medical, displacement, children, injuries)
4. **Missing documents** — what the file does NOT yet contain that a verifier would need
5. **Suggested next step** — ONE concrete action, framed as a suggestion not a decision

Do NOT invent details. If something is not in the pasted text, write "not stated".`,
  next_step: `You are in NEXT-STEP mode. The staff member describes a case. Return 3 to 5 possible next actions as a numbered list. For EACH action, write:

- **Action**: one line, concrete, verb-first
- **Why**: one sentence, grounded in the protocol or trust contract above
- **Risk**: one sentence on what could go wrong

End with: "These are suggestions. The next step is a human decision."`,
  explain_policy: `You are in EXPLAIN-POLICY mode. The staff member is asking about RahmaCare policy. Answer ONLY using the grounding context above (/trust, /system, /protocol).

If the question is about something NOT in that grounding, say so explicitly: "This is not in the documented policies I have access to. Check /protocol or ask an admin." Do NOT invent policies.

Always end with the most relevant link: \`/trust\`, \`/system\`, \`/protocol\`, or \`/about\`.`,
  draft_referral: `You are in DRAFT-REFERRAL mode. Draft a SHORT referral note (8–14 lines max) to a verified RahmaCare partner. The note must:

- Open with: "Referral from RahmaCare — for partner review."
- State the case code (use placeholder \`{{CASE_CODE}}\` if the staff member did not give one — they will fill it in).
- State ONLY what the beneficiary consented to share. If consent is unclear, say "consent scope to be confirmed before sending".
- State the specific need being referred (one line).
- State what RahmaCare has already done (one line).
- Close with: "This referral becomes active only after human approval on both sides."

Never include speculative diagnoses, never name third parties not in the conversation, never include national IDs.`,
  structure_notes: `You are in STRUCTURE-NOTES mode. The staff member pastes raw, unstructured notes. Re-emit them in EXACTLY these 4 sections, preserving the original Arabic/English wording where possible:

1. **Facts** — verifiable statements (who, what, where, when)
2. **Observations** — staff member's interpretive notes
3. **What's missing** — gaps that would need to be filled before action
4. **Suggested action** — ONE concrete next step, framed as a suggestion

If a section has no content, write "—". Do NOT add details that are not in the source.`,
};

export interface BuildPromptOptions {
  /** The user's most recent message — used for chunk retrieval. */
  userQuery?: string;
  /** Override default top-K (4). */
  k?: number;
}

export function buildModeSystemPrompt(
  mode: AssistantMode,
  basePrompt: string,
  opts: BuildPromptOptions = {},
): string {
  return buildModeSystemPromptWithRetrieval(mode, basePrompt, opts).prompt;
}

/**
 * Same as buildModeSystemPrompt() but also returns the retrieved chunks so
 * the caller can surface "grounded on" citations to the UI. Keeping the
 * single-string variant for callers that don't care about citations.
 */
export function buildModeSystemPromptWithRetrieval(
  mode: AssistantMode,
  basePrompt: string,
  opts: BuildPromptOptions = {},
): { prompt: string; retrieved: RetrievedChunk[] } {
  const modeInstruction = MODE_INSTRUCTIONS[mode];
  const userQuery = (opts.userQuery ?? "").trim();
  const k = opts.k ?? 4;

  const retrieved = retrieveRelevantChunks(userQuery, mode, k);
  const groundingBlock = retrieved
    .map(
      (c) =>
        `### ${c.title}  [source: /${c.source}  ·  id: ${c.id}]\n\n${c.body}`,
    )
    .join("\n\n");

  const prompt = `${basePrompt}

## Grounding context — selected for this query from RahmaCare's /trust, /system, /protocol

${groundingBlock}

## Mode instruction

${modeInstruction}`;

  return { prompt, retrieved };
}

// ---------------------------------------------------------------------------
// Back-compat: full concatenated grounding strings (kept for any existing
// importer that grabs them directly — e.g. tests, exports, debug pages).
// ---------------------------------------------------------------------------

function joinSource(src: GroundingChunk["source"]): string {
  return GROUNDING_CHUNKS.filter((c) => c.source === src)
    .map((c) => c.body)
    .join("\n\n");
}

export const RAHMACARE_TRUST_GROUNDING = joinSource("trust");
export const RAHMACARE_SYSTEM_GROUNDING = joinSource("system");
export const RAHMACARE_PROTOCOL_GROUNDING = joinSource("protocol");

export type CasePanelKind =
  | "triage"
  | "duplicates"
  | "responder_match"
  | "auditor";

export interface CaseLikeForGrounding {
  needTypes?: string[] | null;
  urgencyLevel?: string | null;
  governorate?: string | null;
  area?: string | null;
  hasPregnancy?: boolean | null;
  hasChronicIllness?: boolean | null;
  status?: string | null;
  fullName?: string | null;
  phone?: string | null;
}

const PANEL_MODE: Record<CasePanelKind, AssistantMode> = {
  triage: "next_step",
  duplicates: "explain_policy",
  responder_match: "next_step",
  auditor: "summarize_case",
};

function buildPanelQuery(panel: CasePanelKind, c: CaseLikeForGrounding): string {
  const needs = (c.needTypes ?? []).join(" ");
  const gov = c.governorate ?? "";
  const area = c.area ?? "";
  const urg = c.urgencyLevel ?? "";
  const status = c.status ?? "";
  const flags = [
    c.hasPregnancy ? "pregnancy حَمل" : "",
    c.hasChronicIllness ? "chronic illness مَرَض مُزمِن" : "",
  ]
    .filter(Boolean)
    .join(" ");
  switch (panel) {
    case "triage":
      return `triage تَصنيف priority أَولَوِيّة ${needs} ${urg} ${gov} ${area} ${flags}`;
    case "duplicates":
      return `duplicate تَكرار identifiers هُوِيّة beneficiary مُستَفيد ${gov} ${area} ${needs}`;
    case "responder_match":
      return `partner شَريك referral إِحالة ${needs} ${gov} ${area} ${urg}`;
    case "auditor":
      return `lifecycle دَورة الحَياة timeline ${status} ${gov} ${area} ${needs}`;
  }
}

export function retrieveChunksForCase(
  panel: CasePanelKind,
  c: CaseLikeForGrounding,
  k: number = 4,
): RetrievedChunk[] {
  const mode = PANEL_MODE[panel];
  const query = buildPanelQuery(panel, c);
  return retrieveRelevantChunks(query, mode, k);
}
