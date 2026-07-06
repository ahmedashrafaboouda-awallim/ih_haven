import { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Lock, FileText, HardDrive, AlertTriangle, Trash2 } from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const KIND_LABELS: Record<string, { ar: string; en: string }> = {
  id_card: { ar: "بطاقة هويّة", en: "ID card" },
  birth_cert: { ar: "شهادة ميلاد", en: "Birth certificate" },
  medical_record: { ar: "سجل طبي", en: "Medical record" },
  property_deed: { ar: "سند ملكية", en: "Property deed" },
  marriage_cert: { ar: "عقد زواج", en: "Marriage certificate" },
  education_cert: { ar: "شهادة تعليمية", en: "Education certificate" },
  family_book: { ar: "دفتر عائلة", en: "Family book" },
  other: { ar: "أخرى", en: "Other" },
};

type AdminStats = {
  total: number;
  deleted: number;
  totalBytes: number;
  totalMb: number;
  expiringIn30: number;
  byKind: Array<{ kindKey: string; count: number; bytes: number }>;
};

export default function VaultAdmin() {
  const { isRtl } = useLanguage();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const token = localStorage.getItem("rahma_token");
        const r = await fetch(`${API_BASE}/vault/admin/list`, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (!r.ok) throw new Error(String(r.status));
        const data = (await r.json()) as AdminStats;
        if (alive) setStats(data);
      } catch {
        if (alive) setError(isRtl ? "تعذّر تحميل البيانات." : "Could not load data.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [isRtl]);

  return (
    <DashboardLayout>
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-2">
          <Lock className="h-5 w-5 text-primary" />
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight">
            {isRtl ? "خزنة الوثائق · لوحة المراقبة" : "Document Vault · Moderation"}
          </h1>
        </div>
        <p className="text-sm text-muted-foreground max-w-2xl">
          {isRtl
            ? "إحصاءات الاستخدام فقط — لا يمكن لأيّ مشرف فتح أو تنزيل وثيقة عائلة. الخصوصية مضمونة بالتصميم."
            : "Usage statistics only — no administrator can view or download a family's document. Privacy is enforced by design."}
        </p>
      </div>

      {error ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 text-destructive px-4 py-3 text-sm">
          {error}
        </div>
      ) : null}

      {loading && !stats ? (
        <p className="text-sm text-muted-foreground">{isRtl ? "جارٍ التحميل…" : "Loading…"}</p>
      ) : null}

      {stats ? (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-2">
                  <FileText className="h-3.5 w-3.5" />
                  {isRtl ? "إجمالي الوثائق" : "Total documents"}
                </div>
                <div className="text-3xl font-semibold" data-testid="stat-vault-total">
                  {stats.total.toLocaleString(isRtl ? "ar" : "en")}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-2">
                  <HardDrive className="h-3.5 w-3.5" />
                  {isRtl ? "الحجم المحفوظ" : "Storage used"}
                </div>
                <div className="text-3xl font-semibold" data-testid="stat-vault-mb">
                  {stats.totalMb.toLocaleString(isRtl ? "ar" : "en")} <span className="text-sm font-normal text-muted-foreground">MB</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-2">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {isRtl ? "تنتهي خلال 30 يومًا" : "Expiring in 30 days"}
                </div>
                <div className="text-3xl font-semibold" data-testid="stat-vault-expiring">
                  {stats.expiringIn30.toLocaleString(isRtl ? "ar" : "en")}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-2">
                  <Trash2 className="h-3.5 w-3.5" />
                  {isRtl ? "محذوفة" : "Soft-deleted"}
                </div>
                <div className="text-3xl font-semibold" data-testid="stat-vault-deleted">
                  {stats.deleted.toLocaleString(isRtl ? "ar" : "en")}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="p-5 md:p-6">
              <h2 className="font-display text-lg font-semibold mb-4">
                {isRtl ? "بحسب الفئة" : "By category"}
              </h2>
              {stats.byKind.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {isRtl ? "لا توجد وثائق محفوظة بعد." : "No documents stored yet."}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-start">
                        <th className="text-start py-2 font-medium text-muted-foreground">
                          {isRtl ? "الفئة" : "Category"}
                        </th>
                        <th className="text-start py-2 font-medium text-muted-foreground">
                          {isRtl ? "العدد" : "Count"}
                        </th>
                        <th className="text-start py-2 font-medium text-muted-foreground">
                          {isRtl ? "الحجم" : "Storage"}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.byKind.map((row) => {
                        const meta = KIND_LABELS[row.kindKey];
                        const mb = row.bytes / (1024 * 1024);
                        return (
                          <tr key={row.kindKey} className="border-b last:border-0">
                            <td className="py-2.5">
                              <Badge variant="outline">
                                {meta ? (isRtl ? meta.ar : meta.en) : row.kindKey}
                              </Badge>
                            </td>
                            <td className="py-2.5 font-medium">
                              {row.count.toLocaleString(isRtl ? "ar" : "en")}
                            </td>
                            <td className="py-2.5 text-muted-foreground" dir="ltr">
                              {mb < 1
                                ? `${(row.bytes / 1024).toFixed(1)} KB`
                                : `${mb.toFixed(2)} MB`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </DashboardLayout>
  );
}
