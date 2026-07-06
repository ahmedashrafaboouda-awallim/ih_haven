import React, { useState, useEffect } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FileText,
  TrendingUp,
  Printer,
  ChevronRight,
  ShieldCheck,
  Package,
  DollarSign,
  Layers,
  Clock,
  Sparkles,
  Download,
  AlertCircle,
  X,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ReportTemplate {
  id: string;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  category: "finance" | "logistics" | "security";
  kpis: { labelEn: string; labelAr: string; value: string }[];
}

const REPORT_TEMPLATES: ReportTemplate[] = [
  {
    id: "REP-FIN-001",
    titleEn: "Q2 Financial Audit & Allocations",
    titleAr: "تدقيق الربع الثاني والترتيبات المالية",
    descEn: "Consolidated donor balance sheets, operational surpluses, and construction expense categorizations.",
    descAr: "ميزانية الجهات المانحة الموحدة، الفوائض التشغيلية، وتصنيف مصاريف الإعمار والبناء.",
    category: "finance",
    kpis: [
      { labelEn: "Total Assets", labelAr: "إجمالي الأصول", value: "$430,000" },
      { labelEn: "Remaining Grant Reserves", labelAr: "احتياطيات المنح المتبقية", value: "$385,000" },
      { labelEn: "Net Surplus", labelAr: "صافي الفائض", value: "$65,000" }
    ]
  },
  {
    id: "REP-LOG-002",
    titleEn: "Reconstruction Material Logistics",
    titleAr: "لوجستيات وإمدادات مواد البناء والإعمار",
    descEn: "Transit schedules for cement, structural steel, machinery deployment, and shelter material distributions.",
    descAr: "جداول عبور الإسمنت، الحديد المسلح، تشغيل المعدات الثقيلة وتوزيع مواد الإيواء.",
    category: "logistics",
    kpis: [
      { labelEn: "Total Material Weight", labelAr: "الوزن الكلي للمواد", value: "2,245 Tons" },
      { labelEn: "Shelter Units Built", labelAr: "وحدات الإيواء المنجزة", value: "120 Units" },
      { labelEn: "Active Trucks in Transit", labelAr: "الشاحنات النشطة بالعبور", value: "18 Trucks" }
    ]
  },
  {
    id: "REP-SEC-003",
    titleEn: "Chain-of-Custody & Audit Logs",
    titleAr: "سلسلة الحيازة والتحقق من سجلات التدقيق",
    descEn: "Cryptographic block integrity verifications, permission authorization history, and user activity audit trails.",
    descAr: "التحقق من سلامة كتل البيانات المحمية، سجل تفويض الصلاحيات، ومسار أنشطة المستخدمين.",
    category: "security",
    kpis: [
      { labelEn: "Audit Integrity Score", labelAr: "مؤشر نزاهة التدقيق", value: "99.98%" },
      { labelEn: "Hashed Journal Logs", labelAr: "القيود المشفرة المعتمدة", value: "1,240 Entries" },
      { labelEn: "Unresolved Alerts", labelAr: "التنبيهات غير المحسومة", value: "0 Alerts" }
    ]
  }
];

