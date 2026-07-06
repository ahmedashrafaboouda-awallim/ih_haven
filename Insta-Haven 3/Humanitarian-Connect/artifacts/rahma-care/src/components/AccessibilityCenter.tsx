import React, { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n";
import {
  Accessibility,
  Type as TypeIcon,
  Contrast,
  Sparkles,
  BookOpen,
  RotateCcw,
  Keyboard,
} from "lucide-react";

export type TextScale = "default" | "large" | "xlarge";

export type Prefs = {
  textScale: TextScale;
  highContrast: boolean;
  reducedMotion: boolean;
  easyReading: boolean;
};

export const A11Y_DEFAULTS: Prefs = {
  textScale: "default",
  highContrast: false,
  reducedMotion: false,
  easyReading: false,
};

const DEFAULTS = A11Y_DEFAULTS;

export const A11Y_STORAGE_KEY = "rahma_a11y_prefs_v1";
const STORAGE_KEY = A11Y_STORAGE_KEY;

export function readA11yPrefs(): Prefs {
  return readPrefs();
}

export function writeA11yPrefs(p: Prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {}
  applyPrefs(p);
}

function readPrefs(): Prefs {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw);
    return {
      textScale: ["default", "large", "xlarge"].includes(parsed.textScale)
        ? parsed.textScale
        : "default",
      highContrast: !!parsed.highContrast,
      reducedMotion: !!parsed.reducedMotion,
      easyReading: !!parsed.easyReading,
    };
  } catch {
    return DEFAULTS;
  }
}

function applyPrefs(p: Prefs) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("a11y-text-large", p.textScale === "large");
  root.classList.toggle("a11y-text-xlarge", p.textScale === "xlarge");
  root.classList.toggle("a11y-high-contrast", p.highContrast);
  root.classList.toggle("a11y-reduced-motion", p.reducedMotion);
  root.classList.toggle("a11y-easy-reading", p.easyReading);
}

// Apply persisted prefs as early as possible (called from main.tsx too if desired)
export function bootAccessibilityPrefs() {
  applyPrefs(readPrefs());
}

const COPY = {
  en: {
    open: "Accessibility",
    title: "Accessibility & comfort",
    description:
      "Adjust how BuildersPalestine looks and reads. Your choices are saved on this device.",
    textSize: "Text size",
    sizeDefault: "Default",
    sizeLarge: "Large",
    sizeXLarge: "Extra large",
    highContrast: "High contrast",
    highContrastHint: "Stronger borders and text for low-vision comfort.",
    reducedMotion: "Reduce motion",
    reducedMotionHint: "Disable animations and parallax movement.",
    easyReading: "Easy reading",
    easyReadingHint: "Wider line spacing and slightly larger letters.",
    screenReader: "Screen reader friendly",
    screenReaderHint:
      "Pages use semantic headings, ARIA labels, and visible focus rings throughout.",
    keyboard: "Keyboard navigation",
    keyboardHint:
      "Press Tab to move, Enter to activate. Use the “Skip to content” link at the top of any page.",
    hotkeys: "Keyboard shortcuts",
    hotkeysHint:
      "Alt + K: Open accessibility menu · Alt + H: Home · Alt + A: Request Aid · Alt + T: Track Case · Alt + S: Settings",
    reset: "Reset to defaults",
    done: "Done",
  },
  ar: {
    open: "الوصول",
    title: "إعدادات الوصول والراحة",
    description: "اضبط طريقة عرض بنّاؤو فلسطين وقراءته. تُحفظ اختياراتك على هذا الجهاز.",
    textSize: "حجم النصّ",
    sizeDefault: "افتراضيّ",
    sizeLarge: "كبير",
    sizeXLarge: "كبير جدّاً",
    highContrast: "تباين عالٍ",
    highContrastHint: "حدود وألوان نصّ أقوى لراحة ضعاف البصر.",
    reducedMotion: "تقليل الحركة",
    reducedMotionHint: "إيقاف الرسوم المتحرّكة والتحرّكات.",
    easyReading: "قراءة ميسّرة",
    easyReadingHint: "تباعد أوسع بين الأسطر وحروف أكبر قليلاً.",
    screenReader: "متوافق مع قارئ الشاشة",
    screenReaderHint:
      "تستخدم الصفحات عناوين دلاليّة وتسميات ARIA وحلقات تركيز ظاهرة في كلّ مكان.",
    keyboard: "التنقّل بلوحة المفاتيح",
    keyboardHint:
      "اضغط Tab للتنقّل، Enter للتفعيل. استخدم رابط «تخطّي إلى المحتوى» أعلى كلّ صفحة.",
    hotkeys: "اختصارات لوحة المفاتيح",
    hotkeysHint:
      "Alt + K: فتح مركز الوصول · Alt + H: الرئيسية · Alt + A: طلب المساعدة · Alt + T: تتبع الحالات · Alt + S: الإعدادات",
    reset: "إعادة الافتراضي",
    done: "تمّ",
  },
} as const;

const SHORTCUTS_EN = [
  { key: "accessibility", label: "Open accessibility menu", keys: ["Alt", "K"] },
  { key: "home", label: "Go to home page", keys: ["Alt", "H"] },
  { key: "aid", label: "Request aid", keys: ["Alt", "A"] },
  { key: "track", label: "Track aid case", keys: ["Alt", "T"] },
  { key: "settings", label: "Dashboard settings", keys: ["Alt", "S"] },
  { key: "escape", label: "Close any overlay", keys: ["Esc"] },
];

