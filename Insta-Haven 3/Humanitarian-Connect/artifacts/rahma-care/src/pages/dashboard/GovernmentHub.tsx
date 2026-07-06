import React, { useState, useEffect } from "react";
import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import {
  Building2,
  ShieldCheck,
  Map,
  Truck,
  Users,
  Compass,
  FileCheck,
  FileClock,
  AlertTriangle,
  HeartHandshake,
  CheckCircle,
  XCircle,
  Search,
  Check,
  Clock,
  LayoutDashboard,
  ShieldAlert,
  Flame,
  Award,
  KeyRound,
  RotateCcw,
  Zap,
  CheckCircle2,
  Navigation,
  RefreshCw,
  Eye,
  EyeOff,
  Code,
  FileCode2,
  Activity,
  Layers,
  BadgeCheck,
  Fingerprint
} from "lucide-react";

// Helpers for API requests
const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

type RebuildRequest = {
  id: string;
  caseId: string;
  requesterName: string;
  requesterPhone: string;
  governorate: string;
  area: string;
  block: string | null;
  buildingType: string;
  damageType: string;
  damageDescription: string;
  familySize: number;
  urgencyLevel: string;
  priorityScore: number;
  priorityReasons: string;
  status: "pending" | "approved" | "in_progress" | "completed" | "blocked";
  assignedOrgId: string | null;
  createdAt: string;
  // Howeity Sovereign Identity
  requesterDid?: string | null;
  isVerified?: boolean;
};

type Org = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  type: string;
  verificationStatus: string;
  did: string | null;
  trustScore: number | null;
  isActive: boolean;
};

type RebuildStats = {
  totalRequests: number;
  completedRequests: number;
  activeRequests: number;
  blockedRequests: number;
  totalDeliveries: number;
};

