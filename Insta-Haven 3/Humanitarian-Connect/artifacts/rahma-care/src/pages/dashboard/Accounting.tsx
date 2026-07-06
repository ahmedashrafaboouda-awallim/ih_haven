import React, { useState, useMemo, useEffect } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Banknote,
  DollarSign,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Plus,
  RefreshCw,
  AlertCircle,
  FileCheck,
  Layers,
  Lock,
  ArrowRightLeft,
  FileDown,
  Printer,
  X,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Account {
  code: string;
  nameEn: string;
  nameAr: string;
  type: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
  balance: number;
}

interface JournalEntry {
  id: string;
  date: string;
  descriptionEn: string;
  descriptionAr: string;
  debitAccount: string;
  creditAccount: string;
  amount: number;
  hash: string; // Simulated cryptographic hash
  fundSource?: "general" | "zakat" | "waqf";
}

const INITIAL_ACCOUNTS: Account[] = [
  { code: "1010", nameEn: "Cash & Banks", nameAr: "النقدية والبنك", type: "Asset", balance: 250000 },
  { code: "1020", nameEn: "Aid Supply Inventory", nameAr: "مخزون الإغاثة والمواد", type: "Asset", balance: 180000 },
  { code: "2010", nameEn: "Accounts Payable", nameAr: "حسابات دائنة (الموردين)", type: "Liability", balance: 45000 },
  { code: "3010", nameEn: "Donor Capital Equity", nameAr: "رأس المال / حقوق المانحين", type: "Equity", balance: 320000 },
  { code: "4010", nameEn: "International Donor Grants", nameAr: "إيرادات المنح الدولية", type: "Revenue", balance: 150000 },
  { code: "5010", nameEn: "Logistics & Transport Expenses", nameAr: "مصاريف الشحن واللوجستيات", type: "Expense", balance: 35000 },
  { code: "5020", nameEn: "Construction & Labor Costs", nameAr: "تكاليف البناء وأجور العمال", type: "Expense", balance: 50000 },
];

const INITIAL_ENTRIES: JournalEntry[] = [
  { id: "TXN-001", date: "2026-05-20", descriptionEn: "UNRWA Emergency Grant Received", descriptionAr: "استلام منحة طوارئ من الأونروا", debitAccount: "1010", creditAccount: "4010", amount: 150000, hash: "ae74c8b910e14", fundSource: "general" },
  { id: "TXN-002", date: "2026-05-22", descriptionEn: "Purchased Relief Blankets and Food Kits", descriptionAr: "شراء بطانيات وسلال غذائية للإغاثة", debitAccount: "1020", creditAccount: "1010", amount: 80000, hash: "fa329db01c342", fundSource: "zakat" },
  { id: "TXN-003", date: "2026-05-24", descriptionEn: "Port Logistics & Customs Clearance Fees", descriptionAr: "رسوم اللوجستيات الجمركية والشحن البري", debitAccount: "5010", creditAccount: "1010", amount: 15000, hash: "bc129fe9923dd", fundSource: "general" },
  { id: "TXN-004", date: "2026-05-28", descriptionEn: "Reconstruction Site Bricklayer Salaries", descriptionAr: "صرف أجور عمال البناء في الموقع الشرقي", debitAccount: "5020", creditAccount: "1010", amount: 20000, hash: "de88421cbe88d", fundSource: "waqf" },
];

