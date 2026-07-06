import { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Loader2, ShieldCheck, Trash2, Truck } from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
const STATUSES = ["planned", "in_transit", "delivered", "cancelled"] as const;
const STATUS_LABEL: Record<string, { ar: string; en: string }> = {
  planned: { ar: "مُخطّطة", en: "Planned" },
  in_transit: { ar: "في الطريق", en: "In transit" },
  delivered: { ar: "تم التسليم", en: "Delivered" },
  cancelled: { ar: "ملغاة", en: "Cancelled" },
};

type Distribution = {
  id: string;
  orgName: string;
  convoyTitleAr: string;
  convoyTitleEn: string;
  targetGovernorate: string;
  targetArea: string;
  plannedDate: string | null;
  estimatedBeneficiaries: number | null;
  status: string;
  verifiedAt: string | null;
  confirmationCounts: { received: number; partial: number; not_received: number };
};

export default function AidDistributionsAdmin() {
  const { language, isRtl } = useLanguage();
  const lang: "ar" | "en" = language === "ar" ? "ar" : "en";
  const { toast } = useToast();
  const [data, setData] = useState<Distribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const token = () => localStorage.getItem("rahma_token") ?? "";

  const load = () => {
    setLoading(true);
    fetch(`${API_BASE}/aid-distributions?pageSize=100`)
      .then((r) => r.json())
      .then((j) => setData(j.entries ?? []))
      .catch(() =>
        toast({
          title: isRtl ? "تعذّر تحميل البيانات" : "Could not load data",
          variant: "destructive",
        }),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function changeStatus(id: string, status: string, verify = false) {
    setBusy(id);
    try {
      const r = await fetch(`${API_BASE}/aid-distributions/${id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ status, verify }),
      });
      if (!r.ok) throw new Error();
      toast({ title: isRtl ? "تم التحديث" : "Updated" });
      load();
    } catch {
      toast({
        title: isRtl ? "تعذّر التحديث" : "Update failed",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    setBusy(id);
    try {
      const r = await fetch(`${API_BASE}/aid-distributions/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token()}` },
      });
      if (!r.ok) throw new Error();
      toast({ title: isRtl ? "تم الحذف" : "Deleted" });
      load();
    } catch {
      toast({
        title: isRtl ? "تعذّر الحذف" : "Delete failed",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold flex items-center gap-2">
            <Truck className="h-6 w-6 text-primary" />
            {isRtl ? "إدارة قوافل الإغاثة" : "Aid Convoys Admin"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isRtl
              ? "تحديث حالة القوافل، التحقّق منها، وحذف ما لا ينطبق."
              : "Update convoy status, verify, or delete entries."}
          </p>
        </div>

        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-10 flex items-center gap-3 justify-center text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                {isRtl ? "جارٍ التحميل…" : "Loading…"}
              </div>
            ) : data.length === 0 ? (
              <div className="p-10 text-center text-muted-foreground">
                {isRtl ? "لا توجد قوافل بعد." : "No convoys yet."}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{isRtl ? "المنظمة / القافلة" : "Org / Convoy"}</TableHead>
                    <TableHead>{isRtl ? "الوجهة" : "Target"}</TableHead>
                    <TableHead>{isRtl ? "التاريخ" : "Date"}</TableHead>
                    <TableHead>{isRtl ? "الحالة" : "Status"}</TableHead>
                    <TableHead>{isRtl ? "الإفادات" : "Confirmations"}</TableHead>
                    <TableHead>{isRtl ? "إجراءات" : "Actions"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((d) => {
                    const title = lang === "ar" ? d.convoyTitleAr || d.convoyTitleEn : d.convoyTitleEn || d.convoyTitleAr;
                    return (
                      <TableRow key={d.id}>
                        <TableCell>
                          <div className="font-medium">{d.orgName}</div>
                          <div className="text-xs text-muted-foreground">{title || "—"}</div>
                        </TableCell>
                        <TableCell className="text-sm">
                          {d.targetGovernorate}
                          {d.targetArea ? ` · ${d.targetArea}` : ""}
                        </TableCell>
                        <TableCell className="text-sm">
                          {d.plannedDate ?? (isRtl ? "—" : "—")}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={d.status}
                            onValueChange={(v) => void changeStatus(d.id, v)}
                            disabled={busy === d.id}
                          >
                            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {STATUSES.map((s) => (
                                <SelectItem key={s} value={s}>{STATUS_LABEL[s][lang]}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {d.verifiedAt && (
                            <Badge variant="outline" className="mt-1 text-[10px] gap-1 bg-emerald-50 text-emerald-700 border-emerald-200">
                              <ShieldCheck className="h-3 w-3" />
                              {isRtl ? "موثّقة" : "Verified"}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="flex flex-col gap-0.5">
                            <span>{isRtl ? "استُلم" : "Received"}: {d.confirmationCounts.received}</span>
                            <span>{isRtl ? "جزئي" : "Partial"}: {d.confirmationCounts.partial}</span>
                            <span>{isRtl ? "لم يُستلم" : "Not received"}: {d.confirmationCounts.not_received}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === d.id || !!d.verifiedAt}
                              onClick={() => void changeStatus(d.id, d.status, true)}
                            >
                              <ShieldCheck className="h-4 w-4 me-1" />
                              {isRtl ? "تحقّق" : "Verify"}
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button size="sm" variant="ghost" className="text-destructive">
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    {isRtl ? "حذف القافلة؟" : "Delete this convoy?"}
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    {isRtl
                                      ? "سيتم حذف القافلة وكل الإفادات المرتبطة بها."
                                      : "This convoy and all its confirmations will be removed."}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>{isRtl ? "إلغاء" : "Cancel"}</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => void remove(d.id)}>
                                    {isRtl ? "حذف" : "Delete"}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
