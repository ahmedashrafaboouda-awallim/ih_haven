import React from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import { Clock, Search, ShieldCheck, UserCheck, CheckCircle2, XCircle, AlertTriangle, ArrowRight } from "lucide-react";

type CaseStatus =
  | "new"
  | "under_review"
  | "verified"
  | "assigned"
  | "resolved"
  | "rejected"
  | "escalated";

interface StepGuide {
  icon: React.ReactNode;
  titleAr: string;
  titleEn: string;
  expectAr: string;
  expectEn: string;
  doAr: string[];
  doEn: string[];
  tone: "blue" | "amber" | "teal" | "indigo" | "green" | "red" | "purple";
}

const TONES: Record<StepGuide["tone"], string> = {
  blue: "border-blue-200 bg-blue-50/60",
  amber: "border-amber-200 bg-amber-50/60",
  teal: "border-teal-200 bg-teal-50/60",
  indigo: "border-indigo-200 bg-indigo-50/60",
  green: "border-green-200 bg-green-50/60",
  red: "border-red-200 bg-red-50/60",
  purple: "border-purple-200 bg-purple-50/60",
};

const GUIDES: Record<CaseStatus, StepGuide> = {
  new: {
    icon: <Clock className="h-5 w-5 text-blue-600" />,
    titleAr: "ما الّذي يَحدُث الآن",
    titleEn: "What's happening now",
    expectAr:
      "وَصَل طَلَبُك وَهُوَ في طابور المُراجَعة الأَوَّليّة. لَم يَطَّلِع عَلَيه مُحَقِّق بَعد.",
    expectEn:
      "Your request arrived and is in the initial review queue. A verifier has not yet opened it.",
    doAr: [
      "اِحتَفِظ بِرَقم الحالة في مَكان آمِن (لا تَفقِدُه).",
      "لا تُرسِل نَفس الطَلَب مَرَّة ثانية — هٰذا يُؤَخِّر المُراجَعة.",
      "اِرجِع لِهٰذِهِ الصَفحة بَعد ٤٨ ساعة لِرُؤية تَحديث الحالة.",
    ],
    doEn: [
      "Save your case ID somewhere safe (don't lose it).",
      "Don't submit the same request again — that delays review.",
      "Return to this page after 48 hours to see status updates.",
    ],
    tone: "blue",
  },
  under_review: {
    icon: <Search className="h-5 w-5 text-amber-600" />,
    titleAr: "مُحَقِّق يَدرُس مَلَفَّك",
    titleEn: "A verifier is reviewing your file",
    expectAr:
      "أَحَد أَعضاء الفَريق يَقرأ تَفاصيل حالَتِك وَقَد يَتَواصَل مَعَك لِسُؤال إِضافيّ.",
    expectEn:
      "A team member is reading your details and may reach out with a follow-up question.",
    doAr: [
      "أَبقِ هاتِفك في مُتَناوَل اليَد لِأَيّ اِتِّصال مِن الفَريق.",
      "إِذا لاحَظت غَلَطًا في طَلَبِك تَواصَل عَبر القَنَوات الرَسميّة.",
      "لا تَتَوَقَّع قَرارًا فَوريًّا — المُراجَعة تَحتاج وَقتًا لِلتَحَقُّق.",
    ],
    doEn: [
      "Keep your phone reachable for any team follow-up call.",
      "If you spot a mistake in your request, contact us through official channels.",
      "Do not expect an instant decision — verification takes time.",
    ],
    tone: "amber",
  },
  verified: {
    icon: <ShieldCheck className="h-5 w-5 text-teal-600" />,
    titleAr: "تَأَكَّدنا مِن صِحّة المَعلومات",
    titleEn: "Information has been verified",
    expectAr:
      "تَمَّ تَأكيد البَيانات الأَساسيّة. الخُطوة التالية: مُحاوَلة مُطابَقة حالَتِك مَع شَريك يُمكِنُه المُساعَدة.",
    expectEn:
      "Core details are confirmed. Next step: trying to match your case with a partner who can help.",
    doAr: [
      "هٰذا لَيس وَعدًا بِمُساعَدة — الإِسناد يَعتَمِد على تَوَفُّر الشَريك.",
      "تابِع التَحديثات هُنا أَو في صَندوق الرَسائِل.",
    ],
    doEn: [
      "This is not a promise of aid — assignment depends on partner availability.",
      "Track updates here or in the inbox.",
    ],
    tone: "teal",
  },
  assigned: {
    icon: <UserCheck className="h-5 w-5 text-indigo-600" />,
    titleAr: "تَمَّ إِسناد المُتابَعة",
    titleEn: "A responder is now following up",
    expectAr:
      "ضابِط مَيدانيّ أَو شَريك مُحَدَّد يَتابِع التَنفيذ. التَواصُل المُباشَر سَيَتِمّ مِن جِهَتِهِم.",
    expectEn:
      "A field officer or specific partner is handling execution. Direct contact will come from them.",
    doAr: [
      "تَأَكَّد مِن هُويّة مَن يَتَواصَل (اِسأَل عَن رَقم الحالة وَجِهة العَمَل).",
      "لا تَدفَع أَيّ مَبلَغ — جَميع خِدماتِنا مَجّانيّة.",
    ],
    doEn: [
      "Confirm the identity of whoever contacts you (ask for case ID and organization).",
      "Never pay anyone — all of our services are free.",
    ],
    tone: "indigo",
  },
  resolved: {
    icon: <CheckCircle2 className="h-5 w-5 text-green-600" />,
    titleAr: "أُغلِقَ المَلَفّ",
    titleEn: "Case closed",
    expectAr:
      "أُغلِقَت هٰذِهِ الحالة. إِذا تَغَيَّر وَضعُك يُمكِنُك تَقديم طَلَب جَديد.",
    expectEn:
      "This case has been closed. If your situation changes you may submit a new request.",
    doAr: [
      "اِحتَفِظ بِرَقم الحالة لِلرُجوع إِلَيه إِذا اِحتَجت.",
      "إِذا كانَ هُناك خَلَل في الإِغلاق تَواصَل عَبر القَنَوات الرَسميّة.",
    ],
    doEn: [
      "Keep your case ID for future reference.",
      "If the closure was a mistake, contact us through official channels.",
    ],
    tone: "green",
  },
  rejected: {
    icon: <XCircle className="h-5 w-5 text-red-600" />,
    titleAr: "لَم تَستَوف المَعايير الحاليّة",
    titleEn: "Did not meet current criteria",
    expectAr:
      "لِلأَسَف لَم نَستَطِع التَعامُل مَع هٰذِهِ الحالة الآن. هٰذا لا يَعني أَنَّ احتياجَك غَير حَقيقيّ.",
    expectEn:
      "Unfortunately we couldn't take on this case. That doesn't mean your need isn't real.",
    doAr: [
      "اِنظُر صَفحة /services لِجِهات أُخرى قَد تُساعِد.",
      "إِذا تَغَيَّرَ وَضعُك يُمكِنُك التَقديم مَرَّة أُخرى لاحِقًا.",
    ],
    doEn: [
      "See /services for other organizations that may help.",
      "If your situation changes, you may apply again later.",
    ],
    tone: "red",
  },
  escalated: {
    icon: <AlertTriangle className="h-5 w-5 text-purple-600" />,
    titleAr: "رُفِعَت لِلمُراجَعة المُتَخَصِّصة",
    titleEn: "Escalated to specialist review",
    expectAr:
      "حالَتُك تَحتاج إِلى مُراجَعة فَريق أَعلى. هٰذا يَعني أَنَّها أُخِذَت بِجِدّيّة أَكبَر — لَيس عُقوبة.",
    expectEn:
      "Your case needs a higher-level team review. This means it's been taken more seriously — not a penalty.",
    doAr: [
      "قَد يَستَغرِق هٰذا وَقتًا أَطوَل — تَحَلَّ بِالصَبر.",
      "أَبقِ التَواصُل مَفتوحًا.",
    ],
    doEn: [
      "This may take longer — please be patient.",
      "Keep your contact channel open.",
    ],
    tone: "purple",
  },
};

