import React, { useCallback, useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import TrustStrip from "@/components/TrustStrip";
import TrustFooter from "@/components/TrustFooter";
import HonestyBadge from "@/components/HonestyBadge";
import ShareButtons from "@/components/share/ShareButtons";
import { DataState } from "@/components/ui/data-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { rememberTrackedGift, getTrackedGifts, type TrackedGift } from "@/lib/trackedGifts";
import {
  Search,
  Heart,
  HandHeart,
  PackageCheck,
  ShieldCheck,
  CheckCircle2,
  Clock,
  ArrowRight,
  Receipt,
  Link2,
  FileSearch,
  Sparkles,
  Repeat,
  Mail,
  Send,
  Loader2,
} from "lucide-react";

// ---------------------------------------------------------------------------
// "Your Impact" — the donor-facing payoff of the impact loop. A donor lands here
// from their receipt link (?ref=GIVE-…) or by looking up their reference, and
// watches their gift travel: received → allocated to a real case → delivered →
// CONFIRMED by the family, with every step provable on the signed public ledger.
//
// Read-only, no auth: fed entirely by GET /api/giving/:ref, whose projection is
// PII-free by construction (no donor identity, amounts bucketed on the chain).
// Reuses HonestyBadge / ShareButtons / DataState and deep-links to the public
// case passport (/track) and the ledger verifier (/ledger/verify) so the
// platform's real differentiation becomes legible at the moment of pride.
// ---------------------------------------------------------------------------

const GIVE_REF_RE = /^GIVE-[A-Z2-9]{4,12}$/;

interface LedgerEvent {
  id: string;
  sequenceNumber: number;
  type: string;
  subject: Record<string, unknown>;
  hash: string;
  createdAt: string;
}

interface Outcome {
  deliveredCategory: string;
  deliveredSummaryAr: string;
  deliveredSummaryEn: string;
  quantity: number | null;
  estimatedValueUsd: number | null;
  metNeed: boolean;
  confirmedBy: string | null;
  confirmedAt: string | null;
}

interface GiftTrace {
  gift: {
    reference: string;
    designation: string;
    amountUsd: number;
    status: string;
    allocationStatus: string;
    caseRef: string | null;
    allocatedToFamily: boolean;
    createdAt: string;
    frequency?: string;
  };
  outcome: Outcome | null;
  ledgerEvents: LedgerEvent[];
}

const DESIGNATION_LABEL: Record<string, { ar: string; en: string }> = {
  general: { ar: "حيث تشتدّ الحاجة", en: "Where the need is greatest" },
  food_parcel: { ar: "طرود غذائية", en: "Food parcels" },
  student: { ar: "دعم طالب", en: "Student support" },
  orphan: { ar: "كفالة يتيم", en: "Orphan sponsorship" },
  zakat: { ar: "زكاة", en: "Zakat" },
  sadaqa: { ar: "صدقة", en: "Sadaqah" },
  rebuild: { ar: "إعادة الإعمار", en: "Rebuilding" },
  medical: { ar: "دعم طبي", en: "Medical support" },
  family: { ar: "كفالة عائلة", en: "Family sponsorship" },
};

const CARGO_LABEL: Record<string, { ar: string; en: string }> = {
  food: { ar: "غذاء", en: "Food" },
  water: { ar: "مياه", en: "Water" },
  medicine: { ar: "دواء", en: "Medicine" },
  blankets: { ar: "بطانيات", en: "Blankets" },
  hygiene: { ar: "مستلزمات نظافة", en: "Hygiene supplies" },
  other: { ar: "مساعدات", en: "Aid" },
};

const CONFIRMER_LABEL: Record<string, { ar: string; en: string }> = {
  beneficiary: { ar: "المستفيد نفسه", en: "the family themselves" },
  volunteer: { ar: "متطوّع ميداني", en: "a field volunteer" },
  observer: { ar: "مراقب مستقل", en: "an independent observer" },
};

const LEDGER_TYPE_LABEL: Record<string, { ar: string; en: string }> = {
  donation_received: { ar: "تسجيل التبرّع", en: "Gift received" },
  receipt_issued: { ar: "إصدار الإيصال", en: "Receipt issued" },
  donation_allocated: { ar: "تخصيص التبرّع", en: "Gift allocated" },
  outcome_verified: { ar: "تأكيد النتيجة", en: "Outcome verified" },
};

function fmtUsd(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function pick(map: Record<string, { ar: string; en: string }>, key: string, isRtl: boolean): string {
  const e = map[key];
  if (!e) return key;
  return isRtl ? e.ar : e.en;
}

export default function YourImpact() {
  const { isRtl } = useLanguage();
  const params = new URLSearchParams(window.location.search);
  const prefilledRef = (params.get("ref") ?? "").trim().toUpperCase();

  const [query, setQuery] = useState(prefilledRef);
  const [loading, setLoading] = useState(false);
  const [trace, setTrace] = useState<GiftTrace | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remembered, setRemembered] = useState<TrackedGift[]>([]);

  useEffect(() => {
    setRemembered(getTrackedGifts());
  }, [trace]);

  const lookup = useCallback(
    async (refRaw: string) => {
      const ref = refRaw.trim().toUpperCase();
      if (!ref) return;
      setLoading(true);
      setTrace(null);
      setNotFound(false);
      setError(null);
      // Friendly client-side guard so an obvious typo doesn't round-trip.
      if (!GIVE_REF_RE.test(ref)) {
        setLoading(false);
        setNotFound(true);
        return;
      }
      try {
        const res = await fetch(`/api/giving/${encodeURIComponent(ref)}`);
        if (res.status === 404) {
          setNotFound(true);
        } else if (!res.ok) {
          setError(isRtl ? "تعذّر تحميل أثر تبرّعك. حاول مرّة أخرى." : "Couldn't load your impact. Please try again.");
        } else {
          const data = await res.json();
          const next: GiftTrace = { gift: data.gift, outcome: data.outcome ?? null, ledgerEvents: data.ledgerEvents ?? [] };
          // `data.gift` is spread verbatim, so the additive `frequency` field
          // (when present) flows through to ImpactTrace without further mapping.
          setTrace(next);
          rememberTrackedGift({
            ref: next.gift.reference,
            amountUsd: next.gift.amountUsd,
            designation: next.gift.designation,
          });
        }
      } catch {
        setError(isRtl ? "تعذّر الاتصال. تحقّق من الإنترنت وحاول مجدداً." : "Couldn't connect. Check your internet and try again.");
      } finally {
        setLoading(false);
      }
    },
    [isRtl],
  );

  useEffect(() => {
    if (prefilledRef) void lookup(prefilledRef);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <TrustStrip />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
        <header className="rc-fade-up text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
            <Heart className="h-8 w-8" />
          </span>
          <h1 className="mt-5 text-display-2 text-balance text-foreground">
            {isRtl ? "أثر تبرّعك" : "Your Impact"}
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {isRtl
              ? "تابِع رحلة تبرّعك خطوة بخطوة — من لحظة تسجيله، إلى الحالة التي موّلها، إلى النتيجة التي أكّدتها العائلة — وكل خطوة مُثبتة على السجلّ العام الموقّع."
              : "Follow your gift's journey step by step — from the moment it was recorded, to the case it funded, to the outcome the family confirmed — every step provable on the signed public ledger."}
          </p>
        </header>

        {/* Lookup */}
        <form
          className="mx-auto mt-8 flex max-w-md flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void lookup(query);
          }}
        >
          <div className="flex-1 text-start">
            <Label htmlFor="giftRef" className="text-xs text-muted-foreground">
              {isRtl ? "مرجع التبرّع" : "Gift reference"}
            </Label>
            <Input
              id="giftRef"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="GIVE-XXXXXX"
              autoCapitalize="characters"
              spellCheck={false}
              className="mt-1 font-mono tracking-wider"
              dir="ltr"
            />
          </div>
          <Button type="submit" disabled={loading} className="gap-2">
            <Search className="h-4 w-4" />
            {isRtl ? "تتبّع" : "Track"}
          </Button>
        </form>

        {/* Remembered gifts (when nothing is loaded yet) */}
        {!trace && !loading && remembered.length > 0 && (
          <div className="mx-auto mt-6 max-w-md">
            <p className="text-center text-xs text-muted-foreground">
              {isRtl ? "تبرّعاتك المحفوظة على هذا الجهاز" : "Gifts saved on this device"}
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {remembered.map((g) => (
                <button
                  key={g.ref}
                  type="button"
                  onClick={() => {
                    setQuery(g.ref);
                    void lookup(g.ref);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 font-mono text-xs text-foreground elevation-1 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/5 hover:elevation-2"
                >
                  {g.ref}
                  {typeof g.amountUsd === "number" && (
                    <span className="text-muted-foreground">· {fmtUsd(g.amountUsd)}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* States */}
        <div className="mt-8">
          <DataState
            isLoading={loading}
            isError={!!error}
            isEmpty={notFound}
            onRetry={() => void lookup(query)}
            icon={FileSearch}
            skeletonRows={3}
            errorTitle={isRtl ? "تعذّر التحميل" : "Couldn't load"}
            errorDescription={error ?? ""}
            emptyTitle={isRtl ? "لم نجد هذا التبرّع" : "We couldn't find that gift"}
            emptyDescription={
              isRtl
                ? "تأكّد من مرجع التبرّع (يبدأ بـ GIVE-). إن تبرّعت للتو، فقد يستغرق ظهوره لحظات."
                : "Check the gift reference (it starts with GIVE-). If you just gave, it may take a moment to appear."
            }
          >
            {trace && <ImpactTrace trace={trace} isRtl={isRtl} />}
          </DataState>
        </div>
      </main>

      <TrustFooter />
    </div>
  );
}

// --- The loaded trace ------------------------------------------------------

function ImpactTrace({ trace, isRtl }: { trace: GiftTrace; isRtl: boolean }) {
  const { toast } = useToast();
  const { gift, outcome, ledgerEvents } = trace;
  const isAllocated = gift.allocationStatus !== "unallocated";
  const isConfirmed = gift.allocationStatus === "confirmed";
  const isPaid = gift.status === "paid" || gift.status === "received" || gift.status === "completed";
  const isMonthly = gift.frequency === "monthly";

  // Resend receipt — ref-gated, anti-enumeration. The endpoint ALWAYS returns the
  // same generic 200 whether or not an email is on file, so we never reveal it;
  // the confirmation copy is deliberately conditional ("if an email is on file").
  const [resending, setResending] = useState(false);
  const [resendDone, setResendDone] = useState(false);

  const resendReceipt = useCallback(async () => {
    if (resending) return;
    setResending(true);
    try {
      // Best-effort, like the donate path: we surface the same generic message
      // regardless of outcome, so a network error doesn't leak ref existence.
      await fetch(`/api/giving/${encodeURIComponent(gift.reference)}/resend-receipt`, {
        method: "POST",
      });
    } catch {
      // swallow — generic confirmation either way
    } finally {
      setResending(false);
      setResendDone(true);
      toast({
        title: isRtl ? "تم الطلب" : "Request received",
        description: isRtl
          ? "إن وُجد بريد لهذا التبرّع، أعدنا إرسال الإيصال."
          : "If an email is on file for this gift, we've resent your receipt.",
      });
    }
  }, [resending, gift.reference, isRtl, toast]);

  const steps: Array<{ key: string; icon: React.ReactNode; ar: string; en: string; done: boolean; current?: boolean }> = [
    {
      key: "received",
      icon: <Receipt className="h-4 w-4" />,
      ar: "سُجّل تبرّعك",
      en: "Your gift was recorded",
      done: isPaid,
      current: !isPaid,
    },
    {
      key: "allocated",
      icon: <HandHeart className="h-4 w-4" />,
      ar: gift.allocatedToFamily ? "خُصّص لكفالة عائلة" : "خُصّص لحالة محدّدة",
      en: gift.allocatedToFamily ? "Allocated to a family" : "Allocated to a specific case",
      done: isAllocated,
      current: isPaid && isAllocated && !outcome,
    },
    {
      key: "delivered",
      icon: <PackageCheck className="h-4 w-4" />,
      ar: "وصلت المساعدة",
      en: "Aid was delivered",
      done: !!outcome,
    },
    {
      key: "confirmed",
      icon: <ShieldCheck className="h-4 w-4" />,
      ar: "أكّدت العائلة الاستلام",
      en: "Receipt confirmed",
      done: isConfirmed && !!outcome,
    },
  ];

  // For an unallocated (general-fund) gift, the case/delivery/confirm steps don't
  // apply — show an honest two-step journey instead of greyed-out promises.
  const visibleSteps = isAllocated ? steps : steps.slice(0, 1);

  const shareTitle = isRtl ? "أثر تبرّعي على بنّاؤو فلسطين" : "My impact on Rahma Care";
  const shareText = outcome
    ? isRtl
      ? `تبرّعي وصل: ${pick(CARGO_LABEL, outcome.deliveredCategory, true)} — وأكّدته العائلة.`
      : `My gift was delivered: ${pick(CARGO_LABEL, outcome.deliveredCategory, false)} — confirmed by the family.`
    : isRtl
      ? "تابعتُ رحلة تبرّعي خطوة بخطوة على السجلّ الموقّع."
      : "I followed my gift's journey, step by step, on the signed ledger.";

  return (
    <div className="space-y-6">
      {/* Hero card — the gift, given quiet gravity */}
      <section className="rc-fade-up relative overflow-hidden rounded-3xl border border-border bg-card p-8 text-center elevation-3 sm:p-10">
        {/* A single calm primary glow behind the figure — restraint over flash */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-16 -z-0 mx-auto h-44 max-w-md"
          style={{
            backgroundImage:
              "radial-gradient(ellipse 60% 100% at 50% 0%, hsl(var(--primary) / 0.10), transparent 72%)",
          }}
        />
        <div className="relative">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
            {isRtl ? "تبرّعك" : "Your gift"}
          </p>
          <p className="mt-2 font-display text-5xl font-extrabold tabular-nums tracking-tight text-foreground sm:text-6xl">
            {fmtUsd(gift.amountUsd)}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {pick(DESIGNATION_LABEL, gift.designation, isRtl)}
            {" · "}
            <span className="font-mono text-xs tracking-wider">{gift.reference}</span>
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {isPaid ? (
              <HonestyBadge status="live" label={{ ar: "تبرّع مؤكَّد", en: "Confirmed gift" }} size="sm" />
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
                <Clock className="h-3.5 w-3.5" />
                {isRtl ? "بانتظار تأكيد الدفع" : "Awaiting payment confirmation"}
              </span>
            )}
            {isMonthly && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary ring-1 ring-primary/15">
                <Repeat className="h-3.5 w-3.5" />
                {isRtl ? "تبرّع شهري" : "Monthly gift"}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Journey */}
      <section className="rounded-2xl border border-border bg-card p-6 elevation-2 sm:p-7">
        <h2 className="font-display text-lg font-bold text-foreground">
          {isRtl ? "رحلة تبرّعك" : "Your gift's journey"}
        </h2>
        <ol className="mt-5 space-y-1">
          {visibleSteps.map((s, i) => {
            const last = i === visibleSteps.length - 1;
            return (
              <li key={s.key} className={"rc-fade-up flex gap-3.5 rc-stagger-" + Math.min(i + 1, 8)}>
                <div className="flex flex-col items-center">
                  <span
                    className={
                      "grid h-10 w-10 shrink-0 place-items-center rounded-full border transition-all duration-300 " +
                      (s.done
                        ? "border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/30 ring-2 ring-primary/15"
                        : s.current
                          ? "border-primary/50 bg-primary/10 text-primary"
                          : "border-border bg-muted text-muted-foreground")
                    }
                  >
                    {s.done ? <CheckCircle2 className="h-[18px] w-[18px]" /> : s.icon}
                  </span>
                  {!last && (
                    <span
                      className={
                        "my-1 h-8 w-px " +
                        (s.done ? "bg-gradient-to-b from-primary/50 to-primary/25" : "bg-border")
                      }
                    />
                  )}
                </div>
                <div className={"pb-5 pt-1.5 " + (s.done || s.current ? "text-foreground" : "text-muted-foreground")}>
                  <p className={"text-sm leading-snug " + (s.done ? "font-semibold" : "font-medium")}>
                    {isRtl ? s.ar : s.en}
                  </p>
                  {s.current && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                      <Clock className="h-3 w-3" />
                      {isRtl ? "جارٍ الآن" : "In progress"}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {!isAllocated && isPaid && (
          <p className="mt-2 rounded-xl border border-border/60 bg-muted/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
            {isRtl
              ? "تبرّعك غير مُوجَّه لحالة بعينها — يذهب إلى حيث تشتدّ الحاجة. ستظهر هنا أي نتيجة مرتبطة به فور تسجيلها."
              : "Your gift isn't earmarked to one case — it goes where the need is greatest. Any linked outcome will appear here once recorded."}
          </p>
        )}
      </section>

      {/* Verified outcome — the payoff, the emotional peak */}
      {outcome && (
        <section className="rc-fade-up relative overflow-hidden rounded-3xl border border-primary/30 bg-primary/[0.06] p-7 elevation-4 sm:p-8">
          {/* Restrained primary glow from the top — the moment of pride */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-20 -z-0 mx-auto h-48 max-w-lg"
            style={{
              backgroundImage:
                "radial-gradient(ellipse 55% 100% at 50% 0%, hsl(var(--primary) / 0.14), transparent 70%)",
            }}
          />
          <div className="relative">
            <div className="flex items-center gap-2.5 text-primary">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/12 ring-1 ring-primary/20">
                <Sparkles className="h-5 w-5" />
              </span>
              <h2 className="font-display text-xl font-bold tracking-tight">
                {isRtl ? "ما الذي أنجزه تبرّعك" : "What your gift did"}
              </h2>
            </div>
            <p className="mt-4 text-lg leading-relaxed text-foreground sm:text-xl">
              {isRtl ? (
                <>
                  وصلت <strong className="text-primary">{pick(CARGO_LABEL, outcome.deliveredCategory, true)}</strong>
                  {typeof outcome.quantity === "number" ? ` (${outcome.quantity})` : ""} إلى العائلة
                  {outcome.confirmedBy ? <> — وأكّدها {pick(CONFIRMER_LABEL, outcome.confirmedBy, true)}.</> : "."}
                </>
              ) : (
                <>
                  <strong className="text-primary">{pick(CARGO_LABEL, outcome.deliveredCategory, false)}</strong>
                  {typeof outcome.quantity === "number" ? ` (${outcome.quantity})` : ""} reached the family
                  {outcome.confirmedBy ? <> — confirmed by {pick(CONFIRMER_LABEL, outcome.confirmedBy, false)}.</> : "."}
                </>
              )}
            </p>
            {(isRtl ? outcome.deliveredSummaryAr : outcome.deliveredSummaryEn) && (
              <p className="mt-3 border-s-2 border-primary/40 ps-4 text-sm italic leading-relaxed text-muted-foreground">
                {isRtl ? outcome.deliveredSummaryAr : outcome.deliveredSummaryEn}
              </p>
            )}
            <div className="mt-5">
              {outcome.metNeed ? (
                <HonestyBadge status="live" label={{ ar: "لُبّيت الحاجة", en: "Need met" }} size="sm" />
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
                  {isRtl ? "أُغلقت الحالة — لم تُلبَّ الحاجة بالكامل" : "Case closed — need not fully met"}
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Linked case */}
      {gift.caseRef && (
        <Link
          href={`/track?id=${encodeURIComponent(gift.caseRef)}`}
          className="group flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5 elevation-1 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.04] hover:elevation-3"
        >
          <span className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
              <Link2 className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-foreground">
                {isRtl ? "الحالة التي موّلها تبرّعك" : "The case your gift funded"}
              </span>
              <span className="block font-mono text-xs text-muted-foreground">{gift.caseRef}</span>
            </span>
          </span>
          <ArrowRight
            className={
              "h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:text-primary " +
              (isRtl ? "rotate-180 group-hover:-translate-x-0.5" : "group-hover:translate-x-0.5")
            }
          />
        </Link>
      )}

      {/* Ledger proof — tamper-proof receipts */}
      <section className="rounded-2xl border border-border bg-card p-6 elevation-2 sm:p-7">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-foreground">
            {isRtl ? "البرهان على السجلّ" : "Proof on the ledger"}
          </h2>
          <HonestyBadge status="live" label={{ ar: "موقّع", en: "Signed" }} size="sm" />
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {isRtl
            ? "كل خطوة مُسجّلة كحدث موقّع على سجلّ عام لا يقبل التعديل. تحقّق بنفسك."
            : "Every step is recorded as a signed event on a public, append-only ledger. Verify it yourself."}
        </p>
        {ledgerEvents.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            {isRtl ? "ستظهر أحداث السجلّ فور تأكيد الدفع." : "Ledger events will appear once payment is confirmed."}
          </p>
        ) : (
          <ul className="mt-5 space-y-2.5">
            {ledgerEvents.map((ev, i) => (
              <li
                key={ev.id}
                className={
                  "rc-fade-up flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3.5 transition-colors hover:border-primary/30 hover:bg-primary/[0.04] rc-stagger-" +
                  Math.min(i + 1, 8)
                }
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <Receipt className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-foreground">
                      {pick(LEDGER_TYPE_LABEL, ev.type, isRtl)}
                    </span>
                    <span className="block truncate font-mono text-[11px] tracking-tight text-muted-foreground" dir="ltr">
                      #{ev.sequenceNumber} · {ev.hash.slice(0, 16)}…
                    </span>
                  </span>
                </span>
                <Button asChild variant="outline" size="sm" className="shrink-0 gap-1.5">
                  <Link href={`/ledger/verify?id=${encodeURIComponent(ev.id)}`}>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {isRtl ? "تحقّق" : "Verify"}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Your receipt — resend (ref-gated, anti-enumeration) + honest monthly note */}
      <section className="rounded-2xl border border-border bg-card p-6 elevation-2 sm:p-7">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
            <Mail className="h-[18px] w-[18px]" />
          </span>
          <h2 className="font-display text-lg font-bold text-foreground">
            {isRtl ? "إيصالك" : "Your receipt"}
          </h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {isRtl
            ? "إن كنت أدخلت بريداً إلكترونياً عند التبرّع، يمكننا إعادة إرسال الإيصال إليه. لن نكشف عن أي عنوان بريد."
            : "If you entered an email when you gave, we can resend the receipt there. We never reveal any email address."}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            className="gap-2"
            disabled={resending}
            onClick={() => void resendReceipt()}
          >
            {resending ? (
              <Loader2 className="h-4 w-4 motion-safe:animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {isRtl ? "إعادة إرسال الإيصال" : "Resend my receipt"}
          </Button>
        </div>

        {resendDone && (
          <p
            className="mt-3 flex items-start gap-2 rounded-xl border border-primary/25 bg-primary/[0.05] p-3.5 text-xs leading-relaxed text-foreground"
            role="status"
            aria-live="polite"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              {isRtl
                ? "إن وُجد بريد لهذا التبرّع، أعدنا إرسال الإيصال."
                : "If an email is on file for this gift, we've resent your receipt."}
            </span>
          </p>
        )}

        {isMonthly && (
          <p className="mt-3 flex items-start gap-2 rounded-xl border border-border/60 bg-muted/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
            <Repeat className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <span>
              {isRtl
                ? "هذا تبرّع شهري متكرّر. لتعديل المبلغ أو إيقاف التكرار، استخدم الرابط الموجود في بريد الإيصال أو تواصَل مع الدعم."
                : "This is a recurring monthly gift. To change the amount or stop it, use the link in your receipt email or contact support."}
            </span>
          </p>
        )}
      </section>

      {/* Share + give again */}
      <section className="rounded-2xl border border-border bg-card p-7 text-center elevation-2">
        <p className="text-sm font-medium text-foreground">
          {isRtl ? "شارِك الأثر — لا الإلحاح." : "Share the impact — not a plea."}
        </p>
        <div className="mt-4 flex justify-center">
          <ShareButtons title={shareTitle} text={shareText} variant="row" />
        </div>
        <div className="mt-6">
          <Button asChild size="lg" className="gap-2">
            <Link href="/support">
              <Heart className="h-4 w-4" />
              {isRtl ? "تبرّع مرّة أخرى" : "Give again"}
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
