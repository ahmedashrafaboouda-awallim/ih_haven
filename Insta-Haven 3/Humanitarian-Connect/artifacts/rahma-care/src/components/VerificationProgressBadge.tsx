import React, { useMemo } from "react";
import { useLanguage } from "@/lib/i18n";
import { ClipboardCheck, ShieldCheck, AlertCircle } from "lucide-react";

interface CaseNoteLike {
  id?: string;
  content?: string;
  createdAt?: string | number | Date;
}

interface ParsedCheck {
  done: number;
  total: number;
  at: Date;
}

interface ParsedItem {
  label: string;
  done: boolean;
}

interface ParsedCheckDetails extends ParsedCheck {
  items: ParsedItem[];
}

const HEADER_RE =
  /(?:Verification checklist|قائِمة\s*التَحَقُّق)\s*\((\d+)\s*\/\s*(\d+)\)/;

// Match a checklist line. The buildNoteText format is:
//   "✅ <label>"            (item only, no note)
//   "✅ <label> — <note>"   (item with optional staff note)
//   "⬜ <label>"            (unchecked, no note possible)
// We capture the mark and the label, stripping any trailing " — note".
const ITEM_RE = /^([✅⬜])\s+(.+?)(?:\s+—\s+.+)?\s*$/u;

function parseLatestVerification(
  notes: CaseNoteLike[] | undefined | null,
): ParsedCheck | null {
  const d = parseLatestVerificationDetails(notes);
  if (!d) return null;
  return { done: d.done, total: d.total, at: d.at };
}

/**
 * Same parser as parseLatestVerification, but ALSO returns the per-item
 * label + checked state so the readiness indicator can name the items
 * that are still pending. Returns null when no checklist note exists.
 *
 * Items are extracted from lines after the header that begin with the
 * canonical ✅ or ⬜ markers used by VerificationChecklistPanel. If the
 * line list is empty (older note format), `items` is an empty array
 * and callers should fall back to the count summary.
 */
function parseLatestVerificationDetails(
  notes: CaseNoteLike[] | undefined | null,
): ParsedCheckDetails | null {
  if (!Array.isArray(notes) || notes.length === 0) return null;
  const sorted = [...notes].sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });
  for (const n of sorted) {
    const text = typeof n.content === "string" ? n.content : "";
    if (!text) continue;
    const m = text.match(HEADER_RE);
    if (!m) continue;
    const done = Number.parseInt(m[1] ?? "", 10);
    const total = Number.parseInt(m[2] ?? "", 10);
    if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0)
      continue;
    const at = n.createdAt ? new Date(n.createdAt) : new Date();
    const items: ParsedItem[] = [];
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const im = line.match(ITEM_RE);
      if (!im) continue;
      const label = (im[2] ?? "").trim();
      if (!label) continue;
      items.push({ label, done: im[1] === "✅" });
    }
    return { done: Math.min(done, total), total, at, items };
  }
  return null;
}

interface Props {
  notes: CaseNoteLike[] | undefined | null;
}

/**
 * Read-only summary of the most recent VerificationChecklistPanel save.
 * Renders nothing if no checklist note exists. Helps subsequent verifiers
 * see what was already done without re-scanning the notes section.
 */
export default function VerificationProgressBadge({ notes }: Props) {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const parsed = useMemo(() => parseLatestVerification(notes), [notes]);
  if (!parsed) return null;

  const { done, total, at } = parsed;
  const pct = done / total;
  const isFull = done === total;
  const isPartial = done > 0 && done < total;

  const tone = isFull
    ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
    : isPartial
      ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
      : "bg-muted text-muted-foreground border-border";

  const Icon = isFull ? ShieldCheck : isPartial ? ClipboardCheck : AlertCircle;
  const labelText = isFull
    ? t("التَحَقُّق مُكتَمِل", "Verification complete")
    : t("تَحَقُّق جُزئيّ", "Partial verification");

  const dateLabel = at.toLocaleString();

  return (
    <span
      title={t(
        `${labelText} — آخِر تَحديث: ${dateLabel}`,
        `${labelText} — last updated: ${dateLabel}`,
      )}
      className={`inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full border font-medium ${tone}`}
      data-testid="verification-progress-badge"
      aria-label={t(
        `حالة قائِمة التَحَقُّق: ${done} مِن ${total}`,
        `Verification checklist status: ${done} of ${total}`,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {labelText}
      <span className="font-mono opacity-80">
        {done}/{total}
      </span>
      <span
        className="ms-1 inline-block h-1.5 w-8 rounded-full bg-current/15 overflow-hidden"
        aria-hidden
      >
        <span
          className="block h-full bg-current"
          style={{ width: `${Math.round(pct * 100)}%` }}
        />
      </span>
    </span>
  );
}

export { parseLatestVerification, parseLatestVerificationDetails };
export type { ParsedItem, ParsedCheckDetails };
