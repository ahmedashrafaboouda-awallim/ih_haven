import { useEffect, useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { GOVERNORATES } from "@/components/ListingCard";
import {
  CheckCircle2,
  XCircle,
  Trash2,
  RefreshCw,
  Loader2,
  Phone,
  User,
  MapPin,
  Calendar,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type MartyrAdmin = {
  id: string;
  fullName: string;
  ageAtMartyrdom: number | null;
  gender: string;
  governorate: string;
  area: string;
  dateOfMartyrdom: string | null;
  causeBrief: string;
  submittedByName: string;
  submittedByContact: string;
  relationToSubmitter: string;
  memorialNoteAr: string;
  memorialNoteEn: string;
  verificationStatus: "pending" | "verified" | "rejected";
  verifiedById: string | null;
  verifiedAt: string | null;
  rejectionReason: string;
  createdAt: string;
  updatedAt: string;
};

type Status = "pending" | "verified" | "rejected";

function authHeaders(): HeadersInit {
  const token = localStorage.getItem("rahma_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function govLabel(value: string, isRtl: boolean): string {
  if (!isRtl) return value;
  const slug = GOVERNORATES.find((g) => g.value === value)?.slug;
  switch (slug) {
    case "north_gaza": return "شمال غزة";
    case "gaza_city": return "مدينة غزة";
    case "central_gaza": return "المنطقة الوسطى";
    case "khan_yunis": return "خان يونس";
    case "rafah": return "رفح";
    default: return value;
  }
}

function formatDate(iso: string | null, isRtl: boolean): string {
  if (!iso) return isRtl ? "—" : "—";
  try {
    return new Date(iso).toLocaleDateString(isRtl ? "ar" : "en", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

export default function MartyrsAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [tab, setTab] = useState<Status>("pending");
  const [data, setData] = useState<Record<Status, MartyrAdmin[]>>({
    pending: [],
    verified: [],
    rejected: [],
  });
  const [loading, setLoading] = useState(false);
  const [rejectFor, setRejectFor] = useState<MartyrAdmin | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [actionPending, setActionPending] = useState<string | null>(null);

  async function loadStatus(status: Status) {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/martyrs/admin/queue?status=${status}`, {
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("load");
      const j = (await r.json()) as { entries: MartyrAdmin[] };
      setData((d) => ({ ...d, [status]: j.entries }));
    } catch {
      toast({
        title: isRtl ? "تعذّر التحميل" : "Failed to load",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStatus(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function verify(id: string) {
    setActionPending(id);
    try {
      const r = await fetch(`${API_BASE}/martyrs/${id}/verify`, {
        method: "POST",
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("verify");
      toast({ title: isRtl ? "تمّ توثيق الاسم" : "Name verified" });
      await loadStatus(tab);
    } catch {
      toast({ title: isRtl ? "فشل التوثيق" : "Verification failed", variant: "destructive" });
    } finally {
      setActionPending(null);
    }
  }

  async function submitReject() {
    if (!rejectFor) return;
    if (!rejectReason.trim()) {
      toast({ title: isRtl ? "السبب مطلوب" : "Reason required", variant: "destructive" });
      return;
    }
    setActionPending(rejectFor.id);
    try {
      const r = await fetch(`${API_BASE}/martyrs/${rejectFor.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      if (!r.ok) throw new Error("reject");
      toast({ title: isRtl ? "تمّ رفض الإدخال" : "Entry rejected" });
      setRejectFor(null);
      setRejectReason("");
      await loadStatus(tab);
    } catch {
      toast({ title: isRtl ? "فشل الرفض" : "Reject failed", variant: "destructive" });
    } finally {
      setActionPending(null);
    }
  }

  async function remove(id: string) {
    if (!confirm(isRtl ? "هل أنت متأكد من حذف هذا الإدخال نهائيًا؟" : "Permanently delete this entry?")) return;
    setActionPending(id);
    try {
      const r = await fetch(`${API_BASE}/martyrs/${id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!r.ok && r.status !== 204) throw new Error("delete");
      toast({ title: isRtl ? "تمّ الحذف" : "Deleted" });
      await loadStatus(tab);
    } catch {
      toast({ title: isRtl ? "فشل الحذف" : "Delete failed", variant: "destructive" });
    } finally {
      setActionPending(null);
    }
  }

  const counts = useMemo(
    () => ({
      pending: data.pending.length,
      verified: data.verified.length,
      rejected: data.rejected.length,
    }),
    [data],
  );

  function row(m: MartyrAdmin) {
    return (
      <div key={m.id} className="border rounded-lg p-4 space-y-3 bg-card" data-testid={`martyr-admin-row-${m.id}`}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="font-display text-xl font-light leading-tight">{m.fullName}</div>
            <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
              {typeof m.ageAtMartyrdom === "number" && (
                <Badge variant="outline">{isRtl ? `${m.ageAtMartyrdom} سنة` : `Age ${m.ageAtMartyrdom}`}</Badge>
              )}
              <Badge variant="outline">
                <MapPin className="inline h-3 w-3 me-1" />
                {govLabel(m.governorate, isRtl)}
                {m.area ? ` · ${m.area}` : ""}
              </Badge>
              <Badge variant="outline">
                <Calendar className="inline h-3 w-3 me-1" />
                {formatDate(m.dateOfMartyrdom, isRtl)}
              </Badge>
              {m.causeBrief && <Badge variant="secondary">{m.causeBrief}</Badge>}
              <Badge
                variant={
                  m.verificationStatus === "verified"
                    ? "default"
                    : m.verificationStatus === "rejected"
                    ? "destructive"
                    : "secondary"
                }
              >
                {m.verificationStatus}
              </Badge>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            {m.verificationStatus !== "verified" && (
              <Button
                size="sm"
                variant="default"
                onClick={() => void verify(m.id)}
                disabled={actionPending === m.id}
                data-testid={`martyr-verify-${m.id}`}
              >
                {actionPending === m.id ? (
                  <Loader2 className="h-4 w-4 me-1 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 me-1" />
                )}
                {isRtl ? "توثيق" : "Verify"}
              </Button>
            )}
            {m.verificationStatus !== "rejected" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setRejectFor(m);
                  setRejectReason("");
                }}
                disabled={actionPending === m.id}
                data-testid={`martyr-reject-${m.id}`}
              >
                <XCircle className="h-4 w-4 me-1" />
                {isRtl ? "رفض" : "Reject"}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => void remove(m.id)}
              disabled={actionPending === m.id}
              data-testid={`martyr-delete-${m.id}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {(m.memorialNoteAr || m.memorialNoteEn) && (
          <div className="text-sm text-muted-foreground space-y-1 border-t pt-3">
            {m.memorialNoteAr && <p dir="rtl" className="italic">"{m.memorialNoteAr}"</p>}
            {m.memorialNoteEn && <p dir="ltr" className="italic">"{m.memorialNoteEn}"</p>}
          </div>
        )}

        <div className="text-xs text-muted-foreground border-t pt-3 grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="flex items-center gap-1.5">
            <User className="h-3.5 w-3.5" />
            {m.submittedByName || (isRtl ? "اسم المُرسِل غير معطى" : "Submitter name not given")}
            {m.relationToSubmitter ? ` · ${m.relationToSubmitter}` : ""}
          </div>
          <div className="flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5" />
            {m.submittedByContact ? (
              <a href={`tel:${m.submittedByContact}`} className="underline" dir="ltr">
                {m.submittedByContact}
              </a>
            ) : (
              <span>{isRtl ? "لا يوجد تواصل" : "No contact"}</span>
            )}
          </div>
          <div>
            {isRtl ? "أُرسل في " : "Submitted "}
            {formatDate(m.createdAt, isRtl)}
          </div>
        </div>

        {m.verificationStatus === "rejected" && m.rejectionReason && (
          <div className="text-xs text-destructive border-t pt-3">
            {isRtl ? "سبب الرفض: " : "Rejection reason: "}
            {m.rejectionReason}
          </div>
        )}
      </div>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold">{isRtl ? "إدارة سجلّ الشهداء" : "Martyrs Registry — Moderation"}</h1>
            <p className="text-sm text-muted-foreground">
              {isRtl
                ? "كلّ مدخَل يُراجَع بشريًا قبل الظهور على الجدار التذكاري. تعامل مع كلّ اسم باحترام."
                : "Every entry is reviewed by a human before appearing on the memorial wall. Handle each name with respect."}
            </p>
          </div>
          <Button variant="outline" onClick={() => void loadStatus(tab)} disabled={loading}>
            <RefreshCw className={`h-4 w-4 me-2 ${loading ? "animate-spin" : ""}`} />
            {isRtl ? "تحديث" : "Refresh"}
          </Button>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as Status)}>
          <TabsList>
            <TabsTrigger value="pending" data-testid="martyrs-tab-pending">
              {isRtl ? "بانتظار المراجعة" : "Pending"}
              <Badge variant="secondary" className="ms-2">{counts.pending}</Badge>
            </TabsTrigger>
            <TabsTrigger value="rejected" data-testid="martyrs-tab-rejected">
              {isRtl ? "مرفوض" : "Rejected"}
              <Badge variant="secondary" className="ms-2">{counts.rejected}</Badge>
            </TabsTrigger>
            <TabsTrigger value="verified" data-testid="martyrs-tab-verified">
              {isRtl ? "موثّق" : "Verified"}
              <Badge variant="secondary" className="ms-2">{counts.verified}</Badge>
            </TabsTrigger>
          </TabsList>

          {(["pending", "rejected", "verified"] as Status[]).map((s) => (
            <TabsContent key={s} value={s} className="space-y-3 mt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {isRtl
                      ? `${counts[s]} مُدخَل في هذه الفئة`
                      : `${counts[s]} entr${counts[s] === 1 ? "y" : "ies"} in this tab`}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {loading && data[s].length === 0 ? (
                    <div className="text-sm text-muted-foreground">
                      <Loader2 className="inline h-4 w-4 me-2 animate-spin" />
                      {isRtl ? "جارٍ التحميل…" : "Loading…"}
                    </div>
                  ) : data[s].length === 0 ? (
                    <div className="text-sm text-muted-foreground py-6 text-center">
                      {isRtl ? "لا توجد إدخالات في هذه الفئة." : "No entries in this tab."}
                    </div>
                  ) : (
                    <div className="space-y-3">{data[s].map(row)}</div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      </div>

      <Dialog open={!!rejectFor} onOpenChange={(v) => !v && setRejectFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{isRtl ? "رفض الإدخال" : "Reject entry"}</DialogTitle>
          </DialogHeader>
          {rejectFor && (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="text-muted-foreground">{isRtl ? "الاسم: " : "Name: "}</span>
                <span className="font-medium">{rejectFor.fullName}</span>
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="reject-reason">{isRtl ? "سبب الرفض" : "Reason"}</Label>
                <Textarea
                  id="reject-reason"
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder={isRtl ? "مثال: تعذّر التحقق من المصدر" : "e.g. Could not verify source"}
                  data-testid="martyrs-reject-reason"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectFor(null)} disabled={!!actionPending}>
              {isRtl ? "إلغاء" : "Cancel"}
            </Button>
            <Button variant="destructive" onClick={() => void submitReject()} disabled={!!actionPending} data-testid="martyrs-reject-confirm">
              {actionPending ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <XCircle className="h-4 w-4 me-2" />}
              {isRtl ? "رفض" : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
