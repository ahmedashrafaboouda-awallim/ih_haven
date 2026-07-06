import { useEffect, useRef, useState } from "react";
import { useServerEvents } from "@/hooks/useServerEvents";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import TierBadge, { type TierKey } from "@/components/TierBadge";
import {
  Sparkles,
  ShieldCheck,
  Network as NetworkIcon,
  ShoppingBag,
  Scale,
  AlertTriangle,
  Activity,
  ArrowRight,
  Users2,
  TrendingUp,
} from "lucide-react";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

interface NetworkStats {
  generatedAt: string;
  organizations: { total: number; verified: number; trustSum: number; trustAvg: number };
  federations: { total: number; members: number };
  marketplace: { activeOffers: number };
  council: { openProposals: number; decidedProposals: number };
  ledger: { totalDistributions: number };
  crisis: {
    isActive: boolean;
    activeCount: number;
    topSeverity: number;
    rateMultiplier: number;
    verificationWindowDays: number;
    events: { slug: string; headlineAr: string; headlineEn: string; severity: number }[];
  };
  tiers: Record<string, number>;
  topOrgs: {
    slug: string;
    nameAr: string;
    nameEn: string;
    tier: TierKey;
    trustScore: number;
  }[];
}

const TIER_LABELS: Record<string, { ar: string; en: string }> = {
  initiator: { ar: "مُبادِر", en: "Initiator" },
  verified_initiator: { ar: "مُبادِر مُوَثَّق", en: "Verified Initiator" },
  local_org: { ar: "مَحَلِّيّ", en: "Local Org" },
  national_ngo: { ar: "وَطَنيّ", en: "National NGO" },
  international: { ar: "دَوْليّ", en: "International" },
  sovereign: { ar: "سِيادِيّ", en: "Sovereign" },
};

// TEMP_SEED - replace with real API data once network has live organizations
const DEMO_NETWORK_STATS: NetworkStats = {
  generatedAt: new Date().toISOString(),
  organizations: { total: 47, verified: 31, trustSum: 2840, trustAvg: 60 },
  federations: { total: 8, members: 127 },
  marketplace: { activeOffers: 5 },
  council: { openProposals: 3, decidedProposals: 12 },
  ledger: { totalDistributions: 284 },
  crisis: {
    isActive: true,
    activeCount: 1,
    topSeverity: 5,
    rateMultiplier: 2,
    verificationWindowDays: 7,
    events: [
      {
        slug: 'gaza-2024',
        headlineAr: 'أزمة غزة — مستوى ٥/٥',
        headlineEn: 'Gaza Crisis — Severity 5/5',
        severity: 5,
      },
    ],
  },
  tiers: {
    initiator: 8,
    verified_initiator: 12,
    local_org: 18,
    national_ngo: 6,
    international: 2,
    sovereign: 1,
  },
  topOrgs: [
    { slug: 'medical-aid-society', nameAr: 'جمعية الإسعاف الطبي الميداني', nameEn: 'Field Medical Aid Society', tier: 'local_org' as TierKey, trustScore: 94 },
    { slug: 'relief-logistics-unit', nameAr: 'وحدة لوجستيكات الإغاثة', nameEn: 'Relief Logistics Unit', tier: 'national_ngo' as TierKey, trustScore: 89 },
    { slug: 'ihsan-kitchens', nameAr: 'مطابخ إحسان', nameEn: 'Ihsan Kitchens', tier: 'local_org' as TierKey, trustScore: 86 },
    { slug: 'cold-chain-gaza', nameAr: 'سلسلة التبريد — غزة', nameEn: 'Cold Chain Gaza', tier: 'local_org' as TierKey, trustScore: 82 },
    { slug: 'lang-bridge-volunteers', nameAr: 'متطوعو جسر اللغة', nameEn: 'Language Bridge Volunteers', tier: 'verified_initiator' as TierKey, trustScore: 78 },
  ],
};

