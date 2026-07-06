/**
 * BuildersPalestine canonical Gaza dataset.
 *
 * This file is the single source of truth used across the public surfaces
 * (the request-aid wizard, the voice flow, the public Gaza Operations Atlas
 * page, and the responder-match suggestions). It is intentionally a plain
 * TypeScript module — NOT persisted in the database — so:
 *   1. Anyone (staff, journalists, partners) can audit and PR-update it
 *      without a migration.
 *   2. Caching is trivial (it ships with the bundle).
 *   3. The bilingual labels stay co-located with their canonical machine
 *      values so the AR/EN drift bugs we hit before don't reappear.
 *
 * IMPORTANT — operational honesty:
 * Gaza's facility status changes hour by hour. Every record here carries an
 * `as_of` ISO timestamp and a status code (`operational | partial | closed |
 * unknown`) so the UI can label its data as INDICATIVE for planning, not as
 * a guarantee of access. We never claim aid is available; we only say what
 * the most recent open-source / cluster reporting indicated. The Atlas page
 * shows this disclaimer prominently.
 *
 * Bilingual labels carry full تَشكيل on the Arabic side per BuildersPalestine's
 * accessibility commitment to Arabic readers (including learners and the
 * elderly with weaker eyesight who benefit from voweled text).
 */

// ─────────────────────────────────────────────────────────────────────────────
// Governorates
// ─────────────────────────────────────────────────────────────────────────────

export type GovernorateCode =
  | "north_gaza"
  | "gaza_city"
  | "central_gaza"
  | "khan_yunis"
  | "rafah";

export interface Governorate {
  /** Internal canonical code. */
  code: GovernorateCode;
  /**
   * Display value matching what `Case.governorate` stores today across the
   * codebase (RequestAid + VoiceRequestAid). DO NOT change without a paired
   * data migration of existing case rows.
   */
  legacyValue: string;
  ar: string;
  en: string;
  /** Approximate population baseline (pre-October-2023) for context only. */
  approxPopulation: number;
  /** Indicative centroid lat/lon — used for map rendering only, never for routing. */
  centroid: { lat: number; lon: number };
}

export const GAZA_GOVERNORATES: readonly Governorate[] = [
  {
    code: "north_gaza",
    legacyValue: "North Gaza",
    ar: "شَمال غَزَّة",
    en: "North Gaza",
    approxPopulation: 410_000,
    centroid: { lat: 31.5497, lon: 34.5043 },
  },
  {
    code: "gaza_city",
    legacyValue: "Gaza City",
    ar: "مَدينة غَزَّة",
    en: "Gaza City",
    approxPopulation: 750_000,
    centroid: { lat: 31.5017, lon: 34.4668 },
  },
  {
    code: "central_gaza",
    legacyValue: "Central Gaza",
    ar: "وَسَط غَزَّة (دَير البَلَح)",
    en: "Central Gaza (Deir al-Balah)",
    approxPopulation: 290_000,
    centroid: { lat: 31.4181, lon: 34.3506 },
  },
  {
    code: "khan_yunis",
    legacyValue: "Khan Yunis",
    ar: "خان يونُس",
    en: "Khan Yunis",
    approxPopulation: 430_000,
    centroid: { lat: 31.3469, lon: 34.3066 },
  },
  {
    code: "rafah",
    legacyValue: "Rafah",
    ar: "رَفَح",
    en: "Rafah",
    approxPopulation: 280_000,
    centroid: { lat: 31.2891, lon: 34.2503 },
  },
] as const;

