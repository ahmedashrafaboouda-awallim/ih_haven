import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Sparkles,
  ShieldCheck,
  MapPin,
  Flag,
  Globe2,
  Crown,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const TIER_KEYS = [
  "initiator",
  "verified_initiator",
  "local_org",
  "national_ngo",
  "international",
  "sovereign",
] as const;

export type TierKey = (typeof TIER_KEYS)[number];

interface TierMeta {
  ar: string;
  en: string;
  shortAr: string;
  shortEn: string;
  icon: LucideIcon;
  classes: string;
}

export const TIER_META: Record<TierKey, TierMeta> = {
  initiator: {
    ar: "مُبادِر",
    en: "Initiator",
    shortAr: "مُبادِر",
    shortEn: "Initiator",
    icon: Sparkles,
    classes:
      "bg-slate-500/10 text-slate-700 dark:text-slate-200 border-slate-500/30",
  },
  verified_initiator: {
    ar: "مُبادِر مُوَثَّق",
    en: "Verified Initiator",
    shortAr: "مُوَثَّق",
    shortEn: "Verified",
    icon: ShieldCheck,
    classes:
      "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  local_org: {
    ar: "مُنَظَّمة مَحَلِّيّة",
    en: "Local Organization",
    shortAr: "مَحَلِّيّ",
    shortEn: "Local",
    icon: MapPin,
    classes:
      "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  national_ngo: {
    ar: "مُنَظَّمة وَطَنيّة",
    en: "National NGO",
    shortAr: "وَطَنيّ",
    shortEn: "National",
    icon: Flag,
    classes:
      "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  },
  international: {
    ar: "مُنَظَّمة دَوليّة",
    en: "International",
    shortAr: "دَوليّ",
    shortEn: "International",
    icon: Globe2,
    classes:
      "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  sovereign: {
    ar: "سِيادِيّ",
    en: "Sovereign",
    shortAr: "سِيادِيّ",
    shortEn: "Sovereign",
    icon: Crown,
    classes:
      "bg-gradient-to-r from-primary/15 to-gold/15 text-primary dark:text-primary border-primary/40",
  },
};

interface TierBadgeProps {
  tier: TierKey | string | null | undefined;
  isRtl?: boolean;
  size?: "sm" | "md";
  showIcon?: boolean;
  short?: boolean;
  className?: string;
}

export default function TierBadge({
  tier,
  isRtl = false,
  size = "sm",
  showIcon = true,
  short = false,
  className,
}: TierBadgeProps) {
  const key = (TIER_KEYS as readonly string[]).includes(tier ?? "")
    ? (tier as TierKey)
    : "initiator";
  const meta = TIER_META[key];
  const Icon = meta.icon;
  const label = short
    ? isRtl
      ? meta.shortAr
      : meta.shortEn
    : isRtl
      ? meta.ar
      : meta.en;
  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 font-medium border",
        meta.classes,
        size === "md" ? "text-sm px-3 py-1" : "text-[11px]",
        className,
      )}
      data-testid={`tier-badge-${key}`}
    >
      {showIcon && <Icon className={size === "md" ? "h-3.5 w-3.5" : "h-3 w-3"} aria-hidden />}
      {label}
    </Badge>
  );
}
