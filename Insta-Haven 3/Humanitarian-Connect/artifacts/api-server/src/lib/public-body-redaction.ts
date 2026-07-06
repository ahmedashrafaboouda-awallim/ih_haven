/**
 * Allowlist of case-event `kind` values whose body fields are guaranteed
 * to be static, bilingual, structural strings — no PII, no free text,
 * no claimer names, no staff notes.
 *
 * Audited 2026-04 (see replit.md "PublicActivityLog body audit"):
 *
 *   - need_posted          : personal-needs.ts:138, static bilingual notice
 *   - reunification_match  : reunification-matches.ts:242, static bilingual
 *
 * Explicitly UNSAFE (body redacted before send):
 *   - status_change        : cases.ts / medical-evacuations.ts — free-text
 *                            staff `note` / `declineReason`
 *   - need_claimed         : contains the donor's `claimerName` (PII)
 *   - need_<status>        : personal-needs.ts:339 admin `note` (free text)
 *   - match_found          : reunification.ts:255, body is "" today but the
 *                            kind is reused by status_change, so kept out
 *
 * SINGLE SOURCE OF TRUTH — imported by cases.ts (passport endpoint) and
 * case-events.ts (public timeline endpoint).
 */
export const PUBLIC_BODY_SAFE_KINDS = new Set<string>([
  "need_posted",
  "reunification_match",
]);

export function isBodyPublic(kind: string | null | undefined): boolean {
  return kind ? PUBLIC_BODY_SAFE_KINDS.has(kind) : false;
}
