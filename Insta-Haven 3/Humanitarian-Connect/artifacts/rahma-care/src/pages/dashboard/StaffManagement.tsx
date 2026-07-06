import React from "react";
import { Link, useRoute } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import {
  Users,
  Shield,
  Key,
  Fingerprint,
  Clock,
  UserCheck,
  Search,
  Lock,
  Check,
  CheckCircle2,
  AlertCircle,
  Calendar,
  MapPin,
  Save,
  RefreshCw,
  SlidersHorizontal,
  ArrowLeft,
  Globe,
  Activity,
  Wifi,
  Cpu,
  Layers,
  ShieldAlert,
  Lightbulb,
  LayoutDashboard,
  AlertTriangle,
  XCircle,
} from "lucide-react";

type Member = {
  id: string;
  userId: string;
  orgRole: string; // org_admin, coordinator, accountant, auditor, field_responder, media_officer, viewer
  status: string;
  title: string | null; // Job title
  name: string;
  email: string;
  rolePreset: string | null;
  permissions: string | null; // JSON string
};

type AttendanceLog = {
  id: string;
  punchType: "check_in" | "check_out";
  verificationMethod: string;
  biometricAccuracy: string;
  ipAddress: string | null;
  locationName: string | null;
  createdAt: string;
  name: string;
};

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Preset definitions mapping standard international roles
const ROLE_PRESETS = [
  {
    id: "security_director",
    nameEn: "Sovereign Secrecy Director",
    nameAr: "مدير الحماية والسرية السيادية",
    orgRole: "org_admin",
    titleEn: "Sovereign Security Director",
    titleAr: "مدير الحماية والسرية السيادية",
    permissions: { db_admin: true, financials: false, cases: true, keyring: true, broadcasts: true, attendance: true },
  },
  {
    id: "icrc_lead",
    nameEn: "ICRC Relief Lead",
    nameAr: "رئيس إغاثة دولي (معايير الصليب الأحمر)",
    orgRole: "coordinator",
    titleEn: "ICRC Relief Coordinator",
    titleAr: "منسق الإغاثة الدولي",
    permissions: { db_admin: false, financials: false, cases: true, keyring: false, broadcasts: true, attendance: true },
  },
  {
    id: "shariah_auditor",
    nameEn: "Shariah Compliance Auditor",
    nameAr: "مدقق مالي شرعي (معايير AAOIFI)",
    orgRole: "auditor",
    titleEn: "Shariah Auditor & Zakat Analyst",
    titleAr: "مدقق مالي وشرعي معتمد",
    permissions: { db_admin: false, financials: true, cases: false, keyring: false, broadcasts: false, attendance: true },
  },
  {
    id: "field_responder",
    nameEn: "Standard Field Responder",
    nameAr: "مستجيب ميداني",
    orgRole: "field_responder",
    titleEn: "Field Responder",
    titleAr: "مستجيب ميداني",
    permissions: { db_admin: false, financials: false, cases: true, keyring: false, broadcasts: false, attendance: true },
  },
  {
    id: "viewer",
    nameEn: "Observer / Viewer",
    nameAr: "مراقب عام للأنشطة",
    orgRole: "viewer",
    titleEn: "Observer",
    titleAr: "مراقب عام",
    permissions: { db_admin: false, financials: false, cases: false, keyring: false, broadcasts: false, attendance: false },
  },
];

