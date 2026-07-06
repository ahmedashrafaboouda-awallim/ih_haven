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
  AlertTriangle,
  Trash2,
  RefreshCw,
  Loader2,
  MapPin,
  User,
  Phone,
  Clock,
  ExternalLink,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

// Defense-in-depth: evidence URLs are submitted by anonymous reporters and
// rendered here as clickable <a href> in a privileged dashboard. A
// javascript:/data:/vbscript: URL would run in the moderator's session
// (token theft). Only bind absolute http(s) URLs to href; drop everything else.
//
// Parse WITHOUT a base so the value must already be an absolute http(s) URL on
// its own. The earlier `new URL(value, window.location.origin)` form let a
// protocol-relative value like "//evil.com/x" inherit the page protocol and
// resolve to "https://evil.com/x", sneaking a cross-origin link past the
// protocol check. We additionally reject any value that begins with "//".
function isSafeHttpUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  // Reject protocol-relative ("//host/...") values outright — base-less URL
  // parsing throws on these, but guard explicitly for clarity/robustness.
  if (value.trim().startsWith("//")) return false;
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

type Incident = {
  id: string;
  kindKey: string;
  titleAr: string;
  descriptionAr: string;
  descriptionEn: string | null;
  lat: number | null;
  lng: number | null;
  locationName: string;
  governorate: string;
  area: string | null;
  occurredAt: string;
  severity: string;
  reporterName: string | null;
  reporterContact: string | null;
  evidenceUrls: string | null;
  witnessCount: number;
  sourceKey: string;
  status: "pending" | "verified" | "disputed" | "false";
  verifiedAt: string | null;
  verifiedByUserId: string | null;
  createdAt: string;
};

type Status = "pending" | "verified" | "disputed" | "false";

const SEV_TONE: Record<string, string> = {
  minor: "bg-blue-500 text-white",
  moderate: "bg-amber-500 text-white",
  severe: "bg-orange-500 text-white",
  catastrophic: "bg-rose-600 text-white",
};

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

