import { useMemo, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SurfaceCard } from "@/components/ui/surface-card";
import {
  AlertTriangle,
  Activity,
  ArrowRight,
  ArrowLeft,
  Bell,
  BookOpen,
  Brain,
  Building2,
  Check,
  ChevronDown,
  ClipboardList,
  Download,
  Eye,
  ExternalLink,
  FileText,
  Globe2,
  HandHeart,
  Heart,
  HeartHandshake,
  HeartPulse,
  Home,
  LifeBuoy,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Network,
  Radio,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Truck,
  Users,
} from "lucide-react";
import {
  AUDIENCES,
  PARTNER_OFFERINGS,
  STATUS_LABELS,
  offeringCountByAudience,
  offeringsFor,
  type Audience,
  type IconName,
  type OfferingStatus,
  type PartnerOffering,
} from "@/lib/partner-offerings";

const ICONS: Record<IconName, React.ComponentType<{ className?: string }>> = {
  HeartHandshake,
  Stethoscope,
  Users,
  Truck,
  Home,
  HandHeart,
  Bell,
  Activity,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  HeartPulse,
  Lock,
  Building2,
  Megaphone,
  BookOpen,
  Sparkles,
  FileText,
  Globe2,
  Search,
  Heart,
  Mail,
  MessageSquare,
  Network,
  ScrollText,
  Eye,
  Brain,
  ClipboardList,
  LifeBuoy,
  Radio,
};

const BASE = import.meta.env.BASE_URL;
const HERO_IMG = `${BASE}partners/hero.webp`;
const CTA_IMG = `${BASE}partners/cta-partnership.webp`;

const AUDIENCE_IMG: Record<Audience, string> = {
  field_responders: `${BASE}partners/audience-responders.webp`,
  local_ngos: `${BASE}partners/audience-ngos.webp`,
  international_orgs: `${BASE}partners/audience-international.webp`,
  donors_diaspora: `${BASE}partners/audience-donors.webp`,
  general_public: `${BASE}partners/audience-public.webp`,
};

const AUDIENCE_ICON: Record<Audience, IconName> = {
  field_responders: "Stethoscope",
  local_ngos: "Building2",
  international_orgs: "Globe2",
  donors_diaspora: "HandHeart",
  general_public: "Users",
};

function statusTone(status: OfferingStatus) {
  if (status === "live")
    return "border-primary/40 bg-primary/10 text-primary";
  if (status === "beta")
    return "border-gold/40 bg-gold/10 text-gold";
  return "border-muted-foreground/30 bg-muted text-muted-foreground";
}

