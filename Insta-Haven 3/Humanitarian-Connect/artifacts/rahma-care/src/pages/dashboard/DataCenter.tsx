import React, { useState, useMemo, useRef } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  FileSpreadsheet,
  Download,
  Upload,
  Plus,
  Trash2,
  Sparkles,
  Calculator,
  RefreshCw,
  Search,
  Check,
  AlertCircle,
  HelpCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type CellValue = string | number;
type RowData = Record<string, CellValue>;

interface ColumnMeta {
  key: string;
  labelEn: string;
  labelAr: string;
  type: "text" | "number";
  formula?: string; // e.g. "quantity * unitPrice"
}

// Seed mock data for Reconstruction and Shelter Budgets
const INITIAL_COLUMNS: ColumnMeta[] = [
  { key: "id", labelEn: "Item ID", labelAr: "رمز البند", type: "text" },
  { key: "description", labelEn: "Description", labelAr: "الوصف", type: "text" },
  { key: "category", labelEn: "Category", labelAr: "الفئة", type: "text" },
  { key: "quantity", labelEn: "Quantity", labelAr: "الكمية", type: "number" },
  { key: "unitPrice", labelEn: "Unit Price ($)", labelAr: "سعر الوحدة ($)", type: "number" },
  { key: "total", labelEn: "Total ($)", labelAr: "الإجمالي ($)", type: "number", formula: "quantity * unitPrice" },
];

const INITIAL_ROWS: RowData[] = [
  { id: "REC-001", description: "Portland Cement (Tons)", category: "Building Material", quantity: 150, unitPrice: 90, total: 13500 },
  { id: "REC-002", description: "Steel Rebar (Tons)", category: "Structural Steel", quantity: 80, unitPrice: 650, total: 52000 },
  { id: "REC-003", description: "Aggregates (Cubic Meters)", category: "Building Material", quantity: 500, unitPrice: 22, total: 11000 },
  { id: "REC-004", description: "Water Sanitation Pipes (m)", category: "Infrastructure", quantity: 1200, unitPrice: 15, total: 18000 },
  { id: "REC-005", description: "Heavy Excavator Rental (hrs)", category: "Machinery", quantity: 200, unitPrice: 75, total: 15000 },
  { id: "REC-006", description: "Structural Engineer (Man-days)", category: "Labor", quantity: 45, unitPrice: 250, total: 11250 },
  { id: "REC-007", description: "Bricklayers & Laborers (Days)", category: "Labor", quantity: 300, unitPrice: 40, total: 12000 },
];

