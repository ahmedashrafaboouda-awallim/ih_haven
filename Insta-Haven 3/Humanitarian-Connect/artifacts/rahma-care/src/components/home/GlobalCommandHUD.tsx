import React, { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import {
  Shield,
  Fingerprint,
  Wifi,
  WifiOff,
  Satellite,
  Server,
  Database,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Play,
  Volume2,
  Lock,
  Coins,
  ArrowRight,
  ArrowLeft,
  Terminal,
  Activity,
  Award,
  Building2,
  Truck,
  Layers,
  FileCheck,
  Zap
} from "lucide-react";

interface VerificationLog {
  time: string;
  msgAr: string;
  msgEn: string;
  type: "info" | "success" | "warning";
}

export default function GlobalCommandHUD() {
  const { isRtl, dir } = useLanguage();
  const [activeTab, setActiveTab] = useState<"howeity" | "sync" | "ledger" | "ai" | "gov">("gov");
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  // Global Simulator Logs
  const [systemLogs, setSystemLogs] = useState<string[]>([
    "SYS: Node Cairo-Hub online",
    "SYS: Node Gaza-Clinic-1 running offline queue",
    "LEDGER: Block #104952 signature verified",
    "ATHERS-AI: Voice telemetry model loaded"
  ]);

  useEffect(() => {
    const timer = setInterval(() => {
      const logs = [
        "SYS: Satellite health telemetry check OK",
        "HOWEITY: Identity verification request received",
        "SYNC: Queue sync worker checked local IndexedDB",
        "LEDGER: Synced block hash validation complete",
        "ATHERS-AI: Hotkey audio trigger calibrated",
        "SYS: Multi-currency conversion rate buffer updated"
      ];
      const randomLog = logs[Math.floor(Math.random() * logs.length)];
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setSystemLogs(prev => [`[${now}] ${randomLog}`, ...prev.slice(0, 4)]);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  // --- GOVERNMENT SIMULATOR STATE ---
  const [govStats, setGovStats] = useState({
    rebuiltRate: 12,
    totalPermits: 2450,
    activeNgos: 24
  });
  const [selectedGovPermit, setSelectedGovPermit] = useState<"P-992" | "P-310">("P-992");
  const [govSigning, setGovSigning] = useState(false);
  const [govSigningProgress, setGovSigningProgress] = useState(0);
  const [govSigned992, setGovSigned992] = useState(false);
  const [govSigned310, setGovSigned310] = useState(false);
  const [govLogs, setGovLogs] = useState<string[]>([]);

  const addGovLog = (msg: string) => {
    setGovLogs(prev => [`[${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}] ${msg}`, ...prev].slice(0, 5));
  };

  const handleGovSign = () => {
    if (selectedGovPermit === "P-992" && govSigned992) return;
    if (selectedGovPermit === "P-310" && govSigned310) return;

    setGovSigning(true);
    setGovSigningProgress(0);
    addGovLog(`بدء معالجة التواقيع وتعمير سجل Merkle للترخيص: ${selectedGovPermit}...`);

    const interval = setInterval(() => {
      setGovSigningProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          setGovSigning(false);
          if (selectedGovPermit === "P-992") {
            setGovSigned992(true);
            setGovStats(s => ({ ...s, rebuiltRate: s.rebuiltRate + 1 }));
            addGovLog("تم توقيع ترخيص حي الرمال بنجاح. بصمة DID: did:rahma:permit:sha256-a1b2c3d4...");
          } else {
            setGovSigned310(true);
            setGovStats(s => ({ ...s, rebuiltRate: s.rebuiltRate + 2 }));
            addGovLog("تم توقيع ترخيص جناح المستشفى بنجاح. بصمة DID: did:rahma:permit:sha256-f5g6h7j8...");
          }
          return 100;
        }
        return prev + 25;
      });
    }, 200);
  };

  const resetGovSimulator = () => {
    setGovStats({ rebuiltRate: 12, totalPermits: 2450, activeNgos: 24 });
    setGovSigned992(false);
    setGovSigned310(false);
    setGovSigning(false);
    setGovSigningProgress(0);
    setGovLogs([]);
  };

  // --- HOWEITY SIMULATOR STATE ---
  const [verifyingHoweity, setVerifyingHoweity] = useState(false);
  const [howeityStep, setHoweityStep] = useState(0);
  const [howeityLogs, setHoweityLogs] = useState<VerificationLog[]>([]);
  const [howeitySuccess, setHoweitySuccess] = useState(false);

  const startHoweityVerification = () => {
    setVerifyingHoweity(true);
    setHoweitySuccess(false);
    setHoweityStep(0);
    setHoweityLogs([]);

    const steps: { delay: number; log: VerificationLog }[] = [
      {
        delay: 500,
        log: {
          time: "0.0s",
          msgAr: "بدء الاتصال بهوية المستفيد الرقمية...",
          msgEn: "Initiating digital credential handshake...",
          type: "info"
        }
      },
      {
        delay: 1500,
        log: {
          time: "1.0s",
          msgAr: "استخراج مستند الهوية الرقمية المشفر W3C VC...",
          msgEn: "Retrieving encrypted W3C VC document payload...",
          type: "info"
        }
      },
      {
        delay: 3000,
        log: {
          time: "2.5s",
          msgAr: "مطابقة المفاتيح العمومية والتحقق من التوقيع ECDSA-256...",
          msgEn: "Matching public keys & verifying ECDSA-256 signature...",
          type: "info"
        }
      },
      {
        delay: 4500,
        log: {
          time: "4.0s",
          msgAr: "توليد فحص الإثبات بالمعرفة الصفرية (Zero-Knowledge Range Proof)...",
          msgEn: "Generating Zero-Knowledge Range Proof for beneficiary state...",
          type: "success"
        }
      },
      {
        delay: 6000,
        log: {
          time: "5.5s",
          msgAr: "تم التحقق بالكامل! الهوية سليمة ومعتمدة دون تسريب أي بيانات.",
          msgEn: "Fully Verified! Credential valid without exposing private data.",
          type: "success"
        }
      }
    ];

    steps.forEach((step, idx) => {
      setTimeout(() => {
        setHoweityLogs(prev => [...prev, step.log]);
        setHoweityStep(idx + 1);
        if (idx === steps.length - 1) {
          setVerifyingHoweity(false);
          setHoweitySuccess(true);
        }
      }, step.delay);
    });
  };

  // --- OFFLINE SYNC STATE ---
  const [connectionState, setConnectionState] = useState<"offline" | "syncing" | "online">("offline");
  const [offlineQueue, setOfflineQueue] = useState([
    { id: "RC-1092", patient: "Ahmed A.", service: "Cardiology", time: "14:15" },
    { id: "RC-1093", patient: "Mariam K.", service: "Pediatrics", time: "14:22" },
    { id: "RC-1094", patient: "Youssef S.", service: "General Medicine", time: "14:30" }
  ]);
  const [onlineQueue, setOnlineQueue] = useState<typeof offlineQueue>([]);
  const [syncProgress, setSyncProgress] = useState(0);

  const startOfflineSync = () => {
    if (connectionState === "online" || connectionState === "syncing") return;
    setConnectionState("syncing");
    setSyncProgress(0);

    const interval = setInterval(() => {
      setSyncProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          setConnectionState("online");
          setOnlineQueue(prevOnline => [...prevOnline, ...offlineQueue]);
          setOfflineQueue([]);
          return 100;
        }
        return prev + 10;
      });
    }, 300);
  };

  const resetSyncSimulator = () => {
    setConnectionState("offline");
    setOfflineQueue([
      { id: "RC-1092", patient: "Ahmed A.", service: "Cardiology", time: "14:15" },
      { id: "RC-1093", patient: "Mariam K.", service: "Pediatrics", time: "14:22" },
      { id: "RC-1094", patient: "Youssef S.", service: "General Medicine", time: "14:30" }
    ]);
    setOnlineQueue([]);
    setSyncProgress(0);
  };

  // --- PUBLIC LEDGER MULTI-CURRENCY STATE ---
  const [selectedCurrency, setSelectedCurrency] = useState<"USD" | "ILS" | "EUR">("USD");
  const currencySymbols = { USD: "$", ILS: "₪", EUR: "€" };
  const exchangeRates = { USD: 1, ILS: 3.75, EUR: 0.92 };

  const initialLedgerData = [
    { id: "TX-4091", descAr: "توزيع طرود نظافة وصحة شخصية", descEn: "Hygiene kits distribution", costUsd: 4200, category: "Water & Hygiene" },
    { id: "TX-4092", descAr: "توفير مياه صالحة للشرب بمخيم النصيرات", descEn: "Potable water supply - Nuseirat Camp", costUsd: 8500, category: "Water & Sanitation" },
    { id: "TX-4093", descAr: "تأمين إمدادات طبية لمستوصف دير البلح", descEn: "Medical supplies delivery - Deir al-Balah Clinic", costUsd: 15400, category: "Healthcare" }
  ];

  // --- AI DISPATCH STATE ---
  const [aiState, setAiState] = useState<"idle" | "listening" | "transcribing" | "routing" | "complete">("idle");
  const [aiWaveforms, setAiWaveforms] = useState<number[]>([]);

  useEffect(() => {
    if (aiState === "listening") {
      const interval = setInterval(() => {
        setAiWaveforms(Array.from({ length: 15 }, () => Math.random() * 30 + 5));
      }, 100);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [aiState]);

  const triggerAiDispatch = () => {
    setAiState("listening");
    setTimeout(() => {
      setAiState("transcribing");
      setTimeout(() => {
        setAiState("routing");
        setTimeout(() => {
          setAiState("complete");
        }, 2000);
      }, 2000);
    }, 2000);
  };

  const resetAiDispatch = () => {
    setAiState("idle");
    setAiWaveforms([]);
  };

  return (
    <section 
      className="py-12 sm:py-16 border-b border-border/40 bg-gradient-to-b from-background via-muted/5 to-background relative overflow-hidden"
      data-testid="global-command-hud-section"
    >
      <style>{`
        @keyframes scanLine {
          0% { top: 0%; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { top: 100%; opacity: 0; }
        }
      `}</style>
      {/* Cinematic dotted mesh overlay */}
      <div className="absolute inset-0 bg-grid bg-grid-fade pointer-events-none" aria-hidden="true" />
      
      <div 
        className="absolute top-10 right-10 w-[400px] h-[400px] bg-primary/5 rounded-full blur-[140px] pointer-events-none" 
        aria-hidden="true"
      />
      <div 
        className="absolute bottom-10 left-10 w-[400px] h-[400px] bg-gold/5 rounded-full blur-[140px] pointer-events-none" 
        aria-hidden="true"
      />

      <div className="container mx-auto max-w-7xl px-5 lg:px-8 relative">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 mb-4 dark:bg-emerald-500/20">
            <Activity className="h-3.5 w-3.5 animate-pulse" />
            <span>{isRtl ? "نظام العمليات الإنسانية الذكي" : "Global Operations & Coordination Engine"}</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight text-foreground font-display">
            {isRtl 
              ? "محاكاة غُرفة العمليات والتحكم اللامركزي" 
              : "Live Command Centre & Protocol Simulator"}
          </h2>
          <p className="mt-4 text-base sm:text-lg text-muted-foreground leading-relaxed">
            {isRtl 
              ? "تفاعل مباشرة مع التقنيات المبتكرة التي نستخدمها للتفوق على البنى التحتية التقليدية للإغاثة، بدءاً من التشفير الصفري والتحقق من الهوية وحتى الاتصالات الفضائية وتوزيع السيولة المالي الذكي." 
              : "Interact directly with the engineering models designed to bypass broken infrastructure: zero-trust credential audits, asynchronous satellite syncing, transparent ledgers, and AI-driven triage."}
          </p>
        </div>

        {/* Outer Command Center Shell */}
        <div className="surface-card bg-card/60 backdrop-blur-xl border-border/60 overflow-hidden shadow-2xl relative">
          
          {/* Top Operational Status Bar */}
          <div className="border-b border-border/40 bg-muted/40 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-[11px] font-mono tracking-wider text-muted-foreground">
            <div className="flex items-center gap-5">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-foreground font-bold">SYSTEM: ACTIVE</span>
              </div>
              <span className="hidden sm:inline">|</span>
              <div className="hidden sm:flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 text-primary" />
                <span>GATEWAY: RAHMANET-ORBITAL-3</span>
              </div>
            </div>
            
            {/* Simulation Controls / Mini Display */}
            <div className="flex items-center gap-4">
              <span>LEDGER PROTOCOL: V2.1.0</span>
              <span className="hidden md:inline">|</span>
              <span className="hidden md:inline text-primary font-bold">ZKP-PROOF: SHAKE256-ACTIVE</span>
            </div>
          </div>

          {/* Interactive Shell Layout Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] min-h-[500px]">
            
            {/* Sidebar Controller */}
            <div className="border-b lg:border-b-0 lg:border-r border-border/40 p-4 bg-muted/20 flex flex-col gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80 px-2 mb-2 font-mono">
                {isRtl ? "قنوات المحاكاة" : "SIMULATION CHANNELS"}
              </span>

              {[
                {
                  id: "gov",
                  titleAr: "بوابة الرقابة السيادية",
                  titleEn: "Sovereign Rebuild Hub",
                  descAr: "حوكمة الإعمار وتراخيص البناء",
                  descEn: "Reconstruction & NGO permits",
                  icon: Building2,
                  color: "hover:bg-amber-500/10 hover:text-amber-400 border-amber-500/20"
                },
                {
                  id: "howeity",
                  titleAr: "تدقيق الهوية (Howeity VC)",
                  titleEn: "Identity Verification VC",
                  descAr: "توقيع وتشفير الهويات رقمياً",
                  descEn: "Zero-Knowledge identity checks",
                  icon: Fingerprint,
                  color: "hover:bg-teal-500/10 hover:text-teal-400 border-teal-500/20"
                },
                {
                  id: "sync",
                  titleAr: "مزامنة الأقمار الصناعية",
                  titleEn: "Satellite Sync Engine",
                  descAr: "العمل اللامركزي دون إنترنت",
                  descEn: "Asynchronous offline sync",
                  icon: Satellite,
                  color: "hover:bg-blue-500/10 hover:text-blue-400 border-blue-500/20"
                },
                {
                  id: "ledger",
                  titleAr: "الدفتر المالي والشفافية",
                  titleEn: "Public Financial Ledger",
                  descAr: "تدقيق العملات الفوري وتدفقها",
                  descEn: "Multi-currency block audits",
                  icon: Coins,
                  color: "hover:bg-emerald-500/10 hover:text-emerald-400 border-emerald-500/20"
                },
                {
                  id: "ai",
                  titleAr: "مُوجّه الاستجابة (AtherAi)",
                  titleEn: "AI Sound Dispatcher",
                  descAr: "تحويل الصوت لبلاغ مصنف",
                  descEn: "Automated audio triage",
                  icon: Activity,
                  color: "hover:bg-rose-500/10 hover:text-rose-400 border-rose-500/20"
                }
              ].map(tab => {
                const TabIcon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`w-full flex items-center gap-3.5 rounded-xl p-3.5 text-start transition-all border ${
                      active 
                        ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/10" 
                        : "bg-transparent text-foreground border-transparent hover:border-border/60"
                    } ${tab.color}`}
                  >
                    <div className={`p-1.5 rounded-lg ${active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground group-hover:text-foreground"}`}>
                      <TabIcon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold truncate">
                        {isRtl ? tab.titleAr : tab.titleEn}
                      </div>
                      <div className={`text-[10px] truncate ${active ? "text-white/80" : "text-muted-foreground"}`}>
                        {isRtl ? tab.descAr : tab.descEn}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Rolling System Ticker inside Sidebar (Global Ticker) */}
              <div className="mt-auto pt-6 border-t border-border/40 hidden lg:flex flex-col gap-2.5">
                <span className="text-[10px] font-bold tracking-widest text-muted-foreground/60 flex items-center gap-1 font-mono">
                  <Terminal className="h-3 w-3" />
                  REAL-TIME LOGS
                </span>
                <div className="font-mono text-[9px] text-muted-foreground leading-relaxed space-y-1.5 bg-background/50 p-2.5 rounded-lg border border-border/40">
                  {systemLogs.map((log, idx) => (
                    <div key={idx} className="truncate select-none ticker-fade">
                      {log}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Main Interactive Screen */}
            <div className="p-6 sm:p-8 flex flex-col justify-between bg-background/30">
              
              {/* --- TAB 0: SOVEREIGN GOVERNMENT HUB --- */}
              {activeTab === "gov" && (
                <div className="h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-bold text-amber-500 flex items-center gap-1 font-mono">
                        <Building2 className="h-3.5 w-3.5" />
                        SOVEREIGN RECONSTRUCTION & CIVIL REGISTRY CONTROL
                      </span>
                      <span className="text-[10px] uppercase bg-amber-500/10 text-amber-600 dark:bg-amber-500/25 dark:text-amber-400 px-2 py-0.5 rounded border border-amber-500/20 font-mono">
                        POSTGRES-LINKED
                      </span>
                    </div>

                    <h3 className="text-xl font-bold text-foreground mb-2">
                      {isRtl ? "محاكاة الحوكمة السيادية وإعمار غزة" : "Sovereign Gaza Reconstruction Command"}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground mb-6">
                      {isRtl 
                        ? "تحكم في تراخيص البناء، وفوض المنظمات الأهلية للمشاركة في الإعمار، وتتبع سير عمليات البناء والدمار جغرافياً عبر محافظات غزة بالوقت الحقيقي." 
                        : "Interact with the reconstruction and NGO delegation portal. Sign permits, approve contractor roles, and check computed safety indices in real-time."}
                    </p>

                    {/* Stats summary widgets inside tab */}
                    <div className="grid grid-cols-3 gap-3 mb-6">
                      <div className="bg-background/60 p-3 rounded-xl border border-border/40 text-center">
                        <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-wider block">{isRtl ? "معدل الإعمار" : "Rebuild Rate"}</span>
                        <span className="text-base font-extrabold text-amber-500 font-mono">{govStats.rebuiltRate}%</span>
                      </div>
                      <div className="bg-background/60 p-3 rounded-xl border border-border/40 text-center">
                        <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-wider block">{isRtl ? "التراخيص المسجلة" : "Total Permits"}</span>
                        <span className="text-base font-extrabold text-foreground font-mono">{govStats.totalPermits}</span>
                      </div>
                      <div className="bg-background/60 p-3 rounded-xl border border-border/40 text-center">
                        <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-wider block">{isRtl ? "الهيئات المعتمدة" : "Active NGOs"}</span>
                        <span className="text-base font-extrabold text-emerald-500 font-mono">{govStats.activeNgos}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
                      {/* Left: Rebuild permits list */}
                      <div className="bg-muted/30 border border-border/40 rounded-xl p-4 flex flex-col justify-between min-h-[160px]">
                        <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold border-b pb-1 mb-2">
                          {isRtl ? "تراخيص بانتظار الختم والتوقيع" : "Permits Awaiting Sovereign Seal"}
                        </div>
                        <div className="space-y-2">
                          <div 
                            onClick={() => setSelectedGovPermit("P-992")}
                            className={`p-2 rounded-lg border text-[11px] cursor-pointer transition-all ${
                              selectedGovPermit === "P-992" 
                                ? "bg-primary/5 border-primary/40" 
                                : "bg-background/50 border-border/40 hover:bg-background"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold font-mono">PERMIT-GAZA-992</span>
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${govSigned992 ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600 animate-pulse"}`}>
                                {govSigned992 ? (isRtl ? "موقع" : "Sealed") : (isRtl ? "معلق" : "Pending")}
                              </span>
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-1 truncate">{isRtl ? "حي الرمال - مربع سكني 4" : "Rimal North Block 4"}</div>
                          </div>

                          <div 
                            onClick={() => setSelectedGovPermit("P-310")}
                            className={`p-2 rounded-lg border text-[11px] cursor-pointer transition-all ${
                              selectedGovPermit === "P-310" 
                                ? "bg-primary/5 border-primary/40" 
                                : "bg-background/50 border-border/40 hover:bg-background"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold font-mono">PERMIT-GAZA-310</span>
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${govSigned310 ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600 animate-pulse"}`}>
                                {govSigned310 ? (isRtl ? "موقع" : "Sealed") : (isRtl ? "معلق" : "Pending")}
                              </span>
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-1 truncate">{isRtl ? "مركز خان يونس الطبي - الجناح ب" : "Khan Yunis Clinic - Wing B"}</div>
                          </div>
                        </div>
                      </div>

                      {/* Right: Selected Permit details & Laser signing sweep */}
                      <div className="bg-background border border-border/40 rounded-xl p-4 flex flex-col justify-between min-h-[160px] relative overflow-hidden">
                        {govSigning && (
                          <div className="absolute inset-0 bg-background/70 backdrop-blur-xs flex flex-col items-center justify-center z-20">
                            <Zap className="h-6 w-6 text-amber-500 animate-bounce mb-2" />
                            <div className="w-24 bg-muted h-1 rounded-full overflow-hidden">
                              <div className="bg-amber-500 h-full transition-all duration-200" style={{ width: `${govSigningProgress}%` }} />
                            </div>
                          </div>
                        )}
                        {/* Laser line effect */}
                        {govSigning && (
                          <div className="absolute inset-x-0 h-0.5 bg-amber-500 shadow-[0_0_10px_#f59e0b] animate-[scanLine_1s_ease-in-out_infinite] z-10 pointer-events-none" />
                        )}

                        <div className="space-y-1.5 select-none">
                          <span className="text-[9px] font-mono font-bold text-muted-foreground uppercase">{isRtl ? "تفاصيل الترخيص المحدد:" : "Selected Permit Details:"}</span>
                          {selectedGovPermit === "P-992" ? (
                            <>
                              <div className="text-xs font-bold text-foreground">{isRtl ? "المستفيد: عائلة أبو محمد (9 أفراد)" : "Abu Mohammed Family (9 members)"}</div>
                              <div className="text-[10px] text-muted-foreground">{isRtl ? "الضرر: انهيار كامل للهيكل الخرساني والأساسات." : "Damage: Complete foundation & structural collapse."}</div>
                              <div className="text-[10px] text-muted-foreground">{isRtl ? "أسباب الأولوية: وجود أطفال رضع وتحت خط الفقر." : "Priority rationale: Infant presence & high vulnerability score."}</div>
                            </>
                          ) : (
                            <>
                              <div className="text-xs font-bold text-foreground">{isRtl ? "المستفيد: مستوصف خان يونس المركزي" : "Khan Yunis Central Clinic wing"}</div>
                              <div className="text-[10px] text-muted-foreground">{isRtl ? "الضرر: أضرار جزئية بالجناح الشرقي لغرف الطوارئ." : "Damage: Severe shrapnel impact on emergency rooms."}</div>
                              <div className="text-[10px] text-muted-foreground">{isRtl ? "أسباب الأولوية: مرفق صحي حيوي يخدم 12,000 مواطن." : "Priority rationale: Critical healthcare facility serving 12k citizens."}</div>
                            </>
                          )}

                          {/* Live logs inside screen */}
                          {govLogs.length > 0 && (
                            <div className="mt-2 bg-muted/40 p-2 rounded text-[8px] font-mono text-muted-foreground leading-normal space-y-0.5 max-h-14 overflow-y-auto">
                              {govLogs.map((log, index) => (
                                <div key={index} className="truncate">{log}</div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2">
                          <span className="text-[9px] font-mono text-muted-foreground">
                            {selectedGovPermit === "P-992" 
                              ? (govSigned992 ? "✓ VALID RECORD" : "AWAITING SEAL")
                              : (govSigned310 ? "✓ VALID RECORD" : "AWAITING SEAL")
                            }
                          </span>
                          <button
                            onClick={handleGovSign}
                            disabled={selectedGovPermit === "P-992" ? govSigned992 : govSigned310}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[10px] disabled:opacity-50 transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <Zap className="h-3 w-3" />
                            <span>{isRtl ? "توقيع بالختم المشفّر" : "Sign with Seal"}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <Link
                      href="/gov/dashboard"
                      className="px-6 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      <span>{isRtl ? "الدخول للبوابة الحكومية الكاملة" : "Launch Full Government Hub"}</span>
                      <Arrow className="h-3.5 w-3.5" />
                    </Link>
                    {(govSigned992 || govSigned310) && (
                      <button
                        onClick={resetGovSimulator}
                        className="px-4 py-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold transition-all cursor-pointer"
                      >
                        {isRtl ? "إعادة ضبط التراخيص" : "Reset Permits"}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* --- TAB 1: HOWEITY DIGITAL IDENTIFICATION --- */}
              {activeTab === "howeity" && (
                <div className="h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-bold text-teal-500 flex items-center gap-1 font-mono">
                        <Lock className="h-3.5 w-3.5" />
                        DECENTRALIZED IDENTITY AUDIT ENGINE
                      </span>
                      <span className="text-[10px] uppercase bg-teal-500/10 text-teal-600 dark:bg-teal-500/25 dark:text-teal-400 px-2 py-0.5 rounded border border-teal-500/20 font-mono">
                        W3C-VERIFIABLE
                      </span>
                    </div>

                    <h3 className="text-xl font-bold text-foreground mb-2">
                      {isRtl ? "محاكمة التوقيع وفك التشفير الصفري (ZKP)" : "Cryptographic Signature & Zero-Knowledge Verification"}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground mb-6">
                      {isRtl 
                        ? "تحقق من مصداقية المستفيدين والمؤسسات على حد سواء، دون الكشف عن هوياتهم الحقيقية بشكل مكشوف. يقوم هذا النظام بمطابقة التواقيع وتوليد شهادة تشفير معتمدة." 
                        : "Simulate identity auditing. Verifiable Credentials use asymmetric cryptography to check validity locally. Zero-Knowledge proofs protect privacy in operations."}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
                      
                      {/* Left Block: JSON VC payload */}
                      <div className="bg-muted/30 border border-border/40 rounded-xl p-4 font-mono text-[10px] leading-relaxed relative overflow-hidden select-none">
                        <div className="absolute top-2 right-2 flex items-center gap-1.5 text-[8px] bg-background/80 px-1.5 py-0.5 rounded border">
                          <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                          <span>PAYLOAD</span>
                        </div>
                        <div className="text-muted-foreground select-text overflow-y-auto max-h-40 scrollbar-thin">
                          <span className="text-teal-500">{"{"}</span><br />
                          {"  "}<span className="text-amber-500">"@context"</span>: ["https://www.w3.org/2018/credentials/v1"],<br />
                          {"  "}<span className="text-amber-500">"type"</span>: ["VerifiableCredential", "RahmaId"],<br />
                          {"  "}<span className="text-amber-500">"issuer"</span>: "did:rahma:cairo-root-authority",<br />
                          {"  "}<span className="text-amber-500">"credentialSubject"</span>: {"{"}<br />
                          {"    "}<span className="text-amber-500">"did"</span>: "did:rahma:beneficiary-7801a2c",<br />
                          {"    "}<span className="text-amber-500">"role"</span>: "verified_medical_responder",<br />
                          {"    "}<span className="text-amber-500">"trustScore"</span>: 96<br />
                          {"  "}{"}"},<br />
                          {"  "}<span className="text-amber-500">"proof"</span>: {"{"}<br />
                          {"    "}<span className="text-amber-500">"type"</span>: "Ed25519Signature2020",<br />
                          {"    "}<span className="text-amber-500">"jws"</span>: "eyJhbGciOiJEdDI1NTE5..."<br />
                          {"  "}{"}"}<br />
                          <span className="text-teal-500">{"}"}</span>
                        </div>
                      </div>

                      {/* Right Block: Live verification telemetry logs */}
                      <div className="bg-background border border-border/40 rounded-xl p-4 flex flex-col justify-between min-h-[160px] relative overflow-hidden">
                        
                        {/* pulsing scanner line */}
                        {verifyingHoweity && (
                          <div className="absolute inset-x-0 h-0.5 bg-teal-500/80 shadow-[0_0_10px_#14b8a6] animate-[scanLine_2s_ease-in-out_infinite] z-10 pointer-events-none" />
                        )}

                        <div className="space-y-2 max-h-36 overflow-y-auto scrollbar-thin select-none">
                          {howeityLogs.length === 0 ? (
                            <div className="text-xs text-muted-foreground text-center py-8 font-mono">
                              {isRtl ? "انتظار أمر الفحص والتشفير..." : "Awaiting verification launch..."}
                            </div>
                          ) : (
                            howeityLogs.map((log, index) => (
                              <div key={index} className="flex gap-2 items-start text-[10px] font-mono leading-tight">
                                <span className="text-muted-foreground/60 select-none">[{log.time}]</span>
                                <span className={
                                  log.type === "success" ? "text-emerald-500 font-semibold" :
                                  log.type === "warning" ? "text-amber-500" : "text-teal-500"
                                }>
                                  {isRtl ? log.msgAr : log.msgEn}
                                </span>
                              </div>
                            ))
                          )}
                        </div>

                        {howeitySuccess && (
                          <div className="mt-3 bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs rounded-lg p-2 flex items-center gap-2 border border-emerald-500/20 font-sans">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>
                              {isRtl 
                                ? "تم التوقيع بنجاح. رمز البصمة متطابق!" 
                                : "Integrity seal matched perfectly. Public key signed."}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={startHoweityVerification}
                      disabled={verifyingHoweity}
                      className="px-6 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                    >
                      {verifyingHoweity ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          <span>{isRtl ? "جاري التدقيق الرقمي..." : "Verifying Cryptography..."}</span>
                        </>
                      ) : (
                        <>
                          <Fingerprint className="h-3.5 w-3.5" />
                          <span>{isRtl ? "بدء التحقق من الهوية" : "Run Cryptographic Check"}</span>
                        </>
                      )}
                    </button>
                    {howeitySuccess && (
                      <button 
                        onClick={() => {
                          window.print();
                        }}
                        className="px-4 py-2.5 rounded-lg border hover:bg-muted text-xs font-semibold transition-all flex items-center gap-1.5"
                      >
                        <Award className="h-3.5 w-3.5" />
                        <span>{isRtl ? "تنزيل شهادة التحقق" : "Print Verified Cert"}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* --- TAB 2: OFFLINE SAT-SYNC SIMULATOR --- */}
              {activeTab === "sync" && (
                <div className="h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-bold text-blue-500 flex items-center gap-1 font-mono">
                        <Satellite className="h-3.5 w-3.5" />
                        ASYNCHRONOUS OFFLINE SYNC PROTOCOL
                      </span>
                      <span className="text-[10px] uppercase bg-blue-500/10 text-blue-600 dark:bg-blue-500/25 dark:text-blue-400 px-2 py-0.5 rounded border border-blue-500/20 font-mono">
                        INDEXED-DB
                      </span>
                    </div>

                    <h3 className="text-xl font-bold text-foreground mb-2">
                      {isRtl ? "بوابة مزامنة الطوابير والعيادات دون اتصال" : "Asynchronous Camp Clinic Sync Simulator"}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground mb-6">
                      {isRtl 
                        ? "في حالات انقطاع الشبكات التام، تعمل بوابة دوري محلياً على المتصفح وتخزن بطاقات المرضى بأمان. بمجرد توفر اتصال بالأقمار الصناعية، تُرحّل البيانات للخادم تدريجياً." 
                        : "Verify peer-to-peer data sync. When connectivity is zero, the local clinic client handles scheduling in local memory. Restore link via satellite to sync data safely."}
                    </p>

                    {/* Node Visualizer Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-[1fr_120px_1fr] items-center gap-4 bg-muted/20 border border-border/40 rounded-xl p-5 mb-6">
                      
                      {/* Left: Camp Clinic Offline Node */}
                      <div className="bg-background rounded-xl p-4 border border-border/40 text-center flex flex-col items-center justify-center relative overflow-hidden">
                        <div className="absolute top-2 left-2 flex items-center gap-1 text-[8px] font-mono text-muted-foreground uppercase">
                          <Database className="h-2 w-2" />
                          <span>LOCAL DB</span>
                        </div>
                        
                        <div className="w-10 h-10 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center mb-2">
                          <WifiOff className="h-5 w-5" />
                        </div>
                        <div className="text-xs font-bold">{isRtl ? "العيادة الميدانية (أوفلاين)" : "Camp Clinic Node"}</div>
                        
                        <div className="mt-3 w-full bg-muted/60 p-2 rounded text-[10px] text-start font-mono leading-tight space-y-1">
                          <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold border-b pb-1 mb-1">
                            {isRtl ? "بطاقات منتظرة بالمخزن" : "Queue Buffer (IndexedDB)"}
                          </div>
                          {offlineQueue.length === 0 ? (
                            <div className="text-emerald-500 font-bold text-center py-2">{isRtl ? "لا توجد بطاقات معلقة" : "0 items queued (empty)"}</div>
                          ) : (
                            offlineQueue.map(item => (
                              <div key={item.id} className="flex justify-between text-muted-foreground">
                                <span>{item.id} - {item.patient}</span>
                                <span>{item.time}</span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Middle: Link status & Satellite animation */}
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Satellite className={`h-8 w-8 text-blue-500 ${connectionState === "syncing" ? "animate-bounce" : ""}`} />
                        <div className={`text-[10px] font-mono font-bold uppercase rounded px-2 py-0.5 border ${
                          connectionState === "offline" ? "bg-rose-500/10 text-rose-500 border-rose-500/20" :
                          connectionState === "syncing" ? "bg-amber-500/10 text-amber-500 border-amber-500/20 animate-pulse" :
                          "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                        }`}>
                          {connectionState === "offline" ? (isRtl ? "منقطع" : "Offline") :
                           connectionState === "syncing" ? (isRtl ? "جاري النقل..." : "Syncing...") :
                           (isRtl ? "متصل" : "Synced")}
                        </div>

                        {connectionState === "syncing" && (
                          <div className="w-full bg-muted h-1.5 rounded-full overflow-hidden">
                            <div className="bg-blue-500 h-full transition-all duration-300" style={{ width: `${syncProgress}%` }} />
                          </div>
                        )}
                      </div>

                      {/* Right: Central Cloud Server Node */}
                      <div className="bg-background rounded-xl p-4 border border-border/40 text-center flex flex-col items-center justify-center relative overflow-hidden">
                        <div className="absolute top-2 left-2 flex items-center gap-1 text-[8px] font-mono text-muted-foreground uppercase">
                          <Server className="h-2 w-2" />
                          <span>CLOUD SYNC</span>
                        </div>
                        
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-2 ${connectionState === "online" ? "bg-emerald-500/10 text-emerald-500" : "bg-muted text-muted-foreground"}`}>
                          <Wifi className="h-5 w-5" />
                        </div>
                        <div className="text-xs font-bold">{isRtl ? "الخادم المركزي (أونلاين)" : "Global Cloud Server"}</div>

                        <div className="mt-3 w-full bg-muted/60 p-2 rounded text-[10px] text-start font-mono leading-tight space-y-1">
                          <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold border-b pb-1 mb-1">
                            {isRtl ? "سجلات الخادم المستلمة" : "Central Sync Feed"}
                          </div>
                          {onlineQueue.length === 0 ? (
                            <div className="text-muted-foreground/60 text-center py-2">{isRtl ? "انتظار النبض اللاسلكي..." : "Awaiting data stream..."}</div>
                          ) : (
                            onlineQueue.map(item => (
                              <div key={item.id} className="flex justify-between text-emerald-500 font-bold">
                                <span>{item.id} - {item.patient}</span>
                                <span>SYNCED</span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={startOfflineSync}
                      disabled={connectionState !== "offline"}
                      className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Satellite className="h-3.5 w-3.5" />
                      <span>{isRtl ? "محاكاة إعادة الاتصال بالمظلة اللاسلكية" : "Initialize Satellite Link"}</span>
                    </button>
                    {(connectionState === "online" || connectionState === "syncing") && (
                      <button
                        onClick={resetSyncSimulator}
                        className="px-4 py-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold transition-all cursor-pointer"
                      >
                        {isRtl ? "إعادة ضبط المحاكاة" : "Reset Link"}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* --- TAB 3: PUBLIC LEDGER & MULTI-CURRENCY --- */}
              {activeTab === "ledger" && (
                <div className="h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-bold text-emerald-500 flex items-center gap-1 font-mono">
                        <Coins className="h-3.5 w-3.5" />
                        PUBLIC FINANCIAL LEDGER & AUDITING
                      </span>
                      {/* Currency selectors */}
                      <div className="flex items-center gap-1 rounded-lg border p-0.5 bg-background select-none text-[10px] font-mono">
                        {(["USD", "ILS", "EUR"] as const).map(curr => (
                          <button
                            key={curr}
                            onClick={() => setSelectedCurrency(curr)}
                            className={`px-2 py-1 rounded-md font-bold transition-all cursor-pointer ${
                              selectedCurrency === curr 
                                ? "bg-emerald-500 text-white shadow-sm" 
                                : "text-muted-foreground hover:bg-muted"
                            }`}
                          >
                            {curr}
                          </button>
                        ))}
                      </div>
                    </div>

                    <h3 className="text-xl font-bold text-foreground mb-2">
                      {isRtl ? "دفتر التدقيق العام وتتبع المعاملات المالية والمواد" : "Real-time Public Ledger Multi-Currency Audit"}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground mb-6">
                      {isRtl 
                        ? "شفافية مطلقة للشركاء والجهات الدولية المانحة. يتم تخزين جميع نفقات وتوزيعات الإغاثة بعملات متعددة مع إمكانية تحديث التقييم الفوري وتحويل الميزانيات تلقائياً." 
                        : "Zero leakages. Verify how our open-book distribution logs convert exchange rates instantly to give donors an audit trail of physical goods and funding paths."}
                    </p>

                    {/* Ledger Audit Table */}
                    <div className="border border-border/40 rounded-xl overflow-hidden bg-background">
                      <div className="grid grid-cols-[80px_1fr_100px] border-b border-border/40 bg-muted/40 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-mono">
                        <span>TX ID</span>
                        <span>{isRtl ? "الوصف وفئة التوزيع" : "Distribution & Category"}</span>
                        <span className="text-end">{isRtl ? "القيمة المحولة" : "Cost Value"}</span>
                      </div>
                      <div className="divide-y divide-border/40 text-xs max-h-48 overflow-y-auto scrollbar-thin">
                        {initialLedgerData.map(tx => {
                          const convertedCost = tx.costUsd * exchangeRates[selectedCurrency];
                          return (
                            <div key={tx.id} className="grid grid-cols-[80px_1fr_100px] items-center px-4 py-3 hover:bg-muted/10 font-mono">
                              <span className="text-muted-foreground/80">{tx.id}</span>
                              <div className="flex flex-col gap-0.5 min-w-0 pr-4">
                                <span className="font-sans font-bold text-foreground truncate">
                                  {isRtl ? tx.descAr : tx.descEn}
                                </span>
                                <span className="text-[9px] text-primary">{tx.category}</span>
                              </div>
                              <span className="text-end font-bold text-emerald-500 whitespace-nowrap">
                                {currencySymbols[selectedCurrency]}{" "}
                                {convertedCost.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground mt-4 pt-4 border-t border-border/40">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      <span>{isRtl ? "محدث بالكامل مع سعر الصرف التلقائي" : "Live conversions cached based on local bank rates."}</span>
                    </span>
                    <a
                      href="/ledger"
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
                    >
                      <span>{isRtl ? "عرض السجل المالي الكامل" : "View Entire Public Ledger"}</span>
                      <Arrow className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {/* --- TAB 4: AI DISPATCH (ATHERS-AI) --- */}
              {activeTab === "ai" && (
                <div className="h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-bold text-rose-500 flex items-center gap-1 font-mono">
                        <Activity className="h-3.5 w-3.5" />
                        ATHERAI VOICE INTERPRETATION & DISPATCH
                      </span>
                      <span className="text-[10px] uppercase bg-rose-500/10 text-rose-600 dark:bg-rose-500/25 dark:text-rose-400 px-2 py-0.5 rounded border border-rose-500/20 font-mono">
                        VOICE-TO-JSON
                      </span>
                    </div>

                    <h3 className="text-xl font-bold text-foreground mb-2">
                      {isRtl ? "مُعالج المكالمات وبلاغات الطوارئ الصوتية بالذكاء الاصطناعي" : "Autonomous Emergency Voice Triage Simulator"}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground mb-6">
                      {isRtl 
                        ? "يقوم الذكاء الاصطناعي الخاص بالمنصة بتحليل استغاثات المرضى الصوتية المباشرة فور تسجيلها، تحويلها لنص، تحديد الأولويات تلقائياً، واقتراح أقرب المستجيبين المؤهلين لحل البلاغ." 
                        : "Simulate voice aid intake. AtherAi captures spoken distress in Arabic, generates transcripts, scores vulnerability indices, and pairs the case with local support networks automatically."}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
                      
                      {/* Left: Waveform interface */}
                      <div className="bg-background border border-border/40 rounded-xl p-5 flex flex-col items-center justify-center min-h-[160px] relative overflow-hidden select-none">
                        {aiState === "idle" && (
                          <button
                            onClick={triggerAiDispatch}
                            className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-lg shadow-rose-600/20 hover:scale-105 transition-all cursor-pointer"
                          >
                            <Play className="h-6 w-6 fill-current" />
                          </button>
                        )}

                        {aiState === "listening" && (
                          <div className="flex flex-col items-center gap-4">
                            {/* Waveforms animation */}
                            <div className="flex items-center gap-1 h-10 px-4">
                              {aiWaveforms.map((h, i) => (
                                <div
                                  key={i}
                                  className="w-1 bg-rose-500 rounded-full transition-all duration-100"
                                  style={{ height: `${h}px` }}
                                />
                              ))}
                            </div>
                            <span className="text-xs text-rose-500 font-mono animate-pulse uppercase font-bold">
                              {isRtl ? "مكالمة واردة: جاري الاستماع..." : "INCOMING: RECORDING AUDIO..."}
                            </span>
                          </div>
                        )}

                        {aiState === "transcribing" && (
                          <div className="flex flex-col items-center gap-3 text-center">
                            <RefreshCw className="h-8 w-8 text-rose-500 animate-spin" />
                            <span className="text-xs text-muted-foreground font-mono">
                              {isRtl ? "جاري تحويل الصوت إلى نص بالذكاء الاصطناعي..." : "AtherAi models processing audio spectrum..."}
                            </span>
                          </div>
                        )}

                        {aiState === "routing" && (
                          <div className="flex flex-col items-center gap-3 text-center">
                            <Activity className="h-8 w-8 text-primary animate-pulse" />
                            <span className="text-xs text-muted-foreground font-mono">
                              {isRtl ? "توليد مصفوفة الحاجة وتحديد مسار الإغاثة..." : "Generating vulnerability payload & responder routing..."}
                            </span>
                          </div>
                        )}

                        {aiState === "complete" && (
                          <div className="flex flex-col items-center gap-2 text-center text-emerald-500">
                            <CheckCircle2 className="h-10 w-10 shrink-0" />
                            <span className="text-xs font-bold font-mono">
                              {isRtl ? "تم التحليل والتوجيه بنجاح!" : "DISPATCH READY & QUEUED"}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Right: AI Output Console */}
                      <div className="bg-muted/30 border border-border/40 rounded-xl p-4 font-mono text-[10px] leading-relaxed flex flex-col justify-between max-h-[160px] overflow-y-auto scrollbar-thin">
                        <div className="text-muted-foreground">
                          {aiState === "idle" && (
                            <div className="text-center py-10 text-muted-foreground/60">
                              {isRtl ? "انقر زر التشغيل لمحاكاة التوجيه الذكي" : "Click simulator trigger to start triage"}
                            </div>
                          )}

                          {aiState === "listening" && (
                            <div className="text-slate-400">
                              {"[AUDIO BUFFERING]: Capturing voice frequencies..."}
                            </div>
                          )}

                          {(aiState === "transcribing" || aiState === "routing" || aiState === "complete") && (
                            <div className="space-y-1 font-mono">
                              <div className="text-rose-400 font-bold">TRANSCRIPT:</div>
                              <div className="text-slate-300 font-sans italic bg-background/50 p-2 rounded border border-border/40 leading-snug">
                                "{isRtl 
                                  ? "أنا أم لثلاثة أطفال في مدرسة إيواء النصيرات. نحتاج إلى رعاية طبية لجرعات الربو وحليب أطفال ومياه نظيفة للعيش..."
                                  : "I am a mother of three in Nuseirat shelter camp. We need critical medications for asthma, baby milk, and clean water..."
                                }"
                              </div>
                              {aiState !== "transcribing" && (
                                <div className="pt-2 space-y-1">
                                  <div><span className="text-amber-400 font-bold">VULNERABILITY INDEX:</span> 8.8/10 (CRITICAL)</div>
                                  <div><span className="text-blue-400 font-bold">DETECTED NEEDS:</span> Medications, Food (Baby Milk), Water</div>
                                  <div><span className="text-emerald-400 font-bold">RECOMMENDED PARTNER:</span> Nuseirat Medical Center (94% match)</div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {aiState === "idle" ? (
                      <button
                        onClick={triggerAiDispatch}
                        className="px-6 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition-all flex items-center gap-2 cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{isRtl ? "بدء محاكاة الاتصال الصوتي وتوجيهه" : "Trigger Voice AI Triage"}</span>
                      </button>
                    ) : (
                      <button
                        onClick={resetAiDispatch}
                        className="px-4 py-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold transition-all cursor-pointer"
                      >
                        {isRtl ? "إعادة تعيين المحاكاة" : "Reset Simulator"}
                      </button>
                    )}
                  </div>
                </div>
              )}

            </div>
          </div>

        </div>

      </div>
    </section>
  );
}
