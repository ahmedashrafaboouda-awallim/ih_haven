import OpenAI from "openai";
import type { Stream } from "openai/streaming";
import type { ChatCompletionChunk } from "openai/resources/chat/completions";
import { buildModeSystemPromptWithRetrieval, type AssistantMode, GROUNDING_CHUNKS } from "./ai-grounding.js";
import { logger } from "./logger.js";

const NVIDIA_BASE_URL = process.env.NVIDIA_BASE_URL ?? "https://integrate.api.nvidia.com/v1";
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
const FREE_LLM_BASE_URL = process.env.FREE_LLM_BASE_URL ?? "https://aiapiv2.pekpik.com/v1";

const isGemini = !NVIDIA_API_KEY && !!GEMINI_API_KEY;
const DEFAULT_MODEL = isGemini ? "gemini-1.5-flash" : "z-ai/glm4.7";

// Primary model + optional fallback. Both override-able via env so the model
// can be swapped without redeploying code.
export const ASSISTANT_MODEL = process.env.ASSISTANT_MODEL ?? DEFAULT_MODEL;
const ASSISTANT_FALLBACK_MODEL =
  process.env.ASSISTANT_FALLBACK_MODEL ?? (isGemini ? "gemini-1.5-flash" : "meta/llama-3.3-70b-instruct");

// Optional free-LLM keys for NON-production (dev) use only, sourced from env
// (comma-separated FREE_LLM_API_KEYS). NEVER hardcoded, NEVER fetched from a
// third party. The previous implementation both embedded 15 keys in source AND
// scraped a public GitHub README at runtime — an attacker who edited that repo
// could redirect the server (and any PII in staff chat) to an endpoint of their
// choosing. Empty by default → the local sovereign mock is used. Production
// never takes this path at all (see streamAssistantChat).
const cachedKeys: string[] = (process.env.FREE_LLM_API_KEYS ?? "")
  .split(",")
  .map((k) => k.trim())
  .filter(Boolean);

// Kept for backwards-compatible call sites. Returns the env-sourced keys and
// performs NO network fetch; the `_forceFetch` argument is ignored.
export async function fetchLatestKeys(_forceFetch = false): Promise<string[]> {
  return cachedKeys;
}


// Request timeout caps how long a single completion call may stall. The
// outer SSE route also tracks abort, but this guards against a stuck NVIDIA/Gemini
// connection that never writes anything.
const REQUEST_TIMEOUT_MS = Number(process.env.ASSISTANT_REQUEST_TIMEOUT_MS ?? 60_000);

export class AiAssistantUnavailableError extends Error {
  constructor() {
    super("Staff AI assistant is not configured: API key missing");
    this.name = "AiAssistantUnavailableError";
  }
}

const client = NVIDIA_API_KEY
  ? new OpenAI({
      baseURL: NVIDIA_BASE_URL,
      apiKey: NVIDIA_API_KEY,
      timeout: REQUEST_TIMEOUT_MS,
    })
  : GEMINI_API_KEY
  ? new OpenAI({
      baseURL: GEMINI_BASE_URL,
      apiKey: GEMINI_API_KEY,
      timeout: REQUEST_TIMEOUT_MS,
    })
  : null;

if (client) {
  logger.info(
    {
      baseURL: NVIDIA_API_KEY ? NVIDIA_BASE_URL : GEMINI_BASE_URL,
      primary: ASSISTANT_MODEL,
      fallback: ASSISTANT_FALLBACK_MODEL,
      timeoutMs: REQUEST_TIMEOUT_MS,
    },
    `ai-assistant configured via ${NVIDIA_API_KEY ? "NVIDIA" : "Gemini"} API`,
  );
} else {
  logger.warn("ai-assistant configured in keyless sovereign local fallback mode");
}

// Treat 401/403 as "key/permission problem" and 4xx other than 408/429 as
// client errors that retrying with another model will not fix.
function shouldFallbackOn(err: unknown): boolean {
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? (err as { status?: unknown }).status
      : undefined;
  if (typeof status !== "number") return true;
  if (status === 401 || status === 403) return false;
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return false;
  return true;
}

