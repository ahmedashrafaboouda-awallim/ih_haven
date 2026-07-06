import React, { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { useLanguage } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { Globe, Menu, Moon, Sun, X, ArrowUpRight, HeartHandshake, Search, Building2, Lock, Stethoscope, Bell, Activity, Truck, Home, HandHeart, Users, AlertTriangle, HeartPulse, MapPin, ShieldCheck, ShoppingBag, Network, Sparkles, Vote, Radar, Hammer, QrCode, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import RahmaMark from "@/components/brand/RahmaMark";
import AccessibilityCenter from "@/components/AccessibilityCenter";

interface NavLink {
  href: string;
  label: string;
  hash?: boolean;
  Icon?: React.ComponentType<{ className?: string }>;
}

export default function Navbar() {
  const { t, language, setLanguage, isRtl } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [location] = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  // While the mobile menu is open, mark <body> so global floating affordances
  // (voice FAB, PWA prompt — .rc-floating) hide instead of overlapping the menu.
  useEffect(() => {
    document.body.classList.toggle("rc-menu-open", open);
    return () => document.body.classList.remove("rc-menu-open");
  }, [open]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      const pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
      doc.style.setProperty("--rc-scroll", `${pct}%`);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const onHome = location === "/";

  // Full catalog, organized by AUDIENCE so the sheet menu reads as a clear map
  // instead of a 47-item wall. Every destination is still one click away.
  const navGroups: { title: string; links: NavLink[] }[] = [
    {
      title: isRtl ? "للمُحتاجين" : "Get help",
      links: [
        { href: "/request-aid", label: t("nav.request_aid"), Icon: HeartHandshake },
        { href: "/offerings", label: isRtl ? "كل خدماتنا" : "All our services", Icon: Sparkles },
        { href: "/track", label: t("nav.track"), Icon: Search },
        { href: "/services", label: t("nav.services"), Icon: Stethoscope },
        { href: "/medical-evacuation", label: isRtl ? "إخلاء طبّي" : "Medical Evac", Icon: HeartPulse },
        { href: "/medical-bridge", label: isRtl ? "الجِسر الطِّبّيّ" : "Medical Bridge", Icon: HeartPulse },
        { href: "/reunification", label: isRtl ? "لمّ الشمل" : "Reunification", Icon: Users },
        { href: "/family-bridge", label: isRtl ? "جِسر العائِلات" : "Family Bridge", Icon: HeartHandshake },
        { href: "/shelters", label: isRtl ? "المأوى" : "Shelter", Icon: Home },
        { href: "/needs", label: isRtl ? "احتياجات" : "Needs", Icon: HandHeart },
        { href: "/dawaee", label: isRtl ? "دوائي ومساعد الدواء" : "Dawa'ee Assistant", Icon: HeartPulse },
        { href: "/dawri", label: isRtl ? "دوري للطوابير" : "Dawri Queues", Icon: Users },
        { href: "/mental-health", label: isRtl ? "دعم نفسي" : "Wellbeing", Icon: HeartPulse },
        { href: "/vault", label: isRtl ? "خزنة الوثائق" : "Document Vault", Icon: Lock },
        { href: "/live-services", label: isRtl ? "خدمات حيّة" : "Live Services", Icon: Activity },
        { href: "/distributions", label: isRtl ? "قوافل الإغاثة" : "Aid Convoys", Icon: Truck },
      ],
    },
    {
      title: isRtl ? "ادعَم وتبرّع" : "Support & give",
      links: [
        { href: "/support", label: isRtl ? "ادعَم وتبرّع" : "Support & Give", Icon: Heart },
        { href: "/sponsor-a-family", label: isRtl ? "كَفالة عائلة" : "Sponsor a Family", Icon: HandHeart },
        { href: "/signup/donor", label: isRtl ? "اِشتِراك مانِح" : "Donor Subscription", Icon: HandHeart },
        { href: "/appeals", label: isRtl ? "مناشدات" : "Appeals", Icon: Bell },
        { href: "/marketplace", label: isRtl ? "سوق التَّعاوُن" : "Marketplace", Icon: ShoppingBag },
      ],
    },
    {
      title: isRtl ? "للمنظمات والشركاء" : "For organisations",
      links: [
        { href: "/rebuild", label: isRtl ? "نظام الإعمار" : "Rebuild OS", Icon: Hammer },
        { href: "/howeity", label: isRtl ? "هويتي والتزامن" : "Howeity Sync", Icon: ShieldCheck },
        { href: "/gov/dashboard", label: isRtl ? "البوابة الحكومية" : "Sovereign Gov Hub", Icon: Building2 },
        { href: "/for-partners", label: isRtl ? "خَدَماتنا لِلشُّرَكاء" : "For Partners", Icon: HeartHandshake },
        { href: "/partners", label: isRtl ? "الشُّرَكاء والشبكة" : "Partners & network", Icon: Network },
        { href: "/signup/org", label: isRtl ? "سَجِّل مُنَظَّمَتَك" : "Register Organization", Icon: Building2 },
        { href: "/orgs", label: isRtl ? "المُؤَسَّسات" : "Organizations", Icon: ShieldCheck },
        { href: "/federations", label: isRtl ? "الاِتِّحادات" : "Federations", Icon: Network },
        { href: "/council", label: isRtl ? "المَجلِس" : "Council", Icon: ShieldCheck },
        { href: "/council/proposals", label: isRtl ? "المُقتَرَحات" : "Proposals", Icon: Vote },
        { href: "/network", label: isRtl ? "الشَّبَكة الحَيّة" : "Live Network", Icon: Radar },
        { href: "/crisis-mode", label: isRtl ? "وَضع الأَزَمة" : "Crisis Mode", Icon: AlertTriangle },
        { href: "/dashboard/dawri-scanner", label: isRtl ? "ماسح الطوابير" : "Dawri Scanner", Icon: QrCode },
      ],
    },
    {
      title: isRtl ? "غزّة الآن" : "Gaza now",
      links: [
        { href: "/gaza-reality", label: isRtl ? "الواقع في غزة" : "Reality in Gaza", Icon: MapPin },
        { href: "/sitrep", label: isRtl ? "تقرير الوضع" : "Sit-Rep", Icon: Activity },
        { href: "/daily-brief", label: isRtl ? "يَوْميّات غزّة" : "Daily Brief" },
        { href: "/letters-to-gaza", label: isRtl ? "رَسائل إلى غَزّة" : "Letters to Gaza" },
        { href: "/voices-from-gaza", label: isRtl ? "أَصوات مِن غَزّة" : "Voices from Gaza" },
        { href: "/bridge-of-solidarity", label: isRtl ? "جِسر التَضامُن" : "Solidarity Bridge" },
        { href: "/martyrs", label: isRtl ? "الشهداء" : "Martyrs" },
        { href: "/eyewitness", label: isRtl ? "شاهِد عَيان مُوَثَّق" : "Verified Eyewitness" },
        { href: "/gaza", label: isRtl ? "أَطلَس غَزَّة" : "Gaza Atlas", Icon: MapPin },
      ],
    },
    {
      title: isRtl ? "عن المنصّة" : "About",
      links: [
        { href: "/about", label: isRtl ? "نبذة" : "About" },
        { href: "/projects", label: isRtl ? "مشاريعنا" : "Our projects", Icon: Sparkles },
        { href: "/impact", label: isRtl ? "الأثر الموثَّق" : "Impact", Icon: Activity },
        { href: "/compare", label: isRtl ? "لماذا بنّاؤو فلسطين؟" : "Why BuildersPalestine?", Icon: Sparkles },
        { href: "/careers", label: isRtl ? "الوظائف" : "Careers", Icon: Users },
        { href: "/contact", label: isRtl ? "تواصل معنا" : "Contact us", Icon: Bell },
        { href: "/trust-room", label: isRtl ? "غُرفة الثِّقة" : "Trust Room", Icon: ShieldCheck },
        { href: "/pricing", label: isRtl ? "الاِشتِراكات" : "Pricing" },
        { href: "/decision-map", label: isRtl ? "خَريطة القَرار" : "Decision Map", Icon: MapPin },
        { href: "/case-studies", label: isRtl ? "دِراسات حالة" : "Case Studies", Icon: Sparkles },
        { href: "/volunteer", label: isRtl ? "تطوّع" : "Volunteer", Icon: Users },
        { href: "/incidents", label: isRtl ? "بلاغات" : "Incidents", Icon: AlertTriangle },
        { href: "/inbox", label: isRtl ? "التحديثات" : "Updates", Icon: Bell },
      ],
    },
  ];

  // Curated desktop bar — at most 6 items so the row never wraps. Quick
  // primary actions (Request Aid, Track, Trust Room, Decision Map, Services,
  // Partner, Login) already live in the access bar above, so this row is
  // dedicated to "explore the situation" content. Everything else stays one
  // click away in the burger sheet (now visible on desktop too).
  const navLinks: NavLink[] = [
    { href: "/network", label: isRtl ? "الشَّبَكة" : "Network", Icon: Radar },
    { href: "/marketplace", label: isRtl ? "السّوق" : "Marketplace", Icon: ShoppingBag },
    { href: "/federations", label: isRtl ? "الاِتِّحادات" : "Federations", Icon: Network },
    { href: "/council/proposals", label: isRtl ? "المُقتَرَحات" : "Proposals", Icon: Vote },
    { href: "/orgs", label: isRtl ? "المُؤَسَّسات" : "Orgs", Icon: ShieldCheck },
    { href: "/signup/org", label: isRtl ? "سَجِّل" : "Register", Icon: Building2 },
  ];

  const toggleLang = () => setLanguage(language === "en" ? "ar" : "en");

  const accessLinks = [
    { href: "/request-aid", label: t("nav.request_aid"), Icon: HeartHandshake, tone: "primary" as const, testId: "access-request-aid" },
    { href: "/support", label: isRtl ? "ادعَم وتبرّع" : "Support & Give", Icon: Heart, tone: "primary" as const, testId: "access-support" },
    { href: "/offerings", label: isRtl ? "خدماتنا" : "What we offer", Icon: Sparkles, tone: "primary" as const, testId: "access-offerings" },
    { href: "/rebuild", label: isRtl ? "نظام الإعمار" : "Rebuild OS", Icon: Hammer, tone: "default" as const, testId: "access-rebuild" },
    { href: "/track", label: t("nav.track"), Icon: Search, tone: "default" as const, testId: "access-track" },
    { href: "/trust-room", label: isRtl ? "غُرفة الثِّقة" : "Trust Room", Icon: ShieldCheck, tone: "default" as const, testId: "access-trust-room" },
    { href: "/pricing", label: isRtl ? "الاِشتِراكات" : "Pricing", Icon: ShieldCheck, tone: "default" as const, testId: "access-pricing" },
    { href: "/decision-map", label: isRtl ? "خَريطة القَرار" : "Decision Map", Icon: MapPin, tone: "default" as const, testId: "access-decision-map" },
    { href: "/services", label: t("nav.services"), Icon: Stethoscope, tone: "default" as const, testId: "access-services" },
    { href: "/partner", label: t("nav.partner"), Icon: Building2, tone: "default" as const, testId: "access-partner" },
    { href: "/login", label: t("nav.login"), Icon: Lock, tone: "default" as const, testId: "access-login" },
  ];

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-all duration-300 ${
        scrolled
          ? "bg-background/85 backdrop-blur-md border-b border-border"
          : "bg-transparent border-b border-transparent"
      }`}
    >
      <div className="rc-scroll-progress" aria-hidden="true" />
      {/* Always-visible access bar */}
      <div
        className="w-full bg-primary/[0.04] border-b border-primary/10"
        role="navigation"
        aria-label={isRtl ? "روابط الوصول السريع" : "Quick access links"}
      >
        <div className="container mx-auto max-w-7xl px-3 sm:px-5 lg:px-8 h-10 flex items-center justify-between gap-3">
          <p className="hidden md:flex shrink-0 items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-muted-foreground/80 font-semibold">
            <span className="h-1 w-1 rounded-full bg-primary/60" aria-hidden />
            {isRtl ? "وصول مباشر" : "Direct access"}
          </p>
          {/* min-w-0 + flex-1 + justify-start so the FIRST item is always visible
              right after the label; overflow scrolls toward the end (RTL-safe),
              never clipping the first link behind the label. */}
          <nav className="flex items-center gap-1 overflow-x-auto scrollbar-none min-w-0 flex-1 justify-start">
            {accessLinks.map(({ href, label, Icon, tone, testId }) => {
              const isActive = location === href;
              return (
                <Link
                  key={href}
                  href={href}
                  data-testid={testId}
                  aria-current={isActive ? "page" : undefined}
                  className={`group inline-flex items-center gap-1.5 rounded-full px-2.5 sm:px-3 h-7 text-[11.5px] font-medium whitespace-nowrap transition-all duration-200 ${
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : tone === "primary"
                        ? "text-primary hover:bg-primary/10"
                        : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.06]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 flex-shrink-0 transition-transform group-hover:scale-110" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="container mx-auto flex h-16 items-center justify-between px-3 sm:px-5 lg:px-8 max-w-7xl">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 group" data-testid="link-home">
          <RahmaMark className="h-6 w-6 sm:h-7 sm:w-7 shrink-0 text-primary transition-transform group-hover:scale-105" />
          <div className="flex flex-col leading-none gap-0.5">
            <span className="font-display text-[15px] sm:text-lg font-bold text-foreground tracking-[-0.01em] whitespace-nowrap">
              BuildersPalestine
            </span>
            <span className="font-display text-[11px] font-medium text-muted-foreground tracking-tight whitespace-nowrap">
              بنّاؤو فلسطين
            </span>
          </div>
        </Link>

        {/* Desktop nav — only shown once the row has genuine room for brand +
            links + right cluster (~1350px+). Below that it would overflow the
            container, so the always-present Sheet menu (below) carries nav. */}
        <nav className="hidden min-[1350px]:flex items-center gap-1">
          {navLinks.map((item) => {
            const isActive = !item.hash && location === item.href;
            const className = `relative px-3.5 py-2 text-[13.5px] font-medium rounded-lg transition-colors ${
              isActive
                ? "text-primary after:absolute after:bottom-1 after:inset-x-3 after:h-0.5 after:rounded-full after:bg-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`;
            const Icon = item.Icon;
            const inner = (
              <span className="inline-flex items-center gap-1.5">
                {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
                {item.label}
              </span>
            );
            return item.hash ? (
              <a key={item.href} href={item.href} className={className}>
                {inner}
              </a>
            ) : (
              <Link key={item.href} href={item.href} className={className}>
                {inner}
              </Link>
            );
          })}
        </nav>

        {/* Right cluster */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* One icon-only search on every breakpoint (⌘K still works via
              keyboard). Collapsing the wider desktop box reclaims ~54px so the
              row fits at common laptop widths without horizontal overflow. */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("rc:open-search"))}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
            aria-label={isRtl ? "بحث (⌘K)" : "Search (⌘K)"}
            data-testid="button-open-search"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>
          <AccessibilityCenter />
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="h-9 w-9 rounded-lg text-muted-foreground hover:text-foreground"
            aria-label={t("navbar.toggle_theme")}
            data-testid="button-toggle-theme"
          >
            {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={toggleLang}
            className="h-9 px-2.5 rounded-lg text-muted-foreground hover:text-foreground gap-1.5"
            aria-label={t("navbar.toggle_language")}
            data-testid="button-toggle-language"
          >
            <Globe className="h-3.5 w-3.5" />
            <span className="text-[11px] font-semibold tracking-wider">{language.toUpperCase()}</span>
          </Button>

          <div className="hidden sm:flex items-center gap-2 ms-2">
            <Link href="/login">
              <Button
                variant="ghost"
                size="sm"
                className="h-9 px-3 text-[13px] font-medium text-muted-foreground hover:text-foreground"
                data-testid="button-sign-in"
              >
                {t("navbar.sign_in")}
              </Button>
            </Link>
            <Link href="/partner">
              <Button
                size="sm"
                className="h-9 px-4 text-[13px] font-medium gap-1.5 rounded-lg shadow-sm"
                data-testid="button-request-partnership"
              >
                {t("navbar.request_partnership")}
                <ArrowUpRight className={`h-3.5 w-3.5 ${isRtl ? "rotate-[-90deg]" : ""}`} />
              </Button>
            </Link>
          </div>

          {/* Full menu sheet — shown on every breakpoint so all sections
              stay one click away even after the desktop bar was trimmed. */}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-lg"
                aria-label={t("navbar.open_menu")}
                data-testid="button-menu"
              >
                {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </Button>
            </SheetTrigger>
            <SheetContent side={isRtl ? "right" : "left"} className="w-[88vw] sm:w-[380px] flex flex-col">
              <SheetTitle className="sr-only">{t("navbar.open_menu")}</SheetTitle>
              <SheetDescription className="sr-only">
                {isRtl ? "قائِمة التَّنَقُّل المَحمولة لِزيارة كُلّ صَفَحات رَحمة كير" : "Mobile navigation menu for all BuildersPalestine sections"}
              </SheetDescription>
              <div className="flex flex-col h-full min-h-0 pt-2">
                <Link href="/" onClick={() => setOpen(false)} className="flex items-center gap-2.5 mb-6 shrink-0">
                  <RahmaMark className="h-7 w-7 text-primary" />
                  <div className="flex flex-col leading-none gap-0.5">
                    <span className="font-display text-lg font-bold text-foreground tracking-[-0.01em]">BuildersPalestine</span>
                    <span className="font-display text-[11px] font-medium text-muted-foreground tracking-tight">بنّاؤو فلسطين</span>
                  </div>
                </Link>
                <nav
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1 pb-2 flex flex-col gap-1"
                  data-testid="mobile-menu-scroll"
                >
                  {!onHome && (
                    <Link
                      href="/"
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2.5 text-[15px] font-medium text-foreground hover:bg-muted rounded-lg transition-colors"
                    >
                      <Home className="h-4 w-4 text-muted-foreground" />
                      {t("nav.home")}
                    </Link>
                  )}
                  {navGroups.map((group) => (
                    <div key={group.title} className="pt-3 first:pt-0">
                      <h3 className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-primary/70">
                        {group.title}
                      </h3>
                      {group.links.map((item) => {
                        const Icon = item.Icon;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2.5 text-[15px] font-medium text-foreground hover:bg-muted rounded-lg transition-colors"
                          >
                            {Icon ? <Icon className="h-4 w-4 shrink-0 text-muted-foreground" /> : <span className="w-4 shrink-0" />}
                            {item.label}
                          </Link>
                        );
                      })}
                    </div>
                  ))}
                  <div className="border-t border-border my-3" />
                  <Link
                    href="/login"
                    onClick={() => setOpen(false)}
                    className="px-3 py-3 text-base font-medium text-muted-foreground hover:bg-muted rounded-lg"
                  >
                    {t("navbar.sign_in")}
                  </Link>
                  <Link
                    href="/track"
                    onClick={() => setOpen(false)}
                    className="px-3 py-3 text-base font-medium text-muted-foreground hover:bg-muted rounded-lg"
                  >
                    {t("navbar.track_case")}
                  </Link>
                </nav>
                <div className="shrink-0 pt-4 mt-2 border-t border-border/60">
                  <Link href="/partner" onClick={() => setOpen(false)}>
                    <Button className="w-full h-11 gap-2">
                      {t("navbar.request_partnership")}
                      <ArrowUpRight className={`h-4 w-4 ${isRtl ? "rotate-[-90deg]" : ""}`} />
                    </Button>
                  </Link>
                  <p className="mt-3 text-xs text-muted-foreground text-center">
                    {t("navbar.tagline")}
                  </p>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
