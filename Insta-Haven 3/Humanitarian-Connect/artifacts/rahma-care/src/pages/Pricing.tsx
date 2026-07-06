import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import TierBadge, { TIER_KEYS, TIER_META, type TierKey } from "@/components/TierBadge";
import { Check, Minus, Sparkles, ArrowRight, ChevronDown } from "lucide-react";

/** Warm per-tier accent for the card top bar (distinguish tiers at a glance). */
const TIER_ACCENT: Record<TierKey, string> = {
  initiator: "#22c55e",
  verified_initiator: "#14b8a6",
  local_org: "#3b82f6",
  national_ngo: "#8b5cf6",
  international: "#f59e0b",
  sovereign: "#f43f5e",
};

interface TierPlan {
  key: TierKey;
  priceUsd: number;
  priceLabelAr: string;
  priceLabelEn: string;
  cadenceAr: string;
  cadenceEn: string;
  taglineAr: string;
  taglineEn: string;
  highlightsAr: string[];
  highlightsEn: string[];
  ctaAr: string;
  ctaEn: string;
  highlight?: boolean;
}

const PLANS: TierPlan[] = [
  {
    key: "initiator",
    priceUsd: 0,
    priceLabelAr: "مَجّانًا",
    priceLabelEn: "Free",
    cadenceAr: "إِلى الأَبَد",
    cadenceEn: "forever",
    taglineAr: "اِبدَأ نَشاطَك الإِنسانيّ بِشَفافيّة كامِلة.",
    taglineEn: "Start your humanitarian work with full transparency.",
    highlightsAr: [
      "صَفحة عامّة لِلمُنَظَّمة",
      "تَتَبُّع حَتّى ٢٥ حالة",
      "شارة «مُبادِر» العَلَنيّة",
      "وُصول قِراءة لِلسِّجِلّ العامّ",
    ],
    highlightsEn: [
      "Public organization page",
      "Track up to 25 cases",
      "Public Initiator badge",
      "Read access to public ledger",
    ],
    ctaAr: "اِبدَأ مَجّانًا",
    ctaEn: "Start free",
  },
  {
    key: "verified_initiator",
    priceUsd: 19,
    priceLabelAr: "١٩$",
    priceLabelEn: "$19",
    cadenceAr: "/شَهر",
    cadenceEn: "/month",
    taglineAr: "أَضِف شارة التَّحَقُّق وَأَدَواتٍ أَكثَر.",
    taglineEn: "Add verified badge and richer tooling.",
    highlightsAr: [
      "كُلّ مَزايا «مُبادِر»",
      "تَحَقُّق يَدَويّ مِن وَثائِقَك",
      "حَتّى ١٠٠ حالة",
      "نِظام إِشعارات أَساسيّ",
      "تَصدير CSV",
    ],
    highlightsEn: [
      "Everything in Initiator",
      "Manual document verification",
      "Up to 100 cases",
      "Basic notifications system",
      "CSV export",
    ],
    ctaAr: "اِشتَرِك",
    ctaEn: "Subscribe",
  },
  {
    key: "local_org",
    priceUsd: 79,
    priceLabelAr: "٧٩$",
    priceLabelEn: "$79",
    cadenceAr: "/شَهر",
    cadenceEn: "/month",
    taglineAr: "لِلمُنَظَّمات المَحَلِّيّة العامِلة عَلى الأَرض.",
    taglineEn: "For local organizations working on the ground.",
    highlightsAr: [
      "كُلّ مَزايا «مُوَثَّق»",
      "حَتّى ١٬٠٠٠ حالة",
      "حَتّى ٥ مُستَخدِمين في الفَريق",
      "لَوحة تَحَقُّق + سَير عَمَل",
      "وِجهة API لِلقِراءة",
    ],
    highlightsEn: [
      "Everything in Verified",
      "Up to 1,000 cases",
      "Up to 5 team users",
      "Verification & workflow board",
      "Read-only API access",
    ],
    ctaAr: "اِشتَرِك",
    ctaEn: "Subscribe",
    highlight: true,
  },
  {
    key: "national_ngo",
    priceUsd: 299,
    priceLabelAr: "٢٩٩$",
    priceLabelEn: "$299",
    cadenceAr: "/شَهر",
    cadenceEn: "/month",
    taglineAr: "لِلمُنَظَّمات الوَطَنيّة وَالمَنَصّات الإِقليميّة.",
    taglineEn: "For national NGOs and regional platforms.",
    highlightsAr: [
      "كُلّ مَزايا «مَحَلِّيّ»",
      "حَالات غَير مَحدودة",
      "حَتّى ٢٥ مُستَخدِمًا",
      "API كامِل (قِراءة وَكِتابة)",
      "تَصدير DID + شَهادات W3C",
      "Stripe Connect لِلتَّبَرُّعات",
    ],
    highlightsEn: [
      "Everything in Local",
      "Unlimited cases",
      "Up to 25 users",
      "Full API (read + write)",
      "DID export + W3C credentials",
      "Stripe Connect for donations",
    ],
    ctaAr: "اِشتَرِك",
    ctaEn: "Subscribe",
  },
  {
    key: "international",
    priceUsd: 999,
    priceLabelAr: "٩٩٩$",
    priceLabelEn: "$999",
    cadenceAr: "/شَهر",
    cadenceEn: "/month",
    taglineAr: "لِلوَكالات الدَّوليّة وَالاِئتِلافات الكُبرى.",
    taglineEn: "For international agencies and major coalitions.",
    highlightsAr: [
      "كُلّ مَزايا «وَطَنيّ»",
      "مُستَخدِمون غَير مَحدودين",
      "اِتِّفاقيّة مُستَوى خِدمة (SLA)",
      "Webhooks مُتَقَدِّمة",
      "تَدقيق مُستَقِلّ سَنَوِيّ",
      "بَيانات احتِياطيّة جُغرافيّة",
    ],
    highlightsEn: [
      "Everything in National",
      "Unlimited users",
      "Service-level agreement (SLA)",
      "Advanced webhooks",
      "Annual independent audit",
      "Geo-redundant backups",
    ],
    ctaAr: "تَواصَل مَعَنا",
    ctaEn: "Contact us",
  },
  {
    key: "sovereign",
    priceUsd: 0,
    priceLabelAr: "حَسَب الاِتِّفاق",
    priceLabelEn: "Custom",
    cadenceAr: "",
    cadenceEn: "",
    taglineAr: "لِلجِهات السِّيادِيّة وَالحُكوميّة وَالأُمَم المُتَّحِدة.",
    taglineEn: "For sovereign, governmental, and UN entities.",
    highlightsAr: [
      "كُلّ مَزايا «دَوليّ»",
      "اِستِضافة مُعَزَّلة",
      "نَطاق مُخَصَّص + هُوِيّة بَصَريّة",
      "تَكامُل أَنظِمة سِجِلّ مَدَنيّ",
      "دَعم مُخَصَّص ٢٤/٧",
      "اِتِّفاقيّة سِيادة بَيانات",
    ],
    highlightsEn: [
      "Everything in International",
      "Isolated dedicated hosting",
      "Custom domain + branding",
      "Civil registry integrations",
      "Dedicated 24/7 support",
      "Data sovereignty agreement",
    ],
    ctaAr: "تَواصَل مَعَنا",
    ctaEn: "Contact us",
  },
];

