import { useEffect, useState } from "react";
import { useParams, Link } from "wouter";
import { Star, Heart, ArrowLeft, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

interface FeedbackContext {
  feedback: {
    id: string;
    caseTrackingCode: string | null;
    caseStatus: string | null;
    beneficiaryDisplayName: string;
    rating: number | null;
    note: string | null;
    submittedAt: string | null;
    tokenExpiresAt: string;
    alreadySubmitted: boolean;
  };
  organization: {
    slug: string;
    nameAr: string;
    nameEn: string;
    logoUrl: string | null;
  } | null;
}

export default function Feedback() {
  const { token } = useParams<{ token: string }>();
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [ctx, setCtx] = useState<FeedbackContext | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`${apiBase}/feedback/${token}`);
        if (!r.ok) {
          const body = await r.json().catch(() => ({}));
          if (!cancelled) {
            setError(body.error || `error_${r.status}`);
            setLoading(false);
          }
          return;
        }
        const data = await r.json();
        if (!cancelled) {
          setCtx(data);
          if (data.feedback?.alreadySubmitted) setSubmitted(true);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError("network");
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async () => {
    if (rating < 1) {
      toast({
        title: isRtl ? "اِختَر تَقييماً مِن 1 إِلى 5" : "Select a rating from 1 to 5",
      });
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${apiBase}/feedback/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, note: note.trim().slice(0, 280) }),
      });
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        toast({
          title: isRtl ? "تَعَذَّر الإِرسال" : "Failed to submit",
          description: body.error,
          variant: "destructive",
        });
        setSubmitting(false);
        return;
      }
      setSubmitted(true);
      toast({
        title: isRtl ? "شُكراً لِلتَواصُل مَعنا" : "Thank you for sharing",
      });
    } catch {
      toast({
        title: isRtl ? "خَطَأ في الشَبَكة" : "Network error",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] grid place-items-center text-muted-foreground">
        <div>{isRtl ? "جارِ التَحميل…" : "Loading…"}</div>
      </div>
    );
  }

  if (error) {
    const msgs: Record<string, { ar: string; en: string }> = {
      token_not_found: {
        ar: "هذا الرابِط غَير صَحيح أَو اُستُخدِم سابِقاً.",
        en: "This link isn't valid or has already been used.",
      },
      token_expired: {
        ar: "اِنتَهَت صَلاحِيّة هذا الرابِط.",
        en: "This feedback link has expired.",
      },
      network: {
        ar: "تَعَذَّر الاِتِّصال — حاوِل لاحِقاً.",
        en: "Couldn't reach the server — try again later.",
      },
    };
    const m = msgs[error] || {
      ar: "حَدَث خَطَأ.",
      en: "Something went wrong.",
    };
    return (
      <div className="container max-w-xl mx-auto px-4 py-16" dir={isRtl ? "rtl" : "ltr"}>
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <ShieldCheck className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
          <p className="text-lg">{isRtl ? m.ar : m.en}</p>
          <Link href="/" className="inline-block mt-6 text-primary underline">
            {isRtl ? "العَودة لِلصَفحة الرَئيسيّة" : "Back to home"}
          </Link>
        </div>
      </div>
    );
  }

  if (!ctx) return null;

  const orgName = ctx.organization
    ? isRtl
      ? ctx.organization.nameAr || ctx.organization.nameEn
      : ctx.organization.nameEn || ctx.organization.nameAr
    : null;

  return (
    <div className="container max-w-xl mx-auto px-4 py-12" dir={isRtl ? "rtl" : "ltr"}>
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6"
      >
        <ArrowLeft className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} />
        {isRtl ? "الرَئيسيّة" : "Home"}
      </Link>

      <div className="rounded-2xl border border-border bg-card p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-full bg-primary/10 grid place-items-center">
            <Heart className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">
              {isRtl ? "كَيف كانَت تَجرِبَتُك؟" : "How was your experience?"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {isRtl
                ? "صَوتُك يُساعِدنا عَلى تَحسين الخِدمة."
                : "Your voice helps us improve."}
            </p>
          </div>
        </div>

        {ctx.feedback.caseTrackingCode && (
          <div className="text-xs text-muted-foreground mb-4 border-b border-border pb-4">
            {isRtl ? "مَلَفّ" : "Case"} #{ctx.feedback.caseTrackingCode}
            {ctx.feedback.beneficiaryDisplayName && (
              <> • {ctx.feedback.beneficiaryDisplayName}</>
            )}
            {orgName && <> • {orgName}</>}
          </div>
        )}

        {submitted ? (
          <div className="text-center py-8">
            <div className="h-14 w-14 mx-auto mb-3 rounded-full bg-emerald-100 grid place-items-center">
              <Heart className="h-7 w-7 text-emerald-700" />
            </div>
            <p className="text-lg font-medium">
              {isRtl ? "شُكراً لِمُشارَكَتِك" : "Thank you"}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {isRtl
                ? "تَقييمُك يَدخُل ضِمن مُحَرِّك الثِقة الخاصّ بِالمُنَظَّمة."
                : "Your rating now feeds the organization's Trust Score."}
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-center gap-1.5 mb-6">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onMouseEnter={() => setHoverRating(n)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(n)}
                  aria-label={`${n} ${isRtl ? "نَجمة" : "stars"}`}
                  data-testid={`rating-${n}`}
                  className="p-1 transition-transform hover:scale-110"
                >
                  <Star
                    className={`h-9 w-9 ${
                      n <= (hoverRating || rating)
                        ? "fill-amber-400 text-amber-400"
                        : "text-muted-foreground/40"
                    }`}
                  />
                </button>
              ))}
            </div>

            <label className="block">
              <span className="text-sm font-medium">
                {isRtl ? "تَعليق (اِختياري)" : "Note (optional)"}
              </span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={280}
                rows={3}
                className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                placeholder={
                  isRtl
                    ? "ما الَّذي يُمكِن تَحسينه؟ ماذا أَعجَبَك؟"
                    : "What could be better? What was good?"
                }
                data-testid="feedback-note"
              />
              <div className="text-xs text-muted-foreground mt-1 text-end">
                {note.length}/280
              </div>
            </label>

            <Button
              onClick={submit}
              disabled={submitting || rating < 1}
              className="w-full mt-4"
              data-testid="submit-feedback"
            >
              {submitting
                ? isRtl
                  ? "جارِ الإِرسال…"
                  : "Submitting…"
                : isRtl
                  ? "إِرسال التَقييم"
                  : "Submit feedback"}
            </Button>

            <p className="text-xs text-muted-foreground text-center mt-4">
              {isRtl
                ? "هَوِيَّتُك مَحمِيّة. لا نُشارِك التَعليق إِلّا بِشَكل مَجمَع."
                : "Your identity is protected. Comments are only shared in aggregate."}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
