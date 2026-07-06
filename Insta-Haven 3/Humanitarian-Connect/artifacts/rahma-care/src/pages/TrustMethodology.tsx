import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";
import { useLanguage } from "@/lib/i18n";
import { BookOpen } from "lucide-react";

interface MetricRule {
  key: string;
  ar: { label: string; counts: string; excludes: string };
  en: { label: string; counts: string; excludes: string };
}

const METRIC_RULES: MetricRule[] = [
  {
    key: "cases_open",
    ar: {
      label: "الحالات المَفتوحة",
      counts: "كُلّ حالة في حالة: مُقَدَّمة، قَيد الفَرز، مُسنَدة، مَقبولة، في الطَريق، أَو في المَوقِع.",
      excludes: "لا نَعُدّ الحالات المَرفوضة، المَسحوبة، أَو المُكتَمِلة.",
    },
    en: {
      label: "Open cases",
      counts: "Any case in status: submitted, triaged, assigned, accepted, en route, or on scene.",
      excludes: "We exclude rejected, withdrawn, or completed cases.",
    },
  },
  {
    key: "orgs_verified",
    ar: {
      label: "المُنَظَّمات المُوَثَّقة",
      counts: "المُنَظَّمات التي راجَعها فَريقُنا، تَأَكَّدنا مِن وَثائِقها، وَهِيَ نَشِطة الآن.",
      excludes: "لا نَعُدّ التَّسجيلات قَيد المُراجَعة، المُعَلَّقة، أَو المُلغاة.",
    },
    en: {
      label: "Verified organizations",
      counts: "Organizations whose documents we reviewed and that are currently active.",
      excludes: "Pending, suspended, or revoked registrations are not counted.",
    },
  },
  {
    key: "services_active",
    ar: {
      label: "خِدمات نَشِطة",
      counts: "نِقاط خِدمة (طَعام، ماء، طِبّ، مَلجَأ) حُدِّثَت بَياناتُها خِلال آخِر ٢٤ ساعة.",
      excludes: "النِّقاط التي لَم تُحَدَّث مُنذ أَكثَر مِن يَوم تُعتَبَر «غَير مُؤَكَّدة» وَتَختَفي مِن العَدّ الحَيّ.",
    },
    en: {
      label: "Active services",
      counts: "Service points (food, water, medical, shelter) updated within the last 24 hours.",
      excludes: "Points stale beyond 24h are treated as unconfirmed and drop from the live count.",
    },
  },
  {
    key: "aid_delivered_today",
    ar: {
      label: "مُساعَدات سُلِّمَت اليوم",
      counts: "الحالات التي تَحَوَّلَت إِلى «سُلِّمَت» أَو «مُوَثَّقة» مُنذ مُنتَصَف اللَّيل (تَوقيت غَزّة).",
      excludes: "لا نَحسُب الوُعود، التَّعَهُّدات، أَو الشَّحَنات في الطَّريق.",
    },
    en: {
      label: "Aid delivered today",
      counts: "Cases moved to delivered or verified status since local midnight (Gaza time).",
      excludes: "Pledges, promised aid, or shipments still in transit are not counted.",
    },
  },
  {
    key: "response_time_avg",
    ar: {
      label: "مُتَوَسِّط زَمَن الاِستِجابة",
      counts: "الفارِق بَينَ وَقت تَقديم الحالة وَأَوَّل إِجراء مَوثَّق عَلَيها، عَلى مَدى آخِر ٧ أَيَّام.",
      excludes: "نَستَثني الحالات التي لَم تَتَلَقَّ أَيّ إِجراء بَعد، حَتّى لا تُشَوِّش المُتَوَسِّط.",
    },
    en: {
      label: "Average response time",
      counts: "Time between case submission and first logged action, averaged over the last 7 days.",
      excludes: "Cases that received no action yet are excluded so they don't skew the mean.",
    },
  },
  {
    key: "martyrs_verified",
    ar: {
      label: "أَسماء شُهَداء مُوَثَّقة",
      counts: "أَسماء أُكِّدَت مِن مَصدَرَين مُستَقِلَّين عَلى الأَقَلّ (مَثَلًا وَزارة الصِحَّة + شاهِد مَيدانيّ).",
      excludes: "البَلاغات الفَرديّة غَير المَقطوعة، أَو الأَسماء قَيد المُراجَعة، لا تَدخُل العَدّ.",
    },
    en: {
      label: "Verified martyr names",
      counts: "Names confirmed by at least two independent sources (e.g., MoH list + field witness).",
      excludes: "Single-source reports and names still under review are not counted.",
    },
  },
];

