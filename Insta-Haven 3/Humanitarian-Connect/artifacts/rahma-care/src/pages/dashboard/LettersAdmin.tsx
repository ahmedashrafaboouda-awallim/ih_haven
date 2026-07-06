import { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { useGetMe } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  CheckCircle2,
  XCircle,
  Trash2,
  RotateCcw,
  Megaphone,
  Languages,
  MapPin,
  Heart,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Status = "pending" | "approved" | "rejected";

interface AdminLetter {
  id: string;
  authorName: string;
  authorCountry: string;
  authorCity: string;
  language: "ar" | "en" | "both";
  messageAr: string;
  messageEn: string;
  status: Status;
  rejectionReason: string;
  echoCount: number;
  moderatedAt: string | null;
  createdAt: string;
}

const TABS: { value: Status; labelAr: string; labelEn: string; tone: string }[] = [
  { value: "pending", labelAr: "قَيد المُراجَعة", labelEn: "Pending", tone: "amber" },
  { value: "approved", labelAr: "مُعتَمَدة", labelEn: "Approved", tone: "emerald" },
  { value: "rejected", labelAr: "مَرفوضة", labelEn: "Rejected", tone: "rose" },
];

export default function LettersAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const { data: me } = useGetMe();
  const canDelete = me?.role === "super_admin";
  const [activeTab, setActiveTab] = useState<Status>("pending");
  const [items, setItems] = useState<AdminLetter[]>([]);
  const [counts, setCounts] = useState<Record<Status, number>>({
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectFor, setRejectFor] = useState<AdminLetter | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const token = () => localStorage.getItem("rahma_token");

  const fetchAll = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/letters/admin/queue?status=${activeTab}`, {
        headers: { Authorization: `Bearer ${token()}` },
      });
      const j = await r.json();
      if (j?.ok) {
        setItems(j.items);
        setCounts(j.counts);
      }
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const doAction = async (
    id: string,
    action: "approve" | "unapprove",
  ) => {
    setBusyId(id);
    try {
      const r = await fetch(`${API_BASE}/letters/admin/${id}/${action}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token()}` },
      });
      const j = await r.json();
      if (!r.ok || !j?.ok) {
        toast({
          variant: "destructive",
          title: isRtl ? (j?.error_ar ?? "فشلت العمليّة") : (j?.error ?? "Action failed"),
        });
      } else {
        toast({
          title: isRtl ? "تَمّ" : "Done",
        });
        fetchAll();
      }
    } catch {
      toast({ variant: "destructive", title: isRtl ? "خطأ في الشبكة" : "Network error" });
    } finally {
      setBusyId(null);
    }
  };

  const doReject = async () => {
    if (!rejectFor) return;
    if (rejectReason.trim().length < 3) {
      toast({
        variant: "destructive",
        title: isRtl ? "السَبَب قَصيرٌ جدًّا" : "Reason too short",
      });
      return;
    }
    setBusyId(rejectFor.id);
    try {
      const r = await fetch(`${API_BASE}/letters/admin/${rejectFor.id}/reject`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      const j = await r.json();
      if (!r.ok || !j?.ok) {
        toast({
          variant: "destructive",
          title: isRtl ? (j?.error_ar ?? "فَشَل الرَفض") : (j?.error ?? "Reject failed"),
        });
      } else {
        toast({ title: isRtl ? "تَمّ الرَفض" : "Rejected" });
        setRejectFor(null);
        setRejectReason("");
        fetchAll();
      }
    } finally {
      setBusyId(null);
    }
  };

  const doDelete = async (id: string) => {
    if (!confirm(isRtl ? "حَذفٌ نِهائيّ — مُتأكِّد؟" : "Permanent delete — sure?")) return;
    setBusyId(id);
    try {
      const r = await fetch(`${API_BASE}/letters/admin/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token()}` },
      });
      const j = await r.json();
      if (!r.ok || !j?.ok) {
        toast({
          variant: "destructive",
          title: isRtl ? (j?.error_ar ?? "فَشَل الحَذف") : (j?.error ?? "Delete failed"),
        });
      } else {
        toast({ title: isRtl ? "حُذِفَت" : "Deleted" });
        fetchAll();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6" dir={isRtl ? "rtl" : "ltr"}>
        <header>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Megaphone className="h-6 w-6 text-rose-600" />
            {isRtl ? "رَسائل إلى غَزّة — مُراجَعة" : "Letters to Gaza — Moderation"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isRtl
              ? "اعتَمِد الرَسائل قَبل ظُهورها على الجِدار العامّ."
              : "Approve letters before they appear on the public wall."}
          </p>
        </header>

        <div className="flex flex-wrap gap-2 border-b border-border/60 pb-2">
          {TABS.map((t) => (
            <Button
              key={t.value}
              variant={activeTab === t.value ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveTab(t.value)}
              className="gap-2"
              data-testid={`tab-${t.value}`}
            >
              {isRtl ? t.labelAr : t.labelEn}
              <Badge variant="secondary" className="ms-1 tabular-nums">
                {counts[t.value] ?? 0}
              </Badge>
            </Button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <Card className="p-10 text-center text-sm text-muted-foreground">
            {isRtl ? "لا تُوجد رَسائل في هَذه الحالة." : "No letters in this state."}
          </Card>
        ) : (
          <div className="space-y-4">
            {items.map((l) => (
              <Card key={l.id} className="p-5" data-testid={`admin-letter-${l.id}`}>
                <div className="flex items-start justify-between gap-4 mb-3 flex-wrap">
                  <div>
                    <div className="font-semibold">
                      {l.authorName || (isRtl ? "مَجهول" : "Anonymous")}
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                      <MapPin className="h-3 w-3" />
                      {l.authorCity ? `${l.authorCity}, ` : ""}{l.authorCountry || "—"}
                      <span>•</span>
                      <Languages className="h-3 w-3" />
                      {l.language}
                      {l.echoCount > 0 && (
                        <>
                          <span>•</span>
                          <Heart className="h-3 w-3 text-rose-500" />
                          <span className="tabular-nums">{l.echoCount}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {new Date(l.createdAt).toLocaleString(isRtl ? "ar-EG" : "en-GB")}
                  </div>
                </div>
                {l.messageAr && (
                  <div dir="rtl" className="rounded-lg bg-muted/40 p-3 text-sm font-serif whitespace-pre-wrap mb-2">
                    {l.messageAr}
                  </div>
                )}
                {l.messageEn && (
                  <div dir="ltr" className="rounded-lg bg-muted/40 p-3 text-sm font-serif whitespace-pre-wrap">
                    {l.messageEn}
                  </div>
                )}
                {l.rejectionReason && (
                  <div className="mt-2 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 dark:text-rose-300 rounded px-3 py-2">
                    {isRtl ? "سَبَب الرَفض: " : "Rejection reason: "}{l.rejectionReason}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-border/40">
                  {l.status !== "approved" && (
                    <Button
                      size="sm"
                      onClick={() => doAction(l.id, "approve")}
                      disabled={busyId === l.id}
                      className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                      data-testid={`btn-approve-${l.id}`}
                    >
                      {busyId === l.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {isRtl ? "اعتِماد" : "Approve"}
                    </Button>
                  )}
                  {l.status === "approved" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => doAction(l.id, "unapprove")}
                      disabled={busyId === l.id}
                      className="gap-1.5"
                      data-testid={`btn-unapprove-${l.id}`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {isRtl ? "إعادة لِلمُراجعة" : "Send back"}
                    </Button>
                  )}
                  {l.status !== "rejected" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRejectFor(l);
                        setRejectReason("");
                      }}
                      disabled={busyId === l.id}
                      className="gap-1.5 text-rose-700 hover:text-rose-800 hover:bg-rose-50"
                      data-testid={`btn-reject-${l.id}`}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {isRtl ? "رَفض" : "Reject"}
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => doDelete(l.id)}
                      disabled={busyId === l.id}
                      className="gap-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 ms-auto"
                      data-testid={`btn-delete-${l.id}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {isRtl ? "حَذف" : "Delete"}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!rejectFor} onOpenChange={(o) => !o && setRejectFor(null)}>
        <DialogContent dir={isRtl ? "rtl" : "ltr"}>
          <DialogHeader>
            <DialogTitle>{isRtl ? "سَبَب الرَفض" : "Rejection reason"}</DialogTitle>
            <DialogDescription>
              {isRtl
                ? "سَيُسَجَّل في سِجِلّ التَدقيق ولَن يُعرَض للجُمهور."
                : "This will be logged for audit; it is not shown publicly."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={4}
            placeholder={isRtl ? "مَثَل: لُغَة مُسيئة" : "e.g., abusive language"}
            data-testid="input-reject-reason"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRejectFor(null)}>
              {isRtl ? "إلغاء" : "Cancel"}
            </Button>
            <Button
              variant="destructive"
              onClick={doReject}
              disabled={busyId === rejectFor?.id}
              data-testid="btn-confirm-reject"
            >
              {busyId === rejectFor?.id && <Loader2 className="h-4 w-4 animate-spin me-2" />}
              {isRtl ? "تأكيد الرَفض" : "Confirm reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
