import { useEffect } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { CinematicHero } from "@/components/ui/cinematic-hero";
import {
  ShieldCheck,
  FileCheck2,
  Activity,
  Scale,
  Users2,
  Eye,
  Clock,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface Axis {
  key: string;
  weight: number;
  icon: LucideIcon;
  ar: { title: string; desc: string; how: string };
  en: { title: string; desc: string; how: string };
}

const AXES: Axis[] = [
  {
    key: "verification",
    weight: 20,
    icon: ShieldCheck,
    ar: {
      title: "التَّحَقُّق وَالتَوثيق",
      desc: "هَل الوَثائق التَأسيسيّة مَرفوعة وَمُراجَعة بَشَريًّا؟",
      how: "نَحسِب نِسبة الوَثائق المُتَحَقَّقة إِلى المَطلوبة لِمُستَوى الاِشتِراك.",
    },
    en: {
      title: "Verification & documentation",
      desc: "Are founding documents uploaded and human-reviewed?",
      how: "Ratio of verified documents to those required for the subscription tier.",
    },
  },
  {
    key: "case_outcomes",
    weight: 20,
    icon: FileCheck2,
    ar: {
      title: "نَتائِج الحالات",
      desc: "نِسبة الحالات المَحلولة، وَزَمَن الإِغلاق، وَجَودة التَوثيق.",
      how: "حالات مَحلولة ÷ حالات مَفتوحة، مُعَدَّلة بِمُتَوَسِّط زَمَن الإِغلاق.",
    },
    en: {
      title: "Case outcomes",
      desc: "Resolution rate, time-to-close, and documentation quality.",
      how: "Resolved ÷ opened cases, weighted by mean time-to-close.",
    },
  },
  {
    key: "responsiveness",
    weight: 15,
    icon: Activity,
    ar: {
      title: "سُرعة الاِستِجابة",
      desc: "كَم تَستَغرِق المُنَظَّمة لِلرَدّ عَلى طَلَب أَو إِشعار؟",
      how: "مُتَوَسِّط زَمَن أَوَّل رَدّ عَلى الحالات الجَديدة خِلال آخِر ٣٠ يَومًا.",
    },
    en: {
      title: "Responsiveness",
      desc: "How quickly does the organization reply to a request or alert?",
      how: "Median time-to-first-reply on new cases over the last 30 days.",
    },
  },
  {
    key: "financial_transparency",
    weight: 15,
    icon: Scale,
    ar: {
      title: "الشَّفافيّة الماليّة",
      desc: "هَل التَّبَرُّعات وَالمَصاريف مَنشورة عَلَنيًّا؟",
      how: "وُجود سِجِلّ مالِيّ مَنشور + تَطابُق التَّبَرُّعات المُسَجَّلة في Stripe Connect.",
    },
    en: {
      title: "Financial transparency",
      desc: "Are donations and expenses published publicly?",
      how: "Existence of a public ledger + reconciliation against Stripe Connect.",
    },
  },
  {
    key: "team_strength",
    weight: 10,
    icon: Users2,
    ar: {
      title: "قُوّة الفَريق",
      desc: "عَدَد الأَعضاء النَشطين، تَوَزُّع الأَدوار، وَتَدريبهم.",
      how: "مُستَخدِمون نَشطون آخِر ٧ أَيّام × تَنَوُّع الأَدوار (مُسَجِّل، مُنَسِّق، فاحِص).",
    },
    en: {
      title: "Team strength",
      desc: "Active members, role coverage, and training.",
      how: "Active users in last 7 days × diversity of roles (intake, coordinator, reviewer).",
    },
  },
  {
    key: "public_accountability",
    weight: 10,
    icon: Eye,
    ar: {
      title: "المُحاسَبة العامّة",
      desc: "اِنفِتاح المُنَظَّمة لِلتَّحَدِّيات وَالاِعتِراضات العامّة.",
      how: "نِسبة التَّحَدِّيات المَحلولة في /trust/audit + شَفافيّة سِجِلّ المُراجَعة.",
    },
    en: {
      title: "Public accountability",
      desc: "Openness to public challenges and disputes.",
      how: "Resolved-challenge ratio at /trust/audit + audit log openness.",
    },
  },
  {
    key: "longevity",
    weight: 10,
    icon: Clock,
    ar: {
      title: "العُمر التَشغيليّ",
      desc: "كَم مَضى عَلى عَمَل المُنَظَّمة بِنَشاط مُستَقِرّ؟",
      how: "أَشهُر مِن أَوَّل حالة مَفتوحة، مَع خَصم لِفَترات الجُمود الطَويلة.",
    },
    en: {
      title: "Operational longevity",
      desc: "How long has the organization been active and steady?",
      how: "Months since first opened case, penalized for long inactive stretches.",
    },
  },
];

export default function TrustScoreExplained() {
  const { isRtl, dir } = useLanguage();

  // Title / description / OG are set centrally by RouteMeta (lib/seo.tsx).
  const totalWeight = AXES.reduce((s, a) => s + a.weight, 0);

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={dir}>
      <Navbar />

      <CinematicHero
        testId="score-explained-hero"
        eyebrow={isRtl ? "شَفافيّة الحِساب" : "Transparent scoring"}
        eyebrowIcon={Sparkles}
        title={isRtl ? "كَيف نَحسِب درَجة الثِّقة؟" : "How is the Trust Score calculated?"}
        subtitle={isRtl
          ? "سَبعة مَحاوِر، أَوزانٌ مَنشورة، وَخَوارزميّة مَفتوحة المَصدَر. لا أَسرار، وَلا تَرتيب مَدفوع. الدَرَجة تَتَراوَح بَين ٠ و ١٠٠، وَتُحَدَّث ساعةً بِساعة."
          : "Seven axes, public weights, and an open algorithm. No secrets, no paid placement. The score ranges from 0 to 100 and refreshes hourly."}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-14">
        <div className="container mx-auto max-w-4xl">
          <ol className="space-y-4" data-testid="score-axes">
            {AXES.map((axis, idx) => {
              const copy = isRtl ? axis.ar : axis.en;
              const Icon = axis.icon;
              const pct = (axis.weight / totalWeight) * 100;
              return (
                <li
                  key={axis.key}
                  className="rounded-2xl border border-border bg-card p-5 sm:p-6"
                  data-testid={`score-axis-${axis.key}`}
                >
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" aria-hidden />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <h2 className="text-lg sm:text-xl font-semibold text-foreground">
                          {copy.title}
                        </h2>
                        <span className="ms-auto inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                          {axis.weight}%
                        </span>
                      </div>
                      <p className="mt-2 text-sm sm:text-[15px] text-muted-foreground leading-relaxed">
                        {copy.desc}
                      </p>
                      <div className="mt-3 rounded-lg bg-muted/40 px-3 py-2 text-xs text-foreground/80 leading-relaxed">
                        <span className="font-semibold text-foreground">
                          {isRtl ? "كَيف يُقاس: " : "How it's measured: "}
                        </span>
                        {copy.how}
                      </div>
                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                          aria-hidden
                        />
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          <section className="mt-10 rounded-2xl border bg-card p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-foreground">
              {isRtl ? "صيغة الحِساب" : "The formula"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              {isRtl
                ? "لِكُلّ مُنَظَّمة، نَحسِب لِكُلّ مَحوَر درَجة بَين ٠ و ١٠٠، ثُمّ نَجمَع الدَرَجات مَوزونة بِالنِسَب أَعلاه:"
                : "For each organization, we compute a 0–100 sub-score per axis, then combine them weighted by the percentages above:"}
            </p>
            <pre
              dir="ltr"
              className="mt-4 overflow-x-auto rounded-lg border border-border/60 bg-muted/40 p-4 text-xs font-mono text-foreground/90"
            >
{`trust_score = round(
  0.20 * verification
+ 0.20 * case_outcomes
+ 0.15 * responsiveness
+ 0.15 * financial_transparency
+ 0.10 * team_strength
+ 0.10 * public_accountability
+ 0.10 * longevity
)`}
            </pre>
            <p className="mt-4 text-xs text-muted-foreground leading-relaxed">
              {isRtl
                ? "الكود مَفتوح في `artifacts/api-server/src/lib/trust-score.ts`. أَيّ مُنَظَّمة يُمكِنها مُراجَعة الحِساب الكامِل لَها بِالاِتِّصال بِنُقطة `GET /api/trust-score/:slug`."
                : "Source lives at `artifacts/api-server/src/lib/trust-score.ts`. Any organization can audit its own computation via `GET /api/trust-score/:slug`."}
            </p>
          </section>

          <section className="mt-8 grid gap-4 sm:grid-cols-2">
            <Link
              href="/trust/leaderboard"
              className="group rounded-2xl border bg-card p-6 hover:border-primary/40 hover:shadow-md transition-all"
              data-testid="score-link-leaderboard"
            >
              <h3 className="text-base font-semibold text-foreground mb-1">
                {isRtl ? "اِطَّلِع عَلى اللَّوحة" : "See the leaderboard"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {isRtl
                  ? "أَفضَل ٥٠ مُنَظَّمة بِحَسَب الدَرَجة الحَيّة."
                  : "Top 50 organizations by live score."}
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
                {isRtl ? "اِفتَح اللَّوحة" : "Open leaderboard"}
                <ArrowRight className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
              </span>
            </Link>
            <Link
              href="/pricing"
              className="group rounded-2xl border bg-card p-6 hover:border-primary/40 hover:shadow-md transition-all"
              data-testid="score-link-pricing"
            >
              <h3 className="text-base font-semibold text-foreground mb-1">
                {isRtl ? "خِطَط الاِشتِراك" : "Subscription tiers"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {isRtl
                  ? "كَيف تُؤَثِّر الخِطَط في الأَدَوات وَالحُدود."
                  : "How tiers shape tools and limits."}
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
                {isRtl ? "اِستَكشِف" : "Explore"}
                <ArrowRight className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
              </span>
            </Link>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