const CONFIDENCE_DEFS: Array<{ key: string; ar: string; en: string }> = [
  {
    key: "confirmed",
    ar: "مَصدَران مُستَقِلَّان عَلى الأَقَلّ، أَو سِجِلّ نِظاميّ مَع مُراجَعة بَشَريّة.",
    en: "At least two independent sources, or a system record validated by human review.",
  },
  {
    key: "partial",
    ar: "مَصدَر واحِد مَوثوق، لَكِن لَم يُؤَكَّد مِن طَرَف ثانٍ بَعد.",
    en: "One trusted source, not yet corroborated by a second party.",
  },
  {
    key: "unconfirmed",
    ar: "بَلاغ أَوَّليّ أَو تَقدير، لَم تَكتَمِل خُطوات التَّحَقُّق.",
    en: "Initial report or estimate; verification steps incomplete.",
  },
  {
    key: "disputed",
    ar: "تَلَقَّينا اِعتِراضًا عامًّا أَو دَليلًا مُضادًّا، وَالقيمة قَيد المُراجَعة العَلَنيّة.",
    en: "We received a public challenge or counter-evidence; the value is under public review.",
  },
];

export default function TrustMethodology() {
  const { isRtl } = useLanguage();
  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-4xl px-4 sm:px-6 py-12 sm:py-16">
          <PageHeader
            className="mb-4"
            crumbs={[
              { label: isRtl ? "الرئيسية" : "Home", href: "/" },
              { label: isRtl ? "غُرفة الثِّقة" : "Trust Room", href: "/trust" },
              { label: isRtl ? "المَنهَجيّة" : "Methodology" },
            ]}
          />
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            <BookOpen className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "المَنهَجيّة" : "Methodology"}
          </span>
          <h1 className="mt-4 text-display-2 text-balance text-foreground">
            {isRtl ? "كَيفَ نَعُدّ — وَما لا نَعُدُّه" : "How we count — and what we don't"}
          </h1>
          <p className="mt-4 text-base text-muted-foreground leading-relaxed">
            {isRtl
              ? "هَذِه الصَفحة تَشرَح قَواعِد العَدّ خَلف كُلّ رَقم في غُرفة الثِّقة. نَعتَقِد أَنَّ الشَّفافيّة لَيسَت رَقمًا كَبيرًا، بَل قاعِدة واضِحة يُمكِنُك تَدقيقُها."
              : "This page explains the counting rules behind every number in the Trust Room. We believe transparency isn't a big number — it's a clear rule you can audit."}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10">
        <div className="container mx-auto max-w-4xl space-y-12">
          <section>
            <h2 className="text-xl font-semibold text-foreground mb-4">
              {isRtl ? "قَواعِد العَدّ لِكُلّ مِقياس" : "Counting rules per metric"}
            </h2>
            <div className="space-y-4">
              {METRIC_RULES.map((m) => {
                const t = isRtl ? m.ar : m.en;
                return (
                  <article key={m.key} className="rounded-2xl border bg-card p-5">
                    <h3 className="text-base font-semibold text-foreground mb-2">{t.label}</h3>
                    <div className="text-sm text-foreground space-y-2 leading-relaxed">
                      <p>
                        <strong className="text-emerald-700 dark:text-emerald-400">
                          {isRtl ? "نَعُدّ: " : "We count: "}
                        </strong>
                        {t.counts}
                      </p>
                      <p>
                        <strong className="text-rose-700 dark:text-rose-400">
                          {isRtl ? "لا نَعُدّ: " : "We don't count: "}
                        </strong>
                        {t.excludes}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground mb-4">
              {isRtl ? "ما لا نَعُدُّه أَبَدًا" : "What we never count"}
            </h2>
            <div className="rounded-2xl border bg-card p-5 space-y-3 text-sm text-foreground leading-relaxed">
              <p>
                {isRtl
                  ? "• تَقاريرَ الضَّحايا غَير المُتَحَقَّق مِنها مِن مَصدَر مُستَقِلّ ثانٍ."
                  : "• Casualty reports without a second independent source."}
              </p>
              <p>
                {isRtl
                  ? "• الحاجات المُبَلَّغ عَنها بِدون اِسم مُتَطَوِّع أَو هاتِف يُمكِن التَّواصُل بِه."
                  : "• Needs reported without a contactable volunteer or phone number."}
              </p>
              <p>
                {isRtl
                  ? "• المُساعَدات المَوعودة عَلى الإِنتَرنَت لَكِنَّها لَم تَدخُل خَطّ التَّوزيع الفِعليّ."
                  : "• Aid promised online but never entered the distribution pipeline."}
              </p>
              <p>
                {isRtl
                  ? "• التَّقديرات الإِعلاميّة العامّة (نَستَخدِمها كَسِياق لا كَأَرقام نِظام)."
                  : "• Aggregate media estimates (used as context, never as system numbers)."}
              </p>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground mb-4">
              {isRtl ? "مُستَوَيات الثِّقة" : "Confidence levels"}
            </h2>
            <div className="overflow-x-auto rounded-2xl border bg-card">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-start">{isRtl ? "المُستَوى" : "Level"}</th>
                    <th className="px-4 py-3 text-start">{isRtl ? "التَّعريف" : "Definition"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {CONFIDENCE_DEFS.map((c) => (
                    <tr key={c.key}>
                      <td className="px-4 py-3 font-medium text-foreground capitalize">{c.key}</td>
                      <td className="px-4 py-3 text-foreground/80 leading-relaxed">{isRtl ? c.ar : c.en}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-foreground mb-4">
              {isRtl ? "لِماذا اِختَرنا هَذِه الطَّريقة" : "Why these methods"}
            </h2>
            <div className="rounded-2xl border bg-card p-5 text-sm text-foreground leading-relaxed space-y-3">
              <p>
                {isRtl
                  ? "نَعمَل في بيئة الأَرقام فيها مَوضوع سِياسة. الرَّقم المُبالَغ بِه يُسبِّب فُقدان الثِّقة بِسُرعة، وَالرَقم المُتَحَفِّظ يُؤَدّي إِلى نَقص اِستِجابة. اِختَرنا قَواعِد ضَيِّقة وَمَكشوفة لِكُلّ مِقياس بَدَلًا مِن إِخفاء الفَرضيّات في خَلفيّة النِّظام."
                  : "We operate in an environment where numbers are political. Inflated figures destroy trust fast; understated figures starve the response. We chose narrow, public rules per metric instead of hiding assumptions in backend code."}
              </p>
              <p>
                {isRtl
                  ? "كُلّ مِقياس لَه سَجِلّ تَغييرات قابِل لِلتَّفتيش، وَكُلّ تَعديل يَتِمّ تَوقيعُه بِاِسم المَسؤول داخِل النِّظام. لا تَتَغَيَّر الأَرقام صامِتةً."
                  : "Every metric carries an auditable change log, and every edit is signed by the operator within the system. Numbers never change silently."}
              </p>
              <p>
                {isRtl
                  ? "إِذا اِكتَشَفتَ خَطَأً، اِفتَح اِعتِراضًا عَلى الرَّقم — سَيَظهَر اِعتِراضُك عَلَنًا (مَعَ إِخفاء بَريدك)، وَنَلتَزِم بِالرَّدّ."
                  : "If you spot an error, open a public challenge — it will appear publicly (with your email hidden) and we commit to respond."}
              </p>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