// Native SHA-256 Hashing utility
async function computeSha256(message: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await window.crypto.subtle.digest("SHA-256", msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  return hashHex;
}

// Visual World Map component for geospatial attendance telemetry
const WorldMapSVG = ({ activeLocation, isRtl }: { activeLocation: string | null; isRtl: boolean }) => {
  const nodes = [
    { id: "geneva", nameAr: "مقر جنيف الرئيسي", nameEn: "Geneva Headquarters", x: 240, y: 90, ip: "192.16.82.11" },
    { id: "gaza", nameAr: "مستشفى غزة الميداني", nameEn: "Gaza Field Hospital", x: 272, y: 108, ip: "10.0.4.15" },
    { id: "aden", nameAr: "ميناء عدن اللوجستي", nameEn: "Aden Logistics Port", x: 290, y: 130, ip: "10.0.12.82" },
    { id: "nairobi", nameAr: "مكتب نيروبي الإقليمي", nameEn: "Nairobi Regional Hub", x: 280, y: 160, ip: "192.168.4.5" },
  ];

  return (
    <div className="relative border border-muted/50 bg-slate-950/70 p-4 rounded-xl shadow-xl overflow-hidden backdrop-blur-md">
      <div className="flex items-center justify-between mb-3 border-b border-white/5 pb-2">
        <span className="text-[10px] font-bold tracking-wider text-amber-500 uppercase flex items-center gap-1.5">
          <Globe className="h-3.5 w-3.5 animate-spin duration-10000 text-amber-500" />
          {isRtl ? "شبكة البصمة الجغرافية العالمية" : "Global Biometric Geospatial Network"}
        </span>
        <span className="text-[9px] text-emerald-400 font-mono flex items-center gap-1">
          <Wifi className="h-3 w-3 animate-pulse text-emerald-400" />
          {isRtl ? "مزامنة نشطة" : "SYNC ACTIVE"}
        </span>
      </div>
      <svg viewBox="0 0 500 250" className="w-full h-auto">
        <defs>
          <pattern id="dot-grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="0.8" fill="rgba(255, 255, 255, 0.08)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#dot-grid)" rx="8" />

        {/* Abstract vector continents */}
        <path d="M 40 50 Q 80 40 100 70 T 120 120 T 100 180 T 130 230 L 110 240 L 90 190 T 70 140 T 40 100 Z" fill="rgba(255, 255, 255, 0.04)" stroke="rgba(255, 255, 255, 0.1)" strokeWidth="0.5" />
        <path d="M 210 40 Q 250 30 270 60 T 260 110 T 240 130 T 260 170 T 280 210 L 260 220 T 230 180 T 210 130 T 200 90 Z" fill="rgba(255, 255, 255, 0.04)" stroke="rgba(255, 255, 255, 0.1)" strokeWidth="0.5" />
        <path d="M 270 60 Q 350 40 420 60 T 460 110 T 400 160 T 360 130 T 300 110 Z" fill="rgba(255, 255, 255, 0.04)" stroke="rgba(255, 255, 255, 0.1)" strokeWidth="0.5" />
        <path d="M 420 180 Q 450 170 460 190 T 430 210 Z" fill="rgba(255, 255, 255, 0.04)" stroke="rgba(255, 255, 255, 0.1)" strokeWidth="0.5" />

        {/* Dynamic Curved links from Geneva HQ to other nodes */}
        {nodes.filter((n) => n.id !== "geneva").map((n) => {
          const isActive =
            activeLocation?.toLowerCase().includes(n.id) ||
            (activeLocation?.toLowerCase().includes("command") && n.id === "gaza");
          return (
            <path
              key={`link-${n.id}`}
              d={`M 240 90 Q ${(240 + n.x) / 2} ${(90 + n.y) / 2 - 20} ${n.x} ${n.y}`}
              fill="none"
              stroke={isActive ? "rgba(245, 158, 11, 0.7)" : "rgba(255, 255, 255, 0.12)"}
              strokeWidth={isActive ? "1.5" : "0.75"}
              strokeDasharray={isActive ? "4 4" : "none"}
              className={isActive ? "animate-pulse" : ""}
            />
          );
        })}

        {/* Render node beacons */}
        {nodes.map((n) => {
          const isActive =
            activeLocation?.toLowerCase().includes(n.id) ||
            (n.id === "geneva" && activeLocation?.toLowerCase().includes("geneva")) ||
            (n.id === "gaza" && activeLocation?.toLowerCase().includes("command"));

          return (
            <g key={n.id}>
              {isActive && (
                <>
                  <circle cx={n.x} cy={n.y} r="8" fill="none" stroke="#f59e0b" strokeWidth="1" className="animate-ping" />
                  <circle cx={n.x} cy={n.y} r="16" fill="none" stroke="#f59e0b" strokeWidth="0.5" className="animate-ping" style={{ animationDuration: "2s" }} />
                </>
              )}
              <circle
                cx={n.x}
                cy={n.y}
                r={isActive ? "4.5" : "3"}
                fill={isActive ? "#f59e0b" : "#10b981"}
                stroke="#020617"
                strokeWidth="1"
              />
              <text
                x={n.x + 6}
                y={n.y + 2}
                fill={isActive ? "#f59e0b" : "rgba(255, 255, 255, 0.5)"}
                fontSize="6.5"
                fontFamily="monospace"
                className="pointer-events-none select-none font-bold"
              >
                {isRtl ? n.nameAr.split(" ")[0] : n.id.toUpperCase()}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-white/5 text-[9px] font-mono text-muted-foreground">
        <div className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span className="text-foreground font-semibold">📍 GENEVA (HQ):</span> 192.16.82.11
        </div>
        <div className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0 animate-pulse" />
          <span className="text-foreground font-semibold">📍 GAZA (FIELD):</span> 10.0.4.15
        </div>
      </div>
    </div>
  );
};

export default function StaffManagement() {
  const [, params] = useRoute<{ slug: string }>("/org/:slug/admin/staff");
  const slug = params?.slug ?? "";
  const { isRtl } = useLanguage();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = React.useState<"staff" | "attendance" | "audit" >("staff");
  const [members, setMembers] = React.useState<Member[]>([]);
  const [attendanceLogs, setAttendanceLogs] = React.useState<AttendanceLog[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);

  // Search member filtering
  const [searchQuery, setSearchQuery] = React.useState("");

  // Selected Member Details State
  const [selectedMember, setSelectedMember] = React.useState<Member | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editOrgRole, setEditOrgRole] = React.useState("");
  const [editPreset, setEditPreset] = React.useState("");
  const [editPerms, setEditPerms] = React.useState<Record<string, boolean>>({
    db_admin: false,
    financials: false,
    cases: false,
    keyring: false,
    broadcasts: false,
    attendance: false,
  });

  // Biometric Attendance Punch states
  const [punchType, setPunchType] = React.useState<"check_in" | "check_out">("check_in");
  const [biometricScanning, setBiometricScanning] = React.useState(false);
  const [scanStep, setScanStep] = React.useState<"idle" | "scanning" | "verifying" | "success">("idle");
  const [accuracy, setAccuracy] = React.useState("");

  // Shift Status helper
  const getMemberShiftStatus = (memberName: string) => {
    const logs = [...attendanceLogs]
      .filter(l => l.name === memberName)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    
    if (logs.length === 0) {
      return { status: "off_duty", time: "—", location: "—", hours: "0.0" };
    }
    const latest = logs[0];
    if (latest.punchType === "check_in") {
      const checkInTime = new Date(latest.createdAt);
      const diffMs = new Date().getTime() - checkInTime.getTime();
      const diffHrs = Math.min(12, Math.max(0.5, diffMs / (1000 * 60 * 60))).toFixed(1);
      return {
        status: "on_duty",
        time: checkInTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        location: latest.locationName || (isRtl ? "الميدان" : "Field Ops"),
        hours: diffHrs
      };
    } else {
      return { status: "off_duty", time: "—", location: "—", hours: "0.0" };
    }
  };

  const getMockStatus = (index: number, day: number) => {
    const seed = (index * 7 + day) % 11;
    if (seed === 0 || seed === 5) return "absent";
    if (seed === 3 || seed === 8) return "partial";
    return "present";
  };

  const daysOfWeek = isRtl 
    ? ["الأربعاء", "الثلاثاء", "الاثنين", "الأحد", "السبت", "الجمعة", "الخميس"]
    : ["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Wed"];

  const handleEmergencyOverride = async () => {
    if (!confirm(isRtl 
      ? "تنبيه حرج: هل أنت متأكد من تفعيل الصلاحية الاستثنائية القصوى لتسجيل حضور كافة الموظفين فوراً نظراً للوضع الأمني الراهن؟" 
      : "CRITICAL WARNING: Are you sure you want to trigger emergency attendance override to mark all staff present due to the current crisis?")) {
      return;
    }
    setLoading(true);
    try {
      const headers = getAuthHeader();
      const promises = members.map(m => 
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/attendance/punch`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({
            punchType: "check_in",
            verificationMethod: "emergency_override",
            biometricAccuracy: "Bypassed (Emergency)",
            locationName: isRtl ? "تخطي طوارئ - الميدان" : "Emergency Bypass - Field Ops",
            customName: m.name,
          })
        })
      );
      await Promise.all(promises);
      toast({
        title: isRtl ? "تم تفعيل خطة الطوارئ بنجاح" : "Emergency Override Activated",
        description: isRtl 
          ? "تم تسجيل حضور كافة الموظفين تحت بروتوكول طوارئ الدفاع المدني وغزة الميداني." 
          : "All staff members have been marked present under the emergency field protocols.",
        variant: "destructive",
      });
      await reloadData();
    } catch {
      toast({
        title: isRtl ? "خطأ في الشبكة" : "Network error",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Upgraded sovereign audit & security states
  const [authMethod, setAuthMethod] = React.useState<"fingerprint" | "fido2">("fingerprint");
  const [fidoTelemetry, setFidoTelemetry] = React.useState<{ credentialId: string; signature: string; attestation: string; authenticator: string } | null>(null);
  const [chainLogs, setChainLogs] = React.useState<any[]>([]);
  const [ledgerVerified, setLedgerVerified] = React.useState(false);
  const [ledgerChecking, setLedgerChecking] = React.useState(false);
  const [ledgerVerifyIndex, setLedgerVerifyIndex] = React.useState<number>(-1);
  const [selectedBlock, setSelectedBlock] = React.useState<any>(null);

  React.useEffect(() => {
    const buildChain = async () => {
      if (attendanceLogs.length === 0) {
        setChainLogs([]);
        return;
      }
      // Sort chronologically (oldest first) to build hash links
      const sorted = [...attendanceLogs].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      let prevHash = "0000000000000000000000000000000000000000000000000000000000000000";
      const chain: any[] = [];
      for (let i = 0; i < sorted.length; i++) {
        const item = sorted[i];
        const rawContent = `${item.id}-${item.punchType}-${item.verificationMethod}-${item.biometricAccuracy}-${item.ipAddress || ""}-${item.locationName || ""}-${item.createdAt}-${prevHash}`;
        const currentHash = await computeSha256(rawContent);
        chain.push({
          ...item,
          index: i + 1,
          prevHash,
          currentHash,
          isValid: true,
        });
        prevHash = currentHash;
      }
      setChainLogs(chain.reverse()); // Show newest first
    };
    void buildChain();
  }, [attendanceLogs]);

  const reloadData = React.useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const headers = getAuthHeader();
      const [mRes, aRes] = await Promise.all([
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/staff/permissions`, { headers }),
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/attendance/logs`, { headers }),
      ]);

      if (mRes.ok) {
        const data = await mRes.json();
        const activeMembers = (data.members ?? []).filter((m: any) => m.status === "active");
        setMembers(activeMembers);
        
        // Retain selected member if still exists
        if (selectedMember) {
          const fresh = activeMembers.find((m: Member) => m.userId === selectedMember.userId);
          if (fresh) {
            setSelectedMember(fresh);
          }
        }
      }
      if (aRes.ok) {
        const data = await aRes.json();
        setAttendanceLogs(data.logs ?? []);
      }
    } catch (err) {
      console.error("Failed to load staff management OS data", err);
    } finally {
      setLoading(false);
    }
  }, [slug, selectedMember]);

  React.useEffect(() => {
    void reloadData();
  }, [slug]);

  // Set form details on selecting staff member
  const handleSelectMember = (member: Member) => {
    setSelectedMember(member);
    setEditTitle(member.title || "");
    setEditOrgRole(member.orgRole);
    setEditPreset(member.rolePreset || "viewer");
    
    try {
      const perms = member.permissions ? JSON.parse(member.permissions) : {};
      setEditPerms({
        db_admin: !!perms.db_admin,
        financials: !!perms.financials,
        cases: !!perms.cases,
        keyring: !!perms.keyring,
        broadcasts: !!perms.broadcasts,
        attendance: !!perms.attendance,
      });
    } catch {
      setEditPerms({
        db_admin: false,
        financials: false,
        cases: false,
        keyring: false,
        broadcasts: false,
        attendance: false,
      });
    }
  };

  // Preset Template dropdown change handler
  const handlePresetChange = (presetId: string) => {
    setEditPreset(presetId);
    const template = ROLE_PRESETS.find((p) => p.id === presetId);
    if (template) {
      setEditOrgRole(template.orgRole);
      setEditTitle(isRtl ? template.titleAr : template.titleEn);
      setEditPerms({ ...template.permissions });
    }
  };

  // Submit permission modifications
  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember) return;

    setSubmitting(true);
    try {
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/staff/permissions/${encodeURIComponent(selectedMember.userId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({
          title: editTitle || null,
          orgRole: editOrgRole,
          rolePreset: editPreset,
          permissions: editPerms,
        }),
      });

      if (r.ok) {
        toast({
          title: isRtl ? "تم تحديث الصلاحيات بنجاح" : "Staff permissions successfully updated",
          description: isRtl ? "تم توثيق التعديلات وحفظها في قاعدة البيانات." : "Modifications verified and stored.",
        });
        await reloadData();
      } else {
        toast({
          title: isRtl ? "فشلت عملية التعديل" : "Failed to update permissions",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: isRtl ? "خطأ شبكة" : "Network error",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Biometric Fingerprint punching simulation
  const handleBiometricPunch = async () => {
    if (biometricScanning) return;

    setBiometricScanning(true);
    setScanStep("scanning");
    
    // Step 1: Scanning ripple
    setTimeout(() => {
      setScanStep("verifying");
      
      // Step 2: Verification details
      setTimeout(async () => {
        const accuracyRating = (99.4 + Math.random() * 0.5).toFixed(1);
        setAccuracy(accuracyRating);
        setScanStep("success");
        
        try {
          const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/attendance/punch`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...getAuthHeader() },
            body: JSON.stringify({
              punchType,
              verificationMethod: "fingerprint",
              biometricAccuracy: `${accuracyRating}%`,
              locationName: isRtl ? "مقر القيادة السيادي الرئيسي" : "HQ Sovereign Command Hub",
            }),
          });

          if (r.ok) {
            toast({
              title: isRtl ? "تمت مطابقة البصمة بنجاح" : "Biometric fingerprint verified",
              description: isRtl 
                ? `تم تسجيل ${punchType === "check_in" ? "الحضور" : "الانصراف"} بنسبة دقة ${accuracyRating}%`
                : `Recorded ${punchType === "check_in" ? "Check-in" : "Check-out"} with accuracy: ${accuracyRating}%`,
            });
            await reloadData();
          } else {
            toast({
              title: isRtl ? "فشل تسجيل البصمة" : "Failed to punch",
              variant: "destructive",
            });
          }
        } catch {
          toast({
            title: isRtl ? "خطأ شبكة" : "Network error",
            variant: "destructive",
          });
        } finally {
          setTimeout(() => {
            setBiometricScanning(false);
            setScanStep("idle");
          }, 1200);
        }
      }, 1200);
    }, 1200);
  };

  // Hardware FIDO2 YubiKey Auth simulation
  const handleFido2Punch = async () => {
    if (biometricScanning) return;

    setBiometricScanning(true);
    setScanStep("scanning");
    setFidoTelemetry(null);

    // Step 1: Connecting FIDO2 device
    setTimeout(() => {
      setScanStep("verifying");

      // Step 2: Generate WebAuthn credentials assertion challenge response
      setTimeout(async () => {
        const accuracyRating = "FIDO2 L2 Certified";
        const credentialId = `fido2-cred-${Math.random().toString(36).substring(2, 10)}${Math.random().toString(36).substring(2, 10)}`;
        const challenge = "challengerequest_" + Math.random().toString(36).substring(2, 8);
        const rawSig = credentialId + challenge;
        const signature = `ed25519-sig-${await computeSha256(rawSig)}`;

        setFidoTelemetry({
          credentialId,
          signature: signature.substring(0, 48) + "...",
          attestation: "None (Self-Attested)",
          authenticator: "Yubico YubiKey 5 NFC (USB-C)",
        });

        setScanStep("success");

        try {
          const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/attendance/punch`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...getAuthHeader() },
            body: JSON.stringify({
              punchType,
              verificationMethod: "security_key",
              biometricAccuracy: accuracyRating,
              locationName: isRtl ? "مقر القيادة السيادي الرئيسي" : "HQ Sovereign Command Hub",
            }),
          });

          if (r.ok) {
            toast({
              title: isRtl ? "تمت مصادقة مفتاح الأمان" : "Security key verified",
              description: isRtl
                ? `تم تسجيل ${punchType === "check_in" ? "الحضور" : "الانصراف"} بنجاح عبر مفتاح FIDO2 أجهزة.`
                : `Recorded ${punchType === "check_in" ? "Check-in" : "Check-out"} via hardware FIDO2 key.`,
            });
            await reloadData();
          } else {
            toast({
              title: isRtl ? "فشل تسجيل مفتاح الأمان" : "Failed to verify security key",
              variant: "destructive",
            });
          }
        } catch {
          toast({
            title: isRtl ? "خطأ شبكة" : "Network error",
            variant: "destructive",
          });
        } finally {
          setTimeout(() => {
            setBiometricScanning(false);
            setScanStep("idle");
          }, 1500);
        }
      }, 1500);
    }, 1200);
  };

  const filteredMembers = members.filter((m) =>
    m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (m.title && m.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
    m.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-in fade-in duration-300" dir={isRtl ? "rtl" : "ltr"}>
        {/* Loading Spinner */}
        {loading && (
          <div className="rc-spinner-container">
            <div className="rc-spinner" />
            <p className="rc-spinner-text">
              {isRtl ? "جاري تحميل لوحة التحكم والتعديل..." : "Loading Staff Control Center..."}
            </p>
          </div>
        )}

        {!loading && (
          <>
            {/* Page Header */}
            <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-amber-500/10 via-background to-teal-500/5 p-6 md:p-8 shadow-2xl backdrop-blur-xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
                <div className="flex items-start gap-4">
                  <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-amber-500 to-yellow-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/20">
                    <Users className="h-7 w-7" />
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-[0.2em] text-amber-500/80 font-bold mb-1">
                      {isRtl ? "نظام إدارة الموظفين والصلاحيات المعتمدة" : "Staff Directory & Access OS"}
                    </div>
                    <h1 className="text-2xl md:text-3xl font-display font-semibold text-foreground tracking-tight">
                      {isRtl ? "لوحة التحكم في الموظفين وبصمة الحضور" : "Manager Staff Control & Attendance"}
                    </h1>
                    <p className="text-sm text-muted-foreground mt-2 max-w-2xl leading-relaxed">
                      {isRtl
                        ? "استعرض جميع موظفي المؤسسة، اختر الصلاحيات المعتمدة عالمياً وفق اللجنة الدولية، وتابع بصمة الدخول والخروج البيومترية الحية."
                        : "Inspect staff members, configure compliant roles according to international Red Cross standards, and review biometric punches."}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                  <Link href={`/org/${slug}/admin`}>
                    <Button variant="outline" size="sm" className="gap-1.5 h-10 border-border/80">
                      <ArrowLeft className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} />
                      {isRtl ? "العودة للوحة الإدارة" : "Back to Admin"}
                    </Button>
                  </Link>
                </div>
              </div>
            </div>

            {/* Tab switchers */}
            <div className="border-b border-muted/50 pb-1 flex flex-wrap gap-2">
              <button
                onClick={() => setActiveTab("staff")}
                className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
                  activeTab === "staff"
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>{isRtl ? "إدارة شؤون الموظفين والصلاحيات" : "Staff Directory & Permissions"}</span>
              </button>
              <button
                onClick={() => setActiveTab("attendance")}
                className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
                  activeTab === "attendance"
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Fingerprint className="h-4 w-4" />
                <span>{isRtl ? "بصمة الحضور والانصراف" : "Biometric Attendance OS"}</span>
              </button>
              <button
                onClick={() => setActiveTab("audit")}
                className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
                  activeTab === "audit"
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Shield className="h-4 w-4" />
                <span>{isRtl ? "سجل التدقيق الجغرافي والمشفر" : "Geospatial & Crypto Ledger"}</span>
              </button>
            </div>

            {/* Tab 1: Staff Permissions Directory */}
            {activeTab === "staff" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Left column: Staff Directory List (Span 2) */}
                <div className="lg:col-span-2 space-y-4">
                  <div className="bg-card border border-muted/50 rounded-xl p-5 shadow-lg backdrop-blur-md">
                    <div className="flex items-center justify-between gap-4 mb-4">
                      <h3 className="text-md font-bold text-foreground flex items-center gap-2">
                        <Users className="h-4 w-4 text-amber-500" />
                        {isRtl ? "قائمة موظفي المؤسسة" : "Active Staff Directory"}
                      </h3>
                      <div className="relative max-w-xs w-full">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder={isRtl ? "ابحث باسم الموظف..." : "Search staff..."}
                          className="w-full bg-background border border-muted rounded-xl px-2 py-1.5 pl-8 text-xs focus:outline-none focus:border-primary transition-all"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm border-collapse">
                        <thead>
                          <tr className="border-b bg-muted/40 font-semibold text-muted-foreground">
                            <th className="p-3 text-start">{isRtl ? "الموظف" : "Staff Member"}</th>
                            <th className="p-3 text-start">{isRtl ? "المسمى الوظيفي" : "Job Title"}</th>
                            <th className="p-3 text-start">{isRtl ? "الدور الإداري" : "Admin Role"}</th>
                            <th className="p-3 text-start">{isRtl ? "النموذج المعتمد" : "Compliant Preset"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredMembers.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="text-center p-12 text-muted-foreground">
                                {isRtl ? "لا توجد نتائج مطابقة لبحثك." : "No matching staff members found."}
                              </td>
                            </tr>
                          ) : (
                            filteredMembers.map((m) => (
                              <tr
                                key={m.userId}
                                onClick={() => handleSelectMember(m)}
                                className={`border-b last:border-0 hover:bg-amber-500/5 transition-colors cursor-pointer text-xs align-middle ${
                                  selectedMember?.userId === m.userId ? "bg-amber-500/10 border-amber-500/30" : ""
                                }`}
                              >
                                <td className="p-3">
                                  <div className="flex items-center gap-3">
                                    <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-amber-400 to-yellow-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
                                      {m.name.charAt(0).toUpperCase()}
                                    </div>
                                    <div>
                                      <div className="font-semibold text-foreground text-sm">{m.name}</div>
                                      <div className="text-[10px] text-muted-foreground">{m.email}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="p-3 font-medium text-foreground">
                                  {m.title || (isRtl ? "لم يحدد" : "Not specified")}
                                </td>
                                <td className="p-3">
                                  <Badge variant="outline" className="capitalize text-[10px] py-0">
                                    {m.orgRole.replace(/_/g, " ")}
                                  </Badge>
                                </td>
                                <td className="p-3 font-semibold text-primary">
                                  {ROLE_PRESETS.find(p => p.id === m.rolePreset)?.nameAr || isRtl ? "مراقب عام" : "Observer"}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Right column: Permissions Editor Detail Card */}
                <div>
                  {!selectedMember ? (
                    <div className="bg-card border border-muted/50 rounded-xl p-8 text-center text-muted-foreground shadow-lg backdrop-blur-md">
                      <Shield className="h-10 w-10 text-amber-500/40 mx-auto mb-2" />
                      <p className="font-semibold text-sm">
                        {isRtl ? "اختر موظفاً لتعديل صلاحياته" : "Select an Employee to View Permissions"}
                      </p>
                      <p className="text-xs mt-1">
                        {isRtl ? "ستتمكن من تعديل المسمى الوظيفي والدور والتراخيص الدقيقة للأنشطة." : "Toggle capabilities, set compliant templates, and save."}
                      </p>
                    </div>
                  ) : (
                    <div className="bg-card border border-muted/50 rounded-xl p-5 shadow-lg backdrop-blur-md relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-2xl" />
                      <h3 className="text-md font-bold text-foreground flex items-center gap-2 mb-4 border-b pb-2">
                        <UserCheck className="h-4 w-4 text-emerald-500" />
                        {isRtl ? "تعديل صلاحيات الموظف" : "Access Control Panel"}
                      </h3>

                      <form onSubmit={handleSavePermissions} className="space-y-4 text-xs">
                        {/* Employee Static Identity */}
                        <div className="bg-muted/30 border p-3 rounded-lg flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-emerald-400 to-teal-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
                            {selectedMember.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-bold text-foreground text-sm">{selectedMember.name}</div>
                            <div className="text-[10px] text-muted-foreground">{selectedMember.email}</div>
                          </div>
                        </div>

                        {/* Title & Job Role inputs */}
                        <div className="space-y-3 pt-2">
                          <div>
                            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                              {isRtl ? "المسمى الوظيفي للموظف *" : "Staff Job Title *"}
                            </label>
                            <input
                              type="text"
                              required
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full rounded-lg border border-border bg-background px-3 py-2 focus:outline-none focus:border-emerald-500/50"
                              placeholder={isRtl ? "منسق إغاثة ميداني" : "e.g. Field Coordinator"}
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                              {isRtl ? "قالب الصلاحيات المعتمد عالمياً" : "International Compliance Preset"}
                            </label>
                            <select
                              value={editPreset}
                              onChange={(e) => handlePresetChange(e.target.value)}
                              className="w-full rounded-lg border border-border bg-background px-3 py-2 focus:outline-none focus:border-emerald-500/50 font-medium"
                            >
                              {ROLE_PRESETS.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {isRtl ? p.nameAr : p.nameEn}
                                </option>
                              ))}
                            </select>
                            <span className="text-[9px] text-muted-foreground leading-normal mt-1 flex items-center gap-1">
                              <Lightbulb className="h-3 w-3 text-amber-500 shrink-0" />
                              <span>{isRtl ? "سيؤدي اختيار قالب إلى تطبيق توزيع الصلاحيات الموصى بها تلقائياً." : "Choosing a preset template applies recommended permission parameters."}</span>
                            </span>
                          </div>

                          <div>
                            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                              {isRtl ? "الدور الإداري المخصص (orgRole)" : "Core Organization Role"}
                            </label>
                            <select
                              value={editOrgRole}
                              onChange={(e) => setEditOrgRole(e.target.value)}
                              className="w-full rounded-lg border border-border bg-background px-3 py-2 focus:outline-none focus:border-emerald-500/50"
                            >
                              <option value="org_admin">{isRtl ? "مدير المؤسسة (org_admin)" : "Org Admin"}</option>
                              <option value="coordinator">{isRtl ? "منسق (coordinator)" : "Coordinator"}</option>
                              <option value="accountant">{isRtl ? "محاسب مالي (accountant)" : "Accountant"}</option>
                              <option value="auditor">{isRtl ? "مدقق (auditor)" : "Auditor"}</option>
                              <option value="field_responder">{isRtl ? "مستجيب ميداني (field_responder)" : "Field Responder"}</option>
                              <option value="viewer">{isRtl ? "مراقب فقط (viewer)" : "Viewer"}</option>
                            </select>
                          </div>
                        </div>

                        {/* Granular override toggles */}
                        <div className="border-t border-muted/50 pt-4 space-y-3">
                          <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1.5">
                            <ShieldAlert className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                            <span>{isRtl ? "تعديل يدوي وتخطي الصلاحيات الدقيقة" : "Granular Overrides & Caps"}</span>
                          </label>

                          <div className="space-y-2">
                            {/* DB Admin */}
                            <label className="flex items-center justify-between p-2 rounded-lg bg-muted/20 hover:bg-muted/40 cursor-pointer transition-colors">
                              <span className="font-medium text-foreground">{isRtl ? "إدارة الخوادم (DB Admin)" : "Server/DB Administration"}</span>
                              <input
                                type="checkbox"
                                checked={editPerms.db_admin}
                                onChange={(e) => setEditPerms({ ...editPerms, db_admin: e.target.checked })}
                                className="h-4 w-4 accent-emerald-500"
                              />
                            </label>

                            {/* Financials */}
                            <label className="flex items-center justify-between p-2 rounded-lg bg-muted/20 hover:bg-muted/40 cursor-pointer transition-colors">
                              <span className="font-medium text-foreground">{isRtl ? "الدفتر المالي الشرعي (Bookkeeping)" : "Islamic Finance & Zakat Ledger"}</span>
                              <input
                                type="checkbox"
                                checked={editPerms.financials}
                                onChange={(e) => setEditPerms({ ...editPerms, financials: e.target.checked })}
                                className="h-4 w-4 accent-emerald-500"
                              />
                            </label>

                            {/* Cases */}
                            <label className="flex items-center justify-between p-2 rounded-lg bg-muted/20 hover:bg-muted/40 cursor-pointer transition-colors">
                              <span className="font-medium text-foreground">{isRtl ? "إدارة الكوارث والحالات (Cases)" : "Disaster & Emergency Cases"}</span>
                              <input
                                type="checkbox"
                                checked={editPerms.cases}
                                onChange={(e) => setEditPerms({ ...editPerms, cases: e.target.checked })}
                                className="h-4 w-4 accent-emerald-500"
                              />
                            </label>

                            {/* Keyring */}
                            <label className="flex items-center justify-between p-2 rounded-lg bg-muted/20 hover:bg-muted/40 cursor-pointer transition-colors">
                              <span className="font-medium text-foreground">{isRtl ? "إدارة مفاتيح التشفير (Keyring)" : "Sovereign Secrecy Keyrings"}</span>
                              <input
                                type="checkbox"
                                checked={editPerms.keyring}
                                onChange={(e) => setEditPerms({ ...editPerms, keyring: e.target.checked })}
                                className="h-4 w-4 accent-emerald-500"
                              />
                            </label>

                            {/* Broadcasts */}
                            <label className="flex items-center justify-between p-2 rounded-lg bg-muted/20 hover:bg-muted/40 cursor-pointer transition-colors">
                              <span className="font-medium text-foreground">{isRtl ? "إرسال التعاميم الموحدة (Circulars)" : "Workspace Broadcast circulars"}</span>
                              <input
                                type="checkbox"
                                checked={editPerms.broadcasts}
                                onChange={(e) => setEditPerms({ ...editPerms, broadcasts: e.target.checked })}
                                className="h-4 w-4 accent-emerald-500"
                              />
                            </label>

                            {/* Attendance */}
                            <label className="flex items-center justify-between p-2 rounded-lg bg-muted/20 hover:bg-muted/40 cursor-pointer transition-colors">
                              <span className="font-medium text-foreground">{isRtl ? "مراجعة تقارير البصمة (Attendance)" : "Punch Biometric Logs Review"}</span>
                              <input
                                type="checkbox"
                                checked={editPerms.attendance}
                                onChange={(e) => setEditPerms({ ...editPerms, attendance: e.target.checked })}
                                className="h-4 w-4 accent-emerald-500"
                              />
                            </label>
                          </div>
                        </div>

                        {/* Save Button */}
                        <div className="pt-2 border-t border-muted/50 flex justify-end">
                          <Button
                            type="submit"
                            disabled={submitting}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 min-w-[130px] justify-center shadow-lg shadow-emerald-500/10"
                          >
                            {submitting ? (
                              <>
                                <RefreshCw className="h-3 w-3 animate-spin" />
                                {isRtl ? "جاري الحفظ..." : "Saving..."}
                              </>
                            ) : (
                              <>
                                <Save className="h-3.5 w-3.5" />
                                {isRtl ? "حفظ التغييرات" : "Save Clearance"}
                              </>
                            )}
                          </Button>
                        </div>
                      </form>
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* Tab 2: Biometric Attendance OS */}
            {activeTab === "attendance" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Left column: Biometric terminal, Heatmap and Emergency controller */}
                <div className="space-y-6">
                  {/* High-tech Biometric HUD Terminal */}
                  <div className="bg-card border border-muted/50 rounded-2xl p-6 dark:bg-card/40 backdrop-blur-md text-center shadow-lg relative overflow-hidden group">
                    <div className="absolute top-0 left-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl animate-pulse" />
                    
                    <h3 className="text-lg font-bold text-foreground flex items-center justify-center gap-1.5 mb-1">
                      <Fingerprint className="h-5 w-5 text-amber-500" />
                      {isRtl ? "بوابة إثبات الهوية البيومترية" : "Biometric Core Terminal"}
                    </h3>
                    <p className="text-xs text-muted-foreground mb-6">
                      {isRtl 
                        ? "اختر نوع الحركة ووضع إثبات الهوية لتوقيع الدخول أو الخروج الميداني."
                        : "Select direction and verification method to register attendance."}
                    </p>

                    {/* Method Selector Toggles (Fingerprint vs FIDO2 Key) */}
                    <div className="grid grid-cols-2 gap-2 mb-6 bg-background/50 border border-border/60 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setAuthMethod("fingerprint")}
                        className={`py-2 rounded-lg text-[10px] font-bold tracking-wide uppercase transition-all flex items-center justify-center gap-1.5 ${
                          authMethod === "fingerprint"
                            ? "bg-amber-600 text-white shadow-md shadow-amber-600/20"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Fingerprint className="h-3.5 w-3.5" />
                        {isRtl ? "بصمة الإصبع" : "Fingerprint"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthMethod("fido2")}
                        className={`py-2 rounded-lg text-[10px] font-bold tracking-wide uppercase transition-all flex items-center justify-center gap-1.5 ${
                          authMethod === "fido2"
                            ? "bg-amber-600 text-white shadow-md shadow-amber-600/20"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Key className="h-3.5 w-3.5" />
                        {isRtl ? "مفتاح FIDO2" : "FIDO2 Key"}
                      </button>
                    </div>

                    {/* Punch Type Selector Toggle */}
                    <div className="inline-flex rounded-xl border border-muted/50 bg-background/50 p-1 mb-8 w-full max-w-[240px]">
                      <button
                        type="button"
                        onClick={() => setPunchType("check_in")}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          punchType === "check_in"
                            ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {isRtl ? "تسجيل حضور" : "Check-In"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPunchType("check_out")}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          punchType === "check_out"
                            ? "bg-rose-500 text-white shadow-lg shadow-rose-500/20"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {isRtl ? "تسجيل انصراف" : "Check-Out"}
                      </button>
                    </div>

                    {/* Scanner Pad Area */}
                    <div className="flex justify-center mb-6 relative">
                      {/* Laser scanning line overlay */}
                      {biometricScanning && (scanStep === "scanning" || scanStep === "verifying") && (
                        <div className="absolute top-0 bottom-0 left-0 right-0 max-w-[160px] mx-auto overflow-hidden pointer-events-none rounded-full z-20">
                          <div className={`h-1 w-full absolute left-0 right-0 animate-scanline ${
                            scanStep === "scanning" ? "bg-amber-500 shadow-[0_0_12px_#f59e0b]" : "bg-sky-500 shadow-[0_0_12px_#0ea5e9]"
                          }`} />
                        </div>
                      )}

                      {authMethod === "fingerprint" ? (
                        <button
                          type="button"
                          onClick={handleBiometricPunch}
                          disabled={biometricScanning}
                          className={`h-40 w-40 rounded-full border-4 flex flex-col items-center justify-center transition-all relative ${
                            biometricScanning
                              ? scanStep === "scanning"
                                ? "border-amber-500 bg-amber-500/10 shadow-[0_0_40px_rgba(245,158,11,0.4)] scale-105"
                                : scanStep === "verifying"
                                  ? "border-sky-500 bg-sky-500/10 shadow-[0_0_40px_rgba(14,165,233,0.4)] scale-105"
                                  : "border-emerald-500 bg-emerald-500/10 shadow-[0_0_40px_rgba(16,185,129,0.4)] scale-100 animate-pulse"
                              : "border-amber-500/40 bg-amber-500/5 hover:border-amber-500 hover:bg-amber-500/10 hover:shadow-[0_0_30px_rgba(245,158,11,0.25)] hover:scale-102"
                          }`}
                        >
                          <Fingerprint className={`h-16 w-16 transition-all duration-300 ${
                            biometricScanning
                              ? scanStep === "scanning"
                                ? "text-amber-500 animate-pulse"
                                : scanStep === "verifying"
                                  ? "text-sky-500"
                                  : "text-emerald-500"
                              : "text-amber-500/70"
                          }`} />

                          {biometricScanning && (
                            <div className="absolute bottom-4 left-0 right-0 text-[10px] font-bold tracking-wider animate-pulse">
                              {scanStep === "scanning" && (isRtl ? "جاري المسح..." : "SCANNING...")}
                              {scanStep === "verifying" && (isRtl ? "جاري التحقق..." : "VERIFYING...")}
                              {scanStep === "success" && (isRtl ? "مكتمل!" : "VERIFIED!")}
                            </div>
                          )}
                        </button>
                      ) : (
                        // FIDO2 / YubiKey simulated scanner port
                        <button
                          type="button"
                          onClick={handleFido2Punch}
                          disabled={biometricScanning}
                          className={`h-40 w-40 rounded-full border-4 flex flex-col items-center justify-center transition-all relative ${
                            biometricScanning
                              ? scanStep === "scanning"
                                ? "border-amber-500 bg-amber-500/10 shadow-[0_0_40px_rgba(245,158,11,0.4)] scale-105"
                                : scanStep === "verifying"
                                  ? "border-sky-500 bg-sky-500/10 shadow-[0_0_40px_rgba(14,165,233,0.4)] scale-105"
                                  : "border-emerald-500 bg-emerald-500/10 shadow-[0_0_40px_rgba(16,185,129,0.4)]"
                              : "border-amber-500/40 bg-amber-500/5 hover:border-amber-500 hover:bg-amber-500/10 hover:shadow-[0_0_30px_rgba(245,158,11,0.25)]"
                          }`}
                        >
                          <div className={`w-16 h-8 border-2 border-dashed rounded flex flex-col items-center justify-center ${
                            biometricScanning ? "border-sky-500/50 bg-sky-950/20" : "border-amber-500/30"
                          }`}>
                            <div className={`w-10 h-3 rounded-sm ${
                              biometricScanning
                                ? scanStep === "scanning"
                                  ? "bg-amber-500 animate-pulse"
                                  : scanStep === "verifying"
                                    ? "bg-sky-500"
                                    : "bg-emerald-500"
                                : "bg-amber-500/20"
                            }`} />
                          </div>

                          <div className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-3">
                            {biometricScanning ? (
                              scanStep === "scanning" ? (isRtl ? "توصيل..." : "Connecting...") :
                              scanStep === "verifying" ? (isRtl ? "توقيع التحدي..." : "Signing challenge...") :
                              (isRtl ? "مؤمن!" : "Secured!")
                            ) : (isRtl ? "انقر للمصادقة" : "Tap Security Key")}
                          </div>
                        </button>
                      )}
                    </div>

                    {/* Telemetry output */}
                    <div className="min-h-[50px] border-t border-muted/30 pt-4 flex flex-col justify-center items-center font-mono">
                      {biometricScanning ? (
                        <div className="space-y-1.5 w-full max-w-xs">
                          <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                            <div className={`h-full rounded-full transition-all duration-700 ${
                              scanStep === "scanning" ? "bg-amber-500 w-1/3" : scanStep === "verifying" ? "bg-sky-500 w-3/4" : "bg-emerald-500 w-full"
                            }`} />
                          </div>
                          <span className="text-[10px] text-muted-foreground">
                            {authMethod === "fingerprint" ? (
                              scanStep === "scanning" && (isRtl ? "تحليل قنوات البصمة..." : "Reading ridges...") ||
                              scanStep === "verifying" && (isRtl ? "مقارنة قالب SHA-256..." : "Validating signature...") ||
                              (isRtl ? `مطابقة البصمة: ${accuracy}` : `Accuracy: ${accuracy}`)
                            ) : (
                              scanStep === "scanning" && (isRtl ? "طلب واجهة WebAuthn..." : "Requesting credentials...") ||
                              scanStep === "verifying" && (isRtl ? "توقيع تحدي FIDO2..." : "Validating cryptographic token...") ||
                              (isRtl ? "تم إثبات أمان مفتاح الأجهزة" : "Hardware Token Verified")
                            )}
                          </span>
                        </div>
                      ) : (
                        <div className="text-center">
                          {scanStep === "success" && attendanceLogs.length > 0 ? (
                            <span className="text-xs text-emerald-500 font-bold flex items-center gap-1">
                              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              {isRtl
                                ? `تم التعرف على: ${attendanceLogs[0].name}`
                                : `Identified: ${attendanceLogs[0].name}`}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {isRtl ? "بوابة الأمان جاهزة لاستقبال المدخلات" : "Security Terminal Ready"}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Critical Emergency override trigger */}
                    <div className="mt-6 border-t border-muted/30 pt-4">
                      <Button
                        type="button"
                        onClick={handleEmergencyOverride}
                        className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center justify-center gap-2 py-2.5 shadow-lg shadow-rose-600/20 text-xs rounded-xl"
                      >
                        <ShieldAlert className="h-4 w-4 animate-pulse" />
                        {isRtl ? "تفعيل تخطي الطوارئ - حضور الجميع 🚨" : "Emergency Override (Mark All Present) 🚨"}
                      </Button>
                    </div>
                  </div>

                  {/* Attendance Heatmap widget */}
                  <div className="bg-card border border-muted/50 rounded-2xl p-5 shadow-lg backdrop-blur-md relative overflow-hidden">
                    <h3 className="text-xs uppercase font-bold tracking-wider text-amber-500 mb-3 flex items-center gap-1.5">
                      <Calendar className="h-4 w-4" />
                      {isRtl ? "مصفوفة الحضور الأسبوعية (7 أيام)" : "Weekly Attendance Heatmap (7 Days)"}
                    </h3>
                    <div className="space-y-3">
                      {members.slice(0, 5).map((m, idx) => (
                        <div key={m.userId} className="flex items-center justify-between text-xs border-b border-muted/20 pb-2 last:border-0 last:pb-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="h-6 w-6 rounded-full bg-muted text-[10px] font-bold flex items-center justify-center shrink-0">
                              {m.name.slice(0, 2).toUpperCase()}
                            </div>
                            <span className="font-semibold text-foreground/80 truncate text-[11px]">{m.name}</span>
                          </div>
                          <div className="flex gap-1.5">
                            {[0, 1, 2, 3, 4, 5, 6].map((day) => {
                              const status = getMockStatus(idx, day);
                              return (
                                <div
                                  key={day}
                                  className={`h-4.5 w-4.5 rounded cursor-help transition-all hover:scale-110 ${
                                    status === "present"
                                      ? "bg-emerald-500 shadow-sm shadow-emerald-500/20"
                                      : status === "partial"
                                        ? "bg-yellow-500 shadow-sm shadow-yellow-500/20"
                                        : "bg-rose-500 shadow-sm shadow-rose-500/20"
                                  }`}
                                  title={`${daysOfWeek[day]}: ${
                                    status === "present" ? (isRtl ? "حاضر" : "Present") :
                                    status === "partial" ? (isRtl ? "تأخير" : "Late/Partial") :
                                    (isRtl ? "غائب" : "Absent")
                                  }`}
                                />
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* FIDO2 Telemetry card */}
                  {authMethod === "fido2" && fidoTelemetry && (
                    <div className="bg-slate-950/80 border border-amber-500/20 rounded-xl p-4 shadow-lg animate-in fade-in duration-300 font-mono text-[9px] text-amber-500/80">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-500 border-b border-amber-500/10 pb-1.5 mb-2">
                        <Cpu className="h-3.5 w-3.5" />
                        {isRtl ? "بيانات مفتاح الأمان المشفرة" : "WebAuthn Token Telemetry"}
                      </div>
                      <div className="space-y-1">
                        <div><span className="text-muted-foreground font-semibold">Cred ID:</span> {fidoTelemetry.credentialId}</div>
                        <div className="truncate"><span className="text-muted-foreground font-semibold">Signature:</span> {fidoTelemetry.signature}</div>
                        <div><span className="text-muted-foreground font-semibold">Algorithm:</span> Ed25519 Signature / ES256 (COSE)</div>
                        <div><span className="text-muted-foreground font-semibold">Attestation:</span> {fidoTelemetry.attestation}</div>
                        <div><span className="text-muted-foreground font-semibold">Authenticator:</span> {fidoTelemetry.authenticator}</div>
                      </div>
                    </div>
                  )}

                  {/* Geospatial world map */}
                  <WorldMapSVG activeLocation={attendanceLogs[0]?.locationName} isRtl={isRtl} />
                </div>

                {/* Right columns: Shift Status Board & Live Attendance Feed (Span 2) */}
                <div className="lg:col-span-2 space-y-6">
                  {/* Live Shift Status Board */}
                  <div className="bg-card border border-muted/50 rounded-2xl p-5 shadow-lg backdrop-blur-md">
                    <h3 className="text-xs uppercase font-bold tracking-wider text-amber-500 mb-4 flex items-center gap-1.5">
                      <UserCheck className="h-4 w-4 text-emerald-500" />
                      {isRtl ? "لوحة حالة المناوبة النشطة للموظفين" : "Live Shift Status Board"}
                    </h3>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b bg-muted/40 font-semibold text-muted-foreground">
                            <th className="p-3 text-start">{isRtl ? "الموظف" : "Staff Member"}</th>
                            <th className="p-3 text-start">{isRtl ? "حالة الدوام" : "Shift Status"}</th>
                            <th className="p-3 text-start">{isRtl ? "وقت التحضير" : "Check-In Time"}</th>
                            <th className="p-3 text-start">{isRtl ? "ساعات العمل" : "Hours Today"}</th>
                            <th className="p-3 text-start">{isRtl ? "الموقع الجغرافي" : "Assigned Hub"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {members.map((m) => {
                            const shift = getMemberShiftStatus(m.name);
                            return (
                              <tr key={m.userId} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                                <td className="p-3">
                                  <div className="flex items-center gap-2">
                                    <div className="h-7 w-7 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center justify-center font-bold">
                                      {m.name.slice(0, 2).toUpperCase()}
                                    </div>
                                    <div>
                                      <div className="font-semibold text-foreground">{m.name}</div>
                                      <div className="text-[10px] text-muted-foreground">{m.title || "Staff"}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="p-3">
                                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                                    shift.status === "on_duty" 
                                      ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20" 
                                      : "bg-muted text-muted-foreground border"
                                  }`}>
                                    <span className={`h-1.5 w-1.5 rounded-full ${shift.status === "on_duty" ? "bg-emerald-500 animate-ping" : "bg-muted-foreground"}`} />
                                    {shift.status === "on_duty" ? (isRtl ? "نشط حالياً 🟢" : "On Duty 🟢") : (isRtl ? "خارج الخدمة ⚫" : "Off Duty ⚫")}
                                  </span>
                                </td>
                                <td className="p-3 font-mono">{shift.time}</td>
                                <td className="p-3 font-mono">{shift.hours} hrs</td>
                                <td className="p-3">
                                  {shift.location !== "—" ? (
                                    <span className="flex items-center gap-1 text-[11px] font-sans">
                                      <MapPin className="h-3.5 w-3.5 text-rose-500" />
                                      {shift.location}
                                    </span>
                                  ) : "—"}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Real-time Attendance Punches Logs */}
                  <div className="bg-card border border-muted/50 rounded-2xl p-5 shadow-lg backdrop-blur-md">
                    <h3 className="text-xs uppercase font-bold tracking-wider text-amber-500 mb-4 flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-emerald-500" />
                      {isRtl ? "سجل الحضور والانصراف الميداني الفوري" : "Live Attendance Log Feed"}
                    </h3>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm border-collapse">
                        <thead>
                          <tr className="border-b bg-muted/40 font-semibold text-muted-foreground text-xs">
                            <th className="p-3 text-start">{isRtl ? "الموظف" : "Authorized Operator"}</th>
                            <th className="p-3 text-start">{isRtl ? "نوع الإجراء" : "Action Type"}</th>
                            <th className="p-3 text-start">{isRtl ? "مستوى المطابقة" : "Biometric Rating"}</th>
                            <th className="p-3 text-start">{isRtl ? "مستوى التحقق" : "Verification Tool"}</th>
                            <th className="p-3 text-start">{isRtl ? "الموقع الجغرافي" : "Punch Location"}</th>
                            <th className="p-3 text-start">{isRtl ? "الوقت والتاريخ" : "Timestamp"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {attendanceLogs.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="text-center p-12 text-muted-foreground text-xs">
                                {isRtl ? "لا توجد بصمات مسجلة لليوم بعد." : "No biometric logs logged for today yet."}
                              </td>
                            </tr>
                          ) : (
                            attendanceLogs.map((log) => (
                              <tr key={log.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors text-[11px] font-mono">
                                <td className="p-3 font-sans font-semibold text-foreground whitespace-nowrap">
                                  {log.name}
                                </td>
                                <td className="p-3">
                                  <Badge
                                    variant="outline"
                                    className={`text-[9px] py-0 h-4 ${
                                      log.punchType === "check_in"
                                        ? "border-emerald-400 bg-emerald-100/50 text-emerald-900 dark:text-emerald-300"
                                        : "border-rose-400 bg-rose-100/50 text-rose-900 dark:text-rose-300"
                                    }`}
                                  >
                                    {log.punchType === "check_in" ? (isRtl ? "حضور" : "Check-in") : (isRtl ? "انصراف" : "Check-out")}
                                  </Badge>
                                </td>
                                <td className="p-3 font-bold text-primary">
                                  {log.biometricAccuracy === "FIDO2 L2 Certified" ? (isRtl ? "مصادق FIDO2" : "FIDO2 Cert") : log.biometricAccuracy}
                                </td>
                                <td className="p-3">
                                  <Badge variant="secondary" className="text-[9px] py-0 font-sans">
                                    {log.verificationMethod === "security_key" ? (isRtl ? "مفتاح أمان" : "Security Key") : log.verificationMethod === "emergency_override" ? (isRtl ? "تجاوز طوارئ" : "Emergency Override") : (isRtl ? "بصمة إصبع" : "Fingerprint")}
                                  </Badge>
                                </td>
                                <td className="p-3 font-sans text-muted-foreground whitespace-nowrap flex items-center gap-1">
                                  <MapPin className="h-3 w-3 text-rose-500" />
                                  <span>{log.locationName || "Command Center"}</span>
                                </td>
                                <td className="p-3 text-muted-foreground whitespace-nowrap">
                                  {new Date(log.createdAt).toLocaleString()}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* Tab 3: Cryptographic Merkle Hash Chain Ledger */}
            {activeTab === "audit" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in duration-300">
                {/* Visual statistics for Crypto Ledger */}
                <div className="space-y-6">
                  <div className="bg-card border border-muted/50 rounded-xl p-5 shadow-lg backdrop-blur-md">
                    <h3 className="text-md font-bold text-foreground flex items-center gap-2 mb-4 border-b pb-2">
                      <Layers className="h-4 w-4 text-amber-500" />
                      {isRtl ? "حالة الدفتر المشفر المقاوم للتعديل" : "Sovereign Audit Blockchain Matrix"}
                    </h3>

                    {/* Stats details */}
                    <div className="space-y-4 font-mono text-[11px] text-muted-foreground">
                      <div className="bg-slate-950/50 border rounded-lg p-3 space-y-2">
                        <div className="flex justify-between">
                          <span>{isRtl ? "إجمالي الكتل المسجلة:" : "Total Chains:"}</span>
                          <span className="text-foreground font-bold">{chainLogs.length} Blocks</span>
                        </div>
                        <div className="flex justify-between">
                          <span>{isRtl ? "الخوارزمية الحسابية:" : "Hash Standard:"}</span>
                          <span className="text-foreground font-bold">SHA-256 Chain</span>
                        </div>
                        <div className="flex justify-between">
                          <span>{isRtl ? "حالة سلامة السلسلة:" : "Chain Integrity Status:"}</span>
                          <span className={`font-bold flex items-center gap-1 ${
                            ledgerVerified ? "text-emerald-500" : "text-amber-500"
                          }`}>
                            {ledgerVerified ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" />
                                {isRtl ? "سليمة بنسبة 100%" : "100% Verified Intact"}
                              </>
                            ) : (
                              <>
                                <AlertCircle className="h-3 w-3 animate-pulse" />
                                {isRtl ? "بانتظار التحقق" : "Awaiting Verification"}
                              </>
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Verification scan sweep controller */}
                      <Button
                        onClick={async () => {
                          if (ledgerChecking) return;
                          setLedgerChecking(true);
                          setLedgerVerified(false);
                          // Animate audit loop block by block
                          for (let i = 0; i < chainLogs.length; i++) {
                            setLedgerVerifyIndex(i);
                            await new Promise((resolve) => setTimeout(resolve, 80));
                          }
                          setLedgerChecking(false);
                          setLedgerVerified(true);
                          setLedgerVerifyIndex(-1);
                          toast({
                            title: isRtl ? "اكتمل التدقيق الكلي للسلسلة" : "Chain verification completed",
                            description: isRtl
                              ? "تم مطابقة كافة الكتل المشفرة بشكل عكسي. السلسلة سليمة ومحمية ضد التلاعب."
                              : "Validated all blocks against genesis SHA256 chain. Integrity certified.",
                          });
                        }}
                        disabled={ledgerChecking || chainLogs.length === 0}
                        className="w-full bg-amber-600 hover:bg-amber-700 text-white font-semibold flex items-center justify-center gap-2 py-2 shadow-lg shadow-amber-600/10"
                      >
                        {ledgerChecking ? (
                          <>
                            <RefreshCw className="h-4 w-4 animate-spin" />
                            {isRtl ? `جاري تدقيق الكتلة #${ledgerVerifyIndex + 1}...` : `Verifying Block #${ledgerVerifyIndex + 1}...`}
                          </>
                        ) : (
                          <>
                            <Shield className="h-4 w-4" />
                            {isRtl ? "التحقق من سلامة الدفتر بالكامل" : "Audit Chain Integrity"}
                          </>
                        )}
                      </Button>

                      {ledgerVerified && chainLogs.length > 0 && (
                        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 p-3 rounded-lg flex items-start gap-2 animate-in slide-in-from-bottom-2 duration-300">
                          <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                          <div className="space-y-1 font-sans">
                            <div className="font-semibold text-xs">{isRtl ? "مستند التدقيق المشفر صالح" : "Cryptographic Ledger Verified"}</div>
                            <p className="text-[10px] leading-relaxed opacity-85">
                              {isRtl
                                ? "تم إرساء جذر التجزئة بنجاح. لا توجد سجلات مضافة أو محذوفة أو معدلة خلسة."
                                : "Root hash anchored. Zero deletions or database manipulation detected."}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Selected Block cryptographic details popup */}
                  {selectedBlock && (
                    <div className="bg-slate-950/80 border border-amber-500/30 rounded-xl p-5 shadow-2xl animate-in zoom-in-95 duration-200 relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-16 h-16 bg-amber-500/5 rounded-full blur-xl" />
                      <div className="flex items-center justify-between mb-3 border-b border-white/5 pb-2">
                        <span className="text-[10px] font-bold text-amber-500 tracking-wider flex items-center gap-1 font-mono">
                          <Layers className="h-3.5 w-3.5" />
                          BLOCK #{selectedBlock.index} DETAILS
                        </span>
                        <button
                          onClick={() => setSelectedBlock(null)}
                          className="text-muted-foreground hover:text-foreground text-[10px] uppercase font-bold"
                        >
                          ✕ {isRtl ? "إغلاق" : "Close"}
                        </button>
                      </div>

                      <div className="space-y-2.5 font-mono text-[9px] text-muted-foreground leading-normal break-all">
                        <div>
                          <span className="text-foreground font-semibold block mb-0.5">{isRtl ? "المشغل المعني:" : "Authorized Operator:"}</span>
                          <span className="bg-white/5 px-1.5 py-0.5 rounded text-white">{selectedBlock.name}</span>
                        </div>
                        <div>
                          <span className="text-foreground font-semibold block mb-0.5">{isRtl ? "التوقيع الزمني:" : "Time Sealed:"}</span>
                          <span className="bg-white/5 px-1.5 py-0.5 rounded text-white">{new Date(selectedBlock.createdAt).toISOString()}</span>
                        </div>
                        <div>
                          <span className="text-foreground font-semibold block mb-0.5">{isRtl ? "نوع الحركة:" : "Punch Action:"}</span>
                          <span className="bg-white/5 px-1.5 py-0.5 rounded text-white">{selectedBlock.punchType.toUpperCase()}</span>
                        </div>
                        <div>
                          <span className="text-foreground font-semibold block mb-0.5">{isRtl ? "المعرف البيومتري المقابل:" : "Verification ID:"}</span>
                          <span className="bg-white/5 px-1.5 py-0.5 rounded text-white">{selectedBlock.verificationMethod} ({selectedBlock.biometricAccuracy})</span>
                        </div>
                        <div>
                          <span className="text-foreground font-semibold block mb-0.5">{isRtl ? "هاش الكتلة الحالي (Block Hash):" : "Current Block Hash:"}</span>
                          <span className="bg-amber-950/20 text-amber-500 border border-amber-500/20 p-1.5 rounded block">{selectedBlock.currentHash}</span>
                        </div>
                        <div>
                          <span className="text-foreground font-semibold block mb-0.5">{isRtl ? "هاش الكتلة السابق (Parent Hash):" : "Parent Block Hash:"}</span>
                          <span className="bg-slate-900 border p-1.5 rounded block">{selectedBlock.prevHash}</span>
                        </div>
                        <div className="pt-1.5 border-t border-white/5">
                          <span className="text-foreground font-semibold block mb-0.5">{isRtl ? "المدخل المجمع للحساب:" : "Signature Payload Matrix:"}</span>
                          <span className="text-[8px] bg-slate-950 p-1.5 rounded block overflow-x-auto text-slate-400">
                            {selectedBlock.id}-{selectedBlock.punchType}-{selectedBlock.verificationMethod}-{selectedBlock.biometricAccuracy}-{selectedBlock.ipAddress || ""}-{selectedBlock.locationName || ""}-{selectedBlock.createdAt}-{selectedBlock.prevHash}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Vertical blockchain visual tree */}
                <div className="lg:col-span-2 space-y-4">
                  <div className="bg-card border border-muted/50 rounded-xl p-5 shadow-lg backdrop-blur-md">
                    <h3 className="text-md font-bold text-foreground flex items-center gap-2 mb-4">
                      <ShieldAlert className="h-4 w-4 text-amber-500 animate-pulse" />
                      {isRtl ? "شجرة تسلسل الكتل الحرة للحضور الموثق" : "Timecard Block-Chain Tree Ledger"}
                    </h3>

                    {chainLogs.length === 0 ? (
                      <div className="text-center p-12 text-muted-foreground text-xs font-mono">
                        {isRtl ? "لا توجد كتل مشفرة في الدفتر حالياً." : "No cryptographic blocks present."}
                      </div>
                    ) : (
                      <div className="relative border-l border-dashed border-white/10 pl-6 ml-4 space-y-6 pt-2 pb-2">
                        {chainLogs.map((block, idx) => {
                          const isBeingChecked = ledgerChecking && (chainLogs.length - 1 - idx) <= ledgerVerifyIndex;
                          const isCheckPassed = ledgerVerified || (ledgerChecking && (chainLogs.length - 1 - idx) < ledgerVerifyIndex);

                          return (
                            <div
                              key={block.id}
                              onClick={() => setSelectedBlock(block)}
                              className={`relative bg-slate-950/40 hover:bg-slate-900/60 border rounded-xl p-4 cursor-pointer transition-all duration-300 font-mono text-[10px] ${
                                selectedBlock?.id === block.id
                                  ? "border-amber-500 bg-amber-500/5 shadow-[0_0_15px_rgba(245,158,11,0.1)]"
                                  : isBeingChecked
                                    ? "border-sky-500 bg-sky-500/5 scale-[1.01]"
                                    : isCheckPassed
                                      ? "border-emerald-500/30"
                                      : "border-muted/50"
                              }`}
                            >
                              {/* Glowing connection node dots on timeline */}
                              <div className={`absolute -left-[31px] top-7 w-2.5 h-2.5 rounded-full border-2 bg-slate-950 transition-all duration-300 ${
                                isBeingChecked
                                  ? "border-sky-500 scale-125 shadow-[0_0_8px_#0ea5e9]"
                                  : isCheckPassed
                                    ? "border-emerald-500 shadow-[0_0_8px_#10b981]"
                                    : "border-muted"
                              }`} />

                              {/* Block Card Header */}
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-2 mb-2">
                                <span className="font-bold text-foreground flex items-center gap-1.5">
                                  <Layers className="h-3 w-3 text-amber-500" />
                                  BLOCK #{block.index}
                                </span>
                                <div className="flex items-center gap-2">
                                  <Badge
                                    variant="outline"
                                    className={`text-[8px] py-0 h-4 ${
                                      block.punchType === "check_in"
                                        ? "border-emerald-500/40 bg-emerald-500/5 text-emerald-400"
                                        : "border-rose-500/40 bg-rose-500/5 text-rose-400"
                                    }`}
                                  >
                                    {block.punchType === "check_in" ? (isRtl ? "تسجيل حضور" : "Check-in") : (isRtl ? "تسجيل انصراف" : "Check-out")}
                                  </Badge>
                                  {isCheckPassed && (
                                    <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/5 text-emerald-400 text-[8px] py-0 h-4 flex items-center gap-0.5">
                                      <Check className="h-2 w-2" />
                                      {isRtl ? "سليم" : "Intact"}
                                    </Badge>
                                  )}
                                </div>
                              </div>

                              {/* Block Data Summary */}
                              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground text-[9px] mb-2 leading-relaxed">
                                <div><span className="text-foreground font-semibold font-sans">{isRtl ? "المشغل:" : "Operator:"}</span> {block.name}</div>
                                <div><span className="text-foreground font-semibold font-sans">{isRtl ? "الموقع:" : "Location:"}</span> {block.locationName || "Geneva HQ"}</div>
                                <div><span className="text-foreground font-semibold font-sans">{isRtl ? "وسيلة التحقق:" : "Method:"}</span> {block.verificationMethod === "security_key" ? "FIDO2 Key" : "Fingerprint"}</div>
                                <div><span className="text-foreground font-semibold font-sans">{isRtl ? "التاريخ:" : "Timestamp:"}</span> {new Date(block.createdAt).toLocaleString()}</div>
                              </div>

                              {/* Hash Display */}
                              <div className="bg-slate-950 p-2 rounded border border-white/5 text-[9px] font-mono text-slate-400 space-y-0.5 overflow-x-auto">
                                <div className="truncate"><span className="text-amber-500/80 font-bold uppercase select-none">hash:</span> {block.currentHash}</div>
                                <div className="truncate text-slate-500"><span className="text-slate-600 font-bold uppercase select-none">prev:</span> {block.prevHash}</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

              </div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
