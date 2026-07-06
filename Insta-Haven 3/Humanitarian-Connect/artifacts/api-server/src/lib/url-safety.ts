/**
 * Scheme safety for user-supplied URL fields that get stored and later
 * rendered or followed (an org logo/website, a rebuild-request photo, a
 * push-notification click target, ...).
 *
 * We deliberately do NOT require an absolute http(s) URL: several fields
 * legitimately hold a *relative* value — a notification target like
 * "/inbox", an object-storage key, a path. The real risk is a dangerous
 * *scheme* (`javascript:`, `data:`, `vbscript:`, `file:`) surviving storage
 * and ending up in an `<a href>` (script execution / stored XSS) or a
 * server-side fetch (SSRF). So the rule is: allow scheme-less (relative)
 * values and http/https; reject any other explicit scheme.
 */

export const URL_SAFETY_MESSAGE =
  "Must be an http(s) URL or a relative path (no javascript:, data:, file: schemes).";

/**
 * Returns true when `value` is safe to store: empty/absent, a relative path,
 * or an http(s) URL. Returns false for any other explicit scheme.
 */
export function isSafeUrlOrPath(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value !== "string") return false;
  if (value.trim() === "") return true;

  // Browsers strip ASCII whitespace and control characters before parsing a
  // URL's scheme, so "java\tscript:alert(1)" is interpreted as javascript:.
  // Strip that same set (0x00-0x20 control+space, plus DEL 0x7f) for the
  // check; the stored value itself is left untouched.
  const stripped = value.replace(/[\x00-\x20\x7f]/g, "");

  // An explicit scheme is "<scheme>:" — a letter followed by
  // letters/digits/+/-/. (RFC 3986). No match → relative / scheme-less.
  const match = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(stripped);
  if (!match) return true;

  const scheme = match[1].toLowerCase();
  return scheme === "http" || scheme === "https";
}
