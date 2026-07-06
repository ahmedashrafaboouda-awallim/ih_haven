/**
 * Partner & alignment registry — presented as text wordmarks (no fabricated
 * logos), grouped by family. Names listed reflect the humanitarian ecosystem
 * BuildersPalestine is architected to interoperate with; "alignment" copy avoids
 * overclaiming an active bilateral agreement where none is stated.
 */
export type PartnerGroupKey = "un" | "redcross" | "ingo" | "network";

export interface Partner {
  abbr: string;
  nameAr: string; nameEn: string;
  group: PartnerGroupKey;
}

export const PARTNER_GROUPS: { key: PartnerGroupKey; ar: string; en: string; descAr: string; descEn: string }[] = [
  { key: "un", ar: "وكالات الأمم المتحدة", en: "UN agencies",
    descAr: "طبقة بروتوكول مصمّمة للتكامل مع المنظومة الأممية.", descEn: "A protocol layer built to interoperate with the UN system." },
  { key: "redcross", ar: "الحركة الدولية للصليب والهلال الأحمر", en: "Red Cross / Red Crescent movement",
    descAr: "توثيق ومحايدة قابلة للتدقيق تخدم مبادئ الحركة.", descEn: "Auditable documentation and neutrality serving the movement's principles." },
  { key: "ingo", ar: "منظمات دولية غير حكومية", en: "International NGOs",
    descAr: "تنسيق ميداني وشفافية صرف مشتركة.", descEn: "Field coordination and shared spending transparency." },
  { key: "network", ar: "شبكات ومنظمات محلية", en: "Local networks & organizations",
    descAr: "العمود الميداني الموثّق على الأرض في غزة.", descEn: "The verified field backbone on the ground in Gaza." },
];

export const PARTNERS: Partner[] = [
  // UN
  { abbr: "UNRWA", nameAr: "الأونروا", nameEn: "UN Relief & Works Agency", group: "un" },
  { abbr: "UNHCR", nameAr: "مفوضية اللاجئين", nameEn: "UN Refugee Agency", group: "un" },
  { abbr: "WFP", nameAr: "برنامج الغذاء العالمي", nameEn: "World Food Programme", group: "un" },
  { abbr: "UNICEF", nameAr: "اليونيسف", nameEn: "UN Children's Fund", group: "un" },
  { abbr: "WHO", nameAr: "منظمة الصحة العالمية", nameEn: "World Health Organization", group: "un" },
  { abbr: "UNDP", nameAr: "برنامج الأمم المتحدة الإنمائي", nameEn: "UN Development Programme", group: "un" },
  { abbr: "IOM", nameAr: "المنظمة الدولية للهجرة", nameEn: "Int'l Organization for Migration", group: "un" },
  { abbr: "OCHA", nameAr: "مكتب تنسيق الشؤون الإنسانية", nameEn: "UN Humanitarian Coordination", group: "un" },
  // Red Cross / Red Crescent
  { abbr: "ICRC", nameAr: "اللجنة الدولية للصليب الأحمر", nameEn: "Int'l Committee of the Red Cross", group: "redcross" },
  { abbr: "IFRC", nameAr: "الاتحاد الدولي لجمعيات الصليب والهلال", nameEn: "Int'l Federation of Red Cross", group: "redcross" },
  { abbr: "PRCS", nameAr: "جمعية الهلال الأحمر الفلسطيني", nameEn: "Palestine Red Crescent Society", group: "redcross" },
  // INGOs
  { abbr: "MSF", nameAr: "أطباء بلا حدود", nameEn: "Médecins Sans Frontières", group: "ingo" },
  { abbr: "IRC", nameAr: "لجنة الإنقاذ الدولية", nameEn: "Int'l Rescue Committee", group: "ingo" },
  { abbr: "Care", nameAr: "كير الدولية", nameEn: "Care International", group: "ingo" },
  { abbr: "Baitulmaal", nameAr: "بيت المال", nameEn: "Baitulmaal", group: "ingo" },
  { abbr: "Skyline", nameAr: "سكايلاين للرعاية", nameEn: "Skyline Welfare", group: "ingo" },
  { abbr: "AFSC", nameAr: "لجنة الأصدقاء الأمريكية", nameEn: "American Friends Service Committee", group: "ingo" },
  { abbr: "EmpowerH", nameAr: "إمباور للإنسانية", nameEn: "Empower Humanity", group: "ingo" },
  { abbr: "INH", nameAr: "الشبكة الإندونيسية الإنسانية", nameEn: "Indonesia Humanitarian Network", group: "ingo" },
  // Local networks
  { abbr: "NasToNas", nameAr: "ناس لناس", nameEn: "NasToNas", group: "network" },
];

export function partnersByGroup(key: PartnerGroupKey): Partner[] {
  return PARTNERS.filter((p) => p.group === key);
}
