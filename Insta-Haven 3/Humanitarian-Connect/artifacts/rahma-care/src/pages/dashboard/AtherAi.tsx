import React, { useState, useEffect, useRef } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Mic,
  MicOff,
  Stethoscope,
  Activity,
  ClipboardList,
  Ticket,
  FileText,
  AlertCircle,
  CheckCircle2,
  BrainCircuit,
  CornerDownLeft
} from "lucide-react";

interface StructuredReport {
  patientName: string;
  observations: string;
  diagnosis: string;
  actionItems: string[];
  tickets: { category: string; description: string }[];
}

export default function AtherAi() {
  const { t, isRtl } = useLanguage();
  const [rawNotes, setRawNotes] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Structured result state
  const [report, setReport] = useState<(StructuredReport & { id?: string }) | null>(null);
  const [reports, setReports] = useState<(StructuredReport & { id: string; createdAt: string; transcript: string })[]>([]);
  
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loadingReportId, setLoadingReportId] = useState<string | null>(null);

  const fetchReports = async () => {
    const token = localStorage.getItem("rahma_token");
    try {
      const res = await fetch("/api/ather-ai/reports", {
        headers: {
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        setReports(data);
      }
    } catch (err) {
      console.error("Failed to load reports:", err);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  // The reports LIST projection (GET /api/ather-ai/reports) no longer carries
  // the full transcript / extracted payload (R2-22) — those live only on the
  // detail endpoint. Fetch the single report by id so the detail view shows the
  // real transcript instead of a blank one.
  const loadReport = async (id: string) => {
    const token = localStorage.getItem("rahma_token");
    setLoadingReportId(id);
    setSuccessMsg("");
    setErrorMsg("");
    try {
      const res = await fetch(`/api/ather-ai/reports/${id}`, {
        headers: {
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) {
        throw new Error(isRtl ? "فشل تحميل التقرير الطبي." : "Failed to load clinical report.");
      }
      const data = await res.json();
      setReport(data);
      setRawNotes(data.transcript || "");
      setSuccessMsg(isRtl ? "تم تحميل التقرير الطبي بنجاح." : "Report loaded successfully.");
    } catch (err: any) {
      setErrorMsg(err.message || (isRtl ? "حدث خطأ أثناء تحميل التقرير." : "An error occurred while loading the report."));
    } finally {
      setLoadingReportId(null);
    }
  };

  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = isRtl ? "ar-PS" : "en-US";

      rec.onresult = (e: any) => {
        let interimTranscript = "";
        let finalTranscript = "";

        for (let i = e.resultIndex; i < e.results.length; ++i) {
          if (e.results[i].isFinal) {
            finalTranscript += e.results[i][0].transcript;
          } else {
            interimTranscript += e.results[i][0].transcript;
          }
        }
        
        if (finalTranscript) {
          setRawNotes(prev => prev + " " + finalTranscript);
        }
      };

      rec.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = rec;
    }
  }, [isRtl]);

  const toggleRecording = () => {
    if (!recognitionRef.current) {
      alert(isRtl ? "متصفحك لا يدعم التعرف على الصوت." : "Speech recognition is not supported in this browser.");
      return;
    }

    if (isRecording) {
      recognitionRef.current.stop();
    } else {
      setIsRecording(true);
      setErrorMsg("");
      setSuccessMsg("");
      recognitionRef.current.start();
    }
  };

  const handleProcessNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawNotes.trim()) return;

    setIsProcessing(true);
    setErrorMsg("");
    setSuccessMsg("");
    setReport(null);

    const token = localStorage.getItem("rahma_token");

    try {
      const res = await fetch("/api/ather-ai/process", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ notes: rawNotes })
      });

      if (!res.ok) {
        throw new Error(isRtl ? "فشل تحليل الملاحظات الطبية." : "Failed to structure clinical notes.");
      }

      const data = await res.json();
      setReport(data);
      setSuccessMsg(isRtl ? "تمت عملية هيكلة الملاحظات بنجاح!" : "Notes structured successfully!");
      fetchReports();
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col h-full space-y-6">
        
        {/* Page Title */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Stethoscope className="h-6 w-6 text-primary" />
              {isRtl ? "الوكيل الطبي المساعد (Ather AI)" : "Clinical Voice Assistant (Ather AI)"}
            </h1>
            <p className="text-muted-foreground text-xs mt-1">
              {isRtl 
                ? "سجل ملاحظاتك وتشخيصاتك الميدانية بالصوت ليقوم النظام بهيكلتها تلقائياً وصرف التذاكر الطبية." 
                : "Speak raw case observations and diagnoses to auto-extract structured notes and issue medical tickets."}
            </p>
          </div>
        </div>

        {/* Messaging alerts */}
        {errorMsg && (
          <div className="p-4 bg-destructive/10 text-destructive rounded-xl border border-destructive/20 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-4 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300 rounded-xl border border-emerald-500/20 text-xs flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          
          {/* Column 1: Audio Input & Notes (Left) */}
          <div className="space-y-6">
            <Card className="glass-panel shadow-sm">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Mic className="h-5 w-5 text-primary" />
                {isRtl ? "إملاء الملاحظات السريرية" : "Clinical Note Dictation"}
              </CardTitle>
              <CardDescription>
                {isRtl 
                  ? "سجل صوتياً تشخيص المريض واحتياجاته من الأدوية أو التذاكر المباشرة." 
                  : "Record patient assessment, observations, and immediate aid requirements."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleProcessNotes} className="space-y-4">
                <div className="flex flex-col items-center justify-center p-5 border border-dashed rounded-xl bg-muted/20 relative overflow-hidden mb-4">
                  {isRecording && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-40">
                      <span className="w-16 h-16 rounded-full bg-destructive animate-ping opacity-75 absolute" />
                      <span className="w-24 h-24 rounded-full bg-destructive/50 animate-ping opacity-50 absolute" style={{ animationDelay: "200ms" }} />
                    </div>
                  )}
                  
                  <Button 
                    type="button"
                    onClick={toggleRecording} 
                    variant={isRecording ? "destructive" : "outline"}
                    className={`relative z-10 w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-95 duration-300 ${isRecording ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : "bg-card text-foreground hover:bg-muted"}`}
                    aria-label={isRecording ? (isRtl ? "إيقاف التسجيل" : "Stop Recording") : (isRtl ? "بدء التسجيل" : "Start Recording")}
                  >
                    {isRecording ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6 text-primary" />}
                  </Button>
                  
                  <span className={`text-[10px] mt-2 font-semibold ${isRecording ? "text-destructive animate-pulse" : "text-muted-foreground"}`}>
                    {isRecording ? (isRtl ? "جاري التسجيل بالصوت... تحدث الآن" : "Recording audio... speak now") : (isRtl ? "انقر للبدء بالتسجيل الصوتي" : "Click to start recording voice")}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="clinical-notes">{isRtl ? "الملاحظات الطبية الخام" : "Raw Assessment Notes"}</Label>
                  <Textarea
                    id="clinical-notes"
                    value={rawNotes}
                    onChange={e => setRawNotes(e.target.value)}
                    placeholder={isRtl ? "مثال: مريض اسمه رامي عمره 60 يعاني من سكري وارتفاع في ضغط الدم، يحتاج ميتفورمين 850 وأملوديبين 5 بالإضافة لسلة غذائية صحية..." : "e.g. Patient Rami, 60 years old, diagnosed with diabetes and hypertension. Needs Metformin 850 and Amlodipine 5. Also needs a healthy food package..."}
                    rows={8}
                    className="font-sans text-xs leading-relaxed"
                    required
                  />
                </div>

                <Button 
                  type="submit" 
                  className="w-full h-10 gap-1.5 transition-all duration-300 active:scale-[0.98]" 
                  disabled={isProcessing || !rawNotes.trim()}
                >
                  {isProcessing ? (
                    <div className="flex items-center justify-center gap-1.5 py-1">
                      <span className="w-1 h-3.5 bg-primary-foreground rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-1 h-5.5 bg-primary-foreground rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-1 h-5 bg-primary-foreground rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                      <span className="w-1 h-6 bg-primary-foreground rounded-full animate-bounce" style={{ animationDelay: "450ms" }} />
                      <span className="w-1 h-3 bg-primary-foreground rounded-full animate-bounce" style={{ animationDelay: "600ms" }} />
                      <span className="ms-2 font-medium animate-pulse text-xs tracking-wide">
                        {isRtl ? "جاري الهيكلة والتحليل السريري..." : "Analyzing Clinical Structure..."}
                      </span>
                    </div>
                  ) : (
                    <>
                      <BrainCircuit className="h-4 w-4" />
                      {isRtl ? "تحليل وهيكلة الملاحظات بالذكاء الاصطناعي" : "Structure Notes via AI"}
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
            </Card>

            {/* Past Clinical Reports History */}
            <Card className="glass-panel shadow-sm">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <ClipboardList className="h-5 w-5 text-primary" />
                  {isRtl ? "سجل التقارير الطبية السابقة" : "Clinical Reports History"}
                </CardTitle>
                <CardDescription>
                  {isRtl ? "مراجعة وإعادة تحميل التقارير المسجلة مسبقاً." : "Browse and reload previously analyzed clinical reports."}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {reports.length > 0 ? (
                  <div className="divide-y max-h-[300px] overflow-y-auto text-xs">
                    {reports.map(r => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => loadReport(r.id)}
                        disabled={loadingReportId !== null}
                        className={`w-full text-start p-3 hover:bg-muted/30 transition-colors flex items-center justify-between disabled:opacity-60 disabled:cursor-wait ${report?.id === r.id ? "bg-primary/[0.04] border-l-2 border-l-primary" : ""}`}
                      >
                        <div className="space-y-1">
                          <span className="font-bold text-foreground block">{r.patientName}</span>
                          <span className="text-[10px] text-muted-foreground block truncate max-w-[200px]">{r.diagnosis}</span>
                        </div>
                        {loadingReportId === r.id ? (
                          <span className="text-[9px] text-primary font-mono animate-pulse">
                            {isRtl ? "جارٍ التحميل..." : "Loading..."}
                          </span>
                        ) : (
                          <span className="text-[9px] text-muted-foreground font-mono">
                            {new Date(r.createdAt).toLocaleDateString()}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="py-12 text-center text-muted-foreground text-xs">
                    {isRtl ? "لا يوجد تقارير مسجلة حالياً." : "No reports logged yet."}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Column 2: Structured Telehealth Outputs (Right) */}
          <div className="space-y-6">
            {report ? (
              <Card className="glass-panel shadow-sm border-primary/35 overflow-hidden">
                <CardHeader className="bg-primary/[0.02] border-b pb-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <CardTitle className="text-base text-primary flex items-center gap-1.5">
                        <Activity className="h-5 w-5" />
                        {isRtl ? "التقرير الطبي الهيكلي المستخرج" : "Extracted Clinical Report"}
                      </CardTitle>
                      <CardDescription>
                        {isRtl ? "تمت معالجته وهيكلته بواسطة Ather AI" : "Structured and processed by Ather AI"}
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="font-mono text-[9px] uppercase border-primary/30">
                      {isRtl ? "جاهز للصرف" : "Ready to Dispatch"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-6 text-xs">
                  
                  {/* Patient Name */}
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground uppercase font-black block">{isRtl ? "اسم المريض:" : "Patient Name:"}</span>
                    <p className="text-sm font-bold text-foreground bg-muted/40 p-2.5 rounded-lg border">{report.patientName}</p>
                  </div>

                  {/* Observations */}
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground uppercase font-black block">{isRtl ? "الملاحظات السريرية:" : "Clinical Observations:"}</span>
                    <div className="bg-card p-3 border rounded-lg leading-relaxed font-sans text-foreground">
                      {report.observations}
                    </div>
                  </div>

                  {/* Diagnosis */}
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground uppercase font-black block">{isRtl ? "التقييم والتشخيص:" : "Clinical Diagnosis:"}</span>
                    <div className="bg-card p-3 border rounded-lg leading-relaxed font-sans text-foreground border-primary/20 dark:border-primary/30 bg-primary/[0.03] dark:bg-primary/[0.05] text-primary">
                      {report.diagnosis}
                    </div>
                  </div>

                  {/* Action Items */}
                  {report.actionItems.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[10px] text-muted-foreground uppercase font-black block flex items-center gap-1">
                        <ClipboardList className="h-3.5 w-3.5 text-primary" />
                        {isRtl ? "الخطوات العلاجية والمتابعة:" : "Clinical Action Items:"}
                      </span>
                      <div className="border rounded-xl divide-y bg-background overflow-hidden">
                        {report.actionItems.map((item, idx) => {
                          const checkboxId = `action-item-${idx}`;
                          return (
                            <label
                              key={idx}
                              htmlFor={checkboxId}
                              className="p-3 flex items-start gap-3 hover:bg-muted/20 transition-all duration-200 cursor-pointer has-[:checked]:bg-emerald-50/40 dark:has-[:checked]:bg-emerald-950/20 group"
                            >
                              {/* Custom styled checkbox */}
                              <div className="relative shrink-0 mt-0.5">
                                <input
                                  id={checkboxId}
                                  type="checkbox"
                                  className="peer sr-only"
                                />
                                <div className="h-4 w-4 rounded border-2 border-muted-foreground/40 bg-background peer-checked:bg-emerald-500 peer-checked:border-emerald-500 transition-all duration-200 flex items-center justify-center">
                                  <svg className="h-2.5 w-2.5 text-white opacity-0 peer-checked:opacity-100 scale-75 peer-checked:scale-100 transition-all duration-200" fill="none" viewBox="0 0 10 8">
                                    <path d="M1 4L3.5 6.5L9 1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                                  </svg>
                                </div>
                              </div>
                              <span className="text-xs text-foreground font-medium leading-relaxed peer-checked:line-through peer-checked:text-muted-foreground/60 transition-all duration-300 group-has-[:checked]:line-through group-has-[:checked]:text-muted-foreground/60">
                                {item}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Tickets Generated */}
                  {report.tickets.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[10px] text-muted-foreground uppercase font-black block flex items-center gap-1">
                        <Ticket className="h-3.5 w-3.5 text-primary" />
                        {isRtl ? "تذاكر الصرف اللوجستية المولدة:" : "Generated Aid & Med Tickets:"}
                      </span>
                      <div className="grid grid-cols-1 gap-2">
                        {report.tickets.map((t, idx) => (
                          <div key={idx} className="relative border rounded-2xl bg-card p-4 shadow-sm overflow-hidden before:absolute before:top-1/2 before:-left-2 before:w-4 before:h-4 before:bg-background before:rounded-full before:border-r after:absolute after:top-1/2 after:-right-2 after:w-4 after:h-4 after:bg-background after:rounded-full after:border-l">
                            <div className="flex items-center justify-between gap-3 pb-2.5">
                              <div className="space-y-0.5">
                                <span className="font-bold text-foreground text-xs block">{t.description}</span>
                                <span className="text-[9px] text-muted-foreground uppercase tracking-wider block font-mono">{t.category} receipt ticket</span>
                              </div>
                              <Badge variant="outline" className="text-[9px] uppercase border-primary/30 text-primary font-mono shrink-0">
                                #{1024 + idx}
                              </Badge>
                            </div>
                            <div className="border-t border-dashed border-border/80 my-2 w-full" />
                            <div className="flex items-center justify-between pt-1">
                              {/* Simulated Barcode */}
                              <div className="flex items-center gap-[1px]" aria-hidden="true">
                                <div className="w-[2px] h-4 bg-foreground/60" />
                                <div className="w-[1px] h-4 bg-foreground/60" />
                                <div className="w-[3px] h-4 bg-foreground/60" />
                                <div className="w-[1px] h-4 bg-foreground/60" />
                                <div className="w-[2px] h-4 bg-foreground/60" />
                                <div className="w-[1px] h-4 bg-foreground/60" />
                                <div className="w-[4px] h-4 bg-foreground/60" />
                                <div className="w-[2px] h-4 bg-foreground/60" />
                              </div>
                              <span className="text-[8px] text-muted-foreground font-mono">AUTH: {report.patientName.slice(0, 3).toUpperCase()}-{idx}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                </CardContent>
              </Card>
            ) : (
              <div className="glass-panel rounded-2xl shadow-sm">
                <div className="rc-empty-container py-20">
                  <div className="rc-empty-icon-container mb-4">
                    <FileText className="rc-empty-icon" />
                  </div>
                  <h3 className="rc-empty-title">{isRtl ? "لا توجد تقارير هيكلية" : "No Structured Reports"}</h3>
                  <p className="rc-empty-description text-xs">{isRtl ? "لم يتم تحليل أي ملاحظات بعد. سجل ملاحظة إملاء لتشغيل الوكيل." : "No reports structured yet. Dictate assessment observations to run Ather AI agent."}</p>
                </div>
              </div>
            )}
          </div>

        </div>

      </div>
    </DashboardLayout>
  );
}
