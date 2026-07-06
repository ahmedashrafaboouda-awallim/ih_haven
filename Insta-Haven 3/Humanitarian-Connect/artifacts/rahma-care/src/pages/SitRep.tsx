import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAnnounce } from "@/components/A11yAnnouncer";
import {
  Activity,
  Ambulance,
  ClipboardCopy,
  Download,
  HeartPulse,
  ListChecks,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  AlertTriangle,
  Sparkles,
  TrendingUp,
  TrendingDown,
  Minus,
  Quote,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type GovCount = { gov: string; count: number };

type SitRep = {
  generatedAt: string;
  windowHours: number;
  cases: {
    newToday: number;
    inProgress: number;
    closedToday: number;
    byGovernorate: GovCount[];
  };
  martyrs: {
    totalVerified: number;
    addedToday: number;
    byGovernorate: GovCount[];
  };
  missing: {
    lookingFor: number;
    iAmHere: number;
    matchedToday: number;
  };
  medical: {
    criticalOpen: number;
    totalOpen: number;
    approvedToday: number;
    rejectedToday: number;
  };
  services: {
    totalActive: number;
    openNow: number;
    partialNow: number;
    closedNow: number;
    freshChecksLast24h: number;
  };
  activityLast24h: {
    totalEvents: number;
  };
};

const T = {
  hero_eyebrow: { ar: "تقرير حيّ · يُحدَّث تلقائيًا", en: "Live report · auto-refreshing" },
  hero_title: { ar: "تقرير الوضع الحيّ — غزة", en: "Live Situation Report — Gaza" },
  hero_lede: {
    ar: "هذه أرقام حيّة من منصّة BuildersPalestine، تُجمَع من سجلّاتنا الإنسانية لحظة بلحظة. مُتاحة للصحفيين، والمانحين، والمراقبين الإنسانيين.",
    en: "Live aggregates from the BuildersPalestine humanitarian platform, refreshed every minute. Free for journalists, donors, and humanitarian observers to use.",
  },
  last_updated: { ar: "آخر تحديث", en: "Last updated" },
  minutes_ago: { ar: "منذ {n} دقيقة", en: "{n} min ago" },
  just_now: { ar: "الآن", en: "just now" },
  refresh: { ar: "تحديث", en: "Refresh" },
  copy_json: { ar: "نسخ JSON للصحفيين", en: "Copy JSON for journalists" },
  copied: { ar: "تم النسخ", en: "Copied" },
  download_card: { ar: "حمّل بطاقة المشاركة", en: "Download share card" },
  loading: { ar: "جارٍ تحميل التقرير…", en: "Loading the report…" },
  error: { ar: "تعذّر تحميل التقرير. حاول مرة أخرى.", en: "Could not load the report. Try again." },

  hero_martyrs: { ar: "شهداء موثّقون", en: "Verified martyrs" },
  hero_critical: { ar: "إخلاءات طبية حرجة مفتوحة", en: "Open critical medical evacs" },
  hero_services: { ar: "خدمات نشطة", en: "Active services" },
  hero_aid_open: { ar: "طلبات مساعدة مفتوحة", en: "Open aid requests" },

  sec_missing: { ar: "المفقودون والباحثون", en: "Missing & Searching" },
  sec_missing_lf: { ar: "بلاغات بحث", en: "Looking for" },
  sec_missing_ih: { ar: "أنا هنا", en: "I am here" },
  sec_missing_matched: { ar: "تطابقات اليوم", en: "Matched today" },

  sec_today_cases: { ar: "نشاط طلبات المساعدة اليوم", en: "Today's aid request activity" },
  cases_new: { ar: "جديدة", en: "New" },
  cases_in_progress: { ar: "قيد المعالجة", en: "In progress" },
  cases_closed: { ar: "مغلقة اليوم", en: "Closed today" },

  sec_martyrs_today: { ar: "أسماء شهداء وُثِّقت اليوم", en: "Martyrs verified today" },
  martyrs_added: { ar: "أُضيفوا اليوم", en: "Added today" },
  martyrs_total: { ar: "الإجمالي الموثّق", en: "Total verified" },

  chart_cases_title: { ar: "طلبات اليوم بحسب المحافظة", en: "Today's aid requests by governorate" },
  chart_martyrs_title: { ar: "الشهداء الموثّقون بحسب المحافظة", en: "Verified martyrs by governorate" },
  chart_empty: { ar: "لا توجد بيانات.", en: "No data yet." },

  medical_total_open: { ar: "إخلاءات مفتوحة (الإجمالي)", en: "Total open evacuations" },
  medical_critical_open: { ar: "حرجة مفتوحة", en: "Critical open" },
  medical_completed_today: { ar: "أُنجزت اليوم", en: "Completed today" },
  medical_declined_today: { ar: "لم تُقبل اليوم", en: "Declined today" },
  sec_medical: { ar: "الإخلاء الطبي", en: "Medical evacuation" },

  services_open: { ar: "مفتوحة", en: "Open" },
  services_partial: { ar: "جزئية", en: "Partial" },
  services_closed: { ar: "مغلقة", en: "Closed" },
  services_fresh: { ar: "فحوصات حديثة (24س)", en: "Fresh checks (24h)" },
  sec_services: { ar: "الخدمات الميدانية", en: "Field services" },

  sec_activity: { ar: "النشاط في 24 ساعة", en: "24-hour activity" },
  activity_total: { ar: "إجمالي الأحداث", en: "Total events" },

  how_title: { ar: "كيف نحسب هذه الأرقام", en: "How we count these numbers" },
  how_lede: {
    ar: "نحن منصّة تنسيق إنسانية، لا مصدرًا رسميًا للإحصاء الحكومي. نُفصح هنا عن مصدر كل رقم بصدق:",
    en: "BuildersPalestine is a humanitarian coordination platform, not an official census authority. Here is exactly where each number comes from:",
  },
  how_martyrs: {
    ar: "الشهداء: عدد الأسماء التي راجعها فريق التوثيق وأكّدها (verifiedAt مُسجَّل). لا تشمل البلاغات قيد المراجعة أو المرفوضة.",
    en: "Martyrs: names that our verification team has reviewed and confirmed (verifiedAt set). Pending or rejected entries are excluded.",
  },
  how_medical: {
    ar: "الإخلاء الطبي: ‘مفتوحة’ تعني الحالات في إحدى المراحل: استلمت، قيد المراجعة، بانتظار التنسيق، أو في الطريق. ‘حرجة’ هي حالات بمستوى أولوية critical.",
    en: "Medical evacuations: ‘open’ counts cases in submitted, reviewing, awaiting coordination, or in transit. ‘Critical’ are urgency=critical only.",
  },
  how_cases: {
    ar: "طلبات المساعدة: ‘جديدة اليوم’ هي الطلبات المُسجَّلة خلال 24 ساعة. ‘قيد المعالجة’ هي الحالات النشطة (جديدة/قيد المراجعة/موثّقة/مُسنَدة/مُصعَّدة).",
    en: "Aid requests: ‘new today’ are submissions in the past 24 hours. ‘In progress’ are active states (new/under_review/verified/assigned/escalated).",
  },
  how_services: {
    ar: "الخدمات: ‘نشطة’ = مفتوحة كليًا أو جزئيًا. ‘فحوصات حديثة’ هي مواقع تأكّد فريقنا من حالتها خلال 24 ساعة.",
    en: "Services: ‘active’ = fully open or partial. ‘Fresh checks’ are locations our team verified within 24 hours.",
  },
  how_missing: {
    ar: "المفقودون: الأعداد المفتوحة في سجلّ لمّ الشمل. ‘تطابقات اليوم’ هي الحالات التي انتقلت إلى ‘تم التطابق’ خلال 24 ساعة.",
    en: "Missing: open entries in our reunification registry. ‘Matched today’ counts entries moved to ‘matched’ in the past 24 hours.",
  },
  how_disclosure: {
    ar: "الأرقام تعكس ما يصلنا. كثير من الواقع لا يُسجَّل بعد. نُحدّث المنهجية بشفافية متى تطوّرت.",
    en: "Numbers reflect what is reported to us. Much of reality is not yet recorded. We update this methodology transparently as it evolves.",
  },

  briefing_eyebrow: { ar: "إحاطة المرصد · بمساعدة الذكاء الاصطناعي", en: "Situation briefing · AI-Assisted" },
  briefing_loading: {
    ar: "جارٍ تحضير إحاطة اللحظة من الأرقام أعلاه…",
    en: "Drafting the live briefing from the numbers above…",
  },
  briefing_unavailable: {
    ar: "إحاطة الذكاء الاصطناعي غير مفعّلة على هذا النشر. الأرقام أدناه دقيقة كما هي.",
    en: "AI briefing is not enabled on this deployment. The numbers below are accurate as shown.",
  },
  briefing_invalid: {
    ar: "تعذّر إنتاج إحاطة صالحة في هذه اللحظة. الأرقام أدناه لا تتأثّر.",
    en: "We could not produce a valid briefing at this moment. The numbers below are unaffected.",
  },
  briefing_disclaimer: {
    ar: "هذه الإحاطة مولّدة آليًا من أرقام منصّة BuildersPalestine بلحظة العرض. الأرقام أعلاه هي المصدر — في حال أي تعارض، الأرقام أصدق من السرد.",
    en: "This briefing is automatically generated from BuildersPalestine's live numbers at the moment shown. The numbers above are the source of truth — in any conflict, the numbers prevail over the narrative.",
  },
  briefing_copy: { ar: "نسخ الإحاطة", en: "Copy briefing" },
  briefing_copied: { ar: "تم نسخ الإحاطة", en: "Briefing copied" },
  briefing_quote_label: { ar: "اقتباس قابل للنشر", en: "Pull quote" },
  briefing_trends_label: { ar: "ملاحظات", en: "Notable trends" },
  briefing_model_label: {
    ar: "النموذج: {model} · بصمة البيانات: {hash}",
    en: "Model: {model} · data hash: {hash}",
  },
  trend_up: { ar: "ارتفاع", en: "rising" },
  trend_down: { ar: "انخفاض", en: "falling" },
  trend_steady: { ar: "ثابت", en: "steady" },
};

function tt(key: keyof typeof T, lang: "ar" | "en", vars?: Record<string, string | number>) {
  let s = T[key][lang];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      s = s.replace(`{${k}}`, String(v));
    }
  }
  return s;
}

