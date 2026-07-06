import { useState } from "react";
import { Link } from "wouter";
import {
  Shield, Fingerprint, QrCode, Clock, CheckCircle2, ArrowLeft, ArrowRight,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { SectionHeader } from "@/components/ui/section-header";

interface FlowStep { Icon: LucideIcon; ar: string; arD: string; en: string; enD: string }
interface Story {
  id: string;
  catAr: string; catEn: string;
  /** Semantic per-category accent (hsl) — used only for icon/dot tint. */
  accent: string;
  avatar: string;
  taglineAr: string; taglineEn: string;
  headlineAr: string; headlineEn: string;
  scenarioAr: string; scenarioEn: string;
  steps: FlowStep[];
  noteAr: string; noteEn: string;
  verify: string;
}

const STORIES: Story[] = [
  {
    id: "food",
    catAr: "غذاء", catEn: "Food", accent: "142 71% 38%",
    avatar: "أ.م",
    taglineAr: "أسرة من 6 أفراد · الشمال [توضيحي]", taglineEn: "A family of 6 · North [illustrative]",
    headlineAr: "طرد الغذاء وصل — والدليل بيدها.", headlineEn: "The food parcel arrived — the proof in hand.",
    scenarioAr: "في شُحّ المخزون، تحتاج الأسرة لتأكيد موعد استلامها مسبقاً. النظام يُبلّغها آلياً ويُسجّل الاستلام بختمٍ زمني.",
    scenarioEn: "Amid scarcity, a family needs its pickup confirmed in advance. The system notifies them and logs receipt with a timestamp.",
    steps: [
      { Icon: QrCode, ar: "تسجيل الطلب", arD: "طلبٌ رقمي بلا ورق — بالصوت أو رمز QR.", en: "Request logged", enD: "Paperless request — by voice or QR." },
      { Icon: Clock, ar: "تأكيد الموعد", arD: "إشعارٌ فوري بموعد التوزيع ونقطته.", en: "Slot confirmed", enD: "Instant notice of time and pickup point." },
      { Icon: Fingerprint, ar: "استلامٌ موثّق", arD: "بصمة أو رمز — الاستلام مُسجَّل فور حدوثه.", en: "Verified receipt", enD: "Fingerprint or code — logged as it happens." },
      { Icon: Shield, ar: "سجلٌّ مفتوح", arD: "الإجراء محفوظ — قابلٌ للتحقّق من طرفٍ ثالث.", en: "Open ledger", enD: "The action is kept — third-party verifiable." },
    ],
    noteAr: "يصف هذا التدفّق آلية النظام الرقمي. الأسماء والأرقام توضيحية [DEMO].",
    noteEn: "This flow describes how the digital system works. Names and figures are illustrative [DEMO].",
    verify: "/impact",
  },
  {
    id: "health",
    catAr: "صحة", catEn: "Health", accent: "0 72% 51%",
    avatar: "م.ع",
    taglineAr: "مُسعِف ميداني · الجنوب [توضيحي]", taglineEn: "A field medic · South [illustrative]",
    headlineAr: "الدواء الصحيح — في الوقت الصحيح.", headlineEn: "The right medicine — at the right time.",
    scenarioAr: "مع الجرحى، يحتاج المسعف معرفة المخزون وتجنّب تكرار الجرعة. نظام «دوائي» يُقلّص القرار لثوانٍ.",
    scenarioEn: "With the wounded, a medic must know stock and avoid double dosing. Dawa'ee cuts that decision to seconds.",
    steps: [
      { Icon: QrCode, ar: "مسح الدواء", arD: "رمز الدواء يُظهر سجلّ المريض فوراً.", en: "Scan the medicine", enD: "The drug code surfaces the patient record." },
      { Icon: Shield, ar: "فحص التعارض", arD: "ذكاءٌ اصطناعي يتحقّق من التعارض والبدائل.", en: "Interaction check", enD: "AI checks conflicts and safe substitutes." },
      { Icon: CheckCircle2, ar: "صرفٌ موثّق", arD: "الجرعة مُسجَّلة — لا تكرار، لا فجوة.", en: "Logged dispensing", enD: "Dose recorded — no repeat, no gap." },
      { Icon: Shield, ar: "سجلٌّ طبّي", arD: "ملفٌّ صحّي يتبع المريض دون إنترنت.", en: "Medical record", enD: "A health file that follows the patient offline." },
    ],
    noteAr: "يصف هذا السيناريو آلية «دوائي». البيانات توضيحية [DEMO] — قيد الاختبار الميداني.",
    noteEn: "This scenario describes Dawa'ee. Data is illustrative [DEMO] — in field testing.",
    verify: "/offerings/medical-supplies",
  },
  {
    id: "identity",
    catAr: "هوية", catEn: "Identity", accent: "38 92% 50%",
    avatar: "خ.م",
    taglineAr: "نازحٌ من الشمال · [توضيحي]", taglineEn: "Displaced from the North · [illustrative]",
    headlineAr: "هويته لم تُمحَ — رغم فقدان وثائقه.", headlineEn: "His identity survived — though his papers were lost.",
    scenarioAr: "يفقد النازحون وثائقهم الورقية. «هويتي» يُتيح التحقّق بـ12 كلمةً محفوظةً في ذاكرة صاحبها — لا ورق، لا إنترنت.",
    scenarioEn: "The displaced lose paper documents. Howeity verifies identity with 12 words held in the owner's memory — no paper, no internet.",
    steps: [
      { Icon: Fingerprint, ar: "تسجيل الهوية", arD: "12 كلمةً صفرية-المعرفة — لا تخزين مركزي.", en: "Register identity", enD: "12 zero-knowledge words — no central store." },
      { Icon: Shield, ar: "توثيق النزوح", arD: "الانتقال بين نقاط الخدمة مُسجَّلٌ برمزٍ لا يُمحى.", en: "Movement attested", enD: "Movement between service points is sealed." },
      { Icon: CheckCircle2, ar: "وصول الخدمات", arD: "هويةٌ محمولة تفتح الغذاء والصحة والإيواء.", en: "Service access", enD: "A portable identity unlocks food, health, shelter." },
      { Icon: Shield, ar: "خصوصيةٌ كاملة", arD: "لا أحد يملك بياناته سوى صاحبها.", en: "Full privacy", enD: "No one owns his data but him." },
    ],
    noteAr: "سيناريو توضيحي [DEMO] لآلية «هويتي» — لا أسماء أو بيانات حقيقية.",
    noteEn: "Illustrative [DEMO] scenario of Howeity — no real names or data.",
    verify: "/offerings/digital-identity",
  },
];

export default function StoriesSection() {
  const { isRtl, dir } = useLanguage();
  const [active, setActive] = useState(0);
  const s = STORIES[active];
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <section className="border-b border-border/40 bg-muted/25 py-12 sm:py-16" data-testid="stories-section" id="stories">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeader
          eyebrow={isRtl ? "سيناريوهات توضيحية [DEMO]" : "Illustrative scenarios [DEMO]"}
          title={isRtl ? "هكذا يعمل النظام — لا وعوداً، بل تدفّقاً" : "How the system works — not promises, but flow"}
          subtitle={isRtl ? "تُظهر هذه السيناريوهات كيف يخدم النظام الرقمي الناس — لا أسماء حقيقية، لا وجوه، لا بيانات مُختلَقة." : "These scenarios show how the digital system serves people — no real names, no faces, no invented data."}
          noReveal
        />

        {/* Category tabs */}
        <div className="mt-8 flex flex-wrap gap-2">
          {STORIES.map((st, i) => (
            <button
              key={st.id}
              onClick={() => setActive(i)}
              className={`rounded-full px-4 h-9 text-sm font-medium transition-colors ${
                i === active ? "text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground border border-border/60"
              }`}
              style={i === active ? { backgroundColor: `hsl(${st.accent})` } : undefined}
              aria-pressed={i === active}
            >
              {isRtl ? st.catAr : st.catEn}
            </button>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Context */}
          <div className="rounded-3xl border border-border/60 bg-card p-6 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-full text-sm font-bold" style={{ backgroundColor: `hsl(${s.accent} / 0.12)`, color: `hsl(${s.accent})` }}>{s.avatar}</span>
              <span className="text-xs text-muted-foreground">{isRtl ? s.taglineAr : s.taglineEn}</span>
            </div>
            <h3 className="mt-5 font-display text-2xl font-semibold text-foreground text-balance leading-snug">{isRtl ? s.headlineAr : s.headlineEn}</h3>
            <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground text-pretty">{isRtl ? s.scenarioAr : s.scenarioEn}</p>
            <div className="mt-6 rounded-xl border border-[hsl(44_96%_60%)]/20 bg-[hsl(44_96%_60%)]/[0.06] p-4">
              <p className="text-[12px] leading-relaxed text-[hsl(38_60%_40%)] dark:text-[hsl(44_96%_70%)]">{isRtl ? s.noteAr : s.noteEn}</p>
            </div>
            <Link href={s.verify} className="group mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
              <Arrow className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
              {isRtl ? "تحقّق على السجلّ العلني" : "Verify on the public ledger"}
            </Link>
          </div>

          {/* Flow steps */}
          <div className="space-y-3">
            {s.steps.map((step, i) => (
              <div key={i} className="flex items-start gap-3.5 rounded-2xl border border-border/60 bg-card p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `hsl(${s.accent} / 0.12)` }}>
                  <step.Icon className="h-5 w-5" style={{ color: `hsl(${s.accent})` }} aria-hidden />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-semibold text-muted-foreground/60">{String(i + 1).padStart(2, "0")}</span>
                    <p className="text-[14px] font-semibold text-foreground">{isRtl ? step.ar : step.en}</p>
                  </div>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">{isRtl ? step.arD : step.enD}</p>
                </div>
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden />
              </div>
            ))}
            <div className="flex gap-2 pt-1">
              {STORIES.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setActive(i)}
                  aria-label={`${isRtl ? "سيناريو" : "Scenario"} ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all ${i === active ? "w-8 bg-primary" : "w-2.5 bg-border hover:bg-muted-foreground/40"}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
