/**
 * Offerings catalogue — the services BuildersPalestine delivers THROUGH its verified
 * network, each powered by the sovereign digital layer. Bilingual, static.
 *
 * Honesty: this describes capability + the verifiable digital edge — NOT
 * fabricated magnitude. Every operational claim is one the network can prove on
 * the public ledger. No beneficiary imagery (dignity). [DEMO-safe: copy only.]
 */
import type { LucideIcon } from "lucide-react";
import {
  UtensilsCrossed, ChefHat, Apple, Baby, HeartPulse,
  Droplets, Filter, Waves, Wrench, SprayCan,
  Stethoscope, Ambulance, Syringe, Brain, ShieldPlus,
  Tent, Home, Hammer, Building2, TreePine,
  Truck, MapPin, Route as RouteIcon, Cog, Construction,
  Shield, UserCheck, Users, ShieldCheck,
  Fingerprint, Pill, ListOrdered, FileStack, Lock, ScrollText, Handshake, Code2,
  Camera, Share2, Megaphone, GraduationCap, Printer,
  Building, Warehouse, Zap, Wifi, Laptop,
  Siren, Satellite, EyeOff, Cpu,
} from "lucide-react";

import type { FeatureTone } from "@/components/ui/feature-card";

export type OfferingCategoryKey =
  | "food" | "wash" | "health" | "shelter" | "logistics"
  | "security" | "digital" | "media" | "infra" | "crisis";

export interface OfferingCategory {
  key: OfferingCategoryKey;
  icon: LucideIcon;
  tone: FeatureTone;
  titleAr: string; titleEn: string;
  descAr: string; descEn: string;
}

export interface Offering {
  slug: string;
  category: OfferingCategoryKey;
  icon: LucideIcon;
  titleAr: string; titleEn: string;
  shortAr: string; shortEn: string;
  /** The verifiable digital differentiator vs a field-only provider. */
  edgeAr: string; edgeEn: string;
  /** Optional link to the live BuildersPalestine system that powers this service. */
  systemHref?: string;
}

/* ── Categories (gold reserved for the exclusive digital layer) ───────────── */
export const OFFERING_CATEGORIES: OfferingCategory[] = [
  { key: "food", icon: UtensilsCrossed, tone: "primary",
    titleAr: "الغذاء والتغذية", titleEn: "Food & nutrition",
    descAr: "طرود ووجبات وسلال — كل صرفٍ مُتتبَّع على السجلّ.", descEn: "Parcels, meals and baskets — every distribution traced on the ledger." },
  { key: "wash", icon: Droplets, tone: "neutral",
    titleAr: "المياه والإصحاح", titleEn: "Water & sanitation",
    descAr: "مياه آمنة وتنقية وصرف صحي، موثّقة من المصدر.", descEn: "Safe water, purification and sanitation, documented from source." },
  { key: "health", icon: Stethoscope, tone: "primary",
    titleAr: "الصحة والرعاية الطبية", titleEn: "Health & medical care",
    descAr: "إمداد طبي وعيادات ورعاية، مع فحص رقمي للسلامة.", descEn: "Medical supply, clinics and care, with a digital safety layer." },
  { key: "shelter", icon: Tent, tone: "neutral",
    titleAr: "الإيواء والإعمار", titleEn: "Shelter & rebuilding",
    descAr: "ملاجئ وترميم وإعمار بتراخيص ذكية.", descEn: "Shelter, repair and rebuilding with smart permits." },
  { key: "logistics", icon: Truck, tone: "primary",
    titleAr: "اللوجستيات والنقل", titleEn: "Logistics & transport",
    descAr: "معابر وأساطيل وقوافل، مع تتبّع GPS مدمج.", descEn: "Crossings, fleets and convoys, with embedded GPS tracking." },
  { key: "security", icon: Shield, tone: "neutral",
    titleAr: "الأمن والحماية", titleEn: "Security & protection",
    descAr: "تأمين المواقع والأفراد والمهام الحساسة.", descEn: "Securing sites, people and sensitive missions." },
  { key: "digital", icon: Fingerprint, tone: "gold",
    titleAr: "الأنظمة الرقمية السيادية", titleEn: "Sovereign digital systems",
    descAr: "ما لا يملكه أحد سوانا: الطبقة الرقمية فوق كل خدمة.", descEn: "What no field provider has: the digital layer above every service." },
  { key: "media", icon: Camera, tone: "primary",
    titleAr: "الإعلام والتوعية", titleEn: "Media & awareness",
    descAr: "توثيق ميداني وتوعية وتدريب وإنتاج.", descEn: "Field documentation, awareness, training and production." },
  { key: "infra", icon: Building, tone: "neutral",
    titleAr: "التأجير والبنية التحتية", titleEn: "Rental & infrastructure",
    descAr: "مكاتب ومستودعات وطاقة واتصالات.", descEn: "Offices, warehousing, power and connectivity." },
  { key: "crisis", icon: Siren, tone: "primary",
    titleAr: "الأزمات والطوارئ", titleEn: "Crisis & emergency",
    descAr: "استجابة لحظية تعمل حتى دون إنترنت.", descEn: "Instant response that works even offline." },
];

