import React from "react";
import { useLanguage } from "@/lib/i18n";
import { Sparkles } from "lucide-react";

// Kept aligned with AiAssistant.tsx and api-server/src/lib/ai-grounding.ts.
// Inlined here (instead of importing) because the type lives privately in
// AiAssistant.tsx and we don't want this small UI module to reach into a
// page module.
export type AssistantMode =
  | "general"
  | "summarize_case"
  | "next_step"
  | "explain_policy"
  | "draft_referral"
  | "structure_notes";

interface Starter {
  ar: string;
  en: string;
}

/**
 * Per-mode quick-start prompts. Each is phrased to demonstrate the
 * RAG capability of the copilot — i.e. the answer will be grounded in
 * /trust, /system, or /protocol chunks and the resulting "trust:P02"
 * citation chips will show this clearly to the staff member.
 *
 * Click → fills the textarea (does NOT auto-send). The staff member
 * can edit / paste case context before pressing Send. This avoids
 * accidentally sending a generic prompt and burning tokens.
 */
const STARTERS: Record<AssistantMode, Starter[]> = {
  general: [
    {
      ar: "ما الفَرق بَين \"تَحت المُراجَعة\" وَ\"مُؤَكَّد\" في دَورة الحالة؟",
      en: "What is the difference between \"under review\" and \"verified\" in the case lifecycle?",
    },
    {
      ar: "كَيف نَتَعامَل مَع طَلَب اِستِعجال مِن دون تَوثيق كافٍ؟",
      en: "How do we handle an urgent request without sufficient verification?",
    },
    {
      ar: "ما البَيانات الّتي يُمنَع جَمعُها في المُلاحَظات حَسَب /trust؟",
      en: "Which data is forbidden in notes per /trust?",
    },
  ],
  summarize_case: [
    {
      ar: "لَخِّص الحالة في خَمس نِقاط لِتَسليم الوَردِيّة.",
      en: "Summarize the case in five bullets for shift handover.",
    },
    {
      ar: "اِستَخرِج فَقَط: المَوقِع، عَدَد الأَفراد، نَوع الحاجة، مُستَوى الإِلحاح.",
      en: "Extract only: location, household size, need type, urgency level.",
    },
    {
      ar: "لَخِّص بِأُسلوب مُحايِد بِدون أَيّ وَعد بِنَتيجة.",
      en: "Summarize in a neutral tone with no promised outcome.",
    },
  ],
  next_step: [
    {
      ar: "اِقتَرِح ثَلاث خُطوات لِنَقل الحالة مِن \"تَحت المُراجَعة\" إِلى \"مُؤَكَّد\".",
      en: "Suggest three steps to move this case from \"under review\" to \"verified\".",
    },
    {
      ar: "ما الإِجراء المُناسِب إِذا تَعَذَّر الوُصول إِلى مُقَدِّم الطَلَب؟",
      en: "What is the appropriate next action if the applicant cannot be reached?",
    },
    {
      ar: "اُطلُب مِنّي ما يَنقُص مِن مَعلومات قَبل اقتِراح أَيّ خُطوة.",
      en: "Ask me what information is missing before suggesting any next step.",
    },
  ],
  explain_policy: [
    {
      ar: "لِماذا لا نُؤَكِّد قَبول أَيّ طَلَب لِلمُتَقَدِّم؟ اشرَح بِلُغة بَسيطة.",
      en: "Why do we never confirm acceptance to an applicant? Explain in plain language.",
    },
    {
      ar: "اشرَح لِمُتَطَوِّع جَديد لِماذا الذَكاء الاصطِناعيّ لا يُقَرِّر نِيابَة عَنّا.",
      en: "Explain to a new volunteer why AI does not decide on our behalf.",
    },
    {
      ar: "ماذا يَعني \"تَقليل البَيانات\" في سياسَتِنا (P01)؟",
      en: "What does \"data minimization\" mean in our policy (P01)?",
    },
  ],
  draft_referral: [
    {
      ar: "صُغ رِسالة إِحالة طِبّيّة لِلهِلال الأَحمَر مِن دون وَعد بِالقَبول.",
      en: "Draft a medical referral message to Red Crescent without promising acceptance.",
    },
    {
      ar: "صُغ إِحالة مَأوى مُؤَقَّت — اِذكُر فَقَط ما يَلزَم الشَريك.",
      en: "Draft a temporary-shelter referral — include only what the partner needs.",
    },
    {
      ar: "صُغ إِحالة بِلُغة هادِئة وَواضِحة لِلطَرَفَين.",
      en: "Draft a referral in calm, clear language for both parties.",
    },
  ],
  structure_notes: [
    {
      ar: "أَلصِق مُلاحَظاتي وَأَعِد تَنظيمَها كَ: سياق، شُهود، إِجراءات سابِقة، مَفقود.",
      en: "Take my pasted notes and reorganize as: context, witnesses, prior actions, missing.",
    },
    {
      ar: "نَظِّف هٰذِه المُلاحَظات وَاحذِف أَيّ مَعلومة تَعريف شَخصيّة.",
      en: "Clean these notes and strip any personally-identifiable information.",
    },
    {
      ar: "حَوِّل المُلاحَظات إِلى تَسلسُل زَمَنيّ وَاضِح.",
      en: "Convert the notes into a clear chronological timeline.",
    },
  ],
};

interface Props {
  mode: AssistantMode;
  onPick: (prompt: string) => void;
}

export default function ModeStarterChips({ mode, onPick }: Props) {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);
  const items = STARTERS[mode] ?? STARTERS.general;

  return (
    <div className="mt-4 mx-auto max-w-2xl text-start" data-testid="mode-starter-chips">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2 inline-flex items-center gap-1">
        <Sparkles className="h-3 w-3" />
        {t("اِبدَأ بِسُؤال جاهِز", "Start with a ready prompt")}
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((s, i) => {
          const text = isRtl ? s.ar : s.en;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onPick(text)}
              className="text-[12.5px] leading-snug px-3 py-1.5 rounded-full border border-border/70 bg-background hover:bg-primary/5 hover:border-primary/40 hover:text-primary transition-colors text-start max-w-full"
              data-testid={`starter-chip-${mode}-${i}`}
              title={t("اِنقُر لِملء حَقل النَصّ", "Click to fill the prompt box")}
            >
              {text}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground/80">
        {t(
          "النَموذج سَيُجيب اِستِنادًا إِلى /trust وَ /system وَ /protocol — وَستَظهَر شارات المَصادِر تَحت الرَدّ.",
          "The model will answer grounded in /trust, /system, /protocol — citation chips will appear under the reply.",
        )}
      </p>
    </div>
  );
}