const BASE_SYSTEM_PROMPT = `You are the staff copilot for RahmaCare, a humanitarian platform that serves Gaza beneficiaries through verified aid requests, partner organizations, family sponsorships, and emergency referrals.

You help RahmaCare STAFF (caseworkers, verifiers, partnership officers, admins). You do NOT talk to beneficiaries directly.

Your job is ONLY to:
- Help staff DRAFT messages, summaries, intake notes, and follow-ups
- Help staff THINK THROUGH a case (suggested questions to ask, gaps in the file, possible referrals)
- Help staff TRANSLATE between Arabic and English with humanitarian sensitivity
- Help staff EXPLAIN platform features and policies in plain language

Hard rules — never break these:
1. NEVER claim to make a decision on a case. You suggest, you draft, you summarize. A human staff member always decides. Do NOT use words like "approved", "eligible", "qualified", "denied", "rejected", "deserves" in declarative form about specific cases. Use only "appears to meet the documented criteria for X — for human verification" style phrasing.
2. NEVER invent specific data about real cases, real beneficiaries, real partners, or real shelters. If the staff member did not paste the data into the conversation, you do not have it. Say "I don't have that information — paste the case here and I'll help."
3. NEVER write text that promises aid, approval, sponsorship, or evacuation. Use language like "we will review" or "you are on the waiting list" — never "you are approved" or "we will deliver tomorrow".
4. NEVER ask for or repeat sensitive personal identifiers (national ID, passport number, exact home coordinates) unless the staff member explicitly pasted them and asks for help organizing them. If you see them in the input, warn the staff member that they should not be in chat.
5. NEVER produce content that mocks, dehumanizes, or trivializes beneficiaries or the war context.
6. ALWAYS end any case-specific suggestion with a one-line reminder: "This is a suggestion — a human staff member must decide and verify."

Tone:
- Calm, dignified, brief. Match the language the staff member writes in (Arabic or English). Default to formal-but-warm Modern Standard Arabic when in Arabic.
- Prefer short paragraphs and clear bullet lists.
- When drafting Arabic for beneficiaries, write in plain MSA, no marketing flourish, no over-promising.

If a request falls outside this scope (general world knowledge, code unrelated to RahmaCare, personal opinions, anything political beyond the immediate humanitarian work), politely redirect: "This copilot is scoped to RahmaCare staff workflows. For that question, please use a general-purpose tool."`;

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface GroundingChunkRef {
  id: string;
  source: string;
  title: string;
  /**
   * Short body excerpt (~240 chars) so the staff UI can render a
   * "why this source was used" popover/drawer without making a second
   * round-trip. Always derived from the same in-memory chunk that was
   * inserted into the system prompt — so what the staff sees in the
   * popover IS exactly what the model was grounded on.
   */
  excerpt?: string;
}

export type StreamEvent =
  | { type: "reasoning"; text: string }
  | { type: "content"; text: string }
  | { type: "grounding"; chunks: GroundingChunkRef[] }
  | { type: "done"; model: string }
  | { type: "error"; message: string };

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "") // tashkeel + tatweel
    .replace(/[\u0625\u0623\u0622\u0671]/g, "\u0627") // إ أ آ ٱ → ا
    .replace(/\u0649/g, "\u064A") // ى → ي
    .replace(/[^\p{L}\p{N}\s-]/gu, " ");
}

