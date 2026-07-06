import React, { useEffect } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import {
  Shield,
  Lock,
  EyeOff,
  Users,
  Clock,
  FileText,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ArrowLeft,
  Heart,
  AlertTriangle,
  Database,
  KeyRound,
  HandHeart,
} from "lucide-react";

type PromiseStatus = "live" | "partial" | "roadmap";

interface Commitment {
  ar: string;
  en: string;
  status: PromiseStatus;
  evidenceAr?: string;
  evidenceEn?: string;
}

interface TrustPromise {
  code: string;
  icon: React.ComponentType<{ className?: string }>;
  ar: { title: string; lede: string };
  en: { title: string; lede: string };
  status: PromiseStatus;
  commitments: Commitment[];
}

const STATUS_META: Record<PromiseStatus, {
  ar: string;
  en: string;
  pillClass: string;
  dotClass: string;
}> = {
  live: {
    ar: "مُلتَزَم بِه الآن",
    en: "Enforced now",
    pillClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  partial: {
    ar: "مُلتَزَم بِه جُزئيًّا",
    en: "Partially enforced",
    pillClass: "bg-amber-50 text-amber-700 border-amber-200",
    dotClass: "bg-amber-500",
  },
  roadmap: {
    ar: "ضِمن خارِطة العَمَل",
    en: "On the roadmap",
    pillClass: "bg-slate-100 text-slate-600 border-slate-200",
    dotClass: "bg-slate-400",
  },
};

function StatusPill({ status, isRtl }: { status: PromiseStatus; isRtl: boolean }) {
  const meta = STATUS_META[status];
  const label = isRtl ? meta.ar : meta.en;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.pillClass}`}
      data-testid={`trust-status-${status}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.dotClass} ${
          status === "live" ? "animate-pulse" : ""
        }`}
        aria-hidden
      />
      {label}
    </span>
  );
}

export default function Trust() {
  const { isRtl, dir } = useLanguage();

  // Title / description / OG are set centrally by RouteMeta (lib/seo.tsx).
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  const promises: TrustPromise[] = [
    {
      code: "P01",
      icon: Database,
      ar: {
        title: "نَطلُب أَقَلّ ما يَلزَم",
        lede: "البَيانات تَلزَم لِلخِدمة، لا لِلتَتَبُّع. لا نَجمَع شَيئًا لا نُقَدِّم بِه قيمة لَك مُباشَرة.",
      },
      en: {
        title: "We ask for the minimum",
        lede: "Data is collected to deliver service, not to profile you. Nothing is gathered unless it directly serves you.",
      },
      status: "live",
      commitments: [
        {
          ar: "نَموذَج طَلَب المُساعَدة لا يَطلُب رَقم هُويّة وَطَنيّة",
          en: "The aid-request form does not ask for a national ID number",
          status: "live",
          evidenceAr: "نَستَخدِم رَمز حالة عَشوائيًّا (RC-XXXX) لِلتَتَبُّع",
          evidenceEn: "We use a random case code (RC-XXXX) for tracking instead",
        },
        {
          ar: "اِسم العائِلة الكامِل اِختِياريّ في عَرض الجِدار العامّ",
          en: "Full family names are optional on the public wall",
          status: "live",
          evidenceAr: "في «كَفالة عائلة» نُخَزِّن رَمز عائلة، لا أَسماء حَقيقيّة",
          evidenceEn: "In Sponsor-a-Family we store a family code, not real names",
        },
        {
          ar: "لا نَطلُب صُوَرًا لِلهُويّة أَو الأَطفال أَو الجُروح",
          en: "We do not ask for photos of ID cards, children, or injuries",
          status: "live",
        },
        {
          ar: "حَقل وَصف الحالة قَصير ومُوَجَّه — لا حُقول مَفتوحة بِلا داعٍ",
          en: "The case description field is short and structured — no open fields without need",
          status: "live",
        },
      ],
    },
    {
      code: "P02",
      icon: EyeOff,
      ar: {
        title: "بَياناتُك لا تُباع وَلا تُشارَك بِغَير إِذنِك",
        lede: "لَن نَبيع، أَو نُؤَجِّر، أَو نُشارِك بَياناتَك مَع طَرَف ثالِث لِأَغراض تَسويقيّة. أَبَدًا.",
      },
      en: {
        title: "Your data is never sold or shared without your consent",
        lede: "We will never sell, rent, or share your data with any third party for marketing. Ever.",
      },
      status: "live",
      commitments: [
        {
          ar: "لا تَتَبُّع تَحليليّ مِن طَرَف ثالِث (Google Analytics, Meta Pixel)",
          en: "No third-party analytics trackers (Google Analytics, Meta Pixel)",
          status: "live",
        },
        {
          ar: "الإِحصاءات العامّة تَكشُف أَرقامًا إِجماليّة فَقَط — لا تَفاصيل أَفراد",
          en: "Public stats expose aggregate counters only — never individual details",
          status: "live",
          evidenceAr: "اِفحَص /system لِتَرى ماذا نَكشُف عَلانية",
          evidenceEn: "See /system to view what we publish openly",
        },
        {
          ar: "إِحالة بَياناتِك إِلى شَريك مُعتَمَد تَتَطَلَّب مُوافَقتك المُسَجَّلة",
          en: "Referring your data to a verified partner requires your recorded consent",
          status: "partial",
          evidenceAr: "نُسَجِّل المُوافَقة في الواجِهة، آليّة الحَجب الكامِل عَلى مُستوى البَيانات قَيد البِناء",
          evidenceEn: "Consent is logged in UI; full data-level enforcement is being built",
        },
        {
          ar: "حَقّ سَحب المُوافَقة في أَيّ وَقت دون فُقدان الأَهليّة",
          en: "Right to withdraw consent at any time without losing eligibility",
          status: "partial",
          evidenceAr: "السَحب يَدَويّ عَبر التَواصُل اليَوم؛ زِرّ ذاتيّ قَيد البِناء",
          evidenceEn: "Withdrawal is manual via contact today; self-serve button is being built",
        },
      ],
    },
    {
      code: "P03",
      icon: Users,
      ar: {
        title: "كُلّ دَور يَرى ما يَلزَم — وَلا شَيء أَكثَر",
        lede: "صَلاحيّات الوُصول مَبنيّة عَلى الدَور، لا عَلى الرُتبة. سِجِلّ المُراجَعة يُسَجِّل كُلّ نَظرة عَلى بَيانات حَسّاسة.",
      },
      en: {
        title: "Every role sees only what it needs — nothing more",
        lede: "Access is role-based, not rank-based. The audit log records every glance at sensitive data.",
      },
      status: "live",
      commitments: [
        {
          ar: "نِظام صَلاحيّات بِثَمانية أَدوار (مُتَلَقّي، مُسَجِّل، فاحِص، مُنَسِّق، شَريك، مُراجِع، مُشرِف، إِداريّ)",
          en: "Role-Based Access Control across 8 distinct roles",
          status: "live",
        },
        {
          ar: "صَفحة الحالة المَفصّلة لا تَفتَح إِلّا لِلمُسَنَد إِلَيه أَو دَور أَعلى",
          en: "Case detail screens open only for the assignee or higher roles",
          status: "live",
        },
        {
          ar: "كُلّ تَغيير حالة، إِسناد، أَو رَفع وَثيقة يُكتَب في سِجِلّ المُراجَعة",
          en: "Every status change, assignment, or document upload is written to the audit log",
          status: "live",
          evidenceAr: "السِجِلّ غَير قابِل لِلتَعديل بَعد الكِتابة",
          evidenceEn: "Log is immutable after write",
        },
        {
          ar: "نَموذَج «مَن رَأى ماذا ومَتى» مُتاح لِلمُشرِف عَلى /dashboard/audit",
          en: "A who-saw-what-and-when view available to supervisors at /dashboard/audit",
          status: "live",
        },
        {
          ar: "سِجِلّ وُصول لِمِلَفِّك: كُلّ فَتح لِسِجِلِّك المَدَنيّ الكامِل (بِتَوقيع مِفتاحِك أَنت) مُسَجَّل وَمَرئيّ لَكَ في صَفحة «مِلفّي» (/my-file)",
          en: "An access log for your file: every opening of your full civil record (signed by your own key) is recorded and visible to you on the My File page (/my-file)",
          status: "live",
          evidenceAr: "سِجِلّ وُصول غَير قابِل لِلتَعديل، يُفتَح بِتَوقيعِك أَنت — يَعمَل كَإِنذار في حال تَسَرُّب عِبارة الاسترداد",
          evidenceEn: "Append-only access log, unlocked by your own signature — doubles as a tripwire if your recovery phrase ever leaks",
        },
      ],
    },
    {
      code: "P04",
      icon: Clock,
      ar: {
        title: "حِفظ البَيانات لِفَترة مَحدودة وَواضِحة",
        lede: "البَيانات تُحفَظ لِأَداء الخِدمة وَلِلمُحاسَبة، لَيس لِلأَبَد. كُلّ نَوع مِن البَيانات لَهُ مُدّة حِفظ مَكتوبة.",
      },
      en: {
        title: "Data is retained for a defined, time-bounded period",
        lede: "Data is kept to deliver service and for accountability — not forever. Every data type has a written retention period.",
      },
      status: "partial",
      commitments: [
        {
          ar: "الحالات المَغلَقة: تُحفَظ ١٢ شَهرًا لِأَغراض التَدقيق ثُمّ تُؤرشَف بِلا أَسماء",
          en: "Closed cases: retained 12 months for audit, then archived without names",
          status: "roadmap",
          evidenceAr: "السياسة مَكتوبة، الأَتمَتة قَيد البِناء",
          evidenceEn: "Policy is written; automation is being built",
        },
        {
          ar: "جَلَسات الدُخول: ١٢ ساعة قَبل اِنتِهاء الصَلاحيّة الإِجباريّة",
          en: "Login sessions: 12-hour mandatory expiry",
          status: "live",
        },
        {
          ar: "رَوابِط الوَثائق المُوَقَّعة في الخِزانة: تَنتَهي صَلاحيّتُها بَعد الاِستِخدام",
          en: "Signed document links in the Vault: expire after use",
          status: "live",
        },
        {
          ar: "سِجِلّ المُراجَعة: يُحفَظ مَدى الحَياة لِلمُحاسَبة وَلا يُمحى",
          en: "Audit log: retained for the platform's lifetime, never deleted",
          status: "live",
        },
        {
          ar: "حَقّ المُستَفيد في طَلَب حَذف بَياناتِه — مَع شَرح أَثَر ذَلِك عَلى حالتِه المَفتوحة",
          en: "Beneficiary right to request data deletion — with clear explanation of impact on open cases",
          status: "partial",
          evidenceAr: "الطَلَب يَدَويّ عَبر فَريق الدَعم اليَوم",
          evidenceEn: "Currently a manual request through the support team",
        },
      ],
    },
    {
      code: "P05",
      icon: XCircle,
      ar: {
        title: "خَمسة وُعود لَن نَكسِرها",
        lede: "هَذِه ليسَت خِيارات مُنتَج، إِنَّها خُطوط حَمراء. إِذا اِنكَسَرَت، فَهَذا فَشَل أَخلاقيّ يَستَحِقّ المُحاسَبة العَلَنيّة.",
      },
      en: {
        title: "Five promises we will not break",
        lede: "These are not product choices. They are red lines. If we break them, it is a moral failure deserving public accountability.",
      },
      status: "live",
      commitments: [
        {
          ar: "لَن نَطلُب أَبَدًا تَبَرُّعًا أَو رَسمًا مِن مُستَفيد لِفَتح حالتِه أَو تَسريعِها",
          en: "We will never ask a beneficiary for a donation or fee to open or expedite their case",
          status: "live",
        },
        {
          ar: "لَن نَستَخدِم أَبَدًا قِصَص المُستَفيدين في حَملات تَسويق دون مُوافَقة كِتابيّة مُحَدَّدة",
          en: "We will never use beneficiary stories in marketing campaigns without specific written consent",
          status: "live",
        },
        {
          ar: "لَن نَرفُض أَبَدًا حالة بِشَكل آليّ — كُلّ رَفض يَتَطَلَّب مُراجَعة بَشَريّة وَسَبَبًا مَكتوبًا",
          en: "We will never auto-reject a case — every rejection requires human review and a written reason",
          status: "live",
        },
        {
          ar: "لَن نُعَدِّل أَبَدًا قَيدًا في سِجِلّ المُراجَعة بَعد كِتابتِه",
          en: "We will never edit an audit-log entry after it has been written",
          status: "live",
        },
        {
          ar: "لَن نَدَّعي أَبَدًا أَنّ مِيزة «مُتاحة» وَهي ضِمن الخارِطة — اِفحَص /system لِلحَقيقة الكامِلة",
          en: 'We will never claim a feature is "live" when it is on the roadmap — check /system for the full truth',
          status: "live",
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-background" dir={dir}>
      <Navbar />
      <div id="main-content" tabIndex={-1} className="outline-none" />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-br from-background via-emerald-50/30 to-background dark:from-background dark:via-emerald-950/10 dark:to-background">
        <div className="container mx-auto max-w-4xl px-5 lg:px-8 py-12 sm:py-16">
          <div className="flex items-center gap-2.5 mb-6">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700"
              data-testid="trust-eyebrow"
            >
              <HandHeart className="h-3.5 w-3.5" aria-hidden />
              {isRtl ? "عَهد الصِدق وَالخُصوصيّة" : "Honesty & Privacy Contract"}
            </span>
          </div>

          <h1
            className="text-display-2 text-foreground text-balance"
            data-testid="trust-title"
          >
            {isRtl
              ? "نَعرِف ما يَكفي لِنَخدِمَك. لا أَكثَر."
              : "We know what is needed to serve you. Nothing more."}
          </h1>

          <p
            className="mt-6 text-lg sm:text-xl text-muted-foreground leading-relaxed text-pretty"
            data-testid="trust-lede"
          >
            {isRtl
              ? "هَذِه الصَفحة لَيسَت سياسة قانونيّة. إِنَّها وَعدٌ تَشغيليّ مَكتوب بِلُغة بَشَريّة. كُلّ بَند مِنها لَهُ حالة واضِحة: مُلتَزَم بِه الآن، أَو جُزئيًّا، أَو ضِمن خارِطة العَمَل. الصِدق هُوَ شَرط الكَرامة."
              : "This is not a legal policy. It is an operational pledge written in human language. Every clause has a clear status: enforced now, partial, or on the roadmap. Honesty is the condition of dignity."}
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-3" data-testid="trust-cross-links">
            <Link
              href="/system"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:border-primary/30 hover:bg-primary/5 transition-colors"
              data-testid="trust-link-system"
            >
              <FileText className="h-4 w-4" aria-hidden />
              {isRtl ? "خَريطة النِظام (الوَظائِف)" : "System map (functional)"}
              <Arrow className="h-3.5 w-3.5" aria-hidden />
            </Link>
            <Link
              href="/security"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:border-primary/30 hover:bg-primary/5 transition-colors"
              data-testid="trust-link-security"
            >
              <Lock className="h-4 w-4" aria-hidden />
              {isRtl ? "الأَمان وَالامتِثال (التِقنيّ)" : "Security & compliance (technical)"}
              <Arrow className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {/* Platform status honesty panel */}
      <section className="border-b border-border/40 bg-muted/20" data-testid="trust-status-panel">
        <div className="container mx-auto max-w-5xl px-5 lg:px-8 py-8">
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
            <div className="flex items-start gap-3 mb-4">
              <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              <h3 className="text-base font-semibold text-foreground">
                {isRtl ? "حالة المِنَصّة — بيتا مَفتوحة" : "Platform status — open beta"}
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-muted-foreground">
              <div>
                <p className="font-medium text-foreground mb-2">
                  {isRtl ? "ما نَلتَزِم بِه الآن:" : "What we enforce now:"}
                </p>
                <ul className="space-y-1.5">
                  <li>{isRtl ? "• حالات حَقيقيّة بِبَيانات حَقيقيّة — لا بَيانات وَهميّة" : "• Real cases with real data — no mock data"}</li>
                  <li>{isRtl ? "• التَحَقُّق الداخِليّ (فَريق العَمَل يُراجِع)" : "• Internal verification (staff reviews)"}</li>
                  <li>{isRtl ? "• تَنقيح المَعلومات الشَخصيّة مِن الواجِهات العامّة" : "• PII redaction from public endpoints"}</li>
                  <li>{isRtl ? "• سِجِلّ مُراجَعة غَير قابِل لِلتَعديل" : "• Immutable audit log"}</li>
                </ul>
              </div>
              <div>
                <p className="font-medium text-foreground mb-2">
                  {isRtl ? "ما لَم نَصِل إِلَيه بَعد:" : "What we have not reached yet:"}
                </p>
                <ul className="space-y-1.5">
                  <li>{isRtl ? "• تَدقيق خارِجيّ مُستَقِلّ" : "• Independent external audit"}</li>
                  <li>{isRtl ? "• تَغطية جُغرافيّة شامِلة لِغَزّة" : "• Full geographic coverage of Gaza"}</li>
                  <li>{isRtl ? "• تَشفير مِن طَرَف إِلى طَرَف لِلمَخزَن" : "• End-to-end encryption for the vault"}</li>
                  <li>{isRtl ? "• إِشعار ذاتيّ عِند كُلّ وُصول لِمِلَفّك" : "• Self-notification on every file access"}</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Promises */}
      <section className="py-10 sm:py-14" data-testid="trust-promises">
        <div className="container mx-auto max-w-5xl px-5 lg:px-8">
          <ol className="space-y-8">
            {promises.map((p, idx) => {
              const Icon = p.icon;
              const promiseCopy = isRtl ? p.ar : p.en;
              const liveCount = p.commitments.filter((c) => c.status === "live").length;
              const partialCount = p.commitments.filter((c) => c.status === "partial").length;
              const roadmapCount = p.commitments.filter((c) => c.status === "roadmap").length;

              return (
                <li
                  key={p.code}
                  className="rounded-2xl border border-border/60 bg-card overflow-hidden rc-lift card-hover-glow"
                  data-testid={`promise-${p.code}`}
                >
                  <div className="border-b border-border bg-muted/30 px-6 py-5 sm:px-8 sm:py-6">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div className="flex items-start gap-4 min-w-0 flex-1">
                        <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <Icon className="h-5 w-5" aria-hidden />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[11px] font-mono font-semibold tracking-wider text-muted-foreground">
                              {p.code}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              · {idx + 1} / {promises.length}
                            </span>
                          </div>
                          <h2 className="font-display text-xl sm:text-2xl font-semibold text-foreground leading-tight">
                            {promiseCopy.title}
                          </h2>
                          <p className="mt-2 text-sm sm:text-[15px] text-muted-foreground leading-relaxed">
                            {promiseCopy.lede}
                          </p>
                        </div>
                      </div>
                      <StatusPill status={p.status} isRtl={isRtl} />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                        {liveCount} {isRtl ? "بَند مُلتَزَم" : "enforced"}
                      </span>
                      {partialCount > 0 && (
                        <>
                          <span aria-hidden>·</span>
                          <span className="inline-flex items-center gap-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
                            {partialCount} {isRtl ? "جُزئيّ" : "partial"}
                          </span>
                        </>
                      )}
                      {roadmapCount > 0 && (
                        <>
                          <span aria-hidden>·</span>
                          <span className="inline-flex items-center gap-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" aria-hidden />
                            {roadmapCount} {isRtl ? "ضِمن الخارِطة" : "on roadmap"}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <ul className="divide-y divide-border" data-testid={`promise-${p.code}-commitments`}>
                    {p.commitments.map((c, ci) => {
                      const text = isRtl ? c.ar : c.en;
                      const evidence = isRtl ? c.evidenceAr : c.evidenceEn;
                      return (
                        <li
                          key={ci}
                          className="px-6 py-4 sm:px-8 sm:py-5"
                          data-testid={`commitment-${p.code}-${ci}`}
                        >
                          <div className="flex items-start gap-3">
                            <div className="flex-shrink-0 mt-0.5">
                              {c.status === "live" ? (
                                <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden />
                              ) : c.status === "partial" ? (
                                <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden />
                              ) : (
                                <Clock className="h-5 w-5 text-slate-400" aria-hidden />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[15px] text-foreground leading-relaxed">{text}</p>
                              {evidence && (
                                <p className="mt-1.5 text-[13px] text-muted-foreground italic leading-relaxed">
                                  {isRtl ? "↳ " : "↳ "}
                                  {evidence}
                                </p>
                              )}
                            </div>
                            <div className="flex-shrink-0">
                              <StatusPill status={c.status} isRtl={isRtl} />
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Accountability */}
      <section className="border-t border-border bg-gradient-to-br from-emerald-950 via-teal-900 to-emerald-900 text-white py-10 sm:py-14" data-testid="trust-accountability">
        <div className="container mx-auto max-w-4xl px-5 lg:px-8">
          <div className="flex items-center gap-2.5 mb-5">
            <Shield className="h-5 w-5 text-emerald-300" aria-hidden />
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-200">
              {isRtl ? "المُحاسَبة" : "Accountability"}
            </span>
          </div>
          <h2 className="text-display-3 text-balance">
            {isRtl
              ? "إِذا اِكتَشَفتَ كَسرًا لِأَيّ مِن هَذِه الوُعود — أَخبِرنا، وَأَخبِر العالَم."
              : "If you find any of these promises broken — tell us, and tell the world."}
          </h2>
          <p className="mt-5 text-lg text-emerald-50/90 leading-relaxed">
            {isRtl
              ? "الصِدق لا يُحرَس مِن الداخِل وَحدَه. كُلّ مُستَفيد، شَريك، صَحَفيّ، أَو فاحِص مُستَقِلّ مَدعُوّ لِيُحاسِبَنا. سَنَنشُر كُلّ خَلَل مادّيّ في صَفحة /system خِلال ٧٢ ساعة مِن اِكتِشافِه."
              : "Honesty is not guarded from the inside alone. Every beneficiary, partner, journalist, or independent auditor is invited to hold us to account. We will publish any material breach on /system within 72 hours of discovery."}
          </p>

          <div className="mt-8 grid sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-emerald-700/50 bg-emerald-950/40 p-5">
              <KeyRound className="h-5 w-5 text-emerald-300 mb-3" aria-hidden />
              <p className="text-sm font-semibold text-white">
                {isRtl ? "تَواصُل آمِن" : "Secure contact"}
              </p>
              <p className="mt-1.5 text-[13px] text-emerald-100/80 leading-relaxed">
                {isRtl
                  ? "اِستَخدِم نَموذَج التَواصُل في صَفحة الشَراكة لِلإِبلاغ المُؤَمَّن"
                  : "Use the contact form on the Partnership page for protected reporting"}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-700/50 bg-emerald-950/40 p-5">
              <Heart className="h-5 w-5 text-emerald-300 mb-3" aria-hidden />
              <p className="text-sm font-semibold text-white">
                {isRtl ? "حِماية المُبَلِّغ" : "Whistleblower protection"}
              </p>
              <p className="mt-1.5 text-[13px] text-emerald-100/80 leading-relaxed">
                {isRtl
                  ? "أَيّ بَلاغ بِنِيّة حَسَنة — حَتّى لَو خاطِئ — مَحميّ مِن أَيّ أَثَر سَلبيّ"
                  : "Any good-faith report — even if mistaken — is protected from any retaliation"}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-600/40 bg-white/5 backdrop-blur-sm p-5 transition-colors hover:bg-white/10">
              <FileText className="h-5 w-5 text-emerald-300 mb-3" aria-hidden />
              <p className="text-sm font-semibold text-white">
                {isRtl ? "نَشر شَفّاف" : "Transparent disclosure"}
              </p>
              <p className="mt-1.5 text-[13px] text-emerald-100/80 leading-relaxed">
                {isRtl
                  ? "كُلّ خَلَل مَنشور عَلى /system مَع التاريخ، المَدى، وَخُطّة الإِصلاح"
                  : "Every breach published on /system with date, scope, and remediation plan"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-border py-10 sm:py-14" data-testid="trust-cta">
        <div className="container mx-auto max-w-3xl px-5 lg:px-8 text-center">
          <h2 className="text-display-3 text-foreground text-balance">
            {isRtl ? "اِبدَأ الخِدمة بِأَمان" : "Start the service safely"}
          </h2>
          <p className="mt-4 text-base text-muted-foreground leading-relaxed">
            {isRtl
              ? "كُلّ ما قَرَأتَه أَعلاه يَنطَبِق مِن أَوّل لَحظة تَفتَح فيها أَيّ خِدمة. لا تَسجيل دُخول إِجباريّ، لا أَسئلة لا حاجة لَها."
              : "Everything you read above applies from the first moment you open any service. No mandatory account, no unnecessary questions."}
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/request-aid"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary text-primary-foreground px-6 py-3 text-sm font-semibold hover:bg-primary/90 transition-colors rc-lift"
              data-testid="trust-cta-request"
            >
              {isRtl ? "اِبدَأ طَلَب مُساعَدة" : "Start an aid request"}
              <Arrow className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href="/track"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground hover:border-primary/30 hover:bg-primary/5 transition-colors"
              data-testid="trust-cta-track"
            >
              {isRtl ? "تَتَبَّع طَلَبًا قائمًا" : "Track an existing request"}
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
