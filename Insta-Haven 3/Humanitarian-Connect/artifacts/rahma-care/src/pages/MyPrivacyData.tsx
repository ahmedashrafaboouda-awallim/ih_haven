import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Download, Trash2, ShieldCheck, AlertTriangle, FileDown, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

interface DsarRow {
  id: string;
  kind: "export" | "delete";
  status: string;
  requestedAt: string;
  resolvedAt: string | null;
  graceUntil: string | null;
  downloadAvailable: boolean;
  downloadExpiresAt: string | null;
  notes: string | null;
}

export default function MyPrivacyData() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [requests, setRequests] = useState<DsarRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [latestDownload, setLatestDownload] = useState<{ url: string; expiresAt: string } | null>(
    null,
  );

  const load = async () => {
    try {
      const r = await fetch(`${apiBase}/privacy/my-requests`, { credentials: "include" });
      if (r.status === 401) {
        window.location.href = `${(import.meta.env.BASE_URL || "/").replace(/\/$/, "")}/login?next=/privacy/my-data`;
        return;
      }
      if (r.ok) {
        const j = await r.json();
        setRequests(j.requests ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const startExport = async () => {
    setExporting(true);
    setLatestDownload(null);
    try {
      const r = await fetch(`${apiBase}/privacy/export`, {
        method: "POST",
        credentials: "include",
      });
      if (!r.ok) {
        toast({
          title: isRtl ? "تَعَذَّر إِنشاء النُسخة" : "Couldn't create export",
          variant: "destructive",
        });
        return;
      }
      const j = await r.json();
      setLatestDownload({
        url: `${apiBase.replace(/\/api$/, "")}${j.downloadUrl}`,
        expiresAt: j.expiresAt,
      });
      toast({
        title: isRtl ? "تَمّ تَجهيز نُسخَتِك" : "Your export is ready",
        description: isRtl
          ? `${j.sectionsReturned} مَقطَع — صالِح حَتّى ${new Date(j.expiresAt).toLocaleString()}`
          : `${j.sectionsReturned} sections — valid until ${new Date(j.expiresAt).toLocaleString()}`,
      });
      await load();
    } catch {
      toast({ title: isRtl ? "خَطَأ في الشَبَكة" : "Network error", variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  const scheduleDelete = async () => {
    setDeleting(true);
    try {
      const r = await fetch(`${apiBase}/privacy/delete`, {
        method: "POST",
        credentials: "include",
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        toast({
          title: isRtl ? "تَعَذَّر جَدوَلة الحَذف" : "Couldn't schedule deletion",
          description: j.error,
          variant: "destructive",
        });
        return;
      }
      toast({
        title: isRtl ? "تَمَّت الجَدوَلة" : "Deletion scheduled",
        description: isRtl
          ? "يُمكِنُك الإِلغاء خِلال 7 أَيّام."
          : "You can cancel within 7 days.",
      });
      setConfirmDelete(false);
      await load();
    } catch {
      toast({ title: isRtl ? "خَطَأ في الشَبَكة" : "Network error", variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const cancelDelete = async (id: string) => {
    const r = await fetch(`${apiBase}/privacy/delete/${id}/cancel`, {
      method: "POST",
      credentials: "include",
    });
    if (r.ok) {
      toast({ title: isRtl ? "تَمّ الإِلغاء" : "Cancelled" });
      await load();
    }
  };

  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "—");

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <div className="container max-w-3xl mx-auto px-4 py-12">
      <div className="flex items-start justify-between gap-4 mb-2">
        <div>
          <h1 className="text-display-2 text-balance">
            {isRtl ? "بَياناتي الشَخصيّة" : "My Personal Data"}
          </h1>
          <p className="text-muted-foreground mt-1">
            {isRtl
              ? "حَقّ كامِل في الاِطِّلاع وَالحَذف — وَفقاً لِـ GDPR وَCHS."
              : "Full right to access & delete — GDPR & CHS aligned."}
          </p>
        </div>
        <ShieldCheck className="h-10 w-10 text-emerald-600 shrink-0" />
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mt-8">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 mb-2">
            <FileDown className="h-5 w-5 text-primary" />
            <h2 className="font-semibold">
              {isRtl ? "تَنزيل نُسخة كامِلة" : "Download my data"}
            </h2>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            {isRtl
              ? "نسخة كاملة من بياناتك بصيغة JSON أو CSV أو PDF مع دعم كامل للغة العربية."
              : "A complete copy of your data in JSON, CSV, or PDF formats with full Arabic support."}
          </p>
          <Button
            onClick={startExport}
            disabled={exporting}
            className="w-full"
            data-testid="dsar-export"
          >
            {exporting
              ? isRtl
                ? "جارِ الإِعداد…"
                : "Preparing…"
              : isRtl
                ? "إِنشاء نُسخة"
                : "Create export"}
          </Button>
          {latestDownload && (
            <div className="mt-4 p-4 border border-primary/20 bg-primary/5 rounded-xl space-y-3">
              <p className="text-xs text-muted-foreground text-center">
                {isRtl
                  ? "⚠️ رابط التحميل صالح لمرة واحدة فقط لأسباب أمنية. اختر الصيغة المطلوبة لتنزيلها:"
                  : "⚠️ For security reasons, download is single-use. Select your format to download:"}
              </p>
              <div className="flex flex-col gap-2">
                <Button asChild size="sm" className="w-full bg-primary hover:bg-primary/95 text-xs rounded-lg cursor-pointer">
                  <a href={latestDownload.url} data-testid="dsar-download-json">
                    <FileDown className="h-3.5 w-3.5 me-1.5 shrink-0" />
                    {isRtl ? "تنزيل بصيغة JSON (للمطورين)" : "Download JSON (Developer)"}
                  </a>
                </Button>
                <Button asChild size="sm" variant="outline" className="w-full text-xs border-emerald-300 text-emerald-800 hover:bg-emerald-50 hover:text-emerald-950 rounded-lg cursor-pointer">
                  <a href={`${latestDownload.url}?format=csv`} data-testid="dsar-download-csv">
                    <FileDown className="h-3.5 w-3.5 me-1.5 shrink-0" />
                    {isRtl ? "تنزيل بصيغة CSV (جداول Excel)" : "Download CSV (Excel Spreadsheet)"}
                  </a>
                </Button>
                <Button asChild size="sm" variant="outline" className="w-full text-xs border-blue-300 text-blue-800 hover:bg-blue-50 hover:text-blue-950 rounded-lg cursor-pointer">
                  <a href={`${latestDownload.url}?format=pdf`} data-testid="dsar-download-pdf">
                    <FileDown className="h-3.5 w-3.5 me-1.5 shrink-0" />
                    {isRtl ? "تنزيل بصيغة PDF (تقرير منسق ومقروء)" : "Download PDF (Formatted Report)"}
                  </a>
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-5">
          <div className="flex items-center gap-2 mb-2">
            <Trash2 className="h-5 w-5 text-rose-600" />
            <h2 className="font-semibold">
              {isRtl ? "حَذف حِسابي" : "Delete my account"}
            </h2>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            {isRtl
              ? "يَتِم الحَذف نِهائياً بَعد 7 أَيّام مِن تَأكيدِك."
              : "Permanent deletion after a 7-day grace period."}
          </p>
          {!confirmDelete ? (
            <Button
              variant="outline"
              className="w-full border-rose-300 text-rose-700 hover:bg-rose-100"
              onClick={() => setConfirmDelete(true)}
              data-testid="dsar-delete-init"
            >
              {isRtl ? "بَدء الحَذف" : "Begin deletion"}
            </Button>
          ) : (
            <div className="space-y-2">
              <div className="flex items-start gap-2 text-xs text-rose-700 bg-rose-100 rounded px-3 py-2">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>
                  {isRtl
                    ? "سَيُحذَف كُل ما يَخُصُّك بَعد 7 أَيّام. هذا غَير قابِل لِلتَراجُع."
                    : "Everything will be erased after 7 days. This is irreversible."}
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="destructive"
                  className="flex-1"
                  onClick={scheduleDelete}
                  disabled={deleting}
                  data-testid="dsar-delete-confirm"
                >
                  {deleting
                    ? isRtl
                      ? "…"
                      : "…"
                    : isRtl
                      ? "أُؤَكِّد الحَذف"
                      : "Confirm deletion"}
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setConfirmDelete(false)}
                >
                  {isRtl ? "إِلغاء" : "Cancel"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-10">
        <h2 className="text-lg font-semibold mb-3">
          {isRtl ? "طَلَباتي السابِقة" : "My past requests"}
        </h2>
        {loading ? (
          <div className="text-sm text-muted-foreground">{isRtl ? "جارِ التَحميل…" : "Loading…"}</div>
        ) : requests.length === 0 ? (
          <div className="text-sm text-muted-foreground rounded border border-dashed border-border p-6 text-center">
            {isRtl ? "لا تُوجَد طَلَبات بَعد." : "No requests yet."}
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs">
                <tr>
                  <th className="text-start px-4 py-2">{isRtl ? "النَوع" : "Kind"}</th>
                  <th className="text-start px-4 py-2">{isRtl ? "الحالة" : "Status"}</th>
                  <th className="text-start px-4 py-2">{isRtl ? "تاريخ الطَلَب" : "Requested"}</th>
                  <th className="text-start px-4 py-2">{isRtl ? "صالِح حَتّى" : "Until"}</th>
                  <th className="text-start px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id} className="border-t border-border" data-testid={`dsar-row-${r.id}`}>
                    <td className="px-4 py-2 font-medium">{r.kind}</td>
                    <td className="px-4 py-2">{r.status}</td>
                    <td className="px-4 py-2 text-muted-foreground">{fmt(r.requestedAt)}</td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {fmt(r.kind === "delete" ? r.graceUntil : r.downloadExpiresAt)}
                    </td>
                    <td className="px-4 py-2">
                      {r.kind === "delete" && r.status === "scheduled_delete" && (
                        <button
                          className="text-xs text-rose-600 hover:underline inline-flex items-center gap-1"
                          onClick={() => cancelDelete(r.id)}
                          data-testid={`dsar-cancel-${r.id}`}
                        >
                          <X className="h-3 w-3" />
                          {isRtl ? "إِلغاء" : "Cancel"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-muted-foreground mt-6 text-center">
        {isRtl ? "للمَزيد، اِقرَأ " : "Read more in our "}
        <Link href="/privacy" className="underline">
          {isRtl ? "سِياسة الخُصوصيّة" : "Privacy Policy"}
        </Link>
        .
      </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
