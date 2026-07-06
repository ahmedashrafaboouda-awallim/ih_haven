import { useState } from "react";
import { Link, useRoute } from "wouter";
import Navbar from "@/components/layout/Navbar";
import PageHeader from "@/components/layout/PageHeader";
import { useLanguage } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ExternalLink,
  Heart,
  ShieldCheck,
  Building2,
  ArrowLeft,
  ArrowRight,
  Globe2,
  MapPin,
  CalendarDays,
  Tag,
} from "lucide-react";
import {
  ORG_CATEGORIES,
  ORG_SCOPES,
  faviconUrlFor,
  getOrgById,
  relatedOrgs,
  type HumanitarianOrg,
} from "@/lib/humanitarian-orgs";
import { PageMeta, ogImageUrl } from "@/components/seo/PageMeta";
import { ShareButtons } from "@/components/share/ShareButtons";

const ATLAS_OG_BG = "/orgs/atlas-hero.png";

function MetaRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <div className="shrink-0 mt-0.5 h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center">
        <Icon className="h-3.5 w-3.5 text-primary" aria-hidden />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
        <div className="text-sm text-foreground mt-0.5 break-words">
          {value}
        </div>
      </div>
    </div>
  );
}

function RelatedCard({ org, isRtl }: { org: HumanitarianOrg; isRtl: boolean }) {
  const name = isRtl ? org.nameAr : org.nameEn;
  return (
    <Link
      href={`/orgs/${org.id}`}
      className="group rounded-xl border bg-card p-3 hover:border-primary/40 hover:shadow-md transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      data-testid={`related-org-${org.id}`}
    >
      <div className="flex items-start gap-2.5">
        <div className="shrink-0 h-9 w-9 rounded-lg border bg-background flex items-center justify-center overflow-hidden">
          <img
            src={faviconUrlFor(org, 64)}
            alt=""
            loading="lazy"
            width={24}
            height={24}
            className="h-6 w-6 object-contain"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-foreground line-clamp-2 leading-tight group-hover:text-primary">
            {name}
          </div>
          <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wide mt-0.5">
            {org.acronym}
          </div>
        </div>
      </div>
    </Link>
  );
}