interface ComparisonRow {
  labelAr: string;
  labelEn: string;
  values: Record<TierKey, string | boolean>;
}

const COMPARISON: ComparisonRow[] = [
  {
    labelAr: "صَفحة عامّة لِلمُنَظَّمة",
    labelEn: "Public organization page",
    values: {
      initiator: true,
      verified_initiator: true,
      local_org: true,
      national_ngo: true,
      international: true,
      sovereign: true,
    },
  },
  {
    labelAr: "شارة الثِّقة",
    labelEn: "Trust badge",
    values: {
      initiator: "Initiator",
      verified_initiator: "Verified",
      local_org: "Local",
      national_ngo: "National",
      international: "International",
      sovereign: "Sovereign",
    },
  },
  {
    labelAr: "حَدّ الحالات",
    labelEn: "Case limit",
    values: {
      initiator: "25",
      verified_initiator: "100",
      local_org: "1,000",
      national_ngo: "∞",
      international: "∞",
      sovereign: "∞",
    },
  },
  {
    labelAr: "أَعضاء الفَريق",
    labelEn: "Team members",
    values: {
      initiator: "1",
      verified_initiator: "2",
      local_org: "5",
      national_ngo: "25",
      international: "∞",
      sovereign: "∞",
    },
  },
  {
    labelAr: "تَحَقُّق يَدَويّ",
    labelEn: "Manual verification",
    values: {
      initiator: false,
      verified_initiator: true,
      local_org: true,
      national_ngo: true,
      international: true,
      sovereign: true,
    },
  },
  {
    labelAr: "API لِلقِراءة",
    labelEn: "Read API",
    values: {
      initiator: false,
      verified_initiator: false,
      local_org: true,
      national_ngo: true,
      international: true,
      sovereign: true,
    },
  },
  {
    labelAr: "API لِلكِتابة + Webhooks",
    labelEn: "Write API + webhooks",
    values: {
      initiator: false,
      verified_initiator: false,
      local_org: false,
      national_ngo: true,
      international: true,
      sovereign: true,
    },
  },
  {
    labelAr: "تَصدير DID + شَهادات W3C",
    labelEn: "DID export + W3C credentials",
    values: {
      initiator: false,
      verified_initiator: false,
      local_org: false,
      national_ngo: true,
      international: true,
      sovereign: true,
    },
  },
  {
    labelAr: "Stripe Connect",
    labelEn: "Stripe Connect",
    values: {
      initiator: false,
      verified_initiator: false,
      local_org: false,
      national_ngo: true,
      international: true,
      sovereign: true,
    },
  },
  {
    labelAr: "اِتِّفاقيّة مُستَوى خِدمة (SLA)",
    labelEn: "Service-level agreement",
    values: {
      initiator: false,
      verified_initiator: false,
      local_org: false,
      national_ngo: false,
      international: true,
      sovereign: true,
    },
  },
  {
    labelAr: "اِستِضافة مُعَزَّلة وَنَطاق مُخَصَّص",
    labelEn: "Dedicated hosting + custom domain",
    values: {
      initiator: false,
      verified_initiator: false,
      local_org: false,
      national_ngo: false,
      international: false,
      sovereign: true,
    },
  },
];

