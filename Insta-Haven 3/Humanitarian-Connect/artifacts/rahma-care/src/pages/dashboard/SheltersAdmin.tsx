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
  XCircle,
  Trash2,
  RefreshCw,
  Loader2,
  MapPin,
  Phone,
  Lock,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Shelter = {
  id: string;
  nameAr: string;
  nameEn: string;
  typeKey: string;
  governorate: string;
  area: string;
  capacityMax: number;
  currentOccupancy: number;
  familiesCount: number;
  openForNewFamilies: boolean;
  contactName: string | null;
  contactPhone: string | null;
  contactPhoneVisible: boolean;
  currentNeeds: string[];
  lastUpdatedByName: string | null;
  status: "pending" | "verified" | "closed";
  verifiedAt: string | null;
  createdAt: string;
};

type Status = "pending" | "verified" | "closed";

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

export default function SheltersAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [tab, setTab] = useState<Status>("pending");
  const [data, setData] = useState<Record<Status, Shelter[]>>({
    pending: [],
    verified: [],
    closed: [],
  });
  const [loading, setLoading] = useState(false);
  const [actionPending, setActionPending] = useState<string | null>(null);

  async function loadStatus(status: Status) {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/shelters/admin/queue?status=${status}`, {
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("load");
      const j = (await r.json()) as { entries: Shelter[] };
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

  async function patch(id: string, body: Record<string, unknown>, msg: { ar: string; en: string }) {
    setActionPending(id);
    try {
      const r = await fetch(`${API_BASE}/shelters/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error("patch");
      toast({ title: isRtl ? msg.ar : msg.en });
      await loadStatus(tab);
    } catch {
      toast({ title: isRtl ? "فشل" : "Failed", variant: "destructive" });
    } finally {
      setActionPending(null);
    }
  }

  async function remove(id: string) {
    if (!confirm(isRtl ? "حذف هذا المأوى نهائيًا؟" : "Permanently delete this shelter?")) return;
    setActionPending(id);
    try {
      const r = await fetch(`${API_BASE}/shelters/${id}`, { method: "DELETE", headers: authHeaders() });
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
    () => ({ pending: data.pending.length, verified: data.verified.length, closed: data.closed.length }),
    [data],
  );

  function row(s: Shelter) {
    const name = (isRtl ? s.nameAr : s.nameEn) || s.nameAr || s.nameEn || (isRtl ? "بدون اسم" : "Unnamed");
    return (
      <div key={s.id} className="border rounded-lg p-4 space-y-3 bg-card" data-testid={`shelter-admin-row-${s.id}`}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="font-medium text-base">{name}</div>
            <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
              <Badge variant="outline">{s.typeKey}</Badge>
              <Badge variant="outline">
                <MapPin className="inline h-3 w-3 me-1" />
                {govLabel(s.governorate, isRtl)}{s.area ? ` · ${s.area}` : ""}
              </Badge>
              <Badge variant="outline">
                {isRtl ? `${s.currentOccupancy}/${s.capacityMax}` : `${s.currentOccupancy}/${s.capacityMax}`}
              </Badge>
              <Badge variant={s.status === "verified" ? "default" : s.status === "closed" ? "destructive" : "secondary"}>
                {s.status}
              </Badge>
              {s.openForNewFamilies && <Badge className="bg-emerald-600">{isRtl ? "مفتوح" : "Open"}</Badge>}
            </div>
            {s.currentNeeds.length > 0 && (
              <div className="mt-2 text-xs text-muted-foreground">
                {isRtl ? "احتياجات: " : "Needs: "}{s.currentNeeds.join(", ")}
              </div>
            )}
            <div className="mt-2 text-xs text-muted-foreground inline-flex items-center gap-2">
              <Phone className="h-3 w-3" />
              {s.contactPhone ? (
                <a href={`tel:${s.contactPhone}`} className="underline" dir="ltr">{s.contactPhone}</a>
              ) : (
                <span>{isRtl ? "لا تواصل" : "No contact"}</span>
              )}
              {s.contactName ? <span>· {s.contactName}</span> : null}
              {!s.contactPhoneVisible && s.contactPhone && (
                <span className="inline-flex items-center gap-1 text-amber-600">
                  <Lock className="h-3 w-3" />
                  {isRtl ? "مخفي للعموم" : "Private"}
                </span>
              )}
            </div>
          </div>
          <div className="flex gap-2 shrink-0 flex-wrap">
            {s.status !== "verified" && (
              <Button
                size="sm"
                onClick={() => void patch(s.id, { status: "verified" }, { ar: "تمّ التوثيق", en: "Verified" })}
                disabled={actionPending === s.id}
                data-testid={`shelter-verify-${s.id}`}
              >
                {actionPending === s.id ? <Loader2 className="h-4 w-4 me-1 animate-spin" /> : <CheckCircle2 className="h-4 w-4 me-1" />}
                {isRtl ? "توثيق" : "Verify"}
              </Button>
            )}
            {s.status !== "closed" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void patch(s.id, { status: "closed" }, { ar: "تمّ الإغلاق", en: "Closed" })}
                disabled={actionPending === s.id}
              >
                <XCircle className="h-4 w-4 me-1" />
                {isRtl ? "إغلاق" : "Close"}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => void patch(s.id, { openForNewFamilies: !s.openForNewFamilies }, { ar: "تمّ التحديث", en: "Updated" })}
              disabled={actionPending === s.id}
            >
              {s.openForNewFamilies ? (isRtl ? "تعليق الاستقبال" : "Stop intake") : (isRtl ? "فتح للاستقبال" : "Open intake")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => void remove(s.id)}
              disabled={actionPending === s.id}
            >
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
            <h1 className="text-2xl font-bold">{isRtl ? "إدارة الملاجئ" : "Shelters — Moderation"}</h1>
            <p className="text-sm text-muted-foreground">
              {isRtl ? "راجع المراكز المُرسَلة، حدّث السعة، أغلق ما لم يعد متاحًا." : "Review submitted shelters, update capacity, close what is no longer available."}
            </p>
          </div>
          <Button variant="outline" onClick={() => void loadStatus(tab)} disabled={loading}>
            <RefreshCw className={`h-4 w-4 me-2 ${loading ? "animate-spin" : ""}`} />
            {isRtl ? "تحديث" : "Refresh"}
          </Button>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as Status)}>
          <TabsList>
            <TabsTrigger value="pending">{isRtl ? "بانتظار" : "Pending"} <Badge variant="secondary" className="ms-2">{counts.pending}</Badge></TabsTrigger>
            <TabsTrigger value="verified">{isRtl ? "موثّق" : "Verified"} <Badge variant="secondary" className="ms-2">{counts.verified}</Badge></TabsTrigger>
            <TabsTrigger value="closed">{isRtl ? "مغلق" : "Closed"} <Badge variant="secondary" className="ms-2">{counts.closed}</Badge></TabsTrigger>
          </TabsList>
          {(["pending", "verified", "closed"] as Status[]).map((s) => (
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
