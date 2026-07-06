import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Sparkles, Heart, ArrowRight, Check } from "lucide-react";

const DONOR_TIERS = [
  {
    key: "donor_t1",
    priceUsd: 5,
    nameAr: "صَديق",
    nameEn: "Friend",
    benefitsAr: ["شارة صَديق عَلَنيّة", "نَشرة شَهريّة", "وُصول إِلى دِراسات الحالة"],
    benefitsEn: ["Public Friend badge", "Monthly newsletter", "Access to case studies"],
  },
  {
    key: "donor_t2",
    priceUsd: 25,
    nameAr: "حامي",
    nameEn: "Patron",
    benefitsAr: ["كُلّ مَزايا «صَديق»", "تَصويت في اِستِطلاعات سَنَويّة", "اِسمُك في الكَريديت"],
    benefitsEn: ["All Friend benefits", "Annual poll voting", "Name in credits"],
  },
  {
    key: "donor_t3",
    priceUsd: 100,
    nameAr: "راعٍ",
    nameEn: "Sponsor",
    benefitsAr: ["كُلّ مَزايا «حامي»", "اِجتِماع رُبع سَنَويّ مَع الفَريق", "تَقرير أَثَر فَرديّ"],
    benefitsEn: ["All Patron benefits", "Quarterly team call", "Personal impact report"],
    highlight: true,
  },
  {
    key: "donor_t4",
    priceUsd: 500,
    nameAr: "ضامِن",
    nameEn: "Guarantor",
    benefitsAr: ["كُلّ مَزايا «راعٍ»", "حَقّ تَوجيه نِصف التَّبَرُّع لِبَرنامَج مُحَدَّد", "اِسم عَلى صَفحة عامّة"],
    benefitsEn: ["All Sponsor benefits", "Direct half your gift to a chosen program", "Name on a public page"],
  },
  {
    key: "donor_t5",
    priceUsd: 2000,
    nameAr: "أَمين",
    nameEn: "Trustee",
    benefitsAr: ["كُلّ مَزايا «ضامِن»", "مَقعَد مُراقِب في المَجلِس الإِنسانيّ", "تَدقيق سَنَويّ مَفتوح"],
    benefitsEn: ["All Guarantor benefits", "Observer seat on the Council", "Open annual audit"],
  },
];

export default function DonorSignup() {
  const { isRtl } = useLanguage();
  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "اِشتِراك المانِحين" : "Donor subscriptions"}
          </span>
          <h1 className="mt-5 text-display-2 text-balance text-foreground max-w-3xl mx-auto">
            {isRtl
              ? "ادعَم البِنية، لا الحَدَث."
              : "Fund the infrastructure, not the headline."}
          </h1>
          <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {isRtl
              ? "تَبَرُّعُك الشَّهريّ يَدعَم المَنَصّة المَفتوحة الَّتي تَستَخدِمُها مِئات المُنَظَّمات. كُلّ دولار يَظهَر في السِّجِلّ العامّ."
              : "Your monthly gift supports the open platform that hundreds of organizations rely on. Every dollar appears in the public ledger."}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-12 sm:py-16">
        <div className="container mx-auto max-w-6xl">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {DONOR_TIERS.map((t) => (
              <article
                key={t.key}
                className={`relative flex flex-col rounded-2xl border bg-card p-6 transition-all hover:shadow-md ${
                  t.highlight ? "border-primary/40 shadow-md ring-1 ring-primary/20" : "hover:border-primary/30"
                }`}
                data-testid={`donor-tier-${t.key}`}
              >
                {t.highlight && (
                  <span className="absolute -top-3 start-6 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground">
                    {isRtl ? "الأَكثَر شُيوعًا" : "Most popular"}
                  </span>
                )}
                <Heart className="h-5 w-5 text-primary mb-2" aria-hidden />
                <h3 className="text-lg font-semibold text-foreground">{isRtl ? t.nameAr : t.nameEn}</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-2xl font-bold text-foreground">${t.priceUsd}</span>
                  <span className="text-xs text-muted-foreground">{isRtl ? "/شَهر" : "/mo"}</span>
                </div>
                <ul className="mt-5 space-y-2 text-sm text-foreground/90 flex-1">
                  {(isRtl ? t.benefitsAr : t.benefitsEn).map((b, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="h-4 w-4 mt-0.5 text-primary shrink-0" aria-hidden />
                      <span className="leading-relaxed">{b}</span>
                    </li>
                  ))}
                </ul>
                <Button disabled className="mt-5 w-full" variant={t.highlight ? "default" : "outline"}>
                  {isRtl ? "قَريبًا" : "Coming soon"}
                </Button>
              </article>
            ))}
          </div>

          <div className="mt-12 rounded-2xl border bg-gradient-to-br from-primary/5 to-transparent p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-foreground mb-1">
              {isRtl ? "مَتى يَفتَح؟" : "When does this open?"}
            </h2>
            <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed">
              {isRtl
                ? "اِشتِراكات المانِحين تَفتَح فَور إِكمال إِعداد مُعالَجة المَدفوعات (Stripe Connect) وَالاِمتِثال المالِيّ. حاليًّا، تَستَطيع مُتابَعَتَنا أَو دَعم المُنَظَّمات الشَّريكة مُباشَرَةً."
                : "Donor subscriptions open as soon as we complete payment processing setup (Stripe Connect) and financial compliance. For now, you can follow us or support partner organizations directly."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/orgs">
                  {isRtl ? "تَصَفُّح المُنَظَّمات" : "Browse organizations"}
                  <ArrowRight className={`h-3.5 w-3.5 ms-1 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/ledger">
                  {isRtl ? "اِفتَح السِّجِلّ" : "Open the ledger"}
                  <ArrowRight className={`h-3.5 w-3.5 ms-1 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
