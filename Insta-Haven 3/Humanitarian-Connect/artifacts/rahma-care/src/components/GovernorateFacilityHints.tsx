/**
 * GovernorateFacilityHints
 *
 * Small operational-context strip that appears under the area input in
 * the request-aid wizard once a reporter has chosen a governorate. It
 * surfaces a representative indicative hospital, bakery, and water point
 * from `gaza-data.ts` for the chosen governorate so the reporter can
 * see "what kinds of services are (indicatively) operating in my
 * governorate" before they finish describing their need.
 *
 * NOTE: this is governorate-scoped, NOT geographically nearest. A future
 * iteration could rank by area centroid distance once the area-level
 * coordinate dataset is curated, but that's deferred to avoid implying
 * a precision the underlying data doesn't have.
 *
 * Operational honesty:
 *   - Every chip is labelled with the same `STATUS_LABEL` text the public
 *     /gaza atlas uses.
 *   - The header explicitly says "indicative — please call ahead"; we do
 *     NOT promise that the listed facilities are open or accepting cases.
 *   - We never link to a phone number or address (no PII surface), only
 *     the bilingual facility name + status pill + the as-of date.
 *
 * This is purely advisory — the component returns null when no governorate
 * is selected, so the form keeps its quiet step-2 layout for first-touch
 * reporters who haven't picked a region yet.
 */

import React, { useMemo } from "react";
import { Link } from "wouter";
import {
  facilitiesByGovernorate,
  findGovernorate,
  KIND_LABEL,
  STATUS_LABEL,
  type Facility,
  type FacilityKind,
} from "@/lib/gaza-data";
import { useLanguage } from "@/lib/i18n";

const STATUS_TONE: Record<string, string> = {
  operational: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900/60",
  partial: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900/60",
  closed: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60",
  unknown: "bg-muted text-muted-foreground border-border",
};

/** Kinds we want to surface in the hint strip, in priority order. */
const KIND_ORDER: readonly FacilityKind[] = ["hospital", "field_hospital", "bakery", "water_point"];

/** Pick the first non-closed facility of each kind, in priority order. */
function pickHints(governorate: string | null | undefined): readonly Facility[] {
  const gov = findGovernorate(governorate);
  if (!gov) return [];
  const all = facilitiesByGovernorate(gov.code);
  if (all.length === 0) return [];
  const out: Facility[] = [];
  const seenKinds = new Set<FacilityKind>();
  for (const kind of KIND_ORDER) {
    // Prefer operational > partial > unknown; skip 'closed' so reporters
    // aren't pointed at a facility we know to be down.
    const operational = all.find((f) => f.kind === kind && f.status === "operational");
    const partial = all.find((f) => f.kind === kind && f.status === "partial");
    const unknown = all.find((f) => f.kind === kind && f.status === "unknown");
    const pick = operational ?? partial ?? unknown;
    if (pick && !seenKinds.has(kind)) {
      out.push(pick);
      seenKinds.add(kind);
    }
  }
  return out;
}

interface Props {
  governorate: string | null | undefined;
}

export default function GovernorateFacilityHints({ governorate }: Props) {
  const { isRtl } = useLanguage();
  const lang = isRtl ? "ar" : "en";
  const hints = useMemo(() => pickHints(governorate), [governorate]);
  if (hints.length === 0) return null;

  const headerText = isRtl
    ? "خَدَمات إِرشاديّة في هٰذِه المُحافَظة (مُؤَشِّرات تَقريبيّة — يُرجى التَّأَكُّد بِالاِتِّصال قَبل التَّوَجُّه)"
    : "Indicative services in this governorate (please call ahead before travelling)";
  const atlasLink = isRtl ? "اِفتَح أَطلَس غَزَّة الكامِل" : "Open full Gaza Atlas";

  return (
    <div
      className="rounded-lg border border-dashed bg-muted/30 p-3 text-sm"
      data-testid="governorate-facility-hints"
      aria-label={headerText}
    >
      <div className="mb-2 text-xs font-medium text-muted-foreground">{headerText}</div>
      <ul className="flex flex-wrap gap-1.5">
        {hints.map((f) => (
          <li
            key={f.id}
            className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-0.5 text-xs"
            data-testid={`hint-${f.id}`}
          >
            <span className="text-muted-foreground">{KIND_LABEL[f.kind][lang]}:</span>
            <span className="font-medium text-foreground">{f[lang]}</span>
            <span
              className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[10px] font-semibold ${STATUS_TONE[f.status]}`}
              data-testid={`hint-status-${f.id}`}
            >
              {STATUS_LABEL[f.status][lang]}
            </span>
            <span className="text-[10px] text-muted-foreground tabular-nums" dir="ltr">
              {f.asOf}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2">
        <Link href="/gaza">
          <span
            className="text-xs text-primary underline-offset-4 hover:underline cursor-pointer"
            data-testid="hint-atlas-link"
          >
            {atlasLink} →
          </span>
        </Link>
      </div>
    </div>
  );
}
