import React, { useEffect, useRef, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  subscribeToDashboardEvents,
  type PeerDocReviewAckEventData,
} from "@/lib/dashboardEvents";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import {
  useListUsers,
  useListPendingRegistrations,
  useListPartnerDocumentUpdates,
  useListRecentRegistrationReviews,
  useReviewRegistration,
  useCreateUser,
  useUpdateUser,
  useResetUserPassword,
  useGetMe,
  useListPartnerDocumentRemovals,
  useAcknowledgePartnerDocumentUpdate,
  useEditPartnerDocumentUpdateReviewerNote,
  useRejectPartnerDocumentReplacementPair,
  useRestorePartnerDocumentReplacementPair,
  useListAuditLogs,
  useMutePartnerForPeerDocReviewAck,
  getVerificationDocumentDownloadUrl,
  getListPartnerDocumentRemovalsQueryKey,
  getListPartnerDocumentUpdatesQueryKey,
  getListMyPeerDocReviewAckMutesQueryKey,
  type PeerDocReviewAckMutesResponse,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PartnerNoteHistory } from "@/components/dashboard/PartnerNoteHistory";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";

const ROLES = [
  "super_admin", "org_admin", "field_officer", "verifier",
  "donor_viewer", "volunteer_coordinator", "applicant", "auditor",
];

const ROLE_LABELS: Record<string, { en: string; ar: string }> = {
  super_admin: { en: "Super Admin", ar: "مدير عام" },
  org_admin: { en: "Org Admin", ar: "مدير المنظمة" },
  field_officer: { en: "Field Officer", ar: "مسؤول ميداني" },
  verifier: { en: "Verifier", ar: "محقّق" },
  donor_viewer: { en: "Donor Viewer", ar: "مُشاهد المانحين" },
  volunteer_coordinator: { en: "Volunteer Coordinator", ar: "منسّق المتطوّعين" },
  applicant: { en: "Applicant", ar: "مُتقدّم" },
  auditor: { en: "Auditor", ar: "مدقّق" },
};

type ApiError = { data?: { message?: string } };

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

// Compact "X ago" formatter for the "Last reviewed by …" line on each
// Doc Updates row (Task #252). Bilingual EN / AR. Anything older than
// ~30 days falls back to the absolute date so the row doesn't read as
// "1 year ago" — the doc-updates window itself is 30 days but a peer
// ack can outlive it via the retention sweep window.
function formatRelativeTime(iso: string, isRtl: boolean): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const diffMs = Date.now() - then;
  if (diffMs < 0) return isRtl ? "للتو" : "just now";
  const sec = Math.floor(diffMs / 1000);
  if (sec < 45) return isRtl ? "للتو" : "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) {
    return isRtl ? `قبل ${min} د` : `${min}m ago`;
  }
  const hr = Math.floor(min / 60);
  if (hr < 24) {
    return isRtl ? `قبل ${hr} س` : `${hr}h ago`;
  }
  const day = Math.floor(hr / 24);
  if (day < 30) {
    return isRtl ? `قبل ${day} ي` : `${day}d ago`;
  }
  return new Date(iso).toLocaleDateString();
}

