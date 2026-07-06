import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  Pause,
  Play,
  Volume2,
  VolumeX,
  Gauge,
  ArrowRight,
  ArrowLeft,
  Heart,
  X,
  Globe2,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type MartyrEntry = {
  id: string;
  fullName: string;
  ageAtMartyrdom: number | null;
  gender: string;
  governorate: string;
  area: string;
  dateOfMartyrdom: string | null;
  causeBrief: string;
  memorialNoteAr: string;
  memorialNoteEn: string;
};

type GlobalAgg = {
  totalPledges: number;
  distinctCountries: number;
  distinctNamesCarried: number;
};

const GOV_AR: Record<string, string> = {
  gaza_city: "مدينة غزة",
  north_gaza: "شمال غزة",
  deir_al_balah: "دير البلح",
  khan_younis: "خان يونس",
  rafah: "رفح",
};
const GOV_EN: Record<string, string> = {
  gaza_city: "Gaza City",
  north_gaza: "North Gaza",
  deir_al_balah: "Deir al-Balah",
  khan_younis: "Khan Younis",
  rafah: "Rafah",
};

const SPEEDS = [
  { id: "slow", labelAr: "بطيء", labelEn: "Slow", ms: 12_000 },
  { id: "normal", labelAr: "عادي", labelEn: "Normal", ms: 8_000 },
  { id: "quick", labelAr: "سريع", labelEn: "Quick", ms: 5_000 },
] as const;

type SpeedId = typeof SPEEDS[number]["id"];

function formatDate(iso: string | null, isRtl: boolean): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(isRtl ? "ar-EG" : "en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

function pickArabicVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const candidates = voices.filter((v) => v.lang.toLowerCase().startsWith("ar"));
  if (candidates.length === 0) return null;
  return (
    candidates.find((v) => /female|amal|salma|hala|leila|laila|naayf|female/i.test(v.name)) ||
    candidates[0] ||
    null
  );
}

