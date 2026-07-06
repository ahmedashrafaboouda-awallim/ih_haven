import React from "react";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/lib/i18n";
import {
  Building2,
  Stethoscope,
  Home as HomeIcon,
  Utensils,
  HandHeart,
  Banknote,
  HelpCircle,
  Phone,
  Mail,
  MapPin,
  EyeOff,
  BadgeCheck,
} from "lucide-react";

export const TYPE_META: Record<string, { Icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  ngo: { Icon: Building2, tone: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900" },
  clinic: { Icon: Stethoscope, tone: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900" },
  shelter_provider: { Icon: HomeIcon, tone: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900" },
  food_provider: { Icon: Utensils, tone: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900" },
  volunteer: { Icon: HandHeart, tone: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-900" },
  donor: { Icon: Banknote, tone: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-900" },
  other: { Icon: HelpCircle, tone: "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/40 dark:text-slate-300 dark:border-slate-800" },
};

export const GOVERNORATES: Array<{ slug: string; value: string }> = [
  { slug: "north_gaza", value: "North Gaza" },
  { slug: "gaza_city", value: "Gaza City" },
  { slug: "central_gaza", value: "Central Gaza" },
  { slug: "khan_yunis", value: "Khan Yunis" },
  { slug: "rafah", value: "Rafah" },
];

export interface ListingCardData {
  id?: string;
  name: string;
  type: string;
  coverageAreas: string[];
  supportTypes: string[];
  contactEmail: string | null;
  contactPhone: string | null;
}

interface Props {
  responder: ListingCardData;
  testId?: string;
  anchorId?: string;
  isOwn?: boolean;
}

export default function ListingCard({ responder: r, testId, anchorId, isOwn = false }: Props) {
  const { t } = useLanguage();
  const meta = TYPE_META[r.type] ?? TYPE_META.other;
  const Icon = meta.Icon;

  return (
    <article
      id={anchorId}
      className={`group relative rounded-xl border bg-card flex flex-col rc-lift scroll-mt-24 overflow-hidden ${
        isOwn
          ? "border-primary/60 ring-1 ring-primary/30 hover:border-primary"
          : "border-border hover:border-primary/40"
      }`}
      data-testid={testId}
      data-own-listing={isOwn ? "true" : undefined}
      aria-label={isOwn ? t("listing_card.your_listing_aria") : undefined}
    >
      {isOwn && (
        <Badge
          variant="outline"
          className="absolute top-2 end-2 z-10 inline-flex items-center gap-1 bg-primary/10 text-primary border-primary/40 text-[10.5px] font-semibold backdrop-blur"
          data-testid="listing-card-own-badge"
        >
          <BadgeCheck className="h-3 w-3" aria-hidden />
          {t("listing_card.your_listing")}
        </Badge>
      )}
      {/* Non-photo motif header — same dignified treatment as the other card
          grids (tone gradient + faded icon watermark + medallion). */}
      <div className="relative h-16 overflow-hidden">
        <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-primary/20 via-primary/[0.07] to-transparent" />
        <div aria-hidden className="absolute inset-0 bg-grid opacity-50 [mask-image:radial-gradient(ellipse_130%_120%_at_88%_-10%,black,transparent_72%)] [-webkit-mask-image:radial-gradient(ellipse_130%_120%_at_88%_-10%,black,transparent_72%)]" />
        <div aria-hidden className="pointer-events-none absolute top-1 ltr:right-2 rtl:left-2 scale-[2.4] ltr:origin-top-right rtl:origin-top-left opacity-[0.12] [&_svg]:h-6 [&_svg]:w-6">
          <Icon aria-hidden />
        </div>
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-card via-card/10 to-transparent" />
        <div className="absolute bottom-2 ltr:left-5 rtl:right-5 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary shadow-md ring-1 ring-white/30 backdrop-blur">
          <Icon className="h-5 w-5" aria-hidden />
        </div>
      </div>

      <div className="p-5 flex flex-col gap-4 flex-1">
      <div className="flex items-start justify-between gap-3">
        <div className={`min-w-0 ${isOwn ? "pe-24" : ""}`}>
          <h2 className="font-display text-lg font-semibold tracking-tight text-foreground leading-snug truncate">
            {r.name || <span className="text-muted-foreground italic">{t("listing_card.untitled")}</span>}
          </h2>
          <Badge variant="outline" className={`mt-2 inline-flex items-center gap-1.5 ${meta.tone}`}>
            <Icon className="h-3.5 w-3.5" aria-hidden />
            <span className="text-[11px]">{t(`services.type.${r.type}`)}</span>
          </Badge>
        </div>
      </div>

      {r.coverageAreas.length > 0 && (
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold mb-1.5 flex items-center gap-1">
            <MapPin className="h-3 w-3" aria-hidden /> {t("services.coverage")}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {r.coverageAreas.map((g) => {
              const slug = GOVERNORATES.find((x) => x.value === g)?.slug;
              const label = slug ? t(`gov.${slug}`) : g;
              return (
                <Badge key={g} variant="secondary" className="text-[10.5px] font-normal">
                  {label}
                </Badge>
              );
            })}
          </div>
        </div>
      )}

      {r.supportTypes.length > 0 && (
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold mb-1.5">
            {t("services.support")}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {r.supportTypes.map((s) => {
              const label = t(`services.support.${s}`);
              return (
                <span key={s} className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-foreground">
                  {label !== `services.support.${s}` ? label : s}
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-auto pt-3 border-t border-border flex flex-col gap-1.5 text-sm">
        {r.contactPhone ? (
          <a
            href={`tel:${r.contactPhone}`}
            className="inline-flex items-center gap-2 text-foreground hover:text-primary"
            aria-label={`${t("services.call")} ${r.name}`}
          >
            <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            <span dir="ltr" className="font-medium">{r.contactPhone}</span>
          </a>
        ) : (
          <span className="inline-flex items-center gap-2 text-muted-foreground italic">
            <EyeOff className="h-3.5 w-3.5" aria-hidden />
            {t("listing_card.phone_hidden")}
          </span>
        )}
        {r.contactEmail ? (
          <a
            href={`mailto:${r.contactEmail}`}
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary truncate"
          >
            <Mail className="h-3.5 w-3.5" aria-hidden />
            <span dir="ltr" className="truncate">{r.contactEmail}</span>
          </a>
        ) : (
          <span className="inline-flex items-center gap-2 text-muted-foreground italic">
            <EyeOff className="h-3.5 w-3.5" aria-hidden />
            {t("listing_card.email_hidden")}
          </span>
        )}
      </div>
      </div>
    </article>
  );
}
