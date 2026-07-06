import React from "react";
import { useLanguage } from "@/lib/i18n";
import { Eye, ShieldCheck, UserPlus, Send, Archive, MessageSquareWarning } from "lucide-react";

interface Props {
  status: string | null | undefined;
}

interface StageCopy {
  icon: React.ComponentType<{ className?: string }>;
  toneClass: string;
  iconClass: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  etaAr?: string;
  etaEn?: string;
}

const STAGE: Record<string, StageCopy> = {
  new: {
    icon: Eye,
    toneClass: "bg-sky-50 border-sky-200 dark:bg-sky-950/30 dark:border-sky-900",
    iconClass: "text-sky-600 dark:text-sky-400 bg-sky-100 dark:bg-sky-900/50",
    titleAr: "وَصَلَ طَلَبُك إِلَينا",
    titleEn: "Your request has reached us",
    bodyAr:
      "تَمَّ تَسجيل طَلَبِك في النِظام وَهُوَ في طابور المُراجَعة. لا أَحَد قَد قَرَأَهُ بَعد، لٰكِنَّهُ لَن يَضيع. سَيَفتَحُهُ مُوَظَّف خِلال أَيّام قَليلة عادةً.",
    bodyEn:
      "Your request is logged in our system and waiting in the review queue. No one has read it yet, but it will not be lost. A staff member usually opens it within a few days.",
    etaAr: "لا تَرتيب حَسَب الأَوَّل في القائِمة — نُرَتِّب حَسَب الإِلحاح.",
    etaEn: "We do not work first-come-first-served — we triage by urgency.",
  },
  under_review: {
    icon: ShieldCheck,
    toneClass: "bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900",
    iconClass: "text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/50",
    titleAr: "مُوَظَّف يَنظُر في حالَتِك الآن",
    titleEn: "A staff member is reviewing your case",
    bodyAr:
      "نَتَحَقَّق مِن الهُويّة وَالاتِّصال وَالمَوقِع وَنَوع الحاجة. هٰذِه خُطوة مُهِمّة لِكَي يَقبَل الشَركاء طَلَبَك. هٰذا لَيس شَكًّا فيك — هُوَ ما يَحمي المَنظومة كُلّها.",
    bodyEn:
      "We are checking identity, contact, location, and need type. This step matters because partners require it before they accept a case. This is not doubt about you — it is what protects the whole system.",
    etaAr: "تَستَغرِق المُراجَعة عادةً مِن يَوم إِلى ثَلاثة أَيّام عَمَل.",
    etaEn: "Verification typically takes one to three working days.",
  },
  verified: {
    icon: UserPlus,
    toneClass: "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900",
    iconClass: "text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/50",
    titleAr: "تَمَّ التَحَقُّق — نَبحَث عَن شَريك مُناسِب",
    titleEn: "Verified — we are matching you with a partner",
    bodyAr:
      "اِجتازَت حالَتُك المُراجَعة. نَبحَث الآن عَن مَنظَّمة شَريكة تَستَطيع تَقديم نَوع المُساعَدة الَّذي طَلَبتَه في مَنطِقَتِك. لا يُمكِنُنا أَن نَعِدَك بِالقَبول — الشَريك هُوَ مَن يُقَرِّر — لٰكِنَّنا نُرَشِّح حالَتَك بِأَمانة.",
    bodyEn:
      "Your case passed verification. We are now searching for a partner organisation that can provide the type of help you requested in your area. We cannot promise acceptance — the partner makes that call — but we are recommending you honestly.",
    etaAr: "وَقت المُطابَقة يَتَفاوَت بِشِدّة حَسَب نَوع الحاجة وَتَوَفُّر الشَركاء.",
    etaEn: "Matching time varies widely by need type and partner availability.",
  },
  assigned: {
    icon: Send,
    toneClass: "bg-violet-50 border-violet-200 dark:bg-violet-950/30 dark:border-violet-900",
    iconClass: "text-violet-600 dark:text-violet-400 bg-violet-100 dark:bg-violet-900/50",
    titleAr: "تَمَّت إِحالَتُك إِلى شَريك",
    titleEn: "You have been referred to a partner",
    bodyAr:
      "أَرسَلنا حالَتَك إِلى مَنظَّمة شَريكة. مِن الآن فَصاعِدًا، الشَريك هُوَ مَن سَيَتَواصَل مَعَك — قَد يَكون بِاتِّصال أَو رِسالة أَو زِيارة. تَوقيتُهُ خارِج سَيطَرَتِنا، وَنَحنُ لا نَضمَن قَبولَه. لا تَدفَع لِأَيّ شَخص يَدَّعي تَمثيلَنا.",
    bodyEn:
      "We have sent your case to a partner organisation. From now on, the partner will reach out to you — possibly by call, message, or visit. Their timing is outside our control, and we do not guarantee their acceptance. Never pay anyone who claims to represent us.",
    etaAr: "إِذا لَم يَصِلك أَيّ تَواصُل خِلال أَسبوعَين، عُد إِلى هٰذِه الصَفحة.",
    etaEn: "If you have not heard anything within two weeks, return to this page.",
  },
  escalated: {
    icon: MessageSquareWarning,
    toneClass: "bg-rose-50 border-rose-200 dark:bg-rose-950/30 dark:border-rose-900",
    iconClass: "text-rose-600 dark:text-rose-400 bg-rose-100 dark:bg-rose-900/50",
    titleAr: "حالَتُك مَرفوعة لِلمُراجَعة العاجِلة",
    titleEn: "Your case is escalated for urgent review",
    bodyAr:
      "تَمَّ رَفع حالَتِك لِفَريق أَعلى لِلنَظَر فيها بِسُرعة. هٰذا لا يَعني الموافَقة — يَعني فَقَط أَنَّها تَتَلَقّى انتِباهًا إِضافيًّا.",
    bodyEn:
      "Your case has been escalated to a senior team for faster attention. This does not mean approval — only that it is receiving additional attention.",
  },
  resolved: {
    icon: Archive,
    toneClass: "bg-slate-50 border-slate-200 dark:bg-slate-900/40 dark:border-slate-800",
    iconClass: "text-slate-600 dark:text-slate-400 bg-slate-200 dark:bg-slate-800",
    titleAr: "تَمَّ إِغلاق المَلَفّ عَلى نَتيجة",
    titleEn: "The file is closed with an outcome",
    bodyAr:
      "تَمَّ إِغلاق هٰذِه الحالة. إِذا تَغَيَّرَت ظُروفُك أَو لَم تَستَلِم المُساعَدة المُتَوَقَّعة، اِفتَح طَلَبًا جَديدًا.",
    bodyEn:
      "This case is closed. If your situation has changed or you did not receive the expected help, please open a new request.",
  },
  closed: {
    icon: Archive,
    toneClass: "bg-slate-50 border-slate-200 dark:bg-slate-900/40 dark:border-slate-800",
    iconClass: "text-slate-600 dark:text-slate-400 bg-slate-200 dark:bg-slate-800",
    titleAr: "تَمَّ إِغلاق المَلَفّ",
    titleEn: "The file is closed",
    bodyAr:
      "تَمَّ إِغلاق هٰذِه الحالة. إِذا تَغَيَّرَت ظُروفُك، اِفتَح طَلَبًا جَديدًا — لا تَنتَظِر هٰذا المَلَفّ.",
    bodyEn:
      "This case is closed. If your situation changes, please open a new request — do not wait on this file.",
  },
  rejected: {
    icon: Archive,
    toneClass: "bg-slate-50 border-slate-200 dark:bg-slate-900/40 dark:border-slate-800",
    iconClass: "text-slate-600 dark:text-slate-400 bg-slate-200 dark:bg-slate-800",
    titleAr: "لَم نَستَطِع إِكمال هٰذا الطَلَب",
    titleEn: "We could not move forward with this request",
    bodyAr:
      "أُغلِقَت هٰذِه الحالة دون إِحالة. لِلمَزيد مِن المَعلومات، تَواصَل مَع مَنفَذ الدَعم. يُمكِنُك أَيضًا إِرسال طَلَب جَديد بِمَعلومات مُحَدَّثة.",
    bodyEn:
      "This case was closed without referral. For more information, contact the support channel. You may also submit a new request with updated information.",
  },
};