export default function Pricing() {
  const { isRtl } = useLanguage();
  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "خِطَط الاِشتِراك" : "Subscription tiers"}
          </span>
          <h1 className="mt-5 text-display-2 text-foreground max-w-3xl mx-auto text-balance">
            {isRtl
              ? "بُنية تَحتيّة لِلثِّقة الإِنسانيّة، عَلى مَقاسِك."
              : "Humanitarian trust infrastructure, sized to you."}
          </h1>
          <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {isRtl
              ? "خَمس مُستَوَيات (زائِد مُبادِر مَجّانيّ) — مِن مُتَطَوِّع وَحيد إِلى وَكالة سِيادِيّة. كُلّ مُستَوى يُضيف شَفافيّة وَأَدَواتٍ، لَيس قُيودًا."
              : "Five tiers (plus a free Initiator) — from a single volunteer to a sovereign agency. Each tier adds transparency and tools, not restrictions."}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-12 sm:py-16">
        <div className="container mx-auto max-w-6xl">
          {/* Honest intro — not SaaS for profit */}
          <div className="mx-auto max-w-2xl text-center mb-12 rounded-2xl border border-[hsl(44_96%_60%)]/25 bg-[hsl(44_96%_60%)]/[0.06] p-6" data-testid="pricing-intro">
            <p className="text-base text-muted-foreground leading-relaxed text-pretty">
              {isRtl
                ? "بنّاؤو فلسطين ليست SaaS للربح — بل بنيةٌ تحتية للثقة الإنسانية. خطط الاشتراك تُموّل التشغيل والفريق الميداني، لا الأرباح."
                : "BuildersPalestine is not for-profit SaaS — it is trust infrastructure for humanity. Subscriptions fund operations and the field team, not profit."}
              <span className="mt-2 block font-medium text-[hsl(38_60%_42%)] dark:text-[hsl(44_96%_64%)]">
                {isRtl ? "كلّ دولارٍ تدفعه يظهر على السجلّ العلني." : "Every dollar you pay shows on the public ledger."}
              </span>
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="pricing-grid">
            {PLANS.map((plan) => {
              const meta = TIER_META[plan.key];
              const Icon = meta.icon;
              const highlights = isRtl ? plan.highlightsAr : plan.highlightsEn;
              return (
                <article
                  key={plan.key}
                  className={`relative flex flex-col rounded-2xl border bg-card p-6 rc-lift card-hover-glow ${
                    plan.highlight
                      ? "border-primary/40 shadow-md ring-1 ring-primary/20 glow-primary"
                      : "border-border/60"
                  }`}
                  style={{ borderTopWidth: "4px", borderTopColor: TIER_ACCENT[plan.key] }}
                  data-testid={`pricing-card-${plan.key}`}
                >
                  {plan.highlight && (
                    <span className="absolute -top-3 start-6 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground">
                      {isRtl ? "الأَكثَر شُيوعًا" : "Most popular"}
                    </span>
                  )}
                  <div className="flex items-center gap-2 mb-3">
                    <Icon className="h-5 w-5 text-primary" aria-hidden />
                    <TierBadge tier={plan.key} isRtl={isRtl} showIcon={false} />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground">
                    {isRtl ? meta.ar : meta.en}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground leading-relaxed min-h-[2.5rem]">
                    {isRtl ? plan.taglineAr : plan.taglineEn}
                  </p>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-foreground tracking-tight">
                      {isRtl ? plan.priceLabelAr : plan.priceLabelEn}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {isRtl ? plan.cadenceAr : plan.cadenceEn}
                    </span>
                  </div>
                  <ul className="mt-5 space-y-2 text-sm text-foreground/90 flex-1">
                    {highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="h-4 w-4 mt-0.5 text-primary shrink-0" aria-hidden />
                        <span className="leading-relaxed">{h}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-6">
                    {plan.priceUsd === 0 && plan.key === "initiator" ? (
                      <Button asChild className="w-full" data-testid={`pricing-cta-${plan.key}`}>
                        <Link href="/register">
                          {isRtl ? plan.ctaAr : plan.ctaEn}
                        </Link>
                      </Button>
                    ) : plan.key === "international" || plan.key === "sovereign" ? (
                      <Button
                        asChild
                        variant="outline"
                        className="w-full"
                        data-testid={`pricing-cta-${plan.key}`}
                      >
                        <Link href="/for-partners">
                          {isRtl ? plan.ctaAr : plan.ctaEn}
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        asChild
                        variant={plan.highlight ? "default" : "outline"}
                        className="w-full"
                        data-testid={`pricing-cta-${plan.key}`}
                      >
                        <Link href="/register">
                          {isRtl ? plan.ctaAr : plan.ctaEn}
                        </Link>
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Comparison */}
          <section className="mt-16">
            <h2 className="text-display-3 text-foreground mb-6 text-balance">
              {isRtl ? "مُقارَنة شامِلة" : "Full comparison"}
            </h2>
            <div className="overflow-x-auto rounded-2xl border bg-card">
              <table className="w-full text-sm" data-testid="pricing-comparison">
                <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-start sticky start-0 bg-muted/40 min-w-[200px]">
                      {isRtl ? "الميزة" : "Feature"}
                    </th>
                    {TIER_KEYS.map((k) => (
                      <th key={k} className="px-3 py-3 text-center min-w-[120px]">
                        {isRtl ? TIER_META[k].shortAr : TIER_META[k].shortEn}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {COMPARISON.map((row, i) => (
                    <tr key={i} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium text-foreground sticky start-0 bg-card">
                        {isRtl ? row.labelAr : row.labelEn}
                      </td>
                      {TIER_KEYS.map((k) => {
                        const v = row.values[k];
                        return (
                          <td key={k} className="px-3 py-3 text-center text-foreground/80">
                            {typeof v === "boolean" ? (
                              v ? (
                                <Check className="h-4 w-4 text-primary inline" aria-hidden />
                              ) : (
                                <Minus className="h-4 w-4 text-muted-foreground/40 inline" aria-hidden />
                              )
                            ) : (
                              <span className="text-xs">{v}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-16 grid gap-4 sm:grid-cols-2">
            <Link
              href="/trust/score-explained"
              className="group rounded-2xl border border-border/60 bg-card p-6 rc-lift card-hover-glow"
              data-testid="pricing-link-score"
            >
              <h3 className="text-base font-semibold text-foreground mb-1">
                {isRtl ? "كَيف يُحسَب درَجة الثِّقة؟" : "How is the trust score calculated?"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {isRtl
                  ? "سَبعة مَحاوِر شَفّافة تُحَدِّد مُستَوى الثِّقة لِكُلّ مُنَظَّمة."
                  : "Seven transparent axes determine each organization's trust level."}
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
                {isRtl ? "اِقرَأ التَّفاصيل" : "Read details"}
                <ArrowRight className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
              </span>
            </Link>
            <Link
              href="/trust/leaderboard"
              className="group rounded-2xl border border-border/60 bg-card p-6 rc-lift card-hover-glow"
              data-testid="pricing-link-leaderboard"
            >
              <h3 className="text-base font-semibold text-foreground mb-1">
                {isRtl ? "لَوحة المُنَظَّمات الأَكثَر ثِقة" : "Top trusted organizations"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {isRtl
                  ? "أَفضَل ٥٠ مُنَظَّمة حَسَب درَجة الثِّقة الحَيّة."
                  : "Top 50 organizations by live trust score."}
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
                {isRtl ? "اِفتَح اللَّوحة" : "Open leaderboard"}
                <ArrowRight className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
              </span>
            </Link>
          </section>

          {/* Dignity guarantee */}
          <div className="mt-20 text-center max-w-3xl mx-auto" data-testid="pricing-guarantee">
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="h-px flex-1 bg-border" />
              <span className="text-[hsl(44_96%_56%)] text-xl" aria-hidden>⟡</span>
              <div className="h-px flex-1 bg-border" />
            </div>
            <h3 className="text-display-3 text-foreground text-balance">{isRtl ? "ضمانٌ لن نتراجع عنه" : "A guarantee we won't walk back"}</h3>
            <p className="mt-3 text-muted-foreground leading-relaxed text-pretty">
              {isRtl
                ? "لن نوقف حسابات المتضرّرين أبداً — حتى لو انتهت الخطة أو انقطع الدفع. المساعدة لا تنتظر الفواتير، والكرامة لا تُباع بالاشتراك."
                : "We will never suspend the accounts of those in need — even if a plan ends or payment stops. Aid does not wait for invoices, and dignity is not sold by subscription."}
            </p>
          </div>

          {/* FAQ */}
          <div className="mt-16 max-w-3xl mx-auto" data-testid="pricing-faq">
            <h3 className="text-display-3 text-foreground text-center text-balance mb-8">{isRtl ? "أسئلةٌ شائعة" : "Frequently asked"}</h3>
            <div className="divide-y divide-border border-t border-border">
              {[
                { qAr: "هل بياناتي تُباع لمموّلي الخطّة؟", qEn: "Is my data sold to plan funders?", aAr: "لا، مطلقاً. سياسة عدم بيع البيانات مكتوبةٌ في الكود ومفتوحة المصدر — يمكنك التحقّق بنفسك.", aEn: "No, never. The no-data-sale policy is written into the code and open-source — verify it yourself." },
                { qAr: "ماذا يحدث إذا انتهى اشتراكي؟", qEn: "What happens when my subscription ends?", aAr: "تنتقل تلقائياً للخطّة المجانية. بياناتك وهويتك وسجلّاتك محفوظة — لا شيء يُحذف.", aEn: "You move automatically to the free plan. Your data, identity, and records are kept — nothing is deleted." },
                { qAr: "هل تحصل المنظمات الصغيرة على دعمٍ أو تخفيض؟", qEn: "Can small organizations get support or a discount?", aAr: "نعم. نُقيّم كل حالة بشفافية. تواصل معنا على hello@builderspalestine.com وسنجد حلاً مناسباً.", aEn: "Yes. We assess each case transparently. Email hello@builderspalestine.com and we'll find a fit." },
                { qAr: "أين تذهب إيرادات الاشتراكات؟", qEn: "Where does subscription revenue go?", aAr: "100% لتشغيل الخوادم والفريق الميداني والتطوير. التوزيع التفصيلي على دفتر الحسابات العام.", aEn: "100% to servers, the field team, and development. The detailed breakdown is on the public ledger." },
              ].map((f) => (
                <details key={f.qEn} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-foreground">
                    <span>{isRtl ? f.qAr : f.qEn}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="mt-3 text-sm text-muted-foreground leading-relaxed text-pretty">{isRtl ? f.aAr : f.aEn}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
