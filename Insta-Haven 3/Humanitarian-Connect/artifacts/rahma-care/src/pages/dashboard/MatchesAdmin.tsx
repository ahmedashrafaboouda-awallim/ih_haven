import { useEffect, useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  CheckCircle2,
  XCircle,
  Copy as CopyIcon,
  Loader2,
  RefreshCw,
  Network,
  Sparkles,
  AlertCircle,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type EntrySummary = {
  id: string;
  entryType: "looking_for" | "i_am_here";
  subjectName: string;
  subjectAgeRange: string;
  subjectGender: string;
  lastKnownGov: string;
  lastKnownArea: string;
  lastSeenDate: string | null;
  relation: string;
  contactName: string;
  contactPhone: string;
  contactPhoneVisible: boolean;
  additionalInfo: string;
  status: string;
  trackingCode: string;
  createdAt: string;
};

type MatchRow = {
  id: string;
  score: number;
  scoreBreakdown: { name: number; age: number; governorate: number; area: number };
  status: "suggested" | "confirmed" | "rejected" | "duplicate";
  reviewerNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lookingFor: EntrySummary | null;
  iAmHere: EntrySummary | null;
};

type StatusFilter = "suggested" | "confirmed" | "rejected" | "duplicate";

function authHeaders(): HeadersInit {
  const token = localStorage.getItem("rahma_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const STATUS_LABEL: Record<StatusFilter, { ar: string; en: string; tone: string }> = {
  suggested: { ar: "مقترَح", en: "Suggested", tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40" },
  confirmed: { ar: "مؤكَّد", en: "Confirmed", tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40" },
  rejected: { ar: "مرفوض", en: "Rejected", tone: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40" },
  duplicate: { ar: "مكرَّر", en: "Duplicate", tone: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/40" },
};

const FIELD_LABELS = {
  name: { ar: "الاسم", en: "Name" },
  age: { ar: "الفئة العمرية", en: "Age range" },
  governorate: { ar: "المحافظة", en: "Governorate" },
  area: { ar: "المنطقة", en: "Area" },
};

function pctText(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function diffClass(equal: boolean): string {
  return equal
    ? "border-emerald-500/40 bg-emerald-500/[0.06]"
    : "border-rose-500/30 bg-rose-500/[0.05]";
}

function FieldCompare({
  label,
  lf,
  ih,
  equalScore,
  isRtl,
}: {
  label: string;
  lf: string;
  ih: string;
  equalScore: number;
  isRtl: boolean;
}) {
  const equal = equalScore >= 0.9;
  return (
    <div className={`grid grid-cols-2 gap-2 rounded-md border px-3 py-2 ${diffClass(equal)}`}>
      <div className="min-w-0">
        <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground">
          {label} · {isRtl ? "أبحث عن" : "Looking for"}
        </div>
        <div className="text-sm font-medium truncate">{lf || (isRtl ? "—" : "—")}</div>
      </div>
      <div className="min-w-0">
        <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground">
          {label} · {isRtl ? "أنا هنا" : "I am here"}
        </div>
        <div className="text-sm font-medium truncate">{ih || (isRtl ? "—" : "—")}</div>
      </div>
    </div>
  );
}

function ScoreBar({ label, value, isRtl }: { label: string; value: number; isRtl: boolean }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums" dir="ltr">
          {pctText(value)}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden" aria-hidden>
        <div
          className="h-full bg-primary transition-[width]"
          style={{ width: `${pct}%`, marginInlineStart: isRtl ? `auto` : undefined }}
        />
      </div>
    </div>
  );
}

export default function MatchesAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [tab, setTab] = useState<StatusFilter>("suggested");
  const [minScore, setMinScore] = useState<number>(0.55);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState<string | null>(null);
  const [runPending, setRunPending] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const fetchMatches = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("status", tab);
      params.set("minScore", String(minScore));
      params.set("pageSize", "60");
      const r = await fetch(`${API_BASE}/reunification-matches?${params.toString()}`, {
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("load");
      const j = (await r.json()) as { matches: MatchRow[]; total: number };
      setMatches(j.matches);
      setTotal(j.total);
    } catch {
      setError(isRtl ? "تعذّر تحميل الاقتراحات." : "Could not load suggestions.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchMatches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    const id = setTimeout(() => {
      void fetchMatches();
    }, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minScore]);

  async function review(
    id: string,
    status: "confirmed" | "rejected" | "duplicate",
    successMsg: { ar: string; en: string },
  ) {
    setActionPending(id);
    try {
      const body = { status, reviewerNote: notes[id] ?? "" };
      const r = await fetch(`${API_BASE}/reunification-matches/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error("patch");
      toast({ title: isRtl ? successMsg.ar : successMsg.en });
      await fetchMatches();
    } catch {
      toast({ title: isRtl ? "تعذّر التحديث" : "Update failed", variant: "destructive" });
    } finally {
      setActionPending(null);
    }
  }

  async function runPass() {
    setRunPending(true);
    try {
      const r = await fetch(`${API_BASE}/reunification-matches/run`, {
        method: "POST",
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("run");
      const j = (await r.json()) as { newMatches: number };
      toast({
        title: isRtl
          ? `تمّت دورة المطابقة. ${j.newMatches} اقتراح جديد.`
          : `Match pass complete. ${j.newMatches} new suggestion(s).`,
      });
      await fetchMatches();
    } catch {
      toast({ title: isRtl ? "تعذّر تشغيل الدورة" : "Match pass failed", variant: "destructive" });
    } finally {
      setRunPending(false);
    }
  }

  const headline = useMemo(
    () => (isRtl ? "اقتراحات لمّ شمل" : "Reunification suggestions"),
    [isRtl],
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-1.5">
            <Badge variant="outline" className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              {isRtl ? "محرّك مطابقة آليّ" : "Auto-matching engine"}
            </Badge>
            <h1 className="text-2xl font-bold tracking-tight inline-flex items-center gap-2">
              <Network className="h-6 w-6 text-primary" />
              {headline}
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              {isRtl
                ? "يقترح النظام تلقائيًا تطابقات بين بلاغات «أبحث عن» و«أنا هنا» باستخدام الاسم والعمر والمكان. راجع كل اقتراح يدويًا وأكّد لمّ الشمل أو ارفض."
                : "The engine automatically pairs 'looking for' and 'i am here' listings using name, age, and location signals. Review each suggestion manually and confirm a reunion, or reject it."}
            </p>
          </div>
          <Button onClick={runPass} disabled={runPending} data-testid="matches-run-pass">
            {runPending ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <RefreshCw className="h-4 w-4 me-2" />}
            {isRtl ? "تشغيل بحث جديد" : "Run new pass"}
          </Button>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {isRtl ? "تصفية الاقتراحات" : "Filter suggestions"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Tabs value={tab} onValueChange={(v) => setTab(v as StatusFilter)}>
              <TabsList>
                {(["suggested", "confirmed", "rejected", "duplicate"] as StatusFilter[]).map((s) => (
                  <TabsTrigger key={s} value={s}>
                    {isRtl ? STATUS_LABEL[s].ar : STATUS_LABEL[s].en}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-end">
              <div>
                <div className="flex items-center justify-between mb-2 text-xs text-muted-foreground">
                  <span>{isRtl ? "أدنى درجة تطابق" : "Minimum match score"}</span>
                  <span className="font-medium tabular-nums" dir="ltr">{pctText(minScore)}</span>
                </div>
                <Slider
                  value={[minScore]}
                  onValueChange={(v) => setMinScore(v[0] ?? 0.55)}
                  min={0}
                  max={1}
                  step={0.05}
                  data-testid="matches-min-score"
                />
              </div>
              <div className="text-sm text-muted-foreground">
                {!loading && (
                  <span>
                    {total} {isRtl ? "اقتراح" : "suggestion(s)"}
                  </span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {loading && (
          <div className="flex items-center justify-center gap-3 py-12 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            {isRtl ? "جارٍ التحميل…" : "Loading…"}
          </div>
        )}
        {error && !loading && (
          <div className="flex items-center justify-center gap-3 py-12 text-destructive">
            <AlertCircle className="h-5 w-5" />
            {error}
          </div>
        )}
        {!loading && !error && matches.length === 0 && (
          <div className="text-center py-16 text-muted-foreground border rounded-xl bg-card">
            <Network className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p className="max-w-md mx-auto">
              {isRtl
                ? "لا توجد اقتراحات في هذه الفئة. شغّل دورة جديدة أو خفّف الفلتر."
                : "No suggestions in this view. Run a new pass or relax the filter."}
            </p>
          </div>
        )}

        <div className="space-y-5">
          {matches.map((m) => {
            const lf = m.lookingFor;
            const ih = m.iAmHere;
            const tone = STATUS_LABEL[m.status].tone;
            return (
              <Card key={m.id} data-testid={`match-card-${m.id}`}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3 flex-wrap">
                      <Badge className={`border ${tone}`} variant="outline">
                        {isRtl ? STATUS_LABEL[m.status].ar : STATUS_LABEL[m.status].en}
                      </Badge>
                      <div className="text-2xl font-bold tabular-nums" dir="ltr">
                        {pctText(m.score)}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {isRtl ? "درجة التطابق الكلّية" : "Overall match score"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span dir="ltr">{lf?.trackingCode ?? "—"}</span>
                      <span>↔</span>
                      <span dir="ltr">{ih?.trackingCode ?? "—"}</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-5">
                    <div className="space-y-2">
                      <FieldCompare
                        label={isRtl ? FIELD_LABELS.name.ar : FIELD_LABELS.name.en}
                        lf={lf?.subjectName ?? ""}
                        ih={ih?.subjectName ?? ""}
                        equalScore={m.scoreBreakdown.name}
                        isRtl={isRtl}
                      />
                      <FieldCompare
                        label={isRtl ? FIELD_LABELS.age.ar : FIELD_LABELS.age.en}
                        lf={lf?.subjectAgeRange ?? ""}
                        ih={ih?.subjectAgeRange ?? ""}
                        equalScore={m.scoreBreakdown.age}
                        isRtl={isRtl}
                      />
                      <FieldCompare
                        label={isRtl ? FIELD_LABELS.governorate.ar : FIELD_LABELS.governorate.en}
                        lf={lf?.lastKnownGov ?? ""}
                        ih={ih?.lastKnownGov ?? ""}
                        equalScore={m.scoreBreakdown.governorate}
                        isRtl={isRtl}
                      />
                      <FieldCompare
                        label={isRtl ? FIELD_LABELS.area.ar : FIELD_LABELS.area.en}
                        lf={lf?.lastKnownArea ?? ""}
                        ih={ih?.lastKnownArea ?? ""}
                        equalScore={m.scoreBreakdown.area}
                        isRtl={isRtl}
                      />
                    </div>
                    <div className="space-y-3 rounded-md border bg-muted/30 p-3">
                      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        {isRtl ? "تفصيل الدرجة" : "Score breakdown"}
                      </div>
                      <ScoreBar
                        label={isRtl ? FIELD_LABELS.name.ar : FIELD_LABELS.name.en}
                        value={m.scoreBreakdown.name}
                        isRtl={isRtl}
                      />
                      <ScoreBar
                        label={isRtl ? FIELD_LABELS.age.ar : FIELD_LABELS.age.en}
                        value={m.scoreBreakdown.age}
                        isRtl={isRtl}
                      />
                      <ScoreBar
                        label={isRtl ? FIELD_LABELS.governorate.ar : FIELD_LABELS.governorate.en}
                        value={m.scoreBreakdown.governorate}
                        isRtl={isRtl}
                      />
                      <ScoreBar
                        label={isRtl ? FIELD_LABELS.area.ar : FIELD_LABELS.area.en}
                        value={m.scoreBreakdown.area}
                        isRtl={isRtl}
                      />
                    </div>
                  </div>

                  {(lf?.contactPhone || ih?.contactPhone) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-md border bg-card p-3">
                        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                          {isRtl ? "تواصل بلاغ «أبحث عن»" : "Contact (looking for)"}
                        </div>
                        <div>{lf?.contactName || (isRtl ? "—" : "—")}</div>
                        {lf?.contactPhone ? (
                          <a
                            className="underline"
                            dir="ltr"
                            href={`tel:${lf.contactPhone}`}
                          >
                            {lf.contactPhone}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">{isRtl ? "لا تواصل" : "No contact"}</span>
                        )}
                      </div>
                      <div className="rounded-md border bg-card p-3">
                        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                          {isRtl ? "تواصل بلاغ «أنا هنا»" : "Contact (i am here)"}
                        </div>
                        <div>{ih?.contactName || (isRtl ? "—" : "—")}</div>
                        {ih?.contactPhone ? (
                          <a
                            className="underline"
                            dir="ltr"
                            href={`tel:${ih.contactPhone}`}
                          >
                            {ih.contactPhone}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">{isRtl ? "لا تواصل" : "No contact"}</span>
                        )}
                      </div>
                    </div>
                  )}

                  {(lf?.additionalInfo || ih?.additionalInfo) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-muted-foreground italic">
                      {lf?.additionalInfo && <p>"{lf.additionalInfo}"</p>}
                      {ih?.additionalInfo && <p>"{ih.additionalInfo}"</p>}
                    </div>
                  )}

                  {m.status === "suggested" && (
                    <div className="space-y-3">
                      <Input
                        placeholder={isRtl ? "ملاحظة المراجع (اختياري)" : "Reviewer note (optional)"}
                        value={notes[m.id] ?? ""}
                        onChange={(e) => setNotes((n) => ({ ...n, [m.id]: e.target.value }))}
                        data-testid={`match-note-${m.id}`}
                      />
                      <div className="flex flex-wrap gap-2 justify-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void review(m.id, "duplicate", { ar: "تمّ تعليمه كمكرّر", en: "Marked duplicate" })
                          }
                          disabled={actionPending === m.id}
                          data-testid={`match-duplicate-${m.id}`}
                        >
                          <CopyIcon className="h-4 w-4 me-1" />
                          {isRtl ? "مكرّر" : "Duplicate"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void review(m.id, "rejected", { ar: "تمّ الرفض", en: "Rejected" })
                          }
                          disabled={actionPending === m.id}
                          data-testid={`match-reject-${m.id}`}
                        >
                          <XCircle className="h-4 w-4 me-1" />
                          {isRtl ? "ليس نفس الشخص" : "Not the same person"}
                        </Button>
                        <Button
                          size="sm"
                          onClick={() =>
                            void review(m.id, "confirmed", {
                              ar: "تمّ تأكيد التطابق",
                              en: "Match confirmed",
                            })
                          }
                          disabled={actionPending === m.id}
                          data-testid={`match-confirm-${m.id}`}
                        >
                          {actionPending === m.id ? (
                            <Loader2 className="h-4 w-4 me-1 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 me-1" />
                          )}
                          {isRtl ? "مطابقة" : "Confirm match"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {m.status !== "suggested" && m.reviewerNote && (
                    <div className="rounded-md border bg-muted/40 p-3 text-xs">
                      <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                        {isRtl ? "ملاحظة المراجع" : "Reviewer note"}
                      </div>
                      {m.reviewerNote}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </DashboardLayout>
  );
}
