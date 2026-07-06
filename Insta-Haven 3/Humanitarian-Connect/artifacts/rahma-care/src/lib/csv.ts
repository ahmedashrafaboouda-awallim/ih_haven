/**
 * Tiny CSV export helpers for the staff dashboard.
 *
 * Why we do this client-side instead of a /api/export endpoint:
 *   1. The data is already paged into the browser via React Query — there's
 *      nothing extra to fetch.
 *   2. We never want to widen the API surface with a bulk-export route that
 *      could leak fields the UI normally hides (e.g. phone numbers).
 *   3. Excel-compatible: BOM prefix + CRLF line endings + RFC4180 quoting
 *      means it opens cleanly in Arabic Excel without a scrambled encoding.
 *
 * PII guardrail: callers pass an explicit column allow-list. Anything not in
 * the allow-list never reaches the file. The allow-list is enforced by the
 * `Column<T>` type so a typo = TypeScript error, not a silent leak.
 */

export interface Column<T> {
  header: string;
  /** Cell extractor. Return any printable value; we serialize to string. */
  get: (row: T) => unknown;
}

const NEEDS_QUOTE = /[",\r\n]/;

/**
 * Characters that, when they appear at the very start of a cell, cause Excel
 * / Google Sheets to interpret the value as a formula. A reporter who types
 * `=cmd|' /c calc'!A0` into the area field could then execute code on the
 * staff laptop the moment they open the export. We defang by prefixing a
 * single-quote which is the documented OWASP mitigation; the visible value
 * in the spreadsheet still reads as the original text minus the leading
 * apostrophe (or with a stray apostrophe — operationally acceptable since
 * the alternative is RCE on staff machines).
 *
 * `\t` and `\r` are included because Excel treats both as formula triggers
 * after a leading sentinel.
 */
const FORMULA_TRIGGERS = /^[=+\-@\t\r]/;

function defangFormula(s: string): string {
  return FORMULA_TRIGGERS.test(s) ? `'${s}` : s;
}

/**
 * RFC4180 escape with formula-injection defense:
 *   1. Stringify and short-circuit on null/undefined.
 *   2. Defang any leading formula trigger (`=`, `+`, `-`, `@`, tab, CR).
 *   3. Quote per RFC4180 if the value contains `"`, `,`, CR, or LF.
 */
export function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const raw = typeof value === "string" ? value : String(value);
  const safe = defangFormula(raw);
  if (!NEEDS_QUOTE.test(safe)) return safe;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function rowsToCsv<T>(rows: readonly T[], columns: ReadonlyArray<Column<T>>): string {
  const lines: string[] = [];
  lines.push(columns.map((c) => escapeCell(c.header)).join(","));
  for (const row of rows) {
    lines.push(columns.map((c) => escapeCell(c.get(row))).join(","));
  }
  // CRLF + trailing newline — the Excel-friendly shape.
  return lines.join("\r\n") + "\r\n";
}

/**
 * Trigger a browser download. Prefixes the BOM so Arabic / unicode renders
 * correctly when the file is opened in Microsoft Excel for Windows.
 */
export function downloadCsv(filename: string, csv: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Convenience: today's date as `YYYY-MM-DD` for stamping export filenames. */
export function isoDateStamp(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
