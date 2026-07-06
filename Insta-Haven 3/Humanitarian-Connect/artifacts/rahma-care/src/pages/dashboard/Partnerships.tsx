import React, { useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { useListPartnerships, useUpdatePartnership } from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

const STATUSES = ["new", "contacted", "converted", "declined"] as const;
const STATUS_VARIANT: Record<string, "secondary" | "default" | "destructive" | "outline"> = {
  new: "default", contacted: "secondary", converted: "outline", declined: "destructive",
};
const PARTNER_LABELS: Record<string, { en: string; ar: string }> = {
  ngo: { en: "NGO", ar: "منظمة غير حكومية" },
  volunteer: { en: "Volunteer", ar: "متطوّع" },
  clinic: { en: "Clinic", ar: "عيادة" },
  food_provider: { en: "Food provider", ar: "مزوّد غذاء" },
  shelter_provider: { en: "Shelter provider", ar: "مزوّد مأوى" },
  donor: { en: "Donor", ar: "مانح" },
  other: { en: "Other", ar: "أخرى" },
};

export default function Partnerships() {
  const { isRtl } = useLanguage();
  const { data: rows, refetch, isLoading } = useListPartnerships();
  const updateMut = useUpdatePartnership();
  const [openId, setOpenId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<string>("new");

  const open = (id: string) => {
    const row = rows?.find((r) => r.id === id);
    if (!row) return;
    setOpenId(id);
    setStatus(row.status);
    setNotes(row.reviewerNotes ?? "");
  };

  const save = () => {
    if (!openId) return;
    updateMut.mutate(
      { id: openId, data: { status: status as "new" | "contacted" | "converted" | "declined", reviewerNotes: notes } },
      {
        onSuccess: () => {
          setOpenId(null);
          refetch();
        },
      },
    );
  };

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">{isRtl ? "طلبات الشراكة" : "Partnership Inquiries"}</h1>
        <p className="text-sm text-muted-foreground">
          {isRtl ? "طلبات شراكة مُرسَلة من النموذج العام." : "Inquiries submitted via the public partner form."}
        </p>
      </div>

      <div className="bg-card border rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50">
            <tr>
              <th className="text-start p-3">{isRtl ? "الاسم" : "Name"}</th>
              <th className="text-start p-3">{isRtl ? "البريد" : "Email"}</th>
              <th className="text-start p-3">{isRtl ? "النوع" : "Type"}</th>
              <th className="text-start p-3">{isRtl ? "الحالة" : "Status"}</th>
              <th className="text-start p-3">{isRtl ? "تاريخ" : "Date"}</th>
              <th className="text-start p-3">{isRtl ? "إجراء" : "Action"}</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <>
                <tr className="sr-only"><td colSpan={6} aria-live="polite">{isRtl ? "جارٍ التحميل" : "Loading"}</td></tr>
                {[1,2,3,4,5].map(i => (
                  <tr key={i} className={`border-b last:border-0 rc-fade-up rc-stagger-${i}`} aria-hidden>
                    <td className="p-3"><div className="h-3 w-32 rounded bg-muted rc-shimmer" /></td>
                    <td className="p-3"><div className="h-3 w-40 rounded bg-muted rc-shimmer" /></td>
                    <td className="p-3"><div className="h-3 w-24 rounded bg-muted rc-shimmer" /></td>
                    <td className="p-3"><div className="h-5 w-20 rounded-full bg-muted rc-shimmer" /></td>
                    <td className="p-3"><div className="h-3 w-20 rounded bg-muted rc-shimmer" /></td>
                    <td className="p-3"><div className="h-7 w-16 rounded bg-muted rc-shimmer" /></td>
                  </tr>
                ))}
              </>
            )}
            {!isLoading && rows?.length === 0 && <tr><td colSpan={6} className="p-12 text-center text-muted-foreground"><div className="text-3xl mb-2">🤝</div>{isRtl ? "لا توجد طلبات بعد." : "No submissions yet."}</td></tr>}
            {rows?.map((r, i) => (
              <tr key={r.id} className={`group border-b last:border-0 hover:bg-primary/5 transition-colors rc-fade-up rc-stagger-${Math.min(8, (i % 8) + 1)}`}>
                <td className="p-3 font-medium">{r.name}</td>
                <td className="p-3" dir="ltr">{r.email}</td>
                <td className="p-3">{PARTNER_LABELS[r.partnerType]?.[isRtl ? "ar" : "en"] ?? r.partnerType}</td>
                <td className="p-3"><Badge variant={STATUS_VARIANT[r.status] ?? "default"}>{r.status}</Badge></td>
                <td className="p-3 text-muted-foreground">{new Date(r.createdAt).toLocaleDateString()}</td>
                <td className="p-3"><Button size="sm" variant="outline" onClick={() => open(r.id)} className="rc-lift group-hover:border-primary/40">{isRtl ? "مراجعة" : "Review"}</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!openId} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isRtl ? "مراجعة الطلب" : "Review submission"}</DialogTitle>
            <DialogDescription>
              {isRtl ? "راجع تفاصيل طلب الشراكة وحدّث حالته." : "Review the partnership submission and update its status."}
            </DialogDescription>
          </DialogHeader>
          {(() => {
            const row = rows?.find((r) => r.id === openId);
            if (!row) return null;
            return (
              <div className="space-y-4">
                <div className="text-sm">
                  <div><strong>{row.name}</strong> — <span dir="ltr">{row.email}</span></div>
                  <div className="text-muted-foreground">{PARTNER_LABELS[row.partnerType]?.[isRtl ? "ar" : "en"] ?? row.partnerType}</div>
                </div>
                {row.message && <div className="text-sm bg-muted/40 p-3 rounded border">{row.message}</div>}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">{isRtl ? "الحالة" : "Status"}</label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger aria-label={isRtl ? "الحالة" : "Status"}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {STATUSES.map((s) => (<SelectItem key={s} value={s}>{s}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">{isRtl ? "ملاحظات المراجِع" : "Reviewer notes"}</label>
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} aria-label={isRtl ? "ملاحظات المراجِع" : "Reviewer notes"} />
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button onClick={save} disabled={updateMut.isPending}>
              {updateMut.isPending ? (
                <span className="inline-flex items-center gap-2">
                  <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                  <span>{isRtl ? "جارٍ الحفظ" : "Saving"}</span>
                </span>
              ) : (isRtl ? "حفظ" : "Save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