export default function Recital() {
  const { isRtl } = useLanguage();
  const [entries, setEntries] = useState<MartyrEntry[]>([]);
  const [agg, setAgg] = useState<GlobalAgg | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [speakOn, setSpeakOn] = useState(false);
  const [speed, setSpeed] = useState<SpeedId>("normal");
  const speedMs = useMemo(
    () => SPEEDS.find((s) => s.id === speed)?.ms ?? 8000,
    [speed],
  );

  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const speakOnRef = useRef(speakOn);
  speakOnRef.current = speakOn;

  // Load all verified martyrs (paginated; we fetch up to ~500).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [listRes, aggRes] = await Promise.all([
          fetch(`${API_BASE}/martyrs?pageSize=100&page=1`),
          fetch(`${API_BASE}/martyrs/aggregate/pledges`),
        ]);
        if (!listRes.ok) throw new Error("list_failed");
        const j = (await listRes.json()) as {
          total: number;
          entries: MartyrEntry[];
        };
        if (cancelled) return;
        let all = j.entries;
        // Paginate forward if there are more.
        const totalPages = Math.ceil(j.total / 100);
        for (let p = 2; p <= totalPages && p <= 5 && !cancelled; p++) {
          const r = await fetch(`${API_BASE}/martyrs?pageSize=100&page=${p}`);
          if (!r.ok) break;
          const next = (await r.json()) as { entries: MartyrEntry[] };
          all = all.concat(next.entries);
        }
        if (cancelled) return;
        setEntries(all);
        if (aggRes.ok) setAgg((await aggRes.json()) as GlobalAgg);
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load voice list once SpeechSynthesis is ready.
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const refresh = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };
    refresh();
    window.speechSynthesis.addEventListener("voiceschanged", refresh);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", refresh);
      window.speechSynthesis.cancel();
    };
  }, []);

  // Cycle through entries.
  useEffect(() => {
    if (paused || entries.length === 0) return;
    const t = setTimeout(() => {
      setIndex((i) => (i + 1) % entries.length);
    }, speedMs);
    return () => clearTimeout(t);
  }, [paused, entries.length, index, speedMs]);

  // Speak the current name.
  useEffect(() => {
    if (!speakOnRef.current) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (entries.length === 0) return;
    const cur = entries[index];
    if (!cur) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(cur.fullName);
    const arVoice = pickArabicVoice(voicesRef.current);
    if (arVoice) {
      u.voice = arVoice;
      u.lang = arVoice.lang;
    } else {
      u.lang = "ar";
    }
    u.rate = 0.85;
    u.pitch = 1.0;
    u.volume = 0.9;
    try {
      window.speechSynthesis.speak(u);
    } catch {
      /* ignore */
    }
    return () => {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    };
  }, [index, entries, speakOn]);

  // Stop speech when toggled off or paused.
  useEffect(() => {
    if ((paused || !speakOn) && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
  }, [paused, speakOn]);

  const current = entries[index];
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const next = () => setIndex((i) => (i + 1) % Math.max(1, entries.length));
  const prev = () => setIndex((i) => (i - 1 + entries.length) % Math.max(1, entries.length));

  const govLabel = (gov: string) =>
    (isRtl ? GOV_AR[gov] : GOV_EN[gov]) ?? gov;

  return (
    <div
      className="min-h-screen bg-[#050a0d] text-[#f5efe1] flex flex-col relative overflow-hidden"
      dir={isRtl ? "rtl" : "ltr"}
      data-testid="recital-root"
    >
      {/* Ambient candle-glow background */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none opacity-40"
        style={{
          background:
            "radial-gradient(circle at 50% 60%, rgba(212,185,106,0.22) 0%, rgba(212,185,106,0.06) 28%, transparent 55%), radial-gradient(circle at 15% 85%, rgba(26,140,117,0.12) 0%, transparent 40%), radial-gradient(circle at 85% 20%, rgba(26,140,117,0.08) 0%, transparent 35%)",
        }}
      />

      {/* Header strip */}
      <header className="relative z-10 px-6 py-5 flex items-center justify-between border-b border-white/5">
        <Link
          href="/martyrs"
          className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.32em] text-[#d4b96a]/80 hover:text-[#d4b96a] transition-colors"
        >
          <X className="h-3.5 w-3.5" />
          {isRtl ? "إنهاء التلاوة" : "End the recital"}
        </Link>
        <div className="text-center">
          <div className="text-[10px] uppercase tracking-[0.4em] text-[#d4b96a]/70">
            {isRtl ? "تلاوة الأسماء" : "Reading of the Names"}
          </div>
          {entries.length > 0 && (
            <div className="mt-1 text-xs text-[#f5efe1]/60 tabular-nums">
              {isRtl
                ? `الاسم ${(index + 1).toLocaleString("ar-EG")} من ${entries.length.toLocaleString("ar-EG")}`
                : `Name ${index + 1} of ${entries.length}`}
            </div>
          )}
        </div>
        <div className="text-end min-w-[120px]">
          {agg && agg.totalPledges > 0 && (
            <div className="text-[10px] uppercase tracking-[0.28em] text-[#f5efe1]/60">
              <Globe2 className="h-3 w-3 inline-block me-1" aria-hidden />
              {isRtl
                ? `${agg.distinctCountries.toLocaleString("ar-EG")} دولة معنا`
                : `${agg.distinctCountries.toLocaleString("en")} countries with us`}
            </div>
          )}
        </div>
      </header>

      {/* Main stage */}
      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-10">
        {loading ? (
          <p className="text-[#f5efe1]/60 text-sm tracking-widest uppercase">
            {isRtl ? "تُجمع الأسماء بحُرمة…" : "Gathering the names with reverence…"}
          </p>
        ) : error || entries.length === 0 ? (
          <div className="text-center max-w-md">
            <p className="text-[#f5efe1]/80">
              {isRtl
                ? "لا توجد أسماء موثّقة بعد. تَعَود لاحقًا."
                : "No verified names yet. Please return soon."}
            </p>
            <Button asChild variant="outline" className="mt-6 bg-transparent border-[#d4b96a]/40 text-[#f5efe1] hover:bg-[#d4b96a]/10">
              <Link href="/martyrs">{isRtl ? "إلى الجدار" : "Back to the wall"}</Link>
            </Button>
          </div>
        ) : current ? (
          <article
            key={current.id}
            className="text-center max-w-3xl animate-fade-in-up"
            data-testid={`recital-name-${current.id}`}
          >
            <div className="text-[10px] uppercase tracking-[0.4em] text-[#d4b96a]/70 mb-6">
              {isRtl ? "نقولُ اسمَه" : "We say their name"}
            </div>
            <h1
              className="font-serif text-5xl md:text-7xl lg:text-8xl leading-[1.1] text-[#f5efe1]"
              style={{
                fontFamily: isRtl
                  ? "'Noto Naskh Arabic', serif"
                  : "'Cormorant Garamond', serif",
              }}
            >
              {current.fullName}
            </h1>

            <div className="mt-8 text-base md:text-lg text-[#f5efe1]/75 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              {current.ageAtMartyrdom !== null && current.ageAtMartyrdom !== undefined && (
                <span>
                  {isRtl
                    ? `${current.ageAtMartyrdom.toLocaleString("ar-EG")} سنة`
                    : `${current.ageAtMartyrdom} years old`}
                </span>
              )}
              {current.governorate && (
                <>
                  <span aria-hidden className="opacity-40">·</span>
                  <span>{govLabel(current.governorate)}</span>
                </>
              )}
              {current.dateOfMartyrdom && (
                <>
                  <span aria-hidden className="opacity-40">·</span>
                  <span>{formatDate(current.dateOfMartyrdom, isRtl)}</span>
                </>
              )}
            </div>

            {(current.memorialNoteAr || current.memorialNoteEn) && (
              <blockquote
                className="mt-8 text-base md:text-lg italic text-[#f5efe1]/65 max-w-xl mx-auto leading-relaxed"
                style={{
                  fontFamily: isRtl
                    ? "'Noto Naskh Arabic', serif"
                    : "'Cormorant Garamond', serif",
                }}
              >
                «{isRtl ? current.memorialNoteAr || current.memorialNoteEn : current.memorialNoteEn || current.memorialNoteAr}»
              </blockquote>
            )}

            <div className="mt-12 flex flex-wrap items-center justify-center gap-3">
              <Button
                asChild
                size="lg"
                className="bg-[#d4b96a] text-[#0a1f1c] hover:bg-[#c4a85a] font-medium"
              >
                <Link href={`/martyrs?focus=${encodeURIComponent(current.id)}`}>
                  <Heart className="h-4 w-4 me-2" />
                  {isRtl ? "احمل اسمه" : "Carry this name"}
                </Link>
              </Button>
            </div>

            {/* Progress dot bar */}
            <div className="mt-12 max-w-md mx-auto">
              <div
                className="h-0.5 bg-white/10 rounded-full overflow-hidden"
                aria-hidden
              >
                {!paused && (
                  <div
                    key={`${current.id}-${speed}`}
                    className="h-full bg-[#d4b96a]/70 origin-left animate-progress-fill"
                    style={{ animationDuration: `${speedMs}ms` }}
                  />
                )}
              </div>
            </div>
          </article>
        ) : null}
      </main>

      {/* Footer controls */}
      <footer className="relative z-10 border-t border-white/5 bg-[#050a0d]/80 backdrop-blur px-6 py-4">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-center gap-2 md:gap-3">
          <button
            type="button"
            onClick={prev}
            className="p-2 rounded-full text-[#f5efe1]/70 hover:text-[#f5efe1] hover:bg-white/5 transition-colors"
            aria-label={isRtl ? "السابق" : "Previous"}
            data-testid="recital-prev"
          >
            <ArrowIcon className="h-5 w-5 rotate-180" />
          </button>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="p-3 rounded-full bg-white/5 hover:bg-white/10 transition-colors text-[#f5efe1]"
            aria-label={paused ? (isRtl ? "متابعة" : "Resume") : (isRtl ? "إيقاف مؤقّت" : "Pause")}
            data-testid="recital-toggle"
          >
            {paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={next}
            className="p-2 rounded-full text-[#f5efe1]/70 hover:text-[#f5efe1] hover:bg-white/5 transition-colors"
            aria-label={isRtl ? "التالي" : "Next"}
            data-testid="recital-next"
          >
            <ArrowIcon className="h-5 w-5" />
          </button>

          <div className="mx-3 h-6 w-px bg-white/10" aria-hidden />

          <button
            type="button"
            onClick={() => setSpeakOn((s) => !s)}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium transition-colors ${
              speakOn
                ? "bg-[#d4b96a]/20 text-[#d4b96a] hover:bg-[#d4b96a]/30"
                : "text-[#f5efe1]/70 hover:text-[#f5efe1] hover:bg-white/5"
            }`}
            aria-pressed={speakOn}
            data-testid="recital-speak-toggle"
            title={isRtl ? "نطقُ الأسماء بصوتٍ مسموع" : "Read names aloud"}
          >
            {speakOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="hidden sm:inline">
              {isRtl ? (speakOn ? "النطق مفعّل" : "نطق صامت") : speakOn ? "Voice on" : "Voice off"}
            </span>
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 p-1">
            <Gauge className="h-3.5 w-3.5 ms-1 text-[#f5efe1]/40" aria-hidden />
            {SPEEDS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSpeed(s.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                  speed === s.id
                    ? "bg-white/15 text-[#f5efe1]"
                    : "text-[#f5efe1]/55 hover:text-[#f5efe1]/85"
                }`}
                data-testid={`recital-speed-${s.id}`}
              >
                {isRtl ? s.labelAr : s.labelEn}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 text-center text-[10px] uppercase tracking-[0.28em] text-[#f5efe1]/40">
          {isRtl
            ? "اتركها تعمل في زاويةٍ من شاشتك. اسمٌ بعد اسمٍ بعد اسم."
            : "Leave it running in a corner of your screen. Name by name by name."}
        </div>
      </footer>

      <style>{`
        @keyframes recital-fade-in-up {
          0% { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in-up { animation: recital-fade-in-up 700ms ease-out both; }
        @keyframes recital-progress-fill {
          0% { transform: scaleX(0); }
          100% { transform: scaleX(1); }
        }
        .animate-progress-fill {
          width: 100%;
          transform-origin: ${isRtl ? "right" : "left"};
          animation-name: recital-progress-fill;
          animation-timing-function: linear;
          animation-fill-mode: forwards;
        }
      `}</style>
    </div>
  );
}
