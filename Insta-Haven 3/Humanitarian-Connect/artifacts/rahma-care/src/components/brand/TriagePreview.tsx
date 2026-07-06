import React, { useMemo, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { Activity, AlertTriangle, ChevronDown, ChevronUp, ShieldCheck, Sparkles } from "lucide-react";

type Urgency = "low" | "medium" | "high" | "critical";
type NeedType =
  | "medical"
  | "shelter"
  | "water"
  | "food"
  | "disability_support"
  | "baby_supplies"
  | "hygiene"
  | "cash";

const NEED_TYPE_WEIGHTS: Record<NeedType, number> = {
  medical: 20,
  shelter: 18,
  water: 15,
  food: 12,
  disability_support: 14,
  baby_supplies: 10,
  cash: 8,
  hygiene: 6,
};
const URGENCY_WEIGHTS: Record<Urgency, number> = { critical: 30, high: 20, medium: 10, low: 5 };

type Shelter = "stable" | "tent" | "damaged" | "displaced";

type ReasonKey =
  | "urgency_critical"
  | "urgency_high"
  | "need_medical"
  | "need_shelter"
  | "need_water"
  | "need_disability"
  | "disability_count"
  | "pregnancy"
  | "chronic"
  | "elderly_count"
  | "children_count"
  | "large_family"
  | "shelter_tent"
  | "shelter_damaged"
  | "shelter_displaced";

interface Reason {
  key: ReasonKey;
  count?: number;
}

interface Result {
  score: number;
  level: "low" | "medium" | "high" | "critical";
  reasons: Reason[];
}

function compute(input: {
  urgency: Urgency;
  needs: Set<NeedType>;
  familySize: number;
  childrenCount: number;
  elderlyCount: number;
  disabilityCount: number;
  hasPregnancy: boolean;
  hasChronicIllness: boolean;
  shelter: Shelter;
}): Result {
  let score = URGENCY_WEIGHTS[input.urgency];
  const reasons: Reason[] = [];
  if (input.urgency === "critical") reasons.push({ key: "urgency_critical" });
  else if (input.urgency === "high") reasons.push({ key: "urgency_high" });

  for (const n of input.needs) score += NEED_TYPE_WEIGHTS[n];
  if (input.needs.has("medical")) reasons.push({ key: "need_medical" });
  if (input.needs.has("shelter")) reasons.push({ key: "need_shelter" });
  if (input.needs.has("water")) reasons.push({ key: "need_water" });
  if (input.needs.has("disability_support")) reasons.push({ key: "need_disability" });

  if (input.disabilityCount > 0) {
    score += Math.min(input.disabilityCount * 8, 20);
    reasons.push({ key: "disability_count", count: input.disabilityCount });
  }
  if (input.hasPregnancy) {
    score += 15;
    reasons.push({ key: "pregnancy" });
  }
  if (input.hasChronicIllness) {
    score += 12;
    reasons.push({ key: "chronic" });
  }
  if (input.elderlyCount > 0) {
    score += Math.min(input.elderlyCount * 5, 15);
    reasons.push({ key: "elderly_count", count: input.elderlyCount });
  }
  if (input.childrenCount > 0) {
    score += Math.min(input.childrenCount * 3, 12);
    if (input.childrenCount >= 3) reasons.push({ key: "children_count", count: input.childrenCount });
  }
  if (input.familySize >= 8) {
    score += 10;
    reasons.push({ key: "large_family" });
  } else if (input.familySize >= 5) {
    score += 5;
  }

  if (input.shelter === "tent") {
    score += 10;
    reasons.push({ key: "shelter_tent" });
  } else if (input.shelter === "damaged") {
    score += 12;
    reasons.push({ key: "shelter_damaged" });
  } else if (input.shelter === "displaced") {
    score += 15;
    reasons.push({ key: "shelter_displaced" });
  }

  const clamped = Math.min(score, 100);
  let level: Result["level"] = "low";
  if (clamped >= 70) level = "critical";
  else if (clamped >= 50) level = "high";
  else if (clamped >= 30) level = "medium";
  return { score: clamped, level, reasons };
}

const COPY = {
  en: {
    eyebrow: "Live triage engine — try it",
    title: "Watch the same logic that scores every real aid request.",
    sub: "Toggle any input on the left. The score, level, and reasons on the right are computed by the exact same rules running on the server. No mock numbers.",
    inputs: "Inputs",
    urgency: "Urgency reported",
    urgencyOpts: { low: "Low", medium: "Medium", high: "High", critical: "Critical" } as Record<Urgency, string>,
    needs: "Needs (tap to toggle)",
    needLabels: {
      medical: "Medical", shelter: "Shelter", water: "Water", food: "Food",
      disability_support: "Disability support", baby_supplies: "Baby supplies",
      hygiene: "Hygiene", cash: "Cash",
    } as Record<NeedType, string>,
    composition: "Household composition",
    children: "Children",
    elderly: "Elderly",
    disability: "With disability",
    family: "Total family size",
    pregnancy: "Pregnant woman or infant",
    chronic: "Chronic illness in household",
    shelter: "Shelter condition",
    shelterOpts: { stable: "Stable", tent: "Tent", damaged: "Damaged", displaced: "Displaced" } as Record<Shelter, string>,
    output: "Result",
    score: "Score",
    level: "Level",
    levels: { low: "Low", medium: "Medium", high: "High", critical: "Critical" } as Record<Result["level"], string>,
    reasons: "Why this score",
    none: "No specific risk factors yet — adjust the inputs.",
    footnote: "This mirrors the server-side priority engine in",
    code: "lib/prioritization.ts",
    audit: "Each real submission stores the score, level, and reasons against the case for auditor review.",
    showFormula: "Show how the score is built",
    hideFormula: "Hide breakdown",
  },
  ar: {
    eyebrow: "محرّك فرز حقيقيّ — جرّبه",
    title: "شاهد نفس المنطق الذي يُقيِّم كلّ طلب مساعدة حقيقيّ.",
    sub: "بدّل أيّ مدخل على اليمين. الدرجة والمستوى والأسباب على اليسار مُحتسبة بنفس القواعد الجارية على الخادم. لا أرقام تمثيليّة.",
    inputs: "المدخلات",
    urgency: "درجة الإلحاح المُبلَّغ عنها",
    urgencyOpts: { low: "منخفضة", medium: "متوسّطة", high: "مرتفعة", critical: "حرجة" } as Record<Urgency, string>,
    needs: "الاحتياجات (اضغط للتبديل)",
    needLabels: {
      medical: "طبّي", shelter: "مأوى", water: "ماء", food: "طعام",
      disability_support: "دعم إعاقة", baby_supplies: "مستلزمات أطفال",
      hygiene: "نظافة", cash: "نقد",
    } as Record<NeedType, string>,
    composition: "تكوين الأسرة",
    children: "أطفال",
    elderly: "كبار سنّ",
    disability: "ذوو إعاقة",
    family: "حجم الأسرة الكلّي",
    pregnancy: "حامل أو رضيع في الأسرة",
    chronic: "مرض مزمن في الأسرة",
    shelter: "حالة المأوى",
    shelterOpts: { stable: "مستقرّ", tent: "خيمة", damaged: "متضرّر", displaced: "نازح" } as Record<Shelter, string>,
    output: "النتيجة",
    score: "الدرجة",
    level: "المستوى",
    levels: { low: "منخفض", medium: "متوسّط", high: "مرتفع", critical: "حرج" } as Record<Result["level"], string>,
    reasons: "لماذا هذه الدرجة",
    none: "لا توجد عوامل خطر محدّدة بعد — عدّل المدخلات.",
    footnote: "هذا يُحاكي محرّك الأولويّة على الخادم في",
    code: "lib/prioritization.ts",
    audit: "كلّ طلب فعليّ يُخزّن الدرجة والمستوى والأسباب مع القضيّة لمراجعة المدقّق.",
    showFormula: "أظهر كيفيّة بناء الدرجة",
    hideFormula: "إخفاء التفاصيل",
  },
};

function reasonText(r: Reason, lang: "en" | "ar"): string {
  const M: Record<ReasonKey, { en: string; ar: string }> = {
    urgency_critical: { en: "Applicant reported critical urgency", ar: "أبلغ مقدّم الطلب عن إلحاح حرج" },
    urgency_high: { en: "Applicant reported high urgency", ar: "أبلغ مقدّم الطلب عن إلحاح مرتفع" },
    need_medical: { en: "Medical need identified", ar: "حاجة طبّية مُحدَّدة" },
    need_shelter: { en: "Shelter need identified", ar: "حاجة مأوى مُحدَّدة" },
    need_water: { en: "Water shortage reported", ar: "نقص مياه مُبلَّغ عنه" },
    need_disability: { en: "Disability support needed", ar: "حاجة لدعم الإعاقة" },
    disability_count: {
      en: `${r.count} person(s) with disability in household`,
      ar: `${r.count} شخص(أشخاص) من ذوي الإعاقة في الأسرة`,
    },
    pregnancy: { en: "Pregnant woman or infant in household", ar: "حامل أو رضيع في الأسرة" },
    chronic: { en: "Chronic illness present in household", ar: "وجود مرض مزمن في الأسرة" },
    elderly_count: {
      en: `${r.count} elderly person(s) in household`,
      ar: `${r.count} من كبار السنّ في الأسرة`,
    },
    children_count: {
      en: `${r.count} children in household`,
      ar: `${r.count} أطفال في الأسرة`,
    },
    large_family: { en: "Large family size", ar: "حجم أسرة كبير" },
    shelter_tent: { en: "Living in tent / temporary shelter", ar: "العيش في خيمة / مأوى مؤقّت" },
    shelter_damaged: { en: "Damaged or destroyed shelter", ar: "مأوى متضرّر أو مهدوم" },
    shelter_displaced: { en: "Displaced / no shelter", ar: "نازح / بلا مأوى" },
  };
  return M[r.key][lang];
}

function levelTone(level: Result["level"]) {
  switch (level) {
    case "critical": return "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30";
    case "high": return "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/30";
    case "medium": return "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "low": return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
  }
}

function barTone(level: Result["level"]) {
  switch (level) {
    case "critical": return "bg-red-500";
    case "high": return "bg-orange-500";
    case "medium": return "bg-amber-500";
    case "low": return "bg-emerald-500";
  }
}

function Stepper({
  label, value, onChange, min = 0, max = 12, id,
}: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; id: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-[13px] text-foreground">{label}</label>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          aria-label={`decrease ${label}`}
          className="h-7 w-7 rounded-md border border-border bg-background hover:bg-muted text-foreground text-sm leading-none"
        >−</button>
        <input
          id={id}
          readOnly
          value={value}
          aria-live="polite"
          className="w-10 h-7 text-center text-[13px] tabular-nums rounded-md border border-border bg-background text-foreground"
        />
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          aria-label={`increase ${label}`}
          className="h-7 w-7 rounded-md border border-border bg-background hover:bg-muted text-foreground text-sm leading-none"
        >+</button>
      </div>
    </div>
  );
}