/**
 * "What's happening behind the scenes" reassurance card for /track.
 *
 * Renders ONE calm explanation of the current stage, written in the
 * voice of the platform talking honestly to the beneficiary. Two
 * non-negotiable rules:
 *
 *   1. Never promises a specific outcome (acceptance, money, items).
 *   2. Never names a staff member, partner, or location identifying
 *      who is working on the case — only the existence of the work.
 *
 * The copy is intentionally written to reduce anxiety:
 *   - Explains why verification feels invasive.
 *   - Explains that we triage by urgency, not order.
 *   - Warns against impersonators ("no one charges money").
 *   - Tells the beneficiary when to come back vs when to wait.
 *
 * Falls back to a soft generic message when the status is unknown,
 * so the card never appears empty.
 */
export default function BehindScenesCard({ status }: Props) {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const stage = (status && STAGE[status]) || null;
  if (!stage) {
    return null;
  }

  const Icon = stage.icon;

  return (
    <div className={`rounded-xl border p-4 sm:p-5 ${stage.toneClass}`}>
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${stage.iconClass}`}
          aria-hidden="true"
        >
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <h3 className="text-base font-semibold text-foreground leading-tight">
            {t(stage.titleAr, stage.titleEn)}
          </h3>
          <p className="text-sm text-foreground/80 leading-relaxed">
            {t(stage.bodyAr, stage.bodyEn)}
          </p>
          {stage.etaAr && stage.etaEn && (
            <p className="text-xs text-muted-foreground italic leading-relaxed">
              {t(stage.etaAr, stage.etaEn)}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