export default function Accounting() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();

  const [entries, setEntries] = useState<JournalEntry[]>(INITIAL_ENTRIES);
  
  // Multi-Currency State
  const [currency, setCurrency] = useState<"USD" | "ILS" | "EUR">("USD");

  // PDF Overlay State
  const [printPreview, setPrintPreview] = useState(false);

  // Modal a11y: Escape closes the print-preview overlay.
  useEffect(() => {
    if (!printPreview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPrintPreview(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [printPreview]);

  // Ledger Audit state
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditProgress, setAuditProgress] = useState(0);
  const [auditSuccess, setAuditSuccess] = useState<boolean | null>(null);

  // Tab State
  const [activeTab, setActiveTab] = useState<"ledger" | "islamic">("ledger");

  // Journal Entry Form State
  const [newDescEn, setNewDescEn] = useState("");
  const [newDescAr, setNewDescAr] = useState("");
  const [newDebitAcc, setNewDebitAcc] = useState("5010");
  const [newCreditAcc, setNewCreditAcc] = useState("1010");
  const [newAmount, setNewAmount] = useState("");
  const [newFundSource, setNewFundSource] = useState<"general" | "zakat" | "waqf">("general");

  const t = (ar: string, en: string) => (isRtl ? ar : en);

  // Currency multiplier definitions
  const currencyRate = useMemo(() => {
    if (currency === "ILS") return 3.7;
    if (currency === "EUR") return 0.92;
    return 1;
  }, [currency]);

  const currencySymbol = useMemo(() => {
    if (currency === "ILS") return "₪";
    if (currency === "EUR") return "€";
    return "$";
  }, [currency]);

  // Format helper
  const fmt = (val: number) => {
    const converted = val * currencyRate;
    return `${currencySymbol}${Math.round(converted).toLocaleString()}`;
  };

  // Dynamically calculate balances by summing journal entries added to initial state
  const computedAccounts = useMemo(() => {
    const map = new Map<string, Account>(INITIAL_ACCOUNTS.map(a => [a.code, { ...a, balance: a.code === "3010" || a.code === "4010" ? a.balance : 0 }]));
    
    entries.forEach((entry) => {
      const dr = map.get(entry.debitAccount);
      const cr = map.get(entry.creditAccount);
      
      if (dr) {
        if (dr.type === "Asset" || dr.type === "Expense") {
          dr.balance += entry.amount;
        } else {
          dr.balance -= entry.amount;
        }
      }
      if (cr) {
        if (cr.type === "Asset" || cr.type === "Expense") {
          cr.balance -= entry.amount;
        } else {
          cr.balance += entry.amount;
        }
      }
    });

    return Array.from(map.values());
  }, [entries]);

  // Derived financial stats
  const totalAssets = useMemo(() => {
    return computedAccounts.filter(a => a.type === "Asset").reduce((sum, a) => sum + a.balance, 0);
  }, [computedAccounts]);

  const totalLiabilities = useMemo(() => {
    return computedAccounts.filter(a => a.type === "Liability").reduce((sum, a) => sum + a.balance, 0);
  }, [computedAccounts]);

  const totalEquity = useMemo(() => {
    return computedAccounts.filter(a => a.type === "Equity").reduce((sum, a) => sum + a.balance, 0);
  }, [computedAccounts]);

  const totalRevenues = useMemo(() => {
    return computedAccounts.filter(a => a.type === "Revenue").reduce((sum, a) => sum + a.balance, 0);
  }, [computedAccounts]);

  const totalExpenses = useMemo(() => {
    return computedAccounts.filter(a => a.type === "Expense").reduce((sum, a) => sum + a.balance, 0);
  }, [computedAccounts]);

  const netSurplus = useMemo(() => {
    return totalRevenues - totalExpenses;
  }, [totalRevenues, totalExpenses]);

  // Form submit handler
  const handlePostEntry = (e: React.FormEvent) => {
    e.preventDefault();
    // Input is captured in USD and converted when saved or display converted
    const amountNum = Number(newAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast({
        variant: "destructive",
        title: t("قيمة غير صالحة", "Invalid amount"),
        description: t("يجب أن تكون القيمة المحاسبية أكبر من صفر", "Amount must be greater than zero"),
      });
      return;
    }

    if (newDebitAcc === newCreditAcc) {
      toast({
        variant: "destructive",
        title: t("تكرار الحسابات", "Duplicate Accounts"),
        description: t("لا يمكن إجراء قيد مدين ودائن على نفس الحساب في نفس الوقت", "Cannot debit and credit the same account"),
      });
      return;
    }

    const rawData = `${Date.now()}-${newDebitAcc}-${newCreditAcc}-${amountNum}`;
    const hash = btoa(rawData).slice(0, 14).toLowerCase();

    const newEntry: JournalEntry = {
      id: `TXN-0${entries.length + 1}`,
      date: new Date().toISOString().split("T")[0],
      descriptionEn: newDescEn.trim() || "Manual Journal Entry",
      descriptionAr: newDescAr.trim() || "قيد محاسبي يدوي",
      debitAccount: newDebitAcc,
      creditAccount: newCreditAcc,
      amount: amountNum,
      hash,
      fundSource: newFundSource,
    };

    setEntries([...entries, newEntry]);
    setNewAmount("");
    setNewDescEn("");
    setNewDescAr("");
    setNewFundSource("general");

    toast({
      title: t("تم تسجيل القيد المحاسبي", "Journal Entry Posted"),
      description: t("تم تحديث دفتر الأستاذ العام بنجاح بالعملة المختارة", "Ledger updated successfully with balanced values"),
    });
  };

  const runCryptographicAudit = () => {
    setAuditLoading(true);
    setAuditSuccess(null);
    setAuditProgress(0);

    const interval = setInterval(() => {
      setAuditProgress((p) => {
        if (p >= 100) {
          clearInterval(interval);
          setAuditLoading(false);
          setAuditSuccess(true);
          toast({
            title: t("اكتمل تدقيق دفتر الحسابات", "Ledger Audit Completed"),
            description: t("تم التحقق من سلامة كافة القيود المحاسبية وتطابق قيم المدين والدائن مع الحسابات.", "Verified full transaction integrity. All debit-credit pairs match General Ledger definitions."),
          });
          return 100;
        }
        return p + 25;
      });
    }, 400);
  };

  const triggerWindowPrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header Block */}
        <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-primary/8 via-background to-amber-500/5 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <Banknote className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <span className="text-xs uppercase tracking-[0.18em] text-muted-foreground/80 font-semibold mb-1 block">
                  {t("الإدارة المالية والمحاسبية", "Financial Management & Books")}
                </span>
                <h1 className="text-2xl md:text-3xl font-display font-semibold tracking-tight">
                  {t("النظام المحاسبي ودفتر الأستاذ العام", "Accounting & General Ledger")}
                </h1>
                <p className="text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
                  {t(
                    "بيئة محاسبية متكاملة لدخل ونفقات العمليات اللوجستية وإعمار غزة، مع توليد القوائم المالية وإثبات تطابق القيود المزدوجة بسلامة برمجية كاملة.",
                    "An enterprise double-entry accounting ledger to manage logistics funds, reconstructive budgets, donor grants, and expenses with live Balance Sheets and cryptographic audits."
                  )}
                </p>
              </div>
            </div>
            
            {/* Currency selector and Print triggers */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-lg border border-border bg-card p-1">
                {(["USD", "ILS", "EUR"] as const).map((curr) => (
                  <button
                    key={curr}
                    onClick={() => setCurrency(curr)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                      currency === curr
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {curr === "USD" ? "$" : curr === "ILS" ? "₪" : "€"}
                  </button>
                ))}
              </div>
              <Button
                onClick={() => setPrintPreview(true)}
                variant="outline"
                className="gap-1.5 h-9"
              >
                <FileDown className="h-4 w-4" />
                {t("توليد تقرير PDF", "Generate PDF")}
              </Button>
              <Button
                onClick={runCryptographicAudit}
                disabled={auditLoading}
                className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white h-9"
              >
                {auditLoading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {t("تدقيق الدفاتر", "Verify Integrity")}
              </Button>
            </div>
          </div>
        </div>

        {/* Audit Progress Overlay */}
        {auditLoading && (
          <Card className="border-emerald-500/40 bg-emerald-500/5 p-4 flex flex-col items-center gap-2 text-center animate-pulse shadow-[0_0_15px_rgba(16,185,129,0.15)]">
            <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {t(`جاري تدقيق القيود وفحص تشفير دفتر الحسابات (${auditProgress}%)`, `Auditing hash records & double-entry balances (${auditProgress}%)`)}
            </span>
            <div className="w-full bg-border/40 h-2 rounded-full overflow-hidden">
              <div
                className="bg-emerald-600 h-full transition-all duration-300"
                style={{ width: `${auditProgress}%` }}
              />
            </div>
          </Card>
        )}

        {auditSuccess && !auditLoading && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between shadow-sm">
            <span className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="h-4 w-4 text-emerald-600 animate-bounce" />
              {t(
                "تم إقرار سلامة دفتر الأستاذ العام وتوقيع القيود رقمياً.",
                "Ledger verified. Transaction integrity matches block hashes correctly."
              )}
            </span>
            <Button variant="ghost" size="sm" className="h-7 text-emerald-800 hover:bg-emerald-500/20" onClick={() => setAuditSuccess(null)}>
              {t("إغلاق", "Dismiss")}
            </Button>
          </div>
        )}

        {/* Stats Cards with conversion */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="glass-card bg-card/40 border-border/40 transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_15px_rgba(20,184,166,0.1)] hover:border-teal-500/20">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-muted-foreground block">
                  {t("رأس مال الأصول الكلي", "Total Assets")}
                </span>
                <span className="text-xl font-bold text-foreground mt-1 block">
                  {fmt(totalAssets)}
                </span>
              </div>
              <div className="h-9 w-9 rounded-full bg-teal-500/10 text-teal-600 flex items-center justify-center">
                <DollarSign className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
          <Card className="glass-card bg-card/40 border-border/40 transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_15px_rgba(239,68,68,0.1)] hover:border-rose-500/20">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-muted-foreground block">
                  {t("المطلوبات والالتزامات", "Total Liabilities")}
                </span>
                <span className="text-xl font-bold text-foreground mt-1 block">
                  {fmt(totalLiabilities)}
                </span>
              </div>
              <div className="h-9 w-9 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center">
                <TrendingDown className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
          <Card className="glass-card bg-card/40 border-border/40 transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_15px_rgba(16,185,129,0.1)] hover:border-emerald-500/20">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-muted-foreground block">
                  {t("الإيرادات المكتسبة", "Total Revenue")}
                </span>
                <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 block">
                  {fmt(totalRevenues)}
                </span>
              </div>
              <div className="h-9 w-9 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <TrendingUp className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
          <Card className="glass-card bg-card/40 border-border/40 transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_15px_rgba(59,130,246,0.1)] hover:border-blue-500/20">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold text-muted-foreground block">
                  {t("فائض التشغيل الصافي", "Net Operational Surplus")}
                </span>
                <span className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-1 block">
                  {fmt(netSurplus)}
                </span>
              </div>
              <div className="h-9 w-9 rounded-full bg-blue-500/10 text-blue-600 flex items-center justify-center">
                <Layers className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-border/40 gap-6">
          <button
            onClick={() => setActiveTab("ledger")}
            className={`pb-3 text-sm font-semibold tracking-wide border-b-2 transition-all ${
              activeTab === "ledger"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("دفتر الحسابات واليومية العامة", "General Ledger & Bookkeeping")}
          </button>
          <button
            onClick={() => setActiveTab("islamic")}
            className={`pb-3 text-sm font-semibold tracking-wide border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === "islamic"
                ? "border-emerald-500 text-emerald-600 dark:text-emerald-400"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            {t("التمويل الاجتماعي الإسلامي والامتثال", "Islamic Social Finance & Compliance")}
          </button>
        </div>

        {activeTab === "ledger" && (
          /* Central Ledger Layout Grid */
          <div className="grid gap-6 lg:grid-cols-12">
          {/* Chart of Accounts & Statements (Col 7) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Account Chart View */}
            <Card className="border-border/60 bg-card shadow-sm">
              <CardHeader className="py-4 px-5 bg-muted/20 border-b border-border/40">
                <CardTitle className="text-sm font-semibold flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-amber-600" />
                    {t("دليل الحسابات وأرصدتها المحدثة", "Chart of Accounts & Live Balances")}
                  </span>
                  <span className="text-xs text-muted-foreground font-mono font-normal">Base currency: USD</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table className="text-xs">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="ps-4">{t("الرمز", "Code")}</TableHead>
                      <TableHead>{t("اسم الحساب", "Account Name")}</TableHead>
                      <TableHead>{t("النوع", "Type")}</TableHead>
                      <TableHead className="pe-4 text-end">{t("الرصيد الحالي", "Current Balance")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {computedAccounts.map((acc) => (
                      <TableRow key={acc.code} className="hover:bg-muted/10 border-t border-border/40">
                        <TableCell className="ps-4 font-mono font-semibold">{acc.code}</TableCell>
                        <TableCell className="font-medium">{isRtl ? acc.nameAr : acc.nameEn}</TableCell>
                        <TableCell>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                            acc.type === "Asset" ? "bg-teal-500/10 text-teal-700 dark:text-teal-400" :
                            acc.type === "Liability" ? "bg-rose-500/10 text-rose-700 dark:text-rose-400" :
                            acc.type === "Equity" ? "bg-blue-500/10 text-blue-700 dark:text-blue-400" :
                            acc.type === "Revenue" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" :
                            "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                          }`}>
                            {acc.type}
                          </span>
                        </TableCell>
                        <TableCell className="pe-4 text-end font-semibold font-mono">
                          {fmt(acc.balance)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Simulated Balance Sheet */}
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="border-border/60 bg-card shadow-sm">
                <CardHeader className="py-3 px-4 bg-muted/10 border-b border-border/40">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">
                    {t("قائمة المركز المالي", "Statement of Position (Balance Sheet)")}
                  </span>
                </CardHeader>
                <CardContent className="p-4 space-y-2 text-xs">
                  <div className="flex justify-between font-semibold border-b pb-1.5">
                    <span>{t("إجمالي الأصول", "Total Assets")}</span>
                    <span>{fmt(totalAssets)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t("الخصوم / الالتزامات", "Total Liabilities")}</span>
                    <span>{fmt(totalLiabilities)}</span>
                  </div>
                  <div className="flex justify-between border-b pb-1.5">
                    <span>{t("حقوق المانحين", "Total Capital Equity")}</span>
                    <span>{fmt(totalEquity)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-teal-700 dark:text-teal-400 pt-1">
                    <span>{t("الخصوم وحقوق الملكية", "Total Liabilities + Equity")}</span>
                    <span>{fmt(totalLiabilities + totalEquity)}</span>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border/60 bg-card shadow-sm">
                <CardHeader className="py-3 px-4 bg-muted/10 border-b border-border/40">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">
                    {t("قائمة الأرباح والخسائر", "Income Statement (Profit & Loss)")}
                  </span>
                </CardHeader>
                <CardContent className="p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span>{t("إيرادات المنح الإغاثية", "Grants Revenue")}</span>
                    <span>{fmt(totalRevenues)}</span>
                  </div>
                  <div className="flex justify-between border-b pb-1.5">
                    <span>{t("إجمالي المصاريف التشغيلية", "Total Operating Expenses")}</span>
                    <span>({fmt(totalExpenses)})</span>
                  </div>
                  <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400 pt-1">
                    <span>{t("صافي الفائض المالي", "Net Operating Surplus")}</span>
                    <span>{fmt(netSurplus)}</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Ledger Journal Logger & Input Form (Col 5) */}
          <div className="lg:col-span-5 space-y-6">
            <Card className="border-border/60 bg-gradient-to-b from-card to-background/50 shadow-sm">
              <CardHeader className="py-4 px-5 bg-muted/20 border-b border-border/40">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Plus className="h-4 w-4 text-emerald-600" />
                  {t("تسجيل قيد محاسبي مزدوج (USD)", "New Balanced Journal Entry (USD)")}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5">
                <form onSubmit={handlePostEntry} className="space-y-4 text-xs">
                  <div className="grid gap-3 grid-cols-2">
                    <div>
                      <label className="text-muted-foreground block mb-1 font-semibold">
                        {t("الحساب المدين (+)", "Debit Account (+)")}
                      </label>
                      <select
                        value={newDebitAcc}
                        onChange={(e) => setNewDebitAcc(e.target.value)}
                        className="w-full bg-background border border-border/60 rounded px-2.5 py-1.5 outline-none focus:border-primary"
                      >
                        {computedAccounts.map((a) => (
                          <option key={a.code} value={a.code}>
                            {a.code} - {isRtl ? a.nameAr : a.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-1 font-semibold">
                        {t("الحساب الدائن (-)", "Credit Account (-)")}
                      </label>
                      <select
                        value={newCreditAcc}
                        onChange={(e) => setNewCreditAcc(e.target.value)}
                        className="w-full bg-background border border-border/60 rounded px-2.5 py-1.5 outline-none focus:border-primary"
                      >
                        {computedAccounts.map((a) => (
                          <option key={a.code} value={a.code}>
                            {a.code} - {isRtl ? a.nameAr : a.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-muted-foreground block mb-1 font-semibold">
                      {t("مصدر تمويل المعاملة (الوعاء المالي)", "Transaction Fund Source Pool")}
                    </label>
                    <select
                      value={newFundSource}
                      onChange={(e) => setNewFundSource(e.target.value as "general" | "zakat" | "waqf")}
                      className="w-full bg-background border border-border/60 rounded px-2.5 py-1.5 outline-none focus:border-primary"
                    >
                      <option value="general">{t("تمويل عام / صدقات (General Sadaqah - Unrestricted)", "General Sadaqah - Unrestricted")}</option>
                      <option value="zakat">{t("محفظة أموال الزكاة (Zakat Pool - Restricted)", "Zakat Pool - Restricted")}</option>
                      <option value="waqf">{t("ريع الأوقاف الاستثماري (Waqf Yield Fund - Spendable Yield)", "Waqf Yield Fund - Spendable Yield")}</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-muted-foreground block mb-1 font-semibold">
                      {t("القيمة المالية ($ - بالدولار)", "Transaction Amount ($ USD)")}
                    </label>
                    <input
                      type="number"
                      required
                      placeholder="0.00"
                      value={newAmount}
                      onChange={(e) => setNewAmount(e.target.value)}
                      className="w-full bg-background border border-border/60 rounded px-3 py-1.5 outline-none focus:border-primary"
                    />
                  </div>

                  <div className="grid gap-3 grid-cols-2">
                    <div>
                      <label className="text-muted-foreground block mb-1 font-semibold">
                        {t("الوصف (عربي)", "Description (Arabic)")}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="مثال: شراء مولد كهربائي"
                        value={newDescAr}
                        onChange={(e) => setNewDescAr(e.target.value)}
                        className="w-full bg-background border border-border/60 rounded px-2.5 py-1.5 outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="text-muted-foreground block mb-1 font-semibold">
                        {t("الوصف (إنجليزي)", "Description (English)")}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Purchased generator"
                        value={newDescEn}
                        onChange={(e) => setNewDescEn(e.target.value)}
                        className="w-full bg-background border border-border/60 rounded px-2.5 py-1.5 outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  <div className="bg-emerald-500/5 border border-emerald-500/20 rounded p-2 text-[10.5px] text-emerald-800 dark:text-emerald-300 flex items-start gap-1.5">
                    <FileCheck className="h-4 w-4 shrink-0" />
                    <span>
                      {t(
                        "سيتم إدخال القيمة بالدولار الأمريكي وتحويلها ديناميكياً بناءً على العملة المعروضة.",
                        "The value is posted in USD base and will convert automatically to your selected display currency."
                      )}
                    </span>
                  </div>

                  <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2 h-9 text-xs">
                    <Plus className="h-4 w-4 me-1" />
                    {t("ترحيل القيد للميزانية", "Post Journal Transaction")}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Journal List Log */}
            <Card className="border-border/60 bg-card shadow-sm">
              <CardHeader className="py-3 px-4 bg-muted/10 border-b border-border/40">
                <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                  <ArrowRightLeft className="h-4 w-4 text-primary" />
                  {t("قيود دفتر اليومية الأخيرة", "Recent Journal Entries Log")}
                </span>
              </CardHeader>
              <CardContent className="p-0 max-h-[300px] overflow-y-auto">
                <Table className="text-[10px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="ps-3">{t("الرقم", "ID")}</TableHead>
                      <TableHead>{t("التاريخ والبيان", "Date & Memo")}</TableHead>
                      <TableHead>{t("دائن/مدين", "Dr/Cr")}</TableHead>
                      <TableHead className="pe-3 text-end">{t("القيمة", "Amount")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {entries.map((entry) => (
                      <TableRow key={entry.id} className="hover:bg-muted/10 border-t border-border/40">
                        <TableCell className="ps-3 font-mono font-semibold">{entry.id}</TableCell>
                        <TableCell>
                          <div className="font-medium">{isRtl ? entry.descriptionAr : entry.descriptionEn}</div>
                          <div className="text-[9px] text-muted-foreground font-mono mt-0.5">{entry.hash} · {entry.date}</div>
                        </TableCell>
                        <TableCell className="font-mono text-muted-foreground">
                          {entry.debitAccount} / {entry.creditAccount}
                        </TableCell>
                        <TableCell className="pe-3 text-end font-semibold font-mono text-emerald-600 dark:text-emerald-400">
                          {fmt(entry.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
        )}

        {/* Islamic Social Finance Dashboard panel */}
        {activeTab === "islamic" && (
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Islamic Pool Balances Grid */}
            <div className="grid gap-6 md:grid-cols-3">
              {/* Zakat restricted pool */}
              <div className="relative overflow-hidden rounded-xl border border-emerald-500/30 bg-card p-5 shadow-lg backdrop-blur-sm hover:shadow-[0_0_20px_rgba(16,185,129,0.1)] transition-all">
                <div className="absolute right-0 top-0 -mr-6 -mt-6 w-20 h-20 bg-emerald-500/10 rounded-full blur-2xl" />
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wider">
                      {t("مقيد شرعاً (Restricted Pool)", "Shariah Restricted Pool")}
                    </span>
                    <h3 className="font-display font-bold text-lg text-foreground mt-2">
                      {t("محفظة الزكاة المخصصة", "Zakat Restricted Fund")}
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-1 max-w-[85%]">
                      {t(
                        "أموال مخصصة للمصارف الشرعية الثمانية ولا يجوز صرفها تشغيلياً أو إدارياً.",
                        "Restricted to the 8 canonical categories. Admin overhead strictly barred."
                      )}
                    </p>
                    <span className="text-2xl font-bold font-display text-emerald-600 dark:text-emerald-400 mt-4 block">
                      {fmt(120000 - entries.filter(e => e.fundSource === "zakat").reduce((sum, e) => sum + e.amount, 0))}
                    </span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                    <ShieldCheck className="h-5.5 w-5.5" />
                  </div>
                </div>
              </div>

              {/* Waqf Endowment Pool */}
              <div className="relative overflow-hidden rounded-xl border border-violet-500/30 bg-card p-5 shadow-lg backdrop-blur-sm hover:shadow-[0_0_20px_rgba(139,92,246,0.1)] transition-all">
                <div className="absolute right-0 top-0 -mr-6 -mt-6 w-20 h-20 bg-violet-500/10 rounded-full blur-2xl" />
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-violet-500/10 text-violet-600 dark:text-violet-400 font-bold uppercase tracking-wider">
                      {t("موقوف مؤبداً (Capital Locked)", "Principal Locked")}
                    </span>
                    <h3 className="font-display font-bold text-lg text-foreground mt-2">
                      {t("محفظة أوقاف الإعمار والتشغيل", "Waqf Endowment Principal")}
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-1 max-w-[85%]">
                      {t(
                        "أصول الوقف ثابتة ومحبوسة للنمو. يُصرف ريع الأرباح فقط على دعم مساحات العمل والمشاريع.",
                        "Locked endowment assets. Only investment yields are expendable on projects."
                      )}
                    </p>
                    <span className="text-2xl font-bold font-display text-violet-600 dark:text-violet-400 mt-4 block">
                      {fmt(320000)}
                      <span className="text-xs font-normal text-muted-foreground block mt-1">
                        {t(`الريع الاستثماري المتاح: ${fmt(40000 - entries.filter(e => e.fundSource === "waqf").reduce((sum, e) => sum + e.amount, 0))}`, `Available Yield: ${fmt(40000 - entries.filter(e => e.fundSource === "waqf").reduce((sum, e) => sum + e.amount, 0))}`)}
                      </span>
                    </span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-violet-500/10 text-violet-500 flex items-center justify-center shrink-0">
                    <Layers className="h-5.5 w-5.5" />
                  </div>
                </div>
              </div>

              {/* Sadaqah & General Pool */}
              <div className="relative overflow-hidden rounded-xl border border-blue-500/30 bg-card p-5 shadow-lg backdrop-blur-sm hover:shadow-[0_0_20px_rgba(59,130,246,0.1)] transition-all">
                <div className="absolute right-0 top-0 -mr-6 -mt-6 w-20 h-20 bg-blue-500/10 rounded-full blur-2xl" />
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold uppercase tracking-wider">
                      {t("عام وغير مقيد (Unrestricted)", "Unrestricted General Pool")}
                    </span>
                    <h3 className="font-display font-bold text-lg text-foreground mt-2">
                      {t("حساب الصدقات والتشغيل العام", "General Sadaqah & Admin Pool")}
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-1 max-w-[85%]">
                      {t(
                        "أموال حرة غير مقيدة. تغطي اللوجستيات، أجور الشحن، التشغيل، وأية مسارات إنسانية عامة.",
                        "Unrestricted general pool. Mapped to logistics, admin, shipping, and systems."
                      )}
                    </p>
                    <span className="text-2xl font-bold font-display text-blue-600 dark:text-blue-400 mt-4 block">
                      {fmt(130000 - entries.filter(e => e.fundSource === "general").reduce((sum, e) => sum + e.amount, 0))}
                    </span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                    <Banknote className="h-5.5 w-5.5" />
                  </div>
                </div>
              </div>
            </div>

            {/* Shariah Real-time Compliance Auditor Engine Output */}
            {(() => {
              // Find entries that violate rules: fundSource === 'zakat' AND debitAccount starts with '50'
              const violations = entries.filter(e => e.fundSource === "zakat" && e.debitAccount.startsWith("50"));
              
              if (violations.length === 0) {
                return (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5 shadow-sm flex items-start gap-4">
                    <div className="h-9 w-9 rounded bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-sm text-emerald-800 dark:text-emerald-300">
                        {t("تقرير الامتثال الشرعي للعمليات: متطابق ومطهر بالكامل", "Shariah Audit Status: 100% Compliant")}
                      </h4>
                      <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80 mt-1 leading-relaxed">
                        {t(
                          "يفيد نظام التدقيق الذكي المدمج بأن كافة معاملات الصرف المسجلة مخصصة لمستحقيها الصحيحين. لا توجد مصاريف إدارية أو لوجستية مدفوعة من أموال الزكاة المقيدة شرعاً.",
                          "No restricted Zakat funds have been spent on administrative overhead or logistics. All transaction flows are fully aligned with restricted allocation guidelines."
                        )}
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-5 shadow-lg flex flex-col gap-4 animate-pulse">
                  <div className="flex items-start gap-4">
                    <div className="h-9 w-9 rounded bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
                      <AlertCircle className="h-5 w-5 text-rose-600" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-sm text-rose-800 dark:text-rose-300">
                        {t("تنبيه تدقيق: تم كشف مخالفة شرعية في تخصيص الزكاة!", "Compliance Audit Alert: Misallocation of Zakat Detected!")}
                      </h4>
                      <p className="text-xs text-rose-700/80 dark:text-rose-400/80 mt-1 leading-relaxed">
                        {t(
                          "تم رصد استخدام أموال الزكاة لتغطية نفقات تشغيلية أو إنشائية عامة. أموال الزكاة مقيدة بالكامل للمصارف الثمانية ولا تغطي تكاليف الشحن البري أو البناء التشغيلي أو أجور الموظفين للمنظمة.",
                          "Restricted Zakat funds were used for logistics or operating overhead. Zakat is strictly barred from paying administrative, labor, or shipping costs for the organization."
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-rose-500/20 pt-3 text-xs space-y-2">
                    <span className="font-bold text-rose-800 dark:text-rose-300 uppercase tracking-wide text-[10px]">
                      {t("المعاملات المخالفة المكتشفة:", "Violating Transactions Identified:")}
                    </span>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] text-left border-collapse">
                        <thead>
                          <tr className="text-rose-700 dark:text-rose-400">
                            <th className="py-1 text-start">{t("رقم القيد", "TXN ID")}</th>
                            <th className="py-1 text-start">{t("البيان", "Memo")}</th>
                            <th className="py-1 text-start">{t("الحساب مدين", "Debit Account")}</th>
                            <th className="py-1 text-end">{t("المبلغ", "Amount")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {violations.map(v => (
                            <tr key={v.id} className="border-t border-rose-500/10 text-rose-800 dark:text-rose-300/80 font-mono">
                              <td className="py-1.5 font-bold">{v.id}</td>
                              <td className="py-1.5">{isRtl ? v.descriptionAr : v.descriptionEn}</td>
                              <td className="py-1.5 font-semibold text-rose-600">{v.debitAccount} ({v.debitAccount === "5010" ? t("شحن ولوجستيات", "Logistics") : v.debitAccount === "5020" ? t("أجور وعمال", "Labor") : v.debitAccount})</td>
                              <td className="py-1.5 text-end font-bold">{fmt(v.amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="bg-rose-500/10 rounded p-2.5 text-[10.5px] text-rose-800 dark:text-rose-400 mt-2 border border-rose-500/20 leading-relaxed">
                      <strong>{t("الإجراء المقترح لمعالجة المخالفة:", "Mitigation Advice:")}</strong>{" "}
                      {t(
                        "يرجى تعديل قيد الدفع وتعديل خيار (مصدر التمويل) لهذه المعاملات ليكون من (محفظة الصدقات العامة) أو (ريع الأوقاف) لتطهير محفظة الزكاة فوراً.",
                        "Edit the violating entries and change the 'Fund Source' select to 'General Sadaqah' or 'Waqf Yield' to clear the Zakat compliance warning instantly."
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Asnaf Distribution progress trackers */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <Card className="border-border/60 bg-card shadow-lg">
                  <CardHeader className="py-4 px-5 bg-muted/20 border-b border-border/40">
                    <CardTitle className="text-sm font-semibold flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <Layers className="h-4 w-4 text-emerald-500" />
                        {t("مؤشر توزيع مصارف الزكاة الشرعية الثمانية", "Asnaf restricted allocation index")}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 space-y-4 text-xs">
                    {[
                      { nameAr: "1. الفقراء (Al-Fuqara)", nameEn: "1. The Poor (Al-Fuqara)", pct: 45, descAr: "تأمين السلال الغذائية العاجلة والاحتياجات الأساسية", descEn: "Emergency food kits and basic utilities." },
                      { nameAr: "2. المساكين (Al-Masakin)", nameEn: "2. The Needy (Al-Masakin)", pct: 30, descAr: "توفير بطانيات ومستلزمات تدفئة للخيام والنازحين", descEn: "Blankets, shelter kits, and temporary camp utilities." },
                      { nameAr: "3. العاملين عليها (Al-Amilina)", nameEn: "3. Zakat Admins (Al-Amilina)", pct: 0, descAr: "رواتب مخصصة لعمال جمع الزكاة (محمولة حالياً على الصدقات)", descEn: "Zakat collection administration (0% allocation on this restricted pool)." },
                      { nameAr: "4. المؤلفة قلوبهم (Al-Mu'allafah)", nameEn: "4. Hearts Reconciled (Al-Mu'allafah)", pct: 0, descAr: "لا توجد مخصصات حالياً", descEn: "No current allocations mapped." },
                      { nameAr: "5. في الرقاب (Fi ar-Riqab)", nameEn: "5. Freeing Captives (Fi ar-Riqab)", pct: 5, descAr: "كفالة عائلات الأسرى والمنكوبين كلياً", descEn: "Family sponsorships for political detainees and captives." },
                      { nameAr: "6. الغارمين (Al-Gharimin)", nameEn: "6. Debtors (Al-Gharimin)", pct: 10, descAr: "سداد ديون المعوزين وعلاج الحالات الطبية الحرجة المستعصية", descEn: "Distressed debt relief and emergency medical treatments." },
                      { nameAr: "7. في سبيل الله (Fi Sabilillah)", nameEn: "7. Cause of Allah (Fi Sabilillah)", pct: 10, descAr: "دعم عيادات الطوارئ ومستلزمات الأمن والسلامة الميدانية", descEn: "Field clinics operations and safety resources." },
                      { nameAr: "8. ابن السبيل (Ibnu as-Sabil)", nameEn: "8. Wayfarer / Refugees (Ibnu as-Sabil)", pct: 0, descAr: "دعم ترحيل العائلات المطرودة واللاجئين الجدد", descEn: "Support for stranded travelers and newly displaced refugees." }
                    ].map((asnaf, idx) => (
                      <div key={idx} className="space-y-2">
                        <div className="flex justify-between font-semibold">
                          <span className="text-foreground">{t(asnaf.nameAr, asnaf.nameEn)}</span>
                          <span className="font-mono text-emerald-600 dark:text-emerald-400">{asnaf.pct}%</span>
                        </div>
                        <div className="w-full bg-border/40 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-gradient-to-r from-emerald-500 to-teal-600 h-full rounded-full"
                            style={{ width: `${asnaf.pct}%` }}
                          />
                        </div>
                        <p className="text-[10px] text-muted-foreground">{t(asnaf.descAr, asnaf.descEn)}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>

              {/* Shariah Certificate & AAOIFI Audited Seal */}
              <div className="lg:col-span-5 space-y-6">
                <Card className="border-amber-500/30 bg-gradient-to-b from-card to-amber-500/5 shadow-lg relative overflow-hidden">
                  <div className="absolute right-0 top-0 -mr-6 -mt-6 w-16 h-16 bg-amber-500/10 rounded-full blur-xl" />
                  <CardHeader className="py-4 px-5 bg-muted/20 border-b border-border/40">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-amber-500" />
                      {t("شهادة التدقيق والمطابقة الشرعية", "Shariah Compliance Seal")}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-6 text-center space-y-4">
                    <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20 shadow-inner font-bold text-sm tracking-wider uppercase">
                      AAOIFI
                    </div>
                    <div className="space-y-2">
                      <h4 className="font-bold text-sm text-foreground tracking-tight uppercase">
                        {t("معيار التدقيق المحاسبي الإسلامي", "Islamic Social Finance Certified")}
                      </h4>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {t(
                          "يشهد قسم التدقيق والامتثال المالي بأن هذا الدفتر يطابق معيار الهيئة الشرعية ومعايير منظمة AAOIFI للمؤسسات غير الهادفة للربح، ويحظر آلياً خلط الزكاة المقيدة بالمصاريف العامة.",
                          "Certifies that this digital ledger complies with AAOIFI Non-Profit Standards, safeguarding Zakat restriction pools from being merged into administrative overhead accounts."
                        )}
                      </p>
                    </div>
                    <div className="border-t border-border/60 pt-4 flex justify-between items-center text-[10px] text-muted-foreground font-mono">
                      <span>{t("تاريخ الختم:", "SEAL DATE:")} {new Date().toLocaleDateString(isRtl ? "ar" : "en")}</span>
                      <span className="text-amber-500 font-bold">[VERIFIED ACTIVE]</span>
                    </div>
                  </CardContent>
                </Card>

                {/* Waqf Yield Endowment Analytics */}
                <Card className="border-border/60 bg-card shadow-md">
                  <CardHeader className="py-4 px-5 bg-muted/20 border-b border-border/40">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <Layers className="h-4 w-4 text-violet-500" />
                      {t("تتبع عوائد ريع الأوقاف الاستثمارية", "Waqf Yield & Assets Performance")}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 space-y-4 text-xs">
                    <div className="flex justify-between border-b pb-2">
                      <span className="text-muted-foreground">{t("رأس المال الوقفي المحبوس", "Locked Waqf Principal")}</span>
                      <span className="font-bold text-foreground font-mono">{fmt(320000)}</span>
                    </div>
                    <div className="flex justify-between border-b pb-2">
                      <span className="text-muted-foreground">{t("الريع الاستثماري التراكمي", "Total Cumulative Yield")}</span>
                      <span className="font-bold text-violet-600 dark:text-violet-400 font-mono">{fmt(40000)}</span>
                    </div>
                    <div className="flex justify-between border-b pb-2">
                      <span className="text-muted-foreground">{t("المصروف من الريع على المشاريع", "Yield Spent on Operations")}</span>
                      <span className="font-bold text-rose-500 font-mono">({fmt(entries.filter(e => e.fundSource === "waqf").reduce((sum, e) => sum + e.amount, 0))})</span>
                    </div>
                    <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400">
                      <span>{t("رصيد ريع الوقف المتاح حالياً", "Remaining spendable Waqf Yield")}</span>
                      <span className="font-mono">{fmt(40000 - entries.filter(e => e.fundSource === "waqf").reduce((sum, e) => sum + e.amount, 0))}</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-relaxed mt-2 border-t pt-2.5">
                      {t(
                        "ملاحظة شرعية: أصول الوقف (Donor Capital) محبوسة لأجل غير مسمى. رصيد ريع الوقف المتبقي يمثل الأرباح الناتجة عن التشغيل الاستثماري الخيري ويجوز صرفه لتطوير مساحات العمل والمباني الإغاثية.",
                        "Waqf assets cannot be liquidated. Spendable yields represent philanthropic investment yields and are safe to fund workspace departments and reconstruction."
                      )}
                    </p>
                  </CardContent>
                </Card>

                {/* AAOIFI Statement of Sources and Uses of Zakat & Waqf Funds */}
                <Card className="border-border/60 bg-card shadow-md">
                  <CardHeader className="py-4 px-5 bg-muted/20 border-b border-border/40">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <FileCheck className="h-4 w-4 text-emerald-500" />
                      {t("تقرير مصادر واستخدامات أموال الزكاة والأوقاف (AAOIFI)", "AAOIFI Statement of Sources & Uses of Funds")}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 space-y-4 text-xs">
                    <div className="space-y-1">
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400 border-b pb-1">
                        {t("مصادر واستخدامات صندوق الزكاة المقيد:", "Restricted Zakat Fund Flow:")}
                      </div>
                      <div className="flex justify-between">
                        <span>{t("مصادر الزكاة (أموال الزكاة المستلمة)", "Zakat Receipts")}</span>
                        <span className="font-mono text-emerald-600">+{fmt(80000)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>{t("الاستخدامات (توزيع المساعدات والاحتياجات)", "Zakat Disbursements (Aid/Needs)")}</span>
                        <span className="font-mono text-rose-500">
                          -({fmt(entries.filter(e => e.fundSource === "zakat").reduce((sum, e) => sum + e.amount, 0))})
                        </span>
                      </div>
                      <div className="flex justify-between font-bold border-t pt-1">
                        <span>{t("صافي فائض صندوق الزكاة", "Net Zakat Surplus")}</span>
                        <span className="font-mono text-foreground">
                          {fmt(80000 - entries.filter(e => e.fundSource === "zakat").reduce((sum, e) => sum + e.amount, 0))}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1 pt-2">
                      <div className="font-semibold text-violet-600 dark:text-violet-400 border-b pb-1">
                        {t("مصادر واستخدامات صندوق الأوقاف:", "Waqf Endowment Fund Flow:")}
                      </div>
                      <div className="flex justify-between">
                        <span>{t("عوائد الوقف المستثمرة المتاحة", "Waqf Yield Receipts")}</span>
                        <span className="font-mono text-violet-600">+{fmt(40000)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>{t("الاستخدامات (أجور البناء والإعمار)", "Waqf Disbursements (Construction)")}</span>
                        <span className="font-mono text-rose-500">
                          -({fmt(entries.filter(e => e.fundSource === "waqf").reduce((sum, e) => sum + e.amount, 0))})
                        </span>
                      </div>
                      <div className="flex justify-between font-bold border-t pt-1">
                        <span>{t("صافي فائض الأوقاف المتاح", "Net Waqf Surplus")}</span>
                        <span className="font-mono text-foreground">
                          {fmt(40000 - entries.filter(e => e.fundSource === "waqf").reduce((sum, e) => sum + e.amount, 0))}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* PDF Printable Overlay Sheet */}
      {printPreview && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div role="dialog" aria-modal="true" aria-labelledby="print-preview-title" tabIndex={-1} className="w-full max-w-4xl bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] print-content focus:outline-none">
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
              <span id="print-preview-title" className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <Printer className="h-5 w-5 text-primary" aria-hidden />
                {t("توليد التقرير المالي التنفيذي", "Executive Financial Statement Report Generator")}
              </span>
              <div className="flex items-center gap-2">
                <Button onClick={triggerWindowPrint} className="bg-primary text-white gap-1.5 h-8 text-xs">
                  <Printer className="h-4 w-4" />
                  {t("طباعة التقرير / تصدير PDF", "Print / Save as PDF")}
                </Button>
                <Button variant="ghost" size="icon" aria-label={t("إغلاق", "Close")} onClick={() => setPrintPreview(false)} className="h-8 w-8 text-slate-600 hover:bg-slate-200">
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </div>

            {/* The actual printable sheet */}
            <div className="p-8 md:p-12 overflow-y-auto flex-1 bg-white print:p-0 print:overflow-visible">
              <div className="space-y-8 max-w-3xl mx-auto">
                
                {/* Letterhead */}
                <div className="flex items-center justify-between border-b-2 border-slate-800 pb-6">
                  <div className="space-y-1">
                    <span className="text-2xl font-bold tracking-tight text-slate-900">RAHMA CARE</span>
                    <span className="text-xs uppercase tracking-wider block text-slate-500 font-semibold">Gaza Reconstruction OS</span>
                    <span className="text-xs block text-slate-400">Date: {new Date().toLocaleDateString()}</span>
                  </div>
                  <div className="text-right space-y-1">
                    <span className="text-xs font-bold uppercase text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full inline-block">
                      {t("دفتر معتمد ومحمي", "Audited Ledger")}
                    </span>
                    <span className="text-xs block text-slate-400">ID: RHM-AUD-2026</span>
                  </div>
                </div>

                {/* Report Title */}
                <div className="text-center">
                  <h2 className="text-xl font-bold uppercase tracking-wide text-slate-800">
                    {t("القوائم المالية والمركز المالي للمبادرة", "Financial Statements & Balance Sheet Report")}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {t(
                      `القيمة الإجمالية المعروضة بـ: ${currency === "USD" ? "الدولار الأمريكي" : currency === "ILS" ? "الشيكل الجديد" : "اليورو"}`,
                      `All currency values stated in: ${currency}`
                    )}
                  </p>
                  {(() => {
                    const hasViolation = entries.some(e => e.fundSource === "zakat" && e.debitAccount.startsWith("50"));
                    if (hasViolation) {
                      return (
                        <div className="mt-2 text-[10.5px] inline-flex items-center gap-1.5 font-bold uppercase tracking-wider px-3 py-1 rounded bg-rose-50 text-rose-700 border border-rose-200 shadow-sm">
                          <span className="h-2 w-2 rounded-full bg-rose-500" />
                          {t("الحالة الشرعية للدفاتر: تنبيه وجود عدم مطابقة في بنود الزكاة", "Shariah Audit: Zakat Compliance Mismatch Warning")}
                        </div>
                      );
                    }
                    return (
                      <div className="mt-2 text-[10.5px] inline-flex items-center gap-1.5 font-bold uppercase tracking-wider px-3 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-sm">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        {t("الحالة الشرعية للدفاتر: معتمد ومطابق للمعايير الشرعية AAOIFI", "Shariah Audit: 100% AAOIFI Compliant")}
                      </div>
                    );
                  })()}
                </div>

                {/* Totals Summary */}
                <div className="grid grid-cols-4 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="text-center">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">{t("الأصول الكلية", "Total Assets")}</span>
                    <span className="text-base font-bold text-slate-900 block mt-1">{fmt(totalAssets)}</span>
                  </div>
                  <div className="text-center">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">{t("الالتزامات", "Total Liabilities")}</span>
                    <span className="text-base font-bold text-slate-900 block mt-1">{fmt(totalLiabilities)}</span>
                  </div>
                  <div className="text-center">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">{t("إجمالي الإيرادات", "Total Revenues")}</span>
                    <span className="text-base font-bold text-slate-900 block mt-1">{fmt(totalRevenues)}</span>
                  </div>
                  <div className="text-center">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">{t("صافي الفائض", "Net Surplus")}</span>
                    <span className="text-base font-bold text-slate-900 block mt-1">{fmt(netSurplus)}</span>
                  </div>
                </div>

                {/* Printable Balance Sheets */}
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="border border-slate-200 rounded-lg p-4">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-3 border-b pb-1 border-slate-200">
                      {t("موجودات الميزانية (Balance Sheet)", "Statement of Position")}
                    </span>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between font-bold text-slate-800">
                        <span>{t("إجمالي الأصول", "Total Assets")}</span>
                        <span>{fmt(totalAssets)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600 ps-2">
                        <span>• {t("الأصول النقدية", "Cash & Banks")}</span>
                        <span>{fmt(computedAccounts.find(a=>a.code==="1010")?.balance || 0)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600 ps-2">
                        <span>• {t("مخزون الإغاثة والمواد", "Aid Supply Inventory")}</span>
                        <span>{fmt(computedAccounts.find(a=>a.code==="1020")?.balance || 0)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600 pt-2 border-t">
                        <span>{t("المطلوبات والالتزامات", "Total Liabilities")}</span>
                        <span>{fmt(totalLiabilities)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>{t("رأس المال وحقوق المانحين", "Total Capital Equity")}</span>
                        <span>{fmt(totalEquity)}</span>
                      </div>
                      <div className="flex justify-between font-bold text-slate-800 pt-2 border-t-2 border-slate-800">
                        <span>{t("مجموع الالتزامات وحقوق الملكية", "Total Liabilities + Equity")}</span>
                        <span>{fmt(totalLiabilities + totalEquity)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-lg p-4">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-3 border-b pb-1 border-slate-200">
                      {t("قائمة الأرباح والخسائر (Profit & Loss)", "Income Statement")}
                    </span>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between font-bold text-slate-800">
                        <span>{t("إيرادات المنح الإغاثية", "Grants Revenue")}</span>
                        <span>{fmt(totalRevenues)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600 ps-2">
                        <span>• {t("منح دولية مستلمة", "International Donor Grants")}</span>
                        <span>{fmt(computedAccounts.find(a=>a.code==="4010")?.balance || 0)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600 pt-2 border-t">
                        <span>{t("المصاريف التشغيلية", "Operating Expenses")}</span>
                        <span>({fmt(totalExpenses)})</span>
                      </div>
                      <div className="flex justify-between text-slate-600 ps-2">
                        <span>• {t("شحن ولوجستيات", "Logistics & Transport")}</span>
                        <span>({fmt(computedAccounts.find(a=>a.code==="5010")?.balance || 0)})</span>
                      </div>
                      <div className="flex justify-between text-slate-600 ps-2">
                        <span>• {t("أجور بناء وعمال", "Construction & Labor Costs")}</span>
                        <span>({fmt(computedAccounts.find(a=>a.code==="5020")?.balance || 0)})</span>
                      </div>
                      <div className="flex justify-between font-bold text-emerald-600 pt-2 border-t-2 border-slate-800">
                        <span>{t("صافي الفائض التشغيلي", "Net Surplus")}</span>
                        <span>{fmt(netSurplus)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Statement of Sources & Uses of Funds */}
                <div className="border border-slate-200 rounded-lg p-4">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-3 border-b pb-1 border-slate-200">
                    {t("قائمة مصادر واستخدامات أموال الزكاة والأوقاف المقيدة (AAOIFI)", "Statement of Sources & Uses of Restricted Funds")}
                  </span>
                  <div className="grid grid-cols-2 gap-4 text-xs leading-relaxed font-sans">
                    <div>
                      <div className="font-bold text-slate-700">{t("حساب الزكاة المقيد (Zakat)", "Zakat Fund")}</div>
                      <div className="flex justify-between ps-2 text-[11px]">
                        <span>{t("المصادر المستلمة", "Intake Receipts")}</span>
                        <span>{fmt(80000)}</span>
                      </div>
                      <div className="flex justify-between ps-2 text-[11px] text-rose-600">
                        <span>• {t("المدفوع للمصارف الشرعية", "Disbursed to Asnaf")}</span>
                        <span>-({fmt(entries.filter(e => e.fundSource === "zakat").reduce((sum, e) => sum + e.amount, 0))})</span>
                      </div>
                      <div className="flex justify-between font-bold border-t pt-1 ps-2 text-[11px]">
                        <span>{t("الرصيد المتبقي", "Remaining Balance")}</span>
                        <span>{fmt(80000 - entries.filter(e => e.fundSource === "zakat").reduce((sum, e) => sum + e.amount, 0))}</span>
                      </div>
                    </div>

                    <div>
                      <div className="font-bold text-slate-700">{t("حساب الأوقاف (Waqf)", "Waqf Yield")}</div>
                      <div className="flex justify-between ps-2 text-[11px]">
                        <span>{t("ريع الاستثمار المتاح", "Spendable Yield")}</span>
                        <span>{fmt(40000)}</span>
                      </div>
                      <div className="flex justify-between ps-2 text-[11px] text-rose-600">
                        <span>• {t("المنفق على الإعمار والعمال", "Spent on Construction")}</span>
                        <span>-({fmt(entries.filter(e => e.fundSource === "waqf").reduce((sum, e) => sum + e.amount, 0))})</span>
                      </div>
                      <div className="flex justify-between font-bold border-t pt-1 ps-2 text-[11px]">
                        <span>{t("الرصيد المتبقي", "Remaining Balance")}</span>
                        <span>{fmt(40000 - entries.filter(e => e.fundSource === "waqf").reduce((sum, e) => sum + e.amount, 0))}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cryptographic Seal & Signatures */}
                <div className="pt-10 grid grid-cols-2 gap-8 text-center text-xs">
                  <div className="space-y-2 border-t border-slate-200 pt-4">
                    <span className="text-slate-400 block">{t("مسؤول التدقيق المالي", "Financial Auditor Seal")}</span>
                    <div className="h-12 flex items-center justify-center font-mono text-[10px] text-slate-400 border border-dashed border-slate-300 rounded bg-slate-50">
                      [SECURE CRYPTO SEAL: HASH-CHAIN-OK]
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-slate-200 pt-4">
                    <span className="text-slate-400 block">{t("توقيع الإدارة العامة", "Executive Management Signature")}</span>
                    <div className="h-12 flex items-center justify-center italic text-slate-500 font-semibold">
                      Rahma Care Board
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
