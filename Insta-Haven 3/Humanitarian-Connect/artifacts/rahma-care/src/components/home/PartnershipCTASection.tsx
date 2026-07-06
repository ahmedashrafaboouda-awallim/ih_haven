import React, { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { Link } from "wouter";
import { ArrowRight, ArrowLeft, Mail, Globe, Users, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";

/* ─── Partnership tiers ───────────────────────────────────────────────── */
interface Tier {
  icon: React.FC<{ className?: string }>;
  label: { en: string; ar: string };
  desc: { en: string; ar: string };
  highlights: { en: string[]; ar: string[] };
  href: string;
  variant: "default" | "featured" | "outline";
}

const TIERS: Tier[] = [
  {
    icon: Globe,
    label: { en: "International NGOs", ar: "منظمات دولية غير حكومية" },
    desc: {
      en: "Connect your field operations through our interoperability layer and access shared case management.",
      ar: "وصِّل عملياتك الميدانية عبر طبقة التشغيل البيني لدينا وادخل إلى إدارة الحالات المشتركة.",
    },
    highlights: {
      en: ["API access", "Shared dashboards", "Multi-agency routing"],
      ar: ["وصول API", "لوحات مشتركة", "توجيه متعدد الجهات"],
    },
    href: "/partner",
    variant: "outline",
  },
  {
    icon: Users,
    label: { en: "UN Agencies & Governments", ar: "وكالات أممية وحكومات" },
    desc: {
      en: "Full protocol-level integration with audit access, custom data pipelines, and compliance reporting.",
      ar: "تكامل كامل على مستوى البروتوكول مع وصول للتدقيق وخطوط بيانات مخصصة وتقارير امتثال.",
    },
    highlights: {
      en: ["Protocol-level access", "Compliance reporting", "Dedicated support"],
      ar: ["وصول على مستوى البروتوكول", "تقارير الامتثال", "دعم مخصص"],
    },
    href: "/partner",
    variant: "featured",
  },
  {
    icon: Shield,
    label: { en: "Donor Organizations", ar: "المنظمات المانحة" },
    desc: {
      en: "Real-time impact tracking, full financial transparency, and traceable disbursement reporting.",
      ar: "تتبع الأثر في الوقت الفعلي وشفافية مالية كاملة وتقارير صرف قابلة للتتبع.",
    },
    highlights: {
      en: ["Impact dashboards", "Financial traceability", "Disbursement reports"],
      ar: ["لوحات الأثر", "إمكانية تتبع مالي", "تقارير الصرف"],
    },
    href: "/partner",
    variant: "outline",
  },
];

/* ─── Stats in the CTA banner ─────────────────────────────────────────── */
const STATS = [
  { value: "156+", label: { en: "Partner orgs", ar: "منظمة شريكة" } },
  { value: "47", label: { en: "Zones covered", ar: "منطقة مغطاة" } },
  { value: "24/7", label: { en: "Support uptime", ar: "دعم متواصل" } },
  { value: "100%", label: { en: "Open audit", ar: "تدقيق مفتوح" } },
];

/* ─── Section ─────────────────────────────────────────────────────────── */
export default function PartnershipCTASection() {
  const { isRtl } = useLanguage();
  const lang: "en" | "ar" = isRtl ? "ar" : "en";
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const COPY = {
    en: {
      eyebrow: "Strategic partnerships",
      title: "Join the global humanitarian network.",
      subtitle:
        "BuildersPalestine is open to formal partnerships with organisations that share our commitment to transparent, dignified, and effective aid. Whether you're an NGO, UN agency, government body, or donor — there is a seat at the table.",
      tiersLabel: "Partnership tracks",
      newsletterTitle: "Stay informed",
      newsletterSubtitle:
        "Receive platform updates, field reports, and partnership opportunities. No marketing. Ever.",
      placeholder: "Your organizational email",
      cta: "Request partnership",
      ctaSecondary: "View our protocol",
      newsletterCta: "Subscribe",
      successMsg: "You're on the list. We'll be in touch.",
      partnerCta: "Apply as a partner",
    },
    ar: {
      eyebrow: "الشراكات الاستراتيجية",
      title: "انضم إلى الشبكة الإنسانية العالمية.",
      subtitle:
        "بنّاؤو فلسطين منفتحة على الشراكات الرسمية مع المنظمات التي تشاركنا التزامنا بمساعدة شفافة وكريمة وفعّالة. سواء كنت منظمة غير حكومية أو وكالة أممية أو جهة حكومية أو مانحًا — يوجد مقعد لك على الطاولة.",
      tiersLabel: "مسارات الشراكة",
      newsletterTitle: "ابق على اطلاع",
      newsletterSubtitle:
        "تلقَّ تحديثات المنصة والتقارير الميدانية وفرص الشراكة. لا تسويق. أبدًا.",
      placeholder: "بريد منظمتك الإلكتروني",
      cta: "طلب شراكة",
      ctaSecondary: "اطلع على بروتوكولنا",
      newsletterCta: "اشترك",
      successMsg: "أنت في القائمة. سنتواصل معك.",
      partnerCta: "تقدم كشريك",
    },
  };
  const c = COPY[lang];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    // Simulate async submission
    setTimeout(() => {
      setLoading(false);
      setSubmitted(true);
    }, 1200);
  };

  return (
    <section
      id="partnership-cta"
      className="py-14 lg:py-20 px-5 lg:px-8 border-b border-border"
      aria-labelledby="partnership-title"
    >
      <div className="container mx-auto max-w-7xl">
        {/* Header */}
        <div className="max-w-3xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-1 w-8 rounded-full bg-primary" />
            <span className="font-mono text-xs tracking-widest text-primary uppercase">
              {c.eyebrow}
            </span>
          </div>
          <h2
            id="partnership-title"
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground text-balance leading-tight"
          >
            {c.title}
          </h2>
          <p className="mt-4 text-base lg:text-lg text-muted-foreground leading-relaxed text-pretty">
            {c.subtitle}
          </p>
        </div>

        {/* Partnership tiers grid */}
        <div className="mt-14">
          <h3 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground mb-6">
            {c.tiersLabel}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {TIERS.map((tier) => {
              const Icon = tier.icon;
              const isFeatured = tier.variant === "featured";
              return (
                <div
                  key={tier.label.en}
                  className={`relative rounded-2xl border p-7 flex flex-col transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl ${
                    isFeatured
                      ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                      : "border-border/70 bg-card hover:border-primary/40"
                  }`}
                >
                  {isFeatured && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="inline-flex items-center rounded-full bg-background border border-primary px-3 py-1 text-xs font-bold text-primary">
                        {isRtl ? "الأكثر شيوعًا" : "Most popular"}
                      </span>
                    </div>
                  )}
                  <div
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border mb-5 ${
                      isFeatured
                        ? "border-primary-foreground/30 bg-primary-foreground/10"
                        : "border-primary/20 bg-primary/5 text-primary"
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden />
                  </div>
                  <h3
                    className={`font-display text-lg font-bold mb-2 ${
                      isFeatured ? "text-primary-foreground" : "text-foreground"
                    }`}
                  >
                    {tier.label[lang]}
                  </h3>
                  <p
                    className={`text-sm leading-relaxed mb-5 flex-1 ${
                      isFeatured ? "text-primary-foreground/85" : "text-muted-foreground"
                    }`}
                  >
                    {tier.desc[lang]}
                  </p>
                  <ul className="space-y-2 mb-6">
                    {tier.highlights[lang].map((h) => (
                      <li key={h} className="flex items-center gap-2 text-sm">
                        <span
                          className={`h-1.5 w-1.5 rounded-full flex-shrink-0 ${
                            isFeatured ? "bg-primary-foreground/60" : "bg-primary"
                          }`}
                        />
                        <span
                          className={
                            isFeatured ? "text-primary-foreground/90" : "text-foreground/80"
                          }
                        >
                          {h}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={tier.href}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl h-11 px-5 text-sm font-semibold transition-all ${
                      isFeatured
                        ? "bg-background text-foreground hover:bg-background/90"
                        : "border border-primary/40 bg-primary/5 text-primary hover:bg-primary/10"
                    }`}
                  >
                    {c.partnerCta}
                    <ArrowIcon className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>

        {/* Stats + Newsletter row */}
        <div className="mt-16 grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Stats */}
          <div className="rounded-2xl border border-border/70 bg-muted/30 p-8 flex flex-col justify-between">
            <div className="grid grid-cols-2 gap-6">
              {STATS.map((s) => (
                <div key={s.label.en}>
                  <div
                    className="font-display text-4xl font-bold text-primary tabular-nums"
                    dir="ltr"
                  >
                    {s.value}
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">{s.label[lang]}</div>
                </div>
              ))}
            </div>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Button asChild size="lg" className="h-11 px-6 font-semibold">
                <Link href="/partner">
                  {c.cta}
                  <ArrowIcon className="h-4 w-4 ml-1.5" aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-6">
                <Link href="/protocol">{c.ctaSecondary}</Link>
              </Button>
            </div>
          </div>

          {/* Newsletter */}
          <div className="rounded-2xl border border-border/70 bg-card p-8 flex flex-col justify-between">
            <div>
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary mb-5">
                <Mail className="h-5 w-5" aria-hidden />
              </div>
              <h3 className="font-display text-xl font-bold text-foreground mb-2">
                {c.newsletterTitle}
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                {c.newsletterSubtitle}
              </p>
            </div>

            {submitted ? (
              <div className="flex items-center gap-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-5 py-4">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
                <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  {c.successMsg}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate>
                <div className="flex flex-col sm:flex-row gap-2">
                  <label htmlFor="partner-email" className="sr-only">
                    {c.placeholder}
                  </label>
                  <input
                    id="partner-email"
                    ref={inputRef}
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={c.placeholder}
                    className="flex-1 h-11 rounded-xl border border-border bg-background px-4 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/40"
                    dir={isRtl ? "rtl" : "ltr"}
                  />
                  <Button
                    type="submit"
                    size="default"
                    className="h-11 px-6 font-semibold whitespace-nowrap"
                    disabled={loading}
                  >
                    {loading ? (
                      <span className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    ) : (
                      c.newsletterCta
                    )}
                  </Button>
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground/60">
                  {isRtl
                    ? "لن نشارك عنوانك أبدًا. إلغاء الاشتراك في أي وقت."
                    : "We will never share your address. Unsubscribe anytime."}
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
