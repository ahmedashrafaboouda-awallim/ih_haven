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
  Star,
  StarOff,
  Quote,
  MapPin,
  Eye,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Status = "pending" | "approved" | "rejected";
type Mood = "hope" | "grief" | "urgency" | "gratitude" | "prayer";
type Governorate =
  | "north_gaza"
  | "gaza_city"
  | "deir_al_balah"
  | "khan_younis"
  | "rafah";

interface AdminVoice {
  id: string;
  authorResponderId: string | null;
  authorDisplayName: string;
  authorOrgAr: string;
  authorOrgEn: string;
  governorate: Governorate;
  mood: Mood;
  language: "ar" | "en" | "both";
  bodyAr: string;
  bodyEn: string;
  status: Status;
  rejectionReason: string;
  viewCount: number;
  featured: boolean;
  moderatedAt: string | null;
  createdAt: string;
}

const TABS: { value: Status; labelAr: string; labelEn: string }[] = [
  { value: "pending", labelAr: "قَيد المُراجَعة", labelEn: "Pending" },
  { value: "approved", labelAr: "مُعتَمَدة", labelEn: "Approved" },
  { value: "rejected", labelAr: "مَرفوضة", labelEn: "Rejected" },
];

const MOOD_LABEL_AR: Record<Mood, string> = {
  hope: "أَمَل",
  grief: "حُزن",
  urgency: "نِداء عاجِل",
  gratitude: "اِمتِنان",
  prayer: "دُعاء",
};
const MOOD_LABEL_EN: Record<Mood, string> = {
  hope: "Hope",
  grief: "Grief",
  urgency: "Urgent",
  gratitude: "Gratitude",
  prayer: "Prayer",
};

const GOV_LABEL_AR: Record<Governorate, string> = {
  north_gaza: "شَمال غَزّة",
  gaza_city: "مَدينة غَزّة",
  deir_al_balah: "دير البَلَح",
  khan_younis: "خانيونس",
  rafah: "رَفَح",
};
const GOV_LABEL_EN: Record<Governorate, string> = {
  north_gaza: "North Gaza",
  gaza_city: "Gaza City",
  deir_al_balah: "Deir al-Balah",
  khan_younis: "Khan Younis",
  rafah: "Rafah",
};

