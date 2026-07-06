import { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useGetMe } from "@workspace/api-client-react";
import {
  AlertTriangle,
  Loader2,
  Pencil,
  Trash2,
  RefreshCw,
  Phone,
  ShieldAlert,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const STATUSES = [
  "submitted",
  "reviewing",
  "awaiting_coord",
  "in_transit",
  "completed",
  "declined",
] as const;

const STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  submitted: { ar: "مُستلَم", en: "Submitted" },
  reviewing: { ar: "قيد المراجعة", en: "Reviewing" },
  awaiting_coord: { ar: "تنسيق على المعبر", en: "Awaiting Coord" },
  in_transit: { ar: "في طريقه", en: "In Transit" },
  completed: { ar: "اكتمل", en: "Completed" },
  declined: { ar: "غير مقبول", en: "Declined" },
};

const URGENCY_TONES: Record<string, string> = {
  critical: "bg-red-600 text-white",
  severe: "bg-orange-500 text-white",
  urgent: "bg-amber-500 text-white",
};
const URGENCY_LABELS: Record<string, { ar: string; en: string }> = {
  critical: { ar: "حرج", en: "Critical" },
  severe: { ar: "شديد", en: "Severe" },
  urgent: { ar: "عاجل", en: "Urgent" },
};

const INJURY_LABELS_AR: Record<string, string> = {
  shrapnel: "شظايا", burn: "حروق", amputation: "بتر", spinal: "العمود الفقري",
  head: "رأس", chest: "صدر", organ_failure: "فشل عضو", cancer: "سرطان",
  chronic: "مزمن", other: "أخرى",
};
const INJURY_LABELS_EN: Record<string, string> = {
  shrapnel: "Shrapnel", burn: "Burn", amputation: "Amputation", spinal: "Spinal",
  head: "Head", chest: "Chest", organ_failure: "Organ failure", cancer: "Cancer",
  chronic: "Chronic", other: "Other",
};

type Item = {
  id: string;
  trackingCode: string;
  patientName: string;
  patientAge: number | null;
  patientGender: string;
  injuryType: string;
  injuryDescription: string;
  urgencyLevel: string;
  currentLocation: string;
  currentLocationGov: string;
  contactPhone: string;
  companionInfo: string;
  needsBorder: string;
  requiresPediatric: boolean;
  status: string;
  assignedToUserId: string | null;
  internalNotes: string;
  declineReason: string;
  createdAt: string;
  updatedAt: string;
};

type Stats = {
  pendingByUrgency: { critical: number; severe: number; urgent: number };
  totalsByStatus: Record<string, number>;
};

