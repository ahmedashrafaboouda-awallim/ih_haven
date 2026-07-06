import { useEffect, useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  CheckCircle2,
  XCircle,
  Trash2,
  RefreshCw,
  Loader2,
  Phone,
  MessageCircle,
  ExternalLink,
  MapPin,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Resource = {
  id: string;
  nameAr: string;
  nameEn: string;
  orgName: string | null;
  typeKey: string;
  descriptionAr: string;
  descriptionEn: string;
  phoneNumbers: string | null;
  whatsappNumber: string | null;
  websiteUrl: string | null;
  addressAr: string | null;
  addressEn: string | null;
  governorate: string | null;
  languages: string;
  availabilityNote: string | null;
  audienceKeys: string;
  freeOfCharge: boolean;
  status: "pending" | "verified" | "closed";
  verifiedAt: string | null;
  createdAt: string;
};

type Status = "pending" | "verified" | "closed";

function authHeaders(): HeadersInit {
  const token = localStorage.getItem("rahma_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function MentalHealthAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [tab, setTab] = useState<Status>("pending");
  const [data, setData] = useState<Record<Status, Resource[]>>({
    pending: [], verified: [], closed: [],
  });
  const [loading, setLoading] = useState(false);
  const [actionPending, setActionPending] = useState<string | null>(null);

  async function loadStatus(status: Status) {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/mental-health/admin/queue?status=${status}`, {
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("load");
      const j = (await r.json()) as { entries: Resource[] };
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
      const r = await fetch(`${API_BASE}/mental-health/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ status }),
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
    if (!confirm(isRtl ? "حذف هذا المورد نهائيًا؟" : "Permanently delete this resource?")) return;
    setActionPending(id);
    try {
      const r = await fetch(`${API_BASE}/mental-health/${id}`, { method: "DELETE", headers: authHeaders() });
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
      closed: data.closed.length,
    }),
    [data],
  );

  function row(r: Resource) {
    const phones = (r.phoneNumbers ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    return (
      <div key={r.id} className="border rounded-lg p-4 space-y-3 bg-card" data-testid={`mh-admin-row-${r.id}`}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="font-medium text-base">{isRtl ? r.nameAr : r.nameEn}</div>
            {r.orgName && <p className="text-xs text-muted-foreground">{r.orgName}</p>}
            <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
              <Badge variant="outline">{r.typeKey}</Badge>
              {r.governorate && (
                <Badge variant="outline"><MapPin className="inline h-3 w-3 me-1" />{r.governorate}</Badge>
              )}
              <Badge variant="secondary">{r.status}</Badge>
              {r.freeOfCharge && <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300">{isRtl ? "مجّاني" : "Free"}</Badge>}
              {r.languages && <Badge variant="outline">{isRtl ? "لغات: " : "Lang: "}{r.languages}</Badge>}
              {r.audienceKeys && <Badge variant="outline">{isRtl ? "فئات: " : "Aud: "}{r.audienceKeys}</Badge>}
              {r.availabilityNote && <Badge variant="outline">{r.availabilityNote}</Badge>}
            </div>
            {r.descriptionAr && <p dir="rtl" className="mt-2 text-sm text-muted-foreground italic">"{r.descriptionAr}"</p>}
            {r.descriptionEn && <p dir="ltr" className="mt-1 text-sm text-muted-foreground italic">"{r.descriptionEn}"</p>}
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              {phones.map((p, i) => (
                <a key={i} href={`tel:${p.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 underline text-primary" dir="ltr">
                  <Phone className="h-3 w-3" />{p}
                </a>
              ))}
              {r.whatsappNumber && (
                <a href={`https://wa.me/${r.whatsappNumber.replace(/[^\d]/g, "")}`} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline text-emerald-700">
                  <MessageCircle className="h-3 w-3" />{r.whatsappNumber}
                </a>
              )}
              {r.websiteUrl && (
                <a href={r.websiteUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline text-muted-foreground" dir="ltr">
                  <ExternalLink className="h-3 w-3" />{r.websiteUrl}
                </a>
              )}
            </div>
            {(r.addressAr || r.addressEn) && (
              <div className="mt-2 text-xs text-muted-foreground">
                {isRtl ? r.addressAr : r.addressEn}
              </div>
            )}
          </div>
          <div className="flex gap-2 shrink-0 flex-wrap">
            {r.status !== "verified" && (
              <Button size="sm" onClick={() => void setStatus(r.id, "verified", { ar: "تمّ التحقّق ونُشر", en: "Verified & published" })} disabled={actionPending === r.id}>
                <CheckCircle2 className="h-4 w-4 me-1" />{isRtl ? "تحقّق" : "Verify"}
              </Button>
            )}
            {r.status !== "closed" && (
              <Button size="sm" variant="outline" onClick={() => void setStatus(r.id, "closed", { ar: "تمّ الإغلاق", en: "Closed" })} disabled={actionPending === r.id}>
                <XCircle className="h-4 w-4 me-1" />{isRtl ? "إغلاق" : "Close"}
              </Button>
            )}
            {r.status === "closed" && (
              <Button size="sm" variant="outline" onClick={() => void setStatus(r.id, "pending", { ar: "أُعيد للمراجعة", en: "Reopened" })} disabled={actionPending === r.id}>
                {isRtl ? "إعادة فتح" : "Reopen"}
              </Button>
            )}
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void remove(r.id)} disabled={actionPending === r.id}>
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
            <h1 className="text-2xl font-bold">{isRtl ? "إدارة موارد الدعم النفسي" : "Mental Health — Moderation"}</h1>
            <p className="text-sm text-muted-foreground">
              {isRtl ? "راجع المقترحات وتحقّق من الأرقام قبل النشر." : "Review suggestions and verify contact details before publishing."}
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
            <TabsTrigger value="verified">{isRtl ? "منشور" : "Verified"} <Badge variant="secondary" className="ms-2">{counts.verified}</Badge></TabsTrigger>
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
                    <div className="text-sm text-muted-foreground py-6 text-center">{isRtl ? "لا موارد." : "No resources."}</div>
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
