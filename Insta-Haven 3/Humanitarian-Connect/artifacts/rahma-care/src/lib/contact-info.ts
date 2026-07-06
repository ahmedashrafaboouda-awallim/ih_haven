/**
 * Single source of truth for real contact details — offices, phones, email.
 * Used by the Contact page and the site Footer so the numbers live in exactly
 * one place. REAL data only; never add a number that isn't a live line.
 */
export interface Office {
  key: string;
  ar: string;
  en: string;
  /** International format, or null if that office has no published phone yet. */
  phone: string | null;
}

export const OFFICES: Office[] = [
  { key: "gaza", ar: "غزة — المكتب الميداني", en: "Gaza — field office", phone: "+972 592 709090" },
  { key: "qatar", ar: "قطر — الدوحة", en: "Qatar — Doha", phone: "+974 50 395 4951" },
  { key: "egypt", ar: "مصر — القاهرة", en: "Egypt — Cairo", phone: "+20 10 04592520" },
  { key: "turkey", ar: "تركيا — إسطنبول", en: "Türkiye — Istanbul", phone: null },
  { key: "jordan", ar: "الأردن — عمّان", en: "Jordan — Amman", phone: null },
];

/** Offices that have a published phone line (for the compact footer block). */
export const OFFICES_WITH_PHONE = OFFICES.filter((o) => o.phone);

export const CONTACT_EMAIL = "hello@builderspalestine.com";

/** tel: href from a display phone (strips spaces, keeps the leading +). */
export const telHref = (phone: string) => `tel:${phone.replace(/\s/g, "")}`;
