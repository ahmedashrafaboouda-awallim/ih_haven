/**
 * Flagship projects — illustrative samples of BuildersPalestine's work, each tied to the
 * public ledger for proof. [DEMO DATA] — figures are illustrative until sealed on
 * the live ledger; the page labels them as such. No beneficiary imagery (dignity).
 */
import type { LucideIcon } from "lucide-react";
import { UtensilsCrossed, ChefHat, Filter, Tent, Syringe, Brain, Construction, Pill, PartyPopper, Beef } from "lucide-react";

export type ProjectType = "food" | "water" | "shelter" | "health" | "rebuild" | "children";
export type ProjectStatus = "active" | "completed" | "emergency";

export interface Project {
  slug: string;
  type: ProjectType;
  status: ProjectStatus;
  icon: LucideIcon;
  region: string; // governorate key
  titleAr: string; titleEn: string;
  descAr: string; descEn: string;
  /** Illustrative headline metric. */
  metric: number;
  metricLabelAr: string; metricLabelEn: string;
}

export const PROJECT_TYPES: { key: ProjectType; ar: string; en: string }[] = [
  { key: "food", ar: "غذاء", en: "Food" },
  { key: "water", ar: "مياه", en: "Water" },
  { key: "shelter", ar: "إيواء", en: "Shelter" },
  { key: "health", ar: "صحة", en: "Health" },
  { key: "rebuild", ar: "إعمار", en: "Rebuild" },
  { key: "children", ar: "أطفال", en: "Children" },
];

export const PROJECT_STATUSES: { key: ProjectStatus; ar: string; en: string }[] = [
  { key: "active", ar: "نشط", en: "Active" },
  { key: "completed", ar: "مكتمل", en: "Completed" },
  { key: "emergency", ar: "طارئ", en: "Emergency" },
];

export const PROJECT_REGIONS: { key: string; ar: string; en: string }[] = [
  { key: "north_gaza", ar: "شمال غزة", en: "North Gaza" },
  { key: "gaza_city", ar: "مدينة غزة", en: "Gaza City" },
  { key: "central_gaza", ar: "الوسطى", en: "Central Gaza" },
  { key: "khan_yunis", ar: "خان يونس", en: "Khan Yunis" },
  { key: "rafah", ar: "رفح", en: "Rafah" },
];

export const PROJECTS: Project[] = [
  { slug: "food-parcels-north", type: "food", status: "active", icon: UtensilsCrossed, region: "north_gaza",
    titleAr: "توزيع الطرود الغذائية — الشمال", titleEn: "Food-parcel distribution — North",
    descAr: "طرود شاملة لعائلات الشمال، كل طرد بختم تتبّع على السجلّ.", descEn: "Comprehensive parcels for northern families, each ledger-stamped.",
    metric: 12400, metricLabelAr: "طرد موثّق", metricLabelEn: "parcels logged" },
  { slug: "ramadan-kitchens", type: "food", status: "completed", icon: ChefHat, region: "gaza_city",
    titleAr: "المطابخ المجتمعية الرمضانية", titleEn: "Ramadan community kitchens",
    descAr: "وجبات ساخنة يومية بجدولة عادلة عبر «دوري».", descEn: "Daily hot meals, fairly scheduled via Dawri.",
    metric: 86000, metricLabelAr: "وجبة مُقدَّمة", metricLabelEn: "meals served" },
  { slug: "water-purification", type: "water", status: "active", icon: Filter, region: "khan_yunis",
    titleAr: "محطات تنقية المياه", titleEn: "Water-purification stations",
    descAr: "محطات RO مع قياسات جودة منشورة ومدقّقة.", descEn: "RO stations with published, audited quality readings.",
    metric: 9, metricLabelAr: "محطة عاملة", metricLabelEn: "stations live" },
  { slug: "emergency-shelters", type: "shelter", status: "emergency", icon: Tent, region: "rafah",
    titleAr: "الملاجئ الطارئة", titleEn: "Emergency shelters",
    descAr: "نشر سريع للخيام والهياكل مع سعة محدّثة حيًّا.", descEn: "Rapid tent/structure deployment with live capacity.",
    metric: 3100, metricLabelAr: "عائلة مأوية", metricLabelEn: "families sheltered" },
  { slug: "vaccination", type: "health", status: "active", icon: Syringe, region: "central_gaza",
    titleAr: "حملة التطعيم", titleEn: "Vaccination campaign",
    descAr: "تغطية مُخطَّطة على خريطة القرار لسدّ فجوات المناعة.", descEn: "Coverage planned on the Decision Map to close immunity gaps.",
    metric: 21500, metricLabelAr: "جرعة مُعطاة", metricLabelEn: "doses administered" },
  { slug: "psychosocial", type: "health", status: "active", icon: Brain, region: "gaza_city",
    titleAr: "الدعم النفسي ومعالجة الصدمات", titleEn: "Psychosocial & trauma support",
    descAr: "جلسات فردية وجماعية بإحالة سرّية ومُوافَق عليها.", descEn: "Individual and group sessions by consented, confidential referral.",
    metric: 4700, metricLabelAr: "جلسة دعم", metricLabelEn: "support sessions" },
  { slug: "road-rehab", type: "rebuild", status: "completed", icon: Construction, region: "north_gaza",
    titleAr: "إعادة تأهيل الطرق", titleEn: "Road rehabilitation",
    descAr: "إزالة أنقاض وترميم محاور حيوية لوصول الإغاثة.", descEn: "Rubble clearance and repair of vital aid-access routes.",
    metric: 38, metricLabelAr: "كم مُعاد تأهيله", metricLabelEn: "km rehabilitated" },
  { slug: "medical-packs", type: "health", status: "active", icon: Pill, region: "khan_yunis",
    titleAr: "توزيع الحزم الطبية", titleEn: "Medical-pack distribution",
    descAr: "حزم بفحص «دوائي» للتضارب قبل الصرف.", descEn: "Packs screened by Dawaee for conflicts before dispensing.",
    metric: 15800, metricLabelAr: "حزمة موثّقة", metricLabelEn: "packs logged" },
  { slug: "children-events", type: "children", status: "completed", icon: PartyPopper, region: "central_gaza",
    titleAr: "فعاليات الأطفال", titleEn: "Children's events",
    descAr: "مساحات آمنة ودعم نفسي مرِح للأطفال النازحين.", descEn: "Safe spaces and playful psychosocial relief for displaced children.",
    metric: 6200, metricLabelAr: "طفل مشارك", metricLabelEn: "children reached" },
  { slug: "qurbani", type: "food", status: "completed", icon: Beef, region: "rafah",
    titleAr: "مشروع الأضاحي", titleEn: "Qurbani project",
    descAr: "لحوم طازجة موثّقة من المزرعة حتى العائلة.", descEn: "Fresh meat, documented from farm to family.",
    metric: 9400, metricLabelAr: "حصّة موزّعة", metricLabelEn: "shares distributed" },
];
