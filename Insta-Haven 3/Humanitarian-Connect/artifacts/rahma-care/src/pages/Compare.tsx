import { Link } from "wouter";
import {
  ArrowLeft, ArrowRight, Check, Layers, ShieldCheck, Fingerprint, Bot, WifiOff,
  ScrollText, HeartHandshake,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { CinematicHero } from "@/components/ui/cinematic-hero";
import TechComparisonSection from "@/components/home/TechComparisonSection";

const RC_LAYER = [
  { Icon: Fingerprint, ar: "هوية رقمية سيادية تعمل دون إنترنت", en: "sovereign digital identity that works offline" },
  { Icon: Bot, ar: "فرزٌ وتدقيقٌ بالذكاء الاصطناعي", en: "AI-assisted triage and auditing" },
  { Icon: WifiOff, ar: "مزامنةٌ دون اتصال عبر الأقمار", en: "offline-first satellite sync" },
  { Icon: ScrollText, ar: "سجلٌّ علني غير قابل للتعديل", en: "an immutable public ledger" },
];

export default function Compare() {
  const { isRtl, dir } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Hero — the honest thesis */}
        <CinematicHero
          testId="compare-hero"
          eyebrow={isRtl ? "بصدقٍ، لا بادّعاء" : "Honestly, not by boast"}
          eyebrowIcon={Layers}
          title={isRtl ? "لا ننافس. نُكمِّل." : "We don't compete. We complete."}
          subtitle={isRtl
            ? "الميدانيون الأقوياء يوصلون المساعدة بأيديهم — ونحترم ذلك. بنّاؤو فلسطين هي الطبقة الرقمية فوق عملهم: الثقة، والهوية، والذكاء، والسجلّ الذي لا يُمحى."
            : "Strong field actors deliver aid with their own hands — and we respect that. BuildersPalestine is the digital layer above their work: trust, identity, intelligence, and a ledger that cannot be erased."}
        />

        {/* Two strengths, side by side */}
        <section className="py-12 sm:py-16 border-b border-border/40">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeader eyebrow={isRtl ? "قوّتان مختلفتان" : "Two different strengths"} title={isRtl ? "كلٌّ يُتقن دوره" : "Each masters its role"} noReveal />
            <div className="mt-8 grid md:grid-cols-2 gap-5">
              {/* Field execution (the field actors) */}
              <div className="rounded-2xl border border-border/60 bg-card p-6 sm:p-7">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#3b6ea5]/12 text-[#3b6ea5] text-xl" aria-hidden>🦅</span>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-foreground">{isRtl ? "الشركاء الميدانيون" : "Field partners"}</h3>
                    <p className="text-xs text-muted-foreground">{isRtl ? "مثل فينكس — نحترمهم" : "Like Phoenix — we respect them"}</p>
                  </div>
                </div>
                <p className="mt-4 text-[14px] leading-relaxed text-muted-foreground text-pretty">
                  {isRtl ? "التنفيذ الفعلي على الأرض: شاحنات، توزيع، مطابخ، حفر آبار، قوافل. حضورٌ ميداني حقيقي وخبرةٌ لوجستية لا غنى عنها." : "Real execution on the ground: trucks, distribution, kitchens, wells, convoys. Genuine field presence and indispensable logistics."}
                </p>
                <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-border/60 bg-muted/40 px-3 py-1 text-xs font-medium text-foreground">
                  <Check className="h-3.5 w-3.5 text-[#3b6ea5]" aria-hidden />{isRtl ? "تنفيذٌ ميداني" : "Field execution"}
                </div>
              </div>

              {/* BuildersPalestine — field network + the digital layer */}
              <div className="rounded-2xl border border-primary/30 bg-primary/[0.04] p-6 sm:p-7 shadow-[0_1px_2px_rgba(16,40,34,0.05),0_14px_34px_-16px_rgba(16,40,34,0.18)]">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/12 text-primary"><Layers className="h-6 w-6" aria-hidden /></span>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-foreground">{isRtl ? "بنّاؤو فلسطين" : "BuildersPalestine"}</h3>
                    <p className="text-xs text-muted-foreground">{isRtl ? "الشبكة الميدانية + الطبقة الرقمية" : "field network + the digital layer"}</p>
                  </div>
                </div>
                <p className="mt-4 text-[14px] leading-relaxed text-muted-foreground text-pretty">
                  {isRtl ? "كل ما يفعله الميدانيون — عبر شبكةٍ موثّقة — مضافًا إليه ما لم يبنه أحدٌ قبلنا:" : "Everything field actors do — through a verified network — plus what no one built before us:"}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {RC_LAYER.map((x) => (
                    <li key={x.en} className="flex items-start gap-2.5 text-[13.5px] text-foreground">
                      <x.Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /><span>{isRtl ? x.ar : x.en}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />{isRtl ? "تنفيذٌ + طبقةٌ رقمية سيادية" : "execution + a sovereign digital layer"}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* The full feature comparison (reused) */}
        <TechComparisonSection />

        {/* Complement, not compete — closing */}
        <section className="canvas-deep py-14 sm:py-16" data-testid="compare-closing">
          <div className="mx-auto max-w-3xl px-5 sm:px-8 text-center">
            <HeartHandshake className="mx-auto h-8 w-8 text-[hsl(44_96%_64%)]" aria-hidden />
            <h2 className="mt-4 text-display-3 text-[hsl(40_30%_96%)] text-balance">{isRtl ? "الميدان والرقمنة معًا — لا أحدهما ضدّ الآخر." : "Field and digital together — not one against the other."}</h2>
            <p className="mx-auto mt-3 max-w-xl text-[hsl(40_25%_90%)]/80 leading-relaxed text-pretty">
              {isRtl ? "ندعو كل شريكٍ ميداني للبناء فوق طبقتنا الرقمية: هويةٌ موحّدة، وأثرٌ مُوقَّع، وثقةٌ يمكن التحقّق منها — لكل من نخدمهم." : "We invite every field partner to build on our digital layer: a unified identity, signed impact, and verifiable trust — for everyone we serve."}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg" className="h-12 px-7 text-base font-semibold bg-[hsl(40_30%_96%)] text-[hsl(196_46%_8%)] hover:bg-white">
                <Link href="/for-partners">{isRtl ? "ابنِ معنا" : "Build with us"}<Arrow className="ms-1.5 h-4 w-4" aria-hidden /></Link>
              </Button>
              <Link href="/offerings" className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(40_25%_94%)]/75 underline-offset-4 hover:text-white hover:underline">{isRtl ? "شاهد ما نقدّمه" : "See what we offer"}<Arrow className="h-4 w-4" aria-hidden /></Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
