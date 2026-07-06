import React from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import {
  Fingerprint,
  HeartPulse,
  QrCode,
  Hammer,
  FileLock,
  Boxes,
  ArrowLeft,
  ArrowRight,
  Sparkles
} from "lucide-react";

interface SuiteItem {
  icon: typeof Fingerprint;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  href: string;
  ctaAr: string;
  ctaEn: string;
  badgeAr?: string;
  badgeEn?: string;
  glowColor: string; // Tailwind glow classes
  borderColor: string;
}

const SUITE_ITEMS: SuiteItem[] = [
  {
    icon: Fingerprint,
    titleAr: "هويتي (الهوية الرقمية اللامركزية)",
    titleEn: "Howeity (Decentralized Identity)",
    descAr: "طبقة هوية رقمية مشفرة محلياً (W3C VC) قابلة للاسترجاع دون اتصال بالإنترنت باستخدام 12 كلمة مرور مفتاحية لحماية سجلات المستفيدين الإنسانية والطبية.",
    descEn: "Locally encrypted digital identity layer (W3C VC) recoverable offline using a 12-word mnemonic backup to safeguard humanitarian & health records.",
    href: "/howeity",
    ctaAr: "إدارة هويتي الرقمية",
    ctaEn: "Manage Digital Identity",
    badgeAr: "مؤمن بالكامل",
    badgeEn: "Zero-Trust Secure",
    glowColor: "group-hover:shadow-[0_0_20px_rgba(20,184,166,0.15)]",
    borderColor: "group-hover:border-teal-500/30"
  },
  {
    icon: HeartPulse,
    titleAr: "دوائي (تتبع الأدوية وموانع الاستعمال)",
    titleEn: "Dawaee (Clinical Medication System)",
    descAr: "مساعد طبي متقدم لتتبع الجرعات بالصوت، فحص توفر المخزون بالعيادات الميدانية، والتحقق التلقائي الذكي من البدائل الطبية الآمنة وموانع الاستعمال.",
    descEn: "Advanced clinical system for voice dosage tracking, live clinic stock audits, and automatic patient-context checks for safe drug substitutes.",
    href: "/dawaee",
    ctaAr: "مساعد الدواء ومطابقة البدائل",
    ctaEn: "Track Dosage & Substitutes",
    badgeAr: "فحص أمان متقدم",
    badgeEn: "Clinical Safety Check",
    glowColor: "group-hover:shadow-[0_0_20px_rgba(244,63,94,0.15)]",
    borderColor: "group-hover:border-rose-500/30"
  },
  {
    icon: QrCode,
    titleAr: "دوري (تنظيم وإدارة طوابير الرعاية)",
    titleEn: "Dawri (Queue & Patient Flow)",
    descAr: "نظام جدولة المرضى وحجز أدوار العيادات في مناطق النزوح. يتميز بتذاكر رقمية تفاعلية بفتحات قطع ملموسة وماسح ضوئي مدمج مزود ببيانات كاميرا فورية.",
    descEn: "Patient queuing and clinical flow system in camp clinics, featuring interactive visual tickets with physical cuts and live telemetry HUD scanners.",
    href: "/dawri",
    ctaAr: "حجز موعد ومتابعة الدور",
    ctaEn: "Book Appointment & Queue",
    badgeAr: "نقل سريع متاح",
    badgeEn: "Live Queue Telemetry",
    glowColor: "group-hover:shadow-[0_0_20px_rgba(59,130,246,0.15)]",
    borderColor: "group-hover:border-blue-500/30"
  },
  {
    icon: Hammer,
    titleAr: "نظام الإعمار (BuildPermit OS)",
    titleEn: "Rebuild OS (Neighborhood Recovery)",
    descAr: "نظام إعمار الأحياء السكنية المنسق. يتضمن خرائط تتبع أولويات الهدم والترميم المستندة إلى الذكاء الاصطناعي وتتبع إمدادات الإعمار ومواد البناء.",
    descEn: "Coordinated neighborhood reconstruction system. Features AI-driven structural damage priority maps and tracking for rebuilding materials.",
    href: "/rebuild",
    ctaAr: "دخول بوابة الإعمار والمواد",
    ctaEn: "Access Rebuild Portal",
    badgeAr: "مدعوم بالذكاء الاصطناعي",
    badgeEn: "AI Triage Integrated",
    glowColor: "group-hover:shadow-[0_0_20px_rgba(245,158,11,0.15)]",
    borderColor: "group-hover:border-amber-500/30"
  },
  {
    icon: FileLock,
    titleAr: "خزنة المستندات الرقمية المؤمنة",
    titleEn: "Cryptographic Document Vault",
    descAr: "خزنة شخصية مشفرة بالكامل بوضع صفر معرفة (Zero-Knowledge) لتخزين الهويات، شهادات الميلاد، صكوك ملكية العقارات المتضررة، واسترجاعها بكود خاص.",
    descEn: "Zero-knowledge client-side encrypted storage to preserve personal IDs, certificates, and deeds, recoverable securely with your private key.",
    href: "/vault",
    ctaAr: "تأمين واسترجاع المستندات",
    ctaEn: "Open Document Vault",
    badgeAr: "تشفير كامل",
    badgeEn: "AES-GCM Encrypted",
    glowColor: "group-hover:shadow-[0_0_20px_rgba(99,102,241,0.15)]",
    borderColor: "group-hover:border-indigo-500/30"
  },
  {
    icon: Boxes,
    titleAr: "دفتر الحسابات العام وتدقيق السيولة",
    titleEn: "Public Ledger & Financial Auditor",
    descAr: "نظام تدقيق الشفافية المالية الموزعة. يتيح تتبع شحنات الإغاثة والمصروفات بالعملات المتعددة (دولار، يورو، شيكل)، مدعوماً بختم التوقيع الرقمي للأمان.",
    descEn: "Distributed financial transparency system. Supports multi-currency ledger audits (USD, EUR, ILS) secured with cryptographic block signature seals.",
    href: "/ledger",
    ctaAr: "التحقق من دفتر الشفافية المالي",
    ctaEn: "Verify Public Ledger",
    badgeAr: "شفاف ومكشوف للجميع",
    badgeEn: "Cryptographically Verified",
    glowColor: "group-hover:shadow-[0_0_20px_rgba(16,185,129,0.15)]",
    borderColor: "group-hover:border-emerald-500/30"
  }
];