export default function NextStepsPanel({ status }: { status: string }) {
  const { isRtl } = useLanguage();
  const guide = GUIDES[(status as CaseStatus)] ?? GUIDES.new;

  return (
    <section
      className={`rounded-2xl border-2 ${TONES[guide.tone]} p-5 sm:p-6`}
      aria-labelledby="next-steps-title"
      data-testid="next-steps-panel"
    >
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl bg-white border flex items-center justify-center flex-shrink-0 shadow-sm">
          {guide.icon}
        </div>
        <div className="flex-1 min-w-0">
          <h3 id="next-steps-title" className="font-semibold text-foreground leading-tight">
            {isRtl ? guide.titleAr : guide.titleEn}
          </h3>
          <p className="mt-1 text-[13.5px] text-foreground/80 leading-relaxed">
            {isRtl ? guide.expectAr : guide.expectEn}
          </p>
        </div>
      </div>

      <ul className="space-y-2 mt-4 ps-1">
        {(isRtl ? guide.doAr : guide.doEn).map((item, i) => (
          <li
            key={i}
            className="flex items-start gap-2.5 text-[13.5px] text-foreground/85 leading-relaxed"
          >
            <span
              className="inline-flex h-1.5 w-1.5 rounded-full bg-foreground/40 mt-2 flex-shrink-0"
              aria-hidden
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5 pt-4 border-t border-black/5 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
        <span className="text-muted-foreground">
          {isRtl ? "لِلاطِّلاع على عَهدِنا الكامِل:" : "For our full commitment:"}
        </span>
        <Link
          href="/privacy"
          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline underline-offset-4"
          data-testid="link-next-steps-to-privacy"
        >
          {isRtl ? "خُصوصيّة بَياناتِك" : "Your data privacy"}
          <ArrowRight className={`h-3 w-3 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
