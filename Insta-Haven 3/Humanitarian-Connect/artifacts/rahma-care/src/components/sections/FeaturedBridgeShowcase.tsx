import React, { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import {
  Heart,
  Sparkles,
  Flame,
  HeartHandshake,
  Hand,
  MapPin,
  Globe2,
  Quote,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";

type Mood = "hope" | "grief" | "urgency" | "gratitude" | "prayer";
type Governorate =
  | "north_gaza"
  | "gaza_city"
  | "deir_al_balah"
  | "khan_younis"
  | "rafah";
type Lang = "ar" | "en" | "both";

interface BridgePublic {
  id: string;
  noteAr: string | null;
  noteEn: string | null;
  noteLanguage: "ar" | "en" | "both" | "none";
  featured: boolean;
  createdAt: string;
  letter: {
    id: string;
    authorName: string | null;
    authorCountry: string;
    authorCity: string | null;
    language: Lang;
    messageAr: string | null;
    messageEn: string | null;
  };
  voice: {
    id: string;
    authorDisplayName: string;
    authorOrgAr: string | null;
    authorOrgEn: string | null;
    governorate: Governorate;
    mood: Mood;
    language: Lang;
    bodyAr: string | null;
    bodyEn: string | null;
  };
}

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
const ROTATION_MS = 9000;

const MOOD_LABEL_AR: Record<Mood, string> = {
  hope: "أَمَل",
  grief: "حُزن",
  urgency: "نِداء عاجِل",
  gratitude: "اِمتِنان",
  prayer: "دُعاء",
};
const MOOD_LABEL_EN: Record<Mood, string> = {
  hope: "Hope",
  grief: "Grief",
  urgency: "Urgent",
  gratitude: "Gratitude",
  prayer: "Prayer",
};
const MOOD_ICON: Record<Mood, React.ComponentType<{ className?: string }>> = {
  hope: Sparkles,
  grief: Heart,
  urgency: Flame,
  gratitude: HeartHandshake,
  prayer: Hand,
};
const MOOD_BADGE: Record<Mood, string> = {
  hope: "bg-amber-100/95 text-amber-900 border-amber-300",
  grief: "bg-slate-100/95 text-slate-800 border-slate-300",
  urgency: "bg-rose-100/95 text-rose-900 border-rose-300",
  gratitude: "bg-emerald-100/95 text-emerald-900 border-emerald-300",
  prayer: "bg-indigo-100/95 text-indigo-900 border-indigo-300",
};

const GOV_LABEL_AR: Record<Governorate, string> = {
  north_gaza: "شَمال غَزّة",
  gaza_city: "مَدينة غَزّة",
  deir_al_balah: "دير البَلَح",
  khan_younis: "خانيونس",
  rafah: "رَفَح",
};
const GOV_LABEL_EN: Record<Governorate, string> = {
  north_gaza: "North Gaza",
  gaza_city: "Gaza City",
  deir_al_balah: "Deir al-Balah",
  khan_younis: "Khan Younis",
  rafah: "Rafah",
};

function pickText(isRtl: boolean, ar: string | null, en: string | null): string {
  if (isRtl) return (ar && ar.trim()) || (en && en.trim()) || "";
  return (en && en.trim()) || (ar && ar.trim()) || "";
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return reduced;
}

export default function FeaturedBridgeShowcase() {
  const { isRtl } = useLanguage();
  const reducedMotion = usePrefersReducedMotion();
  const [items, setItems] = useState<BridgePublic[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE}/bridges/public/featured`)
      .then((r) => r.json())
      .then((j) => {
        if (alive && j?.ok && Array.isArray(j.items)) setItems(j.items);
      })
      .catch(() => {
        if (alive) setItems([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!items || items.length <= 1 || paused || reducedMotion) return;
    const t = window.setInterval(() => {
      setIdx((i) => (i + 1) % items.length);
    }, ROTATION_MS);
    return () => window.clearInterval(t);
  }, [items, paused, reducedMotion]);

  if (items === null) {
    return (
      <section
        className="border-b border-border/40 bg-gradient-to-br from-amber-50 via-rose-50 to-emerald-50"
        data-testid="home-featured-bridge"
        aria-busy="true"
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-12 sm:py-16">
          <div className="h-44 sm:h-56 rounded-2xl bg-white/60 ring-1 ring-amber-200/60 animate-pulse" />
        </div>
      </section>
    );
  }
  if (items.length === 0) return null;

  const bridge = items[idx];
  const ChevIcon = isRtl ? ArrowLeft : ArrowRight;
  const moodLabel = isRtl
    ? MOOD_LABEL_AR[bridge.voice.mood]
    : MOOD_LABEL_EN[bridge.voice.mood];
  const govLabel = isRtl
    ? GOV_LABEL_AR[bridge.voice.governorate]
    : GOV_LABEL_EN[bridge.voice.governorate];
  const MoodIcon = MOOD_ICON[bridge.voice.mood];
  const moodBadgeCls = MOOD_BADGE[bridge.voice.mood];

  const letterText = pickText(isRtl, bridge.letter.messageAr, bridge.letter.messageEn);
  const voiceText = pickText(isRtl, bridge.voice.bodyAr, bridge.voice.bodyEn);
  const noteText = pickText(isRtl, bridge.noteAr, bridge.noteEn);
  const orgText =
    (isRtl ? bridge.voice.authorOrgAr : bridge.voice.authorOrgEn) ||
    bridge.voice.authorOrgEn ||
    bridge.voice.authorOrgAr ||
    "";

  const letterFrom = [bridge.letter.authorCity, bridge.letter.authorCountry]
    .filter(Boolean)
    .join(isRtl ? "، " : ", ");
  const letterAuthor = bridge.letter.authorName?.trim()
    ? bridge.letter.authorName
    : isRtl
    ? "صَديقٌ مِن العالَم"
    : "A friend from the world";

  return (
    <section
      ref={containerRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="border-b border-border/40 bg-gradient-to-br from-amber-50 via-rose-50/70 to-emerald-50 dark:from-amber-950/30 dark:via-rose-950/30 dark:to-emerald-950/30"
      data-testid="home-featured-bridge"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8 py-12 sm:py-16">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-amber-900/80 dark:text-amber-200/80">
            <span aria-hidden>✦</span>
            {isRtl ? "جِسر مُمَيَّز اليَوم" : "Today's featured bridge"}
          </div>
          {items.length > 1 && (
            <div
              className="flex items-center gap-1.5"
              role="tablist"
              aria-label={isRtl ? "اختَر جِسرًا" : "Select bridge"}
            >
              {items.map((b, i) => (
                <button
                  key={b.id}
                  role="tab"
                  aria-selected={i === idx}
                  aria-label={
                    isRtl ? `جِسر ${i + 1} مِن ${items.length}` : `Bridge ${i + 1} of ${items.length}`
                  }
                  onClick={() => {
                    setIdx(i);
                    setPaused(true);
                  }}
                  data-testid={`featured-bridge-dot-${i}`}
                  className={`h-2 rounded-full transition-all ${
                    i === idx
                      ? "w-6 bg-amber-700 dark:bg-amber-300"
                      : "w-2 bg-amber-400/50 hover:bg-amber-500/70"
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <Link
          href={`/bridge-of-solidarity#bridge-${bridge.id}`}
          className="group block rounded-2xl ring-1 ring-amber-200/70 dark:ring-amber-800/40 bg-white/70 dark:bg-slate-900/40 backdrop-blur-sm hover:bg-white/90 dark:hover:bg-slate-900/60 transition-colors p-6 sm:p-8 shadow-sm hover:shadow-md"
          data-testid="featured-bridge-link"
          aria-live="polite"
        >
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-6 lg:gap-4 items-stretch">
            {/* LETTER side (world → Gaza) */}
            <article
              className="flex flex-col rounded-xl bg-gradient-to-br from-rose-50 to-amber-50 dark:from-rose-950/40 dark:to-amber-950/40 ring-1 ring-rose-200/60 dark:ring-rose-800/40 p-5"
              data-testid="featured-bridge-letter"
            >
              <header className="flex items-center gap-2 text-xs uppercase tracking-wider text-rose-800 dark:text-rose-200 mb-3">
                <Globe2 className="h-3.5 w-3.5" aria-hidden />
                <span>{isRtl ? "رِسالة مِن العالَم" : "A letter from the world"}</span>
              </header>
              <Quote className="h-5 w-5 text-rose-400/70 mb-2" aria-hidden />
              <blockquote
                className="text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-100 line-clamp-6 font-serif italic flex-1"
                lang={
                  bridge.letter.language === "both"
                    ? isRtl
                      ? "ar"
                      : "en"
                    : bridge.letter.language
                }
                dir={
                  bridge.letter.language === "ar" ||
                  (bridge.letter.language === "both" && isRtl)
                    ? "rtl"
                    : "ltr"
                }
              >
                {letterText}
              </blockquote>
              <footer className="mt-4 pt-3 border-t border-rose-200/50 dark:border-rose-800/30 text-xs text-slate-700 dark:text-slate-300">
                <div className="font-medium">— {letterAuthor}</div>
                {letterFrom && (
                  <div className="opacity-80 mt-0.5 inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" aria-hidden />
                    {letterFrom}
                  </div>
                )}
              </footer>
            </article>

            {/* BRIDGE visual (gradient connector) */}
            <div
              className="hidden lg:flex flex-col items-center justify-center px-2"
              aria-hidden="true"
            >
              <div className="h-full w-px bg-gradient-to-b from-rose-300 via-amber-400 to-emerald-400 dark:from-rose-600 dark:via-amber-500 dark:to-emerald-600" />
              <div className="my-3 rounded-full bg-gradient-to-br from-rose-500 via-amber-500 to-emerald-500 p-2.5 shadow-md ring-2 ring-white dark:ring-slate-900">
                <HeartHandshake className="h-5 w-5 text-white" />
              </div>
              <div className="h-full w-px bg-gradient-to-b from-emerald-400 via-amber-400 to-rose-300 dark:from-emerald-600 dark:via-amber-500 dark:to-rose-600" />
            </div>
            {/* mobile divider */}
            <div
              className="lg:hidden flex items-center justify-center gap-2 text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            >
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
              <HeartHandshake className="h-5 w-5" />
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
            </div>

            {/* VOICE side (Gaza → world) */}
            <article
              className="flex flex-col rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/40 ring-1 ring-emerald-200/60 dark:ring-emerald-800/40 p-5"
              data-testid="featured-bridge-voice"
            >
              <header className="flex items-center justify-between gap-2 mb-3">
                <div className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-emerald-800 dark:text-emerald-200">
                  <MapPin className="h-3.5 w-3.5" aria-hidden />
                  <span>{isRtl ? "صَوت مِن غَزّة" : "A voice from Gaza"}</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${moodBadgeCls}`}
                >
                  <MoodIcon className="h-3 w-3" />
                  {moodLabel}
                </span>
              </header>
              <Quote className="h-5 w-5 text-emerald-500/70 mb-2" aria-hidden />
              <blockquote
                className="text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-100 line-clamp-6 font-serif italic flex-1"
                lang={
                  bridge.voice.language === "both"
                    ? isRtl
                      ? "ar"
                      : "en"
                    : bridge.voice.language
                }
                dir={
                  bridge.voice.language === "ar" ||
                  (bridge.voice.language === "both" && isRtl)
                    ? "rtl"
                    : "ltr"
                }
              >
                {voiceText}
              </blockquote>
              <footer className="mt-4 pt-3 border-t border-emerald-200/50 dark:border-emerald-800/30 text-xs text-slate-700 dark:text-slate-300">
                <div className="font-medium">— {bridge.voice.authorDisplayName}</div>
                <div className="opacity-80 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {orgText && <span>{orgText}</span>}
                  {orgText && <span aria-hidden>·</span>}
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" aria-hidden />
                    {govLabel}
                  </span>
                </div>
              </footer>
            </article>
          </div>

          {noteText && (
            <div
              className="mt-6 rounded-xl bg-amber-100/60 dark:bg-amber-900/20 ring-1 ring-amber-300/50 dark:ring-amber-700/30 p-4 sm:p-5 text-center"
              data-testid="featured-bridge-note"
            >
              <Quote className="h-4 w-4 text-amber-700 dark:text-amber-300 mx-auto mb-2" aria-hidden />
              <p className="text-sm sm:text-base font-serif italic text-amber-950 dark:text-amber-100 leading-relaxed">
                "{noteText}"
              </p>
              <p className="mt-2 text-[11px] uppercase tracking-wider text-amber-800/80 dark:text-amber-200/80">
                {isRtl ? "تَأَمُّل البانِي" : "From the bridge-builder"}
              </p>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between text-sm font-medium text-amber-900 dark:text-amber-200">
            <span className="opacity-80">
              {isRtl
                ? "اِبنِ جِسرَك بِنَفسِك — اِختَر رِسالة وصَوتًا"
                : "Build your own bridge — pick a letter and a voice"}
            </span>
            <span className="inline-flex items-center gap-1.5 group-hover:gap-2.5 transition-all">
              {isRtl ? "اِنتَقِل إلى الجِدار" : "Go to the wall"}
              <ChevIcon className="h-4 w-4" />
            </span>
          </div>
        </Link>
      </div>
    </section>
  );
}
