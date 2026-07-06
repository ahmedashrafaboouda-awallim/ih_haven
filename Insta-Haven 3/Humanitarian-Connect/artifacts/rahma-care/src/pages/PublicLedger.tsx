import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import {
  ScrollText,
  ShieldCheck,
  CheckCircle2,
  Loader2,
  Copy,
  ChevronDown,
  ChevronUp,
  Radio,
  Anchor,
  KeyRound,
  Filter,
  ExternalLink,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Public Ledger — live, signed, hash-chained.
//
// Every meaningful action on the platform is sealed into a sequenced,
// signed row in the database. This page is the world-readable surface:
// it streams new events as they happen and lets anyone open a row and
// independently verify that the chain hash and ed25519 signature are
// correct. The verification round-trip is also available via
// /ledger/verify, which runs entirely in the browser.
// ---------------------------------------------------------------------------

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

interface LedgerEvent {
  id: string;
  sequenceNumber: number;
  type: string;
  actorOrgId: string | null;
  actorOrgSlug: string | null;
  subject: Record<string, unknown>;
  previousHash: string;
  hash: string;
  signature: string;
  signingKeyId: string;
  createdAt: string;
}

interface VerifyResult {
  hashOk: boolean;
  signatureOk: boolean;
  chainOk: boolean;
  storedHash: string;
  recomputedHash: string;
}

const TYPE_LABELS: Record<string, { ar: string; en: string; tone: string }> = {
  case_closed: { ar: "حالة مُغلَقة", en: "Case closed", tone: "text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-900" },
  aid_distribution: { ar: "تَوزيع مُساعَدة", en: "Aid distribution", tone: "text-sky-700 bg-sky-50 border-sky-200 dark:text-sky-300 dark:bg-sky-950/40 dark:border-sky-900" },
  donation_received: { ar: "تَبَرُّع وارِد", en: "Donation received", tone: "text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900" },
  invoice_issued: { ar: "فاتورة صادِرة", en: "Invoice issued", tone: "text-violet-700 bg-violet-50 border-violet-200 dark:text-violet-300 dark:bg-violet-950/40 dark:border-violet-900" },
  org_verified: { ar: "تَوثيق مُنَظَّمة", en: "Org verified", tone: "text-teal-700 bg-teal-50 border-teal-200 dark:text-teal-300 dark:bg-teal-950/40 dark:border-teal-900" },
  trust_score_updated: { ar: "تَحديث ثِقة", en: "Trust updated", tone: "text-indigo-700 bg-indigo-50 border-indigo-200 dark:text-indigo-300 dark:bg-indigo-950/40 dark:border-indigo-900" },
  governance_decision: { ar: "قَرار حَوكَمة", en: "Governance", tone: "text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/40 dark:border-rose-900" },
  federation_joined: { ar: "اِنضِمام اِتِّحاد", en: "Federation joined", tone: "text-cyan-700 bg-cyan-50 border-cyan-200 dark:text-cyan-300 dark:bg-cyan-950/40 dark:border-cyan-900" },
  crisis_declared: { ar: "إعلان أَزمة", en: "Crisis declared", tone: "text-red-700 bg-red-50 border-red-200 dark:text-red-300 dark:bg-red-950/40 dark:border-red-900" },
  receipt_issued: { ar: "إيصال", en: "Receipt", tone: "text-stone-700 bg-stone-50 border-stone-200 dark:text-stone-300 dark:bg-stone-950/40 dark:border-stone-900" },
};

function typeMeta(t: string) {
  return TYPE_LABELS[t] ?? { ar: t, en: t, tone: "text-foreground bg-muted border-border" };
}

function shortHash(h: string): string {
  if (!h) return "";
  return `${h.slice(0, 8)}…${h.slice(-6)}`;
}

function copyToClipboard(text: string): void {
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    navigator.clipboard.writeText(text).catch(() => undefined);
  }
}