export default function NetworkPage() {
  const { isRtl } = useLanguage();
  const [stats, setStats] = useState<NetworkStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);

  const load = async () => {
    try {
      const r = await fetch(`${apiBase}/network`);
      if (r.ok) {
        const j = (await r.json()) as NetworkStats;
        setStats(j);
        setRefreshedAt(new Date());
      } else {
        // TEMP_SEED — use demo stats when API unavailable
        setStats((prev) => prev ?? DEMO_NETWORK_STATS);
      }
    } catch {
      // TEMP_SEED — use demo stats on network error
      setStats((prev) => prev ?? DEMO_NETWORK_STATS);
    } finally {
      setLoading(false);
    }
  };

  // Initial load on mount only — live updates now arrive via SSE so we no
  // longer need 15-second polling. A debounce ref guards against bursts of
  // events causing redundant /api/network refetches.
  const refetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRefresh = () => {
    if (refetchTimer.current) clearTimeout(refetchTimer.current);
    refetchTimer.current = setTimeout(() => {
      void load();
    }, 1500);
  };

  useEffect(() => {
    void load();
    return () => {
      if (refetchTimer.current) clearTimeout(refetchTimer.current);
    };
  }, []);

  useServerEvents(
    (topic) => {
      if (
        topic === "network.feedback_submitted" ||
        topic === "network.federation_joined" ||
        topic === "network.federation_created" ||
        topic === "network.inquiry_fulfilled" ||
        topic === "crisis.created" ||
        topic === "crisis.updated"
      ) {
        scheduleRefresh();
      }
    },
    {
      topics: [
        "network.feedback_submitted",
        "network.federation_joined",
        "network.federation_created",
        "network.inquiry_fulfilled",
        "crisis.created",
        "crisis.updated",
      ],
    },
  );

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <section className="border-b border-border/40 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-20">
          <span className="eyebrow rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "الشَّبَكة الحَيّة" : "Live network"}
          </span>
          <h1 className="mt-4 text-display-2 text-foreground max-w-4xl text-balance">
            {isRtl
              ? "بِنية الثِّقة الإِنسانيّة، تَنبُض في الزَّمَن الحَقيقيّ."
              : "Humanitarian trust infrastructure, pulsing in real time."}
          </h1>
          <p className="mt-4 text-base sm:text-lg text-muted-foreground max-w-3xl leading-relaxed">
            {isRtl
              ? "كُلّ مُنَظَّمة، كُلّ اِتِّحاد، كُلّ قَرار، كُلّ أَزَمة. صَفحة واحِدة تَكشِف حَجم الشَّبَكة وَنَبضها العامّ."
              : "Every organization, every federation, every decision, every crisis. One page that exposes the network's size and public pulse."}
          </p>
          {refreshedAt && (
            <p className="mt-2 text-xs text-muted-foreground/70 inline-flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {isRtl ? "آخِر تَحديث:" : "Last refresh:"} {refreshedAt.toLocaleTimeString()}
            </p>
          )}
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-14">
        <div className="container mx-auto max-w-6xl space-y-12">
          <DataState
            isLoading={loading || !stats}
            onRetry={() => void load()}
            skeletonRows={4}
            icon={NetworkIcon}
          >
            {stats && (
              <>
              {/* TEMP_SEED banner — remove when real data is live */}
              {stats === DEMO_NETWORK_STATS && (
                <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/60 dark:border-amber-800/50 dark:bg-amber-950/20 px-4 py-3">
                  <span className="text-amber-500 text-sm mt-0.5" aria-hidden>⚠</span>
                  <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                    {isRtl
                      ? 'هذه بيانات توضيحية. ستُستبدل بإحصائيات حقيقية فور انضمام المنظمات.'
                      : 'These are illustrative figures. They will be replaced by real statistics as organizations join.'}
                  </p>
                </div>
              )}
              {stats.crisis.isActive && (
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5 sm:p-6 flex flex-col sm:flex-row gap-4 sm:items-center">
                  <AlertTriangle className="h-7 w-7 text-rose-500 shrink-0" aria-hidden />
                  <div className="flex-1">
                    <h3 className="text-base font-semibold text-foreground mb-1">
                      {isRtl
                        ? `وَضع الأَزَمة مُفَعَّل — مُستَوى ${stats.crisis.topSeverity}/5`
                        : `Crisis mode active — severity ${stats.crisis.topSeverity}/5`}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {isRtl
                        ? `${stats.crisis.activeCount} حَدَث نَشِط · حُدود API ×${stats.crisis.rateMultiplier} · نافِذة التَّحَقُّق ${stats.crisis.verificationWindowDays} يَوم`
                        : `${stats.crisis.activeCount} active event · API limits ×${stats.crisis.rateMultiplier} · verification window ${stats.crisis.verificationWindowDays} days`}
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/crisis-mode">
                      {isRtl ? "تَفاصيل" : "Details"}
                      <ArrowRight className={`h-3.5 w-3.5 ms-1 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                    </Link>
                  </Button>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Stat
                  icon={ShieldCheck}
                  label={isRtl ? "مُنَظَّمات" : "Organizations"}
                  value={stats.organizations.total}
                  hint={isRtl ? `${stats.organizations.verified} مُوَثَّقة` : `${stats.organizations.verified} verified`}
                />
                <Stat
                  icon={NetworkIcon}
                  label={isRtl ? "اِتِّحادات" : "Federations"}
                  value={stats.federations.total}
                  hint={isRtl ? `${stats.federations.members} عُضو` : `${stats.federations.members} members`}
                />
                <Stat
                  icon={ShoppingBag}
                  label={isRtl ? "عُروض السّوق" : "Marketplace offers"}
                  value={stats.marketplace.activeOffers}
                  hint={isRtl ? "نَشِطة" : "active"}
                />
                <Stat
                  icon={TrendingUp}
                  label={isRtl ? "ثِقة جَماعيّة" : "Joint trust"}
                  value={stats.organizations.trustSum}
                  hint={isRtl ? `مُتَوَسِّط ${stats.organizations.trustAvg}` : `avg ${stats.organizations.trustAvg}`}
                />
                <Stat
                  icon={Scale}
                  label={isRtl ? "مُقتَرَحات المَجلِس" : "Council proposals"}
                  value={stats.council.openProposals}
                  hint={isRtl ? `${stats.council.decidedProposals} مَحسوم` : `${stats.council.decidedProposals} decided`}
                  href="/council/proposals"
                />
                <Stat
                  icon={Activity}
                  label={isRtl ? "السِّجِلّ العامّ" : "Public ledger"}
                  value={stats.ledger.totalDistributions}
                  hint={isRtl ? "تَوزيعة" : "distributions"}
                  href="/ledger"
                />
                <Stat
                  icon={AlertTriangle}
                  label={isRtl ? "أَزَمات نَشِطة" : "Active crises"}
                  value={stats.crisis.activeCount}
                  hint={
                    stats.crisis.activeCount > 0
                      ? isRtl
                        ? `أَعلى ${stats.crisis.topSeverity}/5`
                        : `top ${stats.crisis.topSeverity}/5`
                      : isRtl
                      ? "هُدوء"
                      : "calm"
                  }
                  href="/crisis-mode"
                />
                <Stat
                  icon={Users2}
                  label={isRtl ? "مُبادِرين" : "Initiators"}
                  value={(stats.tiers["initiator"] ?? 0) + (stats.tiers["verified_initiator"] ?? 0)}
                  hint={isRtl ? "مُستَوى أَوَّل" : "first-tier"}
                />
              </div>

              <section>
                <div className="flex items-end justify-between mb-4">
                  <h2 className="text-lg font-semibold text-foreground">
                    {isRtl ? "تَوَزُّع الطَّبَقات" : "Tier distribution"}
                  </h2>
                  <Link href="/pricing" className="text-xs text-primary hover:underline">
                    {isRtl ? "اِكتَشِف الخِطَط" : "See tiers"} →
                  </Link>
                </div>
                <div className="rounded-2xl border bg-card p-5 sm:p-6">
                  <TierBars tiers={stats.tiers} isRtl={isRtl} />
                </div>
              </section>

              {stats.topOrgs.length > 0 && (
                <section>
                  <div className="flex items-end justify-between mb-4">
                    <h2 className="text-lg font-semibold text-foreground">
                      {isRtl ? "الأَعلى ثِقة" : "Highest trust"}
                    </h2>
                    <Link href="/trust/leaderboard" className="text-xs text-primary hover:underline">
                      {isRtl ? "لَوحة الصَّدارة" : "Full leaderboard"} →
                    </Link>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {stats.topOrgs.map((o) => (
                      <Link
                        key={o.slug}
                        href={`/orgs/${o.slug}`}
                        className="group flex items-center gap-3 rounded-xl border bg-card p-4 hover:shadow-md hover:border-primary/30 transition"
                      >
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                          {o.trustScore}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {isRtl ? o.nameAr || o.nameEn : o.nameEn || o.nameAr}
                          </p>
                          <TierBadge tier={o.tier} isRtl={isRtl} showIcon={false} />
                        </div>
                        <ArrowRight className={`h-4 w-4 text-muted-foreground group-hover:text-primary transition ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              <section className="rounded-2xl border bg-gradient-to-br from-primary/5 via-primary/[0.02] to-transparent p-6 sm:p-8">
                <h2 className="text-lg font-semibold text-foreground mb-2">
                  {isRtl ? "اِنضَمّ إِلى الشَّبَكة" : "Join the network"}
                </h2>
                <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed mb-4">
                  {isRtl
                    ? "كُلّ مُنَظَّمة هُنا تَخضَع لِلتَّحَقُّق المَفتوح، وَتَظهَر في السِّجِلّ العامّ. كَلِما زاد العَدَد، اِزدادَت الشَّفافيّة، وَاِنخَفَضَت كُلفة التَّنسيق."
                    : "Every organization here goes through open verification and appears in the public ledger. The bigger the network, the deeper the transparency and the lower the coordination cost."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild>
                    <Link href="/signup/org">{isRtl ? "سَجِّل مُنَظَّمَتَك" : "Register an organization"}</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/marketplace">{isRtl ? "تَصَفَّح السّوق" : "Browse marketplace"}</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/federations">{isRtl ? "الاِتِّحادات" : "Federations"}</Link>
                  </Button>
                </div>
              </section>
              </>
            )}
          </DataState>
        </div>
      </main>

      <Footer />
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  href,
}: {
  icon: typeof Sparkles;
  label: string;
  value: number;
  hint?: string;
  href?: string;
}) {
  const inner = (
    <div className="rounded-2xl border bg-card p-5 hover:shadow-md hover:border-primary/30 transition group h-full flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <Icon className="h-5 w-5 text-primary" aria-hidden />
        {href && (
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-primary transition" aria-hidden />
        )}
      </div>
      <p className="text-3xl font-bold text-foreground tabular-nums">
        {Number(value).toLocaleString()}
      </p>
      <p className="text-xs font-semibold text-foreground/80 mt-1">{label}</p>
      {hint && <p className="text-[11px] text-muted-foreground mt-0.5">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function TierBars({ tiers, isRtl }: { tiers: Record<string, number>; isRtl: boolean }) {
  const order = ["initiator", "verified_initiator", "local_org", "national_ngo", "international", "sovereign"];
  const total = order.reduce((sum, t) => sum + (tiers[t] ?? 0), 0) || 1;
  return (
    <div className="space-y-3">
      {order.map((t) => {
        const count = tiers[t] ?? 0;
        const pct = (count / total) * 100;
        const label = TIER_LABELS[t];
        return (
          <div key={t} className="flex items-center gap-3 text-xs">
            <span className="w-32 sm:w-40 text-foreground/80 shrink-0">
              {isRtl ? label.ar : label.en}
            </span>
            <div className="flex-1 h-2 bg-muted/50 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary/70 transition-all"
                style={{ width: `${Math.max(pct, count > 0 ? 4 : 0)}%` }}
              />
            </div>
            <span className="w-10 text-end font-semibold text-foreground tabular-nums">{count}</span>
          </div>
        );
      })}
    </div>
  );
}