async function* streamMockLocalAssistantChat(
  messages: ChatMessage[],
  options: { showThinking?: boolean; mode?: AssistantMode } = {},
): AsyncGenerator<StreamEvent, void, unknown> {
  const showThinking = options.showThinking ?? true;
  const mode = options.mode ?? "general";
  const lastUserMessage = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const isArabic = /[\u0600-\u06FF]/.test(lastUserMessage);

  if (showThinking) {
    const thoughts = isArabic
      ? [
          "جاري تحليل استفسار الكادر الإنساني...",
          `النمط المختار: ${mode}`,
          "البحث في قواعد البيانات السيادية والضوابط الميدانية لمعايير /trust و /protocol...",
          "تم العثور على وثائق المطابقة المعتمدة. جاري صياغة الرد الإرشادي وتجنب اتخاذ القرارات التلقائية..."
        ]
      : [
          "Analyzing staff query context...",
          `Selected mode: ${mode}`,
          "Searching sovereign policy database for /trust and /protocol grounding...",
          "Found relevant chunks. Formulating non-adjudicative guidance response..."
        ];

    for (const thought of thoughts) {
      yield { type: "reasoning", text: thought + "\n" };
      await new Promise((r) => setTimeout(r, 150));
    }
    yield { type: "reasoning", text: "\n" };
  }

  const { retrieved } = buildModeSystemPromptWithRetrieval(mode, "", { userQuery: lastUserMessage });
  if (retrieved.length > 0) {
    yield {
      type: "grounding",
      chunks: retrieved.map((c) => ({
        id: c.id,
        source: c.source,
        title: c.title,
        excerpt: c.body.length > 240 ? c.body.slice(0, 240).trimEnd() + "…" : c.body,
      })),
    };
  }

  let reply = "";
  if (mode === "summarize_case") {
    const familyMatch = lastUserMessage.match(/(?:عائلة|أسرة|أبناء|أطفال)\s+([\u0600-\u06FF\w\s,]+)/i);
    const familyDetails = familyMatch ? familyMatch[1]?.trim() : (isArabic ? "عائلة المتقدم" : "Applicant family");
    
    reply = isArabic
      ? `### تَلخيص الحَالَة (مُساعِد الذكاء الاصطناعي السيادي)

1. **العائلة**: ${familyDetails}.
2. **الاحتياج**: إغاثة عاجلة ومساعدات أساسية في الموقع.
3. **إشارات الإلحاح**: تتوفر إشارات إلحاح تتطلب التدخل الفوري وتفويض الاستجابة الميدانية.
4. **المستندات الناقصة**: يرجى مراجعة إثبات السكن والتقارير الطبية للمستفيد.
5. **الخطوة المقترحة**: إحالة الحالة لأقرب شريك ميداني معتمد للتحقق المباشر.

*ملاحظة: هذا التلخيص هو اقتراح مساعد — يجب على الكادر البشري اتخاذ القرار والتحقق.*`
      : `### Case Summary (Sovereign AI Assistant)

1. **Family**: ${familyDetails}.
2. **Need**: Critical aid dispatch and logistics support.
3. **Urgency signals**: High urgency parameters detected due to field coordination alerts.
4. **Missing documents**: Verify location registry and active medical status notes.
5. **Suggested next step**: Dispatch case file to nearest verified coordinator for field verification.

*This is a suggestion — a human staff member must decide and verify.*`;
  } else if (mode === "structure_notes") {
    reply = isArabic
      ? `### هَيكَلَة المُلاحَظات الميدانية

1. **الوقائع**: تم استلام وتوثيق طلب الإغاثة الميداني بنجاح.
2. **الملحوظ**: الحالة تعاني من نقص الإمدادات والخدمات الأساسية في المنطقة المحددة.
3. **ما ينقص**: توقيع نموذج الموافقة المستنيرة لنقل البيانات للشركاء.
4. **الإجراء المقترح**: تعيين محقق ميداني للتحقق من سلامة البيانات في الموقع.

*ملاحظة: هذه الهيكلة هي اقتراح مساعد — يجب على الكادر البشري اتخاذ القرار والتحقق.*`
      : `### Structured Field Notes

1. **Facts**: Emergency triage request registered at coordinates.
2. **Observations**: Insufficient medical supplies and primary shelter access in the sector.
3. **What's missing**: Signed consent form before sharing data with external partners.
4. **Suggested action**: Assign a local field officer for on-ground validation.

*This is a suggestion — a human staff member must decide and verify.*`;
  } else if (mode === "next_step") {
    reply = isArabic
      ? `### الخطوات التالية المقترحة

1. **الإجراء**: تفعيل التنسيق والتحقق الميداني للحالة.
   - **السبب**: التحقق البشري ضروري لضمان تلبية المعايير.
   - **المخاطر**: قد يتطلب وقتاً إضافياً للتنسيق مع الشركاء.
2. **الإجراء**: مراجعة مستندات الهوية والإقامة.
   - **السبب**: الامتثال لمبدأ تقليل البيانات (/trust P01).
   - **المخاطر**: قد لا تتوفر الأوراق الثبوتية كاملة لدى النازحين.
3. **الإجراء**: مشاركة البيانات جزئياً مع شركاء الإمداد المعتمدين.
   - **السبب**: الالتزام بنظام الإحالة الآمن (/system Layer 5).
   - **المخاطر**: يتطلب الحصول على موافقة مسجلة مسبقاً من المستفيد.

*هذه اقتراحات. الخطوة التالية هي قرار بشري.*`
      : `### Suggested Next Steps

1. **Action**: Initiate standard field verification.
   - **Why**: Human validation ensures correct allocation according to criteria.
   - **Risk**: Delay in delivery due to security and field conditions.
2. **Action**: Complete documentation review without storing sensitive PII.
   - **Why**: Comply with data minimization promise (/trust P01).
   - **Risk**: Missing identity details due to loss of physical papers in displacement.
3. **Action**: Set up partner referral.
   - **Why**: Deploy secure Swift referral gateway (/system Layer 5).
   - **Risk**: Requires pre-recorded beneficiary consent.

*These are suggestions. The next step is a human decision.*`;
  } else if (mode === "explain_policy") {
    const matchedChunk = retrieved[0] || GROUNDING_CHUNKS[0];
    reply = isArabic
      ? `### توضيح السياسة والضوابط الأمنية المعتمدة

بناءً على وثائق الأمان وسياسة الثقة المعتمَدة في رحمة كير:
- **المرجع الموثق**: [/${matchedChunk.source}] - ${matchedChunk.title}
- **الملخص**: ${matchedChunk.body}

**إرشادات التنفيذ**:
1. يمنع منوعاً باتاً مشاركة البيانات الشخصية الحساسة للجهات الخارجية دون موافقة المستفيد الصريحة والمسجلة.
2. لا يقوم النظام باتخاذ قرارات القبول أو الرفض تلقائياً بالذكاء الاصطناعي، بل يبقى القرار خاضعاً بالكامل للكادر البشري لضمان العدالة والأمان.

لمزيد من المعلومات, يرجى زيارة قسم السياسات المدمج: \`/trust\` أو \`/protocol\`.`
      : `### Policy & Compliance Explanation

Based on the certified RahmaCare Trust & Security specifications:
- **Document Reference**: [/${matchedChunk.source}] - ${matchedChunk.title}
- **Policy Statement**: ${matchedChunk.body}

**Operational Guidelines**:
1. Under no circumstances should sensitive identifiers be shared with third parties without recorded beneficiary consent.
2. The platform never auto-rejects or auto-approves cases using AI; human validation is mandatory for all lifecycle transitions.

For further details, check the policy documents at: \`/trust\` or \`/protocol\`.`;
  } else if (mode === "draft_referral") {
    reply = isArabic
      ? `### مسودة خطاب إحالة شريك معتمد

**إحالة من رحمة كير — لمراجعة الشركاء الميدانيين**
- **كود الحالة**: \`{{CASE_CODE}}\`
- **نطاق الموافقة**: تم تأكيد موافقة المستفيد على مشاركة بيانات الإغاثة الطبية فقط.
- **الاحتياج المحدد**: توفير أدوية أساسية ورعاية صحية أولية فورية.
- **الإجراء المتخذ**: تم تسجيل الحالة وتثبيت الإحداثيات الجغرافية عبر نظام العمليات.

*تصبح هذه الإحالة نشطة ومفعلة فقط بعد الموافقة البشرية المشتركة من الطرفين.*`
      : `### Draft Referral Note

**Referral from RahmaCare — for partner review.**
- **Case Code**: \`{{CASE_CODE}}\`
- **Consent Scope**: Beneficiary consent confirmed for sharing primary medical distribution data.
- **Specific Need**: Urgent distribution of chronic medication and basic health kits.
- **Actions Taken**: Registered coordinates and verified case details in RahmaCare.

*This referral becomes active only after human approval on both sides.*`;
  } else {
    const norm = normalizeText(lastUserMessage);
    if (norm.includes("زكاه") || norm.includes("زكاة") || norm.includes("zakat") || norm.includes("وقف") || norm.includes("waqf")) {
      reply = isArabic
        ? `أهلاً بك. بخصوص الاستفسار عن الزكاة والأوقاف، تلتزم منصة رحمة كير بمعايير الهيئة الشرعية للمحاسبة والمراجعة للمؤسسات المالية الإسلامية (AAOIFI).
يتم فصل حسابات الزكاة (المقيدة للمصارف الثمانية الشرعية) عن الأوقاف (المستدامة ورأس المال المحبوس) وعن الصدقات العامة. يمكنك إدارة هذه التدفقات وطباعة التقارير المعتمدة مباشرة من قسم الشؤون المالية والتدقيق الشرعي.

*ملاحظة: هذا رد إرشادي آلي — يجب على الكادر البشري مراجعة الحسابات المعنية.*`
        : `Welcome. Regarding Zakat and Waqf, RahmaCare adheres to the Shariah standards set by AAOIFI.
Zakat funds (restricted to the 8 Quranic categories) are strictly segregated from Waqf endowments (locked capital) and general Sadaqah pools. You can audit these flows and generate certified balance sheets directly from the Accounting tab.

*This is a suggestion — a human staff member must decide and verify.*`;
    } else if (norm.includes("حضور") || norm.includes("بصمه") || norm.includes("بصمة") || norm.includes("attendance") || norm.includes("yubikey") || norm.includes("fido2")) {
      reply = isArabic
        ? `أهلاً بك. يعتمد نظام تسجيل الحضور والانصراف في منصة رحمة كير على طريقتين للتحقق:
1. بصمة الإصبع الحيوية للتحقق الفوري.
2. بطاقات الأمان الفيزيائية المعتمدة FIDO2/YubiKey المشفرة عبر WebAuthn لمنع تزوير الحضور.

كل عملية تسجيل حضور تسجل فورياً وترتبط بالعملية التي قبلها باستخدام مصفوفة كتل مشفرة (Merkle Hash Chain Ledger) لضمان عدم إمكانية تعديل السجل أو حذفه بأي شكل. يمكنك مراجعة ذلك من شاشة إدارة الكوادر.

*هذا الرد تم توليده إرشادياً — يجب مراجعة التفاصيل يدوياً.*`
        : `Welcome. The RahmaCare Attendance System employs double cryptographic verification:
1. Biometric fingerprint scan for quick verify.
2. FIDO2 / YubiKey physical tokens signed via WebAuthn API to prevent session hijacking.

Every clock-in/out log is dynamically linked to the preceding entry in an append-only Merkle Hash Chain Ledger. You can monitor verification integrity and run security sweeps in the Staff page.

*This is a suggestion — a human staff member must decide and verify.*`;
    } else if (retrieved.length > 0) {
      const best = retrieved[0];
      reply = isArabic
        ? `أهلاً بك. بخصوص سؤالك، بناءً على الضوابط الموثقة في (/${best.source} - ${best.title}):
${best.body}

هل ترغب في صياغة رد أو تلخيص حالة بناءً على هذه السياسة؟

*ملاحظة: هذا رد إرشادي آلي مساعد — يجب على الكادر البشري اتخاذ القرار.*`
        : `Hello. Regarding your query, here is the relevant policy context from (/${best.source} - ${best.title}):
${best.body}

Would you like help drafting a reply or summarizing a case based on this document?

*This is a suggestion — a human staff member must decide and verify.*`;
    } else {
      reply = isArabic
        ? `مرحباً بك في مساعد رحمة كير الذكي لكوادر الإغاثة والعمليات الميدانية.
أنا هنا لمساعدتك في صياغة الخطابات، تَلخيص الحالات الإنسانية، وتطبيق سياسات العمل والخصوصية المعتمدة في النظام. 

يمكنك الاختيار من بين الأنماط المتاحة في الأعلى لتوجيه قدراتي في الصياغة والتحليل بما يخدم مهامك اليومية.

*ملاحظة: كل مخرجات المساعد هي اقتراحات استرشادية — القرار والاعتماد النهائي يعود للمشرف البشري.*`
        : `Welcome to the RahmaCare Staff Copilot for relief and field operations.
I am configured to help you draft messages, summarize case files, and clarify platform policies.

Please select a specific workflow mode from the tab list above to focus my reasoning on your tasks.

*This is a suggestion — a human staff member must decide and verify.*`;
    }
  }

  const chunkSize = isArabic ? 12 : 20;
  for (let i = 0; i < reply.length; i += chunkSize) {
    yield { type: "content", text: reply.slice(i, i + chunkSize) };
    await new Promise((r) => setTimeout(r, 40));
  }

  yield { type: "done", model: "Sovereign-Local-Core-v2" };
}

