import { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import { useToast } from "@/hooks/use-toast";
import { usePushSubscribe } from "@/lib/usePushSubscribe";
import {
  CheckCircle2,
  Loader2,
  Clock,
  XCircle,
  SearchX,
  ClipboardCheck,
  Truck,
  Activity,
  Bell,
  BellRing,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type TrackResponse = {
  trackingCode: string;
  status: string;
  urgencyLevel: string;
  patientFirstName: string;
  lastUpdated: string;
  declineReason?: string;
};

const STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  submitted: { ar: "تم الاستلام", en: "Submitted" },
  reviewing: { ar: "قيد المراجعة الطبية", en: "Under medical review" },
  awaiting_coord: { ar: "بانتظار التنسيق على المعبر", en: "Awaiting border coordination" },
  in_transit: { ar: "في طريقه للإخلاء", en: "In transit" },
  completed: { ar: "تم الإخلاء", en: "Evacuation completed" },
  declined: { ar: "لم يُقبل الطلب", en: "Request not accepted" },
};

const URGENCY_LABELS: Record<string, { ar: string; en: string; tone: string }> = {
  critical: { ar: "حرج", en: "Critical", tone: "bg-red-600 text-white" },
  severe: { ar: "شديد", en: "Severe", tone: "bg-orange-500 text-white" },
  urgent: { ar: "عاجل", en: "Urgent", tone: "bg-amber-500 text-white" },
};

const TIMELINE: Array<{ key: string; icon: typeof Clock }> = [
  { key: "submitted", icon: ClipboardCheck },
  { key: "reviewing", icon: Activity },
  { key: "awaiting_coord", icon: Clock },
  { key: "in_transit", icon: Truck },
  { key: "completed", icon: CheckCircle2 },
];

export default function MedicalEvacuationTrack() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const params = useParams<{ code: string }>();
  const code = (params.code ?? "").toUpperCase();

  const [data, setData] = useState<TrackResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const push = usePushSubscribe();
  const [pushBusy, setPushBusy] = useState(false);
  const handlePushSubscribe = async () => {
    setPushBusy(true);
    const ok = await push.subscribe({
      trackingCode: code,
      topics: ["case_status"],
    });
    setPushBusy(false);
    if (ok) {
      toast({
        title: isRtl ? "تم تفعيل التنبيهات" : "Push alerts enabled",
        description: isRtl
          ? "ستتلقى إشعارًا عند تحديث حالتك."
          : "You will be notified when your status changes.",
      });
    } else if (push.permission === "denied") {
      toast({
        title: isRtl ? "الإذن مرفوض" : "Permission denied",
        description: isRtl
          ? "فعّل التنبيهات من إعدادات المتصفح."
          : "Enable notifications from your browser settings.",
        variant: "destructive",
      });
    } else if (push.permission === "unsupported") {
      toast({
        title: isRtl ? "غير مدعوم" : "Not supported",
        description: isRtl
          ? "متصفحك لا يدعم التنبيهات الدفعية."
          : "Your browser does not support push notifications.",
        variant: "destructive",
      });
    } else {
      toast({
        title: isRtl ? "تعذّر الاشتراك" : "Subscription failed",
        description: push.error ?? "",
        variant: "destructive",
      });
    }
  };

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setError(null);
    fetch(`${API_BASE}/medical-evacuations/track/${encodeURIComponent(code)}`)
      .then(async (r) => {
        if (r.status === 404) { setNotFound(true); return null; }
        if (!r.ok) throw new Error("network");
        return (await r.json()) as TrackResponse;
      })
      .then((j) => { if (!cancelled && j) setData(j); })
      .catch(() => {
        if (!cancelled) setError(isRtl ? "تعذّر الاتصال. حاول مجددًا." : "Connection failed. Try again.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [code, isRtl]);

  useEffect(() => load(), [load]);

  const isDeclined = data?.status === "declined";
  const currentIdx = data ? TIMELINE.findIndex((s) => s.key === data.status) : -1;

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString(isRtl ? "ar-EG" : "en-GB", {
      year: "numeric", month: "long", day: "numeric",
      hour: "2-digit", minute: "2-digit",
    });

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" className="flex-1">
        <section className="relative border-b bg-gradient-to-b from-red-600/10 to-transparent">
          <div className="absolute inset-x-0 h-1 bg-red-600" aria-hidden />
          <div className="container mx-auto px-4 py-10 max-w-2xl">
            <PageHeader
              className="mb-4"
              crumbs={[
                { label: isRtl ? "الرئيسية" : "Home", href: "/" },
                { label: isRtl ? "الإخلاء الطبي" : "Medical evacuation", href: "/medical-evacuation" },
                { label: code },
              ]}
            />
            <h1 className="text-display-2 text-balance mb-2">
              {isRtl ? "حالة طلب الإخلاء الطبي" : "Medical Evacuation Status"}
            </h1>
            <p className="text-muted-foreground">
              {isRtl ? "رمز التتبع" : "Tracking code"}:{" "}
              <span className="font-mono font-semibold text-foreground" dir="ltr" data-testid="text-code">
                {code}
              </span>
            </p>
          </div>
        </section>

        <section className="container mx-auto px-4 py-8 max-w-2xl">
          <DataState
            isLoading={loading}
            isError={!!error}
            isEmpty={notFound}
            onRetry={() => load()}
            icon={SearchX}
            errorDescription={error ?? undefined}
            emptyTitle={isRtl ? "لم يُعثر على إخلاء بهذا المرجع" : "No evacuation found for this reference"}
            emptyDescription={
              isRtl
                ? "تأكد من الرمز ثم حاول مرة أخرى. الرمز مكوَّن من \"MED-\" و٦ أحرف/أرقام."
                : "Check the code and try again. The code starts with \"MED-\" followed by 6 characters."
            }
            emptyAction={
              <Button asChild variant="outline">
                <Link href="/medical-evacuation">
                  {isRtl ? "العودة لصفحة الإخلاء" : "Back to evacuation page"}
                </Link>
              </Button>
            }
          >
          {data && (
            <div className="space-y-6" role="status" aria-live="polite">
              <Card>
                <CardContent className="p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
                        {isRtl ? "المريض" : "Patient"}
                      </div>
                      <div className="text-xl font-semibold" data-testid="text-first-name">
                        {data.patientFirstName || (isRtl ? "غير محدد" : "Unspecified")}
                      </div>
                    </div>
                    <Badge
                      className={`${URGENCY_LABELS[data.urgencyLevel]?.tone ?? "bg-muted"} text-sm px-3 py-1`}
                      data-testid="badge-urgency"
                    >
                      {(isRtl
                        ? URGENCY_LABELS[data.urgencyLevel]?.ar
                        : URGENCY_LABELS[data.urgencyLevel]?.en) ?? data.urgencyLevel}
                    </Badge>
                  </div>

                  <div className="border-t pt-4">
                    <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
                      {isRtl ? "الحالة الحالية" : "Current status"}
                    </div>
                    <div
                      className={`text-lg font-semibold ${isDeclined ? "text-red-700 dark:text-red-300" : "text-foreground"}`}
                      data-testid="text-status"
                    >
                      {(isRtl
                        ? STATUS_LABELS[data.status]?.ar
                        : STATUS_LABELS[data.status]?.en) ?? data.status}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {isRtl ? "آخر تحديث" : "Last updated"}: {formatTime(data.lastUpdated)}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {isDeclined && data.declineReason && (
                <Card className="border-red-600/40 bg-red-50/40 dark:bg-red-950/20">
                  <CardContent className="p-5">
                    <div className="flex items-start gap-3">
                      <XCircle className="h-5 w-5 text-red-600 dark:text-red-300 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-red-800 dark:text-red-200 mb-1">
                          {isRtl ? "سبب عدم القبول" : "Reason this request was not accepted"}
                        </div>
                        <p className="text-sm text-red-900/90 dark:text-red-100/90 leading-relaxed whitespace-pre-wrap">
                          {data.declineReason}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {!isDeclined && (
                <Card>
                  <CardContent className="p-6">
                    <div className="text-xs uppercase tracking-widest text-muted-foreground mb-4">
                      {isRtl ? "مسار الطلب" : "Request progress"}
                    </div>
                    <ol className="relative">
                      {TIMELINE.map((step, i) => {
                        const reached = currentIdx >= 0 && i <= currentIdx;
                        const isCurrent = i === currentIdx;
                        const Icon = step.icon;
                        return (
                          <li key={step.key} className="flex gap-4 pb-6 last:pb-0 relative">
                            {i < TIMELINE.length - 1 && (
                              <span
                                className={`absolute top-9 ${isRtl ? "right-[15px]" : "left-[15px]"} bottom-0 w-0.5 ${reached && i < currentIdx ? "bg-red-600" : "bg-border"}`}
                                aria-hidden
                              />
                            )}
                            <div
                              className={`relative h-8 w-8 rounded-full flex items-center justify-center shrink-0 border-2 ${
                                reached
                                  ? isCurrent
                                    ? "bg-red-600 border-red-600 text-white shadow-md shadow-red-600/30"
                                    : "bg-red-600 border-red-600 text-white"
                                  : "bg-background border-border text-muted-foreground"
                              }`}
                            >
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="pt-1">
                              <div className={`font-medium ${reached ? "text-foreground" : "text-muted-foreground"}`}>
                                {isRtl ? STATUS_LABELS[step.key].ar : STATUS_LABELS[step.key].en}
                              </div>
                              {isCurrent && (
                                <div className="text-xs text-red-600 dark:text-red-400 mt-0.5 font-medium">
                                  {isRtl ? "المرحلة الحالية" : "Current stage"}
                                </div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </CardContent>
                </Card>
              )}

              <div className="rounded-lg bg-muted/40 border p-4 text-sm text-muted-foreground leading-relaxed">
                {isRtl
                  ? "نحن نراجع كل طلب يدويًا. سنتواصل على رقم الهاتف الذي قدّمته فور توفّر تحديث جديد. لا تشارك رمز التتبع علنًا."
                  : "Every request is reviewed manually. We will contact you on the phone you provided as soon as there is an update. Please don't share the tracking code publicly."}
              </div>

              <div className="flex flex-col items-center gap-3">
                {!isDeclined && push.permission !== "unsupported" && (
                  push.subscribed ? (
                    <div className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isRtl ? "التنبيهات مفعّلة لهذا الطلب" : "Push alerts enabled for this case"}
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handlePushSubscribe}
                      disabled={pushBusy}
                      data-testid="button-subscribe-push"
                      className="text-xs"
                    >
                      {pushBusy ? (
                        <Loader2 className="h-3.5 w-3.5 me-1.5 animate-spin" />
                      ) : (
                        <BellRing className="h-3.5 w-3.5 me-1.5" />
                      )}
                      {isRtl ? "اشترك لتلقّي تنبيهات" : "Get push alerts"}
                    </Button>
                  )
                )}
                <Link
                  href={`/inbox?code=${encodeURIComponent(code)}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
                  data-testid="link-view-all-updates"
                >
                  <Bell className="h-3.5 w-3.5" />
                  {isRtl ? "اعرض كل التحديثات" : "View all updates"}
                </Link>
              </div>
            </div>
          )}
          </DataState>
        </section>
      </main>
      <Footer />
    </div>
  );
}
