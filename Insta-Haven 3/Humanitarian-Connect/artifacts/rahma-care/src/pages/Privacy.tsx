import React from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { CinematicHero } from "@/components/ui/cinematic-hero";
import HonestyBadge from "@/components/HonestyBadge";
import {
  Shield,
  EyeOff,
  Database,
  Users,
  KeyRound,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";

interface Section {
  icon: React.ReactNode;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  pillAr: string;
  pillEn: string;
  pillTone: "ok" | "warn" | "neutral";
}

const PILL_TONES: Record<Section["pillTone"], string> = {
  ok: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warn: "bg-amber-50 text-amber-800 border-amber-200",
  neutral: "bg-slate-50 text-slate-700 border-slate-200",
};

const SECTIONS: Section[] = [
  {
    icon: <Database className="h-5 w-5 text-primary" />,
    titleAr: "ما الّذي نَطلُبُه فِعلًا",
    titleEn: "What we actually ask for",
    bodyAr:
      "اِسم وَطَريقة تَواصُل واحِدة (هاتِف أَو واتساب)، المُحافَظة وَالمَنطِقة، حَجم الأُسرة، نَوع المُساعَدة المَطلوبة، وَوَصف مُختَصَر لِلوَضع. لا نَطلُب رَقم الهُويّة وَلا الإِحداثيّات الدَقيقة لِلسَكَن.",
    bodyEn:
      "Name + one contact channel (phone or WhatsApp), governorate + area, family size, the type of aid you're asking for, and a short description. We do NOT ask for your national ID number or your exact home GPS coordinates.",
    pillAr: "حَدّ أَدنى مَدروس",
    pillEn: "Deliberate minimum",
    pillTone: "ok",
  },
  {
    icon: <EyeOff className="h-5 w-5 text-primary" />,
    titleAr: "ما الّذي لا نَفعَلُه أَبَدًا",
    titleEn: "What we never do",
    bodyAr:
      "لا نَبيع البَيانات. لا نُشارِكها مَع أَيّ مُعلِن. لا نَعرِض اسم أَو هاتِف أَيّ شَخص في الصَفَحات العامّة. لا نَستَخدِم اسمَك في حَملات التَبَرُّع بِدون إِذن صَريح مَكتوب.",
    bodyEn:
      "We do NOT sell data. We do NOT share with advertisers. We never display anyone's name or phone on public pages. We do not use your name in fundraising campaigns without explicit written consent.",
    pillAr: "اِلتِزام دائِم",
    pillEn: "Standing commitment",
    pillTone: "ok",
  },
  {
    icon: <Users className="h-5 w-5 text-primary" />,
    titleAr: "مَن يَرى مَلَفّ حالَتِك",
    titleEn: "Who sees your case file",
    bodyAr:
      "أَفراد فَريق الرَحمة المُكَلَّفون بِمُراجَعة الحالات (مُحَقِّق، ضابِط مَيدان، مَسؤول التَنسيق). كُلّ وُصول مُسَجَّل مَع المَنطِق وَلا يُمكِن حَذفُه. الشَريك الخارِجيّ يَرى فَقَط ما تَوافِق صَراحة على إِحالَتِه إِلَيه.",
    bodyEn:
      "Only Rahma staff members assigned to review your case (verifier, field officer, coordination lead). Every access is logged with reason and cannot be erased. An external partner only sees what you explicitly consent to refer to them.",
    pillAr: "مُسَجَّل وَمَحدود",
    pillEn: "Logged & scoped",
    pillTone: "neutral",
  },
  {
    icon: <KeyRound className="h-5 w-5 text-primary" />,
    titleAr: "أَين تَعيش هٰذِهِ البَيانات",
    titleEn: "Where this data lives",
    bodyAr:
      "قاعِدة بَيانات مُشَفَّرة في حالة السُكون، وَنَقل عَبر TLS فَقَط. لا تُخَزَّن أَيّ بَيانات حَسّاسة في مُتَصَفِّحَك (مَثَل localStorage)، وَلا تُرسَل لِأَيّ مُساعِد ذَكاء اِصطِناعيّ خارِجيّ بِدون قَرار صَريح مِن الطاقِم.",
    bodyEn:
      "An encrypted database at rest, with TLS-only transit. No sensitive data is stored in your browser (e.g. localStorage), and nothing is sent to any external AI assistant without an explicit staff decision.",
    pillAr: "مُتاح",
    pillEn: "Live",
    pillTone: "ok",
  },
  {
    icon: <Shield className="h-5 w-5 text-primary" />,
    titleAr: "حُقوقُك تُجاه مَلَفّك",
    titleEn: "Your rights over your file",
    bodyAr:
      "يَحِقّ لَك السُؤال عَن الحالة في أَيّ وَقت عَبر صَفحة التَتَبُّع. يَحِقّ لَك طَلَب تَصحيح أَيّ مَعلومة. يَحِقّ لَك سَحب الطَلَب وَإِغلاق المَلَفّ. التَواصُل عَبر الطاقِم وَلَيس عَبر هٰذِهِ الصَفحة وَحدَها.",
    bodyEn:
      "You may ask about your case at any time via the tracking page. You may request correction of any field. You may withdraw your request and close the file. Contact happens through staff, not through this page alone.",
    pillAr: "مُتاح جُزئيًّا",
    pillEn: "Partially available",
    pillTone: "warn",
  },
  {
    icon: <AlertTriangle className="h-5 w-5 text-primary" />,
    titleAr: "حُدود نَكون صَريحين بِها",
    titleEn: "Limits we're honest about",
    bodyAr:
      "هٰذِهِ مِنَصّة تَنسيق إِنسانيّ، لَيست بَنك مُساعَدات. لا نَضمَن وُصول مُساعَدة لِأَيّ حالة مُحَدَّدة، وَلا نَتَحَكَّم في قَرار أَيّ شَريك. الزَمَن الفِعليّ لِلمُراجَعة يَختَلِف بِحَسَب الضَغط المَيدانيّ.",
    bodyEn:
      "This is a humanitarian coordination platform, not an aid bank. We do not guarantee delivery of aid to any specific case, and we do not control any partner's decision. Real review timing varies with field load.",
    pillAr: "صَراحة مَطلوبة",
    pillEn: "Required honesty",
    pillTone: "warn",
  },
];

export default function Privacy() {
  const { isRtl } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />

      <CinematicHero
        testId="privacy-hero"
        eyebrow={
          <span className="inline-flex items-center gap-2">
            {isRtl ? "الخُصوصيّة" : "Privacy"}
            <HonestyBadge status="live" size="sm" />
          </span>
        }
        eyebrowIcon={Shield}
        title={isRtl ? "خُصوصيّة بَياناتُك" : "Your Data Privacy"}
        subtitle={
          <>
            {isRtl
              ? "صَفحة قَصيرة وَواضِحة. لِلعَهد الكامِل اقرَأ "
              : "A short, plain-language summary. For the full contract, see "}
            <Link
              href="/trust"
              className="font-semibold text-[hsl(var(--gold-bright))] hover:underline underline-offset-4"
              data-testid="link-privacy-to-trust"
            >
              {isRtl ? "عَهد الصِدق" : "the honesty contract"}
            </Link>
            {isRtl ? " وَ" : " and "}
            <Link
              href="/system"
              className="font-semibold text-[hsl(var(--gold-bright))] hover:underline underline-offset-4"
              data-testid="link-privacy-to-system"
            >
              {isRtl ? "خَريطة النِظام" : "the system map"}
            </Link>
            .
          </>
        }
      />

      <main id="main-content" tabIndex={-1} className="flex-1 py-14 px-4">
        <div className="container mx-auto max-w-3xl space-y-4">
          {SECTIONS.map((s, i) => (
            <article
              key={i}
              className="bg-card rounded-2xl border shadow-sm p-6 hover:shadow-md transition-shadow"
              data-testid={`privacy-section-${i}`}
            >
              <header className="flex items-start gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  {s.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg font-semibold text-foreground leading-tight">
                    {isRtl ? s.titleAr : s.titleEn}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 mt-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${PILL_TONES[s.pillTone]}`}
                  >
                    {isRtl ? s.pillAr : s.pillEn}
                  </span>
                </div>
              </header>
              <p className="text-[14.5px] text-foreground/85 leading-relaxed">
                {isRtl ? s.bodyAr : s.bodyEn}
              </p>
            </article>
          ))}

          <div className="rounded-2xl border-2 border-dashed border-primary/30 bg-primary/5 p-6 text-center">
            <p className="text-sm text-foreground/80 mb-3">
              {isRtl
                ? "هَل لاحَظت شَيئًا غَير مُتَّسِق مَع هٰذِهِ الصَفحة؟ تَواصَل مَع الطاقِم."
                : "Notice something inconsistent with this page? Contact the staff team."}
            </p>
            <Link
              href="/about"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline underline-offset-4"
              data-testid="link-privacy-to-about"
            >
              {isRtl ? "صَفحة من نَحن" : "Who we are"}
              <ArrowRight className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
