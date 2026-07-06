/**
 * GazaAtlas — public, read-only operations atlas for Gaza.
 *
 * Goal: give reporters, partners, journalists, and family members abroad ONE
 * page where they can see, in either Arabic or English with full تَشكيل on
 * the AR side, what the most-recent open-source reporting indicates about:
 *
 *   • the five governorates (population baseline + facility tally)
 *   • hospitals + field hospitals (with per-facility status + last-verified)
 *   • UNRWA / MoH primary clinics
 *   • shelters (selected schools converted to displaced-people housing)
 *   • supported bakeries
 *   • water points
 *   • telecom zones (where digital aid coordination is even possible)
 *
 * Operational honesty is non-negotiable on this surface:
 *   • The disclaimer ribbon at the top spells out that the data is INDICATIVE,
 *     based on open-source cluster reporting, and that conditions change hour
 *     by hour.
 *   • Every facility row shows its own `as of` date so the reader can judge
 *     freshness themselves.
 *   • No row claims aid is available — we show statuses from the canonical
 *     dataset and let the reader decide whether to attempt a visit.
 *
 * No DB calls. No PII. No external network. Pure render of the canonical
 * `gaza-data.ts` module so the page works offline once the bundle is cached.
 */

import React, { useMemo, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import TrustStrip from "@/components/TrustStrip";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import {
  GAZA_GOVERNORATES,
  GAZA_FACILITIES,
  GAZA_AREAS,
  KIND_LABEL,
  STATUS_LABEL,
  ATLAS_DISCLAIMER,
  type FacilityKind,
  type FacilityStatus,
  type Facility,
  type Governorate,
} from "@/lib/gaza-data";
import {
  ShieldAlert,
  MapPin,
  Hospital,
  Stethoscope,
  Tent,
  Wheat,
  Droplets,
  Signal,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  ArrowLeft,
} from "lucide-react";

const ALL_KINDS: FacilityKind[] = [
  "hospital",
  "field_hospital",
  "primary_clinic",
  "shelter",
  "bakery",
  "water_point",
  "telecom_zone",
];

const KIND_ICON: Record<FacilityKind, React.ComponentType<{ className?: string }>> = {
  hospital: Hospital,
  field_hospital: Hospital,
  primary_clinic: Stethoscope,
  shelter: Tent,
  bakery: Wheat,
  water_point: Droplets,
  telecom_zone: Signal,
};

const STATUS_ICON: Record<FacilityStatus, React.ComponentType<{ className?: string }>> = {
  operational: CheckCircle2,
  partial: AlertTriangle,
  closed: XCircle,
  unknown: HelpCircle,
};

const STATUS_TONE: Record<FacilityStatus, string> = {
  operational:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900",
  partial:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900",
  closed:
    "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-300 dark:border-red-900",
  unknown:
    "bg-muted text-muted-foreground border-border",
};

function formatNumber(n: number, isRtl: boolean) {
  return n.toLocaleString(isRtl ? "ar-EG" : "en-US");
}

function formatAsOf(iso: string, isRtl: boolean) {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(isRtl ? "ar-EG" : "en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

export default function GazaAtlas() {
  const { isRtl } = useLanguage();
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const [govFilter, setGovFilter] = useState<string>("all");
  const [kindFilter, setKindFilter] = useState<FacilityKind | "all">("all");

  const filtered = useMemo<Facility[]>(() => {
    return GAZA_FACILITIES.filter(
      (f) =>
        (govFilter === "all" || f.governorate === govFilter) &&
        (kindFilter === "all" || f.kind === kindFilter),
    );
  }, [govFilter, kindFilter]);

  const totals = useMemo(() => {
    const out: Record<FacilityStatus, number> = {
      operational: 0,
      partial: 0,
      closed: 0,
      unknown: 0,
    };
    for (const f of filtered) out[f.status]++;
    return out;
  }, [filtered]);

  return (
    <div className="min-h-screen bg-background" data-testid="page-gaza-atlas">
      <Navbar />
      <TrustStrip />

      <main id="main-content" tabIndex={-1} className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Header */}
        <header className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link
              href="/"
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
              data-testid="link-back-home"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              {t("الرَئيسيّة", "Home")}
            </Link>
            <span aria-hidden>·</span>
            <span>{t("أَطلَس عَمَلِيّات غَزَّة", "Gaza Operations Atlas")}</span>
          </div>
          <h1 className="text-display-2 text-balance">
            {t(
              "أَطلَس عَمَلِيّات غَزَّة — مَرافِق وَخِدمات إِرشادِيّة",
              "Gaza Operations Atlas — indicative facility directory",
            )}
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-3xl">
            {t(
              "صَفحة عامّة وَمَجّانِيّة تَجمَع آخِر ما هُوَ مَعلوم عَلَنِيًّا عَن المُحافَظات الخَمس وَالمُستَشفَيات وَالمَآوي وَالمَخابِز وَنُقاط المِياه وَمَناطِق الاِتِّصالات في قِطاع غَزَّة. تُحَدَّث يَدَوِيًّا مِن مَصادِر الأُمَم المُتَّحِدة وَمُنَظَّمة الصِحّة العالَميّة وَمَجموعات الإِغاثة.",
              "A free public page that consolidates the latest publicly-known information about Gaza's five governorates, hospitals, shelters, supported bakeries, water points, and telecom zones. Curated by hand from UN, WHO, and humanitarian-cluster reporting.",
            )}
          </p>
        </header>

        {/* Disclaimer ribbon */}
        <section
          className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-900 p-4 sm:p-5 flex items-start gap-3"
          role="note"
          aria-label={t("تَنبيه عَمَلِيّ", "Operational notice")}
          data-testid="atlas-disclaimer"
        >
          <ShieldAlert className="h-5 w-5 text-amber-700 dark:text-amber-300 mt-0.5 flex-shrink-0" aria-hidden />
          <p className="text-sm leading-relaxed text-amber-900 dark:text-amber-100">
            {t(ATLAS_DISCLAIMER.ar, ATLAS_DISCLAIMER.en)}
          </p>
        </section>

        {/* Governorate cards */}
        <section
          aria-label={t("المُحافَظات الخَمس", "Five governorates")}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          {GAZA_GOVERNORATES.map((g) => (
            <GovernorateCard key={g.code} g={g} isRtl={isRtl} />
          ))}
        </section>

        {/* Filters */}
        <section className="rounded-2xl border bg-card p-4 sm:p-5 space-y-4" aria-label={t("التَصفِية", "Filters")}>
          <div className="flex flex-col gap-3">
            <FilterRow
              label={t("المُحافَظة", "Governorate")}
              testId="filter-governorate"
            >
              <FilterChip
                active={govFilter === "all"}
                onClick={() => setGovFilter("all")}
                testId="filter-gov-all"
              >
                {t("الكُلّ", "All")}
              </FilterChip>
              {GAZA_GOVERNORATES.map((g) => (
                <FilterChip
                  key={g.code}
                  active={govFilter === g.code}
                  onClick={() => setGovFilter(g.code)}
                  testId={`filter-gov-${g.code}`}
                >
                  {t(g.ar, g.en)}
                </FilterChip>
              ))}
            </FilterRow>

            <FilterRow label={t("نَوع المَرفِق", "Facility kind")} testId="filter-kind">
              <FilterChip
                active={kindFilter === "all"}
                onClick={() => setKindFilter("all")}
                testId="filter-kind-all"
              >
                {t("الكُلّ", "All")}
              </FilterChip>
              {ALL_KINDS.map((k) => (
                <FilterChip
                  key={k}
                  active={kindFilter === k}
                  onClick={() => setKindFilter(k)}
                  testId={`filter-kind-${k}`}
                >
                  {t(KIND_LABEL[k].ar, KIND_LABEL[k].en)}
                </FilterChip>
              ))}
            </FilterRow>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t" data-testid="atlas-totals">
            <span className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
              {t("في النَتيجة", "In results")}:
            </span>
            <StatusPill kind="operational" count={totals.operational} isRtl={isRtl} />
            <StatusPill kind="partial" count={totals.partial} isRtl={isRtl} />
            <StatusPill kind="closed" count={totals.closed} isRtl={isRtl} />
            <StatusPill kind="unknown" count={totals.unknown} isRtl={isRtl} />
          </div>
        </section>

        {/* Facility list */}
        <section aria-label={t("قائِمة المَرافِق", "Facility list")} className="space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {t(
                "لا تُوجَد مَرافِق مُطابِقة لِهٰذِه التَصفِية. جَرِّب توسيع الفِلتَر.",
                "No facilities match this filter. Try widening it.",
              )}
            </div>
          ) : (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="atlas-facility-list">
              {filtered.map((f) => (
                <FacilityCard key={f.id} f={f} isRtl={isRtl} />
              ))}
            </ul>
          )}
        </section>

        {/* Areas index */}
        <section className="rounded-2xl border bg-card p-4 sm:p-5" aria-label={t("الأَحياء وَالمُخَيَّمات", "Areas and camps")}>
          <h2 className="text-base font-semibold mb-3">
            {t("الأَحياء وَالمُخَيَّمات المَعروفة", "Known neighborhoods and camps")}
          </h2>
          <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
            {t(
              "هٰذِه الأَسماء تُستَخدَم في نَموذج طَلَب المُساعَدة لِيَتَوَحَّد التَهجِئة وَيُحَسِّن مُحَرِّك الكَشف عَن التَكرار.",
              "These names are surfaced in the request-aid form to standardize spelling and improve the duplicate-detection engine.",
            )}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1 text-sm" data-testid="atlas-area-index">
            {GAZA_GOVERNORATES.map((g) => {
              const rows = GAZA_AREAS.filter((a) => a.governorate === g.code);
              return (
                <div key={g.code} className="border-t pt-2 mt-2 first:border-t-0 first:pt-0 first:mt-0 md:border-t md:pt-2 md:mt-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                    {t(g.ar, g.en)} · {formatNumber(rows.length, isRtl)}
                  </p>
                  <ul className="space-y-0.5">
                    {rows.map((a) => (
                      <li key={a.id} className="text-foreground">
                        {t(a.ar, a.en)}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>

        {/* Footer CTA */}
        <section className="rounded-2xl border bg-muted/30 p-5 sm:p-6 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div>
            <h3 className="font-semibold mb-1">
              {t("هَل تَحتاج مُساعَدة الآن؟", "Do you need help now?")}
            </h3>
            <p className="text-sm text-muted-foreground">
              {t(
                "اِفتَح طَلَب مُساعَدة بِالنَموذج العادي أَو بِالصَوت — كِلاهُما مَجّانيّ وَآمِن.",
                "Open a request — by form or by voice. Both are free and private.",
              )}
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Link href="/request-aid">
              <Button variant="default" data-testid="link-atlas-cta-form">
                {t("طَلَب بِالنَموذج", "Form request")}
              </Button>
            </Link>
            <Link href="/request-aid/voice">
              <Button variant="secondary" data-testid="link-atlas-cta-voice">
                {t("طَلَب بِالصَوت", "Voice request")}
              </Button>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function GovernorateCard({ g, isRtl }: { g: Governorate; isRtl: boolean }) {
  const t = (ar: string, en: string) => (isRtl ? ar : en);
  const rows = GAZA_FACILITIES.filter((f) => f.governorate === g.code);
  const hospitals = rows.filter((f) => f.kind === "hospital" || f.kind === "field_hospital").length;
  const bakeries = rows.filter((f) => f.kind === "bakery").length;
  const water = rows.filter((f) => f.kind === "water_point").length;

  return (
    <article
      className="rounded-2xl border bg-card p-4 hover:shadow-md transition-shadow"
      data-testid={`atlas-gov-card-${g.code}`}
    >
      <header className="flex items-start gap-2 mb-2">
        <MapPin className="h-4 w-4 text-primary mt-1 flex-shrink-0" aria-hidden />
        <div className="min-w-0">
          <h3 className="font-semibold text-base leading-tight">{t(g.ar, g.en)}</h3>
          <p className="text-xs text-muted-foreground">
            {t("سُكّان (تَقريبيّ)", "Population (approx.)")}
            : {formatNumber(g.approxPopulation, isRtl)}
          </p>
        </div>
      </header>
      <dl className="grid grid-cols-3 gap-2 text-center text-xs mt-3">
        <div className="rounded-md bg-muted/40 p-2">
          <dt className="text-muted-foreground">{t("مُستَشفَيات", "Hospitals")}</dt>
          <dd className="font-semibold text-foreground text-sm tabular-nums">
            {formatNumber(hospitals, isRtl)}
          </dd>
        </div>
        <div className="rounded-md bg-muted/40 p-2">
          <dt className="text-muted-foreground">{t("مَخابِز", "Bakeries")}</dt>
          <dd className="font-semibold text-foreground text-sm tabular-nums">
            {formatNumber(bakeries, isRtl)}
          </dd>
        </div>
        <div className="rounded-md bg-muted/40 p-2">
          <dt className="text-muted-foreground">{t("مِياه", "Water")}</dt>
          <dd className="font-semibold text-foreground text-sm tabular-nums">
            {formatNumber(water, isRtl)}
          </dd>
        </div>
      </dl>
    </article>
  );
}

function FacilityCard({ f, isRtl }: { f: Facility; isRtl: boolean }) {
  const t = (ar: string, en: string) => (isRtl ? ar : en);
  const KindIcon = KIND_ICON[f.kind];
  const StatusIcon = STATUS_ICON[f.status];
  const govLabel = GAZA_GOVERNORATES.find((g) => g.code === f.governorate);
  const areaLabel = f.area ? GAZA_AREAS.find((a) => a.id === f.area) : undefined;

  return (
    <li
      className="rounded-xl border bg-card p-4 flex flex-col gap-2"
      data-testid={`atlas-facility-${f.id}`}
    >
      <header className="flex items-start gap-2.5">
        <div className="rounded-md bg-primary/10 text-primary p-1.5 flex-shrink-0 mt-0.5">
          <KindIcon className="h-4 w-4" aria-hidden />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-sm leading-tight">{t(f.ar, f.en)}</h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {govLabel ? t(govLabel.ar, govLabel.en) : f.governorate}
            {areaLabel ? <> · {t(areaLabel.ar, areaLabel.en)}</> : null}
            <> · {t(KIND_LABEL[f.kind].ar, KIND_LABEL[f.kind].en)}</>
          </p>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_TONE[f.status]}`}
          data-testid={`atlas-status-${f.id}`}
        >
          <StatusIcon className="h-3 w-3" aria-hidden />
          {t(STATUS_LABEL[f.status].ar, STATUS_LABEL[f.status].en)}
        </span>
        <span className="text-[10.5px] text-muted-foreground">
          {t("آخِر تَحديث", "As of")}: {formatAsOf(f.asOf, isRtl)}
        </span>
      </div>

      {(f.noteAr || f.noteEn) && (
        <p className="text-xs text-muted-foreground leading-relaxed bg-muted/30 rounded-md p-2">
          {t(f.noteAr ?? "", f.noteEn ?? "")}
        </p>
      )}
    </li>
  );
}

function FilterRow({
  label,
  testId,
  children,
}: {
  label: string;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid={testId}>
      <span className="text-xs uppercase tracking-wider font-semibold text-muted-foreground me-1">
        {label}:
      </span>
      {children}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
  testId,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testId: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      aria-pressed={active}
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
        active
          ? "bg-primary text-primary-foreground border-primary"
          : "bg-background text-foreground border-border hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}

function StatusPill({
  kind,
  count,
  isRtl,
}: {
  kind: FacilityStatus;
  count: number;
  isRtl: boolean;
}) {
  const Icon = STATUS_ICON[kind];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums ${STATUS_TONE[kind]}`}
      data-testid={`atlas-total-${kind}`}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {isRtl ? STATUS_LABEL[kind].ar : STATUS_LABEL[kind].en}
      <span className="font-bold">·</span>
      <span>{count.toLocaleString(isRtl ? "ar-EG" : "en-US")}</span>
    </span>
  );
}
