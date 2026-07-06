import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowRight, Layers, ScrollText, BadgeCheck, Package, Users, MapPin } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { FeatureCard, type FeatureTone } from "@/components/ui/feature-card";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { LedgerPulse } from "@/components/ui/ledger-pulse";
import { DemoDataNote } from "@/components/ui/demo-data-note";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const HERO_IMG = `${BASE}home/services.webp`;

interface Distribution {
  id: string;
  convoyTitleAr: string;
  convoyTitleEn: string;
  cargoSummaryAr: string;
  cargoSummaryEn: string;
  cargoCategories: string[];
  targetGovernorate: string;
  estimatedBeneficiaries: number | null;
  status: string;
  verifiedAt: string | null;
}

const STATUS_META: Record<string, { ar: string; en: string; tone: FeatureTone }> = {
  planned: { ar: "مُخطَّط", en: "Planned", tone: "primary" },
  in_transit: { ar: "قيد النقل", en: "In transit", tone: "amber" },
  delivered: { ar: "تمّ التسليم", en: "Delivered", tone: "emerald" },
  cancelled: { ar: "مُلغى", en: "Cancelled", tone: "rose" },
};
const STATUS_ORDER = ["delivered", "in_transit", "planned", "cancelled"];

const GOV_LABEL: Record<string, { ar: string; en: string }> = {
  gaza: { ar: "غزة", en: "Gaza" },
  gaza_city: { ar: "مدينة غزة", en: "Gaza City" },
  north_gaza: { ar: "شمال غزة", en: "North Gaza" },
  central_gaza: { ar: "الوسطى", en: "Central Gaza" },
  khan_younis: { ar: "خان يونس", en: "Khan Younis" },
  khan_yunis: { ar: "خان يونس", en: "Khan Younis" },
  rafah: { ar: "رفح", en: "Rafah" },
  deir_al_balah: { ar: "دير البلح", en: "Deir al-Balah" },
};