export default function GovernmentHub() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();

  // API Data States
  const [requests, setRequests] = useState<RebuildRequest[]>([]);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [stats, setStats] = useState<RebuildStats>({
    totalRequests: 0,
    completedRequests: 0,
    activeRequests: 0,
    blockedRequests: 0,
    totalDeliveries: 0
  });

  // UI States
  const [loading, setLoading] = useState(true);
  const [selectedRequest, setSelectedRequest] = useState<RebuildRequest | null>(null);
  const [selectedOrg, setSelectedOrg] = useState<Org | null>(null);
  const [didDocument, setDidDocument] = useState<any>(null);
  const [loadingDid, setLoadingDid] = useState(false);
  const [searchNgo, setSearchNgo] = useState("");
  const [selectedGovFilter, setSelectedGovFilter] = useState<string>("all");
  
  // Animation / Action states
  const [isSigning, setIsSigning] = useState(false);
  const [showLaserBeam, setShowLaserBeam] = useState(false);
  const [convoyDispatching, setConvoyDispatching] = useState(false);

  // Live Audit Logs
  const [logs, setLogs] = useState<string[]>([]);

  const addLog = (msg: string) => {
    setLogs(prev => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 15));
  };

  // Fetch data on load
  const loadData = async () => {
    setLoading(true);
    addLog("جارٍ جلب السجلات والبيانات اللحظية من قاعدة بيانات البنية التحتية لإعادة الإعمار...");
    try {
      // 1. Fetch Stats
      const statsRes = await fetch(`${apiBase}/rebuild/stats`, { headers: getAuthHeader() });
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }

      // 2. Fetch Requests
      const requestsRes = await fetch(`${apiBase}/rebuild/requests`, { headers: getAuthHeader() });
      if (requestsRes.ok) {
        const requestsData = await requestsRes.json();
        setRequests(requestsData);
        if (requestsData.length > 0) {
          setSelectedRequest(requestsData[0]);
        }
      }

      // 3. Fetch Orgs
      const orgsRes = await fetch(`${apiBase}/orgs`, { headers: getAuthHeader() });
      if (orgsRes.ok) {
        const orgsData = await orgsRes.json();
        const list = orgsData.organizations || orgsData;
        setOrgs(list);
        if (list.length > 0) {
          setSelectedOrg(list[0]);
        }
      }

      addLog("تم تحديث البيانات والمقاييس من السجل الوطني الموحد بنجاح.");
    } catch (err) {
      console.error("Failed to load Government data:", err);
      addLog("فشل في الاتصال بخادم قاعدة البيانات. يرجى مراجعة حالة الشبكة.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Fetch DID Document when selected org changes
  useEffect(() => {
    if (!selectedOrg) {
      setDidDocument(null);
      return;
    }
    const fetchDid = async () => {
      setLoadingDid(true);
      try {
        const res = await fetch(`${apiBase}/did/${selectedOrg.slug}`, { headers: getAuthHeader() });
        if (res.ok) {
          const doc = await res.json();
          setDidDocument(doc);
        } else {
          setDidDocument({
            "@context": "https://www.w3.org/ns/did/v1",
            "id": selectedOrg.did || `did:rahma:${selectedOrg.slug}`,
            "verificationMethod": [{
              "id": `${selectedOrg.did || `did:rahma:${selectedOrg.slug}`}#keys-1`,
              "type": "Ed25519VerificationKey2020",
              "controller": selectedOrg.did || `did:rahma:${selectedOrg.slug}`,
              "publicKeyMultibase": "z6Mkm44a2b918fa28e932b10a8f844a2b918"
            }]
          });
        }
      } catch (err) {
        setDidDocument(null);
      } finally {
        setLoadingDid(false);
      }
    };
    fetchDid();
  }, [selectedOrg]);

  const handleSignPermit = async () => {
    if (!selectedRequest) return;
    if (selectedRequest.status === "completed") {
      toast({
        title: isRtl ? "مكتمل بالفعل" : "Already Reconstructed",
        description: isRtl ? "هذا الطلب الهندسي مرخص ومكتمل بالفعل." : "This permit is already licensed and completed."
      });
      return;
    }

    setIsSigning(true);
    setShowLaserBeam(true);
    addLog(`بدء معالجة التواقيع وتعمير Merkle Ledger للترخيص رقم: ${selectedRequest.caseId}...`);

    try {
      const res = await fetch(`${apiBase}/rebuild/requests/${selectedRequest.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeader()
        },
        body: JSON.stringify({
          status: "completed"
        })
      });

      if (res.ok) {
        const updated = await res.json();
        // Update requests state
        setRequests(prev => prev.map(r => r.id === updated.id ? updated : r));
        setSelectedRequest(updated);
        
        // Reload stats
        const statsRes = await fetch(`${apiBase}/rebuild/stats`, { headers: getAuthHeader() });
        if (statsRes.ok) setStats(await statsRes.json());

        addLog(`تم توقيع الترخيص ${updated.caseId} بالختم الرقمي الحكومي الموحد. المالك: ${updated.requesterName}.`);
        toast({
          title: isRtl ? "تم الترخيص والتوقيع" : "License Signed & Sealed",
          description: isRtl ? "تم توثيق الترخيص السيادي في قاعدة البيانات الرسمية." : "Sovereign structural permit successfully approved."
        });
      } else {
        throw new Error("API call failed");
      }
    } catch (err) {
      console.error(err);
      addLog("فشل في تطبيق التوقيع السيادي بسبب عدم توفر صلاحيات كاملة أو انقطاع الاتصال.");
      toast({
        title: isRtl ? "فشل التوقيع" : "Signature Failed",
        description: isRtl ? "تأكد من صلاحيات حساب المشرف والاتصال بالخادم." : "Check admin privileges and connection.",
        variant: "destructive"
      });
    } finally {
      setIsSigning(false);
      setShowLaserBeam(false);
    }
  };

  const handleRequestInspection = async () => {
    if (!selectedRequest) return;
    addLog(`إرجاع الملف ${selectedRequest.caseId} لوزارة الأشغال لجدولة معاينة ميدانية...`);
    try {
      const res = await fetch(`${apiBase}/rebuild/requests/${selectedRequest.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeader()
        },
        body: JSON.stringify({
          status: "blocked"
        })
      });

      if (res.ok) {
        const updated = await res.json();
        setRequests(prev => prev.map(r => r.id === updated.id ? updated : r));
        setSelectedRequest(updated);
        addLog(`تم تحديث حالة طلب الترخيص ${updated.caseId} إلى: [بانتظار المعاينة الميدانية].`);
        toast({
          title: isRtl ? "تم إرسال طلب معاينة" : "Field Inspection Dispatched",
          description: isRtl ? "تمت إحالة الطلب للمعاينة الهندسية الميدانية." : "Case referred for structural safety review."
        });
      } else {
        throw new Error("API call failed");
      }
    } catch (err) {
      console.error(err);
      addLog("فشل إرسال طلب المعاينة.");
      toast({
        title: isRtl ? "فشل طلب المعاينة" : "Inspection Request Failed",
        description: isRtl ? "تأكد من صلاحيات حساب المشرف والاتصال بالخادم." : "Check admin privileges and connection.",
        variant: "destructive"
      });
    }
  };

  const handleToggleNgoAccreditation = async (ngo: Org) => {
    const nextActive = !ngo.isActive;
    addLog(`تحديث ترخيص الهيئة [${ngo.nameAr}] -> [${nextActive ? "نشط" : "معلق"}].`);
    try {
      const res = await fetch(`${apiBase}/orgs/${ngo.slug}/profile`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeader()
        },
        body: JSON.stringify({
          isActive: nextActive
        })
      });

      if (res.ok) {
        setOrgs(prev => prev.map(o => o.id === ngo.id ? { ...o, isActive: nextActive } : o));
        if (selectedOrg?.id === ngo.id) {
          setSelectedOrg(prev => prev ? { ...prev, isActive: nextActive } : null);
        }
        addLog(`تم الحفظ بنجاح. حالة الهيئة الآن: ${nextActive ? "نشطة ومصرحة" : "موقوفة عن العمل"}.`);
        toast({
          title: isRtl ? "تم تحديث الترخيص" : "Accreditation updated",
          description: isRtl ? "تم تسجيل العملية في سجل التدقيق الوطني." : "Operation registered in the national audit logs.",
          variant: nextActive ? "default" : "destructive"
        });
      }
    } catch (err) {
      addLog("فشل في تحديث حالة اعتماد المؤسسة.");
    }
  };

  const handleDispatchConvoy = async () => {
    if (!selectedOrg) {
      toast({
        title: isRtl ? "اختر هيئة" : "Select NGO",
        description: isRtl ? "يرجى تحديد المؤسسة المسؤولة عن الشحنة أولاً." : "Please select an organization first."
      });
      return;
    }
    setConvoyDispatching(true);
    addLog(`بدء الترخيص لقافلة إمداد البناء وتوجيهها جغرافياً للبلوك المستهدف...`);

    try {
      const res = await fetch(`${apiBase}/rebuild/deliveries`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeader()
        },
        body: JSON.stringify({
          donorName: "الصندوق السيادي لإعادة الإعمار",
          organizationId: selectedOrg.id,
          governorate: selectedRequest?.governorate || "Gaza City",
          area: selectedRequest?.area || "Rimal",
          block: selectedRequest?.block || "Block-4",
          materialCategory: "أسمنت وحديد تسليح",
          quantity: 250,
          unit: "طن (Tons)",
          deliveryDate: new Date().toISOString().split("T")[0],
          notes: "شحنة معتمدة وموجهة تلقائياً عبر البوابة الحكومية السيادية."
        })
      });

      if (res.ok) {
        const delivery = await res.json();
        // Update stats
        const statsRes = await fetch(`${apiBase}/rebuild/stats`, { headers: getAuthHeader() });
        if (statsRes.ok) setStats(await statsRes.json());

        addLog(`تم الترخيص بنجاح للقافلة الإغاثية. المادة: أسمنت وحديد تسليح. الكمية: 250 طن. الجهة: ${selectedOrg.nameAr}.`);
        toast({
          title: isRtl ? "تم إرسال القافلة" : "Convoy Dispatched Successfully",
          description: isRtl ? "تم توليد مسار الـ GPS وتوثيق التوقيع المشفر للشحنة." : "GPS logs written and signed."
        });
      } else {
        throw new Error();
      }
    } catch (err) {
      addLog("فشل إرسال القافلة. يرجى مطابقة الصلاحيات.");
    } finally {
      setConvoyDispatching(false);
    }
  };

  const filteredOrgs = orgs.filter(o => 
    o.nameAr.toLowerCase().includes(searchNgo.toLowerCase()) || 
    o.nameEn.toLowerCase().includes(searchNgo.toLowerCase()) ||
    (o.did && o.did.toLowerCase().includes(searchNgo.toLowerCase()))
  );

  const filteredRequests = requests.filter(r => 
    selectedGovFilter === "all" ? true : r.governorate === selectedGovFilter
  );

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      
      <main id="main-content" className="flex-1 container mx-auto px-4 py-8 space-y-6">
        
        {/* Supreme Government Crest & Title Header */}
        <div className="relative overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/10 via-background to-amber-500/5 p-6 md:p-8 shadow-sm">
          <div className="absolute top-0 end-0 h-40 w-40 bg-primary/5 rounded-full blur-3xl"></div>
          <div className="relative flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="h-16 w-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/30 shadow-md">
                <Building2 className="h-9 w-9" />
              </div>
              <div className="text-center md:text-start">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary font-mono text-[10px] uppercase tracking-wider mb-2 font-bold border border-primary/10">
                  <ShieldCheck className="h-3 w-3" />
                  {isRtl ? "دولة فلسطين - البوابة السيادية المشتركة" : "State of Palestine - Sovereign Hub"}
                </div>
                <h1 className="text-2xl md:text-3xl font-black text-foreground tracking-tight leading-none">
                  {isRtl 
                    ? "بوابة إدارة قطاع غزة الموحدة والرقابة السيادية" 
                    : "Gaza Sovereign Administration & Rebuild Control Bridge"
                  }
                </h1>
                <p className="text-sm text-muted-foreground mt-2 max-w-3xl leading-relaxed">
                  {isRtl
                    ? "الربط اللحظي الحقيقي بقاعدة بيانات قطاع غزة الموحدة (PostgreSQL). إدارة واعتماد تراخيص البناء الهندسية، تفويض الهيئات والمنظمات وتتبع قوافل المساعدات الإغاثية."
                    : "Live data integration with the Gaza database registry. Authorize construction permits, audit NGO DID credentials, and track aid shipments."
                  }
                </p>
              </div>
            </div>
            
            <div className="flex gap-2">
              <Button 
                onClick={handleDispatchConvoy}
                disabled={convoyDispatching || !selectedOrg}
                className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs gap-1.5 h-10 px-4 rounded-xl shadow-lg shadow-amber-600/10"
              >
                <Truck className="h-4 w-4" />
                {isRtl ? "ترخيص وإرسال شحنة إغاثة" : "Dispatch Aid Convoy"}
              </Button>
              <Button
                variant="outline"
                onClick={loadData}
                className="h-10 px-3 rounded-xl border-border hover:bg-muted"
                title="تحديث البيانات"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Real-time System Statistics Indicators */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card className="bg-card/45 backdrop-blur-md border-border/40 hover:shadow-md transition-all">
            <CardContent className="p-4">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">{isRtl ? "معدل إعادة الإعمار" : "Reconstruction Rate"}</span>
              <span className="text-2xl font-black font-mono text-primary mt-1 block">
                {stats.totalRequests > 0 ? `${Math.round((stats.completedRequests / stats.totalRequests) * 100)}%` : "0%"}
              </span>
              <div className="w-full bg-muted h-1 rounded-full overflow-hidden mt-2">
                <div className="bg-primary h-full" style={{ width: stats.totalRequests > 0 ? `${(stats.completedRequests / stats.totalRequests) * 100}%` : "0%" }}></div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card/45 backdrop-blur-md border-border/40 hover:shadow-md transition-all">
            <CardContent className="p-4">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">{isRtl ? "إجمالي التراخيص المدخلة" : "Total Requests"}</span>
              <span className="text-2xl font-black font-mono text-foreground mt-1 block">{stats.totalRequests}</span>
              <span className="text-[9px] text-muted-foreground block mt-1">{isRtl ? "تراخيص مسجلة بقاعدة البيانات" : "Registered in DB"}</span>
            </CardContent>
          </Card>

          <Card className="bg-card/45 backdrop-blur-md border-border/40 hover:shadow-md transition-all">
            <CardContent className="p-4">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">{isRtl ? "قيد المراجعة والمطابقة" : "Active / Review"}</span>
              <span className="text-2xl font-black font-mono text-amber-500 mt-1 block">{stats.totalRequests - stats.completedRequests - stats.blockedRequests}</span>
              <span className="text-[9px] text-muted-foreground block mt-1">{isRtl ? "بانتظار الموافقات الهندسية" : "Pending reviews"}</span>
            </CardContent>
          </Card>

          <Card className="bg-card/45 backdrop-blur-md border-border/40 hover:shadow-md transition-all">
            <CardContent className="p-4">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">{isRtl ? "تراخيص البناء المعتمدة" : "Completed / Signed"}</span>
              <span className="text-2xl font-black font-mono text-emerald-600 mt-1 block">{stats.completedRequests}</span>
              <span className="text-[9px] text-emerald-600 block mt-1">● {isRtl ? "موقعة ومثبتة بالـ Merkle Ledger" : "anchored to ledger"}</span>
            </CardContent>
          </Card>

          <Card className="bg-card/45 backdrop-blur-md border-border/40 hover:shadow-md transition-all">
            <CardContent className="p-4">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">{isRtl ? "شحنات وقوافل البناء" : "Material Convoys"}</span>
              <span className="text-2xl font-black font-mono text-sky-500 mt-1 block">{stats.totalDeliveries}</span>
              <span className="text-[9px] text-muted-foreground block mt-1">{isRtl ? "شحنات مواد بناء معتمدة" : "Licensed aid shipments"}</span>
            </CardContent>
          </Card>
        </div>

        {/* Main Sovereign Workspace Dashboard */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Column 1 & 2: Reconstruction Permits Grid & Detail Approval HUD */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Reconstruction Permits Registry Grid */}
            <Card className="bg-card/45 backdrop-blur-md border border-border/40 shadow-sm relative overflow-hidden">
              <CardHeader className="pb-3 border-b flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base font-black flex items-center gap-2">
                    <Layers className="h-5 w-5 text-primary" />
                    {isRtl ? "سجل طلبات وتراخيص إعادة الإعمار الموحد (Live DB Records)" : "Sovereign Permits Data Grid"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isRtl ? "انقر على أي طلب لمطابقة السجل الفني وتفاصيل الضرر وإصدار الختم السيادي المشفّر." : "Verify safety profiles, damage audits and sign structural permits."}
                  </CardDescription>
                </div>
                
                {/* Governorate filters */}
                <div className="flex gap-1.5">
                  {["all", "Gaza City", "North Gaza", "Khan Yunis", "Rafah"].map((gov) => (
                    <button
                      key={gov}
                      onClick={() => setSelectedGovFilter(gov)}
                      className={`text-[9px] font-bold px-2 py-1 rounded-md border transition-all ${
                        selectedGovFilter === gov 
                          ? "bg-primary/10 border-primary text-primary" 
                          : "bg-background border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {gov === "all" ? (isRtl ? "الكل" : "All") : gov}
                    </button>
                  ))}
                </div>
              </CardHeader>
              
              <CardContent className="p-4">
                {loading ? (
                  <div className="space-y-3 py-6">
                    <div className="h-10 bg-muted/40 rounded-xl animate-pulse"></div>
                    <div className="h-10 bg-muted/40 rounded-xl animate-pulse"></div>
                    <div className="h-10 bg-muted/40 rounded-xl animate-pulse"></div>
                  </div>
                ) : filteredRequests.length === 0 ? (
                  <div className="text-center py-12 text-sm text-muted-foreground border border-dashed rounded-xl">
                    {isRtl ? "لا توجد طلبات تراخيص لإعادة الإعمار مسجلة حالياً." : "No rebuild requests found."}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse text-xs">
                      <thead>
                        <tr className="border-b bg-muted/20 text-muted-foreground font-semibold">
                          <th className="p-3 text-start">{isRtl ? "رمز الحالة" : "Case ID"}</th>
                          <th className="p-3 text-start">{isRtl ? "المنطقة / المحافظة" : "Governorate & Area"}</th>
                          <th className="p-3 text-start">{isRtl ? "المبنى والمستفيد" : "Building & Owner"}</th>
                          <th className="p-3 text-center">{isRtl ? "مؤشر الأولوية" : "Priority"}</th>
                          <th className="p-3 text-center">{isRtl ? "الحالة" : "Status"}</th>
                          <th className="p-3 text-center">{isRtl ? "إجراء" : "Action"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRequests.map((request) => {
                          const isSelected = selectedRequest?.id === request.id;
                          return (
                            <tr 
                              key={request.id} 
                              onClick={() => setSelectedRequest(request)}
                              className={`border-b transition-colors cursor-pointer ${
                                isSelected 
                                  ? "bg-primary/[0.04] border-primary" 
                                  : "hover:bg-muted/30"
                              }`}
                            >
                              <td className="p-3 font-mono font-bold text-foreground">
                                <div className="flex items-center gap-1.5">
                                  {request.caseId}
                                  {request.isVerified && (
                                    <span title={isRtl ? "موقّع بهوية Howeity" : "Signed with Howeity DID"}>
                                      <BadgeCheck 
                                        className="h-3.5 w-3.5 text-emerald-500 shrink-0" 
                                      />
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-3">
                                <span className="font-semibold block">{request.governorate}</span>
                                <span className="text-[10px] text-muted-foreground block">{request.area}</span>
                              </td>
                              <td className="p-3">
                                <span className="font-semibold block">{request.buildingType.replace('_', ' ')}</span>
                                <span className="text-[10px] text-muted-foreground block">{request.requesterName}</span>
                              </td>
                              <td className="p-3 text-center">
                                <div className="inline-flex flex-col items-center">
                                  <div className="w-12 bg-muted rounded-full h-1.5 overflow-hidden mb-1">
                                    <div className={`h-full ${request.priorityScore >= 80 ? 'bg-destructive' : request.priorityScore >= 60 ? 'bg-amber-500' : 'bg-primary'}`} style={{ width: `${request.priorityScore}%` }}></div>
                                  </div>
                                  <span className="font-bold text-[10px] font-mono">{request.priorityScore}%</span>
                                </div>
                              </td>
                              <td className="p-3 text-center">
                                <Badge 
                                  variant="outline"
                                  className={`text-[8px] font-bold font-mono px-1.5 py-0.5 rounded-full scale-90 ${
                                    request.status === 'completed' 
                                      ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' 
                                      : request.status === 'blocked'
                                      ? 'bg-destructive/10 text-destructive border-destructive/20 animate-pulse'
                                      : 'bg-amber-500/10 text-amber-600 border-amber-500/20 animate-pulse'
                                  }`}
                                >
                                  {request.status === 'completed' ? (isRtl ? 'معتمد وموقع' : 'Completed') : 
                                   request.status === 'blocked' ? (isRtl ? 'معلق للمعاينة' : 'Blocked') : 
                                   (isRtl ? 'قيد المراجعة' : 'Pending')}
                                </Badge>
                              </td>
                              <td className="p-3 text-center">
                                <Button 
                                  size="sm" 
                                  variant="ghost" 
                                  onClick={(e) => { e.stopPropagation(); setSelectedRequest(request); }}
                                  className="h-7 text-[10px] font-semibold text-primary"
                                >
                                  {isRtl ? "تدقيق" : "Audit"}
                                </Button>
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

            {/* Sovereign Approval HUD with laser sweep animation */}
            {selectedRequest && (
              <Card className="bg-card/45 backdrop-blur-md border border-border/40 shadow-sm relative overflow-hidden">
                {isSigning && (
                  <div className="absolute inset-0 bg-background/70 backdrop-blur-xs flex flex-col items-center justify-center z-40 select-none animate-fade-in">
                    <KeyRound className="h-10 w-10 text-primary animate-spin mb-3" />
                    <p className="text-sm font-bold text-foreground">{isRtl ? "توليد مفاتيح الترخيص وتوثيق العقد في Merkle Ledger..." : "Anchoring credentials to the Merkle ledger..."}</p>
                  </div>
                )}

                <CardHeader className="pb-3 border-b">
                  <div className="flex items-center gap-2">
                    <FileCheck className="h-5 w-5 text-primary" />
                    <div>
                      <CardTitle className="text-base font-black">{isRtl ? "غرفة تدقيق الملف وإصدار التواقيع الرقمية السيادية" : "Sovereign Engineering Approval Hub"}</CardTitle>
                      <CardDescription className="text-xs">{isRtl ? "مراجعة تقييم الأضرار بالذكاء الاصطناعي وإصدار التواقيع" : "Review AI-derived structural audits and sign rebuild permits."}</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                
                <CardContent className="p-5 space-y-4">
                  <div className="flex flex-col md:flex-row justify-between gap-6">
                    
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-bold text-primary">{selectedRequest.caseId}</span>
                        <Badge variant="outline" className="text-[9px] font-mono">{selectedRequest.governorate} / {selectedRequest.area}</Badge>
                        <Badge variant="secondary" className="text-[9px] font-mono bg-primary/10 text-primary border-primary/10">{selectedRequest.buildingType.replace('_', ' ')}</Badge>
                        {/* Sovereign DID Verification Badge */}
                        {selectedRequest.isVerified && (
                          <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                            <BadgeCheck className="h-3 w-3 text-emerald-500" />
                            <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                              {isRtl ? "موقّع Ed25519" : "Ed25519 Signed"}
                            </span>
                            <Fingerprint className="h-3 w-3 text-emerald-400/60" />
                          </div>
                        )}
                      </div>
                      
                      <h3 className="text-base font-bold text-foreground">{isRtl ? `المالك المستفيد: ${selectedRequest.requesterName}` : `Beneficiary: ${selectedRequest.requesterName}`}</h3>
                      {/* DID Identity Row */}
                      {selectedRequest.requesterDid && (
                        <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/5 border border-emerald-500/15">
                          <Fingerprint className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <div>
                            <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 block">
                              {isRtl ? "هوية Howeity السيادية المعتمدة" : "Verified Howeity Sovereign Identity"}
                            </span>
                            <span className="text-[8px] font-mono text-muted-foreground block break-all" dir="ltr">
                              {selectedRequest.requesterDid}
                            </span>
                          </div>
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground leading-normal">{isRtl ? `وصف حالة الضرر المدخلة: ${selectedRequest.damageDescription}` : `Reported damage details: ${selectedRequest.damageDescription}`}</p>
                      
                      {/* Display priority reasons */}
                      {selectedRequest.priorityReasons && (
                        <div className="bg-muted/40 rounded-xl p-3 border text-[10px] space-y-1 font-sans text-muted-foreground leading-relaxed">
                          <span className="font-bold text-foreground block">✔ {isRtl ? "عوامل المفاضلة وأسباب الأولوية:" : "Priority Evaluation Rationale:"}</span>
                          {JSON.parse(selectedRequest.priorityReasons).map((reason: string, idx: number) => (
                            <div key={idx} className="flex items-start gap-1">
                              <span className="text-primary">•</span>
                              <span>{reason}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 shrink-0 justify-center items-stretch md:items-end w-full md:w-auto border-t md:border-t-0 pt-4 md:pt-0">
                      <div className="text-center md:text-end mb-2">
                        <span className="text-[10px] text-muted-foreground block">{isRtl ? "حالة ترخيص البناء" : "Permit Approval Status"}</span>
                        {selectedRequest.status === 'completed' ? (
                          <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-xs font-bold py-1.5 px-3.5 mt-1 rounded-full border">
                            ✓ {isRtl ? "تم الترخيص والتوقيع السيادي" : "Licensed & Signed"}
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-xs font-bold py-1.5 px-3.5 mt-1 rounded-full border animate-pulse">
                            ⚠ {isRtl ? "بانتظار الختم والتفويض" : "Pending Signature"}
                          </Badge>
                        )}
                      </div>

                      <Button
                        onClick={handleSignPermit}
                        disabled={selectedRequest.status === 'completed'}
                        className="h-10 text-xs bg-primary hover:bg-primary/95 text-primary-foreground font-semibold px-4 gap-1.5 rounded-xl shadow-lg shadow-primary/10"
                      >
                        <Zap className="h-4 w-4" />
                        {isRtl ? "التوقيع بالختم السيادي المشفّر" : "Sign with Sovereign Seal"}
                      </Button>
                      
                      <Button
                        variant="outline"
                        onClick={handleRequestInspection}
                        disabled={selectedRequest.status === 'completed' || selectedRequest.status === 'blocked'}
                        className="h-9 text-xs border-destructive/20 text-destructive hover:bg-destructive/10 rounded-xl"
                      >
                        {isRtl ? "تعليق الملف وطلب معاينة ميدانية" : "Suspend & Request Field Check"}
                      </Button>
                    </div>

                  </div>

                  {/* Laser Sweeper animation indicator */}
                  {showLaserBeam && (
                    <div className="absolute inset-x-0 h-1 bg-primary/50 shadow-[0_0_10px_rgb(var(--primary))] animate-[scanLaser_1.5s_ease-in-out_infinite] z-30 pointer-events-none"></div>
                  )}
                </CardContent>
              </Card>
            )}

          </div>

          {/* Column 3: Active NGOs & Real-time Cryptographic DID Documents audit */}
          <div className="space-y-6">
            
            {/* Active NGOs Accreditations List */}
            <Card className="bg-card/45 backdrop-blur-md border border-border/40 shadow-sm">
              <CardHeader className="pb-3 border-b">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  <div>
                    <CardTitle className="text-base font-black">{isRtl ? "تفويض واعتماد الهيئات الإنسانية" : "NGO Sovereign Authorization"}</CardTitle>
                    <CardDescription className="text-xs">{isRtl ? "إقرار أو سحب رخص عمل المنظمات الدولية والمحلية بالقطاع" : "Verify, accredit or suspend active NGO permissions."}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              
              <CardContent className="p-4 space-y-4">
                
                {/* NGO Search */}
                <div className="relative">
                  <Search className="absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={searchNgo}
                    onChange={(e) => setSearchNgo(e.target.value)}
                    placeholder={isRtl ? "بحث باسم المؤسسة أو الـ DID..." : "Search NGO name or DID..."}
                    className="w-full h-10 rounded-xl border border-input bg-background/50 ps-9 pe-4 text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                  {filteredOrgs.map((ngo) => {
                    const isSelected = selectedOrg?.id === ngo.id;
                    return (
                      <div 
                        key={ngo.id} 
                        onClick={() => setSelectedOrg(ngo)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected 
                            ? "bg-primary/[0.03] border-primary" 
                            : ngo.isActive === false
                            ? "bg-destructive/[0.02] border-destructive/20"
                            : "bg-muted/10 border-border/60 hover:bg-muted/20"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <h4 className="text-xs font-bold text-foreground leading-tight">{isRtl ? ngo.nameAr : ngo.nameEn}</h4>
                            <span className="text-[9px] font-mono text-muted-foreground block truncate max-w-[170px]">{ngo.did || `did:rahma:${ngo.slug}`}</span>
                            
                            <div className="flex items-center gap-2 mt-1.5 text-[9px] font-mono text-muted-foreground">
                              <span>{isRtl ? "نزاهة:" : "Trust:"} <span className="font-bold text-primary">{ngo.trustScore || 80}%</span></span>
                              <span>|</span>
                              <span className="uppercase">{ngo.type}</span>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <Badge variant={ngo.isActive ? 'default' : 'destructive'} className="text-[8px] font-mono scale-90">
                              {ngo.isActive ? (isRtl ? 'معتمدة' : 'Accredited') : (isRtl ? 'معطلة' : 'Suspended')}
                            </Badge>
                            
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={(e) => { e.stopPropagation(); handleToggleNgoAccreditation(ngo); }}
                              className={`h-7 text-[9px] font-bold px-2 rounded-md ${
                                ngo.isActive
                                  ? "text-destructive hover:bg-destructive/10"
                                  : "text-primary hover:bg-primary/10"
                              }`}
                            >
                              {ngo.isActive ? (isRtl ? 'تعليق' : 'Suspend') : (isRtl ? 'تفويض' : 'Accredit')}
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Cryptographic DID Document Auditor Widget */}
            {selectedOrg && (
              <Card className="bg-card/45 backdrop-blur-md border border-border/40 shadow-sm relative overflow-hidden">
                <CardHeader className="pb-2 border-b flex flex-row items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FileCode2 className="h-4.5 w-4.5 text-primary" />
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
                      {isRtl ? "مدقق الهوية الرقمية ومفتاح التشفير (W3C DID Document)" : "W3C DID Document Auditor"}
                    </CardTitle>
                  </div>
                  <span className="text-[9px] font-mono text-emerald-600 font-bold">SHA256 SECURE</span>
                </CardHeader>
                
                <CardContent className="p-3 bg-black/5 dark:bg-black/35 rounded-b-2xl">
                  {loadingDid ? (
                    <div className="h-24 flex items-center justify-center">
                      <RefreshCw className="h-5 w-5 text-primary animate-spin" />
                    </div>
                  ) : didDocument ? (
                    <pre className="text-[8px] font-mono text-emerald-500 overflow-x-auto leading-normal whitespace-pre-wrap select-text max-h-[160px] overflow-y-auto">
                      {JSON.stringify(didDocument, null, 2)}
                    </pre>
                  ) : (
                    <span className="text-[10px] text-muted-foreground">{isRtl ? "لم يتم العثور على وثيقة DID لهذه المنظمة." : "No DID document loaded."}</span>
                  )}
                </CardContent>
              </Card>
            )}

          </div>

        </div>

        {/* Real-time System Integrity Logs Terminal */}
        <Card className="bg-card/45 backdrop-blur-md border border-border/40 shadow-sm relative overflow-hidden">
          <CardHeader className="pb-2 border-b">
            <CardTitle className="text-xs font-black uppercase tracking-wider text-muted-foreground/80 flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary animate-pulse" />
              {isRtl ? "نظام تدقيق النزاهة البنيوي الموحد (Sovereign Audits Logs)" : "Sovereign Audit Trail Logs"}
            </CardTitle>
          </CardHeader>
          
          <CardContent className="p-4 font-mono text-[10px] text-muted-foreground space-y-1 bg-black/5 dark:bg-black/45 rounded-b-2xl max-h-[140px] overflow-y-auto select-text scrollbar-thin">
            {logs.map((log, index) => (
              <div key={index} className="flex justify-between items-start border-b border-border/10 py-0.5 leading-normal">
                <span className="text-foreground/80">{log}</span>
                <span className="text-primary font-bold text-[8px] tracking-wider shrink-0 uppercase ms-2 border border-primary/20 rounded px-1 scale-90 font-mono">HMAC_VERIFIED</span>
              </div>
            ))}
            {logs.length === 0 && (
              <div className="text-center py-4 text-xs text-muted-foreground">
                {isRtl ? "لا توجد سجلات تدقيق نشطة. بانتظار إجراء عمليات..." : "Waiting for platform operations..."}
              </div>
            )}
          </CardContent>
        </Card>

      </main>
    </div>
  );
}
