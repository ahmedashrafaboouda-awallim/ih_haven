import React, { useState, useEffect } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import TrustStrip from "@/components/TrustStrip";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Search, AlertCircle, CheckCircle2, Clock, Shield, XCircle, FileText, ArrowRight, Bell } from "lucide-react";
import MyTrackedCases, { rememberTrackedCase } from "@/components/MyTrackedCases";
import CaseLifecycleTimeline from "@/components/CaseLifecycleTimeline";
import HonestyBadge from "@/components/HonestyBadge";
import NextStepsPanel from "@/components/NextStepsPanel";
import PublicActivityLog from "@/components/PublicActivityLog";
import BehindScenesCard from "@/components/BehindScenesCard";
import TrustFooter from "@/components/TrustFooter";

interface CaseStatus {
  caseId: string;
  status: string;
  priorityLevel: string;
  governorate: string;
  createdAt: string;
  updatedAt: string;
}

const STATUS_CONFIG: Record<string, { color: string; icon: React.ReactNode; bgColor: string }> = {
  new: { color: "bg-blue-100 text-blue-800 border-blue-200", icon: <FileText className="h-5 w-5 text-blue-600" aria-hidden />, bgColor: "bg-blue-50" },
  under_review: { color: "bg-yellow-100 text-yellow-800 border-yellow-200", icon: <Clock className="h-5 w-5 text-yellow-600" aria-hidden />, bgColor: "bg-yellow-50" },
  verified: { color: "bg-teal-100 text-teal-800 border-teal-200", icon: <Shield className="h-5 w-5 text-teal-600" aria-hidden />, bgColor: "bg-teal-50" },
  assigned: { color: "bg-indigo-100 text-indigo-800 border-indigo-200", icon: <CheckCircle2 className="h-5 w-5 text-indigo-600" aria-hidden />, bgColor: "bg-indigo-50" },
  resolved: { color: "bg-green-100 text-green-800 border-green-200", icon: <CheckCircle2 className="h-5 w-5 text-green-600" aria-hidden />, bgColor: "bg-green-50" },
  rejected: { color: "bg-red-100 text-red-800 border-red-200", icon: <XCircle className="h-5 w-5 text-red-600" aria-hidden />, bgColor: "bg-red-50" },
};

const PRIORITY_COLOR: Record<string, string> = {
  critical: "bg-red-100 text-red-800 border-red-200",
  high: "bg-orange-100 text-orange-800 border-orange-200",
  medium: "bg-yellow-100 text-yellow-800 border-yellow-200",
  low: "bg-green-100 text-green-800 border-green-200",
};

