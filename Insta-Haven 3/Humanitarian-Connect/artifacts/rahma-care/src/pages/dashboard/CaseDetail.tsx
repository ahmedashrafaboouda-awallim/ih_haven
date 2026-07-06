import React, { useState } from "react";
import { Link, useParams } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import AiTriagePanel from "@/components/AiTriagePanel";
import AiDuplicatesPanel from "@/components/AiDuplicatesPanel";
import AiResponderMatchPanel from "@/components/AiResponderMatchPanel";
import AiAuditorSummaryPanel from "@/components/AiAuditorSummaryPanel";
import InlineTranslate from "@/components/InlineTranslate";
import VerificationChecklistPanel from "@/components/VerificationChecklistPanel";
import ReferralDraftPanel from "@/components/ReferralDraftPanel";
import VerificationProgressBadge, { parseLatestVerification } from "@/components/VerificationProgressBadge";
import ReferralReadinessIndicator from "@/components/ReferralReadinessIndicator";
import { useGetMe } from "@workspace/api-client-react";
import {
  useGetCase, useUpdateCase, useGetCaseNotes, useAddCaseNote,
  useGetCaseActivity, useListResponders, useListAssignments, useCreateAssignment,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataState } from "@/components/ui/data-state";
import { useCountUp } from "@/hooks/useCountUp";
import {
  ArrowLeft,
  ArrowRight,
  Printer,
  User,
  MapPin,
  Users,
  ClipboardList,
  FileText,
  Flag,
  History,
  StickyNote,
  RefreshCw,
  UserCheck,
  Send,
  Calendar,
} from "lucide-react";

// Same base the rest of the dashboard uses for non-generated endpoints.
// The forwarding endpoint has no generated react-query hook, so we POST
// through it directly, attaching the same Bearer token (localStorage
// 'rahma_token') that the api-client's configured auth-token getter uses.
const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const STATUS_COLORS: Record<string, string> = {
  new: "bg-sky-100 text-sky-700 border-sky-200",
  under_review: "bg-amber-100 text-amber-700 border-amber-200",
  verified: "bg-emerald-100 text-emerald-700 border-emerald-200",
  assigned: "bg-violet-100 text-violet-700 border-violet-200",
  resolved: "bg-green-100 text-green-700 border-green-200",
  rejected: "bg-red-100 text-red-700 border-red-200",
  escalated: "bg-red-100 text-red-700 border-red-200",
};

const PRIORITY_BG: Record<string, string> = {
  critical: "bg-red-50 text-red-700 border-red-200",
  high: "bg-orange-50 text-orange-700 border-orange-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-gray-50 text-gray-600 border-gray-200",
};

function getPriorityLabel(score: number): string {
  if (score >= 70) return "critical";
  if (score >= 50) return "high";
  if (score >= 30) return "medium";
  return "low";
}

