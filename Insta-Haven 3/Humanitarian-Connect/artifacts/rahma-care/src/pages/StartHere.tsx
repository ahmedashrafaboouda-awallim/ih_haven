import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { CinematicHero } from "@/components/ui/cinematic-hero";
import { useLanguage } from "@/lib/i18n";
import {
  HeartHandshake, Search, FileText, HandHeart, ShieldCheck,
  Building2, Network, Compass, ArrowLeft, ArrowRight, HandCoins,
} from "lucide-react";

// ---------------------------------------------------------------------------
// "Start here" — the journey spine. Four audiences used to land on one hero and a
// ~50-link menu with no per-persona path. This gives each of the three core
// journeys an end-to-end, numbered route: need help · give · organization.
// Seeds the IA taxonomy the shell / palette / directory reuse.
// ---------------------------------------------------------------------------

type Step = { to: string; label: string };
type Lane = {
  key: string;
  Icon: typeof Search;
  eyebrow: string;
  title: string;
  blurb: string;
  steps: Step[];
  cta: { to: string; label: string };
};

export default function StartHere() {
  const { isRtl } = useLanguage();
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  const lanes: Lane[] = [
    {
      key: "help",
      Icon: HeartHandshake,
      eyebrow: isRtl ? "أحتاج مساعدة" : "I need help",
      title: isRtl ? "اطلب، تابِع، تحكّم" : "Request, follow, control",
      blurb: isRtl
        ? "بلا حساب ولا تسجيل دخول. رمزٌ واحد يربطك بكل تحديث."
        : "No account, no login. One code connects you to every update.",
      steps: [
        { to: "/request-aid", label: isRtl ? "١ — اطلب المساعدة (أو اضغط صورة في «مساعدة»)" : "1 — Request aid (or tap a picture in Help)" },
        { to: "/track", label: isRtl ? "٢ — تابِع حالتك بالرمز" : "2 — Follow your case by its code" },
        { to: "/me", label: isRtl ? "٣ — افتح «أشيائي»: حالاتك وهويّتك وموافقتك" : "3 — Open “My things”: cases, identity, consent" },
      ],
      cta: { to: "/request-aid", label: isRtl ? "ابدأ طلب المساعدة" : "Start a request" },
    },
    {
      key: "give",
      Icon: HandHeart,
      eyebrow: isRtl ? "أريد أن أتبرّع" : "I want to give",
      title: isRtl ? "تبرّع، وشاهد الأثر، وتحقّق" : "Give, see the impact, verify",
      blurb: isRtl
        ? "كل تبرّع يُربط بحالة ونتيجة موثّقة على سجلٍّ لا يُحذف."
        : "Every gift links to a case and a verified outcome on a ledger that cannot be erased.",
      steps: [
        { to: "/support", label: isRtl ? "١ — تبرّع وادعم الاستجابة" : "1 — Donate & support the response" },
        { to: "/your-impact", label: isRtl ? "٢ — تتبّع أثر تبرّعك بالرمز" : "2 — Track your gift’s impact by its reference" },
        { to: "/ledger", label: isRtl ? "٣ — تحقّق على السجلّ العام" : "3 — Verify it on the public ledger" },
      ],
      cta: { to: "/support", label: isRtl ? "تبرّع الآن" : "Give now" },
    },
    {
      key: "org",
      Icon: Building2,
      eyebrow: isRtl ? "نحن منظمة" : "We're an organization",
      title: isRtl ? "سجّل، انضمّ، اكسب الثقة" : "Register, join, earn trust",
      blurb: isRtl
        ? "انضمّ إلى شبكة موثّقة تعمل على بنية تحتية سيادية مفتوحة."
        : "Join a verified network running on open, sovereign infrastructure.",
      steps: [
        { to: "/signup/org", label: isRtl ? "١ — سجّل منظمتك" : "1 — Register your organization" },
        { to: "/orgs", label: isRtl ? "٢ — استكشف المؤسسات والاتحادات" : "2 — Explore organizations & federations" },
        { to: "/trust-room", label: isRtl ? "٣ — راجع غرفة الثقة والتدقيق" : "3 — Review the Trust Room & audits" },
      ],
      cta: { to: "/for-partners", label: isRtl ? "خدماتنا للشركاء" : "For partners" },
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <CinematicHero
          testId="start-here-hero"
          eyebrow={isRtl ? "من أين أبدأ" : "Start here"}
          eyebrowIcon={Compass}
          title={isRtl ? "ثلاثة طرق. مسارٌ واضح لكلٍّ منها." : "Three ways in. A clear path for each."}
          subtitle={isRtl
            ? "سواء كنت تطلب المساعدة، أو تتبرّع، أو تمثّل منظمة — هذه خطواتك من البداية إلى النهاية."
            : "Whether you need help, want to give, or represent an organization — here is your path, end to end."}
        />

        <section className="mx-auto max-w-6xl px-5 sm:px-8 py-12">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {lanes.map((lane, i) => (
              <div
                key={lane.key}
                className={`flex flex-col rounded-2xl border border-border bg-card p-6 elevation-1 transition hover:elevation-3 rc-fade-up rc-stagger-${i + 1}`}
                data-testid={`start-lane-${lane.key}`}
              >
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <lane.Icon className="h-6 w-6" aria-hidden />
                </span>
                <div className="mt-4 eyebrow-wide text-primary/80">{lane.eyebrow}</div>
                <h2 className="mt-2 text-display-3 text-foreground">{lane.title}</h2>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{lane.blurb}</p>
                <ol className="mt-5 space-y-2.5 flex-1">
                  {lane.steps.map((s) => (
                    <li key={s.to}>
                      <Link
                        href={s.to}
                        className="group flex items-center gap-2 rounded-lg border border-transparent px-2 py-2 -mx-2 text-sm text-foreground transition hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <span className="flex-1 leading-snug">{s.label}</span>
                        <Arrow className="h-3.5 w-3.5 text-muted-foreground/60 transition group-hover:text-primary" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ol>
                <Button asChild className="mt-6 w-full">
                  <Link href={lane.cta.to}>
                    {lane.cta.label}
                    <Arrow className={isRtl ? "mr-2 h-4 w-4" : "ml-2 h-4 w-4"} aria-hidden />
                  </Link>
                </Button>
              </div>
            ))}
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm text-muted-foreground">
            <Link href="/help" className="inline-flex items-center gap-1.5 font-medium hover:text-foreground hover:underline underline-offset-4">
              <FileText className="h-4 w-4" aria-hidden />{isRtl ? "مركز المساعدة" : "Help center"}
            </Link>
            <Link href="/track" className="inline-flex items-center gap-1.5 font-medium hover:text-foreground hover:underline underline-offset-4">
              <Search className="h-4 w-4" aria-hidden />{isRtl ? "تتبّع بالرمز" : "Track by code"}
            </Link>
            <Link href="/transparency" className="inline-flex items-center gap-1.5 font-medium hover:text-foreground hover:underline underline-offset-4">
              <HandCoins className="h-4 w-4" aria-hidden />{isRtl ? "إلى أين يذهب تبرّعك" : "Where your money goes"}
            </Link>
            <Link href="/system-map" className="inline-flex items-center gap-1.5 font-medium hover:text-foreground hover:underline underline-offset-4">
              <Network className="h-4 w-4" aria-hidden />{isRtl ? "كل الأقسام" : "All sections"}
            </Link>
            <Link href="/trust-hub" className="inline-flex items-center gap-1.5 font-medium hover:text-foreground hover:underline underline-offset-4">
              <ShieldCheck className="h-4 w-4" aria-hidden />{isRtl ? "وعودنا" : "Our promises"}
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
