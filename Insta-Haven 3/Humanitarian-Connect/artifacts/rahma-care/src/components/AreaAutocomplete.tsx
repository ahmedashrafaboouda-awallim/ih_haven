/**
 * Area / neighborhood autocomplete bound to the chosen governorate.
 *
 * Why a separate component instead of a vanilla Input:
 *   1. Standardization — the dedup / responder-match engines work much better
 *      when "Tel al-Sultan" doesn't show up as 7 different free-text spellings.
 *      We surface the canonical AR + EN name from `gaza-data.ts` and let the
 *      browser's native <datalist> auto-complete it.
 *   2. Bilingual — suggestions render in the active UI language but submit
 *      the EN canonical value (so the backend stores one stable string regardless
 *      of which language the reporter used).
 *   3. Free-text fallback — Gaza is fluid; people may report from a sub-area
 *      that's not in our list (a specific street, a relative's neighborhood,
 *      a temporary tent cluster). We DON'T block free-text input — the
 *      datalist is purely advisory.
 *
 * Accessibility: native `<input list=…>` is fully keyboard- and
 * screen-reader-accessible across modern browsers, and works on the older
 * devices many Gaza reporters use today (it doesn't depend on a JS popover).
 */

import React, { useCallback, useId, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n";
import { areasForGovernorate, GAZA_AREAS, findGovernorate, type GazaArea } from "@/lib/gaza-data";

/**
 * Build a lookup that maps the lowercased AR or EN form of every known area
 * (scoped to the chosen governorate, or all areas if none selected) → the
 * canonical EN spelling we want stored. This is used on blur / selection
 * commit to collapse "Tel al-Sultan" / "تَلّ السُّلطان" / "tel al-sultan" all
 * to one row, which keeps the existing exact-match dedup engine on the
 * backend (`eq(casesTable.area, existing.area)` in `routes/cases.ts`)
 * working as it always has — typed free-text from one reporter still
 * matches the canonical pick from another.
 */
function buildCanonMap(rows: readonly GazaArea[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const a of rows) {
    m.set(a.en.toLowerCase().trim(), a.en);
    m.set(a.ar.trim(), a.en);
  }
  return m;
}

interface Props {
  /** Currently-selected governorate (legacy display value or canonical code). */
  governorate: string | null | undefined;
  value: string;
  onChange: (next: string) => void;
  /** Optional aria-describedby / id passthrough for the field-error pattern. */
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "data-testid"?: string;
}

/**
 * Picks the right canonical string to surface as a suggestion. We prefer the
 * EN canonical so the stored value stays stable across the platform — but we
 * also include the AR name as its own option so an Arabic reporter who types
 * "النُصَيرات" gets a match. The backend's normalization layer already
 * lowercases and trims; the dedup engine treats the AR + EN forms as
 * synonyms via the area id.
 */
function buildSuggestions(governorate: string | null | undefined): string[] {
  const gov = findGovernorate(governorate);
  const rows = gov ? areasForGovernorate(gov.code) : Array.from(GAZA_AREAS);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const a of rows) {
    if (!seen.has(a.en)) {
      seen.add(a.en);
      out.push(a.en);
    }
    if (!seen.has(a.ar)) {
      seen.add(a.ar);
      out.push(a.ar);
    }
  }
  return out;
}

export default function AreaAutocomplete({
  governorate,
  value,
  onChange,
  id,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  "data-testid": testId,
}: Props) {
  const { isRtl } = useLanguage();
  const reactId = useId();
  const listId = `area-suggestions-${reactId.replace(/[:]/g, "")}`;

  const suggestions = useMemo(() => buildSuggestions(governorate), [governorate]);
  const canonMap = useMemo(() => {
    const gov = findGovernorate(governorate);
    const rows = gov ? areasForGovernorate(gov.code) : Array.from(GAZA_AREAS);
    return buildCanonMap(rows);
  }, [governorate]);

  const commit = useCallback(
    (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) {
        if (raw !== "") onChange("");
        return;
      }
      const canonical = canonMap.get(trimmed.toLowerCase()) ?? canonMap.get(trimmed);
      if (canonical && canonical !== raw) onChange(canonical);
      else if (raw !== trimmed) onChange(trimmed);
    },
    [canonMap, onChange],
  );

  const placeholder = isRtl
    ? governorate
      ? "اِبدأ بِالكِتابة لِاختيار الحَيّ أَو المُخَيَّم…"
      : "اِختَر المُحافَظة أَوَّلًا"
    : governorate
    ? "Start typing your area or camp…"
    : "Choose a governorate first";

  return (
    <>
      <Input
        id={id}
        list={listId}
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          onChange(next);
          // datalist selection fires `change` synchronously — try to canonicalize
          // immediately so the stored value collapses AR + EN of the same area.
          const canonical = canonMap.get(next.toLowerCase().trim()) ?? canonMap.get(next.trim());
          if (canonical && canonical !== next) onChange(canonical);
        }}
        onBlur={(e) => commit(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        data-testid={testId ?? "input-area-autocomplete"}
      />
      <datalist id={listId} data-testid={`${testId ?? "input-area-autocomplete"}-list`}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </>
  );
}
