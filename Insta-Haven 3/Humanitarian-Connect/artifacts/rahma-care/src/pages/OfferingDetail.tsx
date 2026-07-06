import { Link, useParams } from "wouter";
import {
  ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Sparkles, ExternalLink,
  ClipboardList, UserCheck, Truck, ScrollText, HeartHandshake, Users, Building2,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { OFFERINGS, OFFERING_CATEGORIES, type OfferingCategoryKey } from "@/data/offerings";
import { PROJECTS, type ProjectType } from "@/data/projects";

/** Which live projects prove a given offering category. */
const CATEGORY_TO_PROJECT_TYPES: Partial<Record<OfferingCategoryKey, ProjectType[]>> = {
  food: ["food"],
  wash: ["water"],
  health: ["health"],
  shelter: ["shelter", "rebuild"],
  infra: ["rebuild"],
};

const HOW_IT_WORKS = [
  { Icon: ClipboardList, ar: "الطلب", arD: "بالصوت أو النص — دون حساب، خلال 30 ثانية.", en: "Request", enD: "By voice or text — no account, in 30 seconds." },
  { Icon: UserCheck, ar: "المراجعة البشرية", arD: "يراجع كل طلبٍ إنسان، ويُختَم القرار بمصدره.", en: "Human review", enD: "A person reviews every request; the decision is sourced." },
  { Icon: Truck, ar: "التوجيه والتسليم", arD: "مستجيبٌ موثَّق يُنفّذ عبر الشبكة الميدانية.", en: "Route & deliver", enD: "A verified responder delivers via the field network." },
  { Icon: ScrollText, ar: "التوثيق على السجلّ", arD: "يُختَم الأثر على السجلّ العلني — قابلٌ للتحقّق.", en: "Logged on the ledger", enD: "Impact is sealed on the public ledger — verifiable." },
];

const TARGET_GROUPS = [
  { Icon: Users, ar: "العائلات النازحة", en: "Displaced families" },
  { Icon: HeartHandshake, ar: "الحالات الحرجة والأكثر هشاشة", en: "Critical & most vulnerable cases" },
  { Icon: Building2, ar: "المنظمات الشريكة الموثّقة", en: "Verified partner organizations" },
];

export default function OfferingDetail() {
  const { isRtl, dir } = useLanguage();
  const params = useParams();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const Back = dir === "rtl" ? ChevronRight : ChevronLeft;

  const offering = OFFERINGS.find((o) => o.slug === params.slug);
  if (!offering) {
    return (
      <div className="min-h-screen flex flex-col bg-background text-foreground">
        <Navbar />
        <main className="flex-1 grid place-items-center px-6 py-24 text-center">
          <div>
            <h1 className="text-display-2 text-foreground">{isRtl ? "الخدمة غير موجودة" : "Service not found"}</h1>
            <Button asChild className="mt-6"><Link href="/offerings">{isRtl ? "كل الخدمات" : "All services"}</Link></Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const cat = OFFERING_CATEGORIES.find((c) => c.key === offering.category)!;
  const Icon = offering.icon;
  const related = OFFERINGS.filter((o) => o.category === offering.category && o.slug !== offering.slug).slice(0, 3);
  const proofTypes = CATEGORY_TO_PROJECT_TYPES[offering.category] ?? [];
  const proofProjects = PROJECTS.filter((p) => proofTypes.includes(p.type)).slice(0, 3);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Breadcrumb + header */}
        <section className="border-b border-border/40 bg-gradient-to-b from-primary/[0.05] to-transparent">
          <div className="mx-auto max-w-4xl px-5 sm:px-8 pt-8 pb-12 sm:pt-10 sm:pb-16">
            <nav className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-label="Breadcrumb">
              <Link href="/" className="hover:text-foreground">{isRtl ? "الرئيسية" : "Home"}</Link>
              <Back className="h-3.5 w-3.5" aria-hidden />
              <Link href="/offerings" className="hover:text-foreground">{isRtl ? "خدماتنا" : "Services"}</Link>
              <Back className="h-3.5 w-3.5" aria-hidden />
              <span className="text-foreground">{isRtl ? offering.titleAr : offering.titleEn}</span>
            </nav>
            <div className="mt-6 flex items-start gap-4">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20"><Icon className="h-7 w-7" aria-hidden /></span>
              <div>
                <span className="text-xs font-semibold uppercase tracking-wide text-primary">{isRtl ? cat.titleAr : cat.titleEn}</span>
                <h1 className="mt-1 text-display-2 text-foreground text-balance">{isRtl ? offering.titleAr : offering.titleEn}</h1>
              </div>
            </div>
            <p className="mt-4 max-w-2xl text-base text-muted-foreground leading-relaxed text-pretty">{isRtl ? offering.shortAr : offering.shortEn}</p>
          </div>
        </section>

        {/* The digital edge */}
        <section className="py-10 sm:py-14 border-b border-border/40">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <div className="rounded-2xl border border-[hsl(44_96%_60%)]/30 bg-[hsl(44_96%_60%)]/[0.06] p-6 sm:p-7">
              <div className="flex items-center gap-2 text-[hsl(38_60%_42%)] dark:text-[hsl(44_96%_64%)]">
                <Sparkles className="h-4 w-4" aria-hidden />
                <span className="text-xs font-semibold uppercase tracking-wide">{isRtl ? "الميزة الرقمية — ما يميّزنا" : "The digital edge — what sets us apart"}</span>
              </div>
              <p className="mt-3 text-[15px] sm:text-base leading-relaxed text-foreground">{isRtl ? offering.edgeAr : offering.edgeEn}</p>
              {offering.systemHref && (
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <Link href={offering.systemHref}>{isRtl ? "افتح النظام المرتبط" : "Open the linked system"}<ExternalLink className="ms-1.5 h-3.5 w-3.5" aria-hidden /></Link>
                </Button>
              )}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="py-10 sm:py-14 border-b border-border/40">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <h2 className="text-display-3 text-foreground text-balance">{isRtl ? "كيف تعمل" : "How it works"}</h2>
            <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {HOW_IT_WORKS.map((s, i) => (
                <div key={i} className="flex items-start gap-3 rounded-2xl border border-border/60 bg-card p-5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><s.Icon className="h-5 w-5" aria-hidden /></span>
                  <div>
                    <span className="font-mono text-xs font-semibold text-primary/60">0{i + 1}</span>
                    <h3 className="font-display text-base font-semibold text-foreground">{isRtl ? s.ar : s.en}</h3>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{isRtl ? s.arD : s.enD}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Who benefits */}
        <section className="py-10 sm:py-14 border-b border-border/40 bg-muted/20">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <h2 className="text-display-3 text-foreground text-balance">{isRtl ? "من يستفيد" : "Who benefits"}</h2>
            <div className="mt-6 flex flex-wrap gap-3">
              {TARGET_GROUPS.map((g) => (
                <span key={g.en} className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card px-4 py-2 text-sm text-foreground">
                  <g.Icon className="h-4 w-4 text-primary" aria-hidden />{isRtl ? g.ar : g.en}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Related services */}
        {related.length > 0 && (
          <section className="py-10 sm:py-14 border-b border-border/40">
            <div className="mx-auto max-w-4xl px-5 sm:px-8">
              <h2 className="text-display-3 text-foreground text-balance">{isRtl ? "خدماتٌ ذات صلة" : "Related services"}</h2>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
                {related.map((r) => {
                  const RIcon = r.icon;
                  return (
                    <Link key={r.slug} href={`/offerings/${r.slug}`} className="group flex flex-col rounded-2xl border border-border/60 bg-card p-5 hover:border-primary/30 hover:-translate-y-0.5 transition-all">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><RIcon className="h-5 w-5" aria-hidden /></span>
                      <h3 className="mt-3 font-display text-[15px] font-semibold text-foreground">{isRtl ? r.titleAr : r.titleEn}</h3>
                      <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary">{isRtl ? "التفاصيل" : "Details"}<Arrow className="h-3.5 w-3.5" aria-hidden /></span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Projects that prove this offering (offer → proof) */}
        {proofProjects.length > 0 && (
          <section className="py-10 sm:py-14 border-b border-border/40 bg-muted/20" data-testid="offering-proof-projects">
            <div className="mx-auto max-w-4xl px-5 sm:px-8">
              <h2 className="text-display-3 text-foreground text-balance">{isRtl ? "مشاريع تُثبت هذا — لا وعود" : "Projects that prove this — not promises"}</h2>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
                {proofProjects.map((pr) => {
                  const PIcon = pr.icon;
                  return (
                    <Link key={pr.slug} href={`/projects/${pr.slug}`} className="group flex flex-col rounded-2xl border border-border/60 bg-card p-5 hover:border-primary/30 hover:-translate-y-0.5 transition-all">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><PIcon className="h-5 w-5" aria-hidden /></span>
                      <h3 className="mt-3 font-display text-[15px] font-semibold text-foreground">{isRtl ? pr.titleAr : pr.titleEn}</h3>
                      <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary">{isRtl ? "افتح المشروع" : "Open project"}<Arrow className="h-3.5 w-3.5" aria-hidden /></span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* CTAs */}
        <section className="canvas-deep py-14 sm:py-16">
          <div className="mx-auto max-w-3xl px-5 sm:px-8 text-center">
            <h2 className="text-display-3 text-[hsl(40_30%_96%)] text-balance">{isRtl ? "جاهزون لخدمتك — بالدليل." : "Ready to serve you — with proof."}</h2>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg" className="h-12 px-7 text-base font-semibold bg-[hsl(40_30%_96%)] text-[hsl(196_46%_8%)] hover:bg-white">
                <Link href="/request-aid">{isRtl ? "اطلب هذه الخدمة الآن" : "Request this service now"}<Arrow className="ms-1.5 h-4 w-4" aria-hidden /></Link>
              </Button>
              <Link href="/for-partners" className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(40_25%_94%)]/75 underline-offset-4 hover:text-white hover:underline">{isRtl ? "كُن شريكاً في تقديمها" : "Become a partner in delivering it"}<Arrow className="h-4 w-4" aria-hidden /></Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
