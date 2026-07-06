import React, { useState } from "react";
import { Link } from "wouter";
import RahmaMark from "@/components/brand/RahmaMark";
import { useLanguage } from "@/lib/i18n";
import { ShieldCheck, Lock, Code2, CheckCircle2 } from "lucide-react";

/** Newsletter signup → opens the user's mail client (mailto). No backend. */
function FooterNewsletter() {
  const { language } = useLanguage();
  const isAr = language === "ar";
  const [email, setEmail] = useState("");
  const [opened, setOpened] = useState(false);

  function handle(e: React.FormEvent) {
    e.preventDefault();
    const sub = encodeURIComponent(isAr ? "اشتراك في النشرة — بنّاؤو فلسطين" : "Newsletter signup — BuildersPalestine");
    const body = encodeURIComponent(`${isAr ? "طلب اشتراك في النشرة الإخبارية" : "Newsletter subscription request"}\n${isAr ? "البريد" : "Email"}: ${email}`);
    window.location.href = `mailto:hello@builderspalestine.com?subject=${sub}&body=${body}`;
    setOpened(true);
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center" dir={isAr ? "rtl" : "ltr"}>
      <div className="flex-1">
        <p className="text-sm font-semibold text-foreground">{isAr ? "ابقَ على تواصل" : "Stay in the loop"}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{isAr ? "نشرة شهرية: أثرٌ موثَّق، لا ضجيج." : "A monthly note: verified impact, no noise."}</p>
      </div>
      {opened ? (
        <p className="inline-flex items-center gap-1.5 text-xs text-primary">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> {isAr ? "تم — افتح بريدك وأكمِل الاشتراك" : "Done — open your email to complete signup"}
        </p>
      ) : (
        <form onSubmit={handle} className="flex w-full gap-2 sm:w-auto">
          <input
            type="email"
            required
            placeholder={isAr ? "بريدك الإلكتروني" : "Your email"}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label={isAr ? "بريدك الإلكتروني للنشرة" : "Your email for the newsletter"}
            className="flex-1 rounded-lg border border-border bg-background/60 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 sm:w-56"
          />
          <button type="submit" className="whitespace-nowrap rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
            {isAr ? "اشترك" : "Subscribe"}
          </button>
        </form>
      )}
    </div>
  );
}

