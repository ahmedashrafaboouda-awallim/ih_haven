import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import { useGetMe } from "@workspace/api-client-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import HonestyBadge from "@/components/HonestyBadge";
import AiGroundingChips, { type GroundingRef } from "@/components/AiGroundingChips";
import AiGroundingQualityBadge from "@/components/AiGroundingQualityBadge";
import ModeStarterChips from "@/components/ModeStarterChips";
import {
  Sparkles,
  SendHorizonal,
  Trash2,
  Brain,
  Loader2,
  AlertTriangle,
  Copy,
  Check,
  ThumbsUp,
  ShieldAlert,
  HelpCircle,
  Flag,
  ShieldCheck,
} from "lucide-react";

const MAX_INPUT_LEN = 6000;
const MAX_FEEDBACK_COMMENT = 500;

const STAFF_ROLES = new Set([
  "super_admin",
  "org_admin",
  "field_officer",
  "verifier",
  "volunteer_coordinator",
  "auditor",
]);

type AssistantMode =
  | "general"
  | "summarize_case"
  | "next_step"
  | "explain_policy"
  | "draft_referral"
  | "structure_notes";

type FeedbackRating = "helpful" | "not_grounded" | "unsafe" | "escalate";

interface ModeMeta {
  id: AssistantMode;
  labelAr: string;
  labelEn: string;
  helperAr: string;
  helperEn: string;
  placeholderAr: string;
  placeholderEn: string;
}

// Kept aligned with `ASSISTANT_MODES` in artifacts/api-server/src/lib/ai-grounding.ts.
const MODES: ModeMeta[] = [
  {
    id: "general",
    labelAr: "عامّ",
    labelEn: "General",
    helperAr: "اِسأَل أَيّ شَيء عَن سَير العَمَل أَو اُطلُب صياغة نَصّ.",
    helperEn: "Ask anything about workflow, or request drafting help.",
    placeholderAr: "اِكتُب رِسالَتَك… (Enter لِلإِرسال، Shift+Enter لِسَطر جَديد)",
    placeholderEn: "Type your message… (Enter to send, Shift+Enter for newline)",
  },
  {
    id: "summarize_case",
    labelAr: "لَخِّص حالة",
    labelEn: "Summarize case",
    helperAr: "أَلصِق نَصّ الحالة — سَتَخرُج خَمس نِقاط مُهَيكَلة.",
    helperEn: "Paste the case text — output is a structured 5-bullet summary.",
    placeholderAr: "أَلصِق نَصّ الحالة هُنا (مُلاحَظات، رَسائِل، تَفاصيل)…",
    placeholderEn: "Paste the case text here (notes, messages, details)…",
  },
  {
    id: "next_step",
    labelAr: "الخُطوة التالية",
    labelEn: "Next step",
    helperAr: "أَلصِق الحالة — سَتَحصُل على ٣ خُطوات مُقتَرَحة لِلطاقِم البَشَريّ.",
    helperEn: "Paste the case — you get 3 suggested staff actions for human review.",
    placeholderAr: "أَلصِق ما لَدَيك عَن الحالة وَأَين تَوَقَّفت…",
    placeholderEn: "Paste what you have about the case and where you stopped…",
  },
  {
    id: "explain_policy",
    labelAr: "اِشرَح سياسة",
    labelEn: "Explain policy",
    helperAr: "اِسأَل عَن قاعِدة /trust أَو /protocol بِلُغة بَسيطة لِلمُتَطَوِّع أَو المُتَقَدِّم.",
    helperEn: "Ask about a /trust or /protocol rule in plain language.",
    placeholderAr: "ما السياسة الّتي تُريد شَرحَها؟ (مَثَلًا: لِماذا لا نُؤَكِّد القَبول؟)",
    placeholderEn: "Which policy do you want explained? (e.g., why no approval guarantees?)",
  },
  {
    id: "draft_referral",
    labelAr: "صُغ إِحالة",
    labelEn: "Draft referral",
    helperAr: "أَلصِق وَصف الحاجة — سَتَخرُج رِسالة إِحالة هادِئة بِدون وَعد بِنَتيجة.",
    helperEn: "Paste the need — output is a calm referral message with no promises.",
    placeholderAr: "صِف الحاجة وَالجِهة المُستَهدَفة (طِبّيّة، مَأوى، إِخلاء…)",
    placeholderEn: "Describe the need and the target service (medical, shelter, evac…)",
  },
  {
    id: "structure_notes",
    labelAr: "هَيكِل المُلاحَظات",
    labelEn: "Structure notes",
    helperAr: "أَلصِق مُلاحَظاتك المُبَعثَرة — سَتَخرُج بُنية مُنَظَّمة لِلمَلَفّ.",
    helperEn: "Paste raw notes — output is an organized case-file structure.",
    placeholderAr: "أَلصِق المُلاحَظات الخام كَما كَتَبتها…",
    placeholderEn: "Paste your raw notes as-is…",
  },
];

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  pending?: boolean;
  error?: string;
  mode?: AssistantMode; // mode active when this message was generated
  promptText?: string; // for assistant messages: the user prompt that produced it
  feedback?: { rating: FeedbackRating; comment?: string; submitted: boolean };
  /**
   * The grounding chunks the server used to answer this message.
   * Surfaced to the UI as small "trust:P02" chips so staff can
   * audit where the answer came from instead of trusting the
   * model to footnote correctly.
   */
  grounding?: GroundingRef[];
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