const SHORTCUTS_AR = [
  { key: "accessibility", label: "فتح مركز الوصول", keys: ["Alt", "K"] },
  { key: "home", label: "الصفحة الرئيسية", keys: ["Alt", "H"] },
  { key: "aid", label: "طلب المساعدة", keys: ["Alt", "A"] },
  { key: "track", label: "تتبع حالة", keys: ["Alt", "T"] },
  { key: "settings", label: "إعدادات اللوحة", keys: ["Alt", "S"] },
  { key: "escape", label: "إغلاق أي نافذة", keys: ["Esc"] },
];

export default function AccessibilityCenter({
  triggerClassName,
}: {
  triggerClassName?: string;
}) {
  const { language } = useLanguage();
  const t = COPY[language === "ar" ? "ar" : "en"];
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);

  // keyboard shortcuts listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        document.activeElement?.getAttribute("contenteditable") === "true"
      ) {
        return;
      }
      if (e.altKey) {
        const key = e.key.toLowerCase();
        if (key === "k") {
          e.preventDefault();
          setOpen((prev) => !prev);
        } else if (key === "h") {
          e.preventDefault();
          window.location.href = "/";
        } else if (key === "a") {
          e.preventDefault();
          window.location.href = "/request-aid";
        } else if (key === "t") {
          e.preventDefault();
          window.location.href = "/track";
        } else if (key === "s") {
          e.preventDefault();
          window.location.href = "/dashboard/settings";
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // hydrate
  useEffect(() => {
    const p = readPrefs();
    setPrefs(p);
    applyPrefs(p);
  }, []);

  // persist + apply on change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
    applyPrefs(prefs);
  }, [prefs]);

  const sizeOptions = useMemo(
    () => [
      { value: "default" as TextScale, label: t.sizeDefault },
      { value: "large" as TextScale, label: t.sizeLarge },
      { value: "xlarge" as TextScale, label: t.sizeXLarge },
    ],
    [t],
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={
            triggerClassName ??
            "h-9 w-9 rounded-lg text-muted-foreground hover:text-foreground"
          }
          aria-label={t.open}
          data-testid="button-accessibility"
        >
          <Accessibility className="h-[18px] w-[18px]" aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Accessibility className="h-5 w-5 text-primary" aria-hidden="true" />
            {t.title}
          </DialogTitle>
          <DialogDescription className="text-pretty">{t.description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-2">
          {/* text size */}
          <fieldset>
            <legend className="flex items-center gap-2 text-sm font-medium text-foreground mb-3">
              <TypeIcon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              {t.textSize}
            </legend>
            <div role="radiogroup" aria-label={t.textSize} className="grid grid-cols-3 gap-2">
              {sizeOptions.map((opt) => {
                const active = prefs.textScale === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setPrefs((p) => ({ ...p, textScale: opt.value }))}
                    className={`min-h-11 px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
                      active
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                    data-testid={`btn-text-${opt.value}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* high contrast */}
          <Toggle
            id="a11y-contrast"
            icon={<Contrast className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
            label={t.highContrast}
            hint={t.highContrastHint}
            checked={prefs.highContrast}
            onChange={(v) => setPrefs((p) => ({ ...p, highContrast: v }))}
          />

          {/* reduced motion */}
          <Toggle
            id="a11y-motion"
            icon={<Sparkles className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
            label={t.reducedMotion}
            hint={t.reducedMotionHint}
            checked={prefs.reducedMotion}
            onChange={(v) => setPrefs((p) => ({ ...p, reducedMotion: v }))}
          />

          {/* easy reading */}
          <Toggle
            id="a11y-easy"
            icon={<BookOpen className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
            label={t.easyReading}
            hint={t.easyReadingHint}
            checked={prefs.easyReading}
            onChange={(v) => setPrefs((p) => ({ ...p, easyReading: v }))}
          />

          {/* informational notes — actionable, not decorative */}
          <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-3">
            <Note title={t.screenReader} body={t.screenReaderHint} />
            <Note title={t.keyboard} body={t.keyboardHint} />
          </div>

          {/* Keyboard shortcuts visual guide */}
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
            <p className="flex items-center gap-2 text-[12.5px] font-semibold text-foreground mb-3">
              <Keyboard className="h-3.5 w-3.5 text-primary" aria-hidden />
              {language === "ar" ? "اختصارات لوحة المفاتيح" : "Keyboard shortcuts"}
            </p>
            <div className="grid grid-cols-1 gap-2">
              {(language === "ar" ? SHORTCUTS_AR : SHORTCUTS_EN).map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-muted-foreground">{s.label}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {s.keys.map((k, i) => (
                      <span key={i} className="flex items-center gap-1">
                        {i > 0 && <span className="text-[10px] text-muted-foreground">+</span>}
                        <kbd className="inline-flex items-center justify-center rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-mono font-semibold text-foreground shadow-sm min-w-[24px]">
                          {k}
                        </kbd>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="flex-row justify-between sm:justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPrefs(DEFAULTS)}
            className="gap-1.5 text-muted-foreground"
            data-testid="btn-a11y-reset"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.reset}
          </Button>
          <Button size="sm" onClick={() => setOpen(false)} data-testid="btn-a11y-done">
            {t.done}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Toggle({
  id,
  icon,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  icon: React.ReactNode;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex-1 min-w-0">
        <Label
          htmlFor={id}
          className="flex items-center gap-2 text-sm font-medium text-foreground cursor-pointer"
        >
          {icon}
          {label}
        </Label>
        <p className="mt-1 text-xs text-muted-foreground text-pretty">{hint}</p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        data-testid={`switch-${id}`}
      />
    </div>
  );
}

function Note({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <p className="text-[12.5px] font-medium text-foreground">{title}</p>
      <p className="mt-0.5 text-[12px] text-muted-foreground leading-relaxed text-pretty">
        {body}
      </p>
    </div>
  );
}
