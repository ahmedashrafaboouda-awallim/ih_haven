import { Link } from "wouter";
import { ArrowLeft, ArrowRight, ShieldCheck, Sparkles, ScrollText } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { SectionHeader } from "@/components/ui/section-header";
import { FeatureCard } from "@/components/ui/feature-card";
import { Button } from "@/components/ui/button";
import { OFFERING_CATEGORIES, offeringsByCategory, type OfferingCategoryKey } from "@/data/offerings";

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const HERO_IMG = `${BASE}partners/hero.webp`;

/** Per-category accent for the card's top bar — distinguish category at a glance. */
const CATEGORY_BAR: Record<OfferingCategoryKey, string> = {
  food: "#22c55e",
  wash: "#3b82f6",
  health: "#ef4444",
  shelter: "#f97316",
  logistics: "#8b5cf6",
  security: "#64748b",
  digital: "#f59e0b",
  media: "#06b6d4",
  infra: "#14b8a6",
  crisis: "#f43f5e",
};

export default function Offerings() {
  const { isRtl, dir } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* ── Cinematic hero ───────────────────────────────────────────── */}
        <section
          className="hero-grain relative isolate flex overflow-hidden border-b border-white/10 bg-[hsl(196_46%_8%)] min-h-[460px] sm:min-h-[560px]"
          data-testid="offerings-hero"
        >
          <div
            aria-hidden
            className="absolute inset-0 -z-20 bg-cover bg-center hero-kenburns"
            style={{ backgroundImage: `url(${HERO_IMG})`, filter: "brightness(0.9)" }}
          />
          <div
            aria-hidden
            className="absolute inset-0 -z-10"
            style={{
              background:
                "linear-gradient(to top, hsl(196 46% 5% / 0.92) 0%, hsl(196 46% 6% / 0.78) 34%, hsl(196 46% 7% / 0.34) 62%, transparent 100%)",
            }}
          />
          <div
            aria-hidden
            className="absolute inset-0 -z-10"
            style={{
              background:
                dir === "rtl"
                  ? "linear-gradient(to left, hsl(196 46% 5% / 0.5) 0%, transparent 62%)"
                  : "linear-gradient(to right, hsl(196 46% 5% / 0.5) 0%, transparent 62%)",
            }}
          />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 flex flex-col justify-end pb-12 sm:pb-16 pt-28">
            <div className="max-w-[46rem] me-auto flex flex-col items-start text-start">
              <span className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase text-[hsl(40_30%_92%)]/85 ${isRtl ? "tracking-normal" : "tracking-[0.26em]"}`}>
                <ShieldCheck className="h-3.5 w-3.5 text-[hsl(40_30%_92%)]/85" aria-hidden />
                {isRtl ? "ماذا نُقدّم" : "What we deliver"}
              </span>
              <h1 className="mt-6 hero-clip-reveal text-display-1 text-[hsl(40_30%_96%)] text-balance drop-shadow-[0_2px_24px_rgba(0,0,0,0.45)]">
                {isRtl
                  ? "كلُّ خدمةٍ ميدانية — وفوقها طبقةٌ لا يملكها أحد."
                  : "Every field service — and a layer no one else has."}
              </h1>
              <p className="mt-5 max-w-[42rem] text-[15px] sm:text-base text-[hsl(40_25%_94%)]/78 leading-relaxed text-pretty">
                {isRtl
                  ? "نقدّم خدمات الإغاثة عبر شبكتنا الموثّقة — غذاء، وماء، وصحة، وإيواء، ولوجستيات، وأمن — وفوقها منظومةٌ رقمية سيادية: هوية، وذكاء، وسجلٌّ لا يُمحى. ليست أرقامًا أكبر، بل خدماتٌ تقدر أن تتحقّق منها بنفسك."
                  : "We deliver relief through our verified network — food, water, health, shelter, logistics, security — and above it a sovereign digital layer: identity, intelligence, and an immutable ledger. Not bigger numbers — services you can verify yourself."}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild size="lg" className="h-12 px-7 text-base font-semibold bg-[hsl(40_30%_96%)] text-[hsl(196_46%_8%)] hover:bg-white shadow-lg shadow-black/25">
                  <Link href="/request-aid" data-testid="offerings-cta-request">
                    {isRtl ? "اطلب المساعدة" : "Request aid"}
                    <Arrow className="ms-1.5 h-4 w-4" aria-hidden />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="h-12 px-7 text-base font-semibold border-white/25 bg-white/[0.04] text-white hover:bg-white/10 hover:text-white backdrop-blur">
                  <Link href="/for-partners" data-testid="offerings-cta-partner">
                    {isRtl ? "كُن شريكًا" : "Become a partner"}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* ── Sticky category quick-nav (jump to section) ──────────────── */}
        <nav
          aria-label={isRtl ? "أقسام الخدمات" : "Service categories"}
          className="sticky top-[104px] z-40 border-b border-border/40 bg-background/85 backdrop-blur-md"
          data-testid="offerings-quicknav"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-2.5">
              {OFFERING_CATEGORIES.map((cat) => {
                const CIcon = cat.icon;
                const gold = cat.key === "digital";
                return (
                  <a
                    key={cat.key}
                    href={`#cat-${cat.key}`}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 h-8 text-[12px] font-medium whitespace-nowrap transition-colors ${
                      gold
                        ? "border-[hsl(44_96%_60%)]/45 bg-[hsl(44_96%_60%)]/10 text-[hsl(38_60%_40%)] dark:text-[hsl(44_96%_66%)] hover:bg-[hsl(44_96%_60%)]/[0.16]"
                        : "border-border/60 bg-card text-muted-foreground hover:text-foreground hover:border-primary/30"
                    }`}
                  >
                    <CIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>{isRtl ? cat.titleAr : cat.titleEn}</span>
                  </a>
                );
              })}
            </div>
          </div>
        </nav>

        {/* ── Category sections ────────────────────────────────────────── */}
        {OFFERING_CATEGORIES.map((cat, i) => {
          const items = offeringsByCategory(cat.key);
          const onDark = cat.key === "digital";
          return (
            <section
              key={cat.key}
              id={`cat-${cat.key}`}
              className={`scroll-mt-[164px] py-12 sm:py-16 border-b border-border/40 ${onDark ? "canvas-deep border-t-2 border-t-[hsl(44_96%_60%)]/45" : i % 2 === 1 ? "bg-muted/20" : ""}`}
              data-testid={`offerings-cat-${cat.key}`}
            >
              <div className="mx-auto max-w-6xl px-5 sm:px-8">
                <SectionHeader
                  eyebrow={
                    onDark
                      ? isRtl ? "حصريّ — الطبقة الرقمية" : "Exclusive — the digital layer"
                      : isRtl ? "عبر الشبكة الموثّقة" : "Through the verified network"
                  }
                  title={isRtl ? cat.titleAr : cat.titleEn}
                  subtitle={isRtl ? cat.descAr : cat.descEn}
                  onDark={onDark}
                  noReveal
                />
                {onDark && (
                  <div className="mt-4">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(44_96%_60%)]/45 bg-[hsl(44_96%_60%)]/10 px-3 py-1 text-xs font-semibold text-[hsl(44_96%_72%)]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden />
                      {isRtl ? "حصريّ — لا يملكه فينكس" : "Exclusive — Phoenix doesn't have this"}
                    </span>
                  </div>
                )}
                <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                  {items.map((o) => {
                    const Icon = o.icon;
                    return (
                      <FeatureCard
                        key={o.slug}
                        data-testid={`offering-${o.slug}`}
                        variant={onDark ? "glass" : "elevated"}
                        className={onDark ? "hover:border-[hsl(44_96%_60%)]/40 hover:shadow-[0_18px_48px_-16px_rgba(245,158,11,0.32)]" : undefined}
                        style={{ borderTopWidth: "4px", borderTopColor: CATEGORY_BAR[cat.key] }}
                        motif
                        motifTone={cat.tone}
                        accentColor={CATEGORY_BAR[cat.key]}
                        badge={<Icon className="h-6 w-6" aria-hidden />}
                        title={isRtl ? o.titleAr : o.titleEn}
                        description={isRtl ? o.shortAr : o.shortEn}
                        href={`/offerings/${o.slug}`}
                        cta={{ label: isRtl ? "التفاصيل الكاملة" : "Full details" }}
                      >
                        {/* The verifiable BuildersPalestine edge — the differentiator */}
                        <p className={`mt-3 flex items-start gap-1.5 text-[12.5px] leading-relaxed ${onDark ? "text-[hsl(44_96%_70%)]" : "text-primary"}`}>
                          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                          <span>{isRtl ? o.edgeAr : o.edgeEn}</span>
                        </p>
                      </FeatureCard>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}

        {/* ── Closing: complement, not compete ─────────────────────────── */}
        <section className="canvas-deep relative overflow-hidden py-16 sm:py-20" data-testid="offerings-closing">
          <div className="relative z-10 mx-auto max-w-3xl px-5 sm:px-8 text-center">
            <div>
              <span className="eyebrow-wide justify-center text-[hsl(44_96%_66%)]">
                {isRtl ? "نُكمل، لا نُنافس" : "We complement, not compete"}
              </span>
              <h2 className="mt-3 text-display-3 text-[hsl(40_30%_96%)] text-balance">
                {isRtl
                  ? "العمل الميداني يُنقذ اليوم. الطبقة الرقمية تجعله قابلاً للتحقّق إلى الأبد."
                  : "Field work saves today. The digital layer makes it verifiable forever."}
              </h2>
              <p className="mt-4 mx-auto max-w-xl text-[15px] sm:text-base text-[hsl(40_25%_94%)]/75 leading-relaxed text-pretty">
                {isRtl
                  ? "كل خدمةٍ هنا تصل عبر شبكةٍ موثّقة، ويُختَم أثرها على سجلٍّ علنيٍّ لا يُمحى. هذا ما يجعل بنّاؤو فلسطين جيلاً جديدًا — لا نسخةً أفضل."
                  : "Every service here arrives through a verified network, and its impact is sealed on an immutable public ledger. That is what makes BuildersPalestine a new generation — not a better copy."}
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Button asChild size="lg" className="h-12 px-7 text-base font-semibold bg-[hsl(40_30%_96%)] text-[hsl(196_46%_8%)] hover:bg-white">
                  <Link href="/ledger" data-testid="offerings-closing-ledger">
                    <ScrollText className="me-1.5 h-4 w-4" aria-hidden />
                    {isRtl ? "عاين السجلّ العلني" : "Inspect the public ledger"}
                  </Link>
                </Button>
                <Link
                  href="/transparency"
                  data-testid="offerings-closing-transparency"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(40_25%_94%)]/75 underline-offset-4 hover:text-white hover:underline"
                >
                  {isRtl ? "كيف نُثبت كل رقم" : "How we prove every number"}
                  <Arrow className="h-4 w-4" aria-hidden />
                </Link>
              </div>
              <p className="mt-7 text-sm text-[hsl(40_25%_94%)]/60">
                {isRtl ? "لم تجد ما تبحث عنه؟ كل خدمةٍ تبدأ بمحادثة — " : "Don't see what you need? Every service starts with a conversation — "}
                <Link href="/contact" data-testid="offerings-closing-contact" className="font-medium text-[hsl(44_96%_70%)] underline-offset-4 hover:underline">
                  {isRtl ? "تحدّث مع فريقنا" : "talk to our team"}
                </Link>
              </p>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