export default function AiAssistant() {
  const { isRtl } = useLanguage();
  const { data: me, isLoading: meLoading } = useGetMe();

  // Conversation kept in-memory only. Cleared on refresh / navigation.
  // Honors the /trust P01 data-minimization promise: nothing the staff
  // member pastes here is persisted to disk, the server, or any storage.
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [showThinking, setShowThinking] = useState(true);
  const [mode, setMode] = useState<AssistantMode>("general");
  const [serviceStatus, setServiceStatus] = useState<
    { configured: boolean; model?: string } | null
  >(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackOpenId, setFeedbackOpenId] = useState<string | null>(null);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [pendingRating, setPendingRating] = useState<FeedbackRating | null>(null);
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const role = me?.role ?? "";
  const isStaff = STAFF_ROLES.has(role);

  const t = (ar: string, en: string) => (isRtl ? ar : en);
  const currentMode = useMemo(() => MODES.find((m) => m.id === mode) ?? MODES[0], [mode]);

  // Probe configuration once authed.
  useEffect(() => {
    if (!isStaff) return;
    let cancelled = false;
    (async () => {
      try {
        const token = localStorage.getItem("rahma_token");
        const r = await fetch(`${API_BASE}/ai-assistant/status`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!r.ok) {
          if (!cancelled) setStatusError(`HTTP ${r.status}`);
          return;
        }
        const j = await r.json();
        if (!cancelled) setServiceStatus(j);
      } catch (e) {
        if (!cancelled) setStatusError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isStaff]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  function clearConversation() {
    if (streaming) abortRef.current?.abort();
    setMessages([]);
    setFeedbackOpenId(null);
    setFeedbackComment("");
    setPendingRating(null);
    setFeedbackError(null);
  }

  function stopStreaming() {
    abortRef.current?.abort();
  }

  async function sendMessage(prompt: string) {
    const text = prompt.trim();
    if (!text || streaming) return;
    if (text.length > MAX_INPUT_LEN) return;

    const userMsg: UiMessage = { id: newId(), role: "user", content: text };
    const assistantMsg: UiMessage = {
      id: newId(),
      role: "assistant",
      content: "",
      reasoning: "",
      pending: true,
      mode,
      promptText: text,
    };
    const baseMessages = [...messages, userMsg];
    setMessages([...baseMessages, assistantMsg]);
    setInput("");
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const token = localStorage.getItem("rahma_token");

    try {
      const res = await fetch(`${API_BASE}/ai-assistant/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          messages: baseMessages.map((m) => ({ role: m.role, content: m.content })),
          showThinking,
          mode,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const code = errBody?.code ?? "";
        const errorMessage =
          code === "ai_assistant_unconfigured"
            ? t(
                "المُساعِد غَير مُفَعَّل بَعد. يَجِب على مَسؤول النِظام إِضافة المِفتاح السِرّيّ NVIDIA_API_KEY في إِعدادات Replit.",
                "The assistant is not enabled yet. An admin must add NVIDIA_API_KEY to Replit secrets.",
              )
            : (errBody?.message ?? `HTTP ${res.status}`);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsg.id ? { ...m, pending: false, error: errorMessage } : m,
          ),
        );
        if (code === "ai_assistant_unconfigured") {
          setServiceStatus({ configured: false });
        }
        setStreaming(false);
        return;
      }

      if (!res.body) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsg.id
              ? { ...m, pending: false, error: t("لا اِستِجابة مِن الخادِم", "No response body") }
              : m,
          ),
        );
        setStreaming(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let acc = { content: "", reasoning: "" };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const evt of events) {
          const line = evt.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          const payload = line.slice(6).trim();
          if (!payload) continue;
          let parsed: {
            type: string;
            text?: string;
            message?: string;
            chunks?: GroundingRef[];
          };
          try {
            parsed = JSON.parse(payload);
          } catch {
            continue;
          }
          if (parsed.type === "content" && parsed.text) {
            acc = { ...acc, content: acc.content + parsed.text };
          } else if (parsed.type === "reasoning" && parsed.text) {
            acc = { ...acc, reasoning: acc.reasoning + parsed.text };
          } else if (parsed.type === "grounding" && Array.isArray(parsed.chunks)) {
            // Server emits grounding ONCE before the model starts streaming.
            // Stamp it on the assistant message so the chips render under
            // the bubble — even if the user aborts mid-stream.
            const chunks = parsed.chunks;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsg.id ? { ...m, grounding: chunks } : m,
              ),
            );
            continue;
          } else if (parsed.type === "error") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsg.id
                  ? {
                      ...m,
                      pending: false,
                      error:
                        parsed.message ?? t("حَدَث خَطَأ في البَثّ", "Stream error"),
                      content: acc.content,
                      reasoning: acc.reasoning,
                    }
                  : m,
              ),
            );
            setStreaming(false);
            return;
          } else if (parsed.type === "done") {
            // handled after loop
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsg.id
                ? { ...m, content: acc.content, reasoning: acc.reasoning }
                : m,
            ),
          );
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id
            ? { ...m, pending: false, content: acc.content, reasoning: acc.reasoning }
            : m,
        ),
      );
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsg.id
              ? {
                  ...m,
                  pending: false,
                  error: m.content ? undefined : t("تَمَّ إِيقاف البَثّ", "Stream stopped"),
                }
              : m,
          ),
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsg.id
              ? {
                  ...m,
                  pending: false,
                  error: err instanceof Error ? err.message : String(err),
                }
              : m,
          ),
        );
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    void sendMessage(input);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!streaming && input.trim()) void sendMessage(input);
    }
  }

  async function copyMessage(id: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore
    }
  }

  function openFeedback(messageId: string, rating: FeedbackRating) {
    setFeedbackOpenId(messageId);
    setPendingRating(rating);
    setFeedbackComment("");
    setFeedbackError(null);
  }

  function closeFeedback() {
    setFeedbackOpenId(null);
    setPendingRating(null);
    setFeedbackComment("");
    setFeedbackError(null);
  }

  async function submitFeedback() {
    if (!feedbackOpenId || !pendingRating) return;
    const target = messages.find((m) => m.id === feedbackOpenId);
    if (!target || !target.content || !target.promptText) return;

    setFeedbackSubmitting(true);
    setFeedbackError(null);
    try {
      const token = localStorage.getItem("rahma_token");
      const res = await fetch(`${API_BASE}/ai-assistant/feedback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          mode: target.mode ?? "general",
          rating: pendingRating,
          promptText: target.promptText,
          responseText: target.content,
          comment: feedbackComment.trim() || null,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.message ?? `HTTP ${res.status}`);
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === feedbackOpenId
            ? {
                ...m,
                feedback: {
                  rating: pendingRating,
                  comment: feedbackComment.trim() || undefined,
                  submitted: true,
                },
              }
            : m,
        ),
      );
      closeFeedback();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : String(err));
    } finally {
      setFeedbackSubmitting(false);
    }
  }

  if (meLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">
          <Loader2 className="h-4 w-4 animate-spin me-2" />
          {t("جاري التَحميل…", "Loading…")}
        </div>
      </DashboardLayout>
    );
  }

  if (!isStaff) {
    return (
      <DashboardLayout>
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            {t(
              "هٰذِهِ الصَفحة مُخَصَّصة لِفَريق العَمَل فَقَط.",
              "This page is restricted to BuildersPalestine staff.",
            )}
          </CardContent>
        </Card>
      </DashboardLayout>
    );
  }

  const ratingMeta: Record<
    FeedbackRating,
    { icon: typeof ThumbsUp; labelAr: string; labelEn: string; tone: string }
  > = {
    helpful: {
      icon: ThumbsUp,
      labelAr: "مُفيد",
      labelEn: "Helpful",
      tone: "text-emerald-600 hover:text-emerald-700",
    },
    not_grounded: {
      icon: HelpCircle,
      labelAr: "غَير مُؤَسَّس",
      labelEn: "Not grounded",
      tone: "text-amber-600 hover:text-amber-700",
    },
    unsafe: {
      icon: ShieldAlert,
      labelAr: "غَير آمِن",
      labelEn: "Unsafe",
      tone: "text-red-600 hover:text-red-700",
    },
    escalate: {
      icon: Flag,
      labelAr: "يَستَدعي مُراجَعة",
      labelEn: "Escalate",
      tone: "text-purple-600 hover:text-purple-700",
    },
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col h-[calc(100vh-7rem)] min-h-[520px]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-3 flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              <h1 className="text-xl font-semibold tracking-tight">
                {t("مُساعِد الطاقِم", "Staff Copilot")}
              </h1>
              <Badge variant="secondary" className="font-normal">
                {t("نُسخة ٢", "v2")}
              </Badge>
              <HonestyBadge
                status="partial"
                label={{ ar: "بَيتا · جُزئيّ", en: "Beta · Partial" }}
                size="sm"
              />
            </div>
            <p className="mt-1.5 text-[13px] text-muted-foreground max-w-2xl leading-relaxed">
              {t(
                "أَداة لِمُساعَدة الطاقِم في صياغة الرُدود، تَلخيص الحالات، وَتَرجَمة المُراسَلات. كُلّ المُخرَجات اِقتِراحات — القَرار النِهائيّ يَبقى لِلطاقِم البَشَريّ.",
                "A tool to help staff draft replies, summarize cases, and translate correspondence. All output is suggestion only — final decisions belong to human staff.",
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowThinking((v) => !v)}
              className="h-8 gap-1.5 text-xs"
              aria-pressed={showThinking}
            >
              <Brain className={`h-3.5 w-3.5 ${showThinking ? "text-primary" : ""}`} />
              {showThinking
                ? t("التَفكير ظاهِر", "Thinking on")
                : t("التَفكير مَخفيّ", "Thinking off")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={clearConversation}
              disabled={messages.length === 0}
              className="h-8 gap-1.5 text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("مَسح", "Clear")}
            </Button>
          </div>
        </div>

        {/* Mode chips */}
        <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label={t("الأَنماط", "Modes")}>
          {MODES.map((m) => {
            const active = m.id === mode;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(m.id)}
                disabled={streaming}
                className={`px-2.5 py-1 rounded-full border text-[12px] transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background border-border/60 text-muted-foreground hover:text-foreground hover:border-border"
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {t(m.labelAr, m.labelEn)}
              </button>
            );
          })}
        </div>

        {/* Service status banner */}
        {serviceStatus?.configured === false && (
          <Card className="mb-3 border-amber-300 bg-amber-50 dark:bg-amber-950/30">
            <CardContent className="p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-[13px] leading-relaxed">
                <div className="font-medium text-amber-900 dark:text-amber-200">
                  {t("المُساعِد غَير مُفَعَّل بَعد", "Assistant not yet enabled")}
                </div>
                <div className="text-amber-800 dark:text-amber-300/90 mt-1">
                  {t(
                    "يَجِب على مَسؤول النِظام إِضافة المِفتاح السِرّيّ ",
                    "An admin must add the secret ",
                  )}
                  <code className="px-1 py-0.5 bg-amber-100 dark:bg-amber-900/40 rounded text-[12px]">
                    NVIDIA_API_KEY
                  </code>
                  {t(
                    " في لَوحة \"Secrets\" داخِل Replit. لا يَلزَم تَغيير في الكود.",
                    " in the Replit \"Secrets\" panel. No code change is needed.",
                  )}{" "}
                  <Link href="/trust" className="underline underline-offset-2">
                    {t("لِماذا نَفعَل ذٰلِك؟", "Why?")}
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
        {statusError && (
          <Card className="mb-3 border-red-300 bg-red-50 dark:bg-red-950/30">
            <CardContent className="p-3 text-[12px] text-red-800 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {t("فَشِل فَحص الحالة:", "Status check failed:")} {statusError}
            </CardContent>
          </Card>
        )}

        {/* Conversation area */}
        <Card className="flex-1 min-h-0 overflow-hidden">
          <div className="flex flex-col h-full">
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
              {messages.length === 0 && (
                <div className="max-w-2xl mx-auto text-center py-6">
                  <div className="mx-auto h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center mb-3">
                    <Sparkles className="h-5 w-5 text-primary" />
                  </div>
                  <h2 className="text-sm font-medium mb-1">
                    {t("اِختَر نَمَطًا أَعلاه ثُمَّ اِبدَأ", "Pick a mode above, then begin")}
                  </h2>
                  <p className="text-[12px] text-muted-foreground mb-2">
                    {t(currentMode.helperAr, currentMode.helperEn)}
                  </p>
                  <p className="text-[11.5px] text-muted-foreground">
                    {t(
                      "لا تُلصِق بَيانات شَخصيّة حَسّاسة (أَرقام هَويّة، إِحداثيّات سَكَن دَقيقة) إِلّا عِندَ الضَرورة.",
                      "Do not paste sensitive personal data (national IDs, exact home coordinates) unless necessary.",
                    )}
                  </p>
                  <ModeStarterChips
                    mode={mode}
                    onPick={(prompt) => {
                      setInput(prompt);
                      // Defer focus to next tick so the textarea exists/visible.
                      setTimeout(() => textareaRef.current?.focus(), 0);
                    }}
                  />
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] md:max-w-[78%] rounded-lg px-4 py-3 text-[13.5px] leading-relaxed ${
                      m.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/60 text-foreground"
                    }`}
                  >
                    {m.role === "assistant" && (
                      <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-muted-foreground/80">
                        <Sparkles className="h-3 w-3" />
                        <span>{t("ذَكاء اِصطِناعيّ", "AI")}</span>
                        {m.mode && m.mode !== "general" && (
                          <>
                            <span className="opacity-50">·</span>
                            <span>
                              {t(
                                MODES.find((x) => x.id === m.mode)?.labelAr ?? "",
                                MODES.find((x) => x.id === m.mode)?.labelEn ?? "",
                              )}
                            </span>
                          </>
                        )}
                      </div>
                    )}
                    {m.role === "assistant" && m.reasoning && showThinking && (
                      <details className="mb-2 group" open={false}>
                        <summary className="cursor-pointer text-[11px] uppercase tracking-wider text-muted-foreground hover:text-foreground select-none flex items-center gap-1">
                          <Brain className="h-3 w-3" />
                          {t("التَفكير الداخِليّ", "Internal thinking")}
                        </summary>
                        <div className="mt-2 p-2 rounded bg-background/60 border border-border/40 text-[12px] text-muted-foreground whitespace-pre-wrap font-mono">
                          {m.reasoning}
                        </div>
                      </details>
                    )}
                    <div className="whitespace-pre-wrap break-words">
                      {m.content ||
                        (m.pending && !m.error && (
                          <span className="inline-flex items-center gap-2 text-muted-foreground">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            {t("يُفَكِّر…", "Thinking…")}
                          </span>
                        ))}
                    </div>
                    {m.error && (
                      <div className="mt-2 text-[12px] text-red-600 dark:text-red-400 flex items-start gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{m.error}</span>
                      </div>
                    )}
                    {m.role === "assistant" && m.grounding && m.grounding.length > 0 && (
                      <>
                        <AiGroundingChips chunks={m.grounding} />
                        <div className="mt-1.5">
                          <AiGroundingQualityBadge count={m.grounding.length} />
                        </div>
                      </>
                    )}
                    {m.role === "assistant" && m.content && !m.pending && (
                      <>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-muted-foreground">
                          <button
                            type="button"
                            onClick={() => copyMessage(m.id, m.content)}
                            className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                          >
                            {copiedId === m.id ? (
                              <>
                                <Check className="h-3 w-3" />
                                {t("تَمّ النَسخ", "Copied")}
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                {t("نَسخ", "Copy")}
                              </>
                            )}
                          </button>
                          <span className="opacity-40">·</span>
                          <span>
                            {t(
                              "اِقتِراح ذَكاء اِصطِناعيّ — لَيس قَرارًا",
                              "AI suggestion — not a decision",
                            )}
                          </span>
                        </div>
                        {/* Feedback row */}
                        <div className="mt-2 pt-2 border-t border-border/40">
                          {m.feedback?.submitted ? (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                              <Check className="h-3 w-3" />
                              {t("تَمّ تَسجيل تَقييمك. شُكرًا.", "Feedback recorded. Thank you.")}
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1.5 items-center">
                              <span className="text-[10.5px] uppercase tracking-wider text-muted-foreground me-1">
                                {t("تَقييم:", "Rate:")}
                              </span>
                              {(Object.keys(ratingMeta) as FeedbackRating[]).map((r) => {
                                const meta = ratingMeta[r];
                                const Icon = meta.icon;
                                return (
                                  <button
                                    key={r}
                                    type="button"
                                    onClick={() => openFeedback(m.id, r)}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border/60 text-[11px] hover:bg-muted/40 ${meta.tone}`}
                                  >
                                    <Icon className="h-3 w-3" />
                                    {t(meta.labelAr, meta.labelEn)}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          {feedbackOpenId === m.id && pendingRating && (
                            <div className="mt-2 p-2.5 rounded border border-border/60 bg-background/60 space-y-2">
                              <div className="text-[11px] text-muted-foreground">
                                {t(
                                  "تَعليق اِختياريّ (لا تُلصِق بَيانات حالة هُنا):",
                                  "Optional comment (do not paste case data here):",
                                )}
                              </div>
                              <Textarea
                                value={feedbackComment}
                                onChange={(e) =>
                                  setFeedbackComment(
                                    e.target.value.slice(0, MAX_FEEDBACK_COMMENT),
                                  )
                                }
                                rows={2}
                                className="text-[12px] resize-none"
                                placeholder={t(
                                  "ما الّذي يَنقُص أَو يُمكِن تَحسينُه؟",
                                  "What's missing or could be better?",
                                )}
                              />
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10.5px] text-muted-foreground">
                                  {feedbackComment.length}/{MAX_FEEDBACK_COMMENT}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={closeFeedback}
                                    disabled={feedbackSubmitting}
                                    className="h-7 text-[11px]"
                                  >
                                    {t("إِلغاء", "Cancel")}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={submitFeedback}
                                    disabled={feedbackSubmitting}
                                    className="h-7 text-[11px] gap-1"
                                  >
                                    {feedbackSubmitting && (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    )}
                                    {t("إِرسال", "Submit")}
                                  </Button>
                                </div>
                              </div>
                              {feedbackError && (
                                <div className="text-[11px] text-red-600 dark:text-red-400">
                                  {feedbackError}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-border/60 p-3 md:p-4 bg-background/60"
            >
              <div className="mb-2 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">
                  {t(currentMode.labelAr, currentMode.labelEn)}:
                </span>{" "}
                {t(currentMode.helperAr, currentMode.helperEn)}
              </div>
              <div className="flex gap-2 items-end">
                <Textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value.slice(0, MAX_INPUT_LEN))}
                  onKeyDown={handleKeyDown}
                  placeholder={t(currentMode.placeholderAr, currentMode.placeholderEn)}
                  rows={2}
                  className="resize-none min-h-[60px] max-h-[200px] text-[13.5px]"
                  disabled={streaming || serviceStatus?.configured === false}
                />
                {streaming ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="default"
                    onClick={stopStreaming}
                    className="h-[60px] px-4"
                  >
                    {t("إِيقاف", "Stop")}
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    size="default"
                    disabled={!input.trim() || serviceStatus?.configured === false}
                    className="h-[60px] px-4 gap-1.5"
                  >
                    <SendHorizonal className="h-4 w-4" />
                    {t("إِرسال", "Send")}
                  </Button>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  {input.length}/{MAX_INPUT_LEN}
                </span>
                <span>
                  {t(
                    "المُحادَثة في الذاكِرة فَقَط — تُمسَح عِندَ تَحديث الصَفحة",
                    "Conversation in memory only — clears on page refresh",
                  )}
                </span>
              </div>
            </form>
          </div>
        </Card>

        {/* Sticky boundary footer */}
        <div className="mt-2 px-3 py-2 rounded-md bg-muted/40 border border-border/50 text-[11.5px] text-muted-foreground flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span>
            {t(
              "هٰذِهِ الأَداة لا تَتَّخِذ قَرار أَهلِيّة وَلا تَعِد بِمُساعَدة. القَرار يَبقى لِلطاقِم البَشَريّ.",
              "This tool does not make eligibility decisions and does not promise aid. Decisions remain with human staff.",
            )}
          </span>
        </div>
      </div>
    </DashboardLayout>
  );
}
