import { useCallback, useEffect, useMemo, useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataState } from "@/components/ui/data-state";
import { GOVERNORATES } from "@/components/ListingCard";
import { BarChart3 } from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type NeedsResponse = {
  generatedAt: string;
  cached?: boolean;
  totals: { totalCases: number; totalPeople: number; criticalCount: number };
  byGovernorate: Array<{ governorate: string; count: number; people: number }>;
  byNeedType: Array<{ needType: string; count: number }>;
  byUrgency: Array<{ urgencyLevel: string; count: number }>;
  matrix: Array<{ governorate: string; needType: string; urgencyLevel: string; count: number }>;
};

type FieldContext = {
  asOf: string;
  sources: Array<{ id: string; labelEn: string; labelAr: string }>;
  metrics: Array<{
    id: string;
    labelEn: string;
    labelAr: string;
    value: number;
    unitEn: string;
    unitAr: string;
  }>;
  disclaimerEn: string;
  disclaimerAr: string;
};

const NEED_LABELS_EN: Record<string, string> = {
  food: "Food",
  water: "Water",
  medical: "Medical",
  shelter: "Shelter",
  clothing: "Clothing",
  hygiene: "Hygiene",
  cash: "Cash",
  other: "Other",
};
const NEED_LABELS_AR: Record<string, string> = {
  food: "غذاء",
  water: "ماء",
  medical: "طبي",
  shelter: "مأوى",
  clothing: "ملابس",
  hygiene: "نظافة",
  cash: "مساعدة نقدية",
  other: "أخرى",
};
const URGENCY_LABELS_EN: Record<string, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};
const URGENCY_LABELS_AR: Record<string, string> = {
  critical: "حرج",
  high: "عاجل",
  medium: "متوسط",
  low: "منخفض",
};

function govLabel(value: string, isRtl: boolean): string {
  const slug = GOVERNORATES.find((g) => g.value === value)?.slug;
  if (!slug) return value;
  if (!isRtl) return value;
  switch (slug) {
    case "north_gaza":
      return "شمال غزة";
    case "gaza_city":
      return "مدينة غزة";
    case "central_gaza":
      return "المنطقة الوسطى";
    case "khan_yunis":
      return "خان يونس";
    case "rafah":
      return "رفح";
    default:
      return value;
  }
}

function fmt(n: number, isRtl: boolean) {
  return new Intl.NumberFormat(isRtl ? "ar-EG" : "en-US").format(n);
}

function Bar({ value, max, label, count, isRtl }: { value: number; max: number; label: string; count: string; isRtl: boolean }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-muted-foreground">{count}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-muted overflow-hidden" dir="ltr">
        <div
          className="h-full bg-gradient-to-r from-primary/70 to-primary rounded-full transition-all duration-700"
          style={{ width: `${pct}%` }}
          aria-hidden
        />
      </div>
    </div>
  );
}