export default function DataCenter() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [columns, setColumns] = useState<ColumnMeta[]>(INITIAL_COLUMNS);
  const [rows, setRows] = useState<RowData[]>(INITIAL_ROWS);
  const [editingCell, setEditingCell] = useState<{ rowIndex: number; colKey: string } | null>(null);
  const [editValue, setEditValue] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  
  // AI Panel state
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResponses, setAiResponses] = useState<Array<{ role: "user" | "assistant"; text: string }>>([
    {
      role: "assistant",
      text: isRtl
        ? "أهلاً بك في نظام تحليلات أثير الذكي. يمكنني إضافة بنود جديدة، تعديل الأسعار، أو الكشف عن الأخطاء الحسابية في هذا الجدول. ماذا تريد مني أن أفعل؟"
        : "Welcome to Ather Data Intelligence. I can append new items, optimize unit prices, or find anomalies in this spreadsheet. What would you like to analyze?",
    },
  ]);

  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const getCellLabel = (key: string, val: CellValue) => {
    const strVal = String(val);
    if (key === "category") {
      const mapping: Record<string, { en: string; ar: string }> = {
        "Building Material": { en: "Building Material", ar: "مواد بناء" },
        "Structural Steel": { en: "Structural Steel", ar: "حديد تسليح" },
        "Infrastructure": { en: "Infrastructure", ar: "بنية تحتية" },
        "Machinery": { en: "Machinery", ar: "آليات ومعدات" },
        "Labor": { en: "Labor", ar: "أجور وعمالة" },
        "Shelter": { en: "Shelter", ar: "مأوى وإيواء" },
        "Materials": { en: "Materials", ar: "مواد عامة" },
        "General": { en: "General", ar: "عام" },
      };
      return isRtl ? (mapping[strVal]?.ar || strVal) : (mapping[strVal]?.en || strVal);
    }
    if (key === "description") {
      const mapping: Record<string, { en: string; ar: string }> = {
        "Portland Cement (Tons)": { en: "Portland Cement (Tons)", ar: "أسمنت بورتلاندي (طن)" },
        "Steel Rebar (Tons)": { en: "Steel Rebar (Tons)", ar: "حديد تسليح إنشائي (طن)" },
        "Aggregates (Cubic Meters)": { en: "Aggregates (Cubic Meters)", ar: "رمل وحصى (متر مكعب)" },
        "Water Sanitation Pipes (m)": { en: "Water Sanitation Pipes (m)", ar: "أنابيب مياه وصرف صحي (متر)" },
        "Heavy Excavator Rental (hrs)": { en: "Heavy Excavator Rental (hrs)", ar: "إيجار جرافة ثقيلة (ساعة)" },
        "Structural Engineer (Man-days)": { en: "Structural Engineer (Man-days)", ar: "مهندس إنشائي (يوم عمل)" },
        "Bricklayers & Laborers (Days)": { en: "Bricklayers & Laborers (Days)", ar: "بناؤون وعمال مهرة (يوم)" },
        "Modular Prefab Shelters": { en: "Modular Prefab Shelters", ar: "وحدات سكنية جاهزة (كرفانات)" },
        "وحدات سكنية جاهزة (كرفانات)": { en: "Modular Prefab Shelters", ar: "وحدات سكنية جاهزة (كرفانات)" },
        "New Item": { en: "New Item", ar: "بند جديد" },
        "بند جديد": { en: "New Item", ar: "بند جديد" },
      };
      return isRtl ? (mapping[strVal]?.ar || strVal) : (mapping[strVal]?.en || strVal);
    }
    return strVal;
  };

  // Recalculate any formulas
  const calculateRowTotal = (row: RowData, cols: ColumnMeta[]): RowData => {
    const updated = { ...row };
    cols.forEach((col) => {
      if (col.formula) {
        if (col.formula === "quantity * unitPrice") {
          const qty = Number(updated.quantity) || 0;
          const price = Number(updated.unitPrice) || 0;
          updated[col.key] = qty * price;
        }
      }
    });
    return updated;
  };

  const processedRows = useMemo(() => {
    return rows.map((row) => calculateRowTotal(row, columns));
  }, [rows, columns]);

  // Totals calculations
  const totalBudget = useMemo(() => {
    return processedRows.reduce((sum, r) => sum + (Number(r.total) || 0), 0);
  }, [processedRows]);

  const totalItems = useMemo(() => {
    return processedRows.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
  }, [processedRows]);

  const categoryTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    processedRows.forEach((r) => {
      const cat = String(r.category || "Other");
      const val = Number(r.total) || 0;
      totals[cat] = (totals[cat] || 0) + val;
    });
    return Object.entries(totals).map(([name, value]) => ({ name, value }));
  }, [processedRows]);


  // Filtering
  const filteredRows = useMemo(() => {
    if (!searchQuery) return processedRows;
    const q = searchQuery.toLowerCase();
    return processedRows.filter((r) =>
      Object.entries(r).some(([key, val]) => {
        const translatedVal = getCellLabel(key, val).toLowerCase();
        const originalVal = String(val).toLowerCase();
        return originalVal.includes(q) || translatedVal.includes(q);
      })
    );
  }, [processedRows, searchQuery, isRtl]);

  // Cell Editing
  const startEdit = (rowIndex: number, colKey: string, currentValue: CellValue) => {
    const col = columns.find((c) => c.key === colKey);
    if (col?.formula) return; // Do not edit calculated fields
    setEditingCell({ rowIndex, colKey });
    setEditValue(String(currentValue));
  };

  const saveCell = () => {
    if (!editingCell) return;
    const { rowIndex, colKey } = editingCell;
    const col = columns.find((c) => c.key === colKey);
    
    let parsedVal: CellValue = editValue;
    if (col?.type === "number") {
      parsedVal = editValue === "" ? 0 : Number(editValue);
      if (isNaN(parsedVal)) parsedVal = 0;
    }

    const updatedRows = [...rows];
    updatedRows[rowIndex] = {
      ...updatedRows[rowIndex],
      [colKey]: parsedVal,
    };

    setRows(updatedRows);
    setEditingCell(null);
    toast({
      title: t("تم تحديث الخلية", "Cell updated"),
      description: t(`تم حفظ القيمة بنجاح لـ ${colKey}`, `Value saved for ${colKey}`),
    });
  };

  // Add row
  const handleAddRow = () => {
    const newRow: RowData = {
      id: `REC-0${rows.length + 1}`,
      description: t("بند جديد", "New Item"),
      category: t("مواد", "Materials"),
      quantity: 1,
      unitPrice: 10,
      total: 10,
    };
    setRows([...rows, newRow]);
  };

  // Delete row
  const handleDeleteRow = (index: number) => {
    const updated = rows.filter((_, i) => i !== index);
    setRows(updated);
  };

  // Export CSV
  const handleExportCSV = () => {
    const headers = columns.map((c) => isRtl ? c.labelAr : c.labelEn).join(",");
    const csvRows = processedRows.map((row) =>
      columns.map((col) => `"${String(row[col.key] || "").replace(/"/g, '""')}"`).join(",")
    );
    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [headers, ...csvRows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `BuildersPalestine_DataCenter_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // CSV Import
  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
      if (lines.length < 2) return;

      // Simple CSV parser
      const newRows: RowData[] = [];
      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split(",").map(val => val.replace(/^"|"$/g, "").trim());
        if (parts.length >= 5) {
          newRows.push({
            id: parts[0] || `IMP-0${i}`,
            description: parts[1] || "Imported Item",
            category: parts[2] || "General",
            quantity: Number(parts[3]) || 0,
            unitPrice: Number(parts[4]) || 0,
            total: (Number(parts[3]) || 0) * (Number(parts[4]) || 0),
          });
        }
      }

      if (newRows.length > 0) {
        setRows(newRows);
        toast({
          title: t("تم استيراد البيانات", "Data Imported"),
          description: t(`تم تحميل ${newRows.length} بند بنجاح`, `Successfully loaded ${newRows.length} items`),
        });
      }
    };
    reader.readAsText(file);
  };

  // AI Copilot Action Simulation
  const handleAiCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;

    const promptText = aiPrompt.trim();
    setAiPrompt("");
    setAiResponses((prev) => [...prev, { role: "user", text: promptText }]);
    setAiLoading(true);

    setTimeout(() => {
      let aiText = "";
      const lowerPrompt = promptText.toLowerCase();

      if (lowerPrompt.includes("cement") || lowerPrompt.includes("إسمنت") || lowerPrompt.includes("اسمنت")) {
        // AI command to double cement supply
        const updated = rows.map((r) => {
          if (String(r.description).toLowerCase().includes("cement")) {
            return { ...r, quantity: Number(r.quantity) * 2 };
          }
          return r;
        });
        setRows(updated);
        aiText = isRtl
          ? "أثير AI: لقد قمت بمضاعفة كمية الإسمنت المطلوبة في الجدول تلقائياً لتصل إلى 300 طن لتلبية احتياجات الصب السريعة."
          : "Ather AI: I have automatically doubled the Cement quantity in the sheet to 300 Tons to cover fast structural demands.";
      } else if (lowerPrompt.includes("optimize") || lowerPrompt.includes("تحسين") || lowerPrompt.includes("توفير")) {
        // AI command to reduce price by 10%
        const updated = rows.map((r) => ({
          ...r,
          unitPrice: Math.round(Number(r.unitPrice) * 0.9 * 100) / 100,
        }));
        setRows(updated);
        aiText = isRtl
          ? "أثير AI: قمت بتخفيض أسعار الوحدات بنسبة 10% لمحاكاة مفاوضات الموردين والشراء الجماعي. تم تحديث الميزانية بالكامل."
          : "Ather AI: Optimized! Reduced unit prices by 10% to simulate bulk vendor negotiation. Total budgets have been recalculated.";
      } else if (lowerPrompt.includes("add") || lowerPrompt.includes("إضافة") || lowerPrompt.includes("اضافة")) {
        // AI adds modular shelters
        const newRow: RowData = {
          id: "REC-008",
          description: isRtl ? "وحدات سكنية جاهزة (كرفانات)" : "Modular Prefab Shelters",
          category: "Shelter",
          quantity: 120,
          unitPrice: 1500,
          total: 180000,
        };
        setRows([...rows, newRow]);
        aiText = isRtl
          ? "أثير AI: تم إدراج بند جديد مخصص لـ 'الوحدات السكنية الجاهزة' (120 وحدة بسعر 1,500$ للوحدة، إجمالي 180,000$) لتأمين النازحين."
          : "Ather AI: Inserted a new line item for 'Modular Prefab Shelters' (120 units at $1,500 each, totaling $180,000) for displaced families.";
      } else {
        aiText = isRtl
          ? `أثير AI: قمت بتحليل طلبك: "${promptText}". الجدول حالياً يحتوي على ${rows.length} بند بإجمالي ميزانية تبلغ $${totalBudget.toLocaleString()}. لا تتردد في طلب عمليات حسابية محددة.`
          : `Ather AI: Understood. Checked your query: "${promptText}". The spreadsheet contains ${rows.length} line items totaling $${totalBudget.toLocaleString()}. Tell me to optimize, double quantities, or append materials.`;
      }

      setAiResponses((prev) => [...prev, { role: "assistant", text: aiText }]);
      setAiLoading(false);
    }, 1200);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header Block */}
        <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-primary/8 via-background to-teal-500/5 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <span className="text-xs uppercase tracking-[0.18em] text-muted-foreground/80 font-semibold mb-1 block">
                  {t("إدارة الجداول والميزانيات", "Enterprise Spreadsheet Workspace")}
                </span>
                <h1 className="text-2xl md:text-3xl font-display font-semibold tracking-tight">
                  {t("مركز البيانات المتقدم", "Spreadsheet Data Center")}
                </h1>
                <p className="text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
                  {t(
                    "بوابة إكسل سحابية مدمجة لإدارة كميات البناء، الميزانيات، وحساب التكاليف بشكل فوري وتفاعلي، مدعومة بتحليلات الذكاء الاصطناعي والاستيراد التصديري.",
                    "An embedded cloud-grade spreadsheet environment to manage construction materials, quantities, and budgets interactively with live formulas and AI copilot integrations."
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="file"
                accept=".csv"
                ref={fileInputRef}
                onChange={handleImportCSV}
                className="hidden"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5 h-9"
              >
                <Upload className="h-4 w-4" />
                {t("استيراد CSV", "Import CSV")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                className="gap-1.5 h-9"
              >
                <Download className="h-4 w-4" />
                {t("تصدير CSV", "Export CSV")}
              </Button>
            </div>
          </div>
        </div>

        {/* Dynamic Metric cards */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="glass-card bg-card/40 border-border/40">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-muted-foreground block">
                  {t("إجمالي الميزانية المرصودة", "Total Allocated Budget")}
                </span>
                <span className="text-2xl font-bold text-foreground mt-1 block">
                  ${totalBudget.toLocaleString()}
                </span>
              </div>
              <div className="h-10 w-10 rounded-full bg-teal-500/10 text-teal-600 flex items-center justify-center">
                <Calculator className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
          <Card className="glass-card bg-card/40 border-border/40">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-muted-foreground block">
                  {t("إجمالي المواد المطلوبة", "Total Material Quantity")}
                </span>
                <span className="text-2xl font-bold text-foreground mt-1 block">
                  {totalItems.toLocaleString()}
                </span>
              </div>
              <div className="h-10 w-10 rounded-full bg-blue-500/10 text-blue-600 flex items-center justify-center">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
          <Card className="glass-card bg-card/40 border-border/40">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-muted-foreground block">
                  {t("حالة الصيغ الرياضية", "Formula Engine Status")}
                </span>
                <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-1.5 flex items-center gap-1.5">
                  <Check className="h-4 w-4" />
                  {t("صيغ تلقائية نشطة", "Dynamic Recalc Active")}
                </span>
              </div>
              <div className="h-10 w-10 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <RefreshCw className="h-5 w-5 animate-spin" style={{ animationDuration: '6s' }} />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Interface Layout Grid */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Spreadsheet Area (Col Span 8) */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={t("بحث في ورقة العمل...", "Search sheet...")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-background border border-border/60 rounded-md ps-9 pe-3 py-1.5 text-sm outline-none focus:border-primary"
                />
              </div>
              <Button onClick={handleAddRow} className="gap-1 h-9">
                <Plus className="h-4 w-4" />
                {t("إضافة بند جديد", "Add Row")}
              </Button>
            </div>

            {/* Grid Container */}
            <div className="rounded-xl border border-border/60 bg-card overflow-x-auto shadow-sm">
              <Table className="min-w-[700px] text-sm">
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    {columns.map((col) => (
                      <TableHead key={col.key} className="px-3 py-2 text-start font-semibold text-muted-foreground">
                        {isRtl ? col.labelAr : col.labelEn}
                        {col.formula && <span className="text-[10px] text-teal-600 dark:text-teal-400 ms-1 block font-normal">(fx)</span>}
                      </TableHead>
                    ))}
                    <TableHead className="w-12 px-3 py-2 text-end"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={columns.length + 1} className="p-8 text-center text-muted-foreground">
                        {t("لا توجد بيانات مطابقة للبحث", "No matching data found")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRows.map((row, rIndex) => (
                      <TableRow key={rIndex} className="hover:bg-muted/15 border-t border-border/40 transition-colors duration-150">
                        {columns.map((col) => {
                          const isEditing = editingCell?.rowIndex === rIndex && editingCell?.colKey === col.key;
                          const hasFormula = !!col.formula;
                          return (
                            <TableCell
                              key={col.key}
                              className={`px-3 py-2.5 font-medium relative transition-all duration-200 ${
                                hasFormula
                                  ? "bg-teal-500/5 text-teal-700 dark:text-teal-400"
                                  : "cursor-pointer hover:bg-teal-500/10 hover:shadow-[inset_0_0_8px_rgba(20,184,166,0.15)] focus-within:ring-2 focus-within:ring-teal-500"
                              }`}
                              onClick={() => !hasFormula && startEdit(rIndex, col.key, row[col.key])}
                            >
                              {isEditing ? (
                                <input
                                  type={col.type === "number" ? "number" : "text"}
                                  value={editValue}
                                  autoFocus
                                  onChange={(e) => setEditValue(e.target.value)}
                                  onBlur={saveCell}
                                  onKeyDown={(e) => e.key === "Enter" && saveCell()}
                                  className="absolute inset-0 w-full h-full bg-background border border-teal-500 px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-teal-500 text-foreground"
                                />
                              ) : (
                                <span>
                                  {col.type === "number"
                                    ? Number(row[col.key] || 0).toLocaleString()
                                    : getCellLabel(col.key, row[col.key])}
                                </span>
                              )}
                            </TableCell>
                          );
                        })}
                        <TableCell className="px-3 py-2.5 text-end">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            onClick={() => handleDeleteRow(rIndex)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                  {/* Summary Rows */}
                  <TableRow className="bg-muted/30 font-bold border-t-2 border-border">
                    <TableCell colSpan={3} className="px-3 py-3 text-start">
                      {t("المجموع الكلي", "GRAND TOTAL")}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-start">
                      {totalItems.toLocaleString()}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-start">—</TableCell>
                    <TableCell className="px-3 py-3 text-start bg-teal-500/10 text-teal-800 dark:text-teal-400">
                      ${totalBudget.toLocaleString()}
                    </TableCell>
                    <TableCell className="px-3 py-3"></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
            
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground p-1">
              <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <span>{t("انقر نقراً مزدوجاً على أي خلية خالية من الصيغ الحسابية لتعديل قيمتها مباشرة.", "Click on any non-formula cell to edit its value directly.")}</span>
            </div>
          </div>

          {/* AI Copilot Sidepanel (Col Span 4) */}
          <div className="lg:col-span-4 space-y-4">
            <Card className="glass-card bg-card/40 border-border/40 transition-all duration-300 hover:shadow-[0_0_15px_rgba(20,184,166,0.05)]">
              <div className="px-4 py-3 border-b border-border/60 bg-teal-500/5 flex items-center justify-between">
                <span className="font-semibold text-sm flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-teal-600" />
                  {t("تحليل ميزانية الفئات", "Category Budget Breakdown")}
                </span>
                <span className="text-[10px] bg-teal-500/20 text-teal-700 px-1.5 py-0.5 rounded font-mono">
                  {categoryTotals.length} {t("فئات", "Categories")}
                </span>
              </div>
              <CardContent className="p-4 space-y-4">
                {categoryTotals.map((cat, idx) => {
                  const percentage = totalBudget > 0 ? Math.round((cat.value / totalBudget) * 100) : 0;
                  return (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-muted-foreground">{getCellLabel("category", cat.name)}</span>
                        <span className="text-foreground font-mono">
                          ${cat.value.toLocaleString()} ({percentage}%)
                        </span>
                      </div>
                      <div className="w-full bg-muted/60 h-2 rounded-full overflow-hidden border border-border/30">
                        <div
                          className="bg-gradient-to-r from-teal-500 to-emerald-500 h-full rounded-full transition-all duration-500"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="border-teal-500/20 bg-gradient-to-b from-card to-background/50 overflow-hidden shadow-lg shadow-teal-500/5 h-full flex flex-col transition-all duration-300 hover:shadow-teal-500/10 hover:border-teal-500/30">
              <div className="px-4 py-3 border-b border-border/60 bg-teal-500/5 flex items-center justify-between">
                <span className="font-semibold text-sm flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-teal-600 animate-spin" style={{ animationDuration: '4s' }} />
                  {t("مساعد تحليلات البيانات AI", "AI Data Analytics Copilot")}
                </span>
                <span className="text-[10px] bg-teal-500/20 text-teal-700 px-1.5 py-0.5 rounded font-mono">ATHIR-v2</span>
              </div>
              
              <div className="p-4 space-y-3 overflow-y-auto max-h-[350px] flex-1">
                {aiResponses.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg text-xs leading-relaxed ${
                      msg.role === "user"
                        ? "bg-primary text-primary-foreground ms-6"
                        : "bg-muted text-foreground me-6 border border-border/40"
                    }`}
                  >
                    {msg.text}
                  </div>
                ))}
                {aiLoading && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground p-2">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-teal-600" />
                    <span>{t("جارٍ معالجة البيانات وتحليلها...", "Analyzing sheet values...")}</span>
                  </div>
                )}
              </div>

              {/* Action hints */}
              <div className="px-4 py-2 border-t border-border/30 bg-muted/20">
                <span className="text-[10.5px] font-semibold text-muted-foreground block mb-1">
                  {t("جرب أن تطلب من المساعد:", "Try asking the copilot:")}
                </span>
                <div className="flex flex-wrap gap-1">
                  <button
                    onClick={() => setAiPrompt(t("ضاعف كمية الإسمنت المطلوبة", "Double the cement quantity"))}
                    className="text-[10px] bg-background border border-border/50 hover:border-teal-500 px-2 py-0.5 rounded text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {t("ضاعف الإسمنت", "Double Cement")}
                  </button>
                  <button
                    onClick={() => setAiPrompt(t("تحسين الميزانية بنسبة 10%", "Optimize the budget by 10%"))}
                    className="text-[10px] bg-background border border-border/50 hover:border-teal-500 px-2 py-0.5 rounded text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {t("تحسين 10% للفاتورة", "Optimize Prices")}
                  </button>
                  <button
                    onClick={() => setAiPrompt(t("أضف وحدات سكنية جاهزة", "Add modular shelters item"))}
                    className="text-[10px] bg-background border border-border/50 hover:border-teal-500 px-2 py-0.5 rounded text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {t("إضافة كرفانات سكنية", "Add Shelters")}
                  </button>
                </div>
              </div>

              <form onSubmit={handleAiCommand} className="p-3 border-t border-border/60 bg-card flex gap-2">
                <input
                  type="text"
                  placeholder={t("اسأل الذكاء الاصطناعي لتحليل البيانات...", "Ask AI to edit or analyze...")}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  className="flex-1 bg-background border border-border/60 rounded px-2.5 py-1.5 text-xs outline-none focus:border-teal-500"
                />
                <Button type="submit" size="sm" className="h-8 bg-teal-600 hover:bg-teal-700 text-white shrink-0">
                  <Sparkles className="h-3.5 w-3.5" />
                </Button>
              </form>
            </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