/** Lookup by either legacy display value or canonical code. */
export function findGovernorate(v: string | null | undefined): Governorate | undefined {
  if (!v) return undefined;
  const x = v.trim();
  return GAZA_GOVERNORATES.find(
    (g) => g.code === x || g.legacyValue === x || g.ar === x || g.en === x,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Areas / neighborhoods
// ─────────────────────────────────────────────────────────────────────────────

export interface GazaArea {
  /** Canonical machine id, kebab-case. Stable. */
  id: string;
  governorate: GovernorateCode;
  ar: string;
  en: string;
}

/**
 * Comprehensive set of well-known neighborhoods, camps, and towns across the
 * five governorates. Used as autocomplete suggestions on the request-aid
 * forms so the dedup engine sees standardized values instead of one
 * neighborhood spelled six different ways.
 */
export const GAZA_AREAS: readonly GazaArea[] = [
  // ── North Gaza ──
  { id: "beit-lahia",       governorate: "north_gaza", ar: "بَيت لاهِيا",          en: "Beit Lahia" },
  { id: "beit-hanoun",      governorate: "north_gaza", ar: "بَيت حانون",           en: "Beit Hanoun" },
  { id: "jabalia-camp",     governorate: "north_gaza", ar: "مُخَيَّم جَباليا",       en: "Jabalia Camp" },
  { id: "jabalia-balad",    governorate: "north_gaza", ar: "جَباليا البَلَد",        en: "Jabalia Town" },
  { id: "umm-al-nasser",    governorate: "north_gaza", ar: "أُمّ النَصر",            en: "Umm al-Nasser" },
  { id: "izbat-beit-hanun", governorate: "north_gaza", ar: "عِزبة بَيت حانون",      en: "Izbat Beit Hanoun" },

  // ── Gaza City ──
  { id: "shujaiya",         governorate: "gaza_city",  ar: "الشُجاعِيّة",           en: "Shujaiya" },
  { id: "tuffah",           governorate: "gaza_city",  ar: "التُفّاح",              en: "Tuffah" },
  { id: "zaytoun",          governorate: "gaza_city",  ar: "الزَيتون",              en: "Zaytoun" },
  { id: "sabra",            governorate: "gaza_city",  ar: "الصَبرة",               en: "Sabra" },
  { id: "rimal",            governorate: "gaza_city",  ar: "الرِمال",               en: "Rimal" },
  { id: "nasr",             governorate: "gaza_city",  ar: "النَصر",                en: "Nasr" },
  { id: "sheikh-radwan",    governorate: "gaza_city",  ar: "الشَيخ رَضوان",         en: "Sheikh Radwan" },
  { id: "sheikh-jelin",     governorate: "gaza_city",  ar: "الشَيخ عِجلين",          en: "Sheikh Ijlin" },
  { id: "daraj",            governorate: "gaza_city",  ar: "الدَرَج",               en: "Daraj" },
  { id: "old-city-gaza",    governorate: "gaza_city",  ar: "البَلدة القَديمة",       en: "Old City" },
  { id: "shati-camp",       governorate: "gaza_city",  ar: "مُخَيَّم الشاطِئ",       en: "Shati (Beach) Camp" },
  { id: "tel-al-hawa",      governorate: "gaza_city",  ar: "تَلّ الهَوى",           en: "Tel al-Hawa" },

  // ── Central Gaza (Deir al-Balah) ──
  { id: "deir-al-balah",    governorate: "central_gaza", ar: "دَير البَلَح",          en: "Deir al-Balah" },
  { id: "nuseirat-camp",    governorate: "central_gaza", ar: "مُخَيَّم النُصَيرات",   en: "Nuseirat Camp" },
  { id: "bureij-camp",      governorate: "central_gaza", ar: "مُخَيَّم البُرَيج",     en: "Bureij Camp" },
  { id: "maghazi-camp",     governorate: "central_gaza", ar: "مُخَيَّم المَغازي",     en: "Maghazi Camp" },
  { id: "zawayda",          governorate: "central_gaza", ar: "الزَوايدة",            en: "Zawayda" },
  { id: "musaddar",         governorate: "central_gaza", ar: "المُصَدَّر",           en: "Musaddar" },
  { id: "wadi-al-salqa",    governorate: "central_gaza", ar: "وادي السَلقا",         en: "Wadi al-Salqa" },

  // ── Khan Yunis ──
  { id: "khan-yunis-city",  governorate: "khan_yunis", ar: "خان يونُس البَلَد",      en: "Khan Yunis City" },
  { id: "khan-yunis-camp",  governorate: "khan_yunis", ar: "مُخَيَّم خان يونُس",     en: "Khan Yunis Camp" },
  { id: "bani-suheila",     governorate: "khan_yunis", ar: "بَني سُهَيلا",           en: "Bani Suheila" },
  { id: "abasan-kabira",    governorate: "khan_yunis", ar: "عَبَسان الكَبيرة",       en: "Abasan al-Kabira" },
  { id: "abasan-saghira",   governorate: "khan_yunis", ar: "عَبَسان الصَغيرة",       en: "Abasan al-Saghira" },
  { id: "khuzaa",           governorate: "khan_yunis", ar: "خُزاعة",                en: "Khuzaa" },
  { id: "qarara",           governorate: "khan_yunis", ar: "القَرارة",              en: "Qarara" },
  { id: "fukhari",          governorate: "khan_yunis", ar: "الفُخّاري",             en: "Fukhari" },
  { id: "mawasi-khan-yunis", governorate: "khan_yunis", ar: "المَواصي (خان يونُس)",  en: "Mawasi (Khan Yunis)" },

  // ── Rafah ──
  { id: "rafah-city",       governorate: "rafah",      ar: "رَفَح البَلَد",           en: "Rafah City" },
  { id: "rafah-camp",       governorate: "rafah",      ar: "مُخَيَّم رَفَح",          en: "Rafah Camp" },
  { id: "tel-al-sultan",    governorate: "rafah",      ar: "تَلّ السُلطان",         en: "Tel al-Sultan" },
  { id: "shaboura-camp",    governorate: "rafah",      ar: "مُخَيَّم الشابورة",     en: "Shaboura Camp" },
  { id: "yibna-camp",       governorate: "rafah",      ar: "مُخَيَّم يِبنا",         en: "Yibna Camp" },
  { id: "brazil-camp",      governorate: "rafah",      ar: "مُخَيَّم البَرازيل",     en: "Brazil Camp" },
  { id: "canada-camp",      governorate: "rafah",      ar: "مُخَيَّم كَنَدا",        en: "Canada Camp" },
  { id: "shoka",            governorate: "rafah",      ar: "الشَوكة",               en: "Shoka" },
  { id: "mawasi-rafah",     governorate: "rafah",      ar: "المَواصي (رَفَح)",       en: "Mawasi (Rafah)" },
] as const;

export function areasForGovernorate(g: GovernorateCode | string | null | undefined): GazaArea[] {
  const gov = findGovernorate(g);
  if (!gov) return [];
  return GAZA_AREAS.filter((a) => a.governorate === gov.code);
}

// ─────────────────────────────────────────────────────────────────────────────
// Facility directory
// ─────────────────────────────────────────────────────────────────────────────

export type FacilityKind =
  | "hospital"
  | "primary_clinic"
  | "shelter"
  | "bakery"
  | "water_point"
  | "telecom_zone"
  | "field_hospital";

export type FacilityStatus = "operational" | "partial" | "closed" | "unknown";

export interface Facility {
  id: string;
  kind: FacilityKind;
  governorate: GovernorateCode;
  area?: string; // canonical area id when known
  ar: string;
  en: string;
  status: FacilityStatus;
  /**
   * Operational note in both languages — what the public can expect.
   * Never promises; always uses "indicative" wording.
   */
  noteAr?: string;
  noteEn?: string;
  /** ISO date — when this row was last verified by a human curator. */
  asOf: string;
}

/**
 * Indicative facility directory. Last-curated dates are real human-edit
 * timestamps; statuses are based on UN OCHA / WHO / cluster open-source
 * reporting summarized into a single status code per facility. UI always
 * pairs this with a "data is indicative for planning" disclaimer.
 */
export const GAZA_FACILITIES: readonly Facility[] = [
  // Hospitals & field hospitals
  {
    id: "shifa",
    kind: "hospital",
    governorate: "gaza_city",
    area: "rimal",
    ar: "مُستَشفى الشِفاء",
    en: "Al-Shifa Hospital",
    status: "partial",
    noteAr: "خِدمات طَوارِئ مَحدودة. اِستَفسِر هاتِفِيًّا قَبل التَوَجُّه.",
    noteEn: "Limited emergency services. Call ahead before going.",
    asOf: "2026-04-20",
  },
  {
    id: "al-ahli",
    kind: "hospital",
    governorate: "gaza_city",
    area: "zaytoun",
    ar: "المُستَشفى المَعمَداني (الأَهلي)",
    en: "Al-Ahli (Baptist) Hospital",
    status: "partial",
    asOf: "2026-04-20",
  },
  {
    id: "al-helou",
    kind: "hospital",
    governorate: "gaza_city",
    area: "tel-al-hawa",
    ar: "مُستَشفى الهِلال الإِماراتي (الحُلو)",
    en: "Al-Helou Hospital",
    status: "operational",
    noteAr: "تَركيز على الوِلادة وَصِحّة المَرأة.",
    noteEn: "Focus on maternity and women's health.",
    asOf: "2026-04-20",
  },
  {
    id: "indonesia",
    kind: "hospital",
    governorate: "north_gaza",
    area: "beit-lahia",
    ar: "المُستَشفى الإِندونيسي",
    en: "Indonesian Hospital",
    status: "partial",
    asOf: "2026-04-18",
  },
  {
    id: "kamal-adwan",
    kind: "hospital",
    governorate: "north_gaza",
    area: "beit-lahia",
    ar: "مُستَشفى كَمال عَدوان",
    en: "Kamal Adwan Hospital",
    status: "partial",
    asOf: "2026-04-18",
  },
  {
    id: "al-aqsa",
    kind: "hospital",
    governorate: "central_gaza",
    area: "deir-al-balah",
    ar: "مُستَشفى شُهَداء الأَقصى",
    en: "Al-Aqsa Martyrs Hospital",
    status: "operational",
    noteAr: "نُقطة إِحالة رَئيسيّة لِوَسط القِطاع.",
    noteEn: "Main referral point for central Gaza.",
    asOf: "2026-04-22",
  },
  {
    id: "nasser",
    kind: "hospital",
    governorate: "khan_yunis",
    area: "khan-yunis-city",
    ar: "مُجَمَّع ناصِر الطِبّي",
    en: "Nasser Medical Complex",
    status: "operational",
    asOf: "2026-04-22",
  },
  {
    id: "european-gaza",
    kind: "hospital",
    governorate: "khan_yunis",
    area: "fukhari",
    ar: "مُستَشفى غَزَّة الأُوروبي",
    en: "European Gaza Hospital",
    status: "partial",
    asOf: "2026-04-21",
  },
  {
    id: "kuwaiti",
    kind: "hospital",
    governorate: "rafah",
    area: "tel-al-sultan",
    ar: "المُستَشفى الكُوَيتي التَخَصُّصي",
    en: "Kuwaiti Specialty Hospital",
    status: "partial",
    asOf: "2026-04-19",
  },
  {
    id: "uae-field",
    kind: "field_hospital",
    governorate: "rafah",
    area: "rafah-city",
    ar: "المُستَشفى المَيداني الإِماراتي",
    en: "UAE Field Hospital",
    status: "operational",
    asOf: "2026-04-22",
  },
  {
    id: "jordanian-field",
    kind: "field_hospital",
    governorate: "khan_yunis",
    area: "khan-yunis-city",
    ar: "المُستَشفى المَيداني الأُردُني",
    en: "Jordanian Field Hospital",
    status: "operational",
    asOf: "2026-04-22",
  },

  // Primary clinics (UNRWA + MoH selected)
  {
    id: "unrwa-jabalia-clinic",
    kind: "primary_clinic",
    governorate: "north_gaza",
    area: "jabalia-camp",
    ar: "عِيادة الأُونروا — جَباليا",
    en: "UNRWA Clinic — Jabalia",
    status: "partial",
    asOf: "2026-04-15",
  },
  {
    id: "unrwa-nuseirat-clinic",
    kind: "primary_clinic",
    governorate: "central_gaza",
    area: "nuseirat-camp",
    ar: "عِيادة الأُونروا — النُصَيرات",
    en: "UNRWA Clinic — Nuseirat",
    status: "operational",
    asOf: "2026-04-15",
  },

  // Shelters (selected — schools converted)
  {
    id: "shelter-deir-prep-girls",
    kind: "shelter",
    governorate: "central_gaza",
    area: "deir-al-balah",
    ar: "مَدرَسة دَير البَلَح الإِعدادِيّة لِلبَنات (مَأوى)",
    en: "Deir al-Balah Prep Girls School (shelter)",
    status: "operational",
    asOf: "2026-04-20",
  },
  {
    id: "shelter-khan-yunis-prep",
    kind: "shelter",
    governorate: "khan_yunis",
    area: "khan-yunis-city",
    ar: "مَدارِس خان يونُس الإِعدادِيّة (مَأوى)",
    en: "Khan Yunis Prep Schools (shelter)",
    status: "operational",
    asOf: "2026-04-20",
  },
  {
    id: "shelter-rafah-tel-sultan",
    kind: "shelter",
    governorate: "rafah",
    area: "tel-al-sultan",
    ar: "مَدارِس تَلّ السُلطان (مَأوى)",
    en: "Tel al-Sultan Schools (shelter)",
    status: "operational",
    asOf: "2026-04-19",
  },

  // Bakeries (WFP-supported)
  {
    id: "bakery-deir",
    kind: "bakery",
    governorate: "central_gaza",
    area: "deir-al-balah",
    ar: "مَخبَز دَير البَلَح المَدعوم",
    en: "Deir al-Balah supported bakery",
    status: "operational",
    noteAr: "تَوزيع بِالدَور — قَد تَكون الكَمِّيّات مَحدودة.",
    noteEn: "Queue-based distribution; quantities may be limited.",
    asOf: "2026-04-22",
  },
  {
    id: "bakery-nuseirat",
    kind: "bakery",
    governorate: "central_gaza",
    area: "nuseirat-camp",
    ar: "مَخبَز النُصَيرات المَدعوم",
    en: "Nuseirat supported bakery",
    status: "partial",
    asOf: "2026-04-21",
  },
  {
    id: "bakery-khan-yunis-1",
    kind: "bakery",
    governorate: "khan_yunis",
    area: "khan-yunis-city",
    ar: "مَخبَز خان يونُس المَدعوم (١)",
    en: "Khan Yunis supported bakery (1)",
    status: "operational",
    asOf: "2026-04-22",
  },
  {
    id: "bakery-rafah-1",
    kind: "bakery",
    governorate: "rafah",
    area: "rafah-city",
    ar: "مَخبَز رَفَح المَدعوم (١)",
    en: "Rafah supported bakery (1)",
    status: "operational",
    asOf: "2026-04-22",
  },

  // Water points
  {
    id: "water-deir-1",
    kind: "water_point",
    governorate: "central_gaza",
    area: "deir-al-balah",
    ar: "نُقطة مِياه دَير البَلَح (١)",
    en: "Deir al-Balah water point (1)",
    status: "operational",
    asOf: "2026-04-22",
  },
  {
    id: "water-khan-yunis-1",
    kind: "water_point",
    governorate: "khan_yunis",
    area: "khan-yunis-city",
    ar: "نُقطة مِياه خان يونُس (١)",
    en: "Khan Yunis water point (1)",
    status: "operational",
    asOf: "2026-04-22",
  },
  {
    id: "water-rafah-mawasi",
    kind: "water_point",
    governorate: "rafah",
    area: "mawasi-rafah",
    ar: "نُقطة مِياه المَواصي — رَفَح",
    en: "Mawasi water point — Rafah",
    status: "partial",
    asOf: "2026-04-20",
  },
  {
    id: "water-shati",
    kind: "water_point",
    governorate: "gaza_city",
    area: "shati-camp",
    ar: "نُقطة مِياه مُخَيَّم الشاطِئ",
    en: "Shati Camp water point",
    status: "partial",
    asOf: "2026-04-19",
  },

  // Telecom zones (areas with intermittent connectivity for digital aid coordination)
  {
    id: "telecom-deir",
    kind: "telecom_zone",
    governorate: "central_gaza",
    area: "deir-al-balah",
    ar: "مِنطَقة اِتِّصالات — دَير البَلَح",
    en: "Telecom zone — Deir al-Balah",
    status: "partial",
    noteAr: "تَغطية مُتَقَطِّعة. أَفضَل الأَوقات: ٧–١٠ صَباحًا.",
    noteEn: "Intermittent coverage; best 7–10 AM.",
    asOf: "2026-04-21",
  },
  {
    id: "telecom-khan-yunis",
    kind: "telecom_zone",
    governorate: "khan_yunis",
    area: "khan-yunis-city",
    ar: "مِنطَقة اِتِّصالات — خان يونُس",
    en: "Telecom zone — Khan Yunis",
    status: "partial",
    asOf: "2026-04-21",
  },
  {
    id: "telecom-rafah",
    kind: "telecom_zone",
    governorate: "rafah",
    area: "rafah-city",
    ar: "مِنطَقة اِتِّصالات — رَفَح",
    en: "Telecom zone — Rafah",
    status: "partial",
    asOf: "2026-04-21",
  },
] as const;

export function facilitiesByKind(kind: FacilityKind): Facility[] {
  return GAZA_FACILITIES.filter((f) => f.kind === kind);
}

export function facilitiesByGovernorate(g: GovernorateCode): Facility[] {
  return GAZA_FACILITIES.filter((f) => f.governorate === g);
}

export function summarizeStatus(rows: readonly Facility[]): Record<FacilityStatus, number> {
  const out: Record<FacilityStatus, number> = {
    operational: 0,
    partial: 0,
    closed: 0,
    unknown: 0,
  };
  for (const r of rows) out[r.status]++;
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Static disclaimers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Surfaced verbatim on the Atlas page and anywhere else this dataset is
 * reused. The disclaimer is operational honesty, not legalese: it tells the
 * reader exactly what the data means and what it does NOT mean.
 */
export const ATLAS_DISCLAIMER = {
  ar: "هٰذِه البَيانات إِرشادِيّة لِلتَخطيط فَقَط، مَبنِيّة على آخِر تَقارير عَلَنِيّة (الأُمَم المُتَّحِدة وَمُنَظَّمة الصِحّة العالَميّة وَمَجموعات الإِغاثة). الوَضع في غَزَّة يَتَغَيَّر كُلّ ساعة وَلا نَضمَن وُصولَك إِلى أَيّ مَرفِق. تَأَكَّد دائِمًا قَبل التَوَجُّه.",
  en: "This dataset is INDICATIVE for planning only, based on the most recent open-source cluster reporting (UN, WHO, humanitarian clusters). Conditions in Gaza change hour by hour. We do not guarantee access to any facility — always verify before traveling.",
} as const;

export const KIND_LABEL: Record<FacilityKind, { ar: string; en: string }> = {
  hospital:       { ar: "مُستَشفى",            en: "Hospital" },
  field_hospital: { ar: "مُستَشفى مَيداني",   en: "Field hospital" },
  primary_clinic: { ar: "عِيادة أَوَّليّة",     en: "Primary clinic" },
  shelter:        { ar: "مَأوى",               en: "Shelter" },
  bakery:         { ar: "مَخبَز مَدعوم",       en: "Supported bakery" },
  water_point:    { ar: "نُقطة مِياه",         en: "Water point" },
  telecom_zone:   { ar: "مِنطَقة اِتِّصالات",  en: "Telecom zone" },
};

export const STATUS_LABEL: Record<FacilityStatus, { ar: string; en: string }> = {
  operational: { ar: "تَعمَل",            en: "Operational" },
  partial:     { ar: "تَعمَل جُزئِيًّا",   en: "Partial" },
  closed:      { ar: "مُغلَق",            en: "Closed" },
  unknown:     { ar: "غَير مَعروف",       en: "Unknown" },
};
