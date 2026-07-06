import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { CinematicHero } from "@/components/ui/cinematic-hero";
import { SectionHeader } from "@/components/ui/section-header";
import { SurfaceCard } from "@/components/ui/surface-card";
import { Reveal } from "@/components/ui/reveal";
import { Sparkles, Scale, Eye, BookOpenCheck, Users2, ArrowRight } from "lucide-react";

export default function Council() {
  const { isRtl } = useLanguage();
  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <CinematicHero
        testId="council-hero"
        eyebrow={isRtl ? "المَجلِس الإِنسانيّ" : "Humanitarian Council"}
        eyebrowIcon={Sparkles}
        title={isRtl ? "حُكم الثِّقة، لا حُكم المَنَصّة." : "Trust governance, not platform governance."}
        subtitle={isRtl
          ? "المَجلِس مَجموعة مُستَقِلّة تُراجِع قَرارات التَّحَقُّق وَالحَظر وَتَفسير الأَزَمات. كُلّ قَرار يُنشَر عَلَنًا في السِّجِلّ، مَع الأَسباب وَالتَّوقيتات."
          : "An independent body that reviews verification, suspension, and crisis interpretation decisions. Every ruling is publicly posted in the ledger with reasons and timestamps."}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-12">
        <div className="container mx-auto max-w-5xl">
          <SectionHeader
            eyebrow={isRtl ? "المبادئ" : "The principles"}
            title={isRtl ? "وُعود الشَّفافيّة" : "Transparency promises"}
            subtitle={isRtl ? "أربعة التزامات مكتوبة تحكم كل قرار — ومختومة على السجلّ." : "Four written commitments that govern every ruling — sealed on the ledger."}
          />
          <Reveal delay={0.06} className="mt-8 grid gap-4 sm:grid-cols-2">
            <Promise icon={Eye} title={isRtl ? "كُلّ قَرار في السِّجِلّ" : "Every decision in the ledger"} text={isRtl ? "ما لَم يُنشَر، لَم يَحدُث." : "If it's not published, it didn't happen."} />
            <Promise icon={Scale} title={isRtl ? "تَوازُن الأَصوات" : "Balanced voices"} text={isRtl ? "صَوت مِن المُنَظَّمات، صَوت مِن المُستَفيدين، صَوت تِقَنيّ مُستَقِلّ." : "One org voice, one beneficiary voice, one independent technical voice."} />
            <Promise icon={BookOpenCheck} title={isRtl ? "أَسباب مَكتوبة" : "Written reasons"} text={isRtl ? "كُلّ قَرار يَأتي مَع تَفسير قابِل لِلطَّعن خِلال ١٤ يَومًا." : "Every decision comes with a written reason, appealable within 14 days."} />
            <Promise icon={Users2} title={isRtl ? "مَجلِس مُتَناوِب" : "Rotating council"} text={isRtl ? "العُضويّة لِسَنَتَين، وَلا أَحَد يُعَيَّن نَفسَه." : "Two-year terms; no one appoints themselves."} />
          </Reveal>

          <section className="mt-10 rounded-2xl border bg-card p-6">
            <h2 className="text-lg font-semibold text-foreground mb-2">
              {isRtl ? "النِّظام الحاليّ" : "Current state"}
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {isRtl
                ? "في هذِه المَرحَلة، تُتَّخَذ قَرارات التَّحَقُّق مَركَزيًّا مِن فَريق رَحمة، مَع نَشر كُلّ قَرار في السِّجِلّ العامّ. الانتِقال لِمَجلِس مُستَقِلّ مُجَدوَل بَعد إِكمال أَوَّل ١٠٠ مُنَظَّمة مُوَثَّقة."
                : "Right now, verification decisions are centralized in the BuildersPalestine team, with every decision logged to the public ledger. Transition to an independent council is scheduled after the first 100 verified organizations."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/council/proposals">
                  {isRtl ? "تَصَفَّح المُقتَرَحات" : "Browse proposals"}
                  <ArrowRight className={`h-3.5 w-3.5 ms-1 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/ledger">
                  {isRtl ? "اِفتَح السِّجِلّ العامّ" : "Open public ledger"}
                  <ArrowRight className={`h-3.5 w-3.5 ms-1 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/trust/leaderboard">
                  {isRtl ? "لَوحة الثِّقة" : "Trust leaderboard"}
                  <ArrowRight className={`h-3.5 w-3.5 ms-1 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/trust/score-explained">
                  {isRtl ? "كَيف تُحسَب الثِّقة" : "How trust is scored"}
                  <ArrowRight className={`h-3.5 w-3.5 ms-1 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                </Link>
              </Button>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function Promise({ icon: Icon, title, text }: { icon: typeof Sparkles; title: string; text: string }) {
  return (
    <SurfaceCard variant="elevated" className="p-6">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <h3 className="mt-4 font-display text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{text}</p>
    </SurfaceCard>
  );
}