export default function TrackCase() {
  const { t, isRtl } = useLanguage();
  const params = new URLSearchParams(window.location.search);
  const prefilledId = params.get("id") ?? "";

  const [query, setQuery] = useState(prefilledId);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CaseStatus | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doSearch = async (id: string) => {
    const trimmed = id.trim().toUpperCase();
    if (!trimmed) return;
    setLoading(true);
    setResult(null);
    setNotFound(false);
    setError(null);

    try {
      const res = await fetch(`/api/cases/track/${encodeURIComponent(trimmed)}`);
      if (res.status === 404) {
        setNotFound(true);
      } else if (!res.ok) {
        setError(t("common.error"));
      } else {
        const data: CaseStatus = await res.json();
        setResult(data);
        rememberTrackedCase({
          id: data.caseId,
          status: data.status,
          priorityLevel: data.priorityLevel,
          governorate: data.governorate,
        });
      }
    } catch {
      setError(isRtl ? "تعذّر الاتصال. تحقّق من الإنترنت وحاول مجدداً." : "Couldn't connect. Check your internet and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (prefilledId) {
      doSearch(prefilledId);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await doSearch(query);
  };

  const reset = () => {
    setResult(null);
    setNotFound(false);
    setError(null);
    setQuery("");
  };

  const formatDate = (iso: string) => {
    return new Date(iso).toLocaleDateString(isRtl ? "ar-EG" : "en-GB", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const statusConfig = result ? STATUS_CONFIG[result.status] ?? STATUS_CONFIG["new"] : null;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />

      <section className="py-20 px-4 text-center bg-primary/5 border-b">
        <div className="container mx-auto max-w-2xl">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-6">
            <Search className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-display-2 text-balance text-foreground mb-4 inline-flex items-center justify-center gap-3 flex-wrap">
            <span>{t("track.title")}</span>
            <HonestyBadge status="live" size="sm" />
          </h1>
          <p className="text-lg text-muted-foreground">{t("track.subtitle")}</p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 py-16 px-4">
        <div className="container mx-auto max-w-xl">

          {!result ? (
            <>
            <TrustStrip className="mb-6" />
            <div className="bg-card border rounded-2xl p-8 shadow-sm rc-fade-up">
              <form onSubmit={handleSearch} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="caseId" className="text-base font-medium">{t("track.label")}</Label>
                  <Input
                    id="caseId"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder={t("track.placeholder")}
                    dir="ltr"
                    className="text-center text-lg font-mono tracking-widest h-12"
                    autoComplete="off"
                    spellCheck={false}
                    inputMode="text"
                    aria-describedby="caseId-hint"
                  />
                  <p
                    id="caseId-hint"
                    className="text-xs text-muted-foreground text-center"
                  >
                    {isRtl
                      ? "الصيغة: RC-YYYY-XXXXX (يصلك الرقم بعد إرسال طلب المساعدة)"
                      : "Format: RC-YYYY-XXXXX (you receive this after submitting an aid request)"}
                  </p>
                </div>

                {notFound && (
                  <div className="flex items-start gap-3 rounded-lg bg-red-50 border border-red-200 p-4">
                    <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-red-700">{t("track.not_found")}</p>
                  </div>
                )}

                {error && (
                  <div className="flex items-start gap-3 rounded-lg bg-red-50 border border-red-200 p-4">
                    <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-red-700">{error}</p>
                  </div>
                )}

                <Button type="submit" className="w-full h-12 text-base" disabled={loading || !query.trim()}>
                  {loading ? (
                    <span className="inline-flex items-center gap-2.5">
                      <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                      <span>{isRtl ? "جارٍ البحث" : "Searching"}</span>
                    </span>
                  ) : t("track.submit")}
                </Button>
              </form>

              <div className="mt-6 pt-5 border-t border-border text-center">
                <p className="text-sm text-muted-foreground">
                  {isRtl ? "ليس لديك رقم بعد؟" : "Don't have a case ID yet?"}
                </p>
                <Link
                  href="/request-aid"
                  className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
                  data-testid="link-request-aid-from-track"
                >
                  {isRtl ? "ابدأ طلب مساعدة" : "Start an aid request"}
                  <ArrowRight className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} aria-hidden="true" />
                </Link>
              </div>
            </div>
            </>
          ) : (
            <div className="space-y-5" role="status" aria-live="polite">
              <div className={`rounded-2xl border p-8 shadow-sm rc-fade-up ${statusConfig?.bgColor ?? "bg-card"}`}>
                <div className="flex items-center gap-3 mb-6">
                  {statusConfig?.icon}
                  <h2 className="text-xl font-bold text-foreground">{t("track.result.title")}</h2>
                </div>

                <dl className="space-y-4">
                  <div className="flex items-center justify-between py-3 border-b border-black/5">
                    <dt className="text-sm font-medium text-muted-foreground">{t("track.result.case_id")}</dt>
                    <dd className="font-mono font-bold text-primary text-lg">{result.caseId}</dd>
                  </div>

                  <div className="flex items-center justify-between py-3 border-b border-black/5">
                    <dt className="text-sm font-medium text-muted-foreground">{t("track.result.status")}</dt>
                    <dd>
                      <Badge className={`border ${statusConfig?.color ?? ""} font-medium text-sm px-3 py-1`}>
                        {t(`status.${result.status}`)}
                      </Badge>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between py-3 border-b border-black/5">
                    <dt className="text-sm font-medium text-muted-foreground">{isRtl ? "الأولوية" : "Priority"}</dt>
                    <dd>
                      <Badge className={`border ${PRIORITY_COLOR[result.priorityLevel] ?? ""} font-medium text-sm px-3 py-1`}>
                        {t(`priority.${result.priorityLevel}`)}
                      </Badge>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between py-3 border-b border-black/5">
                    <dt className="text-sm font-medium text-muted-foreground">{t("track.result.governorate")}</dt>
                    <dd className="font-medium text-foreground">{result.governorate}</dd>
                  </div>

                  <div className="flex items-center justify-between py-3 border-b border-black/5">
                    <dt className="text-sm font-medium text-muted-foreground">{t("track.result.submitted")}</dt>
                    <dd className="text-foreground">{formatDate(result.createdAt)}</dd>
                  </div>

                  <div className="flex items-center justify-between py-3">
                    <dt className="text-sm font-medium text-muted-foreground">{t("track.result.updated")}</dt>
                    <dd className="text-foreground">{formatDate(result.updatedAt)}</dd>
                  </div>
                </dl>
              </div>

              <CaseLifecycleTimeline status={result.status as any} />

              <NextStepsPanel status={result.status} />

              <BehindScenesCard status={result.status} />

              <PublicActivityLog trackingCode={result.caseId} />

              <div className="rounded-xl bg-muted/40 border p-4 text-sm text-muted-foreground text-center">
                {t("track.result.note")}
              </div>

              <div className="text-center">
                <Link
                  href={`/inbox?code=${encodeURIComponent(result.caseId)}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
                  data-testid="link-view-all-updates"
                >
                  <Bell className="h-3.5 w-3.5" aria-hidden />
                  {isRtl ? "اعرض كل التحديثات" : "View all updates"}
                </Link>
              </div>

              <Button variant="outline" onClick={reset} className="w-full h-11">
                {t("track.search_again")}
              </Button>
            </div>
          )}

          <MyTrackedCases
            onPick={(id) => {
              setQuery(id);
              doSearch(id);
            }}
          />

          <TrustFooter />
        </div>
      </main>
    </div>
  );
}
