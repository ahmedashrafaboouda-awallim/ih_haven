import { useState, useRef, useEffect } from "react";
import { useLanguage } from "@/lib/i18n";
import { Link2, ExternalLink, X } from "lucide-react";

export interface GroundingRef {
  id: string;
  source: string;
  title: string;
  /** Short excerpt of the chunk body sent by the server (~240 chars). */
  excerpt?: string;
}

const SOURCE_LINK: Record<string, string> = {
  trust: "/trust",
  system: "/system",
  protocol: "/protocol",
};

const SOURCE_REASON_AR: Record<string, string> = {
  trust: "اِستُخدِم لِأَنَّ الرَدّ يَلمَس وَعدًا مِن وُعودِنا الخَمسة أَو سياسة خُصوصيّة.",
  system: "اِستُخدِم لِأَنَّ السُؤال يَتَعَلَّق بِأَدوار النِظام أَو حُدودِه أَو واجِهَتِه.",
  protocol: "اِستُخدِم لِأَنَّ الرَدّ يَتَعَلَّق بِإِجراء عَمَليّ مَوثَّق في بُروتوكولاتِنا.",
};
const SOURCE_REASON_EN: Record<string, string> = {
  trust: "Used because the answer touches one of our five promises or a privacy rule.",
  system: "Used because the question concerns system roles, limits, or surfaces.",
  protocol: "Used because the answer concerns a documented operational procedure.",
};

const REF_REASON_AR: Record<string, string> = {
  trust: "مَرجِع مِن /trust لِيُقاطِعَهُ المُراجِع البَشَريّ مَع اِقتِراح النَموذج.",
  system: "مَرجِع مِن /system لِيُقاطِعَهُ المُراجِع البَشَريّ مَع اِقتِراح النَموذج.",
  protocol: "مَرجِع مِن /protocol لِيُقاطِعَهُ المُراجِع البَشَريّ مَع اِقتِراح النَموذج.",
};
const REF_REASON_EN: Record<string, string> = {
  trust: "A /trust reference for the human reviewer to cross-check against the model's suggestion.",
  system: "A /system reference for the human reviewer to cross-check against the model's suggestion.",
  protocol: "A /protocol reference for the human reviewer to cross-check against the model's suggestion.",
};

/**
 * Renders the "Grounded on:" pill row under an assistant reply.
 * Click a chip → opens an inline evidence popover anchored to that chip
 * showing: title, excerpt (the actual chunk text the model saw), why
 * this source was selected, and a link to the full source page.
 *
 * The popover is single-instance (only one open at a time) and closes
 * on outside click or Escape. We deliberately do NOT use a heavy
 * Radix popover here because this surface is rendered inside the
 * scrollable message list and a portal-based popover would float over
 * the wrong message after a scroll.
 */
export default function AiGroundingChips({
  chunks,
  variant = "used",
}: {
  chunks: GroundingRef[];
  /**
   * "used" → chunks were injected into the model prompt (Staff Copilot).
   * "reference" → chunks are deterministic policy/protocol refs surfaced AFTER
   *   the model run for human cross-check (4 case panels). Changes the row
   *   header and per-source reason text accordingly.
   */
  variant?: "used" | "reference";
}) {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);
  const [openId, setOpenId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openId) return;
    const onDoc = (e: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(e.target as Node)) setOpenId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [openId]);

  if (!chunks || chunks.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="mt-2 flex flex-wrap items-center gap-1.5 relative"
      data-testid="ai-grounding-chips"
    >
      <span className="inline-flex items-center gap-1 text-[10.5px] uppercase tracking-wider font-semibold text-muted-foreground">
        <Link2 className="h-3 w-3" aria-hidden />
        {variant === "reference"
          ? t("مَراجِع لِلتَدقيق", "Cross-check refs")
          : t("مُؤَسَّس على", "Grounded on")}
      </span>
      {chunks.map((c) => {
        const isOpen = openId === c.id;
        const labelText = `${c.source}:${c.id.replace(/^[^:]+:/, "")}`;
        const tooltip = `${c.title} — /${c.source}`;
        const cls = `inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-mono transition-colors ${
          isOpen
            ? "bg-primary text-primary-foreground border-primary"
            : "border-primary/20 bg-primary/5 hover:bg-primary/10 text-primary"
        }`;
        return (
          <div key={c.id} className="relative">
            <button
              type="button"
              onClick={() => setOpenId(isOpen ? null : c.id)}
              className={cls}
              title={tooltip}
              aria-expanded={isOpen}
              aria-haspopup="dialog"
              data-testid={`grounding-chip-${c.id}`}
            >
              {labelText}
            </button>
            {isOpen && (
              <div
                className="absolute z-30 mt-2 start-0 w-72 max-w-[calc(100vw-2rem)] rounded-xl border bg-popover text-popover-foreground shadow-xl p-3 text-start"
                role="dialog"
                aria-label={c.title}
                data-testid={`grounding-popover-${c.id}`}
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <p className="text-[12.5px] font-semibold leading-snug pe-4">
                    {c.title}
                  </p>
                  <button
                    type="button"
                    onClick={() => setOpenId(null)}
                    className="text-muted-foreground hover:text-foreground -mt-0.5 -me-1 p-0.5 rounded"
                    aria-label={t("إِغلاق", "Close")}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {c.excerpt ? (
                  <p
                    className="text-[11.5px] leading-relaxed text-muted-foreground bg-muted/40 rounded-md p-2 mb-2 whitespace-pre-wrap"
                    data-testid={`grounding-excerpt-${c.id}`}
                  >
                    {c.excerpt}
                  </p>
                ) : (
                  <p className="text-[11.5px] italic text-muted-foreground/80 mb-2">
                    {t(
                      "لا يوجَد مُقتَطَف في الرِسالة. اِفتَح المَصدَر الكامِل أَدناه.",
                      "No excerpt in the message. Open the full source below.",
                    )}
                  </p>
                )}

                <p className="text-[10.5px] text-muted-foreground/90 mb-2 leading-snug">
                  {variant === "reference"
                    ? isRtl
                      ? REF_REASON_AR[c.source] ??
                        "مَرجِع داخِليّ لِيُقاطِعَهُ المُراجِع البَشَريّ مَع اِقتِراح النَموذج."
                      : REF_REASON_EN[c.source] ??
                        "An internal reference for the human reviewer to cross-check against the model's suggestion."
                    : isRtl
                    ? SOURCE_REASON_AR[c.source] ??
                      "اِستُخدِم كَمَصدَر داخِليّ لِتَأسيس الرَدّ."
                    : SOURCE_REASON_EN[c.source] ??
                      "Used as an internal source to ground the reply."}
                </p>

                {SOURCE_LINK[c.source] && (
                  <a
                    href={SOURCE_LINK[c.source]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11.5px] text-primary hover:underline font-medium"
                    data-testid={`grounding-open-source-${c.id}`}
                  >
                    {t("اِفتَح المَصدَر الكامِل", "Open full source")}
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