export default function HumanitarianSuiteSection() {
  const { dir, isRtl } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <section 
      className="py-12 sm:py-16 border-b border-border/40 bg-gradient-to-b from-background via-card/20 to-background relative overflow-hidden"
      data-testid="humanitarian-suite-section"
    >
      {/* Decorative gradient glowing orb */}
      <div 
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" 
        aria-hidden="true"
      />

      <div className="container mx-auto max-w-7xl px-5 lg:px-8 relative">
        
        {/* Section Header */}
        <div className="max-w-3xl mb-14 sm:mb-16">
          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold bg-primary/10 text-primary border border-primary/20 mb-4">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isRtl ? "الأجنحة والأنظمة الإنسانية الشاملة" : "Comprehensive Humanitarian OS Suite"}</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight text-foreground font-display">
            {isRtl 
              ? "أنظمة ريادية عالمية لإدارة الرعاية والإغاثة" 
              : "World-Class Coordination & Clinical Systems"}
          </h2>
          <p className="mt-4 text-base sm:text-lg text-muted-foreground leading-relaxed text-pretty">
            {isRtl 
              ? "أنظمة متكاملة ومصممة بأعلى معايير الأمان وتجربة المستخدم للتفوق على آليات الإغاثة التقليدية، مما يمنح المنظمات والمبادرين كفاءة تشغيلية مطلقة." 
              : "Integrated enterprise platforms engineered with top-tier security and UX models to outperform traditional relief structures globally."}
          </p>
        </div>

        {/* Systems Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {SUITE_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <Link
                key={idx}
                href={item.href}
                className={`group relative flex flex-col justify-between rounded-2xl border border-border bg-card/40 backdrop-blur-md p-6 sm:p-8 transition-all duration-300 hover:-translate-y-1 hover:border-foreground/20 hover:bg-card ${item.glowColor} ${item.borderColor}`}
              >
                <div>
                  {/* Badge & Icon Row */}
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-muted/60 text-foreground shadow-[inset_0_1px_1px_rgba(255,255,255,0.1)] border transition-colors group-hover:bg-primary/10 group-hover:text-primary group-hover:border-primary/20">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    {item.badgeAr && (
                      <span className="text-[10px] uppercase font-black tracking-wider text-muted-foreground/80 px-2 py-0.5 rounded-full border bg-muted/30">
                        {isRtl ? item.badgeAr : item.badgeEn}
                      </span>
                    )}
                  </div>

                  {/* Title & Description */}
                  <h3 className="text-lg sm:text-xl font-bold text-foreground leading-snug tracking-tight mb-3">
                    {isRtl ? item.titleAr : item.titleEn}
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mb-6 font-sans">
                    {isRtl ? item.descAr : item.descEn}
                  </p>
                </div>

                {/* Call-to-action */}
                <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-primary transition-all duration-200 group-hover:gap-2.5">
                  {isRtl ? item.ctaAr : item.ctaEn}
                  <Arrow className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>

        {/* Bridge to the full offerings catalog */}
        <div className="mt-12 sm:mt-14 flex flex-col items-center gap-4 text-center">
          <p className="max-w-xl text-sm text-muted-foreground text-pretty">
            {isRtl
              ? "هذه أنظمتنا الرقمية السيادية — وهي طبقةٌ واحدة فوق عشرات الخدمات الميدانية التي ننسّقها."
              : "These are our sovereign digital systems — one layer above the dozens of field services we coordinate."}
          </p>
          <Link
            href="/offerings"
            data-testid="suite-to-offerings"
            className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/[0.06] px-5 h-11 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
          >
            {isRtl ? "استكشف كل ما نقدّمه" : "Explore everything we offer"}
            <Arrow className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

      </div>
    </section>
  );
}