export default function HumanitarianOrgDetail() {
  const { isRtl } = useLanguage();
  const [, params] = useRoute<{ id: string }>("/orgs/:id");
  const id = params?.id ?? "";
  const org = getOrgById(id);
  const [imgFailed, setImgFailed] = useState(false);

  const BackArrow = isRtl ? ArrowRight : ArrowLeft;

  if (!org) {
    return (
      <div
        className="min-h-screen flex flex-col bg-background"
        dir={isRtl ? "rtl" : "ltr"}
      >
        <Navbar />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 flex items-center justify-center px-4 py-20"
        >
          <div className="max-w-md text-center">
            <div className="mx-auto mb-6 h-16 w-16 rounded-2xl bg-muted flex items-center justify-center">
              <Building2 className="h-8 w-8 text-muted-foreground" aria-hidden />
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-2">
              {isRtl ? "المُؤَسَّسة غَير مَوجودة" : "Organization not found"}
            </h1>
            <p className="text-muted-foreground mb-6">
              {isRtl
                ? "لا يُوجَد سِجِلّ لِهٰذا المُعَرِّف في الأَطلَس."
                : "No record exists in the atlas for this identifier."}
            </p>
            <Link href="/orgs">
              <Button data-testid="back-to-atlas-not-found">
                <BackArrow className="h-4 w-4 me-2" aria-hidden />
                {isRtl ? "العَودة إِلى الأَطلَس" : "Back to atlas"}
              </Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const name = isRtl ? org.nameAr : org.nameEn;
  const mission = isRtl ? org.missionAr : org.missionEn;
  const cat = ORG_CATEGORIES.find((c) => c.value === org.category);
  const scope = ORG_SCOPES.find((s) => s.value === org.scope);
  const related = relatedOrgs(org, 4);

  const pageTitle = isRtl
    ? `${name} — مُؤَسَّسة إِنسانيّة في غَزّة`
    : `${name} — humanitarian organization in Gaza`;
  const pageDesc =
    mission.length > 220 ? `${mission.slice(0, 217).trimEnd()}…` : mission;

  return (
    <div
      className="min-h-screen flex flex-col bg-background"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <PageMeta
        title={pageTitle}
        description={pageDesc}
        image={ogImageUrl({
          title: name,
          subtitle: mission,
          kind: "org",
          bg: ATLAS_OG_BG,
        })}
        type="profile"
      />
      <Navbar />

      <section className="relative overflow-hidden border-b bg-gradient-to-b from-primary/[0.06] to-transparent">
        <div className="container mx-auto max-w-5xl px-4 pt-8 pb-12 sm:pt-10 sm:pb-16">
          <PageHeader
            className="mb-6"
            crumbs={[
              { label: isRtl ? "الرئيسية" : "Home", href: "/" },
              { label: isRtl ? "الأَطلَس الإِنسانيّ" : "Humanitarian atlas", href: "/orgs" },
              { label: name },
            ]}
          />

          <div className="flex items-start gap-4 sm:gap-6">
            <div className="shrink-0 h-16 w-16 sm:h-20 sm:w-20 rounded-2xl border bg-card flex items-center justify-center overflow-hidden shadow-sm">
              {!imgFailed ? (
                <img
                  src={faviconUrlFor(org, 128)}
                  alt=""
                  loading="lazy"
                  width={56}
                  height={56}
                  className="h-12 w-12 sm:h-14 sm:w-14 object-contain"
                  onError={() => setImgFailed(true)}
                />
              ) : (
                <Building2
                  className="h-7 w-7 text-muted-foreground"
                  aria-hidden
                />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider mb-1.5">
                {org.acronym}
              </div>
              <h1
                className="text-display-2 text-balance text-foreground"
                data-testid="org-detail-name"
              >
                {name}
              </h1>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                {cat && (
                  <Badge variant="secondary" className="text-[11px]">
                    <Tag className="h-3 w-3 me-1" aria-hidden />
                    {isRtl ? cat.ar : cat.en}
                  </Badge>
                )}
                {scope && (
                  <Badge variant="outline" className="text-[11px]">
                    <Globe2 className="h-3 w-3 me-1" aria-hidden />
                    {isRtl ? scope.ar : scope.en}
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 py-10 px-4"
      >
        <div className="container mx-auto max-w-5xl grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-8">
            <section aria-labelledby="mission-heading">
              <h2
                id="mission-heading"
                className="text-lg font-semibold text-foreground mb-3"
              >
                {isRtl ? "المُهِمّة" : "Mission"}
              </h2>
              <p
                className="text-base text-foreground/90 leading-relaxed"
                data-testid="org-detail-mission"
              >
                {mission}
              </p>
            </section>

            <section
              aria-labelledby="actions-heading"
              className="rounded-2xl border bg-card p-5"
            >
              <h2
                id="actions-heading"
                className="text-sm font-semibold text-foreground mb-3"
              >
                {isRtl ? "اِتَّصِل مُباشَرةً" : "Connect directly"}
              </h2>
              <div className="flex flex-wrap gap-2.5">
                <Button asChild data-testid="org-detail-website">
                  <a
                    href={org.website}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                  >
                    <ExternalLink className="h-4 w-4 me-2" aria-hidden />
                    {isRtl ? "المَوقِع الرَّسميّ" : "Official website"}
                  </a>
                </Button>
                {org.donateUrl && (
                  <Button
                    asChild
                    variant="outline"
                    data-testid="org-detail-donate"
                  >
                    <a
                      href={org.donateUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                    >
                      <Heart className="h-4 w-4 me-2" aria-hidden />
                      {isRtl ? "تَبَرَّع مُباشَرة" : "Donate directly"}
                    </a>
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-3 leading-relaxed">
                {isRtl
                  ? "تَنويه: هٰذِه الرَّوابِط تَنقُلُك إِلى مَوقِع المُؤَسَّسة الرَّسميّ. تَأَكَّد دائِمًا مِن صِحّة العُنوان قَبل التَّبَرُّع."
                  : "Note: these links take you to the organization's own site. Always verify the URL before donating."}
              </p>

              <div className="mt-5 pt-5 border-t border-border/60">
                <h3 className="text-sm font-semibold text-foreground mb-3">
                  {isRtl ? "شارِك هٰذِه الصَّفحة" : "Share this page"}
                </h3>
                <ShareButtons
                  title={pageTitle}
                  text={pageDesc}
                  testIdPrefix="org-detail-share"
                />
              </div>
            </section>

            <section aria-labelledby="source-heading">
              <h2
                id="source-heading"
                className="text-sm font-semibold text-foreground mb-3 inline-flex items-center gap-2"
              >
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
                {isRtl ? "مَصدَر التَّحَقُّق" : "Verification source"}
              </h2>
              <div className="rounded-xl border bg-muted/30 p-4 text-sm">
                <a
                  href={org.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  aria-label={
                    isRtl
                      ? `مَصدَر التَّحَقُّق لِـ ${name}، تَمَّ التَّحَقُّق ${org.asOf}`
                      : `Verification source for ${name}, verified ${org.asOf}`
                  }
                  className="text-primary font-medium underline-offset-2 hover:underline break-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                  data-testid="org-detail-source"
                >
                  {org.sourceUrl}
                </a>
                <div className="text-xs text-muted-foreground mt-2">
                  {isRtl ? "تَمَّ التَّحَقُّق بِتاريخ" : "Verified on"}{" "}
                  <time dateTime={org.asOf} className="font-mono">
                    {org.asOf}
                  </time>
                </div>
              </div>
            </section>
          </div>

          <aside className="space-y-6">
            <div className="rounded-2xl border bg-card p-4">
              <h2 className="text-sm font-semibold text-foreground mb-1">
                {isRtl ? "بَيانات المُؤَسَّسة" : "Organization profile"}
              </h2>
              <div className="divide-y">
                {cat && (
                  <MetaRow
                    icon={Tag}
                    label={isRtl ? "الفِئة" : "Category"}
                    value={isRtl ? cat.ar : cat.en}
                  />
                )}
                {scope && (
                  <MetaRow
                    icon={Globe2}
                    label={isRtl ? "نِطاق العَمَل" : "Operating scope"}
                    value={isRtl ? scope.ar : scope.en}
                  />
                )}
                {org.hq && (
                  <MetaRow
                    icon={MapPin}
                    label={isRtl ? "المَقَرّ" : "Headquarters"}
                    value={org.hq}
                  />
                )}
                {org.founded !== undefined && (
                  <MetaRow
                    icon={CalendarDays}
                    label={isRtl ? "سَنة التَّأسيس" : "Founded"}
                    value={String(org.founded)}
                  />
                )}
              </div>
            </div>

            {related.length > 0 && (
              <div className="rounded-2xl border bg-card p-4">
                <h2 className="text-sm font-semibold text-foreground mb-3">
                  {isRtl
                    ? `مُؤَسَّسات أُخرى — ${cat ? (isRtl ? cat.ar : cat.en) : ""}`
                    : `More in ${cat ? (isRtl ? cat.ar : cat.en) : "this category"}`}
                </h2>
                <div className="grid gap-2">
                  {related.map((r) => (
                    <RelatedCard key={r.id} org={r} isRtl={isRtl} />
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