/* ─── Social links ────────────────────────────────────────────────────── */
const SOCIAL = [
  {
    href: "https://github.com",
    label: { en: "GitHub", ar: "GitHub" },
    path: "M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22",
  },
  {
    href: "https://x.com",
    label: { en: "X / Twitter", ar: "تويتر" },
    path: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z",
  },
  {
    href: "https://linkedin.com",
    label: { en: "LinkedIn", ar: "لينكدإن" },
    path: "M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2z M4 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  },
];

/* ─── Footer ──────────────────────────────────────────────────────────── */
export default function Footer() {
  const { t, language } = useLanguage();
  const isAr = language === "ar";

  const groups = [
    {
      title: isAr ? "للنّاس" : "For people",
      links: [
        { label: t("footer.link.request_aid"), href: "/request-aid" },
        { label: isAr ? "كل خِدماتنا" : "All our services", href: "/offerings" },
        { label: isAr ? "الوظائف" : "Careers", href: "/careers" },
        { label: isAr ? "تواصل معنا" : "Contact us", href: "/contact" },
        { label: isAr ? "تَتَبَّع طَلَبًا" : "Track a request", href: "/track" },
        { label: t("footer.link.volunteer"), href: "/volunteer" },
        { label: isAr ? "خِدمات حَيّة بِالقُرب مِنّي" : "Live services near me", href: "/live-services" },
        { label: isAr ? "الواقع في غَزّة" : "Reality in Gaza", href: "/gaza-reality" },
        { label: isAr ? "خُصوصيّة بَياناتُك" : "Your data privacy", href: "/privacy" },
      ],
    },
    {
      title: isAr ? "للمُنَظَّمات والشُّرَكاء" : "For organisations & partners",
      links: [
        { label: isAr ? "الشُّرَكاء والشبكة" : "Partners & network", href: "/partners" },
        { label: t("footer.link.ngos"), href: "/partner" },
        { label: t("footer.link.un"), href: "/partner" },
        { label: t("footer.link.governments"), href: "/partner" },
        { label: isAr ? "لَوحات التَّحَكُّم" : "Dashboards", href: "/login" },
        { label: t("navbar.os.coordination"), href: "/partner" },
        { label: t("footer.link.operating_model"), href: "/protocol" },
      ],
    },
    {
      title: isAr ? "للجِهات المُمَوِّلة" : "For funders",
      links: [
        { label: isAr ? "مشاريعنا" : "Our projects", href: "/projects" },
        { label: isAr ? "الأثر الموثَّق" : "Verified impact", href: "/impact" },
        { label: isAr ? "لماذا بنّاؤو فلسطين؟" : "Why BuildersPalestine?", href: "/compare" },
        { label: isAr ? "إلى أَين يَذهَب تَبَرُّعُك" : "Where your money goes", href: "/transparency" },
        { label: t("footer.link.donors"), href: "/partner" },
        { label: isAr ? "خَريطة القَرار" : "Decision Map", href: "/decision-map" },
        { label: isAr ? "تَقرير الوَضع الحَيّ" : "Live situation report", href: "/sitrep" },
        { label: t("footer.link.impact"), href: "/sitrep" },
        { label: isAr ? "مَوجَز اليَوم" : "Daily brief", href: "/daily-brief" },
        { label: isAr ? "كَفالة عائِلة" : "Sponsor a family", href: "/sponsor-a-family" },
      ],
    },
    {
      title: isAr ? "للمُراجِعين والباحِثين" : "For oversight & researchers",
      links: [
        { label: isAr ? "غُرفة الثِّقة" : "Trust Room", href: "/trust-room" },
        { label: isAr ? "الأَمان والامتِثال" : "Security & Compliance", href: "/security" },
        { label: isAr ? "خَريطة النِظام" : "System map", href: "/system" },
        { label: t("footer.link.origin"), href: "/about" },
        { label: t("navbar.os.trust"), href: "/trust" },
        { label: t("footer.link.admin"), href: "/login" },
      ],
    },
  ];

  return (
    <footer className="border-t border-border bg-background">
      {/* CTA banner — honest, warm; complement-not-compete */}
      <div className="border-b border-border bg-gradient-to-r from-primary/[0.05] via-primary/[0.10] to-primary/[0.05]">
        <div className="container mx-auto max-w-5xl px-5 lg:px-8 py-14 flex flex-col md:flex-row items-center justify-between gap-7 text-center md:text-start">
          <div>
            <h3 className="font-display text-2xl sm:text-3xl font-semibold text-foreground text-balance">
              {isAr ? "هل تريد أن تُحدث فرقاً موثّقاً؟" : "Want to make a difference you can verify?"}
            </h3>
            <p className="mt-2 text-muted-foreground text-pretty max-w-xl">
              {isAr
                ? "بنّاؤو فلسطين — طبقةُ ثقةٍ رقمية فوق العمل الإنساني في غزة: كل أثرٍ على سجلٍّ يمكن تدقيقه."
                : "BuildersPalestine — a digital trust layer over humanitarian work in Gaza: every outcome on a ledger you can audit."}
            </p>
          </div>
          <div className="flex gap-3 shrink-0">
            <Link
              href="/contact"
              className="inline-flex items-center justify-center rounded-full bg-primary px-6 h-11 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {isAr ? "تواصل معنا" : "Contact us"}
            </Link>
            <Link
              href="/compare"
              className="inline-flex items-center justify-center rounded-full border border-border px-6 h-11 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              {isAr ? "عرض المقارنة" : "See the comparison"}
            </Link>
          </div>
        </div>
      </div>

      {/* Newsletter (mailto) */}
      <div className="border-b border-border/40 py-8">
        <div className="container mx-auto max-w-7xl px-5 lg:px-8">
          <FooterNewsletter />
        </div>
      </div>

      {/* Main footer grid */}
      <div className="container mx-auto max-w-7xl px-5 lg:px-8 pt-20 pb-12">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-10 lg:gap-8">
          {/* Brand column */}
          <div className="col-span-2 lg:col-span-2">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <RahmaMark className="h-7 w-7 text-primary" />
              <span className="flex flex-col leading-none gap-0.5">
                <span className="font-display text-lg font-bold text-foreground tracking-[-0.01em]">
                  BuildersPalestine
                </span>
                <span className="font-display text-[11px] font-medium text-muted-foreground tracking-tight">
                  بنّاؤو فلسطين
                </span>
              </span>
            </Link>
            <p className="mt-5 text-sm text-muted-foreground leading-relaxed max-w-xs">
              {t("footer.brand_desc")}
            </p>

            {/* Trust badges */}
            <div className="mt-6 flex flex-wrap gap-2">
              {[
                { label: "WCAG 2.1 AA", Icon: ShieldCheck },
                { label: isAr ? "بيانات مشفّرة" : "E2E Encrypted", Icon: Lock },
                { label: isAr ? "مفتوح المصدر" : "Open source", Icon: Code2 },
              ].map((b) => (
                <span
                  key={b.label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
                >
                  <b.Icon className="h-3 w-3 text-primary" aria-hidden />
                  {b.label}
                </span>
              ))}
            </div>

            {/* Social links */}
            <div className="mt-6 flex items-center gap-3">
              {SOCIAL.map((s) => (
                <a
                  key={s.href}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.label[isAr ? "ar" : "en"]}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border/60 bg-muted/30 text-muted-foreground transition-all hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                    aria-hidden
                    dangerouslySetInnerHTML={{ __html: `<path d="${s.path}" />` }}
                  />
                </a>
              ))}
            </div>
          </div>

          {/* Link columns */}
          {groups.map((group) => (
            <div key={group.title}>
              <h4 className="text-xs font-semibold text-foreground uppercase tracking-[0.16em] mb-4">
                {group.title}
              </h4>
              <ul className="space-y-3">
                {group.links.map((link) => (
                  <li key={`${group.title}::${link.label}::${link.href}`}>
                    <Link
                      href={link.href}
                      className="text-[13.5px] text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Divider */}
        <div className="mt-16 border-t border-border" />

        {/* Bottom bar */}
        <div className="mt-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
          <div className="flex flex-col gap-1.5">
            <p className="text-xs text-muted-foreground">{t("footer.copyright")}</p>
            <p className="text-[11px] text-muted-foreground/60">
              {isAr
                ? "مبادرة مفتوحة المصدر — غير تجارية — محكومة بمبادئ الكرامة الإنسانية."
                : "Open-source initiative — non-commercial — governed by human dignity principles."}
            </p>
          </div>

          {/* Status indicators */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11.5px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              {t("footer.status.operational")}
            </span>
            <span className="h-3 w-px bg-border/60" aria-hidden />
            <span>{t("footer.status.regions")}</span>
            <span className="h-3 w-px bg-border/60" aria-hidden />
            <span>{t("footer.status.encryption")}</span>
            <span className="h-3 w-px bg-border/60" aria-hidden />
            <span>{t("footer.status.wcag")}</span>
            <span className="h-3 w-px bg-border/60" aria-hidden />
            <span className="font-semibold text-foreground/70">{t("footer.status.no_resale")}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