function formatTime(iso: string, isRtl: boolean): string {
  try {
    return new Date(iso).toLocaleTimeString(isRtl ? "ar" : "en", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatDate(iso: string, isRtl: boolean): string {
  try {
    return new Date(iso).toLocaleDateString(isRtl ? "ar" : "en", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

export default function PublicLedger() {
  const { isRtl } = useLanguage();
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [headSequence, setHeadSequence] = useState(0);
  const [filter, setFilter] = useState<string | null>(null);
  const [streamState, setStreamState] = useState<"connecting" | "live" | "offline">("connecting");
  const [pulseSet, setPulseSet] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  // Surfaces a retryable error only when the *initial* backfill never lands.
  // Once events are loaded the live stream silently reconnects on its own.
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const eventsRef = useRef<LedgerEvent[]>([]);
  eventsRef.current = events;

  const retry = useCallback(() => {
    setError(false);
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  // ---- live stream + initial backfill ----------------------------------
  useEffect(() => {
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = () => {
      setStreamState("connecting");
      try {
        es = new EventSource(`${API_BASE}/ledger/stream`);
      } catch {
        setStreamState("offline");
        return;
      }

      const handleBackfill = (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(ev.data) as { events: LedgerEvent[] };
          setEvents(payload.events);
          setHeadSequence(payload.events[0]?.sequenceNumber ?? 0);
          setLoading(false);
          setError(false);
        } catch {
          /* ignore */
        }
      };

      const handleEvent = (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(ev.data) as LedgerEvent;
          // Guard against echoing backfill rows.
          if (eventsRef.current.some((e) => e.id === payload.id)) return;
          setEvents((prev) => [payload, ...prev].slice(0, 200));
          setHeadSequence((s) => Math.max(s, payload.sequenceNumber));
          setPulseSet((prev) => new Set(prev).add(payload.id));
          window.setTimeout(() => {
            setPulseSet((prev) => {
              const next = new Set(prev);
              next.delete(payload.id);
              return next;
            });
          }, 2200);
        } catch {
          /* ignore */
        }
      };

      es.addEventListener("ledger.backfill", handleBackfill as EventListener);
      // Live appends arrive as `event: ledger.<type>`. We listen on the raw
      // EventSource onmessage too, but only `addEventListener` per topic
      // delivers the named events.
      Object.keys(TYPE_LABELS).forEach((t) => {
        es!.addEventListener(`ledger.${t}`, handleEvent as EventListener);
      });

      es.onopen = () => {
        attempt = 0;
        setStreamState("live");
      };
      es.onerror = () => {
        setStreamState("offline");
        // Only surface a hard error if the initial backfill never arrived;
        // once we have events the background reconnect handles recovery.
        if (eventsRef.current.length === 0) setError(true);
        es?.close();
        es = null;
        attempt += 1;
        // Exponential backoff capped at 30s.
        const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5));
        retryTimer = setTimeout(connect, delay);
      };
    };

    connect();
    return () => {
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
    };
  }, [reloadKey]);

  // ---- Counters by type -----------------------------------------------
  const counts = useMemo(() => {
    const acc: Record<string, number> = {};
    for (const e of events) acc[e.type] = (acc[e.type] ?? 0) + 1;
    return acc;
  }, [events]);

  const visibleEvents = useMemo(
    () => (filter ? events.filter((e) => e.type === filter) : events),
    [events, filter],
  );

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div id="main-content" tabIndex={-1} className="outline-none" />

      {/* Hero */}
      <section className="border-b border-border bg-gradient-to-b from-background via-background to-muted/30">
        <div className="container mx-auto max-w-7xl px-6 pt-14 pb-10">
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
            <ScrollText className="h-3.5 w-3.5" />
            <span>{isRtl ? "الدَّفتَر العام" : "Public Ledger"}</span>
          </div>
          <h1 className="mt-3 text-display-2 text-balance">
            {isRtl ? "كُلُّ ادِّعاءٍ قابِلٌ لِلتَّحَقُّق." : "Every claim, verifiable."}
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
            {isRtl
              ? "تَدَفُّقٌ مُباشِرٌ لِكُلِّ إجراءٍ على المِنَصَّة. كُلُّ صَفٍّ مَوقَّعٌ تَشفيرِيّاً ومُسَلسَلٌ في سِلسِلَةِ هاش — لا أَحَدَ يَستَطيع أَن يُغَيِّرَ التّاريخ دون أَن يُتَركَ أَثَر."
              : "A live append-only stream of every meaningful action on the platform. Each row is signed and chained — nobody can rewrite history without leaving a visible break."}
          </p>

          {/* Counters */}
          <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-3">
            <Counter
              icon={<Radio className="h-4 w-4" />}
              labelAr="حالة الاِتِّصال"
              labelEn="Stream"
              value={
                streamState === "live"
                  ? isRtl ? "مُباشِر" : "Live"
                  : streamState === "connecting"
                  ? isRtl ? "جارِ الاِتِّصال" : "Connecting"
                  : isRtl ? "غَير مُتَّصِل" : "Offline"
              }
              tone={streamState === "live" ? "ok" : streamState === "offline" ? "warn" : "neutral"}
              isRtl={isRtl}
            />
            <Counter
              icon={<ScrollText className="h-4 w-4" />}
              labelAr="آخِرُ تَسَلسُل"
              labelEn="Head sequence"
              value={`#${headSequence}`}
              tone="neutral"
              isRtl={isRtl}
            />
            <Counter
              icon={<ShieldCheck className="h-4 w-4" />}
              labelAr="مَوقَّع ed25519"
              labelEn="Signed ed25519"
              value={isRtl ? "نَعَم" : "Yes"}
              tone="ok"
              isRtl={isRtl}
            />
            <Counter
              icon={<Anchor className="h-4 w-4" />}
              labelAr="مِرساة Merkle يَومِيَّة"
              labelEn="Daily Merkle anchor"
              value={isRtl ? "مُفَعَّلة" : "Active"}
              tone="ok"
              isRtl={isRtl}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/ledger/verify">
              <Button variant="default" className="gap-2">
                <ShieldCheck className="h-4 w-4" />
                {isRtl ? "تَحَقَّق في مُتَصَفِّحِك" : "Verify in your browser"}
              </Button>
            </Link>
            <a
              href={`${API_BASE}/.well-known/rahmacare-pubkey`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              <KeyRound className="h-4 w-4" />
              {isRtl ? "المِفتاح العام" : "Public key"} <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={`${API_BASE}/ledger/anchors`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              <Anchor className="h-4 w-4" />
              {isRtl ? "المَراسي" : "Anchors"} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </section>

      {/* Filter bar */}
      <div className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto max-w-7xl px-6 py-3 flex items-center gap-2 overflow-x-auto">
          <Filter className="h-4 w-4 text-muted-foreground shrink-0" />
          <FilterPill active={filter === null} onClick={() => setFilter(null)} isRtl={isRtl}>
            {isRtl ? "الكُل" : "All"} · {events.length}
          </FilterPill>
          {Object.entries(TYPE_LABELS).map(([t, meta]) => {
            const c = counts[t];
            if (!c) return null;
            return (
              <FilterPill key={t} active={filter === t} onClick={() => setFilter(t)} isRtl={isRtl}>
                {isRtl ? meta.ar : meta.en} · {c}
              </FilterPill>
            );
          })}
        </div>
      </div>

      {/* Feed */}
      <section className="container mx-auto max-w-7xl px-6 py-8">
        <DataState
          isLoading={loading}
          isError={error}
          isEmpty={events.length === 0}
          onRetry={retry}
          icon={ScrollText}
          emptyTitle={isRtl ? "لا قُيود في الدَّفتَر بَعد" : "No ledger entries yet"}
          emptyDescription={
            isRtl
              ? "لم تُسَجَّل أيُّ أحداث في الدَّفتَر العام حتى الآن. ستظهر هنا فور حدوثها."
              : "No ledger entries to display yet. They will appear here the moment they happen."
          }
        >
          {visibleEvents.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-12 text-center text-muted-foreground">
              {isRtl ? "لا أَحداث تَحت هذا التَّصفية بَعد." : "No events under this filter yet."}
            </div>
          ) : (
            <ol className="space-y-2">
              <AnimatePresence initial={false}>
                {visibleEvents.map((e) => (
                  <EventRow
                    key={e.id}
                    event={e}
                    isRtl={isRtl}
                    pulse={pulseSet.has(e.id)}
                  />
                ))}
              </AnimatePresence>
            </ol>
          )}
        </DataState>
      </section>

      <Footer />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Counter cell
// ---------------------------------------------------------------------------
function Counter({
  icon,
  labelAr,
  labelEn,
  value,
  tone,
  isRtl,
}: {
  icon: React.ReactNode;
  labelAr: string;
  labelEn: string;
  value: string;
  tone: "ok" | "warn" | "neutral";
  isRtl: boolean;
}) {
  const ring =
    tone === "ok"
      ? "border-emerald-200 dark:border-emerald-900"
      : tone === "warn"
      ? "border-amber-200 dark:border-amber-900"
      : "border-border";
  const dot =
    tone === "ok" ? "bg-emerald-500" : tone === "warn" ? "bg-amber-500" : "bg-muted-foreground";
  return (
    <div className={`rounded-lg border bg-card p-4 ${ring}`}>
      <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
        {icon}
        {isRtl ? labelAr : labelEn}
        <span className={`ms-auto inline-block h-1.5 w-1.5 rounded-full ${dot}`} />
      </div>
      <div className="mt-1 font-mono text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  children,
  isRtl: _isRtl,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  isRtl: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 px-3 py-1.5 text-xs font-medium rounded-full border transition-colors ${
        active
          ? "bg-foreground text-background border-foreground"
          : "bg-transparent text-muted-foreground border-border hover:text-foreground hover:border-foreground/40"
      }`}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Event row + expandable detail
// ---------------------------------------------------------------------------
function EventRow({ event, isRtl, pulse }: { event: LedgerEvent; isRtl: boolean; pulse: boolean }) {
  const [open, setOpen] = useState(false);
  const meta = typeMeta(event.type);

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className={`relative rounded-lg border bg-card transition-shadow ${
        pulse ? "ring-2 ring-emerald-400/60 dark:ring-emerald-500/40" : "ring-0"
      } ${meta.tone.split(" ").filter((c) => c.startsWith("border")).join(" ") || "border-border"}`}
    >
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full text-start p-4 flex items-center gap-3"
      >
        <div className="font-mono text-xs text-muted-foreground tabular-nums shrink-0 w-20">
          #{event.sequenceNumber}
        </div>
        <div className={`shrink-0 px-2 py-0.5 rounded-md border text-xs font-medium ${meta.tone}`}>
          {isRtl ? meta.ar : meta.en}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium truncate">
            {event.actorOrgSlug ? (
              <span className="text-muted-foreground">{event.actorOrgSlug} · </span>
            ) : null}
            <span className="font-mono">{shortHash(event.hash)}</span>
          </div>
          <div className="text-xs text-muted-foreground truncate font-mono">
            {summarizeSubject(event.subject)}
          </div>
        </div>
        <div className="hidden sm:flex shrink-0 flex-col items-end text-xs text-muted-foreground tabular-nums">
          <span>{formatTime(event.createdAt, isRtl)}</span>
          <span>{formatDate(event.createdAt, isRtl)}</span>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <EventDetail event={event} isRtl={isRtl} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}

function summarizeSubject(subject: Record<string, unknown>): string {
  const keys = Object.keys(subject).slice(0, 3);
  return keys
    .map((k) => `${k}: ${typeof subject[k] === "object" ? "{…}" : String(subject[k])}`)
    .join("  ·  ");
}

function EventDetail({ event, isRtl }: { event: LedgerEvent; isRtl: boolean }) {
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onVerify = async () => {
    setVerifying(true);
    setError(null);
    setResult(null);
    try {
      const r = await fetch(`${API_BASE}/ledger/${event.id}/verify`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as VerifyResult;
      setResult(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="border-t border-border bg-muted/30 p-4 space-y-3">
      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
          {isRtl ? "المَوضوع (subject)" : "Subject"}
        </div>
        <pre className="font-mono text-xs bg-background border border-border rounded p-3 overflow-x-auto whitespace-pre-wrap">
          {JSON.stringify(event.subject, null, 2)}
        </pre>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <HashRow label={isRtl ? "هاش هذا الصَفّ" : "Hash"} value={event.hash} />
        <HashRow label={isRtl ? "الهاش السّابق" : "Previous hash"} value={event.previousHash} />
        <HashRow label={isRtl ? "التّوقيع (ed25519)" : "Signature (ed25519)"} value={event.signature} />
        <HashRow label={isRtl ? "مُعَرِّف مِفتاح التَّوقيع" : "Signing key id"} value={event.signingKeyId} />
      </div>

      <div className="flex items-center gap-3 pt-2 flex-wrap">
        <Button onClick={onVerify} disabled={verifying} size="sm" className="gap-2">
          {verifying ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          {isRtl ? "تَحَقَّق الآن" : "Verify now"}
        </Button>
        <Link href={`/ledger/verify?id=${event.id}`}>
          <Button variant="outline" size="sm" className="gap-2">
            {isRtl ? "تَحَقَّق في المُتَصَفِّح" : "Verify in browser"}
          </Button>
        </Link>
        {result ? (
          <div
            className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium ${
              result.chainOk
                ? "text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-900"
                : "text-red-700 bg-red-50 border-red-200 dark:text-red-300 dark:bg-red-950/40 dark:border-red-900"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            {result.chainOk
              ? isRtl
                ? "هاش مُطابِق · تَوقيع صَحيح"
                : "Hash matches · signature valid"
              : isRtl
              ? `فَشِل: hash=${result.hashOk ? "OK" : "FAIL"} sig=${result.signatureOk ? "OK" : "FAIL"}`
              : `Failed: hash=${result.hashOk ? "OK" : "FAIL"} sig=${result.signatureOk ? "OK" : "FAIL"}`}
          </div>
        ) : null}
        {error ? <div className="text-xs text-red-600">{error}</div> : null}
      </div>
    </div>
  );
}

function HashRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">{label}</div>
      <div className="flex items-center gap-2">
        <code className="font-mono text-[11px] leading-tight bg-background border border-border rounded p-2 flex-1 break-all">
          {value}
        </code>
        <button
          onClick={() => copyToClipboard(value)}
          aria-label="copy"
          className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-background"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
