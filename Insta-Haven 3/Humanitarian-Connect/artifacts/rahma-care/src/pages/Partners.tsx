import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowRight, Network, Handshake, BadgeCheck } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { SectionHeader } from "@/components/ui/section-header";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { DemoDataNote } from "@/components/ui/demo-data-note";
import { LedgerPulse } from "@/components/ui/ledger-pulse";

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const HERO_IMG = `${BASE}partners/cta-partnership.webp`;

interface Org {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  type: string;
  verificationStatus: string;
  logoUrl?: string | null;
  trustScore?: number | null;
}
interface NetworkStats {
  organizations?: { total?: number; verified?: number };
  ledger?: { totalDistributions?: number };
}

// Real org-type → bilingual group label. Only types with real orgs render, so
// the directory always reflects exactly what is in the verified network.
const TYPE_LABELS: Record<string, { ar: string; en: string }> = {
  un_body: { ar: "هيئات أُممية", en: "UN bodies" },
  ngo: { ar: "منظمات غير حكومية", en: "NGOs" },
  charity: { ar: "جمعيات خيرية", en: "Charities" },
  hospital: { ar: "مستشفيات", en: "Hospitals" },
  clinic: { ar: "عيادات", en: "Clinics" },
  government: { ar: "جهات حكومية", en: "Government bodies" },
  community_kitchen: { ar: "تكايا ومطابخ خيرية", en: "Community kitchens" },
  shelter: { ar: "مراكز إيواء", en: "Shelters" },
  logistics: { ar: "لوجستيات", en: "Logistics" },
  other: { ar: "منظمات أخرى", en: "Other organizations" },
};
const TYPE_ORDER = ["un_body", "ngo", "charity", "hospital", "clinic", "government", "community_kitchen", "shelter", "logistics", "other"];