export default function Users() {
  const { isRtl } = useLanguage();
  const { data: me } = useGetMe();
  const { data: users, refetch, isLoading } = useListUsers();
  // Live updates via SSE replace the previous 15-second polling — see
  // `subscribeToDashboardEvents` below.
  const { data: pending, refetch: refetchPending, isLoading: pendingLoading } =
    useListPendingRegistrations();
  const { data: recentReviews, refetch: refetchRecentReviews } =
    useListRecentRegistrationReviews();
  const [dismissedReviewIds, setDismissedReviewIds] = useState<Set<string>>(() => new Set());
  const visibleReviews = (recentReviews ?? []).filter((r) => !dismissedReviewIds.has(r.id));
  const createMut = useCreateUser();
  const updateMut = useUpdateUser();
  const resetMut = useResetUserPassword();
  const reviewMut = useReviewRegistration();
  const { data: removals, isLoading: removalsLoading } = useListPartnerDocumentRemovals();

  const initialDeepLink = React.useMemo(() => {
    if (typeof window === "undefined") return { tab: null as null | "all" | "pending" | "doc-updates" | "removals", partnerId: null as string | null };
    try {
      const params = new URLSearchParams(window.location.search);
      const rawTab = params.get("tab");
      const validTabs = ["all", "pending", "doc-updates", "removals"] as const;
      const tab = (validTabs as readonly string[]).includes(rawTab ?? "")
        ? (rawTab as "all" | "pending" | "doc-updates" | "removals")
        : null;
      const partnerId = params.get("partner");
      return { tab, partnerId: partnerId && partnerId.length > 0 ? partnerId : null };
    } catch {
      return { tab: null, partnerId: null };
    }
  }, []);
  const [tab, setTab] = useState<"all" | "pending" | "doc-updates" | "removals">(
    initialDeepLink.tab ?? "pending",
  );
  const highlightPartnerIdRef = useRef<string | null>(initialDeepLink.partnerId);
  const [highlightedPartnerId, setHighlightedPartnerId] = useState<string | null>(null);
  const [profilePartnerId, setProfilePartnerId] = useState<string | null>(null);
  const [lowDocsOnly, setLowDocsOnly] = useState(false);
  const {
    data: docUpdatesUnacked,
    refetch: refetchDocUpdatesUnacked,
  } = useListPartnerDocumentUpdates({ includeAcknowledged: false });
  const {
    data: docUpdatesAll,
    refetch: refetchDocUpdatesAll,
    isLoading: docUpdatesAllLoading,
  } = useListPartnerDocumentUpdates({ includeAcknowledged: true });
  const ackDocUpdateMut = useAcknowledgePartnerDocumentUpdate();
  const updateReviewerNoteMut = useEditPartnerDocumentUpdateReviewerNote();
  // Task #94 — admins can flag a "likely replacement" guess as wrong (and
  // undo that decision). The mutation is shared across rows so the
  // pending state is per-pair rather than per-button.
  const rejectPairMut = useRejectPartnerDocumentReplacementPair();
  const restorePairMut = useRestorePartnerDocumentReplacementPair();
  const [pendingPairKey, setPendingPairKey] = useState<string | null>(null);
  const [editingNotePartnerId, setEditingNotePartnerId] = useState<string | null>(null);
  const [editingNoteValue, setEditingNoteValue] = useState("");
  const docUpdatesList = docUpdatesAll;
  const docUpdatesLoading = docUpdatesAllLoading;
  const [createOpen, setCreateOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const [expandedDocPartners, setExpandedDocPartners] = useState<Set<string>>(
    new Set(),
  );
  const [expandedUserDocs, setExpandedUserDocs] = useState<Set<string>>(
    new Set(),
  );
  const toggleUserDocExpansion = (userId: string) => {
    setExpandedUserDocs((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };
  const [confirmAck, setConfirmAck] = useState<
    | (NonNullable<typeof docUpdatesUnacked>[number])
    | null
  >(null);
  const [confirmAckNote, setConfirmAckNote] = useState("");
  const toggleDocExpansion = (partnerId: string) => {
    setExpandedDocPartners((prev) => {
      const next = new Set(prev);
      if (next.has(partnerId)) next.delete(partnerId);
      else next.add(partnerId);
      return next;
    });
  };
  const [tempPassword, setTempPassword] = useState("");
  const [actionMsg, setActionMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [form, setForm] = useState({ email: "", name: "", role: "field_officer", password: "" });
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  // Live status indicator for the SSE channel — flips to "reconnecting"
  // whenever the stream drops so reviewers know the page may be stale until
  // the connection is back. Initial state is "reconnecting" because the
  // first connect handshake hasn't completed yet.
  const [liveStatus, setLiveStatus] = useState<"connected" | "reconnecting">(
    "reconnecting",
  );

  const { toast } = useToast();
  const queryClient = useQueryClient();
  // Used by the peer-doc-review-ack toast's "Mute" action so an admin
  // can silence further peer-ack notifications for this one partner
  // straight from the toast (without having to navigate to Settings).
  const mutePartnerForPeerDocReviewAck = useMutePartnerForPeerDocReviewAck();

  // Live updates: keep the pending list and "recent reviews" banner in
  // sync with other admins' actions in ~real time. Replaces the previous
  // 15-second polling.
  //
  // The same SSE channel also delivers `peer-doc-review-ack` events so the
  // current admin gets a live in-app toast when a teammate clears the same
  // partner's document updates — avoiding two admins reviewing in parallel.
  useEffect(() => {
    const handlePeerAck = (data: PeerDocReviewAckEventData) => {
      // Refresh the doc-updates lists so the row immediately reflects that
      // a peer has acknowledged it.
      refetchDocUpdatesUnacked();
      refetchDocUpdatesAll();
      const reviewer = data.actorName || (isRtl ? "زميل" : "A teammate");
      const partner = data.partnerName || (isRtl ? "شريك" : "a partner");
      const muteLabel = isRtl ? "كتم هذا الشريك" : "Mute partner";
      const muteSuccessTitle = isRtl ? "تمّ كتم الشريك" : "Partner muted";
      const muteSuccessDesc = isRtl
        ? `لن نُرسل لك إشعارات مراجعة الزملاء عن ${partner}. يمكنك إعادة التفعيل من الإعدادات.`
        : `We won't notify you about teammate reviews for ${partner}. You can resume from Settings.`;
      const muteFailDesc = isRtl
        ? "تعذّر كتم الشريك. حاول مرة أخرى."
        : "Could not mute that partner. Try again.";
      toast({
        title: isRtl ? "راجع زميلك تحديثات الشريك" : "Teammate reviewed partner docs",
        description: isRtl
          ? `${reviewer} راجع للتو تحديثات وثائق ${partner}.`
          : `${reviewer} just reviewed document updates for ${partner}.`,
        action: (
          // Two actions stacked in the toast's action slot: the
          // existing "View" deep-link and a new "Mute" action so the
          // admin can silence further peer-ack notifications for this
          // one partner without leaving the page or disabling the
          // global teammate-review setting.
          <div className="flex gap-2">
            <ToastAction
              altText={isRtl ? "عرض" : "View"}
              data-testid={`toast-peer-doc-review-ack-view-${data.partnerId}`}
              onClick={() => {
                setTab("doc-updates");
                highlightPartnerIdRef.current = data.partnerId;
                setHighlightedPartnerId(data.partnerId);
                window.setTimeout(() => {
                  const el = document.querySelector(
                    `[data-testid="doc-update-row-${data.partnerId}"]`,
                  );
                  if (el && "scrollIntoView" in el) {
                    (el as HTMLElement).scrollIntoView({ behavior: "smooth", block: "center" });
                  }
                }, 50);
              }}
            >
              {isRtl ? "عرض" : "View"}
            </ToastAction>
            <ToastAction
              altText={muteLabel}
              data-testid={`toast-peer-doc-review-ack-mute-${data.partnerId}`}
              onClick={() => {
                mutePartnerForPeerDocReviewAck.mutate(
                  { data: { partnerId: data.partnerId } },
                  {
                    onSuccess: (resp: PeerDocReviewAckMutesResponse) => {
                      // Keep the Settings list query in sync so when
                      // the admin opens Settings the new mute is
                      // already visible without an extra fetch.
                      queryClient.setQueryData(
                        getListMyPeerDocReviewAckMutesQueryKey(),
                        resp,
                      );
                      toast({
                        title: muteSuccessTitle,
                        description: muteSuccessDesc,
                      });
                    },
                    onError: () => {
                      toast({
                        title: muteFailDesc,
                        variant: "destructive",
                      });
                    },
                  },
                );
              }}
            >
              {muteLabel}
            </ToastAction>
          </div>
        ),
      });
    };
    const handle = subscribeToDashboardEvents({
      onReviewed: () => {
        refetchPending();
        refetchRecentReviews();
        refetch();
      },
      onPendingCreated: () => {
        refetchPending();
      },
      onPeerDocReviewAck: handlePeerAck,
      // A partner just added / removed / re-set the expiry on one of
      // their verification documents. Refresh the Doc updates feed
      // (drives both the unacked banner and the full list), and — if
      // the change was a removal — the Removals tab too. The Removals
      // list is keyed by query and not exposed through `refetch` from
      // the call site, so invalidate by query key.
      onPartnerDocumentsChanged: (data) => {
        refetchDocUpdatesUnacked();
        refetchDocUpdatesAll();
        if (data.change === "removed") {
          queryClient.invalidateQueries({
            queryKey: getListPartnerDocumentRemovalsQueryKey(),
          });
        }
      },
      // Another admin changed something about the doc-updates row for
      // a partner (rejected/restored a likely-replacement pair, or
      // edited their reviewer note). Refresh both doc-updates queries
      // so the row reflects the peer's change without a manual reload.
      onDocUpdatesChanged: () => {
        refetchDocUpdatesUnacked();
        refetchDocUpdatesAll();
        queryClient.invalidateQueries({
          queryKey: getListPartnerDocumentUpdatesQueryKey(),
        });
      },
      // Surfaced as a small "live" / "reconnecting" badge in the page
      // header so admins know whether what they're looking at is being
      // kept fresh by the SSE channel or has gone stale.
      onConnect: () => setLiveStatus("connected"),
      onDisconnect: () => setLiveStatus("reconnecting"),
    });
    return () => handle.close();
  }, [
    refetchPending,
    refetchRecentReviews,
    refetch,
    refetchDocUpdatesUnacked,
    refetchDocUpdatesAll,
    toast,
    isRtl,
    queryClient,
  ]);

  // Deep link from notification email / toast view button: when the URL
  // includes ?tab=doc-updates&partner=<id>, switch to the doc-updates tab
  // and highlight the partner's card after the list has loaded.
  useEffect(() => {
    const partnerId = highlightPartnerIdRef.current;
    if (!partnerId) return;
    if (tab !== "doc-updates") return;
    if (!docUpdatesList || !docUpdatesList.some((d) => d.partnerId === partnerId)) {
      return;
    }
    setHighlightedPartnerId(partnerId);
    const el = document.querySelector(
      `[data-testid="doc-update-row-${partnerId}"]`,
    );
    if (el && "scrollIntoView" in el) {
      (el as HTMLElement).scrollIntoView({ behavior: "smooth", block: "center" });
    }
    highlightPartnerIdRef.current = null;
    const timeout = window.setTimeout(() => setHighlightedPartnerId(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [tab, docUpdatesList]);

  const review = (id: string, action: "approve" | "reject") => {
    setActionMsg(null);
    reviewMut.mutate(
      { id, data: { action, notes: reviewNotes[id] || null } },
      {
        onSuccess: () => {
          setActionMsg({
            kind: "ok",
            text:
              action === "approve"
                ? isRtl
                  ? "تمت الموافقة على التسجيل."
                  : "Registration approved."
                : isRtl
                  ? "تم رفض التسجيل."
                  : "Registration rejected.",
          });
          setReviewNotes((s) => {
            const next = { ...s };
            delete next[id];
            return next;
          });
          refetchPending();
          refetch();
        },
        onError: (err: unknown) => {
          const apiErr = err as ApiError;
          setActionMsg({ kind: "err", text: apiErr?.data?.message ?? "Error" });
        },
      },
    );
  };

  // Gate write actions on the stricter `users:write` capability rather than
  // `users:read` so read-only roles (e.g. auditor) can land on this page and
  // see approved-partner profiles without ever being shown action controls
  // they cannot use. Today only super_admin holds `users:write`, so the
  // visible UI for managers is unchanged.
  const myPermissions = new Set(
    (me as { permissions?: string[] } | undefined)?.permissions ?? [],
  );
  const canManage = myPermissions.has("users:write");

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setActionMsg(null);
    createMut.mutate(
      { data: { email: form.email, name: form.name, role: form.role, password: form.password } },
      {
        onSuccess: () => {
          setActionMsg({ kind: "ok", text: isRtl ? "تم إنشاء المستخدم." : "User created." });
          setCreateOpen(false);
          setForm({ email: "", name: "", role: "field_officer", password: "" });
          refetch();
        },
        onError: (err: unknown) => {
          const apiErr = err as ApiError;
          setActionMsg({ kind: "err", text: apiErr?.data?.message ?? "Error" });
        },
      },
    );
  };

  const toggleActive = (id: string, isActive: boolean) => {
    updateMut.mutate(
      { id, data: { isActive: !isActive } },
      {
        onSuccess: () => refetch(),
        onError: (err: unknown) => {
          const apiErr = err as ApiError;
          setActionMsg({ kind: "err", text: apiErr?.data?.message ?? "Error" });
        },
      },
    );
  };

  const changeRole = (id: string, role: string) => {
    updateMut.mutate({ id, data: { role } }, { onSuccess: () => refetch() });
  };

  const submitReset = () => {
    if (!resetTarget) return;
    resetMut.mutate(
      { id: resetTarget, data: { temporaryPassword: tempPassword } },
      {
        onSuccess: () => {
          setActionMsg({ kind: "ok", text: isRtl ? "تم إعادة تعيين كلمة المرور." : "Password reset." });
          setResetTarget(null);
          setTempPassword("");
        },
        onError: (err: unknown) => {
          const apiErr = err as ApiError;
          setActionMsg({ kind: "err", text: apiErr?.data?.message ?? "Error" });
        },
      },
    );
  };

  return (
    <DashboardLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{isRtl ? "إدارة المستخدمين" : "User Management"}</h1>
          <p className="text-sm text-muted-foreground">{isRtl ? "إدارة الأدوار وحالة الحسابات." : "Manage roles and account state."}</p>
        </div>
        {canManage && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild><Button>{isRtl ? "مستخدم جديد" : "New user"}</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{isRtl ? "إنشاء مستخدم" : "Create user"}</DialogTitle>
                <DialogDescription>
                  {isRtl ? "أنشئ حساب طاقم جديد بدور محدّد." : "Create a new staff account with a specific role."}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>{isRtl ? "الاسم الكامل" : "Full name"}</Label>
                  <Input aria-label={isRtl ? "الاسم الكامل" : "Full name"} value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
                </div>
                <div className="space-y-1.5">
                  <Label>{isRtl ? "البريد الإلكتروني" : "Email"}</Label>
                  <Input aria-label={isRtl ? "البريد الإلكتروني" : "Email"} type="email" dir="ltr" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} required />
                </div>
                <div className="space-y-1.5">
                  <Label>{isRtl ? "الدور" : "Role"}</Label>
                  <Select value={form.role} onValueChange={(v) => setForm((p) => ({ ...p, role: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ROLES.map((r) => (<SelectItem key={r} value={r}>{ROLE_LABELS[r]![isRtl ? "ar" : "en"]}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>{isRtl ? "كلمة المرور المؤقتة" : "Temporary password"}</Label>
                  <Input aria-label={isRtl ? "كلمة المرور المؤقتة" : "Temporary password"} type="text" dir="ltr" value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} required />
                  <p className="text-xs text-muted-foreground">
                    {isRtl ? "10 أحرف على الأقل + كبير + صغير + رقم. سيُطلب من المستخدم تغييرها عند أول دخول." : "Min 10 chars, upper+lower+number. User will be forced to change it on first login."}
                  </p>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={createMut.isPending}>{isRtl ? "إنشاء" : "Create"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="mb-4 flex gap-2 border-b">
        <button
          type="button"
          onClick={() => setTab("pending")}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            tab === "pending" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
          data-testid="tab-pending"
        >
          {isRtl ? "طلبات الانضمام" : "Pending registrations"}
          {pending && pending.length > 0 && (
            <Badge className="ms-2" variant="secondary" data-testid="badge-pending-count">{pending.length}</Badge>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("doc-updates")}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            tab === "doc-updates" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
          data-testid="tab-doc-updates"
        >
          {isRtl ? "مستندات محدّثة" : "Updated documents"}
          {docUpdatesUnacked && docUpdatesUnacked.length > 0 && (
            <Badge className="ms-2" variant="secondary" data-testid="badge-doc-updates-count">
              {docUpdatesUnacked.length}
            </Badge>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("removals")}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            tab === "removals" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
          data-testid="tab-removals"
        >
          {isRtl ? "مستندات مُزالة" : "Removed documents"}
          {removals && removals.length > 0 && (
            <Badge className="ms-2" variant="secondary" data-testid="badge-removals-count">{removals.length}</Badge>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("all")}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            tab === "all" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
          data-testid="tab-all"
        >
          {isRtl ? "جميع المستخدمين" : "All users"}
        </button>
      </div>

      {actionMsg && (
        <div className={`mb-4 p-3 text-sm rounded border ${actionMsg.kind === "ok" ? "bg-primary/10 text-primary border-primary/20" : "bg-destructive/10 text-destructive border-destructive/20"}`}>
          {actionMsg.text}
        </div>
      )}

      {tab === "pending" && (
        <div className="space-y-4" data-testid="pending-list">
          <div
            className="flex items-center gap-2 text-xs text-muted-foreground"
            data-testid="live-status-indicator"
            data-status={liveStatus}
            aria-live="polite"
            title={
              liveStatus === "connected"
                ? isRtl
                  ? "متصل بالتحديثات المباشرة"
                  : "Connected to live updates"
                : isRtl
                  ? "إعادة الاتصال بالتحديثات المباشرة..."
                  : "Reconnecting to live updates..."
            }
          >
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                liveStatus === "connected"
                  ? "bg-emerald-500"
                  : "bg-amber-500 animate-pulse"
              }`}
              aria-hidden="true"
            />
            <span data-testid="live-status-label">
              {liveStatus === "connected"
                ? isRtl
                  ? "مباشر"
                  : "Live"
                : isRtl
                  ? "إعادة الاتصال..."
                  : "Reconnecting..."}
            </span>
          </div>
          {visibleReviews.length > 0 && (
            <div
              className="bg-primary/5 border border-primary/20 rounded-xl p-4 space-y-2"
              data-testid="recent-reviews-banner"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-foreground">
                  {isRtl ? "نشاط مراجعة حديث" : "Recent review activity"}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDismissedReviewIds((prev) => {
                      const next = new Set(prev);
                      for (const r of visibleReviews) next.add(r.id);
                      return next;
                    })
                  }
                  className="text-xs text-muted-foreground hover:text-foreground underline"
                  data-testid="recent-reviews-dismiss"
                >
                  {isRtl ? "إخفاء" : "Dismiss"}
                </button>
              </div>
              <ul className="space-y-1.5">
                {visibleReviews.map((r) => {
                  const approved = r.action === "registration_approved";
                  const who =
                    r.targetOrganizationName ||
                    r.targetName ||
                    r.targetEmail ||
                    (isRtl ? "شريك" : "a partner");
                  const reviewer = r.actorName || (isRtl ? "مراجِع آخر" : "another reviewer");
                  return (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center gap-2 text-sm"
                      data-testid={`recent-review-${r.id}`}
                    >
                      <Badge
                        variant={approved ? "default" : "destructive"}
                        data-testid={`recent-review-action-${r.id}`}
                      >
                        {approved
                          ? isRtl ? "تمّت الموافقة" : "Approved"
                          : isRtl ? "تمّ الرفض" : "Rejected"}
                      </Badge>
                      <span className="font-medium" data-testid={`recent-review-target-${r.id}`}>
                        {who}
                      </span>
                      <span className="text-muted-foreground">
                        {isRtl ? "بواسطة" : "by"}{" "}
                        <span
                          className="font-medium text-foreground"
                          data-testid={`recent-review-actor-${r.id}`}
                        >
                          {reviewer}
                        </span>
                      </span>
                      <span className="text-xs text-muted-foreground ms-auto">
                        {new Date(r.createdAt).toLocaleTimeString()}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-muted-foreground">
                {isRtl
                  ? "يتم تحديث القائمة تلقائيًا. تجنّب مراجعة طلب يعمل عليه شخص آخر."
                  : "This list refreshes automatically — avoid double-reviewing items another admin just acted on."}
              </p>
            </div>
          )}
          {pendingLoading && <div className="text-sm text-muted-foreground">...</div>}
          {!pendingLoading && (!pending || pending.length === 0) && (
            <div className="bg-card border rounded-xl p-10 text-center text-muted-foreground" data-testid="pending-empty">
              {isRtl ? "لا توجد طلبات بانتظار المراجعة." : "No registrations awaiting review."}
            </div>
          )}
          {pending?.map((p) => (
            <div key={p.id} className="bg-card border rounded-xl p-5" data-testid={`pending-row-${p.id}`}>
              <div className="flex flex-wrap items-start gap-4 justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-foreground">{p.organizationName ?? p.name}</span>
                    {p.partnerType && (
                      <Badge variant="outline" className="capitalize">{p.partnerType.replace(/_/g, " ")}</Badge>
                    )}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {isRtl ? "جهة الاتّصال" : "Contact"}: {p.name} · <span dir="ltr">{p.email}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {isRtl ? "أُرسل في" : "Submitted"} {new Date(p.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
              {p.verificationDocuments && p.verificationDocuments.length > 0 && (
                <div className="mt-3">
                  <div className="text-xs font-medium text-muted-foreground mb-1.5">
                    {isRtl ? "مستندات التحقّق" : "Verification documents"}
                  </div>
                  <ul className="space-y-2 text-sm">
                    {p.verificationDocuments.map((d, i) => {
                      const isUpload = d.url.startsWith("/objects/");
                      const isImage = d.contentType?.startsWith("image/") ?? false;
                      const isPdf = d.contentType === "application/pdf";
                      const icon = isImage ? "🖼️" : isPdf ? "📄" : "📎";
                      const typeLabel = isImage
                        ? isRtl ? "صورة" : "Image"
                        : isPdf
                          ? "PDF"
                          : (d.contentType?.split("/")[1] ?? (isRtl ? "ملف" : "File")).toUpperCase();
                      const openSecure = async () => {
                        setActionMsg(null);
                        try {
                          const link = await getVerificationDocumentDownloadUrl(p.id, i);
                          window.open(link.url, "_blank", "noopener,noreferrer");
                        } catch (err) {
                          const apiErr = err as ApiError;
                          setActionMsg({
                            kind: "err",
                            text:
                              apiErr?.data?.message ??
                              (isRtl
                                ? "تعذّر إنشاء رابط التنزيل."
                                : "Could not generate download link."),
                          });
                        }
                      };
                      return (
                        <li
                          key={i}
                          className="flex items-start gap-3 p-2 rounded border bg-muted/30"
                          data-testid={`doc-item-${p.id}-${i}`}
                        >
                          {isImage && !isUpload ? (
                            <a href={d.url} target="_blank" rel="noreferrer" className="shrink-0">
                              <img
                                src={d.url}
                                alt={d.filename}
                                className="h-14 w-14 rounded object-cover border bg-background"
                                loading="lazy"
                                data-testid={`doc-thumb-${p.id}-${i}`}
                              />
                            </a>
                          ) : (
                            <div
                              className="h-14 w-14 rounded border bg-background flex items-center justify-center text-2xl shrink-0"
                              aria-hidden="true"
                              data-testid={`doc-icon-${p.id}-${i}`}
                            >
                              {icon}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            {isUpload ? (
                              <button
                                type="button"
                                onClick={openSecure}
                                className="text-primary underline break-all font-medium text-start"
                                dir="ltr"
                                data-testid={`doc-link-${p.id}-${i}`}
                              >
                                {d.filename}
                              </button>
                            ) : (
                              <a
                                href={d.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-primary underline break-all font-medium"
                                dir="ltr"
                                data-testid={`doc-link-${p.id}-${i}`}
                              >
                                {d.filename}
                              </a>
                            )}
                            <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap gap-x-2">
                              <span data-testid={`doc-type-${p.id}-${i}`}>{typeLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span data-testid={`doc-size-${p.id}-${i}`}>
                                {typeof d.size === "number" && d.size > 0
                                  ? formatBytes(d.size)
                                  : (isRtl ? "حجم غير معروف" : "size unknown")}
                              </span>
                              {isUpload && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{isRtl ? "تنزيل آمن" : "secure download"}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {p.verificationNotes && (
                <div className="mt-3 text-sm bg-muted/40 rounded p-3">
                  <span className="font-medium">{isRtl ? "ملاحظات المتقدّم" : "Applicant notes"}: </span>
                  {p.verificationNotes}
                </div>
              )}
              {canManage ? (
                <div className="mt-4 space-y-3">
                  <Textarea
                    aria-label={isRtl ? "ملاحظة المراجِع (اختياري)" : "Reviewer note (optional)"}
                    placeholder={isRtl ? "ملاحظة المراجِع (اختياري)" : "Reviewer note (optional)"}
                    rows={2}
                    value={reviewNotes[p.id] ?? ""}
                    onChange={(e) => setReviewNotes((s) => ({ ...s, [p.id]: e.target.value }))}
                    data-testid={`review-notes-${p.id}`}
                  />
                  <div className="flex gap-2">
                    <Button
                      onClick={() => review(p.id, "approve")}
                      disabled={reviewMut.isPending}
                      data-testid={`btn-approve-${p.id}`}
                    >
                      {isRtl ? "موافقة" : "Approve"}
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => review(p.id, "reject")}
                      disabled={reviewMut.isPending}
                      data-testid={`btn-reject-${p.id}`}
                    >
                      {isRtl ? "رفض" : "Reject"}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground mt-4">
                  {isRtl ? "تتطلّب الموافقة دور المدير العام." : "Approval requires super admin role."}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "doc-updates" && (
        <div className="space-y-4" data-testid="doc-updates-list">
          <p className="text-sm text-muted-foreground">
            {isRtl
              ? "شركاء معتمدون أضافوا أو أزالوا مستندات تحقّق خلال الـ 30 يومًا الماضية."
              : "Approved partners who added or removed verification documents in the last 30 days."}
          </p>
          {docUpdatesLoading && <div className="text-sm text-muted-foreground">...</div>}
          {!docUpdatesLoading && (!docUpdatesList || docUpdatesList.length === 0) && (
            <div
              className="bg-card border rounded-xl p-10 text-center text-muted-foreground"
              data-testid="doc-updates-empty"
            >
              {isRtl
                ? "لا توجد تحديثات بانتظار المراجعة."
                : "No document updates awaiting review."}
            </div>
          )}
          {docUpdatesList?.map((d) => {
            const isExpanded = expandedDocPartners.has(d.partnerId);
            const addedCount = d.recentlyAddedCount;
            const removedCount = d.recentlyRemovedCount;
            const openSecure = async (i: number) => {
              setActionMsg(null);
              try {
                const link = await getVerificationDocumentDownloadUrl(
                  d.partnerId,
                  i,
                );
                window.open(link.url, "_blank", "noopener,noreferrer");
              } catch (err) {
                const apiErr = err as ApiError;
                setActionMsg({
                  kind: "err",
                  text:
                    apiErr?.data?.message ??
                    (isRtl
                      ? "تعذّر إنشاء رابط التنزيل."
                      : "Could not generate download link."),
                });
              }
            };
            return (
              <div
                key={d.partnerId}
                className={`bg-card border rounded-xl p-5 transition-shadow ${
                  d.acknowledged ? "opacity-60" : ""
                } ${
                  highlightedPartnerId === d.partnerId
                    ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                    : ""
                }`}
                data-testid={`doc-update-row-${d.partnerId}`}
              >
                <div className="flex flex-wrap items-start gap-4 justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground">
                        {d.organizationName ?? d.name}
                      </span>
                      {d.partnerType && (
                        <Badge variant="outline" className="capitalize">
                          {d.partnerType.replace(/_/g, " ")}
                        </Badge>
                      )}
                      {d.acknowledged && (
                        <Badge variant="secondary" data-testid={`doc-update-acked-${d.partnerId}`}>
                          {isRtl ? "تمت المراجعة" : "Reviewed"}
                        </Badge>
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {d.name} · <span dir="ltr">{d.email}</span>
                    </div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-x-2">
                      <span>
                        {isRtl ? "آخر تحديث" : "Last update"}{" "}
                        {new Date(d.latestUpdateAt).toLocaleString()}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span data-testid={`doc-update-count-${d.partnerId}`}>
                        {d.recentUpdateCount} {isRtl ? "تغييرات" : "changes"}
                      </span>
                      {addedCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className="text-emerald-700 dark:text-emerald-400"
                            data-testid={`doc-update-added-count-${d.partnerId}`}
                          >
                            +{addedCount} {isRtl ? "مضاف" : "added"}
                          </span>
                        </>
                      )}
                      {removedCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className="text-destructive"
                            data-testid={`doc-update-removed-count-${d.partnerId}`}
                          >
                            -{removedCount} {isRtl ? "مزال" : "removed"}
                          </span>
                        </>
                      )}
                    </div>
                    {d.acknowledged && d.acknowledgedAt && (
                      <div className="text-xs text-muted-foreground">
                        {isRtl ? "تمت المراجعة في" : "Reviewed at"}{" "}
                        {new Date(d.acknowledgedAt).toLocaleString()}
                      </div>
                    )}
                    {d.acknowledged && (() => {
                      const isEditing = editingNotePartnerId === d.partnerId;
                      const hasNote = !!d.reviewerNote;
                      if (!isEditing && !hasNote) return null;
                      const submitNote = (next: string | null) => {
                        setActionMsg(null);
                        updateReviewerNoteMut.mutate(
                          {
                            partnerId: d.partnerId,
                            data: { reviewerNote: next },
                          },
                          {
                            onSuccess: () => {
                              setActionMsg({
                                kind: "ok",
                                text:
                                  next === null
                                    ? isRtl
                                      ? "تم مسح الملاحظة."
                                      : "Note cleared."
                                    : isRtl
                                      ? "تم تحديث الملاحظة."
                                      : "Note updated.",
                              });
                              setEditingNotePartnerId(null);
                              setEditingNoteValue("");
                              refetchDocUpdatesUnacked();
                              refetchDocUpdatesAll();
                            },
                            onError: (err: unknown) => {
                              const apiErr = err as ApiError;
                              setActionMsg({
                                kind: "err",
                                text: apiErr?.data?.message ?? "Error",
                              });
                            },
                          },
                        );
                      };
                      return (
                        <div
                          className="text-xs bg-muted/40 rounded p-2 mt-1"
                          data-testid={`own-reviewer-note-${d.partnerId}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-medium">
                              {isRtl ? "ملاحظتك" : "Your note"}:
                            </span>
                            {canManage && !isEditing && (
                              <div className="flex gap-2 shrink-0">
                                <button
                                  type="button"
                                  className="text-primary underline"
                                  onClick={() => {
                                    setEditingNotePartnerId(d.partnerId);
                                    setEditingNoteValue(d.reviewerNote ?? "");
                                  }}
                                  data-testid={`btn-edit-reviewer-note-${d.partnerId}`}
                                >
                                  {isRtl ? "تعديل" : "Edit"}
                                </button>
                                {hasNote && (
                                  <button
                                    type="button"
                                    className="text-destructive underline"
                                    disabled={updateReviewerNoteMut.isPending}
                                    onClick={() => submitNote(null)}
                                    data-testid={`btn-clear-reviewer-note-${d.partnerId}`}
                                  >
                                    {isRtl ? "مسح" : "Clear"}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          {isEditing ? (
                            <div className="mt-1 space-y-2">
                              <Textarea
                                aria-label={isRtl ? "ملاحظتك" : "Your note"}
                                rows={3}
                                maxLength={2000}
                                value={editingNoteValue}
                                onChange={(e) =>
                                  setEditingNoteValue(e.target.value)
                                }
                                data-testid={`edit-reviewer-note-input-${d.partnerId}`}
                              />
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    const trimmed = editingNoteValue.trim();
                                    submitNote(trimmed.length > 0 ? trimmed : null);
                                  }}
                                  disabled={updateReviewerNoteMut.isPending}
                                  data-testid={`btn-save-reviewer-note-${d.partnerId}`}
                                >
                                  {isRtl ? "حفظ" : "Save"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setEditingNotePartnerId(null);
                                    setEditingNoteValue("");
                                  }}
                                  disabled={updateReviewerNoteMut.isPending}
                                  data-testid={`btn-cancel-reviewer-note-${d.partnerId}`}
                                >
                                  {isRtl ? "إلغاء" : "Cancel"}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <span className="whitespace-pre-wrap break-words">
                                {" "}
                                {d.reviewerNote}
                              </span>
                              {d.reviewerNoteUpdatedAt && (
                                <div
                                  className="text-[11px] text-muted-foreground mt-1"
                                  data-testid={`own-reviewer-note-edited-${d.partnerId}`}
                                >
                                  {isRtl ? "حُرّرت في " : "edited at "}
                                  {new Date(
                                    d.reviewerNoteUpdatedAt,
                                  ).toLocaleString()}
                                </div>
                              )}
                            </>
                          )}
                          {!isEditing && d.reviewerNoteUpdatedAt && (
                            <div
                              className="mt-1 text-[11px] text-muted-foreground"
                              data-testid={`own-reviewer-note-edited-at-${d.partnerId}`}
                            >
                              {isRtl ? "تم التعديل في" : "Edited at"}{" "}
                              {new Date(d.reviewerNoteUpdatedAt).toLocaleString()}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {canManage && d.acknowledged && !d.reviewerNote && editingNotePartnerId !== d.partnerId && (
                      <button
                        type="button"
                        className="text-xs text-primary underline self-start"
                        onClick={() => {
                          setEditingNotePartnerId(d.partnerId);
                          setEditingNoteValue("");
                        }}
                        data-testid={`btn-add-reviewer-note-${d.partnerId}`}
                      >
                        {isRtl ? "أضف ملاحظة" : "Add a note"}
                      </button>
                    )}
                    {(() => {
                      // Task #252: surface recent peer reviewers on the
                      // row so admins who weren't connected when a peer
                      // acked still know who already looked at this
                      // partner. `recentPeerReviews` is the broader list
                      // (includes peers whose ack predates the latest
                      // upload, marked `isCurrent: false`); fall back to
                      // the legacy `peerAcks` shape for resilience while
                      // a tab is open across a deploy. The backend sorts
                      // `recentPeerReviews` newest-first, but `peerAcks`
                      // is ascending — sort defensively here so the
                      // "Last reviewed by" line never picks the OLDEST
                      // entry during a mixed-version rollout.
                      const source =
                        d.recentPeerReviews && d.recentPeerReviews.length > 0
                          ? d.recentPeerReviews
                          : d.peerAcks ?? [];
                      if (source.length === 0) return null;
                      const reviews = [...source].sort((a, b) =>
                        b.acknowledgedAt.localeCompare(a.acknowledgedAt),
                      );
                      const latest = reviews[0]!;
                      return (
                        <div className="text-xs text-muted-foreground space-y-1">
                          <div data-testid={`last-reviewer-${d.partnerId}`}>
                            {isRtl ? "آخر مراجعة بواسطة " : "Last reviewed by "}
                            <span
                              className="font-medium text-foreground"
                              data-testid={`last-reviewer-name-${d.partnerId}`}
                            >
                              {latest.adminName}
                            </span>
                            {!latest.adminIsActive && (
                              <span className="ms-1">
                                ({isRtl ? "غير نشط" : "inactive"})
                              </span>
                            )}
                            {" · "}
                            <span
                              title={new Date(
                                latest.acknowledgedAt,
                              ).toLocaleString()}
                              data-testid={`last-reviewer-time-${d.partnerId}`}
                            >
                              {formatRelativeTime(
                                latest.acknowledgedAt,
                                isRtl,
                              )}
                            </span>
                            {latest.isCurrent === false && (
                              <span
                                className="ms-1 text-[11px]"
                                data-testid={`last-reviewer-stale-${d.partnerId}`}
                              >
                                {isRtl
                                  ? "(قبل آخر تحديث)"
                                  : "(before latest update)"}
                              </span>
                            )}
                          </div>
                          {reviews.length > 1 && (
                            <details
                              data-testid={`peer-acks-${d.partnerId}`}
                            >
                              <summary
                                className="cursor-pointer select-none"
                                title={reviews
                                  .map(
                                    (p) =>
                                      `${p.adminName} — ${new Date(p.acknowledgedAt).toLocaleString()}`,
                                  )
                                  .join("\n")}
                              >
                                {isRtl
                                  ? `راجعها ${reviews.length} من الزملاء`
                                  : `Reviewed by ${reviews.length} teammates`}
                                {": "}
                                <span
                                  data-testid={`peer-acks-names-${d.partnerId}`}
                                >
                                  {reviews.map((p) => p.adminName).join(", ")}
                                </span>
                              </summary>
                              <ul className="mt-1 ms-3 list-disc space-y-0.5">
                                {reviews.map((p) => (
                                  <li key={p.adminId}>
                                    <span className="font-medium text-foreground">
                                      {p.adminName}
                                    </span>
                                    {!p.adminIsActive && (
                                      <span className="ms-1">
                                        ({isRtl ? "غير نشط" : "inactive"})
                                      </span>
                                    )}
                                    {" — "}
                                    <span
                                      title={new Date(
                                        p.acknowledgedAt,
                                      ).toLocaleString()}
                                    >
                                      {formatRelativeTime(
                                        p.acknowledgedAt,
                                        isRtl,
                                      )}
                                    </span>
                                    {p.isCurrent === false && (
                                      <span className="ms-1 text-[11px]">
                                        {isRtl
                                          ? "(قبل آخر تحديث)"
                                          : "(before latest update)"}
                                      </span>
                                    )}
                                    {p.reviewerNote && (
                                      <div
                                        className="mt-0.5 ms-3 text-xs text-muted-foreground italic whitespace-pre-wrap break-words"
                                        data-testid={`peer-reviewer-note-${d.partnerId}-${p.adminId}`}
                                      >
                                        &ldquo;{p.reviewerNote}&rdquo;
                                        {p.reviewerNoteUpdatedAt && (
                                          <div
                                            className="not-italic text-[11px] text-muted-foreground mt-0.5"
                                            data-testid={`peer-reviewer-note-edited-${d.partnerId}-${p.adminId}`}
                                          >
                                            {isRtl
                                              ? "حُرّرت في "
                                              : "edited at "}
                                            {new Date(
                                              p.reviewerNoteUpdatedAt,
                                            ).toLocaleString()}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                    {p.reviewerNoteUpdatedAt && (
                                      <div
                                        className="ms-3 text-[11px] text-muted-foreground"
                                        data-testid={`peer-reviewer-note-edited-at-${d.partnerId}-${p.adminId}`}
                                      >
                                        {isRtl
                                          ? "تم التعديل في"
                                          : "Edited at"}{" "}
                                        {new Date(
                                          p.reviewerNoteUpdatedAt,
                                        ).toLocaleString()}
                                      </div>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          )}
                        </div>
                      );
                    })()}
                    <PartnerNoteHistory partnerId={d.partnerId} isRtl={isRtl} />
                    {d.allActiveAdminsAcked && (
                      <div
                        className="text-xs text-emerald-700 dark:text-emerald-400"
                        data-testid={`all-admins-acked-${d.partnerId}`}
                      >
                        {isRtl
                          ? "راجعها جميع المشرفين النشطين"
                          : "All admins have reviewed"}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 items-center">
                    <Button
                      variant="outline"
                      onClick={() => toggleDocExpansion(d.partnerId)}
                      data-testid={`btn-view-docs-${d.partnerId}`}
                      aria-expanded={isExpanded}
                    >
                      {isExpanded
                        ? isRtl
                          ? "إخفاء المستندات"
                          : "Hide documents"
                        : isRtl
                          ? "عرض المستندات"
                          : "View documents"}
                    </Button>
                    {canManage && !d.acknowledged && (
                      <Button
                        onClick={() => {
                          setConfirmAckNote("");
                          setConfirmAck(d);
                        }}
                        disabled={ackDocUpdateMut.isPending}
                        data-testid={`btn-ack-${d.partnerId}`}
                      >
                        {isRtl ? "تمت المراجعة" : "Acknowledge"}
                      </Button>
                    )}
                  </div>
                </div>
                {isExpanded && (() => {
                  // Renewal pairings (Task #91): added/removed entries the
                  // server identified as likely the same logical document.
                  const replacements = d.replacements ?? [];
                  const pairedAddedKeys = new Set(
                    replacements
                      .map((p) =>
                        (p.added.url ?? p.added.filename ?? "").trim(),
                      )
                      .filter(Boolean),
                  );
                  const pairedRemovedKeys = new Set(
                    replacements
                      .map((p) =>
                        (p.removed.url ?? p.removed.filename ?? "").trim(),
                      )
                      .filter(Boolean),
                  );

                  // Task #94 — lookups so the combined view can show the
                  // "marked not a replacement / undo" affordance on
                  // standalone added/removed rows the actor previously
                  // unpaired. Keyed by eventId (stable activity-log row id)
                  // so two distinct events that happen to share a filename
                  // can never collide and attach the badge to the wrong
                  // row.
                  type UnpairInfo = {
                    eventId: string;
                    counterpartEventId: string;
                    counterpart:
                      | { filename: string | null; url: string | null }
                      | undefined;
                  };
                  const unpairedAddedByEventId = new Map<string, UnpairInfo>();
                  const unpairedRemovedByEventId = new Map<string, UnpairInfo>();
                  const eventById = new Map<
                    string,
                    { filename: string | null; url: string | null }
                  >();
                  for (const a of d.recentlyAdded) {
                    eventById.set(a.eventId, {
                      filename: a.filename ?? null,
                      url: a.url ?? null,
                    });
                  }
                  for (const r of d.recentlyRemoved) {
                    eventById.set(r.eventId, {
                      filename: r.filename ?? null,
                      url: r.url ?? null,
                    });
                  }
                  for (const a of d.recentlyAdded) {
                    if (!a.unpairedByActor || !a.unpairedFromEventId) continue;
                    unpairedAddedByEventId.set(a.eventId, {
                      eventId: a.eventId,
                      counterpartEventId: a.unpairedFromEventId,
                      counterpart: eventById.get(a.unpairedFromEventId),
                    });
                  }
                  for (const r of d.recentlyRemoved) {
                    if (!r.unpairedByActor || !r.unpairedFromEventId) continue;
                    unpairedRemovedByEventId.set(r.eventId, {
                      eventId: r.eventId,
                      counterpartEventId: r.unpairedFromEventId,
                      counterpart: eventById.get(r.unpairedFromEventId),
                    });
                  }
                  // Resolve eventIds for current verificationDocuments rows
                  // by URL/filename (the join key already used by
                  // `addedByKey` below). When two added rows happen to
                  // share that key, prefer the one that the actor
                  // unpaired so the badge attaches to the correct row.
                  const addedEventIdByKey = new Map<string, string>();
                  for (const a of d.recentlyAdded) {
                    const key = (a.url ?? a.filename ?? "").trim();
                    if (!key) continue;
                    const existing = addedEventIdByKey.get(key);
                    if (!existing || unpairedAddedByEventId.has(a.eventId)) {
                      addedEventIdByKey.set(key, a.eventId);
                    }
                  }

                  // Combined view (Task #89): merge current docs (added vs
                  // unchanged) with removed-but-not-back-on-file entries.
                  // Skip anything already surfaced in `replacements` so it
                  // isn't shown twice.
                  const addedByKey = new Map<string, { addedAt: string }>();
                  for (const a of d.recentlyAdded) {
                    const key = (a.url ?? a.filename ?? "").trim();
                    if (key) addedByKey.set(key, { addedAt: a.addedAt });
                  }
                  const currentKeys = new Set(
                    d.verificationDocuments
                      .map((doc) => (doc.url ?? doc.filename ?? "").trim())
                      .filter(Boolean),
                  );
                  type Combined =
                    | {
                        kind: "current";
                        status: "added" | "unchanged";
                        index: number;
                        doc: (typeof d.verificationDocuments)[number];
                        addedAt?: string;
                      }
                    | {
                        kind: "removed";
                        status: "removed";
                        eventId: string;
                        url: string | null;
                        filename: string | null;
                        removedAt: string;
                      };
                  const combined: Combined[] = [];
                  d.verificationDocuments.forEach((doc, i) => {
                    const key = (doc.url ?? doc.filename ?? "").trim();
                    if (key && pairedAddedKeys.has(key)) return;
                    const added = key ? addedByKey.get(key) : undefined;
                    combined.push({
                      kind: "current",
                      status: added ? "added" : "unchanged",
                      index: i,
                      doc,
                      addedAt: added?.addedAt,
                    });
                  });
                  combined.sort((a, b) => {
                    const order = { added: 0, unchanged: 1, removed: 2 } as const;
                    return order[a.status] - order[b.status];
                  });
                  const removedItems = d.recentlyRemoved
                    .filter((r) => {
                      const key = (r.url ?? r.filename ?? "").trim();
                      if (key && pairedRemovedKeys.has(key)) return false;
                      return !key || !currentKeys.has(key);
                    })
                    .sort((a, b) => b.removedAt.localeCompare(a.removedAt))
                    .map<Combined>((r) => ({
                      kind: "removed",
                      status: "removed",
                      eventId: r.eventId,
                      url: r.url ?? null,
                      filename: r.filename ?? null,
                      removedAt: r.removedAt,
                    }));
                  combined.push(...removedItems);
                  const totalCount = combined.length;
                  const addedShown = combined.filter(
                    (c) => c.status === "added",
                  ).length;
                  const unchangedCount = combined.filter(
                    (c) => c.status === "unchanged",
                  ).length;
                  const removedShown = combined.filter(
                    (c) => c.status === "removed",
                  ).length;
                  return (
                    <div
                      className="mt-4 space-y-4 border-t pt-4"
                      data-testid={`doc-update-details-${d.partnerId}`}
                    >
                      {replacements.length > 0 && (
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400 mb-2">
                            {isRtl
                              ? `استبدالات/تجديدات محتملة (${replacements.length})`
                              : `Likely replacements / renewals (${replacements.length})`}
                          </div>
                          <ul
                            className="space-y-2 text-sm"
                            data-testid={`doc-update-replacements-list-${d.partnerId}`}
                          >
                            {replacements.map((p) => {
                              const pairKey = `${d.partnerId}|${p.added.eventId}|${p.removed.eventId}`;
                              const isPairBusy =
                                rejectPairMut.isPending &&
                                pendingPairKey === pairKey;
                              return (
                              <li
                                key={p.pairId}
                                className="rounded border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/20 p-2"
                                data-testid={`doc-update-replacement-${d.partnerId}-${p.pairId}`}
                              >
                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                  <Badge
                                    variant="outline"
                                    className="border-amber-400 text-amber-800 dark:text-amber-300"
                                  >
                                    {isRtl
                                      ? p.reason === "filename"
                                        ? "نفس اسم الملف"
                                        : "نفس النوع، توقيت متقارب"
                                      : p.reason === "filename"
                                        ? "Same filename"
                                        : "Same type, similar time"}
                                  </Badge>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-muted-foreground">
                                      {isRtl ? "مُستبدَل" : "Replaced"}
                                    </span>
                                    {canManage && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-7 px-2 text-xs text-amber-800 hover:text-amber-900 dark:text-amber-300"
                                      disabled={isPairBusy}
                                      data-testid={`btn-unpair-${d.partnerId}-${p.pairId}`}
                                      onClick={() => {
                                        setActionMsg(null);
                                        setPendingPairKey(pairKey);
                                        rejectPairMut.mutate(
                                          {
                                            partnerId: d.partnerId,
                                            data: {
                                              addedEventId: p.added.eventId,
                                              removedEventId: p.removed.eventId,
                                            },
                                          },
                                          {
                                            onSuccess: () => {
                                              setActionMsg({
                                                kind: "ok",
                                                text: isRtl
                                                  ? "تم فصل الإقران. ستظهر الإدخالات بشكل مستقل."
                                                  : "Pair removed. Entries are now shown separately.",
                                              });
                                              refetchDocUpdatesUnacked();
                                              refetchDocUpdatesAll();
                                            },
                                            onError: (err: unknown) => {
                                              const apiErr = err as ApiError;
                                              setActionMsg({
                                                kind: "err",
                                                text: apiErr?.data?.message ?? "Error",
                                              });
                                            },
                                            onSettled: () => {
                                              setPendingPairKey((cur) =>
                                                cur === pairKey ? null : cur,
                                              );
                                            },
                                          },
                                        );
                                      }}
                                    >
                                      {isRtl
                                        ? "ليس استبدالًا"
                                        : "Not a replacement"}
                                    </Button>
                                    )}
                                  </div>
                                </div>
                                <div className="grid gap-1.5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                                  <div
                                    className="rounded border border-destructive/30 bg-destructive/5 p-2"
                                    data-testid={`doc-update-replacement-old-${d.partnerId}-${p.pairId}`}
                                  >
                                    <div className="text-[10px] uppercase font-semibold tracking-wide text-destructive mb-0.5">
                                      {isRtl ? "قديم" : "Old"}
                                    </div>
                                    <div className="break-all" dir="ltr">
                                      {p.removed.filename ?? p.removed.url ?? (isRtl ? "مستند" : "document")}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      {new Date(p.removed.removedAt).toLocaleString()}
                                    </div>
                                  </div>
                                  <div
                                    aria-hidden="true"
                                    className="hidden sm:flex items-center justify-center text-muted-foreground"
                                  >
                                    {isRtl ? "←" : "→"}
                                  </div>
                                  <div
                                    className="rounded border border-emerald-400/40 bg-emerald-50 dark:bg-emerald-950/20 p-2"
                                    data-testid={`doc-update-replacement-new-${d.partnerId}-${p.pairId}`}
                                  >
                                    <div className="text-[10px] uppercase font-semibold tracking-wide text-emerald-700 dark:text-emerald-400 mb-0.5">
                                      {isRtl ? "جديد" : "New"}
                                    </div>
                                    <div className="break-all" dir="ltr">
                                      {p.added.filename ?? p.added.url ?? (isRtl ? "مستند" : "document")}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      {new Date(p.added.addedAt).toLocaleString()}
                                    </div>
                                  </div>
                                </div>
                              </li>
                              );
                            })}
                          </ul>
                          <p className="mt-1.5 text-[11px] text-muted-foreground">
                            {isRtl
                              ? "تم الإقران بناءً على تشابه اسم الملف، أو تطابق الامتداد ضمن ساعتين. الإدخالات غير المُقترنة تظهر أدناه كالمعتاد. استخدم \"ليس استبدالًا\" إذا كان الإقران خاطئًا."
                              : "Paired by similar filename, or same file extension within ~2h. Unmatched entries still appear below. Use \"Not a replacement\" if the pairing is wrong."}
                          </p>
                        </div>
                      )}
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold uppercase tracking-wide text-muted-foreground">
                            {isRtl
                              ? `المستندات (${totalCount})`
                              : `Documents (${totalCount})`}
                          </span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">
                            <span aria-hidden="true">＋</span>
                            {isRtl ? `جديد ${addedShown}` : `${addedShown} new`}
                          </span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                            {isRtl
                              ? `بدون تغيير ${unchangedCount}`
                              : `${unchangedCount} unchanged`}
                          </span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-destructive/10 text-destructive">
                            <span aria-hidden="true">－</span>
                            {isRtl
                              ? `مُزال ${removedShown}`
                              : `${removedShown} removed`}
                          </span>
                          {replacements.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                              {isRtl
                                ? `مُستبدَل ${replacements.length}`
                                : `${replacements.length} replaced`}
                            </span>
                          )}
                        </div>
                      {totalCount === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {isRtl
                            ? "لا توجد مستندات على الملف."
                            : "No documents on file."}
                        </p>
                      ) : (
                        <ul
                          className="space-y-2 text-sm"
                          data-testid={`doc-update-combined-list-${d.partnerId}`}
                        >
                          {combined.map((item, i) => {
                            // Task #94 — render an "undo unpair" affordance
                            // when the actor previously rejected a heuristic
                            // pair this entry was part of.
                            const renderUnpairBadge = (
                              info: UnpairInfo | undefined,
                              kind: "added" | "removed",
                            ) => {
                              if (!info) return null;
                              const counterpartLabel =
                                info.counterpart?.filename ??
                                info.counterpart?.url ??
                                (isRtl ? "مستند سابق" : "previous document");
                              const pairKey = `${d.partnerId}|${
                                kind === "added"
                                  ? info.eventId
                                  : info.counterpartEventId
                              }|${
                                kind === "added"
                                  ? info.counterpartEventId
                                  : info.eventId
                              }`;
                              const busy =
                                restorePairMut.isPending &&
                                pendingPairKey === pairKey;
                              return (
                                <div
                                  className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-amber-800 dark:text-amber-300"
                                  data-testid={`doc-update-unpaired-${d.partnerId}-${info.eventId}`}
                                >
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/30">
                                    {isRtl
                                      ? `وُسم بأنه ليس استبدالًا لـ ${counterpartLabel}`
                                      : `Marked not a replacement of ${counterpartLabel}`}
                                  </span>
                                  {canManage && (
                                  <button
                                    type="button"
                                    className="underline disabled:opacity-50"
                                    disabled={busy}
                                    data-testid={`btn-restore-pair-${d.partnerId}-${info.eventId}`}
                                    onClick={() => {
                                      const addedEventId =
                                        kind === "added"
                                          ? info.eventId
                                          : info.counterpartEventId;
                                      const removedEventId =
                                        kind === "added"
                                          ? info.counterpartEventId
                                          : info.eventId;
                                      setActionMsg(null);
                                      setPendingPairKey(pairKey);
                                      restorePairMut.mutate(
                                        {
                                          partnerId: d.partnerId,
                                          data: { addedEventId, removedEventId },
                                          params: {
                                            addedEventId,
                                            removedEventId,
                                          },
                                        },
                                        {
                                          onSuccess: () => {
                                            setActionMsg({
                                              kind: "ok",
                                              text: isRtl
                                                ? "تم استعادة الإقران."
                                                : "Pair restored.",
                                            });
                                            refetchDocUpdatesUnacked();
                                            refetchDocUpdatesAll();
                                          },
                                          onError: (err: unknown) => {
                                            const apiErr = err as ApiError;
                                            setActionMsg({
                                              kind: "err",
                                              text: apiErr?.data?.message ?? "Error",
                                            });
                                          },
                                          onSettled: () => {
                                            setPendingPairKey((cur) =>
                                              cur === pairKey ? null : cur,
                                            );
                                          },
                                        },
                                      );
                                    }}
                                  >
                                    {isRtl ? "تراجع" : "Undo"}
                                  </button>
                                  )}
                                </div>
                              );
                            };
                            if (item.kind === "current") {
                              const { doc, status, addedAt, index } = item;
                              const isUpload = doc.url.startsWith("/objects/");
                              const isAdded = status === "added";
                              const rowClass = isAdded
                                ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900"
                                : "bg-muted/30";
                              const testStatus = isAdded ? "added" : "unchanged";
                              const docKey = (doc.url ?? doc.filename ?? "").trim();
                              const docEventId = isAdded
                                ? addedEventIdByKey.get(docKey)
                                : undefined;
                              const unpairInfo = docEventId
                                ? unpairedAddedByEventId.get(docEventId)
                                : undefined;
                              return (
                                <li
                                  key={`c-${index}`}
                                  className={`flex items-center gap-2 p-2 rounded border ${rowClass}`}
                                  data-testid={`doc-update-item-${d.partnerId}-${i}`}
                                  data-status={testStatus}
                                >
                                  <span aria-hidden="true">
                                    {isAdded ? "＋" : "📎"}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    {isUpload ? (
                                      <button
                                        type="button"
                                        onClick={() => openSecure(index)}
                                        className="text-primary underline break-all text-start"
                                        dir="ltr"
                                      >
                                        {doc.filename}
                                      </button>
                                    ) : (
                                      <a
                                        href={doc.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-primary underline break-all"
                                        dir="ltr"
                                      >
                                        {doc.filename || doc.url}
                                      </a>
                                    )}
                                    {isAdded && addedAt && (
                                      <div className="text-xs text-emerald-700 dark:text-emerald-400">
                                        {isRtl ? "أُضيف " : "Added "}
                                        {new Date(addedAt).toLocaleString()}
                                      </div>
                                    )}
                                    {renderUnpairBadge(unpairInfo, "added")}
                                  </div>
                                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                                    {typeof doc.size === "number" && doc.size > 0
                                      ? formatBytes(doc.size)
                                      : ""}
                                  </span>
                                </li>
                              );
                            }
                            const removedUnpairInfo =
                              unpairedRemovedByEventId.get(item.eventId);
                            return (
                              <li
                                key={`r-${i}`}
                                className="flex items-center gap-2 p-2 rounded border border-dashed bg-destructive/5 text-muted-foreground"
                                data-testid={`doc-update-item-${d.partnerId}-${i}`}
                                data-status="removed"
                              >
                                <span aria-hidden="true">－</span>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className="break-all line-through"
                                    dir="ltr"
                                  >
                                    {item.filename ??
                                      item.url ??
                                      (isRtl ? "مستند" : "document")}
                                  </div>
                                  <div className="text-xs text-destructive/80">
                                    {isRtl ? "أُزيل " : "Removed "}
                                    {new Date(item.removedAt).toLocaleString()}
                                  </div>
                                  {renderUnpairBadge(removedUnpairInfo, "removed")}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={!!confirmAck}
        onOpenChange={(o) => {
          if (!o) {
            setConfirmAck(null);
            setConfirmAckNote("");
          }
        }}
      >
        <DialogContent data-testid="ack-confirm-dialog">
          <DialogHeader>
            <DialogTitle>
              {isRtl ? "تأكيد المراجعة" : "Confirm review"}
            </DialogTitle>
            <DialogDescription>
              {confirmAck && (
                isRtl
                  ? `أنت تؤكد أنك راجعت ${confirmAck.recentlyAddedCount} مستندًا مضافًا و${confirmAck.recentlyRemovedCount} مستندًا مزالاً للشريك ${confirmAck.organizationName ?? confirmAck.name}.`
                  : `You're confirming you reviewed ${confirmAck.recentlyAddedCount} added and ${confirmAck.recentlyRemovedCount} removed document${confirmAck.recentlyAddedCount + confirmAck.recentlyRemovedCount === 1 ? "" : "s"} for ${confirmAck.organizationName ?? confirmAck.name}.`
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label
              htmlFor="ack-reviewer-note"
              className="text-sm font-medium text-foreground"
            >
              {isRtl ? "ملاحظة المراجِع (اختياري)" : "Reviewer note (optional)"}
            </label>
            <Textarea
              id="ack-reviewer-note"
              rows={3}
              maxLength={2000}
              placeholder={
                isRtl
                  ? "سجّل سبب موافقتك أو أي نقطة يجب أن يلاحظها المشرفون الآخرون."
                  : "Note why these changes look fine, or flag a concern for other reviewers."
              }
              value={confirmAckNote}
              onChange={(e) => setConfirmAckNote(e.target.value)}
              data-testid="ack-reviewer-note"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setConfirmAck(null);
                setConfirmAckNote("");
              }}
              data-testid="btn-ack-cancel"
            >
              {isRtl ? "إلغاء" : "Cancel"}
            </Button>
            <Button
              onClick={() => {
                if (!confirmAck) return;
                const partnerId = confirmAck.partnerId;
                const trimmedNote = confirmAckNote.trim();
                setActionMsg(null);
                ackDocUpdateMut.mutate(
                  {
                    partnerId,
                    data: {
                      reviewerNote: trimmedNote.length > 0 ? trimmedNote : null,
                    },
                  },
                  {
                    onSuccess: () => {
                      setActionMsg({
                        kind: "ok",
                        text: isRtl
                          ? "تم تأكيد مراجعة المستندات."
                          : "Document review confirmed.",
                      });
                      setConfirmAck(null);
                      setConfirmAckNote("");
                      refetchDocUpdatesUnacked();
                      refetchDocUpdatesAll();
                    },
                    onError: (err: unknown) => {
                      const apiErr = err as ApiError;
                      setActionMsg({
                        kind: "err",
                        text: apiErr?.data?.message ?? "Error",
                      });
                      setConfirmAck(null);
                      setConfirmAckNote("");
                    },
                  },
                );
              }}
              disabled={ackDocUpdateMut.isPending}
              data-testid="btn-ack-confirm"
            >
              {isRtl ? "نعم، تأكيد" : "Yes, acknowledge"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {tab === "removals" && (
        <div className="space-y-3" data-testid="removals-list">
          <p className="text-sm text-muted-foreground">
            {isRtl
              ? "مستندات التحقّق التي أزالها مؤخّرًا شركاء معتمدون. راجع ما إذا كانت لا تزال لديهم أدلّة هويّة كافية."
              : "Verification documents recently removed by approved partners. Check whether they still have enough proof of identity on file."}
          </p>
          {removalsLoading && <div className="text-sm text-muted-foreground">...</div>}
          {!removalsLoading && (!removals || removals.length === 0) && (
            <div className="bg-card border rounded-xl p-10 text-center text-muted-foreground" data-testid="removals-empty">
              {isRtl ? "لا توجد مستندات مُزالة حديثًا." : "No recent document removals."}
            </div>
          )}
          {removals && removals.length > 0 && (
            <div className="bg-card border rounded-xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50">
                  <tr>
                    <th className="text-start p-3">{isRtl ? "الشريك" : "Partner"}</th>
                    <th className="text-start p-3">{isRtl ? "الملف المُزال" : "Removed file"}</th>
                    <th className="text-start p-3">{isRtl ? "وقت الإزالة" : "Removed at"}</th>
                    <th className="text-start p-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {removals.map((r) => (
                    <tr key={r.id} className="border-b last:border-0" data-testid={`removal-row-${r.id}`}>
                      <td className="p-3">
                        <div className="font-medium">{r.actorOrganizationName ?? r.actorName ?? (isRtl ? "غير معروف" : "Unknown")}</div>
                        {r.actorEmail && (
                          <div className="text-xs text-muted-foreground" dir="ltr">{r.actorEmail}</div>
                        )}
                        {r.actorPartnerType && (
                          <Badge variant="outline" className="mt-1 capitalize">{r.actorPartnerType.replace(/_/g, " ")}</Badge>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-medium break-all" dir="ltr" data-testid={`removal-filename-${r.id}`}>
                          {r.removedFilename}
                        </div>
                      </td>
                      <td className="p-3 text-muted-foreground whitespace-nowrap" data-testid={`removal-time-${r.id}`}>
                        {new Date(r.removedAt).toLocaleString()}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {r.actorId && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setProfilePartnerId(r.actorId!)}
                            data-testid={`btn-view-profile-${r.id}`}
                          >
                            {isRtl ? "عرض الملف الشخصي" : "View profile"}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "all" && (() => {
        const isApprovedPartner = (u: { partnerType?: string | null; verificationStatus?: string | null }) =>
          !!u.partnerType && u.verificationStatus === "approved";
        const docCount = (u: { verificationDocuments?: Array<unknown> | null }) =>
          Array.isArray(u.verificationDocuments) ? u.verificationDocuments.length : 0;
        const lowDocsCount =
          users?.filter((u) => isApprovedPartner(u) && docCount(u) <= 1).length ?? 0;
        const visibleUsers = lowDocsOnly
          ? users?.filter((u) => isApprovedPartner(u) && docCount(u) <= 1)
          : users;
        return (
        <>
          <div className="mb-3 flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-muted-foreground">
              {isRtl
                ? "يظهر عدد مستندات التحقّق للشركاء المعتمَدين فقط. الشركاء بدون مستندات مُعلَّمون بشارة تحذيرية."
                : "Verification document counts are shown for approved partners only. Partners with no documents on file are flagged with a warning."}
            </p>
            <label className="flex items-center gap-2 text-sm cursor-pointer select-none" data-testid="filter-low-docs">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={lowDocsOnly}
                onChange={(e) => setLowDocsOnly(e.target.checked)}
                data-testid="filter-low-docs-checkbox"
              />
              <span>
                {isRtl
                  ? `إظهار الشركاء المعتمَدين بـ ≤ 1 مستند فقط (${lowDocsCount})`
                  : `Show only approved partners with ≤ 1 doc (${lowDocsCount})`}
              </span>
            </label>
          </div>
          <div className="bg-card border rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="text-start p-3">{isRtl ? "الاسم" : "Name"}</th>
                  <th className="text-start p-3">{isRtl ? "البريد" : "Email"}</th>
                  <th className="text-start p-3">{isRtl ? "الدور" : "Role"}</th>
                  <th className="text-start p-3">{isRtl ? "الحالة" : "Status"}</th>
                  <th className="text-start p-3">{isRtl ? "المستندات" : "Documents"}</th>
                  <th className="text-start p-3">{isRtl ? "آخر دخول" : "Last login"}</th>
                  <th className="text-start p-3">{isRtl ? "إجراءات" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {isLoading && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">...</td></tr>}
                {!isLoading && visibleUsers && visibleUsers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-muted-foreground" data-testid="users-empty">
                      {lowDocsOnly
                        ? isRtl
                          ? "لا يوجد شركاء معتمَدون يفتقرون إلى المستندات."
                          : "No approved partners are short on documents."
                        : isRtl
                          ? "لا يوجد مستخدمون."
                          : "No users."}
                    </td>
                  </tr>
                )}
                {visibleUsers?.map((u) => {
                  const approvedPartner = isApprovedPartner(u);
                  const count = docCount(u);
                  const showDocs = approvedPartner && count > 0 && expandedUserDocs.has(u.id);
                  const docs = (u.verificationDocuments ?? []) as Array<{
                    url: string;
                    filename: string;
                    contentType?: string | null;
                    size?: number | null;
                  }>;
                  return (
                  <React.Fragment key={u.id}>
                  <tr className="border-b last:border-0" data-testid={`user-row-${u.id}`}>
                    <td className="p-3 font-medium">{u.name}</td>
                    <td className="p-3" dir="ltr">{u.email}</td>
                    <td className="p-3">
                      {canManage ? (
                        <Select value={u.role} onValueChange={(v) => changeRole(u.id, v)}>
                          <SelectTrigger className="h-8 w-44"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {ROLES.map((r) => (<SelectItem key={r} value={r}>{ROLE_LABELS[r]![isRtl ? "ar" : "en"]}</SelectItem>))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span>{ROLE_LABELS[u.role]?.[isRtl ? "ar" : "en"] ?? u.role}</span>
                      )}
                    </td>
                    <td className="p-3">
                      {u.isActive ? <Badge variant="secondary">{isRtl ? "نشط" : "Active"}</Badge> : <Badge variant="destructive">{isRtl ? "معطّل" : "Disabled"}</Badge>}
                      {u.mustChangePassword && <Badge variant="outline" className="ms-1">{isRtl ? "تغيير مطلوب" : "Pwd reset"}</Badge>}
                    </td>
                    <td className="p-3" data-testid={`docs-cell-${u.id}`}>
                      {approvedPartner ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          {count === 0 ? (
                            <Badge
                              variant="destructive"
                              data-testid={`docs-badge-${u.id}`}
                              title={isRtl ? "لا توجد مستندات تحقّق على الملف" : "No verification documents on file"}
                            >
                              ⚠ {isRtl ? "بلا مستندات" : "No docs"}
                            </Badge>
                          ) : count === 1 ? (
                            <Badge
                              variant="outline"
                              className="border-amber-500 text-amber-700 dark:text-amber-400"
                              data-testid={`docs-badge-${u.id}`}
                              title={isRtl ? "مستند تحقّق واحد فقط على الملف" : "Only 1 verification document on file"}
                            >
                              {isRtl ? "مستند واحد" : "1 doc"}
                            </Badge>
                          ) : (
                            <Badge variant="secondary" data-testid={`docs-badge-${u.id}`}>
                              {isRtl ? `${count} مستندات` : `${count} docs`}
                            </Badge>
                          )}
                          {count > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleUserDocExpansion(u.id)}
                              className="text-xs text-primary underline"
                              data-testid={`docs-toggle-${u.id}`}
                              aria-expanded={expandedUserDocs.has(u.id)}
                            >
                              {expandedUserDocs.has(u.id)
                                ? isRtl ? "إخفاء" : "Hide"
                                : isRtl ? "عرض" : "View"}
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="p-3 text-muted-foreground">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "—"}</td>
                    <td className="p-3">
                      {canManage && (
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" onClick={() => toggleActive(u.id, u.isActive ?? true)} disabled={u.id === me?.id}>
                            {u.isActive ? (isRtl ? "تعطيل" : "Disable") : (isRtl ? "تفعيل" : "Enable")}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setResetTarget(u.id)}>{isRtl ? "إعادة تعيين" : "Reset pwd"}</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                  {showDocs && (
                    <tr
                      className="border-b last:border-0 bg-muted/20"
                      data-testid={`user-docs-row-${u.id}`}
                    >
                      <td colSpan={7} className="p-3">
                        <div className="text-xs font-medium text-muted-foreground mb-1.5">
                          {isRtl ? "مستندات التحقّق" : "Verification documents"}
                        </div>
                        <ul className="space-y-2 text-sm">
                          {docs.map((d, i) => {
                            const isUpload = d.url.startsWith("/objects/");
                            const isImage = d.contentType?.startsWith("image/") ?? false;
                            const isPdf = d.contentType === "application/pdf";
                            const icon = isImage ? "🖼️" : isPdf ? "📄" : "📎";
                            const typeLabel = isImage
                              ? isRtl ? "صورة" : "Image"
                              : isPdf
                                ? "PDF"
                                : (d.contentType?.split("/")[1] ?? (isRtl ? "ملف" : "File")).toUpperCase();
                            const openSecure = async () => {
                              setActionMsg(null);
                              try {
                                const link = await getVerificationDocumentDownloadUrl(u.id, i);
                                window.open(link.url, "_blank", "noopener,noreferrer");
                              } catch (err) {
                                const apiErr = err as ApiError;
                                setActionMsg({
                                  kind: "err",
                                  text:
                                    apiErr?.data?.message ??
                                    (isRtl
                                      ? "تعذّر إنشاء رابط التنزيل."
                                      : "Could not generate download link."),
                                });
                              }
                            };
                            return (
                              <li
                                key={i}
                                className="flex items-start gap-3 p-2 rounded border bg-background"
                                data-testid={`user-doc-item-${u.id}-${i}`}
                              >
                                {isImage && !isUpload ? (
                                  <a href={d.url} target="_blank" rel="noreferrer" className="shrink-0">
                                    <img
                                      src={d.url}
                                      alt={d.filename}
                                      className="h-14 w-14 rounded object-cover border bg-background"
                                      loading="lazy"
                                      data-testid={`user-doc-thumb-${u.id}-${i}`}
                                    />
                                  </a>
                                ) : (
                                  <div
                                    className="h-14 w-14 rounded border bg-background flex items-center justify-center text-2xl shrink-0"
                                    aria-hidden="true"
                                    data-testid={`user-doc-icon-${u.id}-${i}`}
                                  >
                                    {icon}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  {isUpload ? (
                                    <button
                                      type="button"
                                      onClick={openSecure}
                                      className="text-primary underline break-all font-medium text-start"
                                      dir="ltr"
                                      data-testid={`user-doc-link-${u.id}-${i}`}
                                    >
                                      {d.filename}
                                    </button>
                                  ) : (
                                    <a
                                      href={d.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-primary underline break-all font-medium"
                                      dir="ltr"
                                      data-testid={`user-doc-link-${u.id}-${i}`}
                                    >
                                      {d.filename}
                                    </a>
                                  )}
                                  <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap gap-x-2">
                                    <span data-testid={`user-doc-type-${u.id}-${i}`}>{typeLabel}</span>
                                    <span aria-hidden="true">·</span>
                                    <span data-testid={`user-doc-size-${u.id}-${i}`}>
                                      {typeof d.size === "number" && d.size > 0
                                        ? formatBytes(d.size)
                                        : (isRtl ? "حجم غير معروف" : "size unknown")}
                                    </span>
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
        );
      })()}

      <Dialog
        open={!!profilePartnerId}
        onOpenChange={(o) => !o && setProfilePartnerId(null)}
      >
        <DialogContent
          className="max-w-2xl"
          data-testid="partner-profile-dialog"
        >
          {profilePartnerId && (
            <PartnerProfileDialogBody
              partnerId={profilePartnerId}
              partner={users?.find((u) => u.id === profilePartnerId)}
              isRtl={isRtl}
              onErr={(text) => setActionMsg({ kind: "err", text })}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!resetTarget} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isRtl ? "إعادة تعيين كلمة المرور" : "Reset password"}</DialogTitle>
            <DialogDescription>
              {isRtl ? "أنشئ كلمة مرور مؤقّتة سيُطلب تغييرها عند الدخول التالي." : "Generate a temporary password the user must change on next login."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label>{isRtl ? "كلمة المرور المؤقتة" : "Temporary password"}</Label>
            <Input aria-label={isRtl ? "كلمة المرور المؤقتة" : "Temporary password"} type="text" dir="ltr" value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              {isRtl ? "سيُجبَر المستخدم على تغييرها وستُلغى جميع جلساته الحالية." : "User will be forced to change it and all current sessions will be revoked."}
            </p>
          </div>
          <DialogFooter>
            <Button onClick={submitReset} disabled={resetMut.isPending}>{isRtl ? "تأكيد" : "Confirm"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

function PartnerProfileDialogBody({
  partnerId,
  partner,
  isRtl,
  onErr,
}: {
  partnerId: string;
  partner:
    | {
        id: string;
        name: string;
        email: string;
        organizationName?: string | null;
        partnerType?: string | null;
        verificationDocuments?: Array<{
          url: string;
          filename: string;
          contentType?: string | null;
          size?: number | null;
        }> | null;
      }
    | undefined;
  isRtl: boolean;
  onErr: (text: string) => void;
}) {
  // Pull a recent slice of audit log entries that the partner authored. The
  // /audit endpoint accepts a userId filter (matches actorId), and partner
  // verification document add/remove events are recorded with the partner
  // as the actor — so this gives us their history without needing to scan
  // the full log client-side.
  const { data: auditData, isLoading: auditLoading, isError: auditError } =
    useListAuditLogs({ userId: partnerId, limit: 100 });
  const auditRows = (auditData as any)?.rows as any[] | undefined;
  const docHistory = React.useMemo(() => {
    type Entry = {
      id: string;
      kind: "added" | "removed";
      filename: string;
      actorName: string | null;
      createdAt: string;
    };
    const out: Entry[] = [];
    for (const row of auditRows ?? []) {
      if (
        row.action !== "verification_document_added" &&
        row.action !== "verification_document_removed"
      ) {
        continue;
      }
      let filename = "";
      let url = "";
      if (row.metadata) {
        try {
          const parsed = JSON.parse(row.metadata) as {
            filename?: unknown;
            removedFilename?: unknown;
            url?: unknown;
            removed?: unknown;
          };
          if (typeof parsed.filename === "string") filename = parsed.filename;
          else if (typeof parsed.removedFilename === "string")
            filename = parsed.removedFilename;
          if (typeof parsed.url === "string") url = parsed.url;
          else if (typeof parsed.removed === "string") url = parsed.removed;
        } catch {
          // ignore malformed metadata
        }
      }
      out.push({
        id: row.id,
        kind:
          row.action === "verification_document_added" ? "added" : "removed",
        filename: filename || url || (isRtl ? "ملف غير معروف" : "unknown file"),
        actorName: row.actorName ?? null,
        createdAt: row.createdAt,
      });
    }
    return out;
  }, [auditRows, isRtl]);
  const partnerLabel =
    partner?.organizationName ?? partner?.name ?? (isRtl ? "الشريك" : "Partner");
  const currentDocs = partner?.verificationDocuments ?? [];
  return (
    <>
      <DialogHeader>
        <DialogTitle data-testid="partner-profile-title">
          {partnerLabel}
        </DialogTitle>
        <DialogDescription>
          {partner?.email && (
            <span dir="ltr" data-testid="partner-profile-email">
              {partner.email}
            </span>
          )}
          {partner?.partnerType && (
            <Badge variant="outline" className="ms-2 capitalize">
              {partner.partnerType.replace(/_/g, " ")}
            </Badge>
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-5 max-h-[70vh] overflow-y-auto">
        <section data-testid="partner-profile-current-docs">
          <h3 className="text-sm font-semibold mb-2">
            {isRtl
              ? "مستندات التحقّق الحالية"
              : "Current verification documents"}
          </h3>
          {currentDocs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {isRtl
                ? "لا توجد مستندات على الملف."
                : "No documents currently on file."}
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {currentDocs.map((d, i) => {
                const isUpload = d.url.startsWith("/objects/");
                const openSecure = async () => {
                  try {
                    const link = await getVerificationDocumentDownloadUrl(
                      partnerId,
                      i,
                    );
                    window.open(link.url, "_blank", "noopener,noreferrer");
                  } catch (err) {
                    const apiErr = err as { data?: { message?: string } };
                    onErr(
                      apiErr?.data?.message ??
                        (isRtl
                          ? "تعذّر إنشاء رابط التنزيل."
                          : "Could not generate download link."),
                    );
                  }
                };
                return (
                  <li
                    key={i}
                    className="flex items-center justify-between gap-2 p-2 rounded border bg-muted/30"
                    data-testid={`partner-profile-current-doc-${i}`}
                  >
                    {isUpload ? (
                      <button
                        type="button"
                        onClick={openSecure}
                        className="text-primary underline break-all font-medium text-start"
                        dir="ltr"
                      >
                        {d.filename}
                      </button>
                    ) : (
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline break-all font-medium"
                        dir="ltr"
                      >
                        {d.filename}
                      </a>
                    )}
                    <span className="text-xs text-muted-foreground shrink-0">
                      {typeof d.size === "number" && d.size > 0
                        ? formatBytes(d.size)
                        : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section data-testid="partner-profile-note-history">
          <h3 className="text-sm font-semibold mb-2">
            {isRtl ? "سجل ملاحظات المراجع" : "Reviewer note history"}
          </h3>
          <PartnerNoteHistory
            partnerId={partnerId}
            isRtl={isRtl}
            defaultOpen
          />
        </section>
        <section data-testid="partner-profile-history">
          <h3 className="text-sm font-semibold mb-2">
            {isRtl
              ? "سجل تغييرات المستندات الحديثة"
              : "Recent document history"}
          </h3>
          {auditLoading && (
            <p
              className="text-sm text-muted-foreground"
              data-testid="partner-profile-history-loading"
            >
              {isRtl ? "جارٍ التحميل…" : "Loading…"}
            </p>
          )}
          {auditError && (
            <p
              className="text-sm text-destructive"
              data-testid="partner-profile-history-error"
            >
              {isRtl
                ? "تعذّر تحميل السجل."
                : "Could not load history."}
            </p>
          )}
          {!auditLoading && !auditError && docHistory.length === 0 && (
            <p
              className="text-sm text-muted-foreground"
              data-testid="partner-profile-history-empty"
            >
              {isRtl
                ? "لا يوجد نشاط على المستندات لهذا الشريك."
                : "No document activity recorded for this partner."}
            </p>
          )}
          {docHistory.length > 0 && (
            <ul
              className="space-y-2 text-sm"
              data-testid="partner-profile-history-list"
            >
              {docHistory.map((e) => (
                <li
                  key={e.id}
                  className="flex items-start justify-between gap-3 p-2 rounded border bg-background"
                  data-testid={`partner-profile-history-${e.id}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge
                        variant={e.kind === "removed" ? "destructive" : "secondary"}
                        data-testid={`partner-profile-history-kind-${e.id}`}
                      >
                        {e.kind === "removed"
                          ? isRtl ? "مُزال" : "Removed"
                          : isRtl ? "مُضاف" : "Added"}
                      </Badge>
                      <span
                        className="font-medium break-all"
                        dir="ltr"
                        data-testid={`partner-profile-history-filename-${e.id}`}
                      >
                        {e.filename}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {isRtl ? "بواسطة " : "by "}
                      <span data-testid={`partner-profile-history-actor-${e.id}`}>
                        {e.actorName ?? (isRtl ? "غير معروف" : "unknown")}
                      </span>
                    </div>
                  </div>
                  <span
                    className="text-xs text-muted-foreground whitespace-nowrap"
                    data-testid={`partner-profile-history-time-${e.id}`}
                  >
                    {new Date(e.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