export default function Projects() {
  const { isRtl, dir } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const [rows, setRows] = useState<Distribution[] | null>(null);
  const [status, setStatus] = useState<string>("all");

  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/aid-distributions?limit=60`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setRows(Array.isArray(d?.entries) ? d.entries : []); })
      .catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, []);

  // Status facets present in the real data (so we never show an empty filter).
  const statuses = useMemo(() => {
    const present = new Set((rows ?? []).map((r) => r.status));
    return STATUS_ORDER.filter((s) => present.has(s));
  }, [rows]);

  const filtered = useMemo(
    () => (rows ?? [])
      .filter((r) => status === "all" || r.status === status)
      .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)),
    [rows, status],
  );

  const govLabel = (k: string) => (GOV_LABEL[k] ? (isRtl ? GOV_LABEL[k].ar : GOV_LABEL[k].en) : k);
  const nf = (n: number) => new Intl.NumberFormat(isRtl ? "ar-EG" : "en-US").format(n);
  const pill = (active: boolean) =>
    `inline-flex items-center rounded-full px-3.5 h-8 text-[13px] font-medium transition-colors ${
      active ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted"
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section
          className="hero-grain relative isolate flex overflow-hidden border-b border-white/10 bg-[hsl(196_46%_8%)] min-h-[420px] sm:min-h-[500px]"
          data-testid="projects-hero"
        >
          <div aria-hidden className="absolute inset-0 -z-20 bg-cover bg-center hero-kenburns" style={{ backgroundImage: `url(${HERO_IMG})`, filter: "brightness(0.9)" }} />
          <div aria-hidden className="absolute inset-0 -z-10" style={{ background: "linear-gradient(to top, hsl(196 46% 5% / 0.92) 0%, hsl(196 46% 6% / 0.78) 34%, hsl(196 46% 7% / 0.34) 62%, transparent 100%)" }} />
          <div aria-hidden className="absolute inset-0 -z-10" style={{ background: dir === "rtl" ? "linear-gradient(to left, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" : "linear-gradient(to right, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" }} />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 flex flex-col justify-end pb-12 sm:pb-16 pt-28">
            <div className="max-w-[44rem] me-auto flex flex-col items-start text-start">
              <span className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[hsl(40_30%_92%)]/85 ${isRtl ? "tracking-normal" : "tracking-[0.26em]"}`}>
                <Layers className="h-3.5 w-3.5 text-[hsl(40_30%_92%)]/85" aria-hidden />
                {isRtl ? "مشاريعنا الميدانية" : "Our field projects"}
              </span>
              <h1 className="mt-6 hero-clip-reveal text-display-1 text-[hsl(40_30%_96%)] text-balance drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
                {isRtl ? "عملٌ ميداني — يُمكن تدقيقه." : "Field work — you can audit."}
              </h1>
              <p className="mt-5 max-w-[42rem] text-[15px] sm:text-base text-[hsl(40_25%_94%)]/78 leading-relaxed text-pretty">
                {isRtl
                  ? "قوافل توزيع حقيقية عبر الشبكة الموثّقة — لكلٍّ حمولتها ووجهتها وحالتها، وأثرها مختوم على السجلّ العلني، لتتحقّق منه بنفسك لا أن تصدّقه فحسب."
                  : "Real distribution convoys through the verified network — each with its cargo, destination and status, its impact sealed on the public ledger, so you can verify it, not just believe it."}
              </p>
              <LedgerPulse tone="onDark" className="mt-6" />
            </div>
          </div>
        </section>

        {/* ── Filters + grid (real distributions) ──────────────────────── */}
        <section className="py-10 sm:py-14" data-testid="projects-list">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <DemoDataNote className="mb-8" />
            {statuses.length > 0 && (
              <div className="flex flex-wrap items-center gap-2" data-testid="projects-filters">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground me-1">{isRtl ? "الحالة" : "Status"}</span>
                <button type="button" onClick={() => setStatus("all")} className={pill(status === "all")}>{isRtl ? "الكل" : "All"}</button>
                {statuses.map((s) => (
                  <button type="button" key={s} onClick={() => setStatus(s)} className={pill(status === s)}>{isRtl ? STATUS_META[s]?.ar ?? s : STATUS_META[s]?.en ?? s}</button>
                ))}
              </div>
            )}

            {rows == null ? (
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5" aria-busy="true">
                {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-64 rounded-2xl border border-border/50 bg-muted/30 rc-shimmer" />)}
              </div>
            ) : filtered.length === 0 ? (
              <div className="mt-10 rounded-2xl border border-border/50 bg-muted/20 py-14 text-center">
                <p className="text-muted-foreground">{isRtl ? "لا توجد قوافل توزيع موثّقة بعد." : "No verified distribution convoys yet."}</p>
                <p className="mt-1 text-sm text-muted-foreground/70">{isRtl ? "كل قافلة تظهر هنا بعد تسجيلها فعليًّا على السجلّ." : "Each convoy appears here after it is actually recorded on the ledger."}</p>
              </div>
            ) : (
              <>
                <p className="mt-6 text-sm text-muted-foreground" data-testid="projects-count">
                  {nf(filtered.length)} {isRtl ? "قافلة" : filtered.length === 1 ? "convoy" : "convoys"}
                </p>
                <Reveal delay={0.05} className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                  {filtered.map((d) => {
                    const meta = STATUS_META[d.status] ?? { ar: d.status, en: d.status, tone: "primary" as FeatureTone };
                    const title = isRtl ? d.convoyTitleAr || d.convoyTitleEn : d.convoyTitleEn || d.convoyTitleAr;
                    const desc = isRtl ? d.cargoSummaryAr || d.cargoSummaryEn : d.cargoSummaryEn || d.cargoSummaryAr;
                    return (
                      <FeatureCard
                        key={d.id}
                        data-testid={`project-${d.id}`}
                        variant="elevated"
                        motif
                        motifTone={meta.tone}
                        badge={<Package className="h-6 w-6" aria-hidden />}
                        status={{ label: isRtl ? meta.ar : meta.en, tone: meta.tone }}
                        title={title || (isRtl ? "قافلة توزيع" : "Distribution convoy")}
                        description={desc}
                        stats={d.estimatedBeneficiaries != null ? [{ value: nf(d.estimatedBeneficiaries), label: isRtl ? "مستفيد مُقدَّر" : "est. beneficiaries" }] : []}
                        href={`/distributions/${d.id}`}
                        cta={{ label: isRtl ? "تفاصيل القافلة" : "Convoy details" }}
                      >
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          {d.targetGovernorate && (
                            <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" aria-hidden />{govLabel(d.targetGovernorate)}</span>
                          )}
                          {d.verifiedAt && (
                            <span className="inline-flex items-center gap-1 text-primary"><BadgeCheck className="h-3 w-3" aria-hidden />{isRtl ? "مختوم على السجلّ" : "sealed on ledger"}</span>
                          )}
                        </div>
                      </FeatureCard>
                    );
                  })}
                </Reveal>
              </>
            )}
          </div>
        </section>

        {/* ── Close ────────────────────────────────────────────────────── */}
        <section className="canvas-deep py-14 sm:py-16" data-testid="projects-closing">
          <div className="mx-auto max-w-3xl px-5 sm:px-8 text-center">
            <Reveal>
              <h2 className="text-display-3 text-[hsl(40_30%_96%)] text-balance">
                {isRtl ? "كل قافلةٍ تترك أثرًا لا يُمحى." : "Every convoy leaves a mark that cannot be erased."}
              </h2>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Button asChild size="lg" className="h-12 px-7 text-base font-semibold bg-[hsl(40_30%_96%)] text-[hsl(196_46%_8%)] hover:bg-white">
                  <Link href="/ledger"><ScrollText className="me-1.5 h-4 w-4" aria-hidden />{isRtl ? "السجلّ العلني" : "The public ledger"}</Link>
                </Button>
                <Link href="/distributions" className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(40_25%_94%)]/75 underline-offset-4 hover:text-white hover:underline">
                  {isRtl ? "كل سجلّات التوزيع" : "All distribution records"}<Arrow className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            </Reveal>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
