import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Sparkles, BookOpen, ArrowRight, Building2 } from "lucide-react";

export default function CaseStudies() {
  const { isRtl } = useLanguage();
  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-5xl px-4 sm:px-6 py-12 sm:py-16">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "دِراسات حالة" : "Case studies"}
          </span>
          <h1 className="mt-4 text-display-2 text-balance text-foreground max-w-3xl">
            {isRtl
              ? "قِصَص حَقيقيّة، أَرقام قابِلة لِلتَّحَقُّق."
              : "Real stories, verifiable numbers."}
          </h1>
          <p className="mt-3 text-base text-muted-foreground max-w-2xl leading-relaxed">
            {isRtl
              ? "كُلّ دِراسة حالة هُنا تَأتي مِن مُنَظَّمة مُوَثَّقة، مَع رَوابِط مُباشِرة إِلى السِّجِلّ العامّ وَجَواز الحالة."
              : "Every case study comes from a verified organization, with direct links to the public ledger and case passport."}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-12">
        <div className="container mx-auto max-w-5xl">
          <div className="rounded-2xl border bg-card p-12 text-center">
            <BookOpen className="h-10 w-10 text-muted-foreground/50 mx-auto mb-3" aria-hidden />
            <h3 className="text-lg font-semibold text-foreground mb-1">
              {isRtl ? "أَوَّل دِراسات الحالة قَريبًا" : "First case studies coming soon"}
            </h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto mb-5">
              {isRtl
                ? "نَجمَع حاليًّا قِصَصًا مِن مُنَظَّمات شَريكة. تُريد أَن تَكون أَوَّل قِصّة؟ سَجِّل مُنَظَّمَتَك."
                : "We're currently gathering stories from partner organizations. Want yours to be the first? Register your organization."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button asChild>
                <Link href="/signup/org">
                  <Building2 className="h-4 w-4 me-1" aria-hidden />
                  {isRtl ? "تَسجيل مُنَظَّمة" : "Register organization"}
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/orgs">
                  {isRtl ? "تَصَفُّح المُنَظَّمات" : "Browse organizations"}
                  <ArrowRight className={`h-3.5 w-3.5 ms-1 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                </Link>
              </Button>
            </div>
          </div>

          <section className="mt-10 grid gap-4 sm:grid-cols-3">
            <PreviewCard
              title={isRtl ? "أَثَر مَوثوق" : "Verified impact"}
              text={isRtl ? "كُلّ رَقم في الدِّراسة قابِل لِلتَّحَقُّق عَبر السِّجِلّ." : "Every number in the study is verifiable via the ledger."}
            />
            <PreviewCard
              title={isRtl ? "صَوت المُستَفيد" : "Beneficiary voice"}
              text={isRtl ? "نُشارِك مَعلومات بِإِذن صَريح، مَع حِماية الخُصوصيّة." : "We share with explicit consent and privacy protections."}
            />
            <PreviewCard
              title={isRtl ? "إِعادة الإِنتاج" : "Reproducibility"}
              text={isRtl ? "كُلّ دِراسة تُوَفِّر مَنهَجيّة قابِلة لِلتَّكرار." : "Each study includes a methodology another team can reproduce."}
            />
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function PreviewCard({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border bg-card p-5">
      <h3 className="text-sm font-semibold text-foreground mb-1">{title}</h3>
      <p className="text-xs text-muted-foreground leading-relaxed">{text}</p>
    </div>
  );
}