function OfferingCard({
  offering,
  isRtl,
}: {
  offering: PartnerOffering;
  isRtl: boolean;
}) {
  const title = isRtl ? offering.titleAr : offering.titleEn;
  const description = isRtl ? offering.descriptionAr : offering.descriptionEn;
  const Icon = ICONS[offering.iconName] ?? Sparkles;
  const statusLabel = STATUS_LABELS[offering.status][isRtl ? "ar" : "en"];

  return (
    <SurfaceCard
      variant="elevated"
      interactive
      className="group relative flex flex-col overflow-hidden hover:border-primary/40 focus-within:ring-2 focus-within:ring-ring"
      data-testid={`offering-card-${offering.id}`}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-gradient-to-br from-primary/[0.06] via-transparent to-transparent"
      />
      <header className="relative flex items-start gap-3 mb-3">
        <div className="shrink-0 h-12 w-12 rounded-xl border border-primary/20 bg-gradient-to-br from-primary/15 to-primary/5 text-primary flex items-center justify-center shadow-sm">
          <Icon className="h-6 w-6" aria-hidden />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="text-base font-semibold text-foreground leading-tight">
              {title}
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusTone(offering.status)}`}
              data-testid={`offering-status-${offering.id}`}
            >
              <Check className="h-3 w-3" aria-hidden />
              {statusLabel}
            </span>
            {offering.audiences.map((a) => {
              const meta = AUDIENCES.find((x) => x.value === a);
              if (!meta) return null;
              return (
                <Badge
                  key={a}
                  variant="secondary"
                  className="text-[10px] font-normal"
                >
                  {isRtl ? meta.shortAr : meta.shortEn}
                </Badge>
              );
            })}
          </div>
        </div>
      </header>

      <p className="relative text-sm text-muted-foreground leading-relaxed flex-1">
        {description}
      </p>

      {offering.features.length > 0 && (
        <ul className="relative mt-4 space-y-1.5">
          {offering.features.map((f, i) => (
            <li
              key={i}
              className="flex items-start gap-2 text-xs text-foreground/80"
            >
              <Check
                className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary"
                aria-hidden
              />
              <span>{isRtl ? f.ar : f.en}</span>
            </li>
          ))}
        </ul>
      )}

      {offering.routes.length > 0 && (
        <div className="relative mt-4 pt-3 border-t flex flex-wrap gap-2">
          {offering.routes.map((r) => {
            const label = isRtl ? r.labelAr : r.labelEn;
            return (
              <Link
                key={r.path}
                href={r.path}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1"
                data-testid={`offering-route-${offering.id}-${r.path}`}
              >
                <span>{label}</span>
                <ExternalLink className="h-3 w-3" aria-hidden />
              </Link>
            );
          })}
        </div>
      )}
    </SurfaceCard>
  );
}

export default function ForPartners() {
  const { isRtl, t } = useLanguage();
  const [audience, setAudience] = useState<Audience | "all">("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => offeringCountByAudience(), []);

  const filtered = useMemo(() => {
    const base = offeringsFor(audience);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((o) => {
      const hay = [
        o.titleAr,
        o.titleEn,
        o.descriptionAr,
        o.descriptionEn,
        ...o.features.flatMap((f) => [f.ar, f.en]),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [audience, query]);

  const audienceMeta =
    audience === "all"
      ? null
      : AUDIENCES.find((a) => a.value === audience) ?? null;

  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  const scrollToOfferings = () => {
    const el = document.getElementById("offerings-section");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="min-h-screen bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <section
        className="relative overflow-hidden"
        aria-label={isRtl ? "العُنوان الرَّئيسيّ" : "Hero"}
        data-testid="for-partners-hero"
      >
        <div
          aria-hidden
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${HERO_IMG})` }}
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/60 to-black/85"
        />
        <div
          aria-hidden
          className={
            isRtl
              ? "absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent to-black/40"
              : "absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-transparent to-black/40"
          }
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-14 lg:py-20">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 backdrop-blur px-3 py-1 text-xs text-white/90 mb-6">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              <span>
                {isRtl
                  ? "كاتالوج خَدَمات المِنَصّة لِلشُّرَكاء وَالعامّة"
                  : "Platform capabilities for partners and the public"}
              </span>
            </div>
            <h1 className="text-display-1 text-white text-balance drop-shadow-lg">
              {isRtl ? (
                <>
                  ما تُقَدِّمُهُ{" "}
                  <span className="bg-gradient-to-r from-gold via-gold/80 to-primary/80 bg-clip-text text-transparent">
                    رَحمة
                  </span>{" "}
                  لِكُلّ فَريق وَكُلّ شَريك
                </>
              ) : (
                <>
                  What{" "}
                  <span className="bg-gradient-to-r from-gold via-gold/80 to-primary/80 bg-clip-text text-transparent">
                    BuildersPalestine
                  </span>{" "}
                  offers — for every team and every partner
                </>
              )}
            </h1>
            <p className="mt-5 max-w-2xl text-base sm:text-lg text-white/80 leading-relaxed">
              {isRtl
                ? "كُلّ ما تَراه في الأَسفَل خِدمة فِعليّة تَعمَل الآن داخِل المِنَصّة. اِختَر فِئَتك لِتَرى الأَدَوات الَّتي تَخُصّك مَع روابِط مُباشَرة لِلتَّجرِبة."
                : "Every item below is a real capability live on the platform today. Pick your audience to see the tools that serve you, with direct links to try them."}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                size="lg"
                onClick={scrollToOfferings}
                className="bg-white text-foreground hover:bg-white/90 shadow-xl"
                data-testid="hero-cta-explore"
              >
                {isRtl ? "اِستَكشِف الخَدَمات" : "Explore capabilities"}
                <Arrow className="h-4 w-4 ms-2" aria-hidden />
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white backdrop-blur"
              >
                <Link
                  href="/partner"
                  data-testid="hero-cta-partner"
                  className="inline-flex items-center gap-2"
                >
                  <HeartHandshake className="h-4 w-4" aria-hidden />
                  {isRtl ? "اِنضَم كَشَريك" : "Become a partner"}
                </Link>
              </Button>
            </div>
          </div>
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mb-10 pb-16">
          <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {[
              {
                value: PARTNER_OFFERINGS.length,
                labelAr: "خِدمة فاعِلة",
                labelEn: "Live capabilities",
                icon: Sparkles,
              },
              {
                value: AUDIENCES.length,
                labelAr: "فِئة مَخدومة",
                labelEn: "Audience segments",
                icon: Users,
              },
              {
                value: PARTNER_OFFERINGS.reduce(
                  (sum, o) => sum + o.routes.length,
                  0,
                ),
                labelAr: "مَدخَل مُباشِر",
                labelEn: "Direct entry points",
                icon: Network,
              },
              {
                value: PARTNER_OFFERINGS.filter((o) => o.status === "live")
                  .length,
                labelAr: "مُتاح اليَوم",
                labelEn: "Available today",
                icon: Check,
              },
            ].map((s, i) => (
              <div
                key={i}
                className="rounded-2xl border border-white/15 bg-white/95 dark:bg-card/95 backdrop-blur-sm p-4 shadow-2xl shadow-black/20"
              >
                <div className="flex items-center gap-2 text-muted-foreground">
                  <s.icon className="h-3.5 w-3.5" aria-hidden />
                  <span className="text-[11px] uppercase tracking-wider">
                    {isRtl ? s.labelAr : s.labelEn}
                  </span>
                </div>
                <div className="mt-1 text-3xl font-bold tabular-nums text-foreground">
                  {s.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <main
        id="offerings-section"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-16"
      >
        {/* Skip-link focus target — kept separate from #offerings-section, which
            is a live scroll anchor (see getElementById above). */}
        <div id="main-content" tabIndex={-1} className="outline-none" />
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
            {isRtl ? "اِختَر فِئَتك" : "Pick your audience"}
          </h2>
          <button
            type="button"
            onClick={scrollToOfferings}
            className="hidden sm:inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition"
            aria-label={isRtl ? "اِنزَل لِلقائِمة" : "Jump to list"}
          >
            <ChevronDown className="h-3 w-3" aria-hidden />
            {isRtl ? "اِنزَل لِلقائِمة" : "Jump to list"}
          </button>
        </div>

        <div
          role="tablist"
          aria-label={isRtl ? "اِختيار الفِئة" : "Audience selector"}
          className="flex flex-wrap gap-2 mb-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={audience === "all"}
            onClick={() => setAudience("all")}
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              audience === "all"
                ? "bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20"
                : "bg-background hover:bg-muted hover:border-primary/30"
            }`}
            data-testid="audience-tab-all"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "الكُلّ" : "All"}
            <Badge
              variant={audience === "all" ? "outline" : "secondary"}
              className="text-[10px]"
            >
              {counts.all}
            </Badge>
          </button>
          {AUDIENCES.map((a) => {
            const Icon = ICONS[AUDIENCE_ICON[a.value]];
            const isActive = audience === a.value;
            return (
              <button
                key={a.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setAudience(a.value)}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isActive
                    ? "bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20"
                    : "bg-background hover:bg-muted hover:border-primary/30"
                }`}
                data-testid={`audience-tab-${a.value}`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {isRtl ? a.shortAr : a.shortEn}
                <Badge
                  variant={isActive ? "outline" : "secondary"}
                  className="text-[10px]"
                >
                  {counts[a.value]}
                </Badge>
              </button>
            );
          })}
        </div>

        <div className="relative mb-6">
          <Search
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground ${
              isRtl ? "right-3" : "left-3"
            }`}
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isRtl
                ? "اِبحَث في الخَدَمات وَالمَزايا…"
                : "Search capabilities and features…"
            }
            aria-label={isRtl ? "بَحث" : "Search"}
            className={`w-full rounded-xl border bg-background py-3 text-sm shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isRtl ? "pr-9 pl-3" : "pl-9 pr-3"
            }`}
            data-testid="offering-search"
          />
        </div>

        {audienceMeta && (
          <div
            className="relative mb-8 overflow-hidden rounded-2xl border shadow-sm"
            data-testid="audience-context"
          >
            <div
              aria-hidden
              className="absolute inset-0 bg-cover bg-center"
              style={{
                backgroundImage: `url(${AUDIENCE_IMG[audienceMeta.value]})`,
              }}
            />
            <div
              aria-hidden
              className={
                isRtl
                  ? "absolute inset-0 bg-gradient-to-l from-black/85 via-black/60 to-black/30"
                  : "absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/30"
              }
            />
            <div className="relative p-6 sm:p-8 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 backdrop-blur px-2.5 py-0.5 text-[11px] text-white/90 mb-3">
                {(() => {
                  const Icon = ICONS[AUDIENCE_ICON[audienceMeta.value]];
                  return <Icon className="h-3 w-3" aria-hidden />;
                })()}
                <span>{isRtl ? "فِئة مُختارة" : "Selected audience"}</span>
                <span className="opacity-50">·</span>
                <span>
                  {counts[audienceMeta.value]}{" "}
                  {isRtl ? "خِدمة" : "capabilities"}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white drop-shadow">
                {isRtl ? audienceMeta.ar : audienceMeta.en}
              </h2>
              <p className="text-sm text-white/85 mt-2 leading-relaxed">
                {isRtl ? audienceMeta.descAr : audienceMeta.descEn}
              </p>
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground"
            data-testid="offering-empty"
          >
            {isRtl
              ? "لا تُوجَد خِدمة تُطابِق البَحث الحاليّ."
              : "No capabilities match the current search."}
          </div>
        ) : (
          <section
            aria-label={isRtl ? "قائِمة الخَدَمات" : "Capabilities list"}
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
            data-testid="offerings-grid"
          >
            {filtered.map((o) => (
              <OfferingCard key={o.id} offering={o} isRtl={isRtl} />
            ))}
          </section>
        )}

        <aside
          className="relative mt-12 overflow-hidden rounded-3xl border shadow-xl"
          aria-labelledby="next-step-heading"
          data-testid="for-partners-cta"
        >
          <div
            aria-hidden
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${CTA_IMG})` }}
          />
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-br from-black/85 via-black/70 to-primary/40"
          />
          <div className="relative p-6 sm:p-10 lg:p-12">
            <div className="flex items-start gap-4 max-w-3xl">
              <div className="shrink-0 h-14 w-14 rounded-2xl bg-white/10 backdrop-blur border border-white/20 text-white flex items-center justify-center">
                <HeartHandshake className="h-7 w-7" aria-hidden />
              </div>
              <div className="flex-1">
                <h2
                  id="next-step-heading"
                  className="text-2xl sm:text-3xl font-bold tracking-tight text-white"
                >
                  {isRtl
                    ? "تَعمَل في غَزّة وَتُريد الاِنضِمام كَشَريك مُعتَمَد؟"
                    : "Working on Gaza and want to join as a verified partner?"}
                </h2>
                <p className="text-sm sm:text-base text-white/85 mt-2 leading-relaxed">
                  {isRtl
                    ? "صَفحة الاِنضِمام تُعَرِّفنا عَلى عَمَلِكُم وَتَفتَح لَكُم أَدَوات الإِدارة وَالتَّنسيق."
                    : "Onboarding tells us about your work and unlocks coordination and admin tools for your team."}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button
                    asChild
                    size="lg"
                    className="bg-white text-foreground hover:bg-white/90 shadow-xl"
                  >
                    <Link
                      href="/partner"
                      data-testid="cta-become-partner"
                      className="inline-flex items-center gap-2"
                    >
                      {isRtl ? "اِنضَم كَشَريك" : "Become a partner"}
                      <Arrow className="h-4 w-4" aria-hidden />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white backdrop-blur"
                  >
                    <Link
                      href="/orgs"
                      data-testid="cta-orgs-atlas"
                      className="inline-flex items-center gap-2"
                    >
                      <Globe2 className="h-4 w-4" aria-hidden />
                      {isRtl ? "أَطلَس المُؤَسَّسات" : "Orgs atlas"}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white backdrop-blur"
                  >
                    <a
                      href={`${BASE}${t("partners.cta.brief.file").replace(/^\//, "")}`}
                      download={t("partners.cta.brief.filename")}
                      data-testid="cta-download-brief"
                      className="inline-flex items-center gap-2"
                    >
                      <Download className="h-4 w-4" aria-hidden />
                      {t("partners.cta.brief")}
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </aside>

        <p
          className="mt-6 text-xs text-muted-foreground leading-relaxed max-w-3xl"
          data-testid="for-partners-disclaimer"
        >
          {isRtl
            ? "تَنويه: لا نَعِد بِأَيّ مُساعَدة مُحَدَّدة لِأَيّ شَخص بِعَينِه. كُلّ التَّبَرُّعات تَذهَب مُباشَرة لِلمُؤَسَّسات الإِنسانيّة المَعنيّة وَلا تَمُرّ عَبرَنا. مَهَمّتنا تَنسيق وَنَشر وَشَفافيّة، لا الوَساطة الماليّة. عَلى الشُّرَكاء وَالمُستَخدِمين التَّحَقُّق بِأَنفُسِهِم مِن صِحّة كُلّ رابِط وَجِهة قَبل أَيّ تَواصُل أَو تَبَرُّع."
            : "Disclaimer: we make no specific aid promise to any individual. All donations go directly to the relevant humanitarian organizations and never pass through us. Our role is coordination, publishing and transparency — not financial intermediation. Partners and users are responsible for independently verifying every URL and destination before contacting or donating."}
        </p>
      </main>
    </div>
  );
}
