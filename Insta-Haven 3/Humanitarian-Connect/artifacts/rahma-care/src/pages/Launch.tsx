import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import {
  ShieldCheck,
  Activity,
  Search,
  AlertOctagon,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Hash,
  Smartphone,
  FileText,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type LedgerEventApi = {
  id: string;
  sequenceNumber: number;
  createdAt: string;
  type: string;
  subject: unknown;
  hash: string;
};

type LedgerEvent = {
  id: string;
  seq: number;
  ts: string;
  action: string;
  subject: unknown;
  hash: string;
};

function normalizeEvent(e: LedgerEventApi): LedgerEvent {
  return {
    id: e.id,
    seq: e.sequenceNumber,
    ts: e.createdAt,
    action: e.type,
    subject: e.subject,
    hash: e.hash,
  };
}

function subjectLabel(s: unknown): string {
  if (s == null) return "";
  if (typeof s === "string") return s;
  if (typeof s === "object") {
    const o = s as Record<string, unknown>;
    const candidates = ["orgSlug", "slug", "name", "id", "trackingCode", "code"];
    for (const k of candidates) {
      const v = o[k];
      if (typeof v === "string" && v) return v;
    }
    try {
      return JSON.stringify(s);
    } catch {
      return "";
    }
  }
  return String(s);
}

function shortHash(h: string) {
  if (!h) return "";
  return h.length > 18 ? `${h.slice(0, 10)}…${h.slice(-6)}` : h;
}

function timeAgo(iso: string, isAr: boolean) {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return isAr ? `قبل ${s} ث` : `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return isAr ? `قبل ${m} د` : `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return isAr ? `قبل ${h} س` : `${h}h ago`;
  const d = Math.floor(h / 24);
  return isAr ? `قبل ${d} يوم` : `${d}d ago`;
}

function useLiveLedger(limit = 6) {
  const [events, setEvents] = useState<LedgerEvent[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => {
      fetch(`${API_BASE}/ledger?limit=${limit}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { events?: LedgerEventApi[] } | null) => {
          if (!alive) return;
          if (j?.events && Array.isArray(j.events)) {
            setEvents(j.events.map(normalizeEvent));
            setError(false);
          } else {
            setError(true);
          }
        })
        .catch(() => alive && setError(true));
    };
    load();
    const id = setInterval(load, 10_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [limit]);
  return { events, error };
}

export default function Launch() {
  const { isRtl } = useLanguage();
  const { events, error } = useLiveLedger(6);
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="flex-1">
        {/* HERO */}
        <section className="relative isolate overflow-hidden border-b border-border/40 bg-[#0A1716] text-white">
          <div
            aria-hidden
            className="absolute inset-0 -z-10 opacity-60"
            style={{
              backgroundImage:
                "radial-gradient(circle at 20% 18%, rgba(79,184,180,0.28), transparent 55%), radial-gradient(circle at 80% 75%, rgba(232,220,196,0.18), transparent 55%)",
            }}
          />
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 -z-10 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
          />
          <div className="mx-auto max-w-6xl px-5 sm:px-8 py-14 sm:py-20 lg:py-40">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </span>
              <span className="text-xs font-semibold tracking-[0.22em] uppercase text-emerald-300">
                {isRtl ? "بثّ مباشر · جاهز للإطلاق" : "Live · Ready to launch"}
              </span>
            </div>

            <h1
              className={`mt-6 text-display-1 text-balance ${
                isRtl ? "text-right" : ""
              }`}
            >
              {isRtl ? (
                <>
                  لا تثقوا بنا.
                  <br />
                  <span className="text-emerald-300">تحقّقوا.</span>
                </>
              ) : (
                <>
                  Don&apos;t trust us.
                  <br />
                  <span className="text-emerald-300">Verify us.</span>
                </>
              )}
            </h1>

            <p
              className={`mt-7 max-w-2xl text-lg sm:text-xl text-white/75 leading-relaxed ${
                isRtl ? "text-right ms-auto" : ""
              }`}
            >
              {isRtl
                ? "أوّل منصّة إغاثة قابلة للتحقّق رياضياً. كل حدث موقّع بـ Ed25519، متسلسل بـ hash، ومثبّت يومياً في شجرة Merkle. افتحي الدفتر وأثبتي عكس ذلك."
                : "The first humanitarian platform you can verify mathematically. Every event signed with Ed25519, hash-chained, and anchored daily in a public Merkle tree. Open the ledger. Prove us wrong."}
            </p>

            <div
              className={`mt-10 flex flex-wrap gap-3 ${isRtl ? "justify-end" : ""}`}
            >
              <Button
                asChild
                size="lg"
                className="bg-emerald-400 hover:bg-emerald-300 text-[#0A1716] font-semibold rounded-full px-7"
              >
                <a href="#ledger">
                  {isRtl ? "افتحوا الدفتر المباشر" : "Open the live ledger"}
                  <Arrow className="ms-2 h-4 w-4" />
                </a>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/30 bg-white/5 text-white hover:bg-white/10 rounded-full px-7"
              >
                <Link href="/press">
                  {isRtl ? "ملف الصحافة" : "Press kit"}
                </Link>
              </Button>
            </div>

            {/* big stat strip */}
            <div className="mt-16 grid grid-cols-2 sm:grid-cols-4 gap-5">
              {[
                { k: isRtl ? "تواقيع Ed25519" : "Ed25519 sigs", v: "100%" },
                { k: isRtl ? "تثبيت يومي" : "Daily anchors", v: "24h" },
                { k: isRtl ? "مفتوح المصدر" : "Public ledger", v: "Open" },
                { k: isRtl ? "زمن التحقّق" : "Time to verify", v: "<1s" },
              ].map((s) => (
                <div
                  key={s.k}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-5 backdrop-blur"
                >
                  <div className="font-display text-3xl sm:text-4xl font-bold text-white">
                    {s.v}
                  </div>
                  <div className="mt-1 text-xs uppercase tracking-[0.18em] text-white/55">
                    {s.k}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* THREE DOORS */}
        <section className="border-b border-border/40 py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className={isRtl ? "text-right" : ""}>
              <p className="text-xs font-semibold tracking-[0.2em] uppercase text-primary">
                {isRtl ? "ثلاث أبواب · باب واحد يكفي" : "Three doors · one is enough"}
              </p>
              <h2 className="mt-3 text-display-3 text-balance">
                {isRtl ? "ادخلوا من أي باب." : "Walk through any door."}
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  icon: AlertOctagon,
                  title: isRtl ? "طلب نجدة" : "Send SOS",
                  body: isRtl
                    ? "صوت في 30 ثانية. يدخل الدفتر فوراً بتوقيع لا يُزوّر."
                    : "Voice in 30 seconds. Enters the signed ledger instantly.",
                  href: "/request-aid/voice",
                  tone: "from-rose-500/15 to-rose-500/0 border-rose-500/30 text-rose-500",
                },
                {
                  icon: Search,
                  title: isRtl ? "تتبّع حالة" : "Track a case",
                  body: isRtl
                    ? "رمز واحد. مسار كامل. بدون تسجيل دخول."
                    : "One token. Full timeline. No login required.",
                  href: "/track",
                  tone: "from-primary/15 to-primary/0 border-primary/30 text-primary",
                },
                {
                  icon: CheckCircle2,
                  title: isRtl ? "تحقّقوا من إيصال" : "Verify a receipt",
                  body: isRtl
                    ? "ألصقوا معرّف الإيصال. التحقق رياضي وعلني."
                    : "Paste the event ID. The math is open and public.",
                  href: "/ledger/verify",
                  tone: "from-emerald-500/15 to-emerald-500/0 border-emerald-500/30 text-emerald-600 dark:text-emerald-400",
                },
              ].map((d) => (
                <Link
                  key={d.title}
                  href={d.href}
                  className={`group relative rounded-2xl border bg-card p-7 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl overflow-hidden ${d.tone.split(" ").filter((c) => c.startsWith("border-")).join(" ")}`}
                >
                  <div
                    aria-hidden
                    className={`absolute -top-12 -end-12 h-40 w-40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-gradient-to-br ${d.tone}`}
                  />
                  <div className={`relative inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${d.tone}`}>
                    <d.icon className="h-5 w-5" aria-hidden />
                  </div>
                  <h3 className={`relative mt-6 font-display text-xl font-semibold tracking-tight ${isRtl ? "text-right" : ""}`}>
                    {d.title}
                  </h3>
                  <p className={`relative mt-2 text-sm text-muted-foreground leading-relaxed ${isRtl ? "text-right" : ""}`}>
                    {d.body}
                  </p>
                  <span className={`relative mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-foreground/80 group-hover:text-primary transition-colors`}>
                    {isRtl ? "ادخل" : "Enter"}
                    <Arrow className="h-3.5 w-3.5" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* LIVE LEDGER */}
        <section id="ledger" className="border-b border-border/40 py-12 sm:py-16 bg-muted/30">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className={`flex flex-wrap items-end justify-between gap-4`}>
              <div className={isRtl ? "text-right" : ""}>
                <p className="text-xs font-semibold tracking-[0.2em] uppercase text-primary inline-flex items-center gap-2">
                  <Activity className="h-3.5 w-3.5" />
                  {isRtl ? "الدفتر العلني · مباشر" : "Public ledger · live"}
                </p>
                <h2 className="mt-3 text-display-3 text-balance">
                  {isRtl ? "الأحداث الأخيرة، موقّعة." : "Latest events, signed."}
                </h2>
                <p className="mt-3 text-muted-foreground max-w-xl">
                  {isRtl
                    ? "تحديث كل 10 ثوانٍ. كل سطر يحمل توقيعاً وتسلسلاً يمكنكم التحقق منهما."
                    : "Refreshes every 10s. Each row carries a signature and a chain you can verify."}
                </p>
              </div>
              <Button asChild variant="outline" className="rounded-full">
                <a href={`${import.meta.env.BASE_URL}gaza`}>
                  {isRtl ? "كل الأحداث" : "All events"}
                  <Arrow className="ms-2 h-4 w-4" />
                </a>
              </Button>
            </div>

            <div className="mt-10 rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
              {events === null && !error ? (
                <div className="p-12 text-center text-muted-foreground text-sm">
                  {isRtl ? "جارٍ تحميل الدفتر…" : "Loading ledger…"}
                </div>
              ) : error || (events && events.length === 0) ? (
                <div className="p-12 text-center text-muted-foreground text-sm">
                  {isRtl
                    ? "لا توجد أحداث متاحة الآن. الدفتر يبدأ تسجيله مع أول حدث حقيقي."
                    : "No events yet. The ledger begins with the first real event."}
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {events!.map((e) => (
                    <li
                      key={e.id}
                      className={`flex items-center gap-4 px-5 py-4 hover:bg-muted/40 transition-colors`}
                    >
                      <span className="inline-flex shrink-0 items-center justify-center rounded-md bg-secondary px-2.5 py-1 text-xs font-mono font-semibold text-secondary-foreground">
                        #{e.seq}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{e.action}</div>
                        {subjectLabel(e.subject) ? (
                          <div className="text-xs text-muted-foreground truncate">
                            {subjectLabel(e.subject)}
                          </div>
                        ) : null}
                      </div>
                      <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 font-mono text-[11px] text-muted-foreground">
                        <Hash className="h-3 w-3" />
                        {shortHash(e.hash)}
                      </span>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {timeAgo(e.ts, isRtl)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p className="mt-6 text-xs text-muted-foreground inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              {isRtl
                ? "كل صفّ موقّع بمفتاح Ed25519. الـ hashes متسلسلة. التثبيت اليومي عبر Merkle root علني."
                : "Each row is signed with an Ed25519 key. Hashes are chained. A daily Merkle root is published."}
            </p>
          </div>
        </section>

        {/* CLOSING CTA */}
        <section className="py-12 sm:py-16">
          <div className="mx-auto max-w-5xl px-5 sm:px-8">
            <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 ${isRtl ? "md:grid-flow-col-dense" : ""}`}>
              <div className={`rounded-2xl border border-border bg-card p-8 ${isRtl ? "text-right" : ""}`}>
                <Smartphone className="h-7 w-7 text-primary" />
                <h3 className="mt-4 font-display text-2xl font-semibold tracking-tight">
                  {isRtl ? "على أيّ هاتف، الآن" : "On any phone, now"}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  {isRtl
                    ? "بدون تطبيق وبدون تثبيت. اضغطي صورة. لا حاجة للقراءة."
                    : "No app, no install. Tap a picture. No reading needed."}
                </p>
                <Button asChild variant="outline" className="mt-5 rounded-full">
                  <Link href="/help">
                    {isRtl ? "افتحوا صفحة النجدة" : "Open the help page"}
                    <Arrow className="ms-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>

              <div className={`rounded-2xl border border-border bg-card p-8 ${isRtl ? "text-right" : ""}`}>
                <FileText className="h-7 w-7 text-primary" />
                <h3 className="mt-4 font-display text-2xl font-semibold tracking-tight">
                  {isRtl ? "للصحافة والشركاء" : "Press & partners"}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  {isRtl
                    ? "بيان الإطلاق، السير الذاتية للمؤسسين، الشعارات، حقائق التحقّق."
                    : "Launch release, founder bios, logos, verification facts."}
                </p>
                <Button asChild className="mt-5 rounded-full">
                  <Link href="/press">
                    {isRtl ? "ملف الصحافة" : "Press kit"}
                    <Arrow className="ms-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
