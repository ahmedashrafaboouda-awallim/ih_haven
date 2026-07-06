import React, { useState, useEffect } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Users,
  QrCode,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Play,
  Check,
  RefreshCw,
  Search,
  Scan
} from "lucide-react";

interface QueueItem {
  id: string;
  name: string;
  // Present only on the authenticated /queue/manage feed for the operator's own
  // clinic (R3-16); the public board never carries beneficiary phone.
  phone?: string;
  purpose: "clinic" | "supplies";
  queueNumber: number;
  createdAt: string;
  status: "waiting" | "serving" | "resolved" | "cancelled";
  orgId?: string | null;
}

export default function DawriScanner() {
  const { t, isRtl } = useLanguage();
  const [ticketIdInput, setTicketIdInput] = useState("");
  const [activeQueue, setActiveQueue] = useState<QueueItem[]>([]);
  const [totalWaiting, setTotalWaiting] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Message states
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const fetchQueue = async () => {
    try {
      // Operators read the org-scoped /queue/manage feed (R3-16): it returns
      // ONLY this clinic's tickets (plus unassigned ones) and is the single
      // surface that carries beneficiary phone — gated behind the staff token,
      // so a staff member of one org never sees another org's beneficiary PII.
      const token = localStorage.getItem("rahma_token");
      const res = await fetch("/api/dawri/queue/manage", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setActiveQueue(data.activeQueue);
        setTotalWaiting(data.totalWaiting);
        // Clear any prior auth-required banner once the scoped feed loads.
        setErrorMsg(prev =>
          prev === (isRtl
            ? "تسجيل الدخول كموظف عيادة مطلوب لعرض طابور عيادتك."
            : "Clinic staff sign-in is required to view your clinic's queue.")
            ? ""
            : prev);
      } else if (res.status === 401 || res.status === 403) {
        // Not signed in as clinic staff — show no rows rather than the old
        // public feed (which would leak/mask cross-org tickets).
        setActiveQueue([]);
        setTotalWaiting(0);
        setErrorMsg(isRtl
          ? "تسجيل الدخول كموظف عيادة مطلوب لعرض طابور عيادتك."
          : "Clinic staff sign-in is required to view your clinic's queue.");
      }
    } catch (err) {
      console.error("Failed to load queue stats", err);
    }
  };

  useEffect(() => {
    fetchQueue();
    const interval = setInterval(fetchQueue, 5000); // refresh every 5s
    return () => clearInterval(interval);
  }, []);

  const playBeep = (type: "success" | "error") => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (type === "success") {
        osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
        osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08); // E5
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.005, ctx.currentTime + 0.22);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.22);
      } else {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(130, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.005, ctx.currentTime + 0.35);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.35);
      }
    } catch (e) {
      // ignore audio context autostart blocks
    }
  };

  const handleScanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketIdInput.trim()) return;

    setIsProcessing(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      // Clinic check-in is now a staff-gated action (R2-29): authenticate with
      // the operator's Bearer token, matching every other dashboard call.
      const token = localStorage.getItem("rahma_token");
      const res = await fetch(`/api/dawri/queue/${ticketIdInput.trim()}/checkin`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      const data = await res.json();
      if (res.status === 401 || res.status === 403) {
        throw new Error(isRtl
          ? "تسجيل الدخول كموظف عيادة مطلوب لتسجيل دخول المستفيدين."
          : "Clinic staff sign-in is required to check beneficiaries in.");
      }
      if (!res.ok) {
        throw new Error(data.message || (isRtl ? "رمز التذكرة غير صالح أو منتهي الصلاحية." : "Invalid or expired ticket ID."));
      }

      setSuccessMsg(isRtl 
        ? `تم تسجيل دخول المستفيد (${data.ticket.name}) بنجاح! رقم الدور: ${data.ticket.queueNumber}` 
        : `Beneficiary (${data.ticket.name}) checked in successfully! Ticket #${data.ticket.queueNumber}`
      );
      playBeep("success");
      setTicketIdInput("");
      fetchQueue();
    } catch (err: any) {
      setErrorMsg(err.message || "Check-in failed.");
      playBeep("error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAction = async (id: string, action: "checkin" | "resolve") => {
    setErrorMsg("");
    setSuccessMsg("");
    try {
      // Serve/Resolve are staff-gated actions (R2-29): send the operator's
      // Bearer token, matching every other dashboard call.
      const token = localStorage.getItem("rahma_token");
      const res = await fetch(`/api/dawri/queue/${id}/${action}`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (res.status === 401 || res.status === 403) {
        throw new Error(isRtl
          ? "تسجيل الدخول كموظف عيادة مطلوب لتحديث حالة التذكرة."
          : "Clinic staff sign-in is required to update ticket status.");
      }
      if (!res.ok) {
        throw new Error(data.message || "Action failed.");
      }
      
      setSuccessMsg(isRtl 
        ? `تم تحديث حالة التذكرة #${data.ticket.queueNumber} بنجاح.` 
        : `Ticket #${data.ticket.queueNumber} updated successfully.`
      );
      playBeep("success");
      fetchQueue();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to update ticket.");
      playBeep("error");
    }
  };

  const filteredQueue = activeQueue.filter(item =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.queueNumber.toString().includes(searchQuery) ||
    (item.phone ?? "").includes(searchQuery)
  );

  return (
    <DashboardLayout>
      <div className="flex flex-col h-full space-y-6">
        
        {/* Page Title */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Scan className="h-6 w-6 text-primary" />
            {isRtl ? "منصة مسح الطوابير وتنظيم الحضور" : "Queue Check-In & Scanner Dashboard"}
          </h1>
          <p className="text-muted-foreground text-xs mt-1">
            {isRtl 
              ? "واجهة موظفي الميدان لمسح تذاكر المستفيدين وتفادي الازدحام وتحديث حالة الطابور لحظياً." 
              : "Field coordinator portal to verify beneficiary QR passes, manage entrance, and track live queue statuses."}
          </p>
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          
          {/* Column 1: QR Input Scanner Simulator (1/3 width) */}
          <Card className="glass-panel shadow-sm">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <QrCode className="h-5 w-5 text-primary" />
                {isRtl ? "محاكي مسح تذكرة المستفيد" : "Ticket QR Scan Simulator"}
              </CardTitle>
              <CardDescription>
                {isRtl 
                  ? "لصق معرف التذكرة (Ticket ID) لمحاكاة مسح رمز الـ QR من هاتف المستفيد." 
                  : "Paste the QR ticket code / ID below to simulate scanning a beneficiary pass."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Animated Viewfinder Viewport Mock */}
              <div className="relative w-full h-44 mb-4 rounded-xl border border-primary/30 bg-black/95 overflow-hidden flex items-center justify-center shadow-[inset_0_0_20px_rgba(0,0,0,0.8),0_0_15px_rgba(16,185,129,0.05)]">
                <style dangerouslySetInnerHTML={{__html: `
                  @keyframes scanLaser {
                    0%, 100% { transform: translateY(0); }
                    50% { transform: translateY(125px); }
                  }
                  @keyframes scanPulse {
                    0%, 100% { opacity: 0.15; }
                    50% { opacity: 0.3; }
                  }
                  @keyframes rotateReticle {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                  }
                `}} />
                {/* CRT Scanline effect */}
                <div className="absolute inset-0 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[size:100%_4px,3px_100%] pointer-events-none opacity-40" />

                {/* Rotating Tech Reticle */}
                <div className="absolute w-28 h-28 border border-white/5 rounded-full pointer-events-none flex items-center justify-center opacity-40 animate-[rotateReticle_15s_linear_infinite]" />
                <div className="absolute w-24 h-24 border border-dashed border-primary/20 rounded-full pointer-events-none animate-[rotateReticle_8s_linear_infinite_reverse]" />

                {/* Dotted target viewport */}
                <div className="absolute inset-4 border border-dashed border-white/10 rounded-lg pointer-events-none animate-[scanPulse_3s_ease-in-out_infinite]" />
                
                {/* Viewfinder brackets - thicker and more diagnostic */}
                <div className="absolute top-5 left-5 w-4 h-4 border-t-2 border-l-2 border-emerald-500 rounded-tl" />
                <div className="absolute top-5 right-5 w-4 h-4 border-t-2 border-r-2 border-emerald-500 rounded-tr" />
                <div className="absolute bottom-5 left-5 w-4 h-4 border-b-2 border-l-2 border-emerald-500 rounded-bl" />
                <div className="absolute bottom-5 right-5 w-4 h-4 border-b-2 border-r-2 border-emerald-500 rounded-br" />
                
                {/* Moving laser scan line */}
                <div className="absolute inset-x-4 top-4 h-[2px] bg-emerald-500 shadow-[0_0_12px_#10b981,0_0_4px_#10b981] pointer-events-none" style={{
                  animation: "scanLaser 2.2s ease-in-out infinite"
                }} />
                
                {/* Status tag */}
                <div className="absolute top-3 start-3 flex items-center gap-1.5 bg-emerald-950/80 backdrop-blur-md rounded px-2.5 py-0.5 border border-emerald-500/30 text-[9px] uppercase font-bold tracking-widest text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                  <span>{isRtl ? "الماسح جاهز" : "READY FOR QR"}</span>
                </div>
                
                {/* Calibration Corner Dots */}
                <span className="absolute top-2 right-2 text-[6px] font-mono text-white/20 select-none">[CAL-01]</span>
                <span className="absolute bottom-2 left-2 text-[6px] font-mono text-white/20 select-none">[SYS-OK]</span>
                
                {/* Center instructions */}
                <div className="text-center space-y-2 z-10 pb-4">
                  <Scan className="h-7 w-7 text-white/30 mx-auto animate-pulse" />
                  <span className="text-[10px] text-white/40 block font-mono">
                    {ticketIdInput ? `PASS ID: ${ticketIdInput}` : (isRtl ? "وجه رمز الـ QR نحو الكاميرا" : "ALIGN QR PASS IN VIEWPORT")}
                  </span>
                </div>

                {/* Telemetry diagnostics overlay */}
                <div className="absolute bottom-2 left-3 right-3 flex justify-between items-center text-[8px] font-mono text-white/35 pointer-events-none border-t border-white/5 pt-1.5">
                  <span className="flex items-center gap-1">
                    <span className="h-1 w-1 rounded-full bg-emerald-500 animate-pulse" />
                    FPS: 60.0
                  </span>
                  <span>AGC: AUTO (+14.2dB)</span>
                  <span>RES: 1920x1080</span>
                  <span>DEC: QR-V3</span>
                </div>
              </div>

              <form onSubmit={handleScanSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="scan-code">{isRtl ? "معرف التذكرة (Ticket ID)" : "QR Ticket ID Code"}</Label>
                  <div className="flex gap-2">
                    <Input 
                      id="scan-code"
                      value={ticketIdInput}
                      onChange={e => setTicketIdInput(e.target.value)}
                      placeholder="e.g. q-7d3a82bf"
                      className="font-mono text-xs h-9"
                      required
                    />
                    <Button 
                      type="submit" 
                      className="h-9 px-3 gap-1 shadow-sm shrink-0"
                      disabled={isProcessing}
                    >
                      <UserCheck className="h-4 w-4" />
                      {isRtl ? "تحقق ودخول" : "Verify Pass"}
                    </Button>
                  </div>
                </div>
                
                {/* Active Quick selection for testing */}
                {activeQueue.filter(q => q.status === "waiting").length > 0 && (
                  <div className="border-t pt-3 space-y-2">
                    <span className="text-[10px] text-muted-foreground uppercase font-black block">
                      {isRtl ? "التذاكر المنتظرة المتاحة للمسح السريع:" : "Waiting Tickets (Quick Mock Click):"}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {activeQueue.filter(q => q.status === "waiting").map(q => (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => setTicketIdInput(q.id)}
                          className="px-2 py-1 rounded bg-muted/60 text-foreground hover:bg-muted font-mono text-[9px] border transition-all"
                        >
                          #{q.queueNumber} - {q.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </form>
            </CardContent>
          </Card>

          {/* Column 2: Active Wait Queue Table (2/3 width) */}
          <Card className="glass-panel shadow-sm lg:col-span-2">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" />
                  {isRtl ? "قائمة طابور الخدمة المباشر" : "Active Clinic Queue Monitor"}
                </CardTitle>
                <CardDescription>
                  {isRtl 
                    ? `يوجد حالياً ${totalWaiting} مستفيدين في طابور الانتظار.` 
                    : `Currently ${totalWaiting} beneficiaries waiting in the queue.`}
                </CardDescription>
              </div>
              
              <div className="relative max-w-xs w-full sm:w-auto">
                <Search className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-muted-foreground" />
                <Input 
                  value={searchQuery} 
                  onChange={e => setSearchQuery(e.target.value)} 
                  placeholder={isRtl ? "بحث بالاسم، الرقم، الجوال..." : "Search name, number, phone..."}
                  className="ps-9 h-9 text-xs"
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {filteredQueue.length > 0 ? (
                <>
                  {/* Desktop view: table */}
                  <div className="overflow-x-auto hidden md:block scrollbar-thin">
                    <table className="w-full text-xs text-start divide-y divide-border/60">
                      <thead className="bg-muted/30">
                        <tr>
                          <th className="p-3 text-start font-semibold text-muted-foreground">{isRtl ? "رقم الدور" : "Queue #"}</th>
                          <th className="p-3 text-start font-semibold text-muted-foreground">{isRtl ? "المستفيد" : "Beneficiary"}</th>
                          <th className="p-3 text-start font-semibold text-muted-foreground">{isRtl ? "نوع الخدمة" : "Purpose"}</th>
                          <th className="p-3 text-start font-semibold text-muted-foreground">{isRtl ? "الحالة" : "Status"}</th>
                          <th className="p-3 text-end font-semibold text-muted-foreground">{isRtl ? "إجراءات" : "Actions"}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40 bg-card/20">
                        {filteredQueue.map(item => (
                          <tr key={item.id} className="hover:bg-muted/10 transition-colors">
                            <td className="p-3 font-mono font-bold text-primary text-sm">#{item.queueNumber}</td>
                            <td className="p-3">
                              <span className="font-semibold block text-foreground">{item.name}</span>
                              {item.phone && (
                                <span className="text-[10px] text-muted-foreground block">{item.phone}</span>
                              )}
                            </td>
                            <td className="p-3 capitalize">{item.purpose.replace("_", " ")}</td>
                            <td className="p-3">
                              <Badge 
                                variant={item.status === "serving" ? "default" : "outline"} 
                                className={`text-[9px] uppercase ${item.status === "serving" ? "bg-primary hover:bg-primary/90 text-primary-foreground border-none" : ""}`}
                              >
                                {item.status === "serving" ? (isRtl ? "يجري تقديم الخدمة" : "Serving") : (isRtl ? "انتظار" : "Waiting")}
                              </Badge>
                            </td>
                            <td className="p-3 text-end">
                              <div className="flex gap-1.5 justify-end">
                                {item.status === "waiting" && (
                                  <Button 
                                    size="sm" 
                                    onClick={() => handleAction(item.id, "checkin")} 
                                    className="h-7 px-2 text-[10px] gap-1"
                                  >
                                    <Play className="h-3 w-3" />
                                    {isRtl ? "خدمة" : "Serve"}
                                  </Button>
                                )}
                                {item.status === "serving" && (
                                  <Button 
                                    size="sm" 
                                    onClick={() => handleAction(item.id, "resolve")}
                                    variant="secondary"
                                    className="h-7 px-2 text-[10px] gap-1"
                                  >
                                    <Check className="h-3 w-3 text-primary" />
                                    {isRtl ? "إكمال" : "Resolve"}
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile view: list cards */}
                  <div className="block md:hidden divide-y divide-border/40 bg-card/20">
                    {filteredQueue.map(item => (
                      <div key={item.id} className="p-4 space-y-3 hover:bg-muted/5 transition-colors">
                        <div className="flex justify-between items-start">
                          <div className="space-y-0.5">
                            <span className="font-mono font-bold text-primary text-sm">#{item.queueNumber}</span>
                            <span className="font-semibold block text-foreground text-xs">{item.name}</span>
                            {item.phone && (
                              <span className="text-[10px] text-muted-foreground block">{item.phone}</span>
                            )}
                          </div>
                          <Badge 
                            variant={item.status === "serving" ? "default" : "outline"} 
                            className={`text-[9px] uppercase ${item.status === "serving" ? "bg-primary hover:bg-primary/90 text-primary-foreground border-none" : ""}`}
                          >
                            {item.status === "serving" ? (isRtl ? "تقديم الخدمة" : "Serving") : (isRtl ? "انتظار" : "Waiting")}
                          </Badge>
                        </div>

                        <div className="flex justify-between items-center text-[11px] pt-1">
                          <span className="text-muted-foreground capitalize">
                            {isRtl ? (item.purpose === "clinic" ? "عيادة ميدانية" : "حصة إغاثية") : item.purpose.replace("_", " ")}
                          </span>
                          
                          <div className="flex gap-1.5">
                            {item.status === "waiting" && (
                              <Button 
                                size="sm" 
                                onClick={() => handleAction(item.id, "checkin")} 
                                className="h-7 px-2.5 text-[10px] gap-1"
                              >
                                <Play className="h-3 w-3" />
                                {isRtl ? "خدمة" : "Serve"}
                              </Button>
                            )}
                            {item.status === "serving" && (
                              <Button 
                                size="sm" 
                                onClick={() => handleAction(item.id, "resolve")}
                                variant="secondary"
                                className="h-7 px-2.5 text-[10px] gap-1"
                              >
                                <Check className="h-3 w-3 text-primary" />
                                {isRtl ? "إكمال" : "Resolve"}
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="py-20 text-center text-muted-foreground text-xs space-y-1">
                  <Users className="h-8 w-8 text-muted-foreground/30 mx-auto" />
                  <p>{isRtl ? "لا توجد تذاكر حجز نشطة بالطابور حالياً." : "No active queue reservations currently."}</p>
                </div>
              )}
            </CardContent>
          </Card>

        </div>

      </div>
    </DashboardLayout>
  );
}