export default function GazaReality() {
  const { t, isRtl } = useLanguage();
  const [needs, setNeeds] = useState<NeedsResponse | null>(null);
  const [ctx, setCtx] = useState<FieldContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      fetch(`${API_BASE}/public-stats/gaza-needs`).then((r) => {
        if (!r.ok) throw new Error("needs");
        return r.json() as Promise<NeedsResponse>;
      }),
      fetch(`${API_BASE}/public-stats/field-context`).then((r) => {
        if (!r.ok) throw new Error("context");
        return r.json() as Promise<FieldContext>;
      }),
    ])
      .then(([n, c]) => {
        if (cancelled) return;
        setNeeds(n);
        setCtx(c);
      })
      .catch(() => {
        if (!cancelled) setError(isRtl ? "تعذّر تحميل البيانات." : "Could not load data.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isRtl]);

  useEffect(() => load(), [load]);

  const maxGov = useMemo(() => Math.max(1, ...(needs?.byGovernorate ?? []).map((g) => g.count)), [needs]);
  const maxNeed = useMemo(() => Math.max(1, ...(needs?.byNeedType ?? []).map((n) => n.count)), [needs]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" className="flex-1">
        <section className="border-b bg-gradient-to-b from-primary/5 to-transparent">
          <div className="container mx-auto px-4 py-10 max-w-6xl">
            <Badge variant="outline" className="mb-3">
              {isRtl ? "بيانات مُجمّعة · مُحدَّثة كل ٥ دقائق" : "Aggregated data · refreshed every 5 minutes"}
            </Badge>
            <h1 className="text-display-2 text-balance mb-2">
              {isRtl ? "الواقع في غزة" : "Reality in Gaza"}
            </h1>
            <p className="text-muted-foreground max-w-3xl">
              {isRtl
                ? "نظرة موجزة على الاحتياجات الإنسانية المُسجّلة في بنّاؤو فلسطين، مع أرقام السياق الإنساني العام لقطاع غزة. لا تُعرض أيّ بيانات شخصية، ولا تظهر أيّ خانة تحتوي على أقل من ٥ حالات حفاظًا على الخصوصية."
                : "A summary of humanitarian needs registered through Rahma Care, alongside curated context figures for Gaza. No personal data is shown, and any cell with fewer than 5 cases is suppressed for privacy."}
            </p>
          </div>
        </section>

        <section className="container mx-auto px-4 py-8 max-w-6xl space-y-8">
          <DataState
            isLoading={loading}
            isError={!!error}
            isEmpty={
              !!needs &&
              needs.byGovernorate.length === 0 &&
              needs.byNeedType.length === 0 &&
              needs.byUrgency.length === 0 &&
              needs.totals.totalCases === 0
            }
            onRetry={() => load()}
            icon={BarChart3}
            skeletonRows={4}
            emptyTitle={isRtl ? "لا توجد بيانات للعرض بعد" : "No data to display yet"}
            emptyDescription={
              isRtl
                ? "لم تُسجَّل بيانات كافية لعرضها بأمان في الوقت الحالي. تحقّق مرة أخرى لاحقًا."
                : "There isn’t enough data to display safely right now. Please check back later."
            }
            className="space-y-8"
          >
          {needs && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="rc-lift card-hover-glow border-border/60">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {isRtl ? "إجمالي الحالات النشطة" : "Active cases"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold tabular-nums rc-count-up">{fmt(needs.totals.totalCases, isRtl)}</div>
                  </CardContent>
                </Card>
                <Card className="rc-lift card-hover-glow border-border/60">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {isRtl ? "أفراد ضمن الأسر المتأثرة" : "People in affected families"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold tabular-nums rc-count-up">{fmt(needs.totals.totalPeople, isRtl)}</div>
                  </CardContent>
                </Card>
                <Card className="rc-lift card-hover-glow border-border/60">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {isRtl ? "حالات حرجة" : "Critical cases"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold tabular-nums text-destructive rc-count-up">{fmt(needs.totals.criticalCount, isRtl)}</div>
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>{isRtl ? "الحاجات حسب المحافظة" : "Needs by governorate"}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {needs.byGovernorate.length === 0 && (
                      <div className="text-sm text-muted-foreground">
                        {isRtl ? "لا توجد بيانات كافية لعرض التفاصيل بأمان." : "Not enough data to display safely."}
                      </div>
                    )}
                    {needs.byGovernorate.map((g) => (
                      <Bar
                        key={g.governorate}
                        value={g.count}
                        max={maxGov}
                        label={govLabel(g.governorate, isRtl)}
                        count={`${fmt(g.count, isRtl)} ${isRtl ? "حالة" : "cases"} · ${fmt(g.people, isRtl)} ${isRtl ? "فرد" : "people"}`}
                        isRtl={isRtl}
                      />
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>{isRtl ? "الحاجات حسب النوع" : "Needs by type"}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {needs.byNeedType.length === 0 && (
                      <div className="text-sm text-muted-foreground">
                        {isRtl ? "لا توجد بيانات كافية." : "Not enough data."}
                      </div>
                    )}
                    {needs.byNeedType.map((n) => (
                      <Bar
                        key={n.needType}
                        value={n.count}
                        max={maxNeed}
                        label={(isRtl ? NEED_LABELS_AR : NEED_LABELS_EN)[n.needType] ?? n.needType}
                        count={fmt(n.count, isRtl)}
                        isRtl={isRtl}
                      />
                    ))}
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>{isRtl ? "حسب درجة الإلحاح" : "By urgency level"}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {needs.byUrgency.length === 0 && (
                      <div className="text-sm text-muted-foreground">
                        {isRtl ? "لا توجد بيانات كافية." : "Not enough data."}
                      </div>
                    )}
                    {needs.byUrgency.map((u) => (
                      <Badge
                        key={u.urgencyLevel}
                        variant={u.urgencyLevel === "critical" ? "destructive" : "secondary"}
                        className="text-sm"
                      >
                        {(isRtl ? URGENCY_LABELS_AR : URGENCY_LABELS_EN)[u.urgencyLevel] ?? u.urgencyLevel}
                        : {fmt(u.count, isRtl)}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {ctx && (
            <Card>
              <CardHeader>
                <CardTitle>
                  {isRtl ? `سياق إنساني عام (${ctx.asOf})` : `Humanitarian context (${ctx.asOf})`}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {ctx.metrics.map((m) => (
                    <div key={m.id} className="rounded-lg border border-border/60 bg-card p-4 rc-lift">
                      <div className="text-2xl font-bold tabular-nums rc-count-up">
                        {fmt(m.value, isRtl)}
                        <span className="text-sm font-normal text-muted-foreground ms-1">
                          {isRtl ? m.unitAr : m.unitEn}
                        </span>
                      </div>
                      <div className="text-sm text-muted-foreground mt-1">
                        {isRtl ? m.labelAr : m.labelEn}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="text-xs text-muted-foreground border-t pt-3">
                  {isRtl ? "المصادر: " : "Sources: "}
                  {ctx.sources.map((s, i) => (
                    <span key={s.id}>
                      {i > 0 ? "، " : ""}
                      {isRtl ? s.labelAr : s.labelEn}
                    </span>
                  ))}
                </div>
                <div className="text-xs text-muted-foreground italic">
                  {isRtl ? ctx.disclaimerAr : ctx.disclaimerEn}
                </div>
              </CardContent>
            </Card>
          )}
          </DataState>
        </section>
      </main>
      <Footer />
    </div>
  );
}