/* ── Services ─────────────────────────────────────────────────────────────── */
export const OFFERINGS: Offering[] = [
  // Food & nutrition
  { slug: "food-parcels", category: "food", icon: UtensilsCrossed,
    titleAr: "الطرود الغذائية الشاملة", titleEn: "Comprehensive food parcels",
    shortAr: "حبوب جافة ومنتجات أساسية لكل عائلة.", shortEn: "Dry staples and essentials for every family.",
    edgeAr: "كل طرد له رقم تتبّع على السجلّ العلني — من المخزن حتى العائلة.", edgeEn: "Every parcel carries a ledger tracking ID — from warehouse to family.",
    systemHref: "/ledger" },
  { slug: "community-kitchens", category: "food", icon: ChefHat,
    titleAr: "الوجبات الساخنة والمطابخ المجتمعية", titleEn: "Hot meals & community kitchens",
    shortAr: "طبخ مجتمعي كبير وإنقاذ غذاء.", shortEn: "Large-scale community cooking and food rescue.",
    edgeAr: "جدولة التوزيع عبر «دوري» تمنع الازدحام والازدواج.", edgeEn: "Distribution scheduled via Dawri — no crowding, no duplication.",
    systemHref: "/dawri" },
  { slug: "fresh-baskets", category: "food", icon: Apple,
    titleAr: "سلال الخضار والمنتجات الطازجة", titleEn: "Fresh vegetable baskets",
    shortAr: "من المزرعة إلى الطاولة.", shortEn: "From farm to table.",
    edgeAr: "سلسلة توريد شفافة موثّقة المصدر والمسار.", edgeEn: "A transparent supply chain with documented source and route." },
  { slug: "specialized-parcels", category: "food", icon: Baby,
    titleAr: "طرود متخصّصة: الأطفال وكبار السن وذوو الإعاقة والمرأة", titleEn: "Specialized parcels: children, elderly, disabled, women",
    shortAr: "تغذية وأدوات مصمّمة لكل فئة.", shortEn: "Nutrition and tools tailored to each group.",
    edgeAr: "مطابقة الاحتياج بالحالة عبر ملف «هويتي» الموثّق.", edgeEn: "Need matched to case via the verified Howeity profile.",
    systemHref: "/howeity" },
  { slug: "therapeutic-nutrition", category: "food", icon: HeartPulse,
    titleAr: "التغذية العلاجية للحالات الحرجة", titleEn: "Therapeutic nutrition for critical cases",
    shortAr: "دعم غذائي مكثّف لسوء التغذية.", shortEn: "Intensive nutritional support for malnutrition.",
    edgeAr: "إحالة مرتبطة بالملف الطبي وأولويات الفرز.", edgeEn: "Referral linked to the medical file and triage priority." },

  // WASH
  { slug: "water-distribution", category: "wash", icon: Droplets,
    titleAr: "توزيع مياه الشرب", titleEn: "Drinking-water distribution",
    shortAr: "ناقلات مياه وتوزيع طارئ.", shortEn: "Water tankers and emergency distribution.",
    edgeAr: "كل ناقلة مُتتبَّعة بـGPS مُسجَّل على السجلّ.", edgeEn: "Each tanker GPS-tracked and recorded on the ledger.",
    systemHref: "/ledger" },
  { slug: "purification-stations", category: "wash", icon: Filter,
    titleAr: "محطات تنقية المياه", titleEn: "Water purification stations",
    shortAr: "أنظمة RO وتحلية المياه المالحة.", shortEn: "RO systems and desalination.",
    edgeAr: "قياسات الجودة منشورة ومُدقَّقة دوريًا.", edgeEn: "Quality readings published and audited on a cycle." },
  { slug: "wells", category: "wash", icon: Waves,
    titleAr: "حفر وإصلاح الآبار", titleEn: "Well drilling & repair",
    shortAr: "مسح جيولوجي وحفر عميق.", shortEn: "Geological survey and deep drilling.",
    edgeAr: "سجلّ جيولوجي رقمي لكل بئر، قابل للتدقيق.", edgeEn: "A digital geological log per well, auditable." },
  { slug: "sewage", category: "wash", icon: Wrench,
    titleAr: "إصلاح شبكات الصرف الصحي", titleEn: "Sewage network repair",
    shortAr: "كشف تسرّب وإزالة انسداد.", shortEn: "Leak detection and unblocking.",
    edgeAr: "بلاغات ميدانية موثّقة بالموقع والحالة.", edgeEn: "Field reports documented by location and status." },
  { slug: "hygiene-kits", category: "wash", icon: SprayCan,
    titleAr: "مواد النظافة والصحة التناسلية", titleEn: "Hygiene & menstrual-health kits",
    shortAr: "توزيع كريم بكرامة وخصوصية.", shortEn: "Dignified, private distribution.",
    edgeAr: "توزيع خصوصيّ يحترم الكرامة دون كشف الهوية.", edgeEn: "Private distribution that protects dignity and identity." },

  // Health & medical
  { slug: "medical-supplies", category: "health", icon: Pill,
    titleAr: "المستلزمات والأدوية", titleEn: "Medical supplies & medicines",
    shortAr: "تبريد أدوية وأدوات جراحية.", shortEn: "Cold-chain medicines and surgical tools.",
    edgeAr: "«دوائي» يفحص تضارب الأدوية والجرعات قبل الصرف.", edgeEn: "Dawaee checks drug conflicts and dosages before dispensing.",
    systemHref: "/dawaee" },
  { slug: "mobile-clinics", category: "health", icon: Ambulance,
    titleAr: "عيادات ميدانية متنقّلة", titleEn: "Mobile field clinics",
    shortAr: "رعاية تصل إلى الناس.", shortEn: "Care that comes to people.",
    edgeAr: "مواعيد بلا طوابير عبر «دوري».", edgeEn: "Appointments without queues via Dawri.",
    systemHref: "/dawri" },
  { slug: "epidemic-control", category: "health", icon: Syringe,
    titleAr: "مكافحة الأوبئة والتطعيم", titleEn: "Epidemic control & vaccination",
    shortAr: "حملات تطعيم ومسح وبائي.", shortEn: "Vaccination drives and surveillance.",
    edgeAr: "تغطية مُخطَّطة على خريطة القرار لسدّ الفجوات.", edgeEn: "Coverage planned on the Decision Map to close gaps.",
    systemHref: "/decision-map" },
  { slug: "mental-health", category: "health", icon: Brain,
    titleAr: "الصحة النفسية ودعم الصدمات", titleEn: "Mental health & trauma support",
    shortAr: "دعم نفسي فردي وجماعي.", shortEn: "Individual and group psychosocial support.",
    edgeAr: "إحالة سرّية مرتبطة بموافقة المستفيد.", edgeEn: "Confidential referral bound to beneficiary consent." },
  { slug: "maternal-care", category: "health", icon: ShieldPlus,
    titleAr: "الرعاية التوليدية وصحة الأم", titleEn: "Maternal & obstetric care",
    shortAr: "متابعة الحمل والولادة الآمنة.", shortEn: "Pregnancy follow-up and safe delivery.",
    edgeAr: "ملف صحي متصل عبر «هويتي» يتبع الأم أينما ذهبت.", edgeEn: "A connected health file via Howeity that follows the mother anywhere.",
    systemHref: "/howeity" },

  // Shelter & rebuilding
  { slug: "emergency-shelter", category: "shelter", icon: Tent,
    titleAr: "نشر المخيمات والملاجئ الطارئة", titleEn: "Emergency camps & shelters",
    shortAr: "نشر سريع وهياكل جاهزة.", shortEn: "Rapid deployment and prefab structures.",
    edgeAr: "السعة والاحتياج مُحدَّثان حيًّا على الخريطة العامة.", edgeEn: "Capacity and needs updated live on the public map." },
  { slug: "shelter-centers", category: "shelter", icon: Home,
    titleAr: "تجهيز مراكز الإيواء", titleEn: "Equipping shelter centers",
    shortAr: "طاقة شمسية وتدفئة وتبريد.", shortEn: "Solar power, heating and cooling.",
    edgeAr: "جرد الموارد منشور لتنسيق الإمداد بين المراكز.", edgeEn: "Resource inventory published to coordinate supply across centers." },
  { slug: "home-repair", category: "shelter", icon: Hammer,
    titleAr: "إصلاح وترميم المنازل المتضرّرة", titleEn: "Repair of damaged homes",
    shortAr: "ترميم الأضرار الجزئية لإعادة السكن.", shortEn: "Repairing partial damage to restore habitability.",
    edgeAr: "تقييم الضرر موثّق بالصور والإحداثيات.", edgeEn: "Damage assessment documented with photos and coordinates." },
  { slug: "rebuild-permits", category: "shelter", icon: Building2,
    titleAr: "الإعمار الكامل بتراخيص ذكية", titleEn: "Full rebuilding with smart permits",
    shortAr: "تخطيط عمراني وتراخيص بالخرائط.", shortEn: "Urban planning and map-based permits.",
    edgeAr: "«نظام الإعمار» يصدر تراخيص ذكية قابلة للتدقيق.", edgeEn: "BuildPermit OS issues smart, auditable permits.",
    systemHref: "/rebuild" },
  { slug: "public-facilities", category: "shelter", icon: TreePine,
    titleAr: "تطوير المرافق العامة والمساحات المجتمعية", titleEn: "Public facilities & community spaces",
    shortAr: "مساحات ترفيهية وخدمية.", shortEn: "Recreational and service spaces.",
    edgeAr: "أولويات المشاريع مفتوحة لمقترحات المجلس.", edgeEn: "Project priorities open to council proposals.",
    systemHref: "/council/proposals" },

  // Logistics & transport
  { slug: "truck-coordination", category: "logistics", icon: Truck,
    titleAr: "تنسيق دخول الشاحنات والمعابر", titleEn: "Truck & crossing coordination",
    shortAr: "توثيق جمركي وتفاوض عبر الحدود.", shortEn: "Customs documentation and cross-border negotiation.",
    edgeAr: "كل شحنة مُسجَّلة بختم زمني على السجلّ.", edgeEn: "Every shipment timestamped on the ledger.",
    systemHref: "/ledger" },
  { slug: "safe-fleet", category: "logistics", icon: MapPin,
    titleAr: "أسطول المركبات الآمنة", titleEn: "Safe vehicle fleet",
    shortAr: "إدارة أسطول وتقييم مخاطر المسار.", shortEn: "Fleet management and route-risk assessment.",
    edgeAr: "تتبّع GPS حيّ لكل مركبة على الخريطة.", edgeEn: "Live GPS tracking of every vehicle on the map." },
  { slug: "convoy-security", category: "logistics", icon: ShieldCheck,
    titleAr: "تأمين القوافل الإنسانية والتجارية", titleEn: "Humanitarian & commercial convoy security",
    shortAr: "استطلاع مسار ومرافقة مسلّحة وغير مسلّحة.", shortEn: "Route recon and armed/unarmed escort.",
    edgeAr: "حالة القافلة قابلة للمتابعة من غرفة الثقة.", edgeEn: "Convoy status followable from the Trust Room.",
    systemHref: "/trust-room" },
  { slug: "equipment-rental", category: "logistics", icon: Cog,
    titleAr: "تأجير المركبات والمعدات الثقيلة", titleEn: "Vehicle & heavy-equipment rental",
    shortAr: "تأجير قصير وطويل الأمد.", shortEn: "Short- and long-term rental.",
    edgeAr: "توافر المعدات منشور لمنع التعطّل والازدواج.", edgeEn: "Equipment availability published to prevent idle time and overlap." },
  { slug: "road-rehab", category: "logistics", icon: Construction,
    titleAr: "إعادة تأهيل الطرق وإزالة الأنقاض", titleEn: "Road rehabilitation & rubble removal",
    shortAr: "إزالة الأنقاض وترميم الحفر.", shortEn: "Rubble clearance and pothole repair.",
    edgeAr: "تقدّم العمل موثّق نقطة بنقطة.", edgeEn: "Work progress documented point by point." },

  // Security & protection
  { slug: "site-security", category: "security", icon: Shield,
    titleAr: "أمن مواقع التوزيع وإدارة الحشود", titleEn: "Distribution-site security & crowd control",
    shortAr: "أمن موقع والسيطرة على الحشود.", shortEn: "Site security and crowd management.",
    edgeAr: "تدفّق التوزيع منظّم مسبقًا عبر «دوري».", edgeEn: "Distribution flow pre-organized via Dawri.",
    systemHref: "/dawri" },
  { slug: "personal-protection", category: "security", icon: UserCheck,
    titleAr: "حماية الأفراد والوفود الدولية", titleEn: "Personal & delegation protection",
    shortAr: "حراسة شخصية ونقل آمن.", shortEn: "Close protection and safe transport.",
    edgeAr: "ترتيبات سرّية مع سجلّ وصول مُدقَّق.", edgeEn: "Confidential arrangements with an audited access log." },
  { slug: "event-security", category: "security", icon: Users,
    titleAr: "أمن الفعاليات والتجمّعات", titleEn: "Event & gathering security",
    shortAr: "تقييم ثغرات وتفتيش وصول.", shortEn: "Vulnerability assessment and access screening.",
    edgeAr: "خطط أمنية موثّقة قابلة للمراجعة.", edgeEn: "Documented, reviewable security plans." },
  { slug: "mission-escort", category: "security", icon: RouteIcon,
    titleAr: "مرافقة المهام الإنسانية الحسّاسة", titleEn: "Sensitive humanitarian-mission escort",
    shortAr: "تأمين تحرّك الفرق الميدانية.", shortEn: "Securing field-team movement.",
    edgeAr: "مسارات مُخطَّطة على خريطة القرار.", edgeEn: "Routes planned on the Decision Map.",
    systemHref: "/decision-map" },

  // Sovereign digital systems (the exclusive layer)
  { slug: "howeity", category: "digital", icon: Fingerprint,
    titleAr: "هويتي — الهوية الرقمية اللامركزية", titleEn: "Howeity — decentralized digital identity",
    shortAr: "هوية W3C VC تُسترجَع حتى دون إنترنت.", shortEn: "W3C-VC identity, recoverable even offline.",
    edgeAr: "هوية سيادية يملكها صاحبها لا أي خادم.", edgeEn: "A sovereign identity its owner holds — not any server.",
    systemHref: "/howeity" },
  { slug: "dawaee", category: "digital", icon: Pill,
    titleAr: "دوائي — تتبّع الأدوية وفحص التضارب", titleEn: "Dawaee — medicine tracking & conflict checks",
    shortAr: "جرعات وتفاعلات وتنبيهات سلامة.", shortEn: "Dosage, interaction and safety alerts.",
    edgeAr: "أمان دوائي رقمي لا يقدّمه أي مزوّد ميداني.", edgeEn: "Digital medication safety no field provider offers.",
    systemHref: "/dawaee" },
  { slug: "dawri", category: "digital", icon: ListOrdered,
    titleAr: "دوري — الطوابير الرقمية", titleEn: "Dawri — digital queues",
    shortAr: "مواعيد عادلة للعيادات والخدمات.", shortEn: "Fair appointments for clinics and services.",
    edgeAr: "ينهي الازدحام والمحسوبية في التوزيع.", edgeEn: "Ends crowding and favoritism in distribution.",
    systemHref: "/dawri" },
  { slug: "buildpermit", category: "digital", icon: FileStack,
    titleAr: "نظام الإعمار — تراخيص ذكية", titleEn: "BuildPermit OS — smart permits",
    shortAr: "تراخيص بناء بالخرائط قابلة للتدقيق.", shortEn: "Map-based, auditable building permits.",
    edgeAr: "حوكمة إعمار شفافة من اليوم الأول.", edgeEn: "Transparent rebuilding governance from day one.",
    systemHref: "/rebuild" },
  { slug: "vault", category: "digital", icon: Lock,
    titleAr: "خزنة المستندات — تشفير صفري المعرفة", titleEn: "Vault — zero-knowledge document store",
    shortAr: "وثائق وهويات مشفّرة بيدك وحدك.", shortEn: "Documents and IDs encrypted in your hands alone.",
    edgeAr: "لا أحد — ولا نحن — يقرأ خزنتك.", edgeEn: "No one — not even us — can read your vault.",
    systemHref: "/vault" },
  { slug: "ledger", category: "digital", icon: ScrollText,
    titleAr: "السجلّ العلني غير القابل للتعديل", titleEn: "The immutable public ledger",
    shortAr: "كل قرار وكل صرف مختوم بزمنه.", shortEn: "Every decision and distribution timestamped.",
    edgeAr: "الشفافية كبنية، لا كوعد.", edgeEn: "Transparency as infrastructure, not a promise.",
    systemHref: "/ledger" },
  { slug: "trust-room", category: "digital", icon: Handshake,
    titleAr: "غرفة الثقة", titleEn: "The Trust Room",
    shortAr: "مستجيبون موثّقون وإجراءات مدقّقة.", shortEn: "Verified responders and audited actions.",
    edgeAr: "تصل المساعدة بالدليل، لا بالشائعة.", edgeEn: "Aid arrives with proof, not rumor.",
    systemHref: "/trust-room" },
  { slug: "api", category: "digital", icon: Code2,
    titleAr: "واجهة برمجية للتكامل المؤسسي", titleEn: "Integration API for institutions",
    shortAr: "تكامل مع الأمم المتحدة والمنظمات.", shortEn: "Integrate with the UN and partner organizations.",
    edgeAr: "طبقة بروتوكول مفتوحة للحوكمة الإنسانية.", edgeEn: "An open protocol layer for humanitarian governance.",
    systemHref: "/for-partners" },

  // Media & awareness
  { slug: "media-production", category: "media", icon: Camera,
    titleAr: "الإنتاج الإعلامي والتوثيق الميداني", titleEn: "Media production & field documentation",
    shortAr: "تصوير ومونتاج وسيناريو موثّق.", shortEn: "Filming, editing and documented scripting.",
    edgeAr: "توثيق مرتبط بالحدث على السجلّ، يصعب تزويره.", edgeEn: "Documentation tied to the event on the ledger — hard to fake." },
  { slug: "social-media", category: "media", icon: Share2,
    titleAr: "إدارة وسائل التواصل الاجتماعي", titleEn: "Social-media management",
    shortAr: "تقويم محتوى وإدارة مشاركة.", shortEn: "Content calendar and engagement management.",
    edgeAr: "روابط مباشرة لصفحات الإثبات الرسمية.", edgeEn: "Direct links to official proof pages." },
  { slug: "awareness", category: "media", icon: Megaphone,
    titleAr: "حملات التوعية المجتمعية", titleEn: "Community-awareness campaigns",
    shortAr: "تخطيط استراتيجي وفعاليات.", shortEn: "Strategic planning and events.",
    edgeAr: "وصول مُقاس وأثر مُبلَّغ علنًا.", edgeEn: "Measured reach and publicly reported impact." },
  { slug: "training", category: "media", icon: GraduationCap,
    titleAr: "ورش التدريب وبناء القدرات", titleEn: "Training & capacity-building",
    shortAr: "تطوير مناهج ولوجستيات.", shortEn: "Curriculum development and logistics.",
    edgeAr: "شهادات قابلة للتحقّق عبر «هويتي».", edgeEn: "Verifiable certificates via Howeity.",
    systemHref: "/howeity" },
  { slug: "printing", category: "media", icon: Printer,
    titleAr: "الطباعة والتصميم والإعلان", titleEn: "Printing, design & advertising",
    shortAr: "طباعة كبيرة وبروشورات وهوية.", shortEn: "Large-format printing, brochures and branding.",
    edgeAr: "إنتاج متّسق مع الهوية البصرية الرسمية.", edgeEn: "Production consistent with the official visual identity." },

  // Rental & infrastructure
  { slug: "office-rental", category: "infra", icon: Building,
    titleAr: "تأجير المكاتب والعقارات", titleEn: "Office & property rental",
    shortAr: "تفاوض إيجارات وتسكين.", shortEn: "Lease negotiation and placement.",
    edgeAr: "عقود موثّقة بسجلّ وصول واضح.", edgeEn: "Documented contracts with a clear access log." },
  { slug: "warehousing", category: "infra", icon: Warehouse,
    titleAr: "مستودعات ووحدات تخزين مبرّدة", titleEn: "Warehousing & cold-storage units",
    shortAr: "تخزين آمن وسلسلة تبريد.", shortEn: "Secure storage and cold chain.",
    edgeAr: "جرد المخزون منشور لتنسيق الإمداد.", edgeEn: "Inventory published to coordinate supply.",
    systemHref: "/marketplace" },
  { slug: "power", category: "infra", icon: Zap,
    titleAr: "مولّدات الطاقة والألواح الشمسية", titleEn: "Power generators & solar panels",
    shortAr: "طاقة طارئة ومستدامة.", shortEn: "Emergency and sustainable power.",
    edgeAr: "تجميع الطلب لخفض الكلفة عبر السوق.", edgeEn: "Demand pooled to cut cost via the marketplace.",
    systemHref: "/marketplace" },
  { slug: "internet", category: "infra", icon: Wifi,
    titleAr: "استعادة شبكات الإنترنت والاتصالات", titleEn: "Internet & connectivity restoration",
    shortAr: "تشخيص شبكة وتكوين راوتر.", shortEn: "Network diagnostics and router configuration.",
    edgeAr: "يكمل المزامنة عبر الأقمار حين تنقطع الشبكة.", edgeEn: "Complements satellite sync when networks fail." },
  { slug: "workspaces", category: "infra", icon: Laptop,
    titleAr: "إنشاء مساحات عمل مجتمعية ذكية", titleEn: "Smart community workspaces",
    shortAr: "تصميم داخلي وتقنية ذكية.", shortEn: "Interior design and smart technology.",
    edgeAr: "وصول مُدار عبر هويات موثّقة.", edgeEn: "Access managed through verified identities." },

  // Crisis & emergency
  { slug: "rapid-response", category: "crisis", icon: Siren,
    titleAr: "الاستجابة الطارئة في 30 ثانية", titleEn: "30-second emergency response",
    shortAr: "طلب مساعدة صوتي دون حساب.", shortEn: "Voice aid request, no account needed.",
    edgeAr: "أسرع طريق للمساعدة، يراجعه إنسان.", edgeEn: "The fastest path to help — reviewed by a human.",
    systemHref: "/request-aid" },
  { slug: "satellite-sync", category: "crisis", icon: Satellite,
    titleAr: "مزامنة الأقمار الاصطناعية دون إنترنت", titleEn: "Offline satellite synchronization",
    shortAr: "يعمل النظام حين تنقطع الشبكة.", shortEn: "The system keeps working when networks drop.",
    edgeAr: "استمرارية لا يقدّمها أي منافس ميداني.", edgeEn: "Continuity no field competitor provides." },
  { slug: "silent-mode", category: "crisis", icon: EyeOff,
    titleAr: "وضع الأزمة الصامت", titleEn: "Silent crisis mode",
    shortAr: "وصول للمساعدة دون تسجيل بيانات.", shortEn: "Reach aid without recording data.",
    edgeAr: "حماية للأكثر هشاشة في أخطر الظروف.", edgeEn: "Protection for the most vulnerable in the gravest conditions." },
  { slug: "ai-triage", category: "crisis", icon: Cpu,
    titleAr: "الفرز الطبي الذكي بالذكاء الاصطناعي", titleEn: "AI-assisted medical triage",
    shortAr: "ترتيب الأولويات حسب الخطورة.", shortEn: "Prioritization by severity.",
    edgeAr: "قرار مدعوم بالذكاء، شفّاف وقابل للمراجعة.", edgeEn: "An AI-supported decision — transparent and reviewable." },
];

export function offeringsByCategory(key: OfferingCategoryKey): Offering[] {
  return OFFERINGS.filter((o) => o.category === key);
}
