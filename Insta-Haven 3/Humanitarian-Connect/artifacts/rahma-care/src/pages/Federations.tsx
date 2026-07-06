import { useCallback, useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import { CinematicHero } from "@/components/ui/cinematic-hero";
import { SectionHeader } from "@/components/ui/section-header";
import { SurfaceCard } from "@/components/ui/surface-card";
import { Reveal } from "@/components/ui/reveal";
import { Sparkles, Network, Users2, Shield, ArrowRight, Megaphone } from "lucide-react";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

interface FederationItem {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  missionAr: string;
  missionEn: string;
  status: string;
  memberCount: number;
  avgTrustScore: number;
}

export default function Federations() {
  const { isRtl } = useLanguage();
  const [items, setItems] = useState<FederationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const r = await fetch(`${apiBase}/federations`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      setItems(j.federations ?? []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <CinematicHero
        testId="federations-hero"
        eyebrow={isRtl ? "اِتِّحادات إِنسانيّة" : "Humanitarian federations"}
        eyebrowIcon={Sparkles}
        title={isRtl ? "قُوّة جَماعيّة، ثِقة مُشتَرَكة، شَفافيّة عامّة." : "Collective force, shared trust, public transparency."}
        subtitle={isRtl
          ? "اِتِّحادات تَجمَع المُنَظَّمات حَول قَضيّة أَو إِقليم. تَتَشارَك التَّحَقُّق، وَتَنشُر مُؤَشِّر ثِقَة جَماعيّ، وَتَظهَر مَعًا في السِّجِلّ العامّ."
          : "Federations bring organizations together around a cause or region. They share verification, publish a joint trust score, and appear together in the public ledger."}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-12">
        <div className="container mx-auto max-w-6xl">
          <DataState
            isLoading={loading}
            isError={error}
            isEmpty={items.length === 0}
            onRetry={() => void load()}
            icon={Network}
            emptyTitle={isRtl ? "لا توجد اِتِّحادات بَعد" : "No federations to show yet"}
            emptyDescription={
              isRtl
                ? "إِنشاء اِتِّحاد يَتَطَلَّب مُستَوى «مُنَظَّمة وَطَنيّة» أَو أَعلى. كُن أَوَّل مَن يَفتَح هذا البابَ."
                : "Creating a federation requires National NGO tier or higher. Be the first to open this door."
            }
            emptyAction={
              <Button asChild variant="outline">
                <Link href="/pricing">{isRtl ? "اِكتَشِف الخِطَط" : "See tiers"}</Link>
              </Button>
            }
          >
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="federations-grid">
              {items.map((f) => (
                <Link
                  key={f.id}
                  href={`/federations/${f.slug}`}
                  className="group flex flex-col rounded-2xl border bg-card p-5 hover:shadow-md hover:border-primary/30 transition"
                  data-testid={`federation-${f.slug}`}
                >
                  <div className="flex items-center gap-2 mb-3">
                    <Network className="h-5 w-5 text-primary" aria-hidden />
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                      {isRtl ? "اِتِّحاد" : "Federation"}
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-1 leading-snug">
                    {isRtl ? f.nameAr || f.nameEn : f.nameEn || f.nameAr}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-4 line-clamp-3 flex-1">
                    {isRtl ? f.missionAr || f.missionEn : f.missionEn || f.missionAr}
                  </p>
                  <div className="flex items-center justify-between border-t border-border/60 pt-3 text-xs">
                    <span className="inline-flex items-center gap-1 text-foreground/80">
                      <Users2 className="h-3.5 w-3.5" aria-hidden />
                      {f.memberCount} {isRtl ? "عُضو" : "members"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-foreground/80">
                      <Shield className="h-3.5 w-3.5" aria-hidden />
                      {isRtl ? "ثِقة:" : "Trust:"} {f.avgTrustScore}
                    </span>
                    <span className="text-primary group-hover:translate-x-0.5 transition">
                      <ArrowRight className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </DataState>

          <div className="mt-14">
            <SectionHeader
              eyebrow={isRtl ? "القيمة" : "The value"}
              title={isRtl ? "لِماذا اِتِّحاد؟" : "Why a federation?"}
              subtitle={isRtl ? "ثلاثة مكاسب مباشرة حين تتوحّد المنظمات على السجلّ." : "Three direct gains when organizations unite on the ledger."}
            />
            <Reveal delay={0.06} className="mt-8 grid gap-4 sm:grid-cols-3">
              {[
                { Icon: Users2, ar: "تَقاسُم العِبء", en: "Share the load", arD: "تَوحيد المُوارِد وَالاِستِجابات عَبر المُنَظَّمات.", enD: "Pool resources and responses across organizations." },
                { Icon: Shield, ar: "ثِقة جَماعيّة", en: "Collective trust", arD: "مُتَوَسِّط ثِقة مُشتَرَك يَظهَر عَلى الصَّفحة العامّة.", enD: "A joint trust score published on the public page." },
                { Icon: Megaphone, ar: "صَوت أَقوى", en: "Stronger voice", arD: "تَواصُل أَفضَل مَع المانِحين وَالشَّبَكات الدَّوليّة.", enD: "Stronger reach with donors and international networks." },
              ].map((v) => (
                <SurfaceCard key={v.en} variant="elevated" className="p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
                    <v.Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-display text-lg font-semibold text-foreground">{isRtl ? v.ar : v.en}</h3>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{isRtl ? v.arD : v.enD}</p>
                </SurfaceCard>
              ))}
            </Reveal>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
