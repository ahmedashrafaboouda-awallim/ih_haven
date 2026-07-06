import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n";
import {
  AlertOctagon,
  HeartHandshake,
  Eye,
  Type as TypeIcon,
  Contrast,
  Sparkles,
  BookOpen,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Info,
} from "lucide-react";
import {
  A11Y_DEFAULTS,
  readA11yPrefs,
  writeA11yPrefs,
  type Prefs,
  type TextScale,
} from "@/components/AccessibilityCenter";

const COPY = {
  ar: {
    eyebrow: "الوصول للجميع",
    title: "ادخلي بطريقتك. الكرامة واحدة.",
    subtitle:
      "كل من يستخدم BuildersPalestine يبدأ من نفس النقطة. اختاري الباب الذي يناسبك، واضبطي العرض كما يريحك. كل اختياراتك تُحفظ على هذا الجهاز فقط.",
    doorsTitle: "ثلاث أبواب",
    doorsSubtitle: "باب واحد يكفي.",
    door1: { title: "أحتاج مساعدة", body: "نجدة فورية، صوت أو نص.", href: "/request-aid/voice" },
    door2: { title: "أريد أن أساعد", body: "تبرّعي، تكفّلي، تطوّعي.", href: "/sponsor-a-family" },
    door3: { title: "أراقب وأتعلّم", body: "الدفتر العلني، الخريطة، البروتوكول.", href: "/launch" },
    settingsTitle: "اضبطي العرض",
    settingsSubtitle: "كل تغيير يطبَّق فوراً على كل صفحات الموقع.",
    textSize: "حجم النصّ",
    sizeDefault: "افتراضي",
    sizeLarge: "كبير",
    sizeXLarge: "كبير جدّاً",
    highContrast: "تباين عالٍ",
    highContrastHint: "حدود وألوان نصّ أقوى لراحة ضعاف البصر.",
    reducedMotion: "تقليل الحركة",
    reducedMotionHint: "إيقاف الرسوم المتحرّكة والتحرّكات.",
    easyReading: "قراءة ميسّرة",
    easyReadingHint: "تباعد أوسع وحروف أكبر قليلاً للقراءة الطويلة.",
    reset: "إعادة الافتراضي",
    saved: "تمّ الحفظ.",
    honestyTitle: "ما لم نبنه بعد — بصراحة",
    honestyBody:
      "وضع لغة الإشارة، ووضع الأطفال، ومكتبة الرموز العالمية، والتعرّف على الإشارة بـ AI: قيد التطوير. لن نعرضها كأزرار وهميّة. ما تجدينه هنا حقيقي ويعمل اليوم.",
    standardsTitle: "ما يعمل الآن",
    standards: [
      "تباين AA على كامل الموقع، ومستوى AAA في النصوص الكبيرة.",
      "تنقّل كامل بلوحة المفاتيح، مع رابط «تخطّي إلى المحتوى».",
      "علامات ARIA دلاليّة وعناوين ترتيبية لقارئ الشاشة.",
      "احترام إعداد «تقليل الحركة» على مستوى النظام تلقائياً.",
      "عربيّة أوّلاً، RTL كامل، وخطوط واضحة عند التكبير.",
    ],
  },
  en: {
    eyebrow: "Access for everyone",
    title: "Enter your way. The dignity is the same.",
    subtitle:
      "Everyone using BuildersPalestine starts from the same place. Pick the door that fits you and tune the display to your comfort. Choices are saved on this device only.",
    doorsTitle: "Three doors",
    doorsSubtitle: "One is enough.",
    door1: { title: "I need help", body: "Send an SOS in voice or text.", href: "/request-aid/voice" },
    door2: { title: "I want to help", body: "Donate, sponsor, volunteer.", href: "/sponsor-a-family" },
    door3: { title: "I watch & verify", body: "Public ledger, atlas, protocol.", href: "/launch" },
    settingsTitle: "Tune the display",
    settingsSubtitle: "Each change applies instantly across the whole site.",
    textSize: "Text size",
    sizeDefault: "Default",
    sizeLarge: "Large",
    sizeXLarge: "Extra large",
    highContrast: "High contrast",
    highContrastHint: "Stronger borders and text for low-vision comfort.",
    reducedMotion: "Reduce motion",
    reducedMotionHint: "Disable animations and parallax movement.",
    easyReading: "Easy reading",
    easyReadingHint: "Wider line spacing and slightly larger letters for long reads.",
    reset: "Reset to defaults",
    saved: "Saved.",
    honestyTitle: "What we have not built yet — honestly",
    honestyBody:
      "Sign-language mode, kids mode, a universal pictogram library, and AI sign-recognition are in development. We will not show them as fake buttons. What is here is real and works today.",
    standardsTitle: "What works now",
    standards: [
      "AA contrast site-wide, AAA on large text.",
      "Full keyboard navigation with a Skip-to-content link.",
      "Semantic ARIA landmarks and ordered headings for screen readers.",
      "Respects your OS-level reduce-motion preference automatically.",
      "Arabic-first, full RTL, legible typography at every zoom level.",
    ],
  },
} as const;