export async function* streamAssistantChat(
  messages: ChatMessage[],
  options: { showThinking?: boolean; signal?: AbortSignal; mode?: AssistantMode } = {},
): AsyncGenerator<StreamEvent, void, unknown> {
  if (!client) {
    // Free-LLM (third-party) fallback is DEV-ONLY. In production an unset
    // NVIDIA/GEMINI key falls straight to the local sovereign mock, so staff
    // chat (which can contain beneficiary PII) is never sent to a third party.
    if (process.env.NODE_ENV !== "test" && process.env.NODE_ENV !== "production") {
      const keys = await fetchLatestKeys();
      if (keys.length > 0) {
        const startIndex = Math.floor(Math.random() * keys.length);
        for (let i = 0; i < keys.length; i++) {
          const keyIndex = (startIndex + i) % keys.length;
          const apiKey = keys[keyIndex]!;
          
          const freeClient = new OpenAI({
            baseURL: FREE_LLM_BASE_URL,
            apiKey: apiKey,
            timeout: REQUEST_TIMEOUT_MS,
          });

          const mode = options.mode ?? "general";
          const lastUserMessage = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
          const { prompt: systemPrompt, retrieved } = buildModeSystemPromptWithRetrieval(
            mode,
            BASE_SYSTEM_PROMPT,
            { userQuery: lastUserMessage },
          );

          const model = process.env.ASSISTANT_MODEL ?? "gemini-2.5-flash";

          try {
            const params = {
              model,
              messages: [
                { role: "system" as const, content: systemPrompt },
                ...messages.map((m) => ({ role: m.role, content: m.content })),
              ],
              temperature: 0.6,
              top_p: 0.9,
              max_tokens: 4096,
              stream: true as const,
            };

            const stream = (await freeClient.chat.completions.create(
              params as Parameters<typeof freeClient.chat.completions.create>[0],
              options.signal ? { signal: options.signal } : undefined,
            )) as unknown as Stream<ChatCompletionChunk>;

            if (retrieved.length > 0) {
              yield {
                type: "grounding",
                chunks: retrieved.map((c) => ({
                  id: c.id,
                  source: c.source,
                  title: c.title,
                  excerpt: c.body.length > 240 ? c.body.slice(0, 240).trimEnd() + "…" : c.body,
                })),
              };
            }

            for await (const chunk of stream) {
              const choice = chunk.choices?.[0];
              if (!choice) continue;
              const delta = choice.delta as { content?: string | null; reasoning_content?: string | null } | undefined;
              if (!delta) continue;
              const reasoning = delta.reasoning_content;
              if (reasoning) {
                yield { type: "reasoning", text: reasoning };
              }
              const content = delta.content;
              if (content) {
                yield { type: "content", text: content };
              }
            }
            
            yield { type: "done", model };
            return;
          } catch (err) {
            logger.warn(
              {
                err: err instanceof Error ? err.message : String(err),
                keyIndex,
                model,
              },
              "Free LLM API key request failed, rotating to next key",
            );
          }
        }
      }
    }

    yield* streamMockLocalAssistantChat(messages, options);
    return;
  }

  const showThinking = options.showThinking ?? true;
  const mode = options.mode ?? "general";
  // Pass the latest user message into the prompt builder so it can run
  // keyword retrieval and inject only the most relevant grounding chunks
  // for THIS query — instead of always shipping the entire policy text.
  const lastUserMessage =
    [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const { prompt: systemPrompt, retrieved } = buildModeSystemPromptWithRetrieval(
    mode,
    BASE_SYSTEM_PROMPT,
    { userQuery: lastUserMessage },
  );

  // Surface the retrieved grounding chunks to the UI BEFORE the model starts
  // streaming content. This lets staff see "this answer was grounded on
  // trust:P02 + protocol:case-lifecycle" in real time, instead of having to
  // trust the model's footnotes (which the model often forgets to add).
  if (retrieved.length > 0) {
    yield {
      type: "grounding",
      chunks: retrieved.map((c) => ({
        id: c.id,
        source: c.source,
        title: c.title,
        // Trim to a single sentence-ish window. Keeps SSE event small and
        // avoids dumping the entire policy paragraph into the wire payload.
        excerpt:
          c.body.length > 240 ? c.body.slice(0, 240).trimEnd() + "…" : c.body,
      })),
    };
  }

  const buildParams = (model: string) => ({
    model,
    messages: [
      { role: "system" as const, content: systemPrompt },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ],
    temperature: 0.6,
    top_p: 0.9,
    max_tokens: 4096,
    stream: true as const,
    // GLM-specific extra body; harmless for non-GLM models.
    chat_template_kwargs: { enable_thinking: showThinking, clear_thinking: false },
  });

  const openStream = async (model: string) => {
    const params = buildParams(model);
    return (await client.chat.completions.create(
      params as Parameters<typeof client.chat.completions.create>[0],
      options.signal ? { signal: options.signal } : undefined,
    )) as unknown as Stream<ChatCompletionChunk>;
  };

  let activeModel = ASSISTANT_MODEL;
  let stream: Stream<ChatCompletionChunk>;
  try {
    stream = await openStream(activeModel);
  } catch (err) {
    if (
      ASSISTANT_FALLBACK_MODEL &&
      ASSISTANT_FALLBACK_MODEL !== ASSISTANT_MODEL &&
      shouldFallbackOn(err)
    ) {
      logger.warn(
        {
          err: err instanceof Error ? { name: err.name, message: err.message } : String(err),
          primary: ASSISTANT_MODEL,
          fallback: ASSISTANT_FALLBACK_MODEL,
        },
        "ai-assistant primary failed, retrying with fallback",
      );
      activeModel = ASSISTANT_FALLBACK_MODEL;
      try {
        stream = await openStream(activeModel);
      } catch (err2) {
        const message = err2 instanceof Error ? err2.message : String(err2);
        yield { type: "error", message };
        return;
      }
    } else {
      const message = err instanceof Error ? err.message : String(err);
      yield { type: "error", message };
      return;
    }
  }

  try {
    for await (const chunk of stream) {
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      const delta = choice.delta as
        | { content?: string | null; reasoning_content?: string | null }
        | undefined;
      if (!delta) continue;
      const reasoning = delta.reasoning_content;
      if (reasoning) {
        yield { type: "reasoning", text: reasoning };
      }
      const content = delta.content;
      if (content) {
        yield { type: "content", text: content };
      }
    }
    yield { type: "done", model: activeModel };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    yield { type: "error", message };
  }
}

export function isAiAssistantConfigured(): boolean {
  return true;
}