export default function TriagePreview() {
  const { language } = useLanguage();
  const lang: "en" | "ar" = language === "ar" ? "ar" : "en";
  const t = COPY[lang];
  const isRtl = lang === "ar";

  const [urgency, setUrgency] = useState<Urgency>("high");
  const [needs, setNeeds] = useState<Set<NeedType>>(new Set(["medical", "water"]));
  const [childrenCount, setChildrenCount] = useState(2);
  const [elderlyCount, setElderlyCount] = useState(0);
  const [disabilityCount, setDisabilityCount] = useState(0);
  const [familySize, setFamilySize] = useState(4);
  const [hasPregnancy, setHasPregnancy] = useState(false);
  const [hasChronicIllness, setHasChronicIllness] = useState(false);
  const [shelter, setShelter] = useState<Shelter>("stable");
  const [showFormula, setShowFormula] = useState(false);

  const result = useMemo(
    () => compute({ urgency, needs, familySize, childrenCount, elderlyCount, disabilityCount, hasPregnancy, hasChronicIllness, shelter }),
    [urgency, needs, familySize, childrenCount, elderlyCount, disabilityCount, hasPregnancy, hasChronicIllness, shelter],
  );

  function toggleNeed(n: NeedType) {
    setNeeds((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  }

  return (
    <div
      className="surface-card overflow-hidden"
      role="region"
      aria-label={isRtl ? "محرّك فرز حقيقيّ تفاعليّ" : "Interactive live triage engine"}
    >
      <div className="border-b border-card-border bg-muted/30 px-5 py-3 flex items-center gap-2.5">
        <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{t.eyebrow}</p>
      </div>

      <div className="p-5 sm:p-6 grid lg:grid-cols-2 gap-6">
        {/* Inputs */}
        <div className="space-y-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-2">{t.inputs}</p>
            <h3 className="font-display text-lg font-semibold text-foreground text-balance">{t.title}</h3>
            <p className="mt-1.5 text-[13px] text-muted-foreground leading-relaxed text-pretty">{t.sub}</p>
          </div>

          <fieldset>
            <legend className="text-[12px] font-medium text-foreground mb-2">{t.urgency}</legend>
            <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={t.urgency}>
              {(["low", "medium", "high", "critical"] as Urgency[]).map((u) => {
                const active = urgency === u;
                return (
                  <button
                    key={u}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setUrgency(u)}
                    className={`px-2 py-1.5 rounded-md text-[12px] font-medium border transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-foreground border-border hover:bg-muted"
                    }`}
                  >
                    {t.urgencyOpts[u]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-[12px] font-medium text-foreground mb-2">{t.needs}</legend>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(NEED_TYPE_WEIGHTS) as NeedType[]).map((n) => {
                const active = needs.has(n);
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleNeed(n)}
                    className={`px-2.5 py-1 rounded-full text-[12px] border transition-colors ${
                      active
                        ? "bg-primary/10 text-primary border-primary/40"
                        : "bg-background text-muted-foreground border-border hover:text-foreground"
                    }`}
                  >
                    {t.needLabels[n]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-[12px] font-medium text-foreground mb-1">{t.composition}</legend>
            <Stepper id="tp-children" label={t.children} value={childrenCount} onChange={setChildrenCount} />
            <Stepper id="tp-elderly" label={t.elderly} value={elderlyCount} onChange={setElderlyCount} />
            <Stepper id="tp-disability" label={t.disability} value={disabilityCount} onChange={setDisabilityCount} />
            <Stepper id="tp-family" label={t.family} value={familySize} onChange={setFamilySize} min={1} max={20} />
          </fieldset>

          <fieldset>
            <legend className="text-[12px] font-medium text-foreground mb-2">{t.shelter}</legend>
            <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={t.shelter}>
              {(["stable", "tent", "damaged", "displaced"] as Shelter[]).map((s) => {
                const active = shelter === s;
                return (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setShelter(s)}
                    className={`px-2 py-1.5 rounded-md text-[12px] font-medium border transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-foreground border-border hover:bg-muted"
                    }`}
                  >
                    {t.shelterOpts[s]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-[13px] text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hasPregnancy}
                onChange={(e) => setHasPregnancy(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              {t.pregnancy}
            </label>
            <label className="flex items-center gap-2 text-[13px] text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hasChronicIllness}
                onChange={(e) => setHasChronicIllness(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              {t.chronic}
            </label>
          </div>
        </div>

        {/* Output */}
        <div className="space-y-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{t.output}</p>

          <div className="rounded-lg border border-border bg-background p-4">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[12px] font-medium text-muted-foreground">{t.score}</p>
              <p className="font-display text-3xl font-semibold tabular-nums text-foreground">
                <span aria-live="polite">{result.score}</span>
                <span className="text-base text-muted-foreground"> / 100</span>
              </p>
            </div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuenow={result.score} aria-valuemin={0} aria-valuemax={100}>
              <div
                className={`h-full ${barTone(result.level)} transition-all duration-300`}
                style={{ width: `${result.score}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-[12px] font-medium text-muted-foreground">{t.level}</p>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${levelTone(result.level)}`}
                aria-live="polite"
              >
                {result.level === "critical" && <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                {result.level !== "critical" && <Sparkles className="h-3 w-3" aria-hidden="true" />}
                {t.levels[result.level]}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-background p-4">
            <p className="text-[12px] font-medium text-foreground mb-2">{t.reasons}</p>
            {result.reasons.length === 0 ? (
              <p className="text-[12.5px] text-muted-foreground italic">{t.none}</p>
            ) : (
              <ul className="space-y-1.5" aria-live="polite">
                {result.reasons.map((r, i) => (
                  <li key={`${r.key}-${i}`} className="flex items-start gap-2 text-[12.5px] text-foreground">
                    <span className={`mt-1.5 h-1.5 w-1.5 rounded-full flex-shrink-0 ${barTone(result.level)}`} aria-hidden="true" />
                    <span>{reasonText(r, lang)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFormula((s) => !s)}
            className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground transition-colors"
            aria-expanded={showFormula}
          >
            {showFormula ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {showFormula ? t.hideFormula : t.showFormula}
          </button>
          {showFormula && (
            <div className="rounded-lg border border-dashed border-border bg-muted/30 p-3 text-[12px] text-muted-foreground space-y-1 font-mono leading-relaxed">
              <div>urgency · {urgency} = +{URGENCY_WEIGHTS[urgency]}</div>
              {[...needs].map((n) => (<div key={n}>need · {n} = +{NEED_TYPE_WEIGHTS[n]}</div>))}
              {disabilityCount > 0 && <div>disability × {disabilityCount} = +{Math.min(disabilityCount * 8, 20)}</div>}
              {hasPregnancy && <div>pregnancy = +15</div>}
              {hasChronicIllness && <div>chronic = +12</div>}
              {elderlyCount > 0 && <div>elderly × {elderlyCount} = +{Math.min(elderlyCount * 5, 15)}</div>}
              {childrenCount > 0 && <div>children × {childrenCount} = +{Math.min(childrenCount * 3, 12)}</div>}
              {familySize >= 8 ? <div>family ≥ 8 = +10</div> : familySize >= 5 ? <div>family ≥ 5 = +5</div> : null}
              {shelter === "tent" && <div>shelter · tent = +10</div>}
              {shelter === "damaged" && <div>shelter · damaged = +12</div>}
              {shelter === "displaced" && <div>shelter · displaced = +15</div>}
              <div className="pt-1 mt-1 border-t border-border/60 text-foreground">total (capped at 100) = {result.score}</div>
            </div>
          )}

          <div className="flex items-start gap-2 text-[11.5px] text-muted-foreground border-t border-border pt-3">
            <ShieldCheck className="h-3.5 w-3.5 mt-0.5 text-primary flex-shrink-0" aria-hidden="true" />
            <p>
              {t.footnote} <code className="px-1 py-0.5 rounded bg-muted text-foreground font-mono text-[11px]">{t.code}</code>. {t.audit}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
