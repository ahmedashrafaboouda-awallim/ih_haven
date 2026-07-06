import { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, ArrowRight, BookOpen, ScrollText, AlertTriangle } from "lucide-react";
import TrustMetricModal, { type TrustMetricSummary } from "@/components/TrustMetricModal";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const CONFIDENCE_COLORS: Record<string, string> = {
  confirmed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  partial: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  unconfirmed: "bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30",
  disputed: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
};

const CONFIDENCE_LABELS: Record<string, { ar: string; en: string }> = {
  confirmed: { ar: "مُؤَكَّد", en: "Confirmed" },
  partial: { ar: "جُزْئيّ", en: "Partial" },
  unconfirmed: { ar: "غَير مُؤَكَّد", en: "Unconfirmed" },
  disputed: { ar: "مُتَنازَع عَلَيه", en: "Disputed" },
};

export default function TrustRoomDashboard() {
  const { isRtl } = useLanguage();
  const [metrics, setMetrics] = useState<TrustMetricSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<TrustMetricSummary | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`${API_BASE}/trust/metrics`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((data) => {
        if (!cancelled) setMetrics(data.metrics ?? []);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "load_failed");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openMetric = (m: TrustMetricSummary) => {
    setActive(m);
    setOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "شَفافيّة جَذريّة" : "Radical transparency"}
          </span>
          <h1 className="mt-5 text-display-2 text-balance text-foreground">
            {isRtl ? "غُرفة الثِّقة" : "Trust Room"}
          </h1>
          <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-3xl leading-relaxed">
            {isRtl
              ? "كُلّ رَقم نَنشُرُه لَه مَنهَجيّة، مَصدَر، وَتاريخ تَغييرات. يُمكِنُك مُعارَضَة أَيّ رَقم عَلَنًا — وَنَلتَزِم بِمُراجَعَتِه. هَذِه الصَفحة هِيَ تَعَهُّدُنا بِأَلّا نَختَبِئ خَلف الأَرقام."
              : "Every number we publish has a methodology, a source, and a change history. You can challenge any number publicly — and we commit to review it. This page is our promise never to hide behind statistics."}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10">
        <div className="container mx-auto max-w-6xl">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 mb-6 text-sm text-red-700 dark:text-red-300 inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              {isRtl ? "تَعَذَّرَ تَحميل الأَرقام." : "Could not load metrics."}
            </div>
          )}
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-44 rounded-2xl border bg-muted/40 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="trust-metrics-grid">
              {metrics.map((m) => {
                const label = isRtl ? m.labelAr : m.labelEn;
                const cInfo = CONFIDENCE_LABELS[m.confidence] ?? { ar: m.confidence, en: m.confidence };
                const display = m.liveValue ?? m.value;
                return (
                  <article
                    key={m.key}
                    className="group rounded-2xl border bg-card p-5 hover:border-primary/40 hover:shadow-md transition-all"
                    data-testid={`trust-metric-${m.key}`}
                  >
                    <header className="flex items-start justify-between gap-2 mb-3">
                      <h3 className="text-sm font-semibold text-foreground leading-snug">{label}</h3>
                      <Badge variant="outline" className={`text-[10px] border ${CONFIDENCE_COLORS[m.confidence] ?? ""}`}>
                        {isRtl ? cInfo.ar : cInfo.en}
                      </Badge>
                    </header>
                    <button
                      type="button"
                      onClick={() => openMetric(m)}
                      className="block text-start w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                      data-testid={`trust-metric-value-${m.key}`}
                    >
                      <div className="text-4xl font-bold text-foreground tracking-tight group-hover:text-primary transition-colors">
                        {display}
                        {m.unit && <span className="text-sm text-muted-foreground ms-2 font-normal">{m.unit}</span>}
                      </div>
                    </button>
                    {m.liveError && (
                      <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                        {isRtl ? "قيمة مُخَزَّنة (فَشِل الجَلب الحَيّ)" : "Stored value (live fetch failed)"}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => openMetric(m)}
                      className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      data-testid={`trust-metric-more-${m.key}`}
                    >
                      {isRtl ? "تَفاصيل ومَنهَجيّة" : "More info"}
                      <ArrowRight className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          <div className="mt-12 grid gap-4 sm:grid-cols-3">
            <Link
              href="/trust/methodology"
              className="group rounded-2xl border bg-card p-6 hover:border-primary/40 hover:shadow-md transition-all"
              data-testid="trust-link-methodology"
            >
              <BookOpen className="h-6 w-6 text-primary mb-3" aria-hidden />
              <h3 className="text-base font-semibold text-foreground mb-1">
                {isRtl ? "كَيفَ نَعُدّ" : "How we count"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {isRtl ? "المَنهَجيّة الكامِلة وَما لا نَعُدّه." : "Full methodology and what we exclude."}
              </p>
            </Link>
            <Link
              href="/trust/audit"
              className="group rounded-2xl border bg-card p-6 hover:border-primary/40 hover:shadow-md transition-all"
              data-testid="trust-link-audit"
            >
              <ScrollText className="h-6 w-6 text-primary mb-3" aria-hidden />
              <h3 className="text-base font-semibold text-foreground mb-1">
                {isRtl ? "السِّجِلّ العامّ" : "Public audit log"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {isRtl ? "كُلّ إِجراء، مَع طابِع زَمَنيّ وَدَور — بِلا أَسماء." : "Every action with timestamp & role — no names."}
              </p>
            </Link>
            <Link
              href="/trust/audit?tab=challenges"
              className="group rounded-2xl border bg-card p-6 hover:border-primary/40 hover:shadow-md transition-all"
              data-testid="trust-link-challenges"
            >
              <AlertTriangle className="h-6 w-6 text-primary mb-3" aria-hidden />
              <h3 className="text-base font-semibold text-foreground mb-1">
                {isRtl ? "الاِعتِراضات" : "Challenges"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {isRtl ? "اِعتِراضات الجُمهور عَلى أَرقامِنا، وَقَراراتُنا." : "Public challenges and how we resolved them."}
              </p>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
      <TrustMetricModal metric={active} open={open} onOpenChange={setOpen} />
    </div>
  );
}
