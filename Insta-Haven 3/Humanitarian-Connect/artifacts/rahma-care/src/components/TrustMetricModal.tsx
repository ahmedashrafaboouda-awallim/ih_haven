import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/lib/i18n";
import { ShieldCheck, AlertTriangle, History } from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

export interface TrustMetricSummary {
  key: string;
  labelAr: string;
  labelEn: string;
  value: string;
  liveValue?: string | null;
  liveError?: boolean;
  unit?: string | null;
  source: string;
  sourceLabelAr?: string | null;
  sourceLabelEn?: string | null;
  confidence: string;
  methodologyAr?: string | null;
  methodologyEn?: string | null;
  lastVerifiedAt?: string | Date | null;
  lastVerifiedByName?: string | null;
}

interface HistoryEntry {
  value?: string;
  changedAt?: string;
  changedBy?: string;
  note?: string;
  confidence?: string;
}

interface DetailResponse {
  metric: TrustMetricSummary & { liveValue?: string | null; liveError?: boolean };
  history: HistoryEntry[];
  challengesCount: number;
}

const CONFIDENCE_COLORS: Record<string, string> = {
  confirmed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  partial: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  unconfirmed: "bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30",
  disputed: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
};

const CONFIDENCE_LABELS: Record<string, { ar: string; en: string }> = {
  confirmed: { ar: "مُؤَكَّد", en: "Confirmed" },
  partial: { ar: "جُزْئيّ", en: "Partial" },
  unconfirmed: { ar: "غَير مُؤَكَّد", en: "Unconfirmed" },
  disputed: { ar: "مُتَنازَع عَلَيه", en: "Disputed" },
};

