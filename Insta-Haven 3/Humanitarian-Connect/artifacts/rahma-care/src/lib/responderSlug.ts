// Mirror of artifacts/api-server/src/lib/responderSlug.ts for client-side use.
// The slug contract is `${kebabName}-${first8HexOfId}` — both files must stay
// in sync when the format changes. A shared workspace package would be ideal
// in the future, but for one tiny regex inline duplication is acceptable.

const ID_SUFFIX_RE = /-([0-9a-f]{8})$/i;

export function extractIdSuffixFromSlug(slug: string): string | null {
  const m = ID_SUFFIX_RE.exec(slug);
  return m ? m[1].toLowerCase() : null;
}
