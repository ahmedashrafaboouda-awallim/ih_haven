import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Badge } from "@/components/ui/badge";
import { DataState } from "@/components/ui/data-state";
import { useLanguage } from "@/lib/i18n";
import {
  ShieldCheck,
  Clock,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCcw,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

interface StatusRow {
  status: string | null;
  count: number;
}

interface Boundary {
  id: string;
  surface: string;
  summary: { ar: string; en: string };
}

interface RecentEvent {
  action: string;
  category: string;
  at: string;
}

interface Snapshot {
  generatedAt: string;
  verification: {
    martyrsByStatus: StatusRow[];
    incidentsByStatus: StatusRow[];
    actionsLast30d: {
      byCategory: Record<string, number>;
      topActions: Array<{ action: string; category: string; count: number }>;
    };
    recentEvents: RecentEvent[];
    lastReviewAt: string | null;
  };
  boundaries: Boundary[];
}

const STATUS_LABEL: Record<string, { ar: string; en: string; tone: string }> = {
  verified: { ar: "مُوَثَّق", en: "Verified", tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" },
  pending: { ar: "قَيد المُراجَعة", en: "Pending review", tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" },
  rejected: { ar: "مَرفوض", en: "Rejected", tone: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30" },
  disputed: { ar: "مُتَنازَع عَلَيه", en: "Disputed", tone: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30" },
  false: { ar: "غَير صَحيح", en: "False", tone: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30" },
};

const CATEGORY_LABEL: Record<string, { ar: string; en: string; tone: string }> = {
  verification: { ar: "تَوثيق", en: "Verification", tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" },
  intake: { ar: "اِستِقبال طَلَب", en: "New intake", tone: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30" },
  moderation: { ar: "إِشراف", en: "Moderation", tone: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30" },
  ai_assist: { ar: "مُساعِد ذَكاء اِصطِناعيّ", en: "AI assist", tone: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30" },
  system: { ar: "نِظام", en: "System", tone: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30" },
  other: { ar: "أُخرى", en: "Other", tone: "bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/30" },
};

const ACTION_LABEL: Record<string, { ar: string; en: string }> = {
  martyr_verified: { ar: "تَوثيق اِسم شَهيد", en: "Martyr verified" },
  martyr_rejected: { ar: "رَفض إِدراج شَهيد", en: "Martyr entry rejected" },
  incident_status_changed: { ar: "تَحديث حالة بَلاغ", en: "Incident status updated" },
  case_submitted: { ar: "تَسجيل حالة جَديدة", en: "New case submitted" },
  incident_submitted: { ar: "وُصول بَلاغ شاهِد عَيان", en: "Eyewitness report received" },
  status_changed: { ar: "تَحديث حالة", en: "Status updated" },
  registration_submitted: { ar: "تَسجيل حِساب جَديد", en: "New account registration" },
  note_added: { ar: "إِضافة مُلاحَظة مُراجَعة", en: "Reviewer note added" },
  account_locked: { ar: "قَفل حِساب", en: "Account locked" },
  partner_doc_review_ack_cleanup: { ar: "تَنظيف مُراجَعات وَثائِق شُرَكاء", en: "Partner doc reviews cleaned" },
  abandoned_upload_cleanup: { ar: "تَنظيف رَفع مَتروك", en: "Abandoned upload cleaned" },
  ai_auditor_summary_generated: { ar: "تَلخيص تَدقيق ذَكاء اِصطِناعيّ", en: "AI audit summary generated" },
  ai_responder_match_generated: { ar: "اِقتِراح مُستَجيب", en: "Responder match suggested" },
  ai_triage_generated: { ar: "اِقتِراح تَصنيف أَوَّليّ", en: "Triage suggestion generated" },
  ai_triage_applied: { ar: "تَطبيق تَصنيف أَوَّليّ", en: "Triage suggestion applied" },
  ai_duplicate_check_generated: { ar: "فَحص تَكرار", en: "Duplicate check generated" },
  migration_failure_resolved: { ar: "حَلّ خَلَل تَرحيل", en: "Migration issue resolved" },
  migration_failure_unresolved: { ar: "خَلَل تَرحيل غَير مَحلول", en: "Migration issue open" },
  system_initialized: { ar: "تَهيئة نِظام", en: "System initialized" },
};

function relativeTime(iso: string, isRtl: boolean): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 0) return isRtl ? "الآن" : "now";
  const s = Math.floor(ms / 1000);
  if (s < 60) return isRtl ? `قَبل ${s} ث` : `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return isRtl ? `قَبل ${m} د` : `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return isRtl ? `قَبل ${h} س` : `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return isRtl ? `قَبل ${d} يوم` : `${d}d ago`;
  const mo = Math.floor(d / 30);
  return isRtl ? `قَبل ${mo} شَهر` : `${mo}mo ago`;
}

function StatusCard({
  row,
  isRtl,
}: {
  row: StatusRow;
  isRtl: boolean;
}) {
  const meta = STATUS_LABEL[row.status ?? "pending"] ?? STATUS_LABEL.pending!;
  return (
    <div className="rounded-xl border border-border/60 bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.tone}`}>
          {row.status === "verified" ? (
            <CheckCircle2 className="h-3 w-3" aria-hidden />
          ) : row.status === "pending" ? (
            <Clock className="h-3 w-3" aria-hidden />
          ) : (
            <AlertTriangle className="h-3 w-3" aria-hidden />
          )}
          {isRtl ? meta.ar : meta.en}
        </span>
      </div>
      <div className="mt-3 text-3xl font-bold font-display tabular-nums">{row.count.toLocaleString(isRtl ? "ar-EG" : "en-US")}</div>
    </div>
  );
}

export default function TrustRoom() {
  const { isRtl, dir } = useLanguage();
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = React.useCallback(async () => {
    setRefreshing(true);
    try {
      const r = await fetch(`${API_BASE}/trust-room/snapshot`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = (await r.json()) as Snapshot;
      setSnap(j);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "load_failed");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  const Arrow = dir === "rtl" ? ChevronLeft : ChevronRight;

  return (
    <div className="min-h-screen bg-background" dir={dir}>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-5 sm:px-8 py-10 sm:py-14" data-testid="trust-room">
        {/* Header */}
        <header className="mb-10 sm:mb-14 text-balance">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "غُرفة الثِّقة · حَيّة" : "Trust Room · live"}
          </span>
          <h1 className="mt-4 text-display-2 text-balance">
            {isRtl ? "ثِقة قابِلة لِلتَّفتيش، لا مُجَرَّد ادِّعاء" : "Trust you can inspect, not just claims"}
          </h1>
          <p className="mt-4 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed text-pretty">
            {isRtl
              ? "صفحة حيّة تعرض ما نعمل عليه خلف الكواليس: ما جرى توثيقه، وما لا يزال قيد المراجعة، وآخر إجراءات التوثيق، وحدودنا المعروفة، وما نخزّنه فعليًا. تُحدَّث كل دقيقة."
              : "A live page that surfaces what is verified, what is pending right now, recent review actions, our known limits, and exactly what we store. Refreshes every minute."}
          </p>
          <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground">
            {snap && (
              <span className="inline-flex items-center gap-1.5">
                <span className="relative flex h-2 w-2" aria-hidden>
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/70 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                {isRtl ? "آخِر تَحديث " : "Snapshot at "}
                {new Date(snap.generatedAt).toLocaleTimeString(isRtl ? "ar-EG" : "en-US", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
            <button
              type="button"
              onClick={() => load()}
              className="inline-flex items-center gap-1 rounded-md border border-border/60 px-2 py-0.5 hover:bg-muted/50 disabled:opacity-50"
              disabled={refreshing}
              data-testid="trust-refresh"
            >
              <RefreshCcw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} aria-hidden />
              {isRtl ? "تَحديث الآن" : "Refresh"}
            </button>
          </div>
        </header>

        <DataState
          isLoading={loading && !snap}
          isError={!!error && !snap}
          onRetry={() => load()}
          skeleton={
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-28 rounded-xl border border-border/40 bg-muted/30 animate-pulse" />
              ))}
            </div>
          }
        >
          {snap && (
          <>
            {/* Section 1 — Verification status */}
            <section className="mb-12" aria-labelledby="trust-status">
              <div className="mb-4 flex items-baseline justify-between gap-3 flex-wrap">
                <h2 id="trust-status" className="text-display-3 text-balance">
                  {isRtl ? "حالة التَّوثيق الآن" : "Verification status, right now"}
                </h2>
                <Link
                  href="/martyrs"
                  className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
                  data-testid="trust-link-martyrs"
                >
                  {isRtl ? "اِعرِض السِّجِلّ" : "Open registry"}
                  <Arrow className="h-3 w-3" aria-hidden />
                </Link>
              </div>
              <div className="mb-6">
                <h3 className="text-xs font-semibold tracking-[0.18em] uppercase text-muted-foreground mb-2">
                  {isRtl ? "أَسماء الشُّهَداء" : "Martyrs registry"}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {snap.verification.martyrsByStatus.length === 0 ? (
                    <p className="text-sm text-muted-foreground col-span-full">{isRtl ? "لا بَيانات بَعد" : "No entries yet"}</p>
                  ) : (
                    snap.verification.martyrsByStatus.map((row) => (
                      <StatusCard key={`m-${row.status}`} row={row} isRtl={isRtl} />
                    ))
                  )}
                </div>
              </div>
              <div>
                <h3 className="text-xs font-semibold tracking-[0.18em] uppercase text-muted-foreground mb-2">
                  {isRtl ? "بَلاغات الشَّاهِد" : "Eyewitness incidents"}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {snap.verification.incidentsByStatus.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border/60 bg-muted/20 p-4 sm:p-5 col-span-full">
                      <p className="text-sm text-muted-foreground">
                        {isRtl
                          ? "لا توجد بلاغات بعد. سيظهر أول بلاغ يصل هنا فورًا، بحسب حالته."
                          : "No incidents reported yet. The first one will appear here immediately, by status."}
                      </p>
                      <Link
                        href="/eyewitness"
                        className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        {isRtl ? "أُبلِغ كَشاهِد عَيان" : "Report as eyewitness"}
                        <Arrow className="h-3 w-3" aria-hidden />
                      </Link>
                    </div>
                  ) : (
                    snap.verification.incidentsByStatus.map((row) => (
                      <StatusCard key={`i-${row.status}`} row={row} isRtl={isRtl} />
                    ))
                  )}
                </div>
              </div>
            </section>

            {/* Section 2 — 30-day review activity */}
            <section className="mb-12" aria-labelledby="trust-activity">
              <h2 id="trust-activity" className="mb-4 text-display-3 text-balance">
                {isRtl ? "نَشاط المُراجَعة آخِر ٣٠ يوم" : "Review activity, last 30 days"}
              </h2>
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5 mb-6">
                {(["verification", "intake", "moderation", "ai_assist", "system"] as const).map((cat) => {
                  const meta = CATEGORY_LABEL[cat]!;
                  const n = snap.verification.actionsLast30d.byCategory[cat] ?? 0;
                  return (
                    <div key={cat} className="rounded-xl border border-border/60 bg-card p-4">
                      <div className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.tone}`}>
                        {isRtl ? meta.ar : meta.en}
                      </div>
                      <div className="mt-2 text-2xl font-bold font-display tabular-nums">{n.toLocaleString(isRtl ? "ar-EG" : "en-US")}</div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
                <div className="border-b border-border/60 px-4 py-3 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-muted-foreground" aria-hidden />
                  <h3 className="text-sm font-semibold">
                    {isRtl ? "آخِر إِجراءات المُراجَعة" : "Most recent review actions"}
                  </h3>
                  {snap.verification.lastReviewAt && (
                    <span className="ms-auto text-xs text-muted-foreground">
                      {isRtl ? "آخِر تَوثيق " : "Last verification "}
                      {relativeTime(snap.verification.lastReviewAt, isRtl)}
                    </span>
                  )}
                </div>
                <ul className="divide-y divide-border/40" data-testid="trust-recent-events">
                  {snap.verification.recentEvents.length === 0 ? (
                    <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                      {isRtl ? "لا توجد إجراءات بعد" : "No actions yet"}
                    </li>
                  ) : (
                    snap.verification.recentEvents.slice(0, 20).map((e, idx) => {
                      const cat = CATEGORY_LABEL[e.category] ?? CATEGORY_LABEL.other!;
                      const action = ACTION_LABEL[e.action] ?? { ar: e.action, en: e.action };
                      return (
                        <li key={`${e.at}-${idx}`} className="px-4 py-3 flex items-center gap-3 text-sm">
                          <span className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${cat.tone}`}>
                            {isRtl ? cat.ar : cat.en}
                          </span>
                          <span className="flex-1 truncate text-foreground/90">
                            {isRtl ? action.ar : action.en}
                          </span>
                          <time
                            dateTime={e.at}
                            className="shrink-0 tabular-nums text-xs text-muted-foreground"
                            title={new Date(e.at).toLocaleString(isRtl ? "ar-EG" : "en-US")}
                          >
                            {relativeTime(e.at, isRtl)}
                          </time>
                        </li>
                      );
                    })
                  )}
                </ul>
                <div className="border-t border-border/60 bg-muted/20 px-4 py-2.5 text-[11px] text-muted-foreground leading-relaxed">
                  {isRtl
                    ? "هذه قائمة عامة: اسم الإجراء ووقته فقط. لا نعرض اسم المراجِع، ولا اسم الحالة، ولا أي تفصيل يدل على شخص."
                    : "This list is public: action verb and time only. We never expose reviewer name, case identity, or anything that points to a person."}
                </div>
              </div>
            </section>

            {/* Section 3 — Known boundaries */}
            <section className="mb-12" aria-labelledby="trust-boundaries">
              <h2 id="trust-boundaries" className="mb-2 text-display-3 text-balance">
                {isRtl ? "حُدود مَعروفة، نَقولها بِصَراحة" : "Known limits, stated openly"}
              </h2>
              <p className="mb-5 max-w-2xl text-sm text-muted-foreground leading-relaxed">
                {isRtl
                  ? "لكل نظام إنساني صادق حدود. هذه حدود منصّتنا اليوم، مكتوبة في الكود لا في صفحة تسويقية. تغييرها يمرّ بمراجعة برمجية."
                  : "Every honest humanitarian system has limits. Here are ours today, written in source code — not in marketing copy. Changes to them go through code review."}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {snap.boundaries.map((b) => (
                  <div key={b.id} className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 sm:p-5" data-testid={`boundary-${b.id}`}>
                    <div className="flex items-center gap-2 mb-2">
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden />
                      <h3 className="font-display text-sm font-semibold">{b.surface}</h3>
                    </div>
                    <p className="text-sm leading-relaxed text-foreground/85">{isRtl ? b.summary.ar : b.summary.en}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Section 4 — Data handling */}
            <section className="mb-12" aria-labelledby="trust-data">
              <h2 id="trust-data" className="mb-4 text-display-3 text-balance inline-flex items-center gap-2">
                <Database className="h-5 w-5 text-muted-foreground" aria-hidden />
                {isRtl ? "البيانات: ماذا نخزّن وما لا نخزّن" : "Data handling, line by line"}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5">
                  <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 mb-3">
                    {isRtl ? "نُخَزِّن" : "We do store"}
                  </Badge>
                  <ul className="space-y-2 text-sm leading-relaxed">
                    <li className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                      <span>{isRtl ? "حالة التَّوثيق لِكُلّ سِجِلّ (مُوَثَّق / قَيد المُراجَعة / مَرفوض)." : "Verification status per record (verified / pending / rejected)."}</span>
                    </li>
                    <li className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                      <span>{isRtl ? "طابِع زَمَنيّ لِلإِجراء وَنَوعُه." : "Action timestamp and verb."}</span>
                    </li>
                    <li className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                      <span>{isRtl ? "بَصمة SHA-256 لِلمَلَفّات المَرفوعة." : "SHA-256 fingerprint of uploaded files."}</span>
                    </li>
                  </ul>
                </div>
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-5">
                  <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 mb-3">
                    {isRtl ? "ما نَكشِف عامًّا" : "Never on this surface"}
                  </Badge>
                  <ul className="space-y-2 text-sm leading-relaxed">
                    <li className="flex gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden />
                      <span>{isRtl ? "أَسماء المُراجِعين أَو هَوِيَّة المُتَطَوِّعين." : "Reviewer or volunteer identities."}</span>
                    </li>
                    <li className="flex gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden />
                      <span>{isRtl ? "عَناوين IP أَو بَصَمات الأَجهِزة." : "IP addresses or device fingerprints."}</span>
                    </li>
                    <li className="flex gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden />
                      <span>{isRtl ? "إِحداثِيّات GPS الدَّقيقة لِشاهِد العَيان." : "Precise GPS coordinates of eyewitnesses."}</span>
                    </li>
                    <li className="flex gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden />
                      <span>{isRtl ? "نَصّ التَفريغ مِن الجِسر الطِّبّيّ." : "Live caption text from Medical Bridge."}</span>
                    </li>
                  </ul>
                </div>
              </div>
            </section>

            {/* Footer call-to-inspect */}
            <section className="rounded-2xl border border-border/60 bg-gradient-to-br from-emerald-500/10 to-sky-500/10 p-6 sm:p-8">
              <h2 className="font-display text-lg sm:text-xl font-semibold tracking-tight mb-2">
                {isRtl ? "هل لاحظت ما لا يبدو صحيحًا؟" : "Saw something that looks wrong?"}
              </h2>
              <p className="text-sm text-muted-foreground mb-4 max-w-2xl leading-relaxed">
                {isRtl
                  ? "تتغذّى هذه الواجهة من البيانات نفسها التي يعمل عليها فريق المراجعة. إذا لاحظت رقمًا غريبًا أو إجراءً بلا معنى، فافتح بلاغ شاهد عيان وسيظهر فورًا في القائمة أعلاه."
                  : "This surface is fed by the same data the review team works on. If a number looks off or an action does not make sense, file an eyewitness report and it shows up here immediately."}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/eyewitness"
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                  data-testid="trust-cta-eyewitness"
                >
                  {isRtl ? "اِفتَح بَلاغ شاهِد عَيان" : "Open an eyewitness report"}
                  <Arrow className="h-3.5 w-3.5" aria-hidden />
                </Link>
                <Link
                  href="/protocol"
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-4 py-2 text-sm font-medium hover:bg-muted/50"
                >
                  {isRtl ? "اِقرأ بروتوكول التَّوثيق" : "Read the verification protocol"}
                </Link>
              </div>
            </section>
          </>
          )}
        </DataState>
      </main>
      <Footer />
    </div>
  );
}
