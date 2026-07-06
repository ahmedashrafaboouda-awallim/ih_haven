// Approximate Gaza Strip geography used by the Decision Map. Bounds are
// rectangles aligned to lat/lng — accurate enough for governorate-level
// choropleths and bounds-based reverse lookup. Not a survey-grade source.

export type LatLng = [number, number];
export type LatLngBounds = [LatLng, LatLng]; // [[south, west], [north, east]]

export interface GazaGovernorate {
  id: string;
  nameAr: string;
  nameEn: string;
  centerLat: number;
  centerLng: number;
  bounds: LatLngBounds;
}

export const GAZA_BOUNDS: LatLngBounds = [
  [31.2, 34.2],
  [31.6, 34.6],
];

export const GAZA_GOVERNORATES: GazaGovernorate[] = [
  {
    id: "north_gaza",
    nameAr: "شَمال غَزّة",
    nameEn: "North Gaza",
    centerLat: 31.5469,
    centerLng: 34.4956,
    bounds: [
      [31.5, 34.45],
      [31.6, 34.56],
    ],
  },
  {
    id: "gaza_city",
    nameAr: "مَدينة غَزّة",
    nameEn: "Gaza City",
    centerLat: 31.5017,
    centerLng: 34.4668,
    bounds: [
      [31.45, 34.40],
      [31.5, 34.55],
    ],
  },
  {
    id: "deir_al_balah",
    nameAr: "دَير البَلَح",
    nameEn: "Deir al-Balah",
    centerLat: 31.4181,
    centerLng: 34.3517,
    bounds: [
      [31.38, 34.30],
      [31.45, 34.42],
    ],
  },
  {
    id: "khan_yunis",
    nameAr: "خان يُونِس",
    nameEn: "Khan Yunis",
    centerLat: 31.3469,
    centerLng: 34.3061,
    bounds: [
      [31.30, 34.25],
      [31.38, 34.37],
    ],
  },
  {
    id: "rafah",
    nameAr: "رَفَح",
    nameEn: "Rafah",
    centerLat: 31.2867,
    centerLng: 34.2400,
    bounds: [
      [31.20, 34.20],
      [31.30, 34.32],
    ],
  },
];

export function governorateForLatLng(lat: number, lng: number): string | null {
  for (const g of GAZA_GOVERNORATES) {
    const [[s, w], [n, e]] = g.bounds;
    if (lat >= s && lat <= n && lng >= w && lng <= e) return g.nameEn;
  }
  return null;
}

// Map a 0..1 gap score to a CSS color string (green → amber → red).
export function gapScoreColor(score: number): string {
  const s = Math.max(0, Math.min(1, Number.isFinite(score) ? score : 0));
  // Interpolate hue: 140 (green) at 0 → 0 (red) at 1.
  const hue = Math.round(140 - 140 * s);
  const sat = 70;
  const light = 45;
  return `hsl(${hue} ${sat}% ${light}%)`;
}

export function governorateById(id: string): GazaGovernorate | null {
  return GAZA_GOVERNORATES.find((g) => g.id === id) ?? null;
}

export function governorateByName(name: string): GazaGovernorate | null {
  const norm = name.trim().toLowerCase();
  return (
    GAZA_GOVERNORATES.find(
      (g) => g.nameEn.toLowerCase() === norm || g.nameAr === name.trim(),
    ) ?? null
  );
}