export default function VoicesAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const { data: me } = useGetMe();
  const canDelete = me?.role === "super_admin";
  const [activeTab, setActiveTab] = useState<Status>("pending");
  const [items, setItems] = useState<AdminVoice[]>([]);
  const [counts, setCounts] = useState<Record<Status, number>>({
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectFor, setRejectFor] = useState<AdminVoice | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const token = () => localStorage.getItem("rahma_token");

  const fetchAll = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/voices/admin/queue?status=${activeTab}`, {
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
    action: "approve" | "unapprove" | "feature" | "unfeature",
  ) => {
    setBusyId(id);
    try {
      const r = await fetch(`${API_BASE}/voices/admin/${id}/${action}`, {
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
        toast({ title: isRtl ? "تَمّ" : "Done" });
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
      const r = await fetch(`${API_BASE}/voices/admin/${rejectFor.id}/reject`, {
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
      const r = await fetch(`${API_BASE}/voices/admin/${id}`, {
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
            <Quote className="h-6 w-6 text-emerald-700" />
            {isRtl ? "أَصوات مِن غَزّة — مُراجَعة" : "Voices from Gaza — Moderation"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isRtl
              ? "اعتَمِد شَهادات الشُّركاء داخل غَزّة قَبل ظُهورها لِلجُمهور. يُمكن أَيضًا تَمييز ثَلاثة أَصوات لِليَوم."
              : "Approve partner-responder testimonies from inside Gaza before they go public. You can also feature up to three voices for the day."}
          </p>
        </header>

        <div className="flex flex-wrap gap-2 border-b border-border/60 pb-2">
          {TABS.map((tab) => (
            <Button
              key={tab.value}
              variant={activeTab === tab.value ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveTab(tab.value)}
              className="gap-2"
              data-testid={`voices-tab-${tab.value}`}
            >
              {isRtl ? tab.labelAr : tab.labelEn}
              <Badge variant="secondary" className="ms-1 tabular-nums">
                {counts[tab.value] ?? 0}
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
            {isRtl ? "لا تُوجد أَصوات في هَذه الحالة." : "No voices in this state."}
          </Card>
        ) : (
          <div className="space-y-4">
            {items.map((v) => (
              <Card key={v.id} className="p-5" data-testid={`admin-voice-${v.id}`}>
                <div className="flex items-start justify-between gap-4 mb-3 flex-wrap">
                  <div>
                    <div className="font-semibold flex items-center gap-2">
                      {v.authorDisplayName}
                      {v.featured && (
                        <Badge className="bg-amber-100 text-amber-900 border-amber-300">
                          <Star className="h-3 w-3 me-1 fill-amber-600" />
                          {isRtl ? "مُمَيَّز" : "Featured"}
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {isRtl ? v.authorOrgAr : v.authorOrgEn}
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-1.5 flex-wrap">
                      <Badge variant="outline" className="text-[10px]">
                        <MapPin className="h-3 w-3 me-1" />
                        {isRtl ? GOV_LABEL_AR[v.governorate] : GOV_LABEL_EN[v.governorate]}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {isRtl ? MOOD_LABEL_AR[v.mood] : MOOD_LABEL_EN[v.mood]}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {v.language}
                      </Badge>
                      {v.viewCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" />
                          {v.viewCount}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {new Date(v.createdAt).toLocaleString(isRtl ? "ar-EG" : "en-GB")}
                  </div>
                </div>
                {v.bodyAr && (
                  <div dir="rtl" className="rounded-lg bg-muted/40 p-3 text-sm font-serif whitespace-pre-wrap mb-2">
                    {v.bodyAr}
                  </div>
                )}
                {v.bodyEn && (
                  <div dir="ltr" className="rounded-lg bg-muted/40 p-3 text-sm font-serif whitespace-pre-wrap">
                    {v.bodyEn}
                  </div>
                )}
                {v.rejectionReason && (
                  <div className="mt-2 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 dark:text-rose-300 rounded px-3 py-2">
                    {isRtl ? "سَبَب الرَفض: " : "Rejection reason: "}{v.rejectionReason}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-border/40">
                  {v.status !== "approved" && (
                    <Button
                      size="sm"
                      onClick={() => doAction(v.id, "approve")}
                      disabled={busyId === v.id}
                      className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                      data-testid={`btn-voice-approve-${v.id}`}
                    >
                      {busyId === v.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {isRtl ? "اعتِماد" : "Approve"}
                    </Button>
                  )}
                  {v.status === "approved" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => doAction(v.id, "unapprove")}
                        disabled={busyId === v.id}
                        className="gap-1.5"
                        data-testid={`btn-voice-unapprove-${v.id}`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {isRtl ? "إعادة لِلمُراجعة" : "Send back"}
                      </Button>
                      {v.featured ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => doAction(v.id, "unfeature")}
                          disabled={busyId === v.id}
                          className="gap-1.5"
                          data-testid={`btn-voice-unfeature-${v.id}`}
                        >
                          <StarOff className="h-3.5 w-3.5" />
                          {isRtl ? "إلغاء التَمييز" : "Unfeature"}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => doAction(v.id, "feature")}
                          disabled={busyId === v.id}
                          className="gap-1.5 text-amber-700 hover:text-amber-800 hover:bg-amber-50"
                          data-testid={`btn-voice-feature-${v.id}`}
                        >
                          <Star className="h-3.5 w-3.5" />
                          {isRtl ? "تَمييز" : "Feature"}
                        </Button>
                      )}
                    </>
                  )}
                  {v.status !== "rejected" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRejectFor(v);
                        setRejectReason("");
                      }}
                      disabled={busyId === v.id}
                      className="gap-1.5 text-rose-700 hover:text-rose-800 hover:bg-rose-50"
                      data-testid={`btn-voice-reject-${v.id}`}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {isRtl ? "رَفض" : "Reject"}
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => doDelete(v.id)}
                      disabled={busyId === v.id}
                      className="gap-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 ms-auto"
                      data-testid={`btn-voice-delete-${v.id}`}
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
            placeholder={isRtl ? "مَثَل: لا يُمكن التَحَقُّق" : "e.g., cannot verify"}
            data-testid="voice-input-reject-reason"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRejectFor(null)}>
              {isRtl ? "إلغاء" : "Cancel"}
            </Button>
            <Button
              variant="destructive"
              onClick={doReject}
              disabled={busyId === rejectFor?.id}
              data-testid="btn-voice-confirm-reject"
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
