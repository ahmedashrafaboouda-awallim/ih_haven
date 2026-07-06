import { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  CheckCircle2,
  XCircle,
  Star,
  StarOff,
  Trash2,
  HandHeart,
  Mail,
  Quote,
  MapPin,
  Globe2,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Status = "pending" | "approved" | "rejected";

interface AdminBridge {
  id: string;
  letterId: string;
  voiceId: string;
  noteAr: string;
  noteEn: string;
  noteLanguage: string;
  status: Status;
  rejectionReason: string;
  featured: boolean;
  createdAt: string;
  letter: {
    authorName: string;
    authorCountry: string;
    authorCity: string;
    messageAr: string;
    messageEn: string;
  };
  voice: {
    authorDisplayName: string;
    authorOrgAr: string;
    authorOrgEn: string;
    governorate: string;
    mood: string;
    bodyAr: string;
    bodyEn: string;
  };
}

export default function BridgesAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [tab, setTab] = useState<Status>("pending");
  const [items, setItems] = useState<AdminBridge[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectFor, setRejectFor] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const token = () => localStorage.getItem("rahma_token");

  const fetchAll = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/bridges/admin/queue?status=${tab}&limit=120`, {
        headers: { Authorization: `Bearer ${token()}` },
      });
      const j = await r.json();
      if (j?.ok) setItems(j.items);
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, [tab]);

  const action = async (
    id: string,
    path: string,
    body?: Record<string, unknown>,
    method: "POST" | "DELETE" = "POST",
  ) => {
    setBusyId(id);
    try {
      const r = await fetch(`${API_BASE}/bridges/admin/${id}${path}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const j = await r.json();
      if (!r.ok || !j?.ok) {
        toast({
          variant: "destructive",
          title: isRtl ? (j?.error_ar ?? "فَشَلَت العَمَليّة") : (j?.error ?? "Action failed"),
        });
      } else {
        toast({ title: isRtl ? "تَمّ" : "Done" });
        fetchAll();
      }
    } catch {
      toast({ variant: "destructive", title: isRtl ? "خَطأ في الشَبَكة" : "Network error" });
    } finally {
      setBusyId(null);
    }
  };

  const submitReject = async () => {
    if (!rejectFor || reason.trim().length < 3) return;
    await action(rejectFor, "/reject", { reason: reason.trim() });
    setRejectFor(null);
    setReason("");
  };

  return (
    <DashboardLayout>
      <div className="space-y-5" dir={isRtl ? "rtl" : "ltr"}>
        <header className="flex items-center justify-between flex-wrap gap-2">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <HandHeart className="h-6 w-6 text-rose-600" />
            {isRtl ? "مُراجَعة جُسور التَضامُن" : "Solidarity Bridges Review"}
          </h1>
        </header>

        <div className="flex gap-1 border-b border-border">
          {(["pending", "approved", "rejected"] as Status[]).map((s) => (
            <button
              key={s}
              onClick={() => setTab(s)}
              className={`px-4 py-2 text-sm border-b-2 -mb-px ${
                tab === s
                  ? "border-rose-600 text-rose-700 dark:text-rose-300 font-semibold"
                  : "border-transparent text-muted-foreground"
              }`}
              data-testid={`tab-${s}`}
            >
              {s === "pending"
                ? isRtl ? "قَيد المُراجَعة" : "Pending"
                : s === "approved"
                  ? isRtl ? "مُعتَمَدة" : "Approved"
                  : isRtl ? "مَرفوضة" : "Rejected"}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <Card className="p-10 text-center text-sm text-muted-foreground">
            {isRtl ? "لا تُوجَد جُسور في هذه الفِئة." : "No bridges in this status."}
          </Card>
        ) : (
          <div className="space-y-3">
            {items.map((b) => (
              <Card key={b.id} className="overflow-hidden" data-testid={`bridge-${b.id}`}>
                <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border/40">
                  <div className="p-4 bg-rose-50/40 dark:bg-rose-950/15">
                    <div className="text-[10px] font-medium text-rose-700 dark:text-rose-300 uppercase mb-1.5 flex items-center gap-1">
                      <Mail className="h-3 w-3" /> {isRtl ? "رِسالة" : "Letter"}
                    </div>
                    <div className="text-xs text-muted-foreground mb-1.5">
                      <Globe2 className="inline h-3 w-3 me-1" />
                      {b.letter.authorName || (isRtl ? "مَجهول" : "Anonymous")} · {b.letter.authorCountry}
                      {b.letter.authorCity && ` · ${b.letter.authorCity}`}
                    </div>
                    {b.letter.messageAr && (
                      <p dir="rtl" className="text-sm whitespace-pre-wrap mb-1">
                        {b.letter.messageAr}
                      </p>
                    )}
                    {b.letter.messageEn && (
                      <p dir="ltr" className="text-sm whitespace-pre-wrap text-muted-foreground">
                        {b.letter.messageEn}
                      </p>
                    )}
                  </div>
                  <div className="p-4 bg-emerald-50/40 dark:bg-emerald-950/15">
                    <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 uppercase mb-1.5 flex items-center gap-1">
                      <Quote className="h-3 w-3" /> {isRtl ? "صَوت مِن غَزّة" : "Voice from Gaza"}
                    </div>
                    <div className="text-xs text-muted-foreground mb-1.5 flex items-center gap-1.5 flex-wrap">
                      <span>{b.voice.authorDisplayName} — {isRtl ? b.voice.authorOrgAr : b.voice.authorOrgEn}</span>
                      <Badge variant="outline" className="text-[9px]">
                        <MapPin className="h-2.5 w-2.5 me-0.5" />
                        {b.voice.governorate}
                      </Badge>
                      <Badge variant="outline" className="text-[9px]">
                        {b.voice.mood}
                      </Badge>
                    </div>
                    {b.voice.bodyAr && (
                      <p dir="rtl" className="text-sm whitespace-pre-wrap mb-1">
                        {b.voice.bodyAr}
                      </p>
                    )}
                    {b.voice.bodyEn && (
                      <p dir="ltr" className="text-sm whitespace-pre-wrap text-muted-foreground">
                        {b.voice.bodyEn}
                      </p>
                    )}
                  </div>
                </div>
                {(b.noteAr || b.noteEn) && (
                  <div className="px-4 py-2 bg-amber-50/50 dark:bg-amber-950/20 border-t border-amber-100 dark:border-amber-900/40">
                    <div className="text-[10px] font-medium text-amber-800 dark:text-amber-200 uppercase mb-1">
                      {isRtl ? "تَأَمُّل بانٍ الجِسر" : "Builder's reflection"}
                    </div>
                    {b.noteAr && <p dir="rtl" className="text-xs italic">"{b.noteAr}"</p>}
                    {b.noteEn && <p dir="ltr" className="text-xs italic text-muted-foreground">"{b.noteEn}"</p>}
                  </div>
                )}
                {b.rejectionReason && (
                  <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/30 border-t border-rose-100 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-200">
                    {isRtl ? "سَبَب الرَفض: " : "Rejection: "}{b.rejectionReason}
                  </div>
                )}
                <div className="px-4 py-3 border-t border-border/40 flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] text-muted-foreground tabular-nums">
                    {new Date(b.createdAt).toLocaleString(isRtl ? "ar-EG" : "en-GB")}
                  </span>
                  {b.featured && (
                    <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[10px]">
                      <Star className="h-2.5 w-2.5 me-0.5 fill-amber-600" />
                      {isRtl ? "مُمَيَّز" : "Featured"}
                    </Badge>
                  )}
                  <div className="ms-auto flex gap-1.5 flex-wrap">
                    {b.status === "pending" && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => action(b.id, "/approve")}
                          disabled={busyId === b.id}
                          className="bg-emerald-600 hover:bg-emerald-700 gap-1 h-8"
                          data-testid={`approve-${b.id}`}
                        >
                          {busyId === b.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                          {isRtl ? "اِعتِماد" : "Approve"}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => { setRejectFor(b.id); setReason(""); }}
                          className="gap-1 h-8"
                          data-testid={`reject-${b.id}`}
                        >
                          <XCircle className="h-3 w-3" />
                          {isRtl ? "رَفض" : "Reject"}
                        </Button>
                      </>
                    )}
                    {b.status === "approved" && (
                      <>
                        {b.featured ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => action(b.id, "/unfeature")}
                            disabled={busyId === b.id}
                            className="gap-1 h-8"
                            data-testid={`unfeature-${b.id}`}
                          >
                            <StarOff className="h-3 w-3" />
                            {isRtl ? "إلغاء التَمييز" : "Unfeature"}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => action(b.id, "/feature")}
                            disabled={busyId === b.id}
                            className="bg-amber-500 hover:bg-amber-600 text-white gap-1 h-8"
                            data-testid={`feature-${b.id}`}
                          >
                            <Star className="h-3 w-3" />
                            {isRtl ? "تَمييز" : "Feature"}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => { setRejectFor(b.id); setReason(""); }}
                          className="gap-1 h-8"
                          data-testid={`reject-${b.id}`}
                        >
                          <XCircle className="h-3 w-3" />
                          {isRtl ? "رَفض" : "Reject"}
                        </Button>
                      </>
                    )}
                    {b.status === "rejected" && (
                      <Button
                        size="sm"
                        onClick={() => action(b.id, "/approve")}
                        disabled={busyId === b.id}
                        className="bg-emerald-600 hover:bg-emerald-700 gap-1 h-8"
                        data-testid={`approve-${b.id}`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {isRtl ? "اِعتِماد" : "Approve"}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => { if (confirm(isRtl ? "حَذف نِهائيّ؟" : "Delete?")) action(b.id, "", undefined, "DELETE"); }}
                      disabled={busyId === b.id}
                      className="text-muted-foreground hover:text-destructive h-8 px-2"
                      data-testid={`delete-${b.id}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        <Dialog open={rejectFor !== null} onOpenChange={(o) => !o && setRejectFor(null)}>
          <DialogContent dir={isRtl ? "rtl" : "ltr"}>
            <DialogHeader>
              <DialogTitle>{isRtl ? "سَبَب الرَفض" : "Rejection reason"}</DialogTitle>
            </DialogHeader>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={isRtl ? "اِشرَح سَبَب الرَفض (٣ أَحرُف على الأَقَلّ)" : "Explain rejection reason (≥3 chars)"}
              rows={4}
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setRejectFor(null)}>
                {isRtl ? "إلغاء" : "Cancel"}
              </Button>
              <Button
                onClick={submitReject}
                disabled={reason.trim().length < 3}
                variant="destructive"
              >
                {isRtl ? "رَفض" : "Reject"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