export default function IncidentsAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [tab, setTab] = useState<Status>("pending");
  const [data, setData] = useState<Record<Status, Incident[]>>({
    pending: [], verified: [], disputed: [], false: [],
  });
  const [loading, setLoading] = useState(false);
  const [actionPending, setActionPending] = useState<string | null>(null);

  async function loadStatus(status: Status) {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/incidents/admin/all?status=${status}`, {
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error("load");
      const j = (await r.json()) as { entries: Incident[] };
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
      const r = await fetch(`${API_BASE}/incidents/${id}/status`, {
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
    if (!confirm(isRtl ? "حذف هذا البلاغ نهائيًا؟" : "Permanently delete this report?")) return;
    setActionPending(id);
    try {
      const r = await fetch(`${API_BASE}/incidents/${id}`, { method: "DELETE", headers: authHeaders() });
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
      disputed: data.disputed.length,
      false: data.false.length,
    }),
    [data],
  );

  function row(n: Incident) {
    const links = (n.evidenceUrls ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((u) => isSafeHttpUrl(u));
    return (
      <div key={n.id} className="border rounded-lg p-4 space-y-3 bg-card" data-testid={`incident-admin-row-${n.id}`}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="font-medium text-base">{n.titleAr || n.kindKey}</div>
            <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
              <Badge className={SEV_TONE[n.severity] ?? "bg-slate-400 text-white"}>{n.severity}</Badge>
              <Badge variant="outline">{n.kindKey}</Badge>
              <Badge variant="outline">
                <MapPin className="inline h-3 w-3 me-1" />
                {govLabel(n.governorate, isRtl)}{n.area ? ` · ${n.area}` : ""}
              </Badge>
              <Badge variant="secondary">{n.status}</Badge>
              <Badge variant="outline">
                <Clock className="inline h-3 w-3 me-1" />
                {new Date(n.occurredAt).toLocaleString()}
              </Badge>
              {n.witnessCount > 1 && <Badge variant="outline">{n.witnessCount} {isRtl ? "شهود" : "witnesses"}</Badge>}
            </div>
            {n.descriptionAr && <p dir="rtl" className="mt-2 text-sm text-muted-foreground italic">"{n.descriptionAr}"</p>}
            {n.descriptionEn && <p dir="ltr" className="mt-1 text-sm text-muted-foreground italic">"{n.descriptionEn}"</p>}
            <div className="mt-2 text-xs text-muted-foreground grid grid-cols-1 md:grid-cols-2 gap-1">
              <div className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5" />
                {n.reporterName || (isRtl ? "بلاغ مجهول" : "Anonymous reporter")}
              </div>
              <div className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {n.reporterContact ? (
                  <a href={`tel:${n.reporterContact}`} className="underline" dir="ltr">{n.reporterContact}</a>
                ) : (
                  <span>{isRtl ? "لا تواصل" : "No contact"}</span>
                )}
              </div>
              {n.lat !== null && n.lng !== null && (
                <div className="md:col-span-2" dir="ltr">
                  {isRtl ? "الإحداثيات: " : "Coords: "}
                  {n.lat.toFixed(4)}, {n.lng.toFixed(4)}
                </div>
              )}
              {n.locationName && (
                <div className="md:col-span-2">
                  {isRtl ? "الموقع: " : "Location: "}{n.locationName}
                </div>
              )}
            </div>
            {links.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {links.map((u, i) => (
                  <a key={i} href={u} target="_blank" rel="noopener noreferrer"
                    className="text-xs inline-flex items-center gap-1 underline text-primary" dir="ltr">
                    <ExternalLink className="h-3 w-3" />{isRtl ? `دليل ${i + 1}` : `Evidence ${i + 1}`}
                  </a>
                ))}
              </div>
            )}
          </div>
          <div className="flex gap-2 shrink-0 flex-wrap">
            {n.status !== "verified" && (
              <Button size="sm" onClick={() => void setStatus(n.id, "verified", { ar: "تمّ التحقّق", en: "Verified" })} disabled={actionPending === n.id}>
                <CheckCircle2 className="h-4 w-4 me-1" />
                {isRtl ? "تحقّق" : "Verify"}
              </Button>
            )}
            {n.status !== "disputed" && (
              <Button size="sm" variant="outline" onClick={() => void setStatus(n.id, "disputed", { ar: "موضع جدل", en: "Disputed" })} disabled={actionPending === n.id}>
                <AlertTriangle className="h-4 w-4 me-1" />
                {isRtl ? "موضع جدل" : "Dispute"}
              </Button>
            )}
            {n.status !== "false" && (
              <Button size="sm" variant="outline" onClick={() => void setStatus(n.id, "false", { ar: "تمّ رفضه" , en: "Marked false" })} disabled={actionPending === n.id}>
                <XCircle className="h-4 w-4 me-1" />
                {isRtl ? "كاذب" : "False"}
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
            <h1 className="text-2xl font-bold">{isRtl ? "إدارة البلاغات الميدانية" : "Field Incidents — Moderation"}</h1>
            <p className="text-sm text-muted-foreground">
              {isRtl ? "تحقّق من البلاغات أو ضعها موضع جدل أو وسمها كاذبة قبل النشر." : "Verify, dispute or mark reports false before publication."}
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
            <TabsTrigger value="verified">{isRtl ? "متحقَّق" : "Verified"} <Badge variant="secondary" className="ms-2">{counts.verified}</Badge></TabsTrigger>
            <TabsTrigger value="disputed">{isRtl ? "موضع جدل" : "Disputed"} <Badge variant="secondary" className="ms-2">{counts.disputed}</Badge></TabsTrigger>
            <TabsTrigger value="false">{isRtl ? "كاذب" : "False"} <Badge variant="secondary" className="ms-2">{counts.false}</Badge></TabsTrigger>
          </TabsList>
          {(["pending", "verified", "disputed", "false"] as Status[]).map((s) => (
            <TabsContent key={s} value={s} className="mt-4">
              <Card>
                <CardHeader><CardTitle className="text-base">{counts[s]} {isRtl ? "في هذه الفئة" : "in this tab"}</CardTitle></CardHeader>
                <CardContent>
                  {loading && data[s].length === 0 ? (
                    <div className="text-sm text-muted-foreground"><Loader2 className="inline h-4 w-4 me-2 animate-spin" />{isRtl ? "جارٍ التحميل…" : "Loading…"}</div>
                  ) : data[s].length === 0 ? (
                    <div className="text-sm text-muted-foreground py-6 text-center">{isRtl ? "لا بلاغات." : "No reports."}</div>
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