export default function Access() {
  const { language, isRtl } = useLanguage();
  const t = COPY[language === "ar" ? "ar" : "en"];
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  const [prefs, setPrefs] = useState<Prefs>(A11Y_DEFAULTS);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    setPrefs(readA11yPrefs());
  }, []);

  useEffect(() => {
    writeA11yPrefs(prefs);
    setSavedFlash(true);
    const id = setTimeout(() => setSavedFlash(false), 1200);
    return () => clearTimeout(id);
  }, [prefs]);

  const sizes: { v: TextScale; label: string }[] = [
    { v: "default", label: t.sizeDefault },
    { v: "large", label: t.sizeLarge },
    { v: "xlarge", label: t.sizeXLarge },
  ];

  const doors = [
    {
      icon: AlertOctagon,
      data: t.door1,
      ring: "ring-rose-500/30 hover:ring-rose-500/60 bg-rose-500/5 text-rose-600 dark:text-rose-400",
    },
    {
      icon: HeartHandshake,
      data: t.door2,
      ring: "ring-emerald-500/30 hover:ring-emerald-500/60 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400",
    },
    {
      icon: Eye,
      data: t.door3,
      ring: "ring-amber-500/30 hover:ring-amber-500/60 bg-amber-500/5 text-amber-600 dark:text-amber-400",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="flex-1">
        {/* HERO */}
        <section className="border-b border-border/40 bg-gradient-to-b from-muted/40 to-background py-12 sm:py-16">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-primary">
              {t.eyebrow}
            </p>
            <h1
              className={`mt-3 text-display-2 text-balance ${
                isRtl ? "text-right" : ""
              }`}
            >
              {t.title}
            </h1>
            <p
              className={`mt-5 max-w-2xl text-lg text-muted-foreground leading-relaxed text-pretty ${
                isRtl ? "text-right ms-auto" : ""
              }`}
            >
              {t.subtitle}
            </p>
          </div>
        </section>

        {/* THREE DOORS */}
        <section className="border-b border-border/40 py-12 sm:py-16" aria-labelledby="doors-h">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className={isRtl ? "text-right" : ""}>
              <p className="text-xs font-semibold tracking-[0.2em] uppercase text-primary">
                {t.doorsTitle}
              </p>
              <h2 id="doors-h" className="mt-3 text-display-3 text-balance">
                {t.doorsSubtitle}
              </h2>
            </div>

            <ul className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-5" role="list">
              {doors.map(({ icon: Icon, data, ring }) => (
                <li key={data.title}>
                  <Link
                    href={data.href}
                    className={`group flex flex-col h-full rounded-2xl ring-1 ${ring} p-7 transition-all duration-300 hover:-translate-y-1 focus-visible:-translate-y-1 outline-none ${isRtl ? "text-right" : ""}`}
                  >
                    <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-background/60 backdrop-blur ring-1 ring-current/30">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <h3 className="mt-6 font-display text-2xl font-semibold tracking-tight text-foreground">
                      {data.title}
                    </h3>
                    <p className="mt-2 text-base text-muted-foreground leading-relaxed flex-1">
                      {data.body}
                    </p>
                    <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-foreground/80 group-hover:text-foreground transition-colors">
                      {isRtl ? "ادخلي" : "Enter"}
                      <Arrow className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* SETTINGS */}
        <section
          className="border-b border-border/40 py-12 sm:py-16 bg-muted/30"
          aria-labelledby="settings-h"
        >
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <div className={`flex items-end justify-between gap-4 flex-wrap`}>
              <div className={isRtl ? "text-right" : ""}>
                <h2 id="settings-h" className="text-display-3 text-balance">
                  {t.settingsTitle}
                </h2>
                <p className="mt-2 text-muted-foreground">{t.settingsSubtitle}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 transition-opacity ${savedFlash ? "opacity-100" : "opacity-0"}`}
                aria-live="polite"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t.saved}
              </span>
            </div>

            <div className="mt-10 space-y-8 rounded-2xl border border-border bg-card p-7">
              {/* text size */}
              <fieldset>
                <legend className={`flex items-center gap-2 text-sm font-medium text-foreground mb-3`}>
                  <TypeIcon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  {t.textSize}
                </legend>
                <div role="radiogroup" aria-label={t.textSize} className="grid grid-cols-3 gap-2">
                  {sizes.map((opt) => {
                    const active = prefs.textScale === opt.v;
                    return (
                      <button
                        key={opt.v}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setPrefs((p) => ({ ...p, textScale: opt.v }))}
                        className={`min-h-12 px-3 py-3 rounded-lg border text-sm font-medium transition-colors ${
                          active
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                        }`}
                        data-testid={`access-text-${opt.v}`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <PageToggle
                id="access-contrast"
                icon={<Contrast className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
                label={t.highContrast}
                hint={t.highContrastHint}
                checked={prefs.highContrast}
                onChange={(v) => setPrefs((p) => ({ ...p, highContrast: v }))}
                isRtl={isRtl}
              />
              <PageToggle
                id="access-motion"
                icon={<Sparkles className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
                label={t.reducedMotion}
                hint={t.reducedMotionHint}
                checked={prefs.reducedMotion}
                onChange={(v) => setPrefs((p) => ({ ...p, reducedMotion: v }))}
                isRtl={isRtl}
              />
              <PageToggle
                id="access-easy"
                icon={<BookOpen className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
                label={t.easyReading}
                hint={t.easyReadingHint}
                checked={prefs.easyReading}
                onChange={(v) => setPrefs((p) => ({ ...p, easyReading: v }))}
                isRtl={isRtl}
              />

              <div className={`pt-2 flex ${isRtl ? "justify-start" : "justify-end"}`}>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setPrefs(A11Y_DEFAULTS)}
                  className="gap-1.5 text-muted-foreground"
                  data-testid="access-reset"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.reset}
                </Button>
              </div>
            </div>

            {/* what works now */}
            <div className={`mt-12 ${isRtl ? "text-right" : ""}`}>
              <h3 className="font-display text-xl font-semibold tracking-tight inline-flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                {t.standardsTitle}
              </h3>
              <ul className="mt-4 space-y-2.5" role="list">
                {t.standards.map((s) => (
                  <li
                    key={s}
                    className={`flex items-start gap-3 text-sm text-muted-foreground leading-relaxed`}
                  >
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0"
                    />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* honesty */}
            <div className={`mt-10 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6 ${isRtl ? "text-right" : ""}`}>
              <h3 className="font-display text-lg font-semibold tracking-tight inline-flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <Info className="h-4.5 w-4.5" aria-hidden="true" />
                {t.honestyTitle}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-foreground/80">{t.honestyBody}</p>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

function PageToggle({
  id,
  icon,
  label,
  hint,
  checked,
  onChange,
  isRtl,
}: {
  id: string;
  icon: React.ReactNode;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  isRtl: boolean;
}) {
  return (
    <div className={`flex items-start justify-between gap-5`}>
      <div className={`flex-1 min-w-0 ${isRtl ? "text-right" : ""}`}>
        <Label
          htmlFor={id}
          className={`flex items-center gap-2 text-base font-medium text-foreground cursor-pointer`}
        >
          {icon}
          {label}
        </Label>
        <p className="mt-1 text-sm text-muted-foreground text-pretty leading-relaxed">{hint}</p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        data-testid={`access-switch-${id}`}
      />
    </div>
  );
}