function authHeaders(): HeadersInit {
  const token = localStorage.getItem("rahma_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function MedicalEvacuationsAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const { data: user, isLoading: userLoading } = useGetMe();

  const [items, setItems] = useState<Item[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");

  const [editing, setEditing] = useState<Item | null>(null);
  const [editStatus, setEditStatus] = useState<string>("submitted");
  const [editNotes, setEditNotes] = useState("");
  const [editDecline, setEditDecline] = useState("");
  const [editAssign, setEditAssign] = useState("");
  const [saving, setSaving] = useState(false);

  const allowed = !userLoading && (user?.role === "super_admin" || user?.role === "org_admin");

  async function load() {
    setLoading(true);
    try {
      const url = filter === "all"
        ? `${API_BASE}/medical-evacuations?page=1`
        : `${API_BASE}/medical-evacuations?status=${encodeURIComponent(filter)}&page=1`;
      const [r1, r2] = await Promise.all([
        fetch(url, { headers: authHeaders() }),
        fetch(`${API_BASE}/medical-evacuations/stats`, { headers: authHeaders() }),
      ]);
      if (!r1.ok) throw new Error("list");
      const j1 = (await r1.json()) as { items: Item[] };
      setItems(j1.items);
      if (r2.ok) {
        const j2 = (await r2.json()) as Stats;
        setStats(j2);
      }
    } catch {
      toast({ title: isRtl ? "تعذّر التحميل" : "Failed to load", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!allowed) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, filter]);

  function startEdit(it: Item) {
    setEditing(it);
    setEditStatus(it.status);
    setEditNotes(it.internalNotes);
    setEditDecline(it.declineReason);
    setEditAssign(it.assignedToUserId ?? "");
  }

  async function saveEdit() {
    if (!editing) return;
    setSaving(true);
    try {
      const r = await fetch(`${API_BASE}/medical-evacuations/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          status: editStatus,
          internalNotes: editNotes,
          declineReason: editDecline,
          assignedToUserId: editAssign.trim() === "" ? null : editAssign.trim(),
        }),
      });
      if (!r.ok) throw new Error("save");
      toast({ title: isRtl ? "تم الحفظ" : "Saved" });
      setEditing(null);
      await load();
    } catch {
      toast({ title: isRtl ? "فشل الحفظ" : "Save failed", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function quickStatus(id: string, newStatus: string) {
    try {
      const r = await fetch(`${API_BASE}/medical-evacuations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!r.ok) throw new Error("status");
      await load();
    } catch {
      toast({ title: isRtl ? "فشل التحديث" : "Update failed", variant: "destructive" });
    }
  }

  async function remove(id: string) {
    if (!confirm(isRtl ? "حذف هذا الطلب نهائيًا؟" : "Delete this request permanently?")) return;
    try {
      const r = await fetch(`${API_BASE}/medical-evacuations/${id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!r.ok && r.status !== 204) throw new Error("delete");
      toast({ title: isRtl ? "تم الحذف" : "Deleted" });
      await load();
    } catch {
      toast({ title: isRtl ? "فشل الحذف" : "Delete failed", variant: "destructive" });
    }
  }

  if (userLoading) {
    return <DashboardLayout><div className="text-muted-foreground"><Loader2 className="inline h-4 w-4 animate-spin me-2" />{isRtl ? "جارٍ التحميل…" : "Loading…"}</div></DashboardLayout>;
  }
  if (!allowed) {
    return (
      <DashboardLayout>
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive flex gap-3 items-start">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          {isRtl
            ? "تحتاج صلاحية مدير لتطلع على هذه الصفحة."
            : "You need an admin role to view this page."}
        </div>
      </DashboardLayout>
    );
  }

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString(isRtl ? "ar-EG" : "en-GB", {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <AlertTriangle className="h-6 w-6 text-red-600" />
              {isRtl ? "الإخلاء الطبّي العاجل" : "Medical Evacuation Queue"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {isRtl
                ? "الطلبات الحرجة تظهر أولًا. كلّ تأخير يعني خطرًا على الحياة."
                : "Critical-pending cases rise to the top. Every delay risks a life."}
            </p>
          </div>
          <Button variant="outline" onClick={() => void load()} disabled={loading} data-testid="button-refresh">
            <RefreshCw className={`h-4 w-4 me-2 ${loading ? "animate-spin" : ""}`} />
            {isRtl ? "تحديث" : "Refresh"}
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="border-red-600/40 bg-red-50/40 dark:bg-red-950/20">
            <CardContent className="p-5">
              <div className="text-xs uppercase tracking-widest text-red-700 dark:text-red-300 font-semibold">
                {isRtl ? "حرج — معلَّق" : "Critical — pending"}
              </div>
              <div className="text-4xl font-bold text-red-700 dark:text-red-300 mt-2" data-testid="stat-critical">
                {stats?.pendingByUrgency.critical ?? 0}
              </div>
            </CardContent>
          </Card>
          <Card className="border-orange-500/40">
            <CardContent className="p-5">
              <div className="text-xs uppercase tracking-widest text-orange-700 dark:text-orange-300 font-semibold">
                {isRtl ? "شديد — معلَّق" : "Severe — pending"}
              </div>
              <div className="text-4xl font-bold text-orange-700 dark:text-orange-300 mt-2" data-testid="stat-severe">
                {stats?.pendingByUrgency.severe ?? 0}
              </div>
            </CardContent>
          </Card>
          <Card className="border-amber-500/40">
            <CardContent className="p-5">
              <div className="text-xs uppercase tracking-widest text-amber-700 dark:text-amber-300 font-semibold">
                {isRtl ? "عاجل — معلَّق" : "Urgent — pending"}
              </div>
              <div className="text-4xl font-bold text-amber-700 dark:text-amber-300 mt-2" data-testid="stat-urgent">
                {stats?.pendingByUrgency.urgent ?? 0}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Tabs value={filter} onValueChange={setFilter}>
          <TabsList className="flex flex-wrap h-auto">
            <TabsTrigger value="all" data-testid="tab-all">
              {isRtl ? "الكل" : "All"}
            </TabsTrigger>
            {STATUSES.map((s) => (
              <TabsTrigger key={s} value={s} data-testid={`tab-${s}`}>
                {isRtl ? STATUS_LABELS[s].ar : STATUS_LABELS[s].en}
                {stats?.totalsByStatus[s] ? (
                  <span className="ms-1.5 text-xs text-muted-foreground">
                    ({stats.totalsByStatus[s]})
                  </span>
                ) : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-6 text-sm text-muted-foreground">
                <Loader2 className="inline h-4 w-4 me-2 animate-spin" />
                {isRtl ? "جارٍ التحميل…" : "Loading…"}
              </div>
            ) : items.length === 0 ? (
              <div className="p-8 text-sm text-muted-foreground text-center">
                {isRtl ? "لا توجد طلبات حاليًا في هذا الفلتر." : "No requests in this filter."}
              </div>
            ) : (
              <div className="divide-y">
                {items.map((it) => (
                  <div key={it.id} className="p-4 flex flex-col lg:flex-row gap-4 lg:items-start" data-testid={`row-${it.trackingCode}`}>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge className={URGENCY_TONES[it.urgencyLevel] ?? "bg-muted"}>
                          {(isRtl ? URGENCY_LABELS[it.urgencyLevel]?.ar : URGENCY_LABELS[it.urgencyLevel]?.en) ?? it.urgencyLevel}
                        </Badge>
                        <span className="font-mono text-xs text-muted-foreground" dir="ltr">
                          {it.trackingCode}
                        </span>
                        {it.requiresPediatric && (
                          <Badge variant="outline" className="text-xs">
                            {isRtl ? "طفل" : "Pediatric"}
                          </Badge>
                        )}
                      </div>
                      <div className="font-semibold text-base">
                        {it.patientName}
                        {it.patientAge != null && (
                          <span className="text-muted-foreground font-normal text-sm ms-2">
                            · {it.patientAge} {isRtl ? "سنة" : "yrs"}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
                        <span>
                          <span className="font-medium">{isRtl ? "الإصابة" : "Injury"}:</span>{" "}
                          {(isRtl ? INJURY_LABELS_AR : INJURY_LABELS_EN)[it.injuryType] ?? it.injuryType}
                        </span>
                        <span>
                          <span className="font-medium">{isRtl ? "الموقع" : "Location"}:</span>{" "}
                          {it.currentLocationGov}{it.currentLocation ? ` · ${it.currentLocation}` : ""}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3" />
                          <a href={`tel:${it.contactPhone}`} className="underline" dir="ltr">
                            {it.contactPhone}
                          </a>
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {isRtl ? "أُرسِل" : "Submitted"}: {formatTime(it.createdAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Select
                        value={it.status}
                        onValueChange={(v) => void quickStatus(it.id, v)}
                      >
                        <SelectTrigger className="w-44" data-testid={`select-status-${it.trackingCode}`} aria-label={isRtl ? `الحالة ${it.trackingCode}` : `Status ${it.trackingCode}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUSES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {isRtl ? STATUS_LABELS[s].ar : STATUS_LABELS[s].en}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button size="sm" variant="outline" onClick={() => startEdit(it)} data-testid={`button-edit-${it.trackingCode}`} aria-label={isRtl ? `تعديل ${it.trackingCode}` : `Edit ${it.trackingCode}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void remove(it.id)} data-testid={`button-delete-${it.trackingCode}`} aria-label={isRtl ? `حذف ${it.trackingCode}` : `Delete ${it.trackingCode}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!editing} onOpenChange={(v) => { if (!v) setEditing(null); }}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {isRtl ? "تعديل طلب الإخلاء" : "Edit evacuation request"}
              {editing && (
                <span className="ms-2 text-sm text-muted-foreground font-mono" dir="ltr">
                  {editing.trackingCode}
                </span>
              )}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="rounded-lg bg-muted/40 p-3 text-sm space-y-1">
                <div><span className="font-medium">{isRtl ? "المريض" : "Patient"}:</span> {editing.patientName}</div>
                <div className="text-muted-foreground">
                  {(isRtl ? INJURY_LABELS_AR : INJURY_LABELS_EN)[editing.injuryType] ?? editing.injuryType} · {editing.currentLocationGov}
                </div>
                <div className="text-xs text-muted-foreground whitespace-pre-wrap">{editing.injuryDescription}</div>
              </div>

              <div className="space-y-1.5">
                <Label>{isRtl ? "الحالة" : "Status"}</Label>
                <Select value={editStatus} onValueChange={setEditStatus}>
                  <SelectTrigger data-testid="dialog-select-status" aria-label={isRtl ? "الحالة" : "Status"}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {isRtl ? STATUS_LABELS[s].ar : STATUS_LABELS[s].en}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-assign">{isRtl ? "مُعيَّن إلى (معرّف المستخدم)" : "Assigned to (user ID)"}</Label>
                <Input
                  id="edit-assign"
                  value={editAssign}
                  onChange={(e) => setEditAssign(e.target.value)}
                  placeholder={isRtl ? "اتركه فارغًا لإلغاء التعيين" : "Leave empty to unassign"}
                  data-testid="dialog-input-assign"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-notes">{isRtl ? "ملاحظات داخلية" : "Internal notes"}</Label>
                <Textarea
                  id="edit-notes"
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  data-testid="dialog-textarea-notes"
                />
              </div>

              {editStatus === "declined" && (
                <div className="space-y-1.5">
                  <Label htmlFor="edit-decline">
                    {isRtl ? "سبب عدم القبول (يظهر للمريض)" : "Decline reason (visible to patient)"}
                  </Label>
                  <Textarea
                    id="edit-decline"
                    rows={3}
                    value={editDecline}
                    onChange={(e) => setEditDecline(e.target.value)}
                    data-testid="dialog-textarea-decline"
                  />
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>
              {isRtl ? "إلغاء" : "Cancel"}
            </Button>
            <Button onClick={() => void saveEdit()} disabled={saving} data-testid="dialog-button-save">
              {saving && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
              {isRtl ? "حفظ" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