async function fetchSitrep(): Promise<SitRep> {
  const r = await fetch(`${API_BASE}/sitrep/today`);
  if (!r.ok) throw new Error("sitrep_failed");
  return (await r.json()) as SitRep;
}

type SitrepBriefingResponse = {
  generatedAt: string;
  windowHours: number;
  dataHash: string;
  model: string;
  headlineAr: string;
  headlineEn: string;
  briefingAr: string;
  briefingEn: string;
  quoteAr: string;
  quoteEn: string;
  notableTrends: { labelAr: string; labelEn: string; direction: "up" | "down" | "steady" }[];
};

async function fetchSitrepBriefing(): Promise<SitrepBriefingResponse> {
  const r = await fetch(`${API_BASE}/sitrep/briefing`);
  if (r.status === 503) {
    const err = new Error("briefing_unavailable") as Error & { code?: string };
    err.code = "unavailable";
    throw err;
  }
  if (!r.ok) {
    const err = new Error("briefing_failed") as Error & { code?: string };
    err.code = r.status === 502 ? "invalid" : "failed";
    throw err;
  }
  return (await r.json()) as SitrepBriefingResponse;
}

export default function SitRep() {
  const { language, isRtl, dir } = useLanguage();
  const lang: "ar" | "en" = language === "ar" ? "ar" : "en";
  const { announce } = useAnnounce();

  const { data, isLoading, isError, dataUpdatedAt, refetch, isFetching } = useQuery<SitRep>({
    queryKey: ["sitrep", "today"],
    queryFn: fetchSitrep,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  const briefingQuery = useQuery<SitrepBriefingResponse, Error & { code?: string }>({
    queryKey: ["sitrep", "briefing"],
    queryFn: fetchSitrepBriefing,
    enabled: !!data,
    refetchInterval: 30 * 60_000, // every 30 min — server will reuse cached briefing if data hasn't changed
    refetchOnWindowFocus: false,
    retry: (count, err) => err.code !== "unavailable" && count < 1,
    staleTime: 5 * 60_000,
  });
  const [briefingCopied, setBriefingCopied] = useState(false);
  const briefing = briefingQuery.data;

  const onCopyBriefing = async () => {
    if (!briefing) return;
    const headline = lang === "ar" ? briefing.headlineAr : briefing.headlineEn;
    const body = lang === "ar" ? briefing.briefingAr : briefing.briefingEn;
    const quote = lang === "ar" ? briefing.quoteAr : briefing.quoteEn;
    const text = `${headline}\n\n${body}\n\n— "${quote}"\n\n— BuildersPalestine Live Situation Report`;
    try {
      await navigator.clipboard.writeText(text);
      setBriefingCopied(true);
      announce(tt("briefing_copied", lang));
      setTimeout(() => setBriefingCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const minutesAgo = useMemo(() => {
    if (!dataUpdatedAt) return null;
    const m = Math.max(0, Math.floor((now - dataUpdatedAt) / 60_000));
    return m;
  }, [now, dataUpdatedAt]);

  const onCopy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      setCopied(true);
      announce(tt("copied", lang));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const onDownload = async () => {
    if (!data) return;
    const canvas = canvasRef.current ?? document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Background
    const grad = ctx.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, "#0f172a");
    grad.addColorStop(1, "#1e293b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 630);

    // Accent
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(0, 0, 1200, 8);

    // Brand
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 36px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("BuildersPalestine", 60, 80);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "20px Inter, system-ui, sans-serif";
    ctx.fillText("Live Situation Report — Gaza", 60, 110);

    const dateStr = new Date(data.generatedAt).toISOString().slice(0, 10);
    ctx.textAlign = "right";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "20px Inter, system-ui, sans-serif";
    ctx.fillText(dateStr, 1140, 80);

    // Stat cards
    const stats: Array<{ n: number; l: string }> = [
      { n: data.martyrs.totalVerified, l: "Verified martyrs" },
      { n: data.medical.criticalOpen, l: "Critical evacs open" },
      { n: data.services.totalActive, l: "Active services" },
      { n: data.cases.inProgress, l: "Open aid requests" },
    ];
    const cardW = 250;
    const cardH = 230;
    const startX = 60;
    const startY = 180;
    const gap = 30;
    stats.forEach((s, i) => {
      const x = startX + i * (cardW + gap);
      ctx.fillStyle = "#ffffff10";
      ctx.fillRect(x, startY, cardW, cardH);
      ctx.strokeStyle = "#ffffff20";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, startY, cardW, cardH);
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 64px Inter, system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(s.n.toLocaleString(), x + 20, startY + 100);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "18px Inter, system-ui, sans-serif";
      // wrap label
      const words = s.l.split(" ");
      let line = "";
      let yy = startY + 150;
      for (const w of words) {
        const test = line ? line + " " + w : w;
        if (ctx.measureText(test).width > cardW - 40) {
          ctx.fillText(line, x + 20, yy);
          line = w;
          yy += 26;
        } else {
          line = test;
        }
      }
      if (line) ctx.fillText(line, x + 20, yy);
    });

    // Footer
    ctx.fillStyle = "#94a3b8";
    ctx.font = "16px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("rahmacare · Born in Gaza · Built for the world", 60, 580);
    ctx.textAlign = "right";
    ctx.fillText(`Generated ${new Date(data.generatedAt).toUTCString()}`, 1140, 580);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sitrep-${dateStr}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, "image/png");
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground" dir={dir}>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border/40">
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-gradient-to-b from-secondary/60 via-background to-background"
          />
          <div className="mx-auto max-w-6xl px-5 sm:px-8 pt-14 sm:pt-20 pb-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/[0.06] px-3.5 py-1.5 text-xs font-medium text-primary">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/60 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              {tt("hero_eyebrow", lang)}
            </span>
            <h1 className="mt-5 text-display-2 text-balance">
              {tt("hero_title", lang)}
            </h1>
            <p className="mt-5 max-w-3xl text-lg text-muted-foreground leading-relaxed text-pretty">
              {tt("hero_lede", lang)}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <Activity className="h-4 w-4 text-primary" aria-hidden />
                <span>
                  {tt("last_updated", lang)}:{" "}
                  <strong className="text-foreground">
                    {minutesAgo == null
                      ? "—"
                      : minutesAgo === 0
                      ? tt("just_now", lang)
                      : tt("minutes_ago", lang, { n: minutesAgo })}
                  </strong>
                </span>
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => refetch()}
                disabled={isFetching}
                data-testid="sitrep-refresh"
                className="gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
                {tt("refresh", lang)}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={onCopy}
                disabled={!data}
                data-testid="sitrep-copy"
                className="gap-1.5"
              >
                <ClipboardCopy className="h-3.5 w-3.5" />
                {copied ? tt("copied", lang) : tt("copy_json", lang)}
              </Button>
              <Button
                size="sm"
                onClick={onDownload}
                disabled={!data}
                data-testid="sitrep-download"
                className="gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                {tt("download_card", lang)}
              </Button>
            </div>
          </div>
        </section>

        {/* AI-Assisted situation briefing */}
        <section className="border-b border-border/40 bg-gradient-to-br from-primary/[0.04] via-background to-secondary/30">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 py-8 sm:py-10">
            <BriefingCard
              briefing={briefing}
              isLoading={briefingQuery.isLoading || (!!data && briefingQuery.isFetching && !briefing)}
              error={briefingQuery.error?.code}
              lang={lang}
              copied={briefingCopied}
              onCopy={onCopyBriefing}
            />
          </div>
        </section>

        {/* Body */}
        <section className="py-10 sm:py-12">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 space-y-10">
            {isLoading && (
              <div className="text-center text-muted-foreground py-12">{tt("loading", lang)}</div>
            )}
            {isError && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-destructive flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" /> {tt("error", lang)}
              </div>
            )}

            {data && (
              <>
                {/* Hero stat cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <HeroStat
                    icon={ShieldCheck}
                    tone="text-primary"
                    label={tt("hero_martyrs", lang)}
                    value={data.martyrs.totalVerified}
                  />
                  <HeroStat
                    icon={Ambulance}
                    tone="text-destructive"
                    label={tt("hero_critical", lang)}
                    value={data.medical.criticalOpen}
                  />
                  <HeroStat
                    icon={MapPin}
                    tone="text-foreground"
                    label={tt("hero_services", lang)}
                    value={data.services.totalActive}
                  />
                  <HeroStat
                    icon={HeartPulse}
                    tone="text-foreground"
                    label={tt("hero_aid_open", lang)}
                    value={data.cases.inProgress}
                  />
                </div>

                {/* Secondary cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <SecondaryCard icon={Search} title={tt("sec_missing", lang)}>
                    <Mini label={tt("sec_missing_lf", lang)} value={data.missing.lookingFor} />
                    <Mini label={tt("sec_missing_ih", lang)} value={data.missing.iAmHere} />
                    <Mini label={tt("sec_missing_matched", lang)} value={data.missing.matchedToday} />
                  </SecondaryCard>
                  <SecondaryCard icon={ListChecks} title={tt("sec_today_cases", lang)}>
                    <Mini label={tt("cases_new", lang)} value={data.cases.newToday} />
                    <Mini label={tt("cases_in_progress", lang)} value={data.cases.inProgress} />
                    <Mini label={tt("cases_closed", lang)} value={data.cases.closedToday} />
                  </SecondaryCard>
                  <SecondaryCard icon={ShieldCheck} title={tt("sec_martyrs_today", lang)}>
                    <Mini label={tt("martyrs_added", lang)} value={data.martyrs.addedToday} />
                    <Mini label={tt("martyrs_total", lang)} value={data.martyrs.totalVerified} />
                  </SecondaryCard>
                </div>

                {/* Medical + services row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <SecondaryCard icon={Ambulance} title={tt("sec_medical", lang)}>
                    <Mini label={tt("medical_total_open", lang)} value={data.medical.totalOpen} />
                    <Mini label={tt("medical_critical_open", lang)} value={data.medical.criticalOpen} />
                    <Mini label={tt("medical_completed_today", lang)} value={data.medical.approvedToday} />
                    <Mini label={tt("medical_declined_today", lang)} value={data.medical.rejectedToday} />
                  </SecondaryCard>
                  <SecondaryCard icon={MapPin} title={tt("sec_services", lang)}>
                    <Mini label={tt("services_open", lang)} value={data.services.openNow} />
                    <Mini label={tt("services_partial", lang)} value={data.services.partialNow} />
                    <Mini label={tt("services_closed", lang)} value={data.services.closedNow} />
                    <Mini label={tt("services_fresh", lang)} value={data.services.freshChecksLast24h} />
                  </SecondaryCard>
                </div>

                {/* 24h activity strip */}
                <Card className="border-border/60">
                  <CardContent className="p-5 flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-3">
                      <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Activity className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-sm text-muted-foreground">{tt("sec_activity", lang)}</div>
                        <div className="font-display text-2xl font-bold tabular-nums">
                          {data.activityLast24h.totalEvents.toLocaleString()}{" "}
                          <span className="text-sm font-normal text-muted-foreground">
                            {tt("activity_total", lang)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {data.windowHours}h
                    </Badge>
                  </CardContent>
                </Card>

                {/* Bar charts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <BarChart
                    title={tt("chart_cases_title", lang)}
                    items={data.cases.byGovernorate}
                    emptyText={tt("chart_empty", lang)}
                    barClass="bg-primary/70"
                  />
                  <BarChart
                    title={tt("chart_martyrs_title", lang)}
                    items={data.martyrs.byGovernorate}
                    emptyText={tt("chart_empty", lang)}
                    barClass="bg-destructive/70"
                  />
                </div>

                {/* How we count */}
                <Card className="border-border/60 bg-secondary/30">
                  <CardContent className="p-6 sm:p-8">
                    <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight">
                      {tt("how_title", lang)}
                    </h2>
                    <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                      {tt("how_lede", lang)}
                    </p>
                    <ul className="mt-5 space-y-3 text-sm leading-relaxed">
                      <li>• {tt("how_martyrs", lang)}</li>
                      <li>• {tt("how_medical", lang)}</li>
                      <li>• {tt("how_cases", lang)}</li>
                      <li>• {tt("how_services", lang)}</li>
                      <li>• {tt("how_missing", lang)}</li>
                    </ul>
                    <p className="mt-5 text-xs text-muted-foreground italic">
                      {tt("how_disclosure", lang)}
                    </p>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </section>
        <canvas ref={canvasRef} className="hidden" aria-hidden />
      </main>
      <Footer />
    </div>
  );
}

function HeroStat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <Card className="border-border/60">
      <CardContent className="p-5">
        <div className={`inline-flex h-10 w-10 items-center justify-center rounded-lg bg-muted ${tone}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div className={`mt-4 font-display text-3xl sm:text-4xl font-bold tabular-nums ${tone}`}>
          {value.toLocaleString()}
        </div>
        <div className="mt-1 text-sm text-muted-foreground leading-tight">{label}</div>
      </CardContent>
    </Card>
  );
}

function SecondaryCard({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="border-border/60">
      <CardContent className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <Icon className="h-4 w-4 text-primary" />
          <h3 className="font-display text-base font-semibold">{title}</h3>
        </div>
        <div className="grid grid-cols-1 gap-2.5">{children}</div>
      </CardContent>
    </Card>
  );
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-display font-bold tabular-nums">{value.toLocaleString()}</span>
    </div>
  );
}

function BarChart({
  title,
  items,
  emptyText,
  barClass,
}: {
  title: string;
  items: { gov: string; count: number }[];
  emptyText: string;
  barClass: string;
}) {
  const max = items.reduce((m, i) => Math.max(m, i.count), 0) || 1;
  return (
    <Card className="border-border/60">
      <CardContent className="p-5">
        <h3 className="font-display text-base font-semibold mb-4">{title}</h3>
        {items.length === 0 ? (
          <div className="text-sm text-muted-foreground py-4">{emptyText}</div>
        ) : (
          <ul className="space-y-2.5">
            {items.slice(0, 8).map((i) => {
              const pct = Math.round((i.count / max) * 100);
              return (
                <li key={i.gov} className="text-xs">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-medium text-foreground truncate max-w-[60%]">{i.gov || "—"}</span>
                    <span className="font-display tabular-nums">{i.count.toLocaleString()}</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barClass}`}
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function BriefingCard({
  briefing,
  isLoading,
  error,
  lang,
  copied,
  onCopy,
}: {
  briefing: SitrepBriefingResponse | undefined;
  isLoading: boolean;
  error: string | undefined;
  lang: "ar" | "en";
  copied: boolean;
  onCopy: () => void;
}) {
  const headline = briefing ? (lang === "ar" ? briefing.headlineAr : briefing.headlineEn) : "";
  const body = briefing ? (lang === "ar" ? briefing.briefingAr : briefing.briefingEn) : "";
  const quote = briefing ? (lang === "ar" ? briefing.quoteAr : briefing.quoteEn) : "";
  const trends = briefing?.notableTrends ?? [];

  return (
    <Card className="border-primary/20 shadow-sm overflow-hidden">
      <CardContent className="p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="inline-flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" aria-hidden />
            </span>
            <div className="flex flex-col">
              <span className="text-xs font-medium text-primary uppercase tracking-wide">
                {tt("briefing_eyebrow", lang)}
              </span>
              {briefing && (
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {tt("briefing_model_label", lang, {
                    model: briefing.model,
                    hash: briefing.dataHash.slice(0, 10),
                  })}
                </span>
              )}
            </div>
          </div>
          {briefing && (
            <Button
              size="sm"
              variant="outline"
              onClick={onCopy}
              className="gap-1.5"
              data-testid="briefing-copy"
            >
              <ClipboardCopy className="h-3.5 w-3.5" />
              {copied ? tt("briefing_copied", lang) : tt("briefing_copy", lang)}
            </Button>
          )}
        </div>

        {isLoading && (
          <div className="space-y-3 py-4">
            <div className="h-6 w-3/4 rounded bg-muted animate-pulse" />
            <div className="h-4 w-full rounded bg-muted/70 animate-pulse" />
            <div className="h-4 w-11/12 rounded bg-muted/70 animate-pulse" />
            <div className="h-4 w-9/12 rounded bg-muted/70 animate-pulse" />
            <p className="pt-3 text-sm text-muted-foreground">{tt("briefing_loading", lang)}</p>
          </div>
        )}

        {!isLoading && error === "unavailable" && (
          <p className="text-sm text-muted-foreground py-3">{tt("briefing_unavailable", lang)}</p>
        )}
        {!isLoading && error && error !== "unavailable" && (
          <p className="text-sm text-muted-foreground py-3">{tt("briefing_invalid", lang)}</p>
        )}

        {briefing && (
          <>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              {headline}
            </h2>
            <p className="mt-4 text-base sm:text-lg leading-relaxed text-foreground/90 whitespace-pre-line">
              {body}
            </p>

            <figure className="mt-6 border-s-4 border-primary/60 ps-5 py-2 bg-primary/[0.04] rounded-e-lg">
              <Quote
                className="h-4 w-4 text-primary/70 mb-1.5"
                aria-label={tt("briefing_quote_label", lang)}
              />
              <blockquote className="font-display text-lg sm:text-xl italic text-foreground/95 leading-snug text-balance">
                {quote}
              </blockquote>
            </figure>

            {trends.length > 0 && (
              <div className="mt-6">
                <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {tt("briefing_trends_label", lang)}
                </span>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {trends.map((t, i) => {
                    const label = lang === "ar" ? t.labelAr : t.labelEn;
                    const Icon =
                      t.direction === "up" ? TrendingUp : t.direction === "down" ? TrendingDown : Minus;
                    const tone =
                      t.direction === "up"
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        : t.direction === "down"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-border bg-muted/40 text-muted-foreground";
                    return (
                      <li
                        key={`${t.direction}-${i}-${label.slice(0, 8)}`}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${tone}`}
                      >
                        <Icon className="h-3 w-3" aria-hidden />
                        <span>{label}</span>
                        <span className="sr-only">
                          {tt(
                            t.direction === "up"
                              ? "trend_up"
                              : t.direction === "down"
                              ? "trend_down"
                              : "trend_steady",
                            lang,
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <p className="mt-6 pt-5 border-t border-border/50 text-xs text-muted-foreground leading-relaxed">
              {tt("briefing_disclaimer", lang)}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
