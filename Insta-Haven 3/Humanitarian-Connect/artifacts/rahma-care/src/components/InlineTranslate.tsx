import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { Languages, Sparkles, Loader2 } from "lucide-react";
import { translateCaseField } from "@workspace/api-client-react";

interface Props {
  caseRowId: string;
  field: string;
  sourceText: string;
  // The language the source is written in. The component figures out the
  // target by flipping it. Caller passes whatever's authoritative for them.
  sourceLang: "ar" | "en";
  targetLang: "ar" | "en";
}

interface Translation {
  text: string;
  cached: boolean;
  model: string;
}

// Inline pill that, when clicked, shows the translation of `sourceText` in
// the OPPOSITE language. A cached second click is instant. The pill collapses
// the translation behind a "Show original" toggle so the source is never
// hidden — only annotated. Always carries an "AI-Assisted" disclaimer when
// the translation is visible.
export default function InlineTranslate({
  caseRowId,
  field,
  sourceText,
  sourceLang,
  targetLang,
}: Props) {
  const { t, language } = useLanguage();
  const [translation, setTranslation] = useState<Translation | null>(null);
  const [showingOriginal, setShowingOriginal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset client-side translation state whenever the underlying source
  // text or the field/case identity changes. Without this, an in-session
  // edit to the same field would silently re-show a now-stale translation
  // instead of triggering a fresh model call. This mirrors — and depends
  // on — the server-side cache key, which already invalidates on
  // `sourceHash` change. The reset is what surfaces that invalidation in
  // the UI.
  useEffect(() => {
    setTranslation(null);
    setShowingOriginal(false);
    setError(null);
  }, [caseRowId, field, sourceText, sourceLang, targetLang]);

  // Refuse to render the pill if source and target are the same language
  // (e.g. an English-UI viewer reading an English note). Translating
  // would just round-trip the text and waste a model call.
  if (sourceLang === targetLang) return null;

  const targetIsRtl = targetLang === "ar";
  const targetDir = targetIsRtl ? "rtl" : "ltr";

  async function handleTranslate() {
    if (translation) {
      // Already loaded — just toggle the original/translated view.
      setShowingOriginal((s) => !s);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await translateCaseField(caseRowId, {
        field,
        sourceLang,
        targetLang,
      });
      setTranslation({
        text: res.translatedText,
        cached: res.cached,
        model: res.model,
      });
      setShowingOriginal(false);
    } catch (err: unknown) {
      const status = (err as { status?: number; response?: { status?: number } })
        ?.response?.status ?? (err as { status?: number })?.status;
      if (status === 503) {
        setError(t("translate.error_unavailable"));
      } else if (status === 502) {
        setError(t("translate.error_model"));
      } else if (status === 429) {
        setError(t("translate.error_rate_limit"));
      } else {
        setError(t("translate.error_generic"));
      }
    } finally {
      setIsLoading(false);
    }
  }

  // The button label switches based on state. Initial state offers to
  // translate; once loaded, it toggles between "Show translation" and
  // "Show original".
  const pillLabel = (() => {
    if (isLoading) return t("translate.loading");
    if (!translation) {
      return targetLang === "ar" ? t("translate.to_arabic") : t("translate.to_english");
    }
    return showingOriginal ? t("translate.show_translation") : t("translate.show_original");
  })();

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleTranslate}
        disabled={isLoading}
        data-testid={`translate-pill-${field}`}
        className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isLoading ? (
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
        ) : (
          <Languages className="h-3 w-3" aria-hidden />
        )}
        <span>{pillLabel}</span>
      </button>

      {error && (
        <div
          role="alert"
          className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-md px-3 py-2"
        >
          {error}
        </div>
      )}

      {translation && !showingOriginal && (
        <div
          dir={targetDir}
          data-testid={`translate-output-${field}`}
          className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-primary bg-primary/10 border border-primary/20 rounded-full px-1.5 py-0.5">
              <Sparkles className="h-2.5 w-2.5" aria-hidden />
              <span>{t("translate.ai_assisted")}</span>
            </span>
            <span
              className="text-[10px] text-muted-foreground"
              dir={language === "ar" ? "rtl" : "ltr"}
            >
              {translation.cached ? t("translate.cached") : t("translate.fresh")} ·{" "}
              {translation.model}
            </span>
          </div>
          <p
            className={`text-sm text-foreground whitespace-pre-wrap leading-relaxed ${targetIsRtl ? "font-arabic" : ""}`}
          >
            {translation.text}
          </p>
          <p className="text-[10px] text-muted-foreground italic" dir={language === "ar" ? "rtl" : "ltr"}>
            {t("translate.disclaimer")}
          </p>
        </div>
      )}
    </div>
  );
}
