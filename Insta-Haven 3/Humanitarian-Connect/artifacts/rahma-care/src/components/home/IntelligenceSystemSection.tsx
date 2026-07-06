import React from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import { ShieldCheck, Compass, MapPin, ArrowLeft, ArrowRight } from "lucide-react";

// Phoenix P2 — Surface the three "intelligence & coordination" pillars
// of the platform on Home, so first-time visitors can see WHY the OS
// exists, not just HOW to file a request. Each card links to the pillar
// it represents and uses honest, scoped language (no overstatement).

interface Pillar {
  icon: typeof ShieldCheck;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  href: string;
  ctaAr: string;
  ctaEn: string;
  tone: string;
  iconBg: string;
  testid: string;
}

const PILLARS: Pillar[] = [
  {
    icon: ShieldCheck,
    titleAr: "غُرفة الثِّقة",
    titleEn: "Trust Room",
    descAr:
      "كُلّ ما تَراه مَعروض مَعَ مَصدَرِه وحالَتِه. ما لَيسَ مُؤَكَّدًا نَقولُه صَراحَةً.",
    descEn:
      "Everything you see comes with its source and state. What isn't confirmed, we say so plainly.",
    href: "/trust-room",
    ctaAr: "اِفتَح الغُرفة",
    ctaEn: "Open the room",
    tone: "from-emerald-500/12 to-emerald-500/4",
    iconBg: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    testid: "intel-pillar-trust-room",
  },
  {
    icon: Compass,
    titleAr: "خَريطة القَرار",
    titleEn: "Decision Map",
    descAr:
      "أَين الفَجَوات، أَين البَلاغات النَّشِطة، وما الذي يَنتَظِر قَرارًا — لِلمانِحين والمُنَسِّقين.",
    descEn:
      "Where the gaps are, which alerts are active, and what is waiting on a decision — for funders and coordinators.",
    href: "/decision-map",
    ctaAr: "اعرِض الخَريطة",
    ctaEn: "View the map",
    tone: "from-sky-500/12 to-sky-500/4",
    iconBg: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
    testid: "intel-pillar-decision-map",
  },
  {
    icon: MapPin,
    titleAr: "دَليل الخَدَمات الحَيّة",
    titleEn: "Live Services Map",
    descAr:
      "تَجريبيّ — البُنية جاهِزة، نَعمَل مَع مُستَجيبين مَحَلّيّين لِإِدخال مَواقِع المياه والمَأوى والرِعاية الصِحّيّة.",
    descEn:
      "Pilot — infrastructure ready. Working with local responders to onboard water, shelter, and health care locations.",
    href: "/live-services",
    ctaAr: "اِطَّلِع على الدَليل",
    ctaEn: "View the directory",
    tone: "from-amber-500/12 to-amber-500/4",
    iconBg: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
    testid: "intel-pillar-live-services",
  },
];

export default function IntelligenceSystemSection() {
  const { dir, isRtl } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <section
      className="py-12 sm:py-16 border-b border-border/40 bg-muted/20"
      data-testid="intelligence-system-section"
    >
      <div className="container mx-auto max-w-7xl px-5 lg:px-8">
        <div className="max-w-3xl mb-12 sm:mb-14">
          <div className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground mb-4">
            <span aria-hidden>◇</span>
            {isRtl ? "نِظام الذَّكاء والتَّنسيق" : "Intelligence & coordination layer"}
          </div>
          <h2 className="text-3xl sm:text-4xl font-bold leading-tight text-foreground">
            {isRtl
              ? "ثَلاث غُرَف تَكشِف ما الذي يَجري — بِصِدق."
              : "Three rooms that show what's happening — honestly."}
          </h2>
          <p className="mt-4 text-base sm:text-lg text-muted-foreground leading-relaxed">
            {isRtl
              ? "لا أَرقامًا مُجَمَّلة، ولا وَعدًا بِالكَمال. كُلّ غُرفة تُظهِر مَصدَرَها، آخِر تَحديث، وما الذي ما زالَ ضِمن خارِطة الطَّريق."
              : "No polished numbers, no claim to perfection. Each room shows its source, last update, and what is still on the roadmap."}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-7">
          {PILLARS.map((p) => {
            const Icon = p.icon;
            return (
              <Link
                key={p.href}
                href={p.href}
                data-testid={p.testid}
                className={`group relative flex flex-col rounded-2xl border border-border bg-gradient-to-br ${p.tone} p-7 lg:p-8 hover:border-foreground/25 transition-colors`}
              >
                <div
                  className={`inline-flex items-center justify-center w-12 h-12 rounded-xl ${p.iconBg} mb-5`}
                >
                  <Icon className="h-6 w-6" aria-hidden />
                </div>
                <h3 className="text-xl sm:text-2xl font-semibold text-foreground leading-snug mb-2">
                  {isRtl ? p.titleAr : p.titleEn}
                </h3>
                <p className="text-sm sm:text-[15px] text-muted-foreground leading-relaxed mb-6 flex-1">
                  {isRtl ? p.descAr : p.descEn}
                </p>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground/85 group-hover:text-foreground">
                  {isRtl ? p.ctaAr : p.ctaEn}
                  <Arrow className="h-4 w-4" aria-hidden />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
