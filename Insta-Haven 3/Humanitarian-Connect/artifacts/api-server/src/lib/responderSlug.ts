// Deterministic, shareable slug for a responder listing.
//
// Format: `${kebabName}-${idSuffix}` where:
//   - `kebabName` is the lower-cased, ASCII-only kebab-cased responder name
//     (max 60 chars), or `partner` when the name has no slug-able characters.
//   - `idSuffix` is the first 8 hex chars of the responder id (UUID without
//     hyphens). 32 bits of randomness — collision odds across the active
//     directory are negligible at our scale, so we don't enforce a unique
//     constraint in the database.
//
// Computed on the server and surfaced through the Responder API contract so
// the dashboard "copy share link" action and the public /services/:slug route
// agree on the canonical URL without each side reimplementing the algorithm.
//
// Resolution: when a visitor lands on /services/:slug, the directory page
// matches by exact slug equality first; if the partner has since renamed
// their listing the slug suffix still uniquely identifies the same row, so
// the page falls back to matching on the trailing 8-char id suffix.

const SLUG_MAX_LENGTH = 60;
const ID_SUFFIX_LENGTH = 8;

export function slugifyName(name: string): string {
  const ascii = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!ascii) return "partner";
  return ascii.slice(0, SLUG_MAX_LENGTH).replace(/-+$/g, "") || "partner";
}

export function responderIdSuffix(id: string): string {
  return id.replace(/-/g, "").toLowerCase().slice(0, ID_SUFFIX_LENGTH);
}

export function buildResponderSlug(name: string, id: string): string {
  return `${slugifyName(name)}-${responderIdSuffix(id)}`;
}

// Extracts the trailing id-suffix from a /services/:slug URL segment. Returns
// null when the slug doesn't have a recognizable 8-char hex tail (so callers
// can 404 without going to the database).
export function extractIdSuffixFromSlug(slug: string): string | null {
  const match = /-([0-9a-f]{8})$/i.exec(slug);
  return match ? match[1]!.toLowerCase() : null;
}