export default function Partners() {
  const { isRtl, dir } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [net, setNet] = useState<NetworkStats | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/orgs")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setOrgs(Array.isArray(d?.organizations) ? d.organizations : []); })
      .catch(() => { if (alive) setOrgs([]); });
    fetch("/api/network")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setNet(d ?? null); })
      .catch(() => { if (alive) setNet(null); });
    return () => { alive = false; };
  }, []);

  // Real figures only — no fabricated fallback. Null until loaded → shown as "—".
  const total = net?.organizations?.total ?? (orgs ? orgs.length : null);
  const verified = net?.organizations?.verified ?? (orgs ? orgs.filter((o) => o.verificationStatus === "verified").length : null);
  const verifiedPct = total != null && verified != null && total > 0 ? Math.round((verified / total) * 100) : null;
  const distributions = net?.ledger?.totalDistributions ?? null;

  const nf = (n: number | null) => (n == null ? "—" : new Intl.NumberFormat(isRtl ? "ar-EG" : "en-US").format(n));

  // Group the real orgs by type; only non-empty groups render.
  const grouped = TYPE_ORDER
    .map((t) => ({ type: t, items: (orgs ?? []).filter((o) => o.type === t) }))
    .filter((g) => g.items.length > 0);

  const stats = [
    { n: nf(total), l: isRtl ? "منظمة في الشبكة" : "orgs in the network" },
    { n: verifiedPct == null ? "—" : `${verifiedPct}٪`.replace("٪", isRtl ? "٪" : "%"), l: isRtl ? "موثَّقة" : "verified" },
    { n: nf(distributions), l: isRtl ? "توزيع على السجلّ" : "logged distributions" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section
          className="hero-grain relative isolate flex overflow-hidden border-b border-white/10 bg-[hsl(196_46%_8%)] min-h-[420px] sm:min-h-[500px]"
          data-testid="partners-hero"
        >
          <div aria-hidden className="absolute inset-0 -z-20 bg-cover bg-center hero-kenburns" style={{ backgroundImage: `url(${HERO_IMG})`, filter: "brightness(0.9)" }} />
          <div aria-hidden className="absolute inset-0 -z-10" style={{ background: "linear-gradient(to top, hsl(196 46% 5% / 0.92) 0%, hsl(196 46% 6% / 0.78) 34%, hsl(196 46% 7% / 0.34) 62%, transparent 100%)" }} />
          <div aria-hidden className="absolute inset-0 -z-10" style={{ background: dir === "rtl" ? "linear-gradient(to left, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" : "linear-gradient(to right, hsl(196 46% 5% / 0.5) 0%, transparent 62%)" }} />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 flex flex-col justify-end pb-12 sm:pb-16 pt-28">
            <div className="max-w-[44rem] me-auto flex flex-col items-start text-start">
              <span className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[hsl(40_30%_92%)]/85 ${isRtl ? "tracking-normal" : "tracking-[0.26em]"}`}>
                <Network className="h-3.5 w-3.5 text-[hsl(40_30%_92%)]/85" aria-hidden />
                {isRtl ? "الشبكة والشركاء" : "Network & partners"}
              </span>
              <h1 className="mt-6 hero-clip-reveal text-display-1 text-[hsl(40_30%_96%)] text-balance drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
                {isRtl ? "بنيةٌ مصمّمة لتتكامل مع الجميع." : "Infrastructure built to interoperate with everyone."}
              </h1>
              <p className="mt-5 max-w-[42rem] text-[15px] sm:text-base text-[hsl(40_25%_94%)]/78 leading-relaxed text-pretty">
                {isRtl
                  ? "بنّاؤو فلسطين طبقةٌ رقمية مفتوحة، مُهندَسة للعمل جنبًا إلى جنب مع المنظومة الإنسانية — لا لتحلّ محلّها، بل لتمنحها الثقة والقابلية للتدقيق."
                  : "BuildersPalestine is an open digital layer, engineered to work alongside the global humanitarian system — not to replace it, but to give it trust and auditability."}
              </p>
              <div className="mt-7">
                <Button asChild size="lg" className="h-12 px-7 text-base font-semibold bg-[hsl(40_30%_96%)] text-[hsl(196_46%_8%)] hover:bg-white">
                  <Link href="/for-partners" data-testid="partners-cta">
                    <Handshake className="me-1.5 h-4 w-4" aria-hidden />
                    {isRtl ? "كُن شريكًا" : "Become a partner"}
                  </Link>
                </Button>
              </div>
              {/* Live network stats — real figures from /api/network (no fabrication). */}
              <div className="mt-9 w-full max-w-md grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10" data-testid="partners-stats">
                {stats.map((s) => (
                  <div key={s.l} className="bg-[hsl(196_46%_8%)]/55 px-3 py-5 text-center">
                    <div className="font-display text-2xl sm:text-3xl font-bold text-[hsl(44_96%_66%)]" dir="ltr">{s.n}</div>
                    <div className="mt-1 text-[11px] sm:text-xs leading-snug text-[hsl(40_25%_94%)]/65">{s.l}</div>
                  </div>
                ))}
              </div>
              <LedgerPulse tone="onDark" className="mt-2.5" />
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-5 sm:px-8 pt-8">
          <DemoDataNote />
        </div>

        {/* ── Verified org directory (real data) ───────────────────────── */}
        {orgs == null ? (
          <section className="py-16" aria-busy="true">
            <div className="mx-auto max-w-6xl px-5 sm:px-8">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-28 rounded-2xl border border-border/50 bg-muted/30 rc-shimmer" />
                ))}
              </div>
            </div>
          </section>
        ) : grouped.length === 0 ? (
          <section className="py-16 border-b border-border/40">
            <div className="mx-auto max-w-2xl px-5 sm:px-8 text-center">
              <SectionHeader
                eyebrow={isRtl ? "الشبكة تنمو" : "The network is growing"}
                title={isRtl ? "لا توجد منظمات موثَّقة بعد" : "No verified organizations yet"}
                subtitle={isRtl
                  ? "كل منظمة تُعرض هنا تكون قد اجتازت التوثيق فعليًّا — لا نعرض أسماءً قبل أن تنضمّ وتُوثَّق. كن أول الشركاء."
                  : "Every organization shown here has actually passed verification — we never list a name before it joins and is verified. Be among the first partners."}
              />
              <div className="mt-7">
                <Button asChild size="lg">
                  <Link href="/for-partners">{isRtl ? "قدِّم كشريك" : "Apply as a partner"}</Link>
                </Button>
              </div>
            </div>
          </section>
        ) : (
          grouped.map((g, i) => (
            <section key={g.type} className={`py-12 sm:py-16 border-b border-border/40 ${i % 2 === 1 ? "bg-muted/20" : ""}`} data-testid={`partners-group-${g.type}`}>
              <div className="mx-auto max-w-6xl px-5 sm:px-8">
                <SectionHeader
                  eyebrow={isRtl ? "منظمات موثَّقة في الشبكة" : "Verified in the network"}
                  title={isRtl ? TYPE_LABELS[g.type]?.ar ?? g.type : TYPE_LABELS[g.type]?.en ?? g.type}
                  subtitle={isRtl
                    ? `${nf(g.items.length)} منظمة موثَّقة — كل ملفٍّ قابل للفتح والتدقيق.`
                    : `${nf(g.items.length)} verified — every profile is openable and auditable.`}
                />
                <Reveal delay={0.06} className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {g.items.map((o) => (
                    <Link
                      key={o.id}
                      href={`/orgs/${o.id}`}
                      data-testid={`partner-${o.slug}`}
                      className="group relative flex flex-col rounded-2xl border border-border/60 bg-card p-5 shadow-[0_1px_2px_rgba(16,40,34,0.05),0_10px_24px_-14px_rgba(16,40,34,0.16)] transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_2px_4px_rgba(16,40,34,0.06),0_20px_40px_-16px_rgba(16,40,34,0.24)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        {o.logoUrl ? (
                          <img src={o.logoUrl} alt="" loading="lazy" className="h-14 w-14 rounded-2xl object-contain bg-muted/40 ring-1 ring-border/60" />
                        ) : (
                          <div aria-hidden className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/15 to-primary/[0.04] font-display text-2xl font-semibold text-primary ring-1 ring-primary/10">
                            {(isRtl ? o.nameAr : o.nameEn).trim().charAt(0)}
                          </div>
                        )}
                        {o.verificationStatus === "verified" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                            <BadgeCheck className="h-3 w-3" aria-hidden />
                            {isRtl ? "موثَّقة" : "Verified"}
                          </span>
                        )}
                      </div>
                      <div className="mt-4 flex-1">
                        <div className="font-display text-[15px] font-semibold leading-snug text-foreground">{isRtl ? o.nameAr : o.nameEn}</div>
                        <div className="mt-1 text-xs text-muted-foreground">{isRtl ? TYPE_LABELS[o.type]?.ar ?? "" : TYPE_LABELS[o.type]?.en ?? ""}</div>
                      </div>
                      {typeof o.trustScore === "number" && o.trustScore > 0 && (
                        <div className="mt-4 flex items-center gap-2 border-t border-border/50 pt-3">
                          <span className="shrink-0 text-[11px] text-muted-foreground">{isRtl ? "درجة الثقة" : "Trust"}</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, o.trustScore)}%` }} /></div>
                          <span dir="ltr" className="shrink-0 text-[11px] font-semibold tabular-nums text-foreground">{o.trustScore}</span>
                        </div>
                      )}
                      <span className={`mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-primary transition-opacity duration-200 opacity-0 group-hover:opacity-100 ${isRtl ? "flex-row-reverse self-end" : ""}`}>
                        {isRtl ? "عرض الملف" : "View profile"}<span aria-hidden>{isRtl ? "←" : "→"}</span>
                      </span>
                    </Link>
                  ))}
                </Reveal>
              </div>
            </section>
          ))
        )}

        {/* ── Partnership CTA ──────────────────────────────────────────── */}
        <section className="canvas-deep py-14 sm:py-18" data-testid="partners-closing">
          <div className="mx-auto max-w-3xl px-5 sm:px-8 text-center">
            <Reveal>
              <h2 className="text-display-3 text-[hsl(40_30%_96%)] text-balance">
                {isRtl ? "نوصِل أنظمتنا بأنظمتكم — بموافقةٍ مُدقَّقة." : "We connect our systems to yours — with audited consent."}
              </h2>
              <p className="mt-4 mx-auto max-w-xl text-[15px] sm:text-base text-[hsl(40_25%_94%)]/75 leading-relaxed text-pretty">
                {isRtl
                  ? "منظماتٌ ووكالاتٌ وحكومات: ادخلوا عبر واجهتنا البرمجية، شاركوا اللوحات، ووجّهوا الحالات — مع سجلٍّ علنيٍّ يحفظ الثقة بين الجميع."
                  : "Organizations, agencies and governments: integrate via our API, share dashboards, and route cases — with a public ledger that keeps trust between all sides."}
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Button asChild size="lg" className="h-12 px-7 text-base font-semibold bg-[hsl(40_30%_96%)] text-[hsl(196_46%_8%)] hover:bg-white">
                  <Link href="/for-partners">{isRtl ? "ابدأ شراكة" : "Start a partnership"}</Link>
                </Button>
                <Link href="/orgs" className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(40_25%_94%)]/75 underline-offset-4 hover:text-white hover:underline">
                  {isRtl ? "تصفّح دليل المنظمات" : "Browse the org directory"}<Arrow className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            </Reveal>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