export default function CaseDetail() {
  const { t, language, isRtl } = useLanguage();
  const { toast } = useToast();
  const params = useParams<{ id: string }>();
  const id = params.id || "";

  const { data: me } = useGetMe();
  const canEdit = !!(me as any)?.permissions?.includes?.("cases:update");
  // Mirrors the route's role allow-list: the auditor summary feature is
  // intended for auditors and admins only — not field officers / verifiers /
  // donor viewers. Anyone outside this set won't even see the button.
  const myRole = (me as any)?.role as string | undefined;
  const canGenerateAuditorSummary =
    myRole === "super_admin" || myRole === "org_admin" || myRole === "auditor";
  const { data: caseData, isLoading, isError, refetch } = useGetCase(id);
  const { data: notesRaw = [], refetch: refetchNotes } = useGetCaseNotes(id);
  const { data: activitiesRaw = [], refetch: refetchActivities } = useGetCaseActivity(id);
  const { data: respondersRaw = [] } = useListResponders();
  const { data: assignmentsRaw = [], refetch: refetchAssignments } = useListAssignments({ caseId: id });

  const updateCase = useUpdateCase();
  const addNote = useAddCaseNote();
  const createAssignment = useCreateAssignment();

  const [newStatus, setNewStatus] = useState("");
  const [note, setNote] = useState("");
  const [selectedResponder, setSelectedResponder] = useState("");
  const [forwardingPending, setForwardingPending] = useState(false);

  if (isLoading || isError || !caseData) return (
    <DashboardLayout>
      <DataState
        isLoading={isLoading}
        isError={isError || !caseData}
        onRetry={() => refetch()}
        errorTitle={t("common.error")}
        skeleton={
          <div className="space-y-5">
            <div className="h-8 w-72 rounded bg-muted rc-shimmer" />
            <div className="h-28 rounded-2xl bg-muted rc-shimmer" />
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                {[1,2,3,4].map(i => (
                  <div key={i} className={`h-32 rounded-2xl bg-muted rc-shimmer rc-fade-up rc-stagger-${i}`} />
                ))}
              </div>
              <div className="space-y-4">
                <div className="h-40 rounded-2xl bg-muted rc-shimmer" />
                <div className="h-40 rounded-2xl bg-muted rc-shimmer" />
              </div>
            </div>
          </div>
        }
      >
        {null}
      </DataState>
    </DashboardLayout>
  );

  const c = caseData as any;
  const notes: any[] = Array.isArray(notesRaw) ? notesRaw : [];
  const activities: any[] = Array.isArray(activitiesRaw) ? activitiesRaw : [];
  const responders: any[] = Array.isArray(respondersRaw) ? respondersRaw : [];
  const assignments: any[] = Array.isArray(assignmentsRaw) ? assignmentsRaw : [];

  const needTypes: string[] = (() => {
    try { return typeof c.needTypes === "string" ? JSON.parse(c.needTypes) : (c.needTypes || []); }
    catch { return []; }
  })();
  const priorityReasons: string[] = (() => {
    try { return typeof c.priorityReasons === "string" ? JSON.parse(c.priorityReasons) : (c.priorityReasons || []); }
    catch { return []; }
  })();

  const pl = getPriorityLabel(c.priorityScore);
  const activeAssignment = assignments.find((a: any) => a.status === "active");

  const handleStatusUpdate = () => {
    if (!newStatus || newStatus === c.status) return;
    updateCase.mutate({ id, data: { status: newStatus as any } }, {
      onSuccess: () => { refetch(); setNewStatus(""); },
    });
  };

  const handleAddNote = () => {
    if (!note.trim()) return;
    addNote.mutate({ id, data: { content: note } }, {
      onSuccess: () => { refetchNotes(); setNote(""); },
    });
  };

  const handleAssign = () => {
    if (!selectedResponder) return;
    createAssignment.mutate({ data: { caseId: id, responderId: selectedResponder } }, {
      onSuccess: () => { refetchAssignments(); setSelectedResponder(""); refetch(); },
    });
  };

  // Staff-mediated forwarding request. POSTs to the STAFF-ONLY
  // /api/cases/track/<trackingCode>/auto-apply endpoint, which records ONE
  // truthful, idempotent `forwarding_requested` event ("pending manual review —
  // no application submitted to any partner yet"). The endpoint makes NO
  // outbound calls, so we must NEVER claim submission/success to any partner.
  // The tracking code is the human `caseId` (NOT the row UUID `id`).
  const handleRequestForwarding = async () => {
    if (forwardingPending || !c.caseId) return;
    setForwardingPending(true);
    try {
      const token = localStorage.getItem("rahma_token");
      const r = await fetch(
        `${API_BASE}/cases/track/${encodeURIComponent(c.caseId)}/auto-apply`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: "{}",
        },
      );
      if (r.status === 401 || r.status === 403) {
        toast({
          title: isRtl ? "غير مأذون" : "Unauthorized",
          description: isRtl
            ? "ليست لديك صلاحية لطلب الإحالة."
            : "You don't have permission to request forwarding.",
          variant: "destructive",
        });
        return;
      }
      if (r.status === 429) {
        toast({
          title: isRtl ? "محاولات كثيرة" : "Too many requests",
          description: isRtl
            ? "حاول مرّة أخرى بعد قليل."
            : "Please try again in a moment.",
          variant: "destructive",
        });
        return;
      }
      if (!r.ok) {
        toast({
          title: isRtl ? "تعذّر تسجيل الطلب" : "Could not record request",
          variant: "destructive",
        });
        return;
      }
      const j = (await r.json().catch(() => ({}))) as {
        success?: boolean;
        alreadyRequested?: boolean;
      };
      if (j.alreadyRequested) {
        // Idempotent no-op — surface it honestly rather than as a fresh success.
        toast({
          title: isRtl
            ? "طلب الإحالة مُسجَّل مسبقًا — قيد المراجعة اليدوية"
            : "Forwarding already requested — pending manual review",
        });
      } else {
        toast({
          title: isRtl
            ? "تم تسجيل طلب الإحالة — قيد المراجعة اليدوية"
            : "Forwarding requested — pending manual review",
        });
      }
      // Refresh so the new forwarding_requested entry appears on the timeline.
      refetchActivities();
      refetch();
    } catch {
      toast({
        title: isRtl ? "تعذّر تسجيل الطلب" : "Could not record request",
        variant: "destructive",
      });
    } finally {
      setForwardingPending(false);
    }
  };

  return (
    <DashboardLayout>
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-3 mb-5 rc-fade-up flex-wrap">
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Link href="/dashboard/cases" className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline underline-offset-4 transition-colors">
            {isRtl ? <ArrowRight className="h-3.5 w-3.5" aria-hidden /> : <ArrowLeft className="h-3.5 w-3.5" aria-hidden />}
            {t("cases.title")}
          </Link>
          <span aria-hidden className="text-border">/</span>
          <span className="text-foreground font-mono font-semibold">{c.caseId}</span>
        </div>
        <Link href={`/dashboard/cases/${id}/print`}>
          <Button
            size="sm"
            variant="outline"
            className="gap-2"
            data-testid="case-detail-print-link"
          >
            <Printer className="h-4 w-4" aria-hidden />
            {language === "ar" ? "تَقرير قابِل لِلطّباعة" : "Printable report"}
          </Button>
        </Link>
      </div>

      {/* Header — a strong, dignified identity card for the person */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card elevation-2 mb-8 rc-fade-up rc-stagger-1">
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent"
        />
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 p-5 sm:p-6">
          <div className="flex items-start gap-4 min-w-0">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
              <User className="h-6 w-6" aria-hidden />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground text-balance leading-tight">{c.fullName}</h1>
              <div className="flex items-center gap-2.5 mt-3 flex-wrap">
                <span className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${STATUS_COLORS[c.status] || ""}`}>{t(`status.${c.status}`)}</span>
                <span className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${PRIORITY_BG[pl]}`}>{t(`priority.${pl}`)}</span>
                <VerificationProgressBadge notes={notes} />
                <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" aria-hidden />
                  {new Date(c.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          </div>
          <PriorityScoreCard score={c.priorityScore} caseIdLabel={t("case.id")} caseId={c.caseId} scoreLabel={t("case.priority_score")} />
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 rc-fade-up rc-stagger-2">
        {/* Left column */}
        <div className="lg:col-span-2 space-y-5">
          {/* Priority reasons */}
          {priorityReasons.length > 0 && (
            <Section title={t("case.priority_reasons")} icon={Flag}>
              <div className="flex flex-wrap gap-2">
                {priorityReasons.map((r: string) => (
                  <span key={r} className="text-xs bg-primary/10 text-primary border border-primary/20 px-2 py-1 rounded-full">{r}</span>
                ))}
              </div>
            </Section>
          )}

          {/* AI-Assisted Triage */}
          {(canEdit || c.aiTriageSuggestion) && (
            <AiTriagePanel
              caseId={c.caseId}
              caseRowId={id}
              canEdit={canEdit}
              currentNeedTypes={needTypes}
              currentUrgency={c.urgencyLevel}
              suggestion={c.aiTriageSuggestion ?? null}
              generatedAt={c.aiTriageGeneratedAt ?? null}
              model={c.aiTriageModel ?? null}
              groundingChunks={c.aiTriageGrounding?.chunks}
              onChanged={() => refetch()}
            />
          )}

          {/* AI-Assisted Duplicate Check */}
          {(canEdit || c.aiDuplicatesCheck) && (
            <AiDuplicatesPanel
              caseId={c.caseId}
              caseRowId={id}
              canEdit={canEdit}
              result={c.aiDuplicatesCheck ?? null}
              generatedAt={c.aiDuplicatesGeneratedAt ?? null}
              model={c.aiDuplicatesModel ?? null}
              groundingChunks={c.aiDuplicatesGrounding?.chunks}
              onChanged={() => refetch()}
            />
          )}

          {/* AI-Assisted Responder Match */}
          {(canEdit || c.aiResponderMatch) && (
            <AiResponderMatchPanel
              caseId={c.caseId}
              caseRowId={id}
              canEdit={canEdit}
              result={c.aiResponderMatch ?? null}
              generatedAt={c.aiResponderMatchGeneratedAt ?? null}
              model={c.aiResponderMatchModel ?? null}
              groundingChunks={c.aiResponderMatchGrounding?.chunks}
              onChanged={() => refetch()}
              onSelectResponder={(rid) => setSelectedResponder(rid)}
            />
          )}

          {/* AI-Assisted Auditor Summary */}
          {/*
            Strict role gate: the panel is only rendered for auditors and
            admins. Even if the API somehow returned an aiAuditorSummary
            payload, we must NOT show it to other roles. The server-side
            redaction in formatCase() already strips the field for
            non-allowed viewers, so this is a defense-in-depth check.
          */}
          {canGenerateAuditorSummary && (
            <AiAuditorSummaryPanel
              caseId={c.caseId}
              caseRowId={id}
              canGenerate={canGenerateAuditorSummary}
              summary={c.aiAuditorSummary ?? null}
              generatedAt={c.aiAuditorSummaryGeneratedAt ?? null}
              model={c.aiAuditorSummaryModel ?? null}
              groundingChunks={c.aiAuditorSummaryGrounding?.chunks}
              onChanged={() => refetch()}
            />
          )}

          {/* Personal info */}
          <Section title={t("case.personal")} icon={User}>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              <DlRow label={t("case.full_name")} val={c.fullName} />
              <DlRow label={t("case.phone")} val={c.phone} dir="ltr" />
              <DlRow label={t("case.contact_method")} val={c.contactMethod} />
            </dl>
          </Section>

          {/* Location */}
          <Section title={t("case.location")} icon={MapPin}>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              <DlRow label={t("case.governorate")} val={c.governorate} />
              <DlRow label={t("case.area")} val={c.area} />
            </dl>
          </Section>

          {/* Family */}
          <Section title={t("case.family")} icon={Users}>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 mb-3">
              <DlRow label={t("case.family_size")} val={countVal(c.familySize)} />
              <DlRow label={t("case.children")} val={countVal(c.childrenCount)} />
              <DlRow label={t("case.elderly")} val={countVal(c.elderlyCount)} />
              <DlRow label={t("case.disability")} val={countVal(c.disabilityCount)} />
            </dl>
            <div className="flex gap-6">
              <span className="text-sm text-muted-foreground">
                {t("case.pregnancy")}: <span className={`font-medium ${c.hasPregnancy ? "text-destructive" : "text-foreground"}`}>
                  {c.hasPregnancy ? t("case.yes") : t("case.no")}
                </span>
              </span>
              <span className="text-sm text-muted-foreground">
                {t("case.illness")}: <span className={`font-medium ${c.hasChronicIllness ? "text-destructive" : "text-foreground"}`}>
                  {c.hasChronicIllness ? t("case.yes") : t("case.no")}
                </span>
              </span>
            </div>
          </Section>

          {/* Needs */}
          <Section title={t("case.needs")} icon={ClipboardList}>
            <div className="flex flex-wrap gap-2 mb-2">
              {needTypes.map((n: string) => (
                <span key={n} className="text-sm bg-accent text-accent-foreground border border-accent-border px-3 py-1 rounded-full">{t(`need.${n}`)}</span>
              ))}
            </div>
            {c.shelterCondition && <p className="text-sm text-muted-foreground">{t("case.shelter")}: {c.shelterCondition}</p>}
          </Section>

          {/* Description */}
          <Section title={t("case.description")} icon={FileText}>
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{c.description}</p>
            <div className="mt-3">
              {/*
                Description is captured in the intake form which is
                Arabic-default; treat the stored language as Arabic for
                the cache key. The component flips to English on click.
                Anyone with cases:read can use it (matches the route
                allow-list).
              */}
              <InlineTranslate
                caseRowId={id}
                field="case.description"
                sourceText={c.description}
                sourceLang="ar"
                targetLang="en"
              />
            </div>
          </Section>

          {/* Verification checklist (saves as a structured note) */}
          <VerificationChecklistPanel
            caseRowId={id}
            caseId={c.caseId}
            canEdit={canEdit}
            addNote={addNote}
            onSaved={() => refetchNotes()}
          />

          {/* Referral readiness — bridges verification state into referral state */}
          <ReferralReadinessIndicator notes={notes} caseStatus={c.status} />

          {/* Referral draft (saves as a structured note) */}
          {(() => {
            const parsed = parseLatestVerification(notes);
            const hint: "ready" | "partial" | "not_started" =
              c.status === "verified" || (parsed && parsed.done === parsed.total)
                ? "ready"
                : parsed && parsed.done > 0 && parsed.done < parsed.total
                  ? "partial"
                  : "not_started";
            return (
              <ReferralDraftPanel
                caseRowId={id}
                caseId={c.caseId}
                canEdit={canEdit}
                addNote={addNote}
                onSaved={() => refetchNotes()}
                readinessHint={hint}
              />
            );
          })()}

          {/* Notes */}
          <Section title={t("case.notes")} icon={StickyNote}>
            <div className="space-y-3 mb-4">
              {notes.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("common.no_data")}</p>
              ) : (
                notes.map((n: any, i: number) => (
                  <div key={n.id} className={`bg-muted/40 rounded-xl p-3.5 border border-border/70 rc-fade-up rc-stagger-${Math.min(8, i+1)} hover:border-primary/30 transition-colors space-y-2`}>
                    <p className="text-sm text-foreground whitespace-pre-wrap">{n.content}</p>
                    <p className="text-xs text-muted-foreground">{new Date(n.createdAt).toLocaleString()}</p>
                    {/*
                      Translate INTO the language the viewer is reading the
                      dashboard in: an English-UI viewer almost always wants
                      Arabic notes rendered in English, and an Arabic-UI
                      viewer wants English notes rendered in Arabic. The
                      source language is therefore the OPPOSITE of the UI
                      language. If the note happens to already be in the
                      viewer's language, the InlineTranslate component
                      hides itself (sourceLang === targetLang short-circuit)
                      so we don't ask the model to translate text into
                      itself.
                    */}
                    <InlineTranslate
                      caseRowId={id}
                      field={`case.note:${n.id}`}
                      sourceText={n.content}
                      sourceLang={language === "en" ? "ar" : "en"}
                      targetLang={language === "en" ? "en" : "ar"}
                    />
                  </div>
                ))
              )}
            </div>
            <div className="space-y-2">
              <Textarea value={note} onChange={e => setNote(e.target.value)} placeholder={t("case.note_placeholder")} aria-label={t("case.notes")} rows={3} />
              <Button size="sm" onClick={handleAddNote} disabled={addNote.isPending || !note.trim()}>
                {addNote.isPending ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                  </span>
                ) : t("case.save_note")}
              </Button>
            </div>
          </Section>

          {/* Activity */}
          {activities.length > 0 && (
            <Section title={t("case.activity")} icon={History}>
              <div className="relative">
                <span aria-hidden className="absolute inset-y-1 start-[3px] w-px bg-border" />
                <ol className="space-y-4 ps-5">
                  {activities.map((a: any) => (
                    <li key={a.id} className="relative text-sm">
                      <span aria-hidden className="absolute -start-5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary/60 ring-2 ring-card" />
                      <span className="block text-muted-foreground text-xs tabular-nums">{new Date(a.createdAt).toLocaleString()}</span>
                      <span className="block text-foreground mt-0.5">{a.description}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </Section>
          )}
        </div>

        {/* Right column — actions */}
        <div className="space-y-5 lg:sticky lg:top-6 self-start">
          {/* Status update */}
          <div className="bg-card rounded-2xl border border-border elevation-1 p-5 rc-fade-up rc-stagger-3">
            <h3 className="flex items-center gap-2.5 font-display text-base font-bold tracking-tight text-foreground mb-4">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <RefreshCw className="h-4 w-4" aria-hidden />
              </span>
              {t("case.status_change")}
            </h3>
            <Select value={newStatus || c.status} onValueChange={setNewStatus}>
              <SelectTrigger aria-label={t("case.status_change")}><SelectValue /></SelectTrigger>
              <SelectContent>
                {["new","under_review","verified","assigned","escalated","resolved","rejected"].map(s => (
                  <SelectItem key={s} value={s}>{t(`status.${s}`)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button className="w-full mt-3" size="sm" onClick={handleStatusUpdate}
              disabled={updateCase.isPending || !newStatus || newStatus === c.status}>
              {updateCase.isPending ? (
                <span className="inline-flex items-center gap-2">
                  <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                  <span>{t("case.updating")}</span>
                </span>
              ) : t("case.update")}
            </Button>
          </div>

          {/* Assignment */}
          <div className="bg-card rounded-2xl border border-border elevation-1 p-5 rc-fade-up rc-stagger-4">
            <h3 className="flex items-center gap-2.5 font-display text-base font-bold tracking-tight text-foreground mb-4">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <UserCheck className="h-4 w-4" aria-hidden />
              </span>
              {t("case.assignment")}
            </h3>
            {activeAssignment ? (
              <div className="flex items-center gap-2.5 rounded-lg bg-primary/5 border border-primary/15 px-3.5 py-3 text-sm">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary font-semibold">
                  {(responders.find((r: any) => r.id === activeAssignment.responderId)?.name || "?").charAt(0)}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs text-muted-foreground">{t("case.assigned_to")}</span>
                  <span className="block font-semibold text-foreground truncate">
                    {responders.find((r: any) => r.id === activeAssignment.responderId)?.name || activeAssignment.responderId}
                  </span>
                </span>
              </div>
            ) : (
              <>
                <Select value={selectedResponder} onValueChange={setSelectedResponder}>
                  <SelectTrigger aria-label={t("case.assign_to")}><SelectValue placeholder={t("case.assign_to")} /></SelectTrigger>
                  <SelectContent>
                    {responders.filter((r: any) => r.isActive).map((r: any) => (
                      <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button className="w-full mt-3" size="sm" onClick={handleAssign}
                  disabled={createAssignment.isPending || !selectedResponder}>
                  {createAssignment.isPending ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                      <span>{t("case.assigning")}</span>
                    </span>
                  ) : t("case.assign")}
                </Button>
              </>
            )}
          </div>

          {/* Partner forwarding (staff-mediated, manual review).
              Gated on the same cases:update permission as the other staff
              actions on this page. The action only RECORDS a forwarding
              request — the team forwards to partners MANUALLY — so the copy
              never claims submission or success to any partner. */}
          {canEdit && (
            <div className="bg-card rounded-2xl border border-border elevation-1 p-5 rc-fade-up rc-stagger-5">
              <h3 className="flex items-center gap-2.5 font-display text-base font-bold tracking-tight text-foreground mb-2">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Send className="h-4 w-4" aria-hidden />
                </span>
                {isRtl ? "إحالة للشركاء" : "Partner forwarding"}
              </h3>
              <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                {isRtl
                  ? "يُسجِّل طلبًا لإحالة هذه الحالة إلى الجهات الشريكة. سيراجعه الفريق ويُحيله يدويًا — لا يتم التقديم إلى أيّ جهة تلقائيًا."
                  : "Records a request to forward this case to partner organizations. The team reviews and forwards it manually — nothing is submitted to any partner automatically."}
              </p>
              <Button
                className="w-full"
                size="sm"
                variant="outline"
                onClick={handleRequestForwarding}
                disabled={forwardingPending}
                data-testid="case-detail-request-forwarding"
              >
                {forwardingPending ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                    <span>{isRtl ? "جارٍ التسجيل…" : "Recording…"}</span>
                  </span>
                ) : (
                  isRtl
                    ? "طلب إحالة للشركاء (مراجعة يدوية)"
                    : "Request partner forwarding (manual review)"
                )}
              </Button>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon?: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <div className="bg-card rounded-2xl border border-border elevation-1 p-5 transition-all duration-300 hover:elevation-2 rc-fade-up">
      <h3 className="flex items-center gap-2.5 font-display text-base font-bold tracking-tight text-foreground mb-4 pb-3 border-b border-border/70">
        {Icon && (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-4 w-4" />
          </span>
        )}
        {title}
      </h3>
      {children}
    </div>
  );
}

function PriorityScoreCard({ score, caseIdLabel, caseId, scoreLabel }: { score: number; caseIdLabel: string; caseId: string; scoreLabel: string }) {
  const { t } = useLanguage();
  const animated = useCountUp(score, 800);
  const isCritical = score >= 70;
  return (
    <div className="flex items-center gap-4 bg-primary/5 border border-primary/20 rounded-2xl px-5 py-3 rc-lift shrink-0" title={t("case.ai_triage_help")}>
      <div>
        <div className="flex items-center gap-1.5 mb-1">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-primary bg-primary/10 border border-primary/20 rounded-full px-1.5 py-0.5">
            <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 2l1.8 5.6L19.5 9l-5.7 1.4L12 16l-1.8-5.6L4.5 9l5.7-1.4L12 2z"/>
            </svg>
            <span>{t("case.ai_triage")}</span>
          </span>
        </div>
        <div className="text-xs text-muted-foreground flex items-center gap-1.5">
          {isCritical && <span className="h-1.5 w-1.5 rounded-full bg-destructive rc-pulse-dot" aria-hidden />}
          {scoreLabel}
        </div>
        <div className={`font-display text-3xl font-bold tabular-nums ${isCritical ? "text-destructive" : "text-primary"}`}>{animated}</div>
      </div>
      <div className="w-px h-14 bg-border" />
      <div>
        <div className="text-xs text-muted-foreground">{caseIdLabel}</div>
        <div className="font-mono font-semibold text-sm">{caseId}</div>
      </div>
    </div>
  );
}

// Numeric family counts (childrenCount/elderlyCount/disabilityCount) arrive as
// `null` from the API when PII is redacted for the viewer's role (piiRedacted).
// `String(null)` would render the literal text "null" to the user, so coerce
// any non-finite value to the em-dash placeholder. Real numbers pass through.
function countVal(n: unknown): string {
  return typeof n === "number" && Number.isFinite(n) ? String(n) : "—";
}

function DlRow({ label, val, dir }: { label: string; val: string; dir?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground mb-0.5">{label}</dt>
      <dd className="text-sm font-medium text-foreground" dir={dir}>{val || "—"}</dd>
    </div>
  );
}
