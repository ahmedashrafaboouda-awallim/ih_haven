import { useEffect, useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { GOVERNORATES } from "@/components/ListingCard";
import {
  CheckCircle2,
  Trash2,
  RefreshCw,
  Loader2,
  MapPin,
  Phone,
  User,
  Flame,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Need = {
  id: string;
  familyName: string;
  requesterName: string | null;
  requesterContact: string | null;
  requesterContactVisible: boolean;
  governorate: string;
  area: string;
  needCategoryKey: string;
  needTitleAr: string;
  needDescriptionAr: string;
  needDescriptionEn: string;
  urgencyLevel: string;
  childrenAffected: number;
  elderlyAffected: number;
  status: "open" | "claimed" | "fulfilled" | "closed";
  claimedByName: string | null;
  claimedByContact: string | null;
  claimedAt: string | null;
  trackingCode: string;
  createdAt: string;
};

type Status = "open" | "claimed" | "fulfilled" | "closed";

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

const URGENCY_LABEL: Record<string, { ar: string; en: string; tone: string }> = {
  life_critical: { ar: "خطر على الحياة", en: "Life-critical", tone: "bg-rose-500 text-white" },
  urgent: { ar: "عاجل", en: "Urgent", tone: "bg-amber-500 text-white" },
  important: { ar: "مهم", en: "Important", tone: "bg-sky-500 text-white" },
  routine: { ar: "اعتيادي", en: "Routine", tone: "bg-slate-400 text-white" },
};

export default function PersonalNeedsAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [tab, setTab] = useState<Status>("open");
  const [data, setData] = useState<Record<Status, Need[]>>({
    open: [], claimed: [], fulfilled: [], closed: [],
  });
  const [loading, setLoading] = useState(false);
  const [actionPending, setActionPending] = useState<string | null>(null);

  async function loadStatus(status: Status) {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/personal-needs/admin/queue?status=${status}`, {
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("load");
      const j = (await r.json()) as { entries: Need[] };
      setData((d) => ({ ...d, [status]: j.entries }));
    } catch {
      toast({ title: isRtl ? "تعذّر التحميل" : "Failed to load", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStatus(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function setStatus(id: string, status: Status, msg: { ar: string; en: string }) {
    setActionPending(id);
    try {
      const r = await fetch(`${API_BASE}/personal-needs/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ status, note: "" }),
      });
      if (!r.ok) throw new Error("status");
      toast({ title: isRtl ? msg.ar : msg.en });
      await loadStatus(tab);
    } catch {
      toast({ title: isRtl ? "فشل" : "Failed", variant: "destructive" });
    } finally {
      setActionPending(null);
    }
  }

  async function remove(id: string) {
    if (!confirm(isRtl ? "حذف هذا الاحتياج نهائيًا؟" : "Permanently delete this need?")) return;
    setActionPending(id);
    try {
      const r = await fetch(`${API_BASE}/personal-needs/${id}`, { method: "DELETE", headers: authHeaders() });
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
    () => ({ open: data.open.length, claimed: data.claimed.length, fulfilled: data.fulfilled.length, closed: data.closed.length }),
    [data],
  );

  function row(n: Need) {
    const u = URGENCY_LABEL[n.urgencyLevel] ?? URGENCY_LABEL.routine;
    return (
      <div key={n.id} className="border rounded-lg p-4 space-y-3 bg-card" data-testid={`need-admin-row-${n.id}`}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="font-medium text-base">{n.needTitleAr}</div>
            <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
              <Badge className={u.tone}>
                {n.urgencyLevel === "life_critical" && <Flame className="h-3 w-3 me-1" />}
                {isRtl ? u.ar : u.en}
              </Badge>
              <Badge variant="outline">{n.needCategoryKey}</Badge>
              <Badge variant="outline">
                <MapPin className="inline h-3 w-3 me-1" />
                {govLabel(n.governorate, isRtl)}{n.area ? ` · ${n.area}` : ""}
              </Badge>
              <Badge variant="secondary">{n.status}</Badge>
              <Badge variant="outline" dir="ltr">{n.trackingCode}</Badge>
            </div>
            {n.needDescriptionAr && (
              <p dir="rtl" className="mt-2 text-sm text-muted-foreground italic">"{n.needDescriptionAr}"</p>
            )}
            {n.needDescriptionEn && (
              <p dir="ltr" className="mt-1 text-sm text-muted-foreground italic">"{n.needDescriptionEn}"</p>
            )}
            <div className="mt-2 text-xs text-muted-foreground grid grid-cols-1 md:grid-cols-2 gap-1">
              <div className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5" />
                {n.requesterName || (isRtl ? "اسم غير محدد" : "Unnamed requester")}
                {n.familyName ? ` · ${n.familyName}` : ""}
              </div>
              <div className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {n.requesterContact ? (
                  <a href={`tel:${n.requesterContact}`} className="underline" dir="ltr">{n.requesterContact}</a>
                ) : (
                  <span>{isRtl ? "لا تواصل" : "No contact"}</span>
                )}
              </div>
              <div>{isRtl ? "أطفال متأثّرون: " : "Children: "}{n.childrenAffected}</div>
              <div>{isRtl ? "مسنّون متأثّرون: " : "Elderly: "}{n.elderlyAffected}</div>
            </div>
            {n.claimedByName && (
              <div className="mt-2 p-2 rounded bg-muted/40 text-xs">
                {isRtl ? "تعهّد به: " : "Claimed by: "}<strong>{n.claimedByName}</strong>
                {n.claimedByContact && (
                  <> · <a href={`tel:${n.claimedByContact}`} className="underline" dir="ltr">{n.claimedByContact}</a></>
                )}
              </div>
            )}
          </div>
          <div className="flex gap-2 shrink-0 flex-wrap">
            {n.status === "claimed" && (
              <Button size="sm" onClick={() => void setStatus(n.id, "fulfilled", { ar: "تمّت التلبية", en: "Marked fulfilled" })} disabled={actionPending === n.id}>
                <CheckCircle2 className="h-4 w-4 me-1" />
                {isRtl ? "تمّت التلبية" : "Fulfilled"}
              </Button>
            )}
            {n.status === "open" && (
              <Button size="sm" variant="outline" onClick={() => void setStatus(n.id, "closed", { ar: "تمّ الإغلاق", en: "Closed" })} disabled={actionPending === n.id}>
                {isRtl ? "إغلاق" : "Close"}
              </Button>
            )}
            {(n.status === "fulfilled" || n.status === "closed") && (
              <Button size="sm" variant="outline" onClick={() => void setStatus(n.id, "open", { ar: "تمّت إعادة الفتح", en: "Reopened" })} disabled={actionPending === n.id}>
                {isRtl ? "إعادة فتح" : "Reopen"}
              </Button>
            )}
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void remove(n.id)} disabled={actionPending === n.id}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold">{isRtl ? "إدارة احتياجات العائلات" : "Personal Needs — Moderation"}</h1>
            <p className="text-sm text-muted-foreground">
              {isRtl
                ? "راجع الاحتياجات، تتبّع المتعهّدين، وأغلق ما تمّ تلبيته."
                : "Review needs, track claimers, and close fulfilled requests."}
            </p>
          </div>
          <Button variant="outline" onClick={() => void loadStatus(tab)} disabled={loading}>
            <RefreshCw className={`h-4 w-4 me-2 ${loading ? "animate-spin" : ""}`} />
            {isRtl ? "تحديث" : "Refresh"}
          </Button>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as Status)}>
          <TabsList>
            <TabsTrigger value="open">{isRtl ? "مفتوح" : "Open"} <Badge variant="secondary" className="ms-2">{counts.open}</Badge></TabsTrigger>
            <TabsTrigger value="claimed">{isRtl ? "تمّ التعهّد" : "Claimed"} <Badge variant="secondary" className="ms-2">{counts.claimed}</Badge></TabsTrigger>
            <TabsTrigger value="fulfilled">{isRtl ? "تمّت التلبية" : "Fulfilled"} <Badge variant="secondary" className="ms-2">{counts.fulfilled}</Badge></TabsTrigger>
            <TabsTrigger value="closed">{isRtl ? "مغلق" : "Closed"} <Badge variant="secondary" className="ms-2">{counts.closed}</Badge></TabsTrigger>
          </TabsList>
          {(["open", "claimed", "fulfilled", "closed"] as Status[]).map((s) => (
            <TabsContent key={s} value={s} className="mt-4">
              <Card>
                <CardHeader><CardTitle className="text-base">{counts[s]} {isRtl ? "في هذه الفئة" : "in this tab"}</CardTitle></CardHeader>
                <CardContent>
                  {loading && data[s].length === 0 ? (
                    <div className="text-sm text-muted-foreground"><Loader2 className="inline h-4 w-4 me-2 animate-spin" />{isRtl ? "جارٍ التحميل…" : "Loading…"}</div>
                  ) : data[s].length === 0 ? (
                    <div className="text-sm text-muted-foreground py-6 text-center">{isRtl ? "لا توجد مدخلات." : "No entries."}</div>
                  ) : (
                    <div className="space-y-3">{data[s].map(row)}</div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
