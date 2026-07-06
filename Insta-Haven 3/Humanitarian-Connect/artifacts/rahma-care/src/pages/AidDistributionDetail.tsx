import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { DataState } from "@/components/ui/data-state";
import { CARGO_LABEL } from "./AidDistributions";
import {
  Truck,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  CalendarDays,
  MapPin,
  Users,
  Send,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  PackageX,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const STATUS_FLOW = ["planned", "in_transit", "delivered"] as const;
const STATUS_LABEL: Record<string, { ar: string; en: string }> = {
  planned: { ar: "مُخطّطة", en: "Planned" },
  in_transit: { ar: "في الطريق", en: "In transit" },
  delivered: { ar: "تم التسليم", en: "Delivered" },
  cancelled: { ar: "ملغاة", en: "Cancelled" },
};

const ROLE_LABEL: Record<string, { ar: string; en: string }> = {
  beneficiary: { ar: "مستفيد", en: "Beneficiary" },
  volunteer: { ar: "متطوّع", en: "Volunteer" },
  observer: { ar: "مراقب", en: "Observer" },
};

const KIND_LABEL: Record<string, { ar: string; en: string; Icon: typeof CheckCircle2; tone: string }> = {
  received: { ar: "استُلم", en: "Received", Icon: CheckCircle2, tone: "text-emerald-600" },
  partial: { ar: "جزئي", en: "Partial", Icon: AlertTriangle, tone: "text-amber-600" },
  not_received: { ar: "لم يُستلم", en: "Not received", Icon: XCircle, tone: "text-rose-600" },
};

type Confirmation = {
  id: string;
  reporterRole: string;
  reporterName: string | null;
  locationDescription: string;
  reportedAt: string;
  kind: string;
  notesAr: string;
  notesEn: string;
  photoUrl: string | null;
};

type Detail = {
  id: string;
  orgName: string;
  convoyTitleAr: string;
  convoyTitleEn: string;
  cargoSummaryAr: string;
  cargoSummaryEn: string;
  cargoCategories: string[];
  plannedDate: string | null;
  targetGovernorate: string;
  targetArea: string;
  estimatedBeneficiaries: number | null;
  status: string;
  verifiedAt: string | null;
  createdAt: string;
  confirmationCounts: { received: number; partial: number; not_received: number };
  confirmations: Confirmation[];
};

function formatDateTime(iso: string, lang: "ar" | "en"): string {
  try {
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function AidDistributionDetail() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { language, isRtl } = useLanguage();
  const lang: "ar" | "en" = language === "ar" ? "ar" : "en";
  const { toast } = useToast();

  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Track a 404 distinctly from network failures: not-found is rendered as a
  // friendly "empty" state (no retry), network errors get the retry block.
  const [notFound, setNotFound] = useState(false);

  const [reporterRole, setReporterRole] = useState("observer");
  const [reporterName, setReporterName] = useState("");
  const [reporterContact, setReporterContact] = useState("");
  const [locationDescription, setLocationDescription] = useState("");
  const [kind, setKind] = useState("received");
  const [notesAr, setNotesAr] = useState("");
  const [notesEn, setNotesEn] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Extracted into useCallback so the DataState retry block can re-invoke it.
  const fetchDetail = useCallback(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    setNotFound(false);
    fetch(`${API_BASE}/aid-distributions/${id}`)
      .then(async (r) => {
        if (r.status === 404) throw new Error("notfound");
        if (!r.ok) throw new Error("network");
        return (await r.json()) as Detail;
      })
      .then(setData)
      .catch((e) => {
        if ((e as Error).message === "notfound") {
          setNotFound(true);
        } else {
          setError(isRtl ? "تعذّر تحميل التفاصيل." : "Could not load details.");
        }
      })
      .finally(() => setLoading(false));
  }, [id, isRtl]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const submitConfirmation = async () => {
    if (!id) return;
    setSubmitting(true);
    try {
      const r = await fetch(`${API_BASE}/aid-distributions/${id}/confirmations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reporterRole,
          reporterName: reporterName.trim() || undefined,
          reporterContact: reporterContact.trim() || undefined,
          locationDescription: locationDescription.trim(),
          kind,
          notesAr: notesAr.trim(),
          notesEn: notesEn.trim(),
        }),
      });
      if (!r.ok) throw new Error("submit");
      toast({
        title: isRtl ? "تم تسجيل الإفادة" : "Report recorded",
        description: isRtl
          ? "شكرًا لإسهامك في الشفافية الإنسانية."
          : "Thank you for contributing to humanitarian transparency.",
      });
      setReporterName("");
      setReporterContact("");
      setLocationDescription("");
      setNotesAr("");
      setNotesEn("");
      fetchDetail();
    } catch {
      toast({
        title: isRtl ? "تعذّر إرسال الإفادة" : "Could not submit report",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const Arrow = isRtl ? ArrowRight : ArrowLeft;

  // TS won't narrow `data` to non-null inside DataState children, so the record
  // markup is guarded with `{data && (...)}` (lesson 1). Loading -> skeleton,
  // a 404 -> friendly "not found" empty, network failure -> retry block.
  const title = data
    ? lang === "ar"
      ? data.convoyTitleAr || data.convoyTitleEn
      : data.convoyTitleEn || data.convoyTitleAr
    : "";
  const cargo = data
    ? lang === "ar"
      ? data.cargoSummaryAr || data.cargoSummaryEn
      : data.cargoSummaryEn || data.cargoSummaryAr
    : "";
  const currentIdx = data ? STATUS_FLOW.indexOf(data.status as (typeof STATUS_FLOW)[number]) : -1;
  const cancelled = data?.status === "cancelled";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" className="flex-1">
        <DataState
          isLoading={loading}
          isError={!!error}
          isEmpty={notFound}
          onRetry={fetchDetail}
          errorDescription={error}
          className="container mx-auto px-4 py-16 max-w-5xl"
          icon={PackageX}
          emptyTitle={isRtl ? "لم يُعثر على التوزيع" : "Distribution not found"}
          emptyDescription={isRtl
            ? "قد تكون هذه القافلة قد أُزيلت أو أنّ الرابط غير صحيح."
            : "This convoy may have been removed, or the link is incorrect."}
          emptyAction={
            <Link href="/distributions" className="text-primary inline-flex items-center gap-1.5">
              <Arrow className="h-4 w-4" />
              {isRtl ? "العودة إلى القوافل" : "Back to convoys"}
            </Link>
          }
          skeleton={
            <div className="space-y-6" aria-hidden="true">
              <div className="h-6 w-32 rounded bg-muted/40 rc-shimmer" />
              <div className="h-10 w-2/3 rounded bg-muted/40 rc-shimmer" />
              <div className="h-4 w-1/2 rounded bg-muted/40 rc-shimmer" />
              <div className="h-40 w-full rounded-xl bg-muted/40 rc-shimmer" />
              <span className="sr-only" aria-live="polite">{isRtl ? "جارٍ التحميل…" : "Loading…"}</span>
            </div>
          }
        >
        {data && (
        <>
        <section className="border-b bg-gradient-to-b from-primary/[0.07] via-primary/[0.03] to-transparent">
          <div className="container mx-auto px-4 py-10 max-w-5xl">
            <PageHeader
              className="mb-4"
              crumbs={[
                { label: isRtl ? "الرئيسية" : "Home", href: "/" },
                { label: isRtl ? "القوافل" : "Convoys", href: "/distributions" },
                { label: title || (isRtl ? "قافلة إغاثة" : "Aid Convoy") },
              ]}
            />
            <Badge variant="outline" className="mb-3 inline-flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5" />
              {data.orgName}
            </Badge>
            <h1 className="text-display-2 text-balance mb-2">
              {title || (isRtl ? "قافلة إغاثة" : "Aid Convoy")}
            </h1>
            {cargo && <p className="text-base text-muted-foreground max-w-3xl mt-2">{cargo}</p>}

            {/* Status timeline */}
            <div
              className="mt-6 flex items-center gap-2 flex-wrap"
              aria-label={isRtl ? "مسار حالة القافلة" : "Convoy status timeline"}
            >
              {STATUS_FLOW.map((s, i) => {
                const reached = !cancelled && i <= currentIdx;
                return (
                  <div key={s} className="flex items-center gap-2">
                    <div
                      className={`px-3 py-1 rounded-full text-xs border ${
                        reached
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background text-muted-foreground border-border"
                      }`}
                    >
                      {STATUS_LABEL[s][lang]}
                    </div>
                    {i < STATUS_FLOW.length - 1 && (
                      <span className="text-muted-foreground" aria-hidden>
                        {isRtl ? "←" : "→"}
                      </span>
                    )}
                  </div>
                );
              })}
              {cancelled && (
                <Badge variant="outline" className="bg-muted text-muted-foreground border-border">
                  {STATUS_LABEL.cancelled[lang]}
                </Badge>
              )}
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
              <div className="inline-flex items-center gap-2 text-muted-foreground">
                <MapPin className="h-4 w-4" />
                {data.targetGovernorate}{data.targetArea ? ` · ${data.targetArea}` : ""}
              </div>
              <div className="inline-flex items-center gap-2 text-muted-foreground">
                <CalendarDays className="h-4 w-4" />
                {data.plannedDate ?? (isRtl ? "غير محدد" : "Unscheduled")}
              </div>
              {data.estimatedBeneficiaries != null && (
                <div className="inline-flex items-center gap-2 text-muted-foreground">
                  <Users className="h-4 w-4" />
                  {data.estimatedBeneficiaries.toLocaleString(isRtl ? "ar-EG" : "en")}{" "}
                  {isRtl ? "مستفيد تقريبًا" : "beneficiaries (est.)"}
                </div>
              )}
            </div>

            {data.cargoCategories?.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {data.cargoCategories.map((c) => (
                  <span key={c} className={`text-xs px-2.5 py-1 rounded-full ${CARGO_LABEL[c]?.tone ?? ""}`}>
                    {CARGO_LABEL[c]?.[lang] ?? c}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="container mx-auto px-4 py-8 max-w-5xl grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-6">
          {/* Confirmations timeline */}
          <div>
            <h2 className="font-display text-xl font-semibold mb-4">
              {isRtl ? "بلاغات الميدان" : "Field confirmations"}
            </h2>
            {data.confirmations.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground border rounded-xl">
                {isRtl
                  ? "لا توجد إفادات بعد. كن أول من يبلّغ عن الاستلام."
                  : "No confirmations yet. Be the first to report receipt."}
              </div>
            ) : (
              <ol className="space-y-3">
                {data.confirmations.map((c) => {
                  const k = KIND_LABEL[c.kind] ?? KIND_LABEL.received;
                  const KIcon = k.Icon;
                  const note = lang === "ar" ? c.notesAr || c.notesEn : c.notesEn || c.notesAr;
                  return (
                    <li key={c.id}>
                      <Card>
                        <CardContent className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div className="inline-flex items-center gap-2">
                              <KIcon className={`h-4 w-4 ${k.tone}`} />
                              <span className="font-medium text-sm">{k[lang]}</span>
                              <span className="text-xs text-muted-foreground">
                                · {ROLE_LABEL[c.reporterRole]?.[lang] ?? c.reporterRole}
                              </span>
                            </div>
                            <span className="text-xs text-muted-foreground">{formatDateTime(c.reportedAt, lang)}</span>
                          </div>
                          {c.locationDescription && (
                            <div className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5" />
                              {c.locationDescription}
                            </div>
                          )}
                          {note && <p className="text-sm">{note}</p>}
                        </CardContent>
                      </Card>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* Report form */}
          <aside>
            <Card>
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary mt-0.5" />
                  <div>
                    <h3 className="font-display text-lg font-semibold">
                      {isRtl ? "أبلغ عن استلام" : "Report receipt"}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {isRtl
                        ? "بياناتك للتواصل تبقى سرّية ولا تُعرَض علنًا."
                        : "Your contact details remain private and are never shown publicly."}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>{isRtl ? "صفتك" : "Your role"}</Label>
                  <Select value={reporterRole} onValueChange={setReporterRole}>
                    <SelectTrigger aria-label={isRtl ? "صفتك" : "Your role"}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(ROLE_LABEL).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v[lang]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>{isRtl ? "حالة الاستلام" : "Receipt status"}</Label>
                  <Select value={kind} onValueChange={setKind}>
                    <SelectTrigger aria-label={isRtl ? "حالة الاستلام" : "Receipt status"}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(KIND_LABEL).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v[lang]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>{isRtl ? "وصف الموقع" : "Location description"}</Label>
                  <Input
                    aria-label={isRtl ? "وصف الموقع" : "Location description"}
                    value={locationDescription}
                    onChange={(e) => setLocationDescription(e.target.value)}
                    placeholder={isRtl ? "مثال: حيّ التفاح، نقطة التوزيع" : "e.g. Tuffah district, distribution point"}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>{isRtl ? "اسم المُبلِّغ (اختياري)" : "Your name (optional)"}</Label>
                  <Input aria-label={isRtl ? "اسم المُبلِّغ (اختياري)" : "Your name (optional)"} value={reporterName} onChange={(e) => setReporterName(e.target.value)} />
                </div>

                <div className="space-y-1.5">
                  <Label>{isRtl ? "تواصل خاص (لن يُنشر)" : "Private contact (never published)"}</Label>
                  <Input aria-label={isRtl ? "تواصل خاص (لن يُنشر)" : "Private contact (never published)"} value={reporterContact} onChange={(e) => setReporterContact(e.target.value)} />
                </div>

                <div className="space-y-1.5">
                  <Label>{isRtl ? "ملاحظات بالعربية" : "Notes (Arabic)"}</Label>
                  <Textarea aria-label={isRtl ? "ملاحظات بالعربية" : "Notes (Arabic)"} rows={3} dir="rtl" value={notesAr} onChange={(e) => setNotesAr(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>{isRtl ? "ملاحظات بالإنجليزية" : "Notes (English)"}</Label>
                  <Textarea aria-label={isRtl ? "ملاحظات بالإنجليزية" : "Notes (English)"} rows={3} dir="ltr" value={notesEn} onChange={(e) => setNotesEn(e.target.value)} />
                </div>

                <Button onClick={() => void submitConfirmation()} disabled={submitting} className="w-full gap-2">
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {isRtl ? "إرسال الإفادة" : "Submit report"}
                </Button>
              </CardContent>
            </Card>
          </aside>
        </section>
        </>
        )}
        </DataState>
      </main>
      <Footer />
    </div>
  );
}