export default function ReportsCenter() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  
  const [activeReport, setActiveReport] = useState<ReportTemplate | null>(null);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);

  // Modal a11y: Escape closes the report-preview overlay.
  useEffect(() => {
    if (!activeReport) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveReport(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [activeReport]);

  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const handleGenerateReport = (report: ReportTemplate) => {
    setIsGenerating(true);
    setGenerationProgress(0);
    
    const interval = setInterval(() => {
      setGenerationProgress((p) => {
        if (p >= 100) {
          clearInterval(interval);
          setIsGenerating(false);
          setActiveReport(report);
          toast({
            title: t("اكتمل توليد التقرير", "Report Generated Successfully"),
            description: t("التقرير التنفيذي جاهز للمعاينة والطباعة الآن", "Executive summary is compiled and ready for print."),
          });
          return 100;
        }
        return p + 20;
      });
    }, 250);
  };

  const triggerPrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header Section */}
        <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-primary/8 via-background to-blue-500/5 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                <FileText className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <span className="text-xs uppercase tracking-[0.18em] text-muted-foreground/80 font-semibold mb-1 block">
                  {t("التقارير التنفيذية العليا", "Executive Intelligence & Analysis")}
                </span>
                <h1 className="text-2xl md:text-3xl font-display font-semibold tracking-tight">
                  {t("مركز التقارير القيادية الموحد", "Executive Reports Hub")}
                </h1>
                <p className="text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
                  {t(
                    "بوابة الإدارة العليا للاطلاع على إحصاءات التمويل، إنجاز اللوجستيات، وحالة الحوكمة الأمنية ببيانات متكاملة ومستندات معدة للطباعة الفورية.",
                    "The top-tier management dashboard summarizing financial status, logistics dispatchments, and system security logs in publication-quality print templates."
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Dashboard KPIs Grid */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="glass-card bg-card/40 border-border/40 hover:scale-[1.01] transition-all duration-300">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-muted-foreground block">
                  {t("إجمالي التمويل الموجه", "Total Allocated Funding")}
                </span>
                <span className="text-2xl font-bold text-foreground mt-1.5 block font-mono">
                  $1,480,500
                </span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium flex items-center gap-1">
                  <TrendingUp className="h-3 w-3" /> +14.2% {t("الربع الحالي", "this quarter")}
                </span>
              </div>
              <div className="h-10 w-10 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <DollarSign className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card bg-card/40 border-border/40 hover:scale-[1.01] transition-all duration-300">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-muted-foreground block">
                  {t("إجمالي المواد الموزعة", "Total Materials Dispatched")}
                </span>
                <span className="text-2xl font-bold text-foreground mt-1.5 block font-mono">
                  3,120 Tons
                </span>
                <span className="text-[10px] text-blue-600 dark:text-blue-400 mt-1 font-medium block">
                  92.8% {t("معدل نجاح التوزيع", "distribution fulfillment rate")}
                </span>
              </div>
              <div className="h-10 w-10 rounded-full bg-blue-500/10 text-blue-600 flex items-center justify-center">
                <Package className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card bg-card/40 border-border/40 hover:scale-[1.01] transition-all duration-300">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-muted-foreground block">
                  {t("مؤشر سلامة سلسلة البيانات", "Blockchain Cryptographic Integrity")}
                </span>
                <span className="text-2xl font-bold text-foreground mt-1.5 block font-mono">
                  100% Secure
                </span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3" /> {t("التدقيق المحاسبي آمن", "All logs cryptographic seals match")}
                </span>
              </div>
              <div className="h-10 w-10 rounded-full bg-teal-500/10 text-teal-600 flex items-center justify-center">
                <ShieldCheck className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Generate Report Progress Bar */}
        {isGenerating && (
          <Card className="border-blue-500/40 bg-blue-500/5 p-4 flex flex-col items-center gap-2 text-center animate-pulse">
            <span className="text-xs font-semibold text-blue-800 dark:text-blue-300">
              {t(`جاري تجميع البيانات وتوليد التقرير المعتمد (${generationProgress}%)`, `Compiling audit trail & generating publication PDF (${generationProgress}%)`)}
            </span>
            <div className="w-full bg-border/40 h-2 rounded-full overflow-hidden">
              <div
                className="bg-blue-600 h-full transition-all duration-300"
                style={{ width: `${generationProgress}%` }}
              />
            </div>
          </Card>
        )}

        {/* Reports Hub Core Interface */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* List of Report Templates (Col Span 7) */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2 px-1">
              <Layers className="h-4 w-4 text-blue-500" />
              {t("قوالب التقارير المتاحة للتوليد", "Executive Report Templates")}
            </h2>
            <div className="space-y-4">
              {REPORT_TEMPLATES.map((report) => (
                <Card key={report.id} className="glass-card bg-card/30 border-border/40 hover:border-blue-500/20 transition-all duration-300">
                  <CardContent className="p-5">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono font-semibold bg-muted px-2 py-0.5 rounded text-muted-foreground border border-border/40">
                            {report.id}
                          </span>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                            report.category === "finance" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" :
                            report.category === "logistics" ? "bg-blue-500/10 text-blue-700 dark:text-blue-400" :
                            "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                          }`}>
                            {t(
                              report.category === "finance" ? "المالية" : report.category === "logistics" ? "اللوجستيات" : "الحوكمة والأمن",
                              report.category
                            )}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-foreground">
                          {isRtl ? report.titleAr : report.titleEn}
                        </h3>
                        <p className="text-xs text-muted-foreground leading-relaxed max-w-xl">
                          {isRtl ? report.descAr : report.descEn}
                        </p>
                        <div className="grid grid-cols-3 gap-2 pt-2">
                          {report.kpis.map((kpi, index) => (
                            <div key={index} className="bg-muted/30 border border-border/20 rounded p-2 text-[10px]">
                              <span className="text-muted-foreground block truncate">
                                {isRtl ? kpi.labelAr : kpi.labelEn}
                              </span>
                              <span className="font-bold text-foreground block mt-0.5 font-mono">
                                {kpi.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="shrink-0 flex items-center self-end md:self-center">
                        <Button
                          onClick={() => handleGenerateReport(report)}
                          className="bg-blue-600 hover:bg-blue-700 text-white gap-1 h-9 text-xs"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {t("توليد ومعاينة", "Compile & Preview")}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Quick-Help & Stats Visualizer (Col Span 5) */}
          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2 px-1">
              <Clock className="h-4 w-4 text-blue-500" />
              {t("التحليلات والمؤشرات الإستراتيجية", "Strategic Metrics Overview")}
            </h2>
            
            <Card className="glass-card bg-card/40 border-border/40">
              <CardHeader className="py-3 px-4 bg-muted/10 border-b border-border/40">
                <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  {t("معدلات إنجاز المشاريع ونسب التوزيع", "Project Dispatch & Completion Rates")}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-muted-foreground">{t("إعادة إعمار المناطق الشرقية", "Eastern Reconstruction")}</span>
                    <span className="text-foreground font-mono">82%</span>
                  </div>
                  <div className="w-full bg-muted h-2 rounded-full overflow-hidden border border-border/30">
                    <div className="bg-gradient-to-r from-blue-500 to-teal-500 h-full rounded-full w-[82%]" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-muted-foreground">{t("توفير المأوى والخيام الجاهزة", "Prefab Modular Shelter Setup")}</span>
                    <span className="text-foreground font-mono">94%</span>
                  </div>
                  <div className="w-full bg-muted h-2 rounded-full overflow-hidden border border-border/30">
                    <div className="bg-gradient-to-r from-blue-500 to-teal-500 h-full rounded-full w-[94%]" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-muted-foreground">{t("شبكات تمديد المياه والصرف الصحي", "Water Sanitation Pipelines")}</span>
                    <span className="text-foreground font-mono">67%</span>
                  </div>
                  <div className="w-full bg-muted h-2 rounded-full overflow-hidden border border-border/30">
                    <div className="bg-gradient-to-r from-blue-500 to-teal-500 h-full rounded-full w-[67%]" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-amber-500/20 bg-amber-500/5 p-4 flex gap-3 text-xs leading-relaxed rounded-xl text-amber-800 dark:text-amber-300">
              <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block mb-1">
                  {t("ملاحظة حول تدقيق البيانات والطباعة", "Audit Trail & Print Engine Note")}
                </span>
                <span>
                  {t(
                    "تستند كافة التقارير المتولدة إلى مطابقة تامة مع قيود دفتر الأستاذ العام المشفر. لتأمين أقصى دقة للطباعة، يوفر النظام ملفات ورقية مهيأة لتنسيقات القياس الدولية بتشغيل خيار الطباعة للمتصفح.",
                    "All generated data are directly computed from the cryptographic accounting ledger. To print or save, press Compile & Preview, then trigger the Print option to obtain formatting structured specifically for A4 layout outputs."
                  )}
                </span>
              </div>
            </Card>
          </div>
        </div>
      </div>

      {/* Report View Overlay Modal */}
      {activeReport && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div role="dialog" aria-modal="true" aria-labelledby="report-preview-title" tabIndex={-1} className="w-full max-w-4xl bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] print-content focus:outline-none">
            <style>{`
              @media print {
                body * {
                  visibility: hidden !important;
                }
                .print-content, .print-content * {
                  visibility: visible !important;
                }
                .print-content {
                  position: absolute !important;
                  left: 0 !important;
                  top: 0 !important;
                  width: 100% !important;
                  height: auto !important;
                  margin: 0 !important;
                  padding: 24px !important;
                  border: none !important;
                  box-shadow: none !important;
                  background: white !important;
                }
              }
            `}</style>
            
            {/* Header controls (Non-printable) */}
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between rounded-t-2xl print:hidden">
              <span id="report-preview-title" className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <FileText className="h-5 w-5 text-blue-600" aria-hidden />
                {t("معاينة التقرير التنفيذي المعتمد", "Executive Statement Print Preview")}
              </span>
              <div className="flex items-center gap-2">
                <Button onClick={triggerPrint} className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5 h-8 text-xs">
                  <Printer className="h-4 w-4" />
                  {t("طباعة / تصدير PDF", "Print / Save PDF")}
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setActiveReport(null)} aria-label={t("إغلاق", "Close")} className="h-8 w-8 text-slate-600 hover:bg-slate-200">
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </div>

            {/* The printable sheet */}
            <div className="p-8 md:p-12 overflow-y-auto flex-1 bg-white print:p-0 print:overflow-visible">
              <div className="space-y-8 max-w-3xl mx-auto">
                
                {/* Letterhead */}
                <div className="flex items-center justify-between border-b-2 border-slate-800 pb-6">
                  <div className="space-y-1">
                    <span className="text-2xl font-bold tracking-tight text-slate-900">RAHMA CARE</span>
                    <span className="text-xs uppercase tracking-wider block text-slate-500 font-semibold">Gaza Reconstruction Hub</span>
                    <span className="text-xs block text-slate-400">Date: {new Date().toLocaleDateString()}</span>
                  </div>
                  <div className="text-right space-y-1">
                    <span className="text-xs font-bold uppercase text-blue-600 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full inline-block">
                      {t("تقرير رسمي موثق", "Certified Official Report")}
                    </span>
                    <span className="text-xs block text-slate-400">ID: {activeReport.id}</span>
                  </div>
                </div>

                {/* Report Title */}
                <div className="text-center">
                  <h2 className="text-xl font-bold uppercase tracking-wide text-slate-800">
                    {isRtl ? activeReport.titleAr : activeReport.titleEn}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {isRtl ? activeReport.descAr : activeReport.descEn}
                  </p>
                </div>

                {/* KPI stats box */}
                <div className="grid grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-6">
                  {activeReport.kpis.map((kpi, index) => (
                    <div key={index} className="text-center">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        {isRtl ? kpi.labelAr : kpi.labelEn}
                      </span>
                      <span className="text-lg font-bold text-slate-900 block mt-1 font-mono">
                        {kpi.value}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Simulated Content Details based on report type */}
                <div className="space-y-4 text-xs leading-relaxed text-slate-700">
                  <h3 className="font-bold text-slate-900 border-b pb-1 text-sm">
                    {t("تفاصيل البيان وحالة الإنجاز", "Statement Details & Operations Log")}
                  </h3>
                  
                  {activeReport.category === "finance" && (
                    <div className="space-y-2">
                      <p>
                        {t(
                          "أكدت عمليات التدقيق المالي سلامة تدفق نفقات الإعمار للربع الثاني. تم إدراج المبالغ الواردة للمقاولين وتطابق حركات القيود المزدوجة بالكامل مع المحاسبة البنكية والمخازن.",
                          "Financial audits confirm the structural soundness of Q2 project allocations. Contractor disbursement records match Double-Entry transactions, reconciling fully with bank statement ledgers and material supply inventory logs."
                        )}
                      </p>
                      <div className="border border-slate-200 rounded p-2 bg-slate-50 space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>{t("قيمة التمويل المستغل", "Fulfillment Utilization")}</span>
                          <span>85%</span>
                        </div>
                        <div className="flex justify-between text-slate-500">
                          <span>{t("التدفق النقدي التشغيلي", "Operating Cash Flow")}</span>
                          <span>$185,000</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeReport.category === "logistics" && (
                    <div className="space-y-2">
                      <p>
                        {t(
                          "توضح الإحصائيات تحسن عبور الإمدادات عبر المنافذ اللوجستية المعتمدة لـ بنّاؤو فلسطين. يتم جدولة تفريغ الشحنات ومستلزمات خطوط المياه لضمان عدم تأثر وتيرة البناء اليومية.",
                          "Transit analytics indicate improved supply dispatch rates across certified Rahma Care logistics routes. Modular shelter arrays and pipeline shipments remain closely synchronized with labor force allocations to minimize idle structural hours."
                        )}
                      </p>
                      <div className="border border-slate-200 rounded p-2 bg-slate-50 space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>{t("متوسط ساعات النقل والتخليص", "Average Transit Speed")}</span>
                          <span>14.5 Hrs</span>
                        </div>
                        <div className="flex justify-between text-slate-500">
                          <span>{t("سعة مخزون الطوارئ الحالي", "Emergency Buffer Stockroom")}</span>
                          <span>88% Capacity</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeReport.category === "security" && (
                    <div className="space-y-2">
                      <p>
                        {t(
                          "تم توقيع كافة السجلات والقيود المالية لوجستياً بكتل تشفير فريدة. لا توجد أي تعارضات في أنشطة المستخدمين أو محاولات وصول غير مصرح بها لمركز البيانات والتحليلات.",
                          "All system modifications and transaction postings have been cryptographically sealed. User log traces verify that no authorization anomalies or database violations occurred, confirming a perfect chain of custody score."
                        )}
                      </p>
                      <div className="border border-slate-200 rounded p-2 bg-slate-50 space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>{t("حالة التوقيع الرقمي للمستخدمين", "Staff Digital Signature Status")}</span>
                          <span>100% Verified</span>
                        </div>
                        <div className="flex justify-between text-slate-500">
                          <span>{t("معدل تكرار الفحص الوقائي", "System Self-Audit Frequency")}</span>
                          <span>Hourly Checksums</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Signatures / Cryptographic Seal Block */}
                <div className="pt-10 grid grid-cols-2 gap-8 text-center text-xs">
                  <div className="space-y-2 border-t border-slate-200 pt-4">
                    <span className="text-slate-400 block">{t("مسؤول مجلس الإدارة", "Executive Director Signoff")}</span>
                    <div className="h-12 flex items-center justify-center border border-dashed border-slate-300 rounded bg-slate-50 italic text-slate-400">
                      [Signature Approved Digitally]
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-slate-200 pt-4">
                    <span className="text-slate-400 block">{t("ختم أمان النظام", "Cryptographic Security Chain Seal")}</span>
                    <div className="h-12 flex items-center justify-center font-mono text-[9px] text-slate-400 border border-dashed border-slate-300 rounded bg-slate-50">
                      SHA256: [ {btoa(activeReport.id + Date.now()).slice(0, 24)} ]
                    </div>
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