export default function TrustMetricModal({
  metric,
  open,
  onOpenChange,
}: {
  metric: TrustMetricSummary | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    claimedValue: "",
    challengeText: "",
    evidenceUrl: "",
    submitterName: "",
    submitterEmail: "",
  });

  useEffect(() => {
    if (!open || !metric) return;
    let cancelled = false;
    setLoading(true);
    setDetail(null);
    setShowForm(false);
    setForm({ claimedValue: "", challengeText: "", evidenceUrl: "", submitterName: "", submitterEmail: "" });
    fetch(`${API_BASE}/trust/metrics/${encodeURIComponent(metric.key)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, metric]);

  if (!metric) return null;
  const m = detail?.metric ?? metric;
  const label = isRtl ? m.labelAr : m.labelEn;
  const sourceLabel = isRtl ? m.sourceLabelAr : m.sourceLabelEn;
  const methodology = isRtl ? m.methodologyAr : m.methodologyEn;
  const cInfo = CONFIDENCE_LABELS[m.confidence] ?? { ar: m.confidence, en: m.confidence };
  const display = m.liveValue ?? m.value;

  const submit = async () => {
    if (!form.challengeText.trim() || form.challengeText.trim().length < 5) {
      toast({
        title: isRtl ? "نَصّ الاِعتِراض قَصير جِدًّا" : "Challenge text is too short",
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/trust/challenges`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metricKey: metric.key,
          claimedValue: form.claimedValue || undefined,
          challengeText: form.challengeText,
          evidenceUrl: form.evidenceUrl || undefined,
          submitterName: form.submitterName || undefined,
          submitterEmail: form.submitterEmail || undefined,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      toast({
        title: isRtl ? "تَمَّ تَسجيل اِعتِراضِك" : "Your challenge was recorded",
        description: isRtl
          ? "سَيُراجِعُه فَريقُنا وَيَظهَر القَرار في صَفحة الاِعتِراضات."
          : "Our team will review it and the decision will appear on the Challenges page.",
      });
      setShowForm(false);
      setForm({ claimedValue: "", challengeText: "", evidenceUrl: "", submitterName: "", submitterEmail: "" });
    } catch {
      toast({
        title: isRtl ? "تَعَذَّرَ الإِرسال" : "Could not submit",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" dir={isRtl ? "rtl" : "ltr"}>
        <DialogHeader>
          <DialogTitle className="text-xl">{label}</DialogTitle>
          <DialogDescription className="text-xs">
            {isRtl ? "كُلّ رَقم لَه مَنهَجيّة، مَصدَر، وَتاريخ تَغييرات." : "Every number has a methodology, source, and change history."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="rounded-xl border bg-muted/40 p-4">
            <div className="flex items-baseline gap-3">
              <div className="text-4xl font-bold text-foreground tracking-tight">{display}</div>
              {m.unit && <div className="text-sm text-muted-foreground">{m.unit}</div>}
              <Badge variant="outline" className={`ms-auto border ${CONFIDENCE_COLORS[m.confidence] ?? ""}`}>
                <ShieldCheck className="h-3 w-3 me-1" aria-hidden />
                {isRtl ? cInfo.ar : cInfo.en}
              </Badge>
            </div>
            {m.liveValue != null && m.value !== m.liveValue && (
              <p className="mt-2 text-xs text-muted-foreground">
                {isRtl ? `القيمة المُخَزَّنة: ${m.value}` : `Stored value: ${m.value}`}
              </p>
            )}
            {m.liveError && (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" aria-hidden />
                {isRtl ? "تَعَذَّرَ جَلب القيمة الحَيّة، نَعرِض المُخَزَّنة." : "Live value unavailable, showing stored value."}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                {isRtl ? "المَصدَر" : "Source"}
              </div>
              <div className="text-foreground">{sourceLabel || m.source}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                {isRtl ? "آخِر تَحَقُّق" : "Last verified"}
              </div>
              <div className="text-foreground">
                {m.lastVerifiedAt ? new Date(m.lastVerifiedAt).toLocaleString(isRtl ? "ar" : "en") : "—"}
                {m.lastVerifiedByName ? ` · ${m.lastVerifiedByName}` : ""}
              </div>
            </div>
          </div>

          {methodology && (
            <div>
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                {isRtl ? "المَنهَجيّة" : "Methodology"}
              </div>
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">{methodology}</p>
            </div>
          )}

          <div>
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2 inline-flex items-center gap-1.5">
              <History className="h-3 w-3" aria-hidden />
              {isRtl ? "تاريخ التَغييرات" : "Recent history"}
            </div>
            {loading ? (
              <p className="text-xs text-muted-foreground">{isRtl ? "جارٍ التَحميل…" : "Loading…"}</p>
            ) : detail && detail.history.length > 0 ? (
              <ul className="text-xs text-foreground space-y-1.5">
                {detail.history.map((h, i) => (
                  <li key={i} className="flex items-start gap-2 border-s-2 border-muted ps-2">
                    <span className="font-mono text-foreground">{h.value ?? "—"}</span>
                    <span className="text-muted-foreground">
                      {h.changedAt ? new Date(h.changedAt).toLocaleString(isRtl ? "ar" : "en") : ""}
                    </span>
                    {h.changedBy && <span className="text-muted-foreground">· {h.changedBy}</span>}
                    {h.note && <span className="text-muted-foreground italic">· {h.note}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">{isRtl ? "لا تَغييرات مُسَجَّلة." : "No changes recorded yet."}</p>
            )}
          </div>

          <div className="border-t pt-4">
            {!showForm ? (
              <Button
                variant="outline"
                onClick={() => setShowForm(true)}
                data-testid="trust-challenge-open"
              >
                {isRtl ? "تَحَدَّ هَذا الرَّقم" : "Challenge this number"}
              </Button>
            ) : (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">
                  {isRtl ? "أَرسِل اِعتِراضًا" : "Submit a challenge"}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="claimedValue" className="text-xs">
                      {isRtl ? "القيمة المُقتَرَحة" : "Claimed value"}
                    </Label>
                    <Input
                      id="claimedValue"
                      value={form.claimedValue}
                      onChange={(e) => setForm({ ...form, claimedValue: e.target.value })}
                      data-testid="challenge-claimed-value"
                    />
                  </div>
                  <div>
                    <Label htmlFor="evidenceUrl" className="text-xs">
                      {isRtl ? "رابِط الدَّليل (اِختياريّ)" : "Evidence URL (optional)"}
                    </Label>
                    <Input
                      id="evidenceUrl"
                      type="url"
                      value={form.evidenceUrl}
                      onChange={(e) => setForm({ ...form, evidenceUrl: e.target.value })}
                      data-testid="challenge-evidence-url"
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="challengeText" className="text-xs">
                    {isRtl ? "اِشرَح اِعتِراضك" : "Describe your challenge"}
                  </Label>
                  <Textarea
                    id="challengeText"
                    rows={4}
                    value={form.challengeText}
                    onChange={(e) => setForm({ ...form, challengeText: e.target.value })}
                    data-testid="challenge-text"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="submitterName" className="text-xs">
                      {isRtl ? "اِسمُك (اِختياريّ)" : "Your name (optional)"}
                    </Label>
                    <Input
                      id="submitterName"
                      value={form.submitterName}
                      onChange={(e) => setForm({ ...form, submitterName: e.target.value })}
                      data-testid="challenge-name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="submitterEmail" className="text-xs">
                      {isRtl ? "بَريدُك (اِختياريّ)" : "Email (optional)"}
                    </Label>
                    <Input
                      id="submitterEmail"
                      type="email"
                      value={form.submitterEmail}
                      onChange={(e) => setForm({ ...form, submitterEmail: e.target.value })}
                      data-testid="challenge-email"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button onClick={submit} disabled={submitting} data-testid="challenge-submit">
                    {submitting
                      ? isRtl ? "جارٍ الإِرسال…" : "Sending…"
                      : isRtl ? "إِرسال" : "Send"}
                  </Button>
                  <Button variant="ghost" onClick={() => setShowForm(false)}>
                    {isRtl ? "إِلغاء" : "Cancel"}
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {isRtl
                    ? "يُمكِنُك إِرسال حَتّى ٥ اِعتِراضات في السّاعة. لا نَنشُر بَريدك أَبَدًا."
                    : "You can submit up to 5 challenges per hour. Your email is never published."}
                </p>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
