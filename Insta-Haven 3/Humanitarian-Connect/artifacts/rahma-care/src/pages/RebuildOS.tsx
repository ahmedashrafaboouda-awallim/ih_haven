import React, { useEffect, useState, useRef } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Reveal } from "@/components/ui/reveal";
import { MapContainer, TileLayer, Circle, Tooltip as LeafletTooltip } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  AlertCircle,
  Filter,
  Info,
  LogIn,
  Search,
  Sparkles,
  Truck,
  Hammer,
  HardHat,
  ShieldCheck,
  Flame,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Building2,
  X,
  Phone,
  Calendar,
  Layers,
  MapPin
} from "lucide-react";

// Setup Leaflet icon fallback
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const GOVERNORATES = [
  { value: "North Gaza", labelKey: "gov.north_gaza", coords: [31.53, 34.48] },
  { value: "Gaza City", labelKey: "gov.gaza_city", coords: [31.51, 34.45] },
  { value: "Central Gaza", labelKey: "gov.central_gaza", coords: [31.42, 34.38] },
  { value: "Khan Yunis", labelKey: "gov.khan_yunis", coords: [31.35, 34.30] },
  { value: "Rafah", labelKey: "gov.rafah", coords: [31.28, 34.25] },
];

const buildingTypesMeta: Record<string, { ar: string; en: string }> = {
  family_home: { ar: "منزل عائلة مستقل", en: "Family Home" },
  residential_apartment: { ar: "شقة سكنية في عمارة", en: "Residential Apartment" },
  commercial: { ar: "مبنى تجاري", en: "Commercial Building" },
  public_facility: { ar: "منشأة عامة (مدرسة/مستشفى)", en: "Public Facility" },
  infrastructure: { ar: "منشأة بنية تحتية (مياه/كهرباء)", en: "Infrastructure Facility" },
};

const damageTypesMeta: Record<string, { ar: string; en: string }> = {
  structural: { ar: "أضرار هيكلية وأساسات", en: "Structural / Foundation" },
  roof_walls: { ar: "انهيار سقف أو جدران", en: "Roof / Walls Collapse" },
  windows_doors: { ar: "تضرر النوافذ والأبواب فقط", en: "Windows & Doors Only" },
  water_sanitation: { ar: "تضرر شبكة المياه والصرف الصحي", en: "Water & Sanitation" },
  electricity: { ar: "تضرر الشبكة الكهربائية", en: "Electrical System" },
  total_destruction: { ar: "دمار كامل للمبنى", en: "Total Destruction" },
};

const statusMeta: Record<string, { labelAr: string; labelEn: string; bgClass: string; dotClass: string; color: string }> = {
  pending: {
    labelAr: "قيد المراجعة",
    labelEn: "Pending Review",
    bgClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-300 dark:border-amber-900/50",
    dotClass: "bg-amber-500",
    color: "#d97706",
  },
  approved: {
    labelAr: "تمت الموافقة",
    labelEn: "Approved",
    bgClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20 dark:text-blue-300 dark:border-blue-900/50",
    dotClass: "bg-blue-500",
    color: "#2563eb",
  },
  in_progress: {
    labelAr: "قيد العمل",
    labelEn: "In Progress",
    bgClass: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/20 dark:text-orange-300 dark:border-orange-900/50",
    dotClass: "bg-orange-500",
    color: "#ea580c",
  },
  completed: {
    labelAr: "مكتمل / رمم",
    labelEn: "Reconstructed",
    bgClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-300 dark:border-emerald-900/50",
    dotClass: "bg-emerald-500",
    color: "#059669",
  },
  blocked: {
    labelAr: "معطل / معلق",
    labelEn: "Blocked",
    bgClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/20 dark:text-rose-300 dark:border-rose-900/50",
    dotClass: "bg-rose-500",
    color: "#e11d48",
  },
};

const severityColors: Record<string, string> = {
  minor: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-300 dark:border-emerald-900/50",
  moderate: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-300 dark:border-amber-900/50",
  severe: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/20 dark:text-orange-300 dark:border-orange-900/50",
  catastrophic: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/20 dark:text-rose-300 dark:border-rose-900/50",
};

const riskColors: Record<string, string> = {
  low: "text-emerald-600 dark:text-emerald-400",
  medium: "text-amber-600 dark:text-amber-400",
  high: "text-rose-600 dark:text-rose-400",
};

interface RebuildRequest {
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
  imageUrl: string | null;
  familySize: number;
  urgencyLevel: string;
  priorityScore: number;
  priorityReasons: string; // JSON array string
  status: string;
  assignedOrgId: string | null;
  aiAnalysis: {
    severity: "minor" | "moderate" | "severe" | "catastrophic";
    safetyRisk: "low" | "medium" | "high";
    recommendedMaterials: string[];
    reasoning: string;
    vulnerabilityScore?: number;
    vulnerabilityFactors?: {
      ageOver60?: number;
      childrenUnder5?: number;
      chronicConditions?: boolean;
      lossOfIncome?: boolean;
      [key: string]: unknown;
    };
  } | null;
  completionDate: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Delivery {
  id: string;
  donorName: string;
  organizationId: string;
  governorate: string;
  area: string;
  block: string;
  materialCategory: string;
  quantity: number;
  unit: string;
  deliveryDate: string;
  status: string;
  rebuildRequestId: string | null;
  notes: string | null;
}

interface Stats {
  totalRequests: number;
  completedRequests: number;
  activeRequests: number;
  blockedRequests: number;
  totalDeliveries: number;
}

interface Organization {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
}

// TEMP_SEED — display when live API returns no data (labeled as demo)
const SEED_REQUESTS: RebuildRequest[] = [
  {
    id: "seed-001",
    caseId: "RB-2024-0041",
    requesterName: "محمد أبو عمر",
    requesterPhone: "+970591234501",
    governorate: "North Gaza",
    area: "جباليا",
    block: "حي الفالوجة",
    buildingType: "family_home",
    damageType: "structural",
    damageDescription:
      "منزل عائلي مستقل من طابقين تعرّض لقصف مباشر أدّى إلى انهيار الجدران الحاملة والأساسات. الأسرة مؤلفة من 6 أفراد بينهم طفلان وجد مسنّ. المنزل غير صالح للسكن بشكل كامل.",
    imageUrl: null,
    familySize: 6,
    urgencyLevel: "critical",
    priorityScore: 88,
    priorityReasons: JSON.stringify(["elderly", "children_under_5", "no_alternative_shelter"]),
    status: "approved",
    assignedOrgId: null,
    aiAnalysis: {
      severity: "catastrophic",
      safetyRisk: "high",
      recommendedMaterials: ["steel_bars", "concrete", "hollow_blocks", "roofing_sheets"],
      reasoning: "Structural collapse of load-bearing walls and foundation detected. Immediate rebuild required to prevent further deterioration.",
      vulnerabilityScore: 88,
      vulnerabilityFactors: { ageOver60: 1, childrenUnder5: 2, lossOfIncome: true },
    },
    completionDate: null,
    createdAt: "2024-11-03T08:15:00.000Z",
    updatedAt: "2024-11-05T12:00:00.000Z",
  },
  {
    id: "seed-002",
    caseId: "RB-2024-0078",
    requesterName: "مدير مدرسة بيت لاهيا الإعدادية",
    requesterPhone: "+970592345602",
    governorate: "North Gaza",
    area: "بيت لاهيا",
    block: null,
    buildingType: "public_facility",
    damageType: "roof_walls",
    damageDescription:
      "انهيار كامل للسقف في ثلاثة فصول دراسية وتشقق حاد في الجدران الخارجية نتيجة موجة ضغط من قصف مجاور. المدرسة تأوي 120 نازحًا حالياً إضافةً إلى طلابها.",
    imageUrl: null,
    familySize: 0,
    urgencyLevel: "high",
    priorityScore: 79,
    priorityReasons: JSON.stringify(["public_facility", "displaced_shelter", "children_education"]),
    status: "pending",
    assignedOrgId: null,
    aiAnalysis: {
      severity: "severe",
      safetyRisk: "high",
      recommendedMaterials: ["roofing_sheets", "timber_beams", "cement", "wall_plaster"],
      reasoning: "Roof collapse across multiple classrooms. Dual use as displacement shelter elevates urgency significantly.",
      vulnerabilityScore: 79,
    },
    completionDate: null,
    createdAt: "2024-11-07T10:30:00.000Z",
    updatedAt: "2024-11-07T10:30:00.000Z",
  },
  {
    id: "seed-003",
    caseId: "RB-2024-0115",
    requesterName: "لجنة سكان عمارة النور",
    requesterPhone: "+970593456703",
    governorate: "Gaza City",
    area: "الرمال",
    block: "شارع عمر المختار",
    buildingType: "residential_apartment",
    damageType: "structural",
    damageDescription:
      "عمارة سكنية من 7 طوابق تضررت 3 طوابق منها (من الثالث إلى الخامس) بشكل جسيم جراء انفجار مجاور. تشققات عميقة في الأعمدة والجسور الإنشائية. 12 شقة متضررة.",
    imageUrl: null,
    familySize: 24,
    urgencyLevel: "high",
    priorityScore: 72,
    priorityReasons: JSON.stringify(["multiple_families", "structural_columns", "urban_density"]),
    status: "approved",
    assignedOrgId: null,
    aiAnalysis: {
      severity: "severe",
      safetyRisk: "high",
      recommendedMaterials: ["steel_bars", "concrete", "column_repair_kit", "scaffolding"],
      reasoning: "Deep cracks in structural columns on 3 floors. Building is at risk of progressive collapse without urgent intervention.",
      vulnerabilityScore: 72,
    },
    completionDate: null,
    createdAt: "2024-11-10T14:00:00.000Z",
    updatedAt: "2024-11-12T09:00:00.000Z",
  },
  {
    id: "seed-004",
    caseId: "RB-2024-0203",
    requesterName: "بلدية خان يونس — قسم المياه",
    requesterPhone: "+970594567804",
    governorate: "Khan Yunis",
    area: "خان يونس المدينة",
    block: null,
    buildingType: "infrastructure",
    damageType: "water_sanitation",
    damageDescription:
      "تضرر محطة ضخ المياه الرئيسية في المدينة. تدمير مولد الطاقة الاحتياطي وتلف أنابيب رئيسية بقطر 300 مم. يؤثر ذلك على إمداد المياه لأكثر من 40,000 شخص.",
    imageUrl: null,
    familySize: 0,
    urgencyLevel: "critical",
    priorityScore: 95,
    priorityReasons: JSON.stringify(["water_supply", "mass_population_impact", "sanitation_risk"]),
    status: "pending",
    assignedOrgId: null,
    aiAnalysis: {
      severity: "catastrophic",
      safetyRisk: "high",
      recommendedMaterials: ["water_pipes_300mm", "generator", "pump_unit", "control_valves"],
      reasoning: "Critical water infrastructure serving 40,000+ residents. Immediate repair essential to prevent waterborne disease outbreak.",
      vulnerabilityScore: 95,
    },
    completionDate: null,
    createdAt: "2024-11-14T06:00:00.000Z",
    updatedAt: "2024-11-14T06:00:00.000Z",
  },
  {
    id: "seed-005",
    caseId: "RB-2024-0267",
    requesterName: "فاطمة الزهراء النجار",
    requesterPhone: "+970595678905",
    governorate: "Rafah",
    area: "تل السلطان",
    block: "حي البرازيل",
    buildingType: "family_home",
    damageType: "total_destruction",
    damageDescription:
      "دمار شامل وكامل للمنزل من الأساس حتى السقف. الأسرة المؤلفة من أم وأربعة أطفال فقدوا كل مقتنياتهم. يقيمون حالياً في خيمة داخل مخيم مؤقت.",
    imageUrl: null,
    familySize: 5,
    urgencyLevel: "critical",
    priorityScore: 91,
    priorityReasons: JSON.stringify(["total_destruction", "female_headed", "children_under_5", "no_shelter"]),
    status: "pending",
    assignedOrgId: null,
    aiAnalysis: {
      severity: "catastrophic",
      safetyRisk: "high",
      recommendedMaterials: ["prefab_unit", "hollow_blocks", "roofing_sheets", "doors_windows", "plumbing_kit"],
      reasoning: "Total destruction with female-headed household and young children living in temporary tent. Highest vulnerability score.",
      vulnerabilityScore: 91,
      vulnerabilityFactors: { childrenUnder5: 2, lossOfIncome: true },
    },
    completionDate: null,
    createdAt: "2024-11-18T09:45:00.000Z",
    updatedAt: "2024-11-18T09:45:00.000Z",
  },
];

export default function RebuildOS() {
  const { t, isRtl } = useLanguage();
  const [requests, setRequests] = useState<RebuildRequest[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [allOrgs, setAllOrgs] = useState<Organization[]>([]);
  const [myOrgs, setMyOrgs] = useState<Organization[]>([]);
  const [me, setMe] = useState<{ id: string; role: string } | null>(null);
  const [isAuthed, setIsAuthed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSeedData, setIsSeedData] = useState(false);

  // Filters
  const [filterGov, setFilterGov] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterBuildingType, setFilterBuildingType] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Case details modal
  const [selectedCase, setSelectedCase] = useState<RebuildRequest | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [isUpdatingCase, setIsUpdatingCase] = useState(false);

  // Assignment & status input values
  const [newStatus, setNewStatus] = useState("");
  const [newOrgId, setNewOrgId] = useState("");

  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const fetchStats = async () => {
    try {
      const res = await fetch("/api/rebuild/stats");
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error("Failed to load rebuild stats", err);
    }
  };

  const fetchRequests = async () => {
    try {
      const res = await fetch("/api/rebuild/requests");
      if (res.ok) {
        const data: RebuildRequest[] = await res.json();
        // TEMP_SEED — fall back to demo data when API returns empty array
        if (data && data.length > 0) {
          setRequests(data);
          setIsSeedData(false);
        } else {
          setRequests(SEED_REQUESTS);
          setIsSeedData(true);
        }
      } else {
        // TEMP_SEED — API unavailable, show demo data
        setRequests(SEED_REQUESTS);
        setIsSeedData(true);
      }
    } catch (err) {
      console.error("Failed to load rebuild requests", err);
      // TEMP_SEED — network error, show demo data
      setRequests(SEED_REQUESTS);
      setIsSeedData(true);
    }
  };

  const fetchDeliveries = async () => {
    try {
      const res = await fetch("/api/rebuild/deliveries");
      if (res.ok) {
        const data = await res.json();
        setDeliveries(data);
      }
    } catch (err) {
      console.error("Failed to load deliveries", err);
    }
  };

  const fetchOrgs = async () => {
    try {
      const res = await fetch("/api/orgs?limit=100");
      if (res.ok) {
        const data = await res.json();
        setAllOrgs(data.organizations || []);
      }
    } catch (err) {
      console.error("Failed to load organizations", err);
    }
  };

  const checkAuth = async () => {
    const token = localStorage.getItem("rahma_token");
    if (!token) {
      setIsAuthed(false);
      return;
    }

    try {
      // Get me details
      const meRes = await fetch("/api/auth/me", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (meRes.ok) {
        const meData = await meRes.json();
        setMe(meData);
        setIsAuthed(true);
      }

      // Get organizations user belongs to
      const orgsRes = await fetch("/api/orgs/mine", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (orgsRes.ok) {
        const orgsData = await orgsRes.json();
        const extracted = (orgsData.memberships || []).map((m: any) => ({
          id: m.organization.id,
          nameAr: m.organization.nameAr,
          nameEn: m.organization.nameEn,
          slug: m.organization.slug,
        }));
        setMyOrgs(extracted);
      }
    } catch (err) {
      setIsAuthed(false);
    }
  };

  useEffect(() => {
    const loadAll = async () => {
      setIsLoading(true);
      await Promise.all([fetchStats(), fetchRequests(), fetchDeliveries(), fetchOrgs(), checkAuth()]);
      setIsLoading(false);
    };
    loadAll();
  }, [isRtl]);

  // Setup dialog light dismiss fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const handleOutsideClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isDialogContent = (
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width
        );
        if (isDialogContent) return;
        dialog.close();
        setSelectedCase(null);
      };
      dialog.addEventListener("click", handleOutsideClick);
      return () => {
        dialog.removeEventListener("click", handleOutsideClick);
      };
    }
    return undefined;
  }, []);

  const openDetails = (req: RebuildRequest) => {
    setSelectedCase(req);
    setNewStatus(req.status);
    setNewOrgId(req.assignedOrgId || "none");
    setActionError("");
    setActionSuccess("");
    dialogRef.current?.showModal();
  };

  const closeDetails = () => {
    dialogRef.current?.close();
    setSelectedCase(null);
  };

  const handleUpdateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;

    setActionError("");
    setActionSuccess("");
    setIsUpdatingCase(true);

    const token = localStorage.getItem("rahma_token");
    if (!token) {
      setActionError(isRtl ? "يجب تسجيل الدخول أولاً" : "Authentication required.");
      setIsUpdatingCase(false);
      return;
    }

    try {
      const payload: Record<string, any> = {
        status: newStatus
      };

      if (newOrgId === "none") {
        payload.assignedOrgId = null;
      } else {
        payload.assignedOrgId = newOrgId;
      }

      const res = await fetch(`/api/rebuild/requests/${selectedCase.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(isRtl ? errData.message || "فشلت العملية" : errData.message || "Failed to update case.");
      }

      const updated = await res.json();
      
      // Update local state
      setRequests(prev => prev.map(r => r.id === updated.id ? updated : r));
      setSelectedCase(updated);
      setActionSuccess(isRtl ? "تم تحديث الملف بنجاح" : "Case updated successfully.");
      await fetchStats();
    } catch (err: any) {
      setActionError(err.message || t("common.error"));
    } finally {
      setIsUpdatingCase(false);
    }
  };

  // Deterministic coordinate seeding to avoid jumpy markers
  const getDeterministicCoordinates = (govName: string, id: string): [number, number] => {
    const gov = GOVERNORATES.find(g => g.value === govName);
    if (gov) {
      let hash = 0;
      for (let i = 0; i < id.length; i++) {
        hash = id.charCodeAt(i) + ((hash << 5) - hash);
      }
      const latOffset = ((Math.abs(hash) % 100) / 100 - 0.5) * 0.035;
      const lngOffset = (((Math.abs(hash) >> 8) % 100) / 100 - 0.5) * 0.035;
      return [gov.coords[0] + latOffset, gov.coords[1] + lngOffset];
    }
    return [31.42, 34.38];
  };

  // Filter requests
  const filteredRequests = requests.filter(r => {
    const matchesGov = filterGov === "all" || r.governorate === filterGov;
    const matchesStatus = filterStatus === "all" || r.status === filterStatus;
    const matchesType = filterBuildingType === "all" || r.buildingType === filterBuildingType;
    const matchesSearch = searchQuery.trim() === "" ||
      r.caseId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.requesterName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.area.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.block && r.block.toLowerCase().includes(searchQuery.toLowerCase()));
    
    return matchesGov && matchesStatus && matchesType && matchesSearch;
  });

  // Check if current user is allowed to edit this case
  const canEditCase = () => {
    if (!me) return false;
    if (me.role === "super_admin") return true;

    // Check if user belongs to the assigned org
    if (selectedCase && selectedCase.assignedOrgId) {
      return myOrgs.some(o => o.id === selectedCase.assignedOrgId);
    }
    
    // If not assigned yet, any partner user can assign it to their own organization
    if (selectedCase && !selectedCase.assignedOrgId) {
      return myOrgs.length > 0;
    }

    return false;
  };

  const isSuperAdmin = me?.role === "super_admin";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Leaflet RTL Map Zoom/Attribution Overrides */}
      <style>{`
        [dir="rtl"] .leaflet-left {
          right: 10px !important;
          left: auto !important;
        }
        [dir="rtl"] .leaflet-right {
          left: 10px !important;
          right: auto !important;
        }
        [dir="rtl"] .leaflet-control-zoom {
          margin-right: 10px !important;
          margin-left: 0 !important;
        }
        [dir="rtl"] .leaflet-control-attribution {
          margin-left: 10px !important;
          margin-right: 0 !important;
        }
      `}</style>
      <Navbar />
      
      <main id="main-content" className="flex-1 container mx-auto max-w-7xl px-4 py-8">
        
        {/* Page Header */}
        <Reveal className="page-hero">
          <div className="page-hero-content">
            <div className="page-hero-icon-container">
              <Hammer className="page-hero-icon" />
            </div>
            <div>
              <span className="eyebrow text-primary mb-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                {isRtl ? "غرفة عمليات الإعمار" : "Reconstruction Operations"}
              </span>
              <h1 className="page-hero-title font-display">{t("rebuild.title")}</h1>
              <p className="page-hero-subtitle">{t("rebuild.subtitle")}</p>
              <p className="text-sm text-muted-foreground mt-1.5 max-w-2xl leading-relaxed">
                {isRtl
                  ? "لوحة تنسيق ذكية تربط بلاغات الأضرار بالشركاء المنفذين حسب الأولوية والهشاشة — للجهات الحكومية والمنظمات المنفذة."
                  : "A coordination dashboard that matches damage reports to executing partners by priority and vulnerability — for government bodies and implementing organizations."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button asChild className="shadow-sm">
              <Link href="/rebuild/permit">
                <Flame className="h-4 w-4 me-1.5" />
                {t("rebuild.request.submit")}
              </Link>
            </Button>
            <Button asChild variant="outline" className="shadow-sm">
              <Link href="/rebuild/tracker">
                <Truck className="h-4 w-4 me-1.5" />
                {t("rebuild.tracker.title")}
              </Link>
            </Button>
          </div>
        </Reveal>

        {/* Stats Grid */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
            <div className="stat-card stat-card-glass">
              <div className="stat-card-content">
                <div className="stat-card-icon-container">
                  <Layers className="stat-card-icon" />
                </div>
                <div>
                  <span className="stat-card-label">{t("rebuild.stats.total")}</span>
                  <span className="stat-card-value">{stats.totalRequests}</span>
                </div>
              </div>
            </div>
            
            <div className="stat-card stat-card-glass">
              <div className="stat-card-content">
                <div className="stat-card-icon-container bg-emerald-500/10 text-emerald-500">
                  <CheckCircle2 className="stat-card-icon" />
                </div>
                <div>
                  <span className="stat-card-label">{t("rebuild.stats.completed")}</span>
                  <span className="stat-card-value text-emerald-600 dark:text-emerald-400">{stats.completedRequests}</span>
                </div>
              </div>
            </div>

            <div className="stat-card stat-card-glass">
              <div className="stat-card-content">
                <div className="stat-card-icon-container bg-orange-500/10 text-orange-500">
                  <HardHat className="stat-card-icon" />
                </div>
                <div>
                  <span className="stat-card-label">{t("rebuild.stats.active")}</span>
                  <span className="stat-card-value text-orange-600 dark:text-orange-400">{stats.activeRequests}</span>
                </div>
              </div>
            </div>

            <div className="stat-card stat-card-glass">
              <div className="stat-card-content">
                <div className="stat-card-icon-container bg-rose-500/10 text-rose-500">
                  <AlertTriangle className="stat-card-icon" />
                </div>
                <div>
                  <span className="stat-card-label">{t("rebuild.stats.blocked")}</span>
                  <span className="stat-card-value text-rose-600 dark:text-rose-400">{stats.blockedRequests}</span>
                </div>
              </div>
            </div>

            <div className="stat-card stat-card-glass col-span-2 md:col-span-1">
              <div className="stat-card-content">
                <div className="stat-card-icon-container bg-blue-500/10 text-blue-500">
                  <Truck className="stat-card-icon" />
                </div>
                <div>
                  <span className="stat-card-label">{t("rebuild.stats.deliveries")}</span>
                  <span className="stat-card-value text-blue-600 dark:text-blue-400">{stats.totalDeliveries}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="bg-card border rounded-xl p-4 mb-6 flex flex-col md:flex-row gap-4 items-center justify-between shadow-sm">
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground shrink-0">
              <Filter className="h-4 w-4" />
              <span>{isRtl ? "تصفية:" : "Filters:"}</span>
            </div>

            <Select value={filterGov} onValueChange={setFilterGov}>
              <SelectTrigger aria-label={isRtl ? "تصفية حسب المحافظة" : "Filter by governorate"} className="w-[150px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل المحافظات" : "All Governorates"}</SelectItem>
                {GOVERNORATES.map(g => (
                  <SelectItem key={g.value} value={g.value}>{t(g.labelKey)}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger aria-label={isRtl ? "تصفية حسب الحالة" : "Filter by status"} className="w-[150px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل الحالات" : "All Statuses"}</SelectItem>
                {Object.keys(statusMeta).map(key => (
                  <SelectItem key={key} value={key}>{isRtl ? statusMeta[key].labelAr : statusMeta[key].labelEn}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterBuildingType} onValueChange={setFilterBuildingType}>
              <SelectTrigger aria-label={isRtl ? "تصفية حسب نوع المبنى" : "Filter by building type"} className="w-[180px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل أنواع المباني" : "All Building Types"}</SelectItem>
                {Object.keys(buildingTypesMeta).map(key => (
                  <SelectItem key={key} value={key}>{isRtl ? buildingTypesMeta[key].ar : buildingTypesMeta[key].en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative w-full md:max-w-xs">
            <Search className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-muted-foreground" />
            <Input
              aria-label={isRtl ? "ابحث عن مستفيد، حي، رمز..." : "Search requester, camp, code..."}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="ps-9 h-9 focus-visible:ring-primary/20 focus-visible:border-primary"
              placeholder={isRtl ? "ابحث عن مستفيد، حي، رمز..." : "Search requester, camp, code..."}
            />
          </div>
        </div>

        {/* Map & List Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          
          {/* Recovery Map (Left/Top) */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-card rounded-2xl border shadow-sm p-4 overflow-hidden h-[50vh] relative z-10">
              <h2 className="text-sm font-semibold font-display text-foreground mb-3 flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-primary" />
                {t("rebuild.map.title")}
              </h2>
              <MapContainer center={[31.42, 34.38]} zoom={10} scrollWheelZoom={false} className="h-[calc(100%-2rem)] w-full rounded-xl">
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                 {filteredRequests.map(r => {
                  const pos = getDeterministicCoordinates(r.governorate, r.id);
                  const meta = statusMeta[r.status] || statusMeta.pending;
                  
                  // Heat-map prioritization: higher priority scores yield larger, more prominent circle markers
                  const radius = r.priorityScore >= 75 ? 950 : r.priorityScore >= 50 ? 700 : 450;
                  const heatColor = r.priorityScore >= 75 ? "#ef4444" : r.priorityScore >= 50 ? "#f97316" : meta.color;
                  
                  return (
                    <Circle
                      key={r.id}
                      center={pos}
                      pathOptions={{ color: heatColor, fillColor: heatColor, fillOpacity: 0.65 }}
                      radius={radius}
                      eventHandlers={{
                        click: () => openDetails(r)
                      }}
                    >
                      <LeafletTooltip>
                        <div className="text-xs p-1 space-y-1">
                          <p className="font-bold text-foreground">{r.caseId}</p>
                          <p className="font-medium text-primary">{r.requesterName}</p>
                          <p className="text-muted-foreground">{r.governorate} - {r.area}</p>
                          <p className="font-bold font-mono text-xs">{isRtl ? "أولوية هويتي الذكية:" : "VulneraMind Priority:"} {r.priorityScore}/100</p>
                        </div>
                      </LeafletTooltip>
                    </Circle>
                  );
                })}
              </MapContainer>
            </div>

            {!isAuthed && (
              <div className="p-4 bg-muted/40 border border-dashed rounded-xl flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <LogIn className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-xs">
                    <p className="font-semibold text-foreground">{isRtl ? "دخول الشركاء للتحديث" : "Partner coordination login"}</p>
                    <p className="text-muted-foreground mt-0.5">{isRtl ? "سجل دخولك لتعديل حالة الحالات وتكليف منظمتك بالأحياء." : "Log in to update repair statuses and assign cases."}</p>
                  </div>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/login">{t("nav.login")}</Link>
                </Button>
              </div>
            )}
          </div>

          {/* Priority Rebuild Queue (Right/Bottom) */}
          <div className="lg:col-span-3 space-y-4">
            <div className="bg-card border rounded-2xl shadow-sm p-4 relative">
              <h2 className="text-sm font-semibold font-display text-foreground mb-4 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-primary" />
                {t("rebuild.queue.title")}
              </h2>

              {/* TEMP_SEED demo banner */}
              {isSeedData && (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-300">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isRtl
                      ? "بيانات تجريبية — يتم عرض حالات نموذجية لأغراض العرض التوضيحي فقط."
                      : "Demo data — sample cases are shown for demonstration purposes only."}
                  </span>
                </div>
              )}

              {isLoading ? (
                <div className="flex flex-col items-center justify-center p-12 space-y-4">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                  <p className="text-sm text-muted-foreground animate-pulse">{t("common.loading")}</p>
                </div>
              ) : filteredRequests.length === 0 ? (
                <div className="rc-empty-container">
                  <div className="rc-empty-icon-container">
                    <Info className="rc-empty-icon" />
                  </div>
                  <h3 className="rc-empty-title">{t("rebuild.queue.no_data")}</h3>
                  <p className="rc-empty-description">{isRtl ? "لم يتم العثور على أي بلاغات تطابق التصفية." : "No recovery reports match current filters."}</p>
                </div>
              ) : (
                <div className="overflow-x-auto scrollbar-thin">
                  <table className="w-full text-start border-collapse text-xs select-none">
                    <thead className="data-table-header">
                      <tr className="border-b text-muted-foreground font-medium">
                        <th className="p-3 text-start font-bold text-[10px] uppercase tracking-wider">{isRtl ? "رمز الحالة" : "Case ID"}</th>
                        <th className="p-3 text-start font-bold text-[10px] uppercase tracking-wider">{isRtl ? "الموقع" : "Location"}</th>
                        <th className="p-3 text-start font-bold text-[10px] uppercase tracking-wider">{isRtl ? "المبنى والضرر" : "Building & Damage"}</th>
                        <th className="p-3 text-center font-bold text-[10px] uppercase tracking-wider">{isRtl ? "مؤشر الأولوية" : "Priority"}</th>
                        <th className="p-3 text-start font-bold text-[10px] uppercase tracking-wider">{isRtl ? "الحالة" : "Status"}</th>
                        <th className="p-3 text-center font-bold text-[10px] uppercase tracking-wider">{isRtl ? "إجراء" : "Action"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRequests.map(r => {
                        const meta = statusMeta[r.status] || statusMeta.pending;
                        return (
                          <tr key={r.id} className="border-b hover:bg-primary/[0.01] dark:hover:bg-primary/[0.02] transition-colors">
                            <td className="p-3 font-semibold text-foreground font-mono">{r.caseId}</td>
                            <td className="p-3">
                              <span className="font-medium text-foreground block">{r.governorate}</span>
                              <span className="text-muted-foreground text-[10px]">{r.area} {r.block ? `(${r.block})` : ""}</span>
                            </td>
                            <td className="p-3">
                              <span className="text-foreground block">{isRtl ? buildingTypesMeta[r.buildingType]?.ar || r.buildingType : buildingTypesMeta[r.buildingType]?.en || r.buildingType}</span>
                              <span className="text-muted-foreground text-[10px]">{isRtl ? damageTypesMeta[r.damageType]?.ar || r.damageType : damageTypesMeta[r.damageType]?.en || r.damageType}</span>
                            </td>
                            <td className="p-3 text-center">
                              {/* Radial arc priority gauge */}
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <svg width="44" height="44" viewBox="0 0 44 44" aria-label={`Priority: ${r.priorityScore}%`}>
                                  {/* Background track */}
                                  <circle cx="22" cy="22" r="17" fill="none" stroke="currentColor" strokeWidth="4" className="text-muted/40" strokeLinecap="round" strokeDasharray="90 16" strokeDashoffset="-8" transform="rotate(-198 22 22)" />
                                  {/* Score arc */}
                                  <circle
                                    cx="22" cy="22" r="17" fill="none"
                                    stroke={r.priorityScore >= 75 ? "#f43f5e" : r.priorityScore >= 50 ? "#f59e0b" : "#10b981"}
                                    strokeWidth="4"
                                    strokeLinecap="round"
                                    strokeDasharray={`${(r.priorityScore / 100) * 90} ${100 - (r.priorityScore / 100) * 90 + 16}`}
                                    strokeDashoffset="-8"
                                    transform="rotate(-198 22 22)"
                                    style={{ transition: "stroke-dasharray 0.6s cubic-bezier(0.22,1,0.36,1)" }}
                                  />
                                  {/* Score text */}
                                  <text x="22" y="25" textAnchor="middle" fontSize="9" fontWeight="800" fontFamily="monospace"
                                    fill={r.priorityScore >= 75 ? "#f43f5e" : r.priorityScore >= 50 ? "#f59e0b" : "#10b981"}>
                                    {r.priorityScore}
                                  </text>
                                </svg>
                              </div>
                            </td>
                            <td className="p-3">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${meta.bgClass}`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                                {isRtl ? meta.labelAr : meta.labelEn}
                              </span>
                            </td>
                            <td className="p-3 text-center">
                              <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-muted" onClick={() => openDetails(r)} title={isRtl ? "عرض التفاصيل" : "View Details"}>
                                <Eye className="h-4 w-4 text-muted-foreground" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

      </main>

      {/* Case Details Dialog */}
      <dialog
        ref={dialogRef}
        closedby="any"
        aria-labelledby="dialog-title"
        className="rounded-2xl border bg-card text-card-foreground shadow-2xl max-w-3xl w-full p-0 overflow-hidden backdrop:bg-black/50 backdrop:backdrop-blur-md relative"
      >
        {selectedCase && (
          <div className="flex flex-col h-full max-h-[85vh]">
            {/* Dialog Header */}
            <div className="p-5 border-b flex items-center justify-between bg-muted/20">
              <div>
                <span className="text-xs text-muted-foreground uppercase tracking-wider block font-mono">{isRtl ? "رقم الملف" : "Case ID"}</span>
                <h3 id="dialog-title" className="text-xl font-bold text-foreground font-mono">{selectedCase.caseId}</h3>
              </div>
              <div className="flex items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${statusMeta[selectedCase.status]?.bgClass}`}>
                  <span className={`h-2 w-2 rounded-full ${statusMeta[selectedCase.status]?.dotClass}`} />
                  {isRtl ? statusMeta[selectedCase.status]?.labelAr : statusMeta[selectedCase.status]?.labelEn}
                </span>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={closeDetails}>
                  <X className="h-5 w-5" />
                </Button>
              </div>
            </div>

            {/* Dialog Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              
              {/* Requester and Location info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-muted/40 rounded-xl p-4 border space-y-2">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{isRtl ? "مقدم الطلب" : "Applicant"}</h4>
                  <p className="font-semibold text-foreground text-sm">{selectedCase.requesterName}</p>
                  <a
                    href={`https://wa.me/${selectedCase.requesterPhone.replace(/\+/g, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline font-mono mt-1"
                  >
                    <Phone className="h-3 w-3" />
                    {selectedCase.requesterPhone}
                  </a>
                </div>

                <div className="bg-muted/40 rounded-xl p-4 border space-y-2">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{isRtl ? "العنوان بالتفصيل" : "Location details"}</h4>
                  <p className="font-semibold text-foreground text-sm">{selectedCase.governorate} — {selectedCase.area}</p>
                  <p className="text-xs text-muted-foreground">{isRtl ? `البلوك / الشارع: ${selectedCase.block || "غير محدد"}` : `Block / Street: ${selectedCase.block || "N/A"}`}</p>
                </div>
              </div>

              {/* Building & Damage Description */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{isRtl ? "المواصفات وحجم الأضرار" : "Building & Damage description"}</h4>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-3 border rounded-lg bg-card text-center">
                    <span className="text-muted-foreground block mb-0.5">{isRtl ? "نوع المبنى" : "Building"}</span>
                    <span className="font-semibold text-foreground">{isRtl ? buildingTypesMeta[selectedCase.buildingType]?.ar : buildingTypesMeta[selectedCase.buildingType]?.en}</span>
                  </div>
                  <div className="p-3 border rounded-lg bg-card text-center">
                    <span className="text-muted-foreground block mb-0.5">{isRtl ? "نوع الضرر" : "Damage"}</span>
                    <span className="font-semibold text-foreground">{isRtl ? damageTypesMeta[selectedCase.damageType]?.ar : damageTypesMeta[selectedCase.damageType]?.en}</span>
                  </div>
                  <div className="p-3 border rounded-lg bg-card text-center">
                    <span className="text-muted-foreground block mb-0.5">{isRtl ? "حجم الأسرة" : "Family Size"}</span>
                    <span className="font-semibold text-foreground">{selectedCase.familySize} {isRtl ? "أفراد" : "members"}</span>
                  </div>
                </div>
                <div className="p-4 border rounded-xl bg-card space-y-2">
                  <p className="text-xs text-muted-foreground font-semibold">{isRtl ? "الوصف المكتوب للضرر" : "Detailed description"}</p>
                  <p className="text-sm text-foreground leading-relaxed leading-sans">{selectedCase.damageDescription}</p>
                </div>

                {selectedCase.imageUrl && (
                  <div className="border rounded-xl overflow-hidden max-h-[250px] relative">
                    <img src={selectedCase.imageUrl} alt="Damage evidence" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              {/* AI assessment results */}
              {selectedCase.aiAnalysis && (
                <div className="border border-primary/20 rounded-xl p-5 bg-primary/[0.02] space-y-4">
                  <div className="flex items-center justify-between border-b border-primary/10 pb-3">
                    <h4 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                      <ShieldCheck className="h-5 w-5 text-primary" />
                      {t("rebuild.request.ai_title")}
                    </h4>
                    <span className="text-2xl font-extrabold text-foreground font-mono">{selectedCase.priorityScore}/100</span>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className={`p-3 border rounded-lg flex flex-col justify-between ${severityColors[selectedCase.aiAnalysis.severity] || "bg-card"}`}>
                      <span className="text-[10px] opacity-85 uppercase tracking-wider block mb-1">{isRtl ? "مستوى الخطورة" : "Severity"}</span>
                      <span className="text-sm font-bold capitalize">
                        {isRtl ? {
                          minor: "ضرر طفيف",
                          moderate: "ضرر متوسط",
                          severe: "ضرر شديد",
                          catastrophic: "انهيار كامل / كارثي",
                        }[selectedCase.aiAnalysis.severity] : selectedCase.aiAnalysis.severity}
                      </span>
                    </div>

                    <div className="p-3 border rounded-lg bg-card">
                      <span className="text-[10px] text-muted-foreground uppercase tracking-wider block mb-1">{isRtl ? "خطورة السلامة" : "Safety Risk"}</span>
                      <span className={`text-sm font-bold capitalize flex items-center gap-1.5 ${riskColors[selectedCase.aiAnalysis.safetyRisk] || "text-foreground"}`}>
                        <HardHat className="h-4 w-4 shrink-0" />
                        {isRtl ? {
                          low: "منخفض الخطورة",
                          medium: "متوسط الخطورة",
                          high: "خطورة عالية / خطر الانهيار",
                        }[selectedCase.aiAnalysis.safetyRisk] : selectedCase.aiAnalysis.safetyRisk}
                      </span>
                    </div>
                  </div>

                  {/* VulneraMind Vulnerability Metrics */}
                  {selectedCase.aiAnalysis.vulnerabilityScore !== undefined && (
                    <div className="p-4 border border-primary/20 dark:border-primary/30 bg-primary/[0.01] rounded-xl space-y-2">
                      <div className="flex items-center justify-between pb-1.5 border-b border-primary/10">
                        <span className="text-xs font-bold text-primary flex items-center gap-1">
                          <ShieldCheck className="h-4 w-4" />
                          {isRtl ? "درجة الهشاشة والاحتياج (VulneraMind)" : "Vulnerability Index (VulneraMind)"}
                        </span>
                        <span className="text-sm font-black font-mono text-primary">{selectedCase.aiAnalysis.vulnerabilityScore}/100</span>
                      </div>
                      
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[10px] pt-1">
                        <div className="p-2 border rounded bg-card text-center">
                          <span className="text-muted-foreground block">{isRtl ? "كبار سن (60+)" : "Elderly (60+)"}</span>
                          <span className="font-bold text-foreground">{selectedCase.aiAnalysis.vulnerabilityFactors?.ageOver60 || 0}</span>
                        </div>
                        <div className="p-2 border rounded bg-card text-center">
                          <span className="text-muted-foreground block">{isRtl ? "أطفال (<5)" : "Toddlers (<5)"}</span>
                          <span className="font-bold text-foreground">{selectedCase.aiAnalysis.vulnerabilityFactors?.childrenUnder5 || 0}</span>
                        </div>
                        <div className="p-2 border rounded bg-card text-center">
                          <span className="text-muted-foreground block">{isRtl ? "أمراض مزمنة" : "Chronic Illness"}</span>
                          <span className="font-bold text-foreground">{selectedCase.aiAnalysis.vulnerabilityFactors?.chronicConditions ? (isRtl ? "نعم" : "Yes") : (isRtl ? "لا" : "No")}</span>
                        </div>
                        <div className="p-2 border rounded bg-card text-center">
                          <span className="text-muted-foreground block">{isRtl ? "ضائقة مالية" : "Income Loss"}</span>
                          <span className="font-bold text-foreground">{selectedCase.aiAnalysis.vulnerabilityFactors?.lossOfIncome ? (isRtl ? "نعم" : "Yes") : (isRtl ? "لا" : "No")}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">{isRtl ? "تحليل الذكاء الاصطناعي" : "AI Reasoning"}</span>
                    <p className="text-xs text-foreground bg-card p-3 border rounded-lg leading-relaxed leading-sans">{selectedCase.aiAnalysis.reasoning}</p>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">{t("rebuild.request.materials")}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedCase.aiAnalysis.recommendedMaterials.map((mat, i) => (
                        <span key={i} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium border border-primary/20">
                          <Hammer className="h-2.5 w-2.5" />
                          {mat}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Deterministic score reasons breakdown */}
                  {selectedCase.priorityReasons && (
                    <div className="space-y-1.5 pt-2 border-t border-primary/10">
                      <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">{isRtl ? "أسباب تحديد نقاط الأولوية" : "Priority Score Breakdown"}</span>
                      <ul className="list-disc list-inside text-[11px] text-muted-foreground space-y-1">
                        {JSON.parse(selectedCase.priorityReasons).map((reason: string, idx: number) => (
                          <li key={idx} className="leading-relaxed">{reason}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Linked Deliveries history */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Truck className="h-4 w-4" />
                  {isRtl ? "الشحنات والمواد المستلمة" : "Logged deliveries for this house"}
                </h4>
                
                {deliveries.filter(d => d.rebuildRequestId === selectedCase.id).length === 0 ? (
                  <p className="text-xs text-muted-foreground italic bg-muted/20 border border-dashed rounded-lg p-3 text-center">
                    {isRtl ? "لم يتم تسجيل أي شحنة مواد بناء لهذا الطلب حتى الآن." : "No shipments logged for this rebuild request."}
                  </p>
                ) : (
                  <div className="border rounded-xl divide-y bg-card text-xs">
                    {deliveries.filter(d => d.rebuildRequestId === selectedCase.id).map(d => {
                      const isDup = d.notes && d.notes.includes("[DUPLICATE_WARNING]");
                      return (
                        <div key={d.id} className={`p-3 flex items-start justify-between gap-4 rounded-lg ${isDup ? "bg-rose-500/10 dark:bg-rose-950/20 border-l-4 border-l-rose-500" : ""}`}>
                          <div>
                            <p className="font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
                              {d.quantity} {d.unit} — {d.donorName}
                              {isDup && (
                                <Badge variant="destructive" className="text-[8px] px-1 py-0 h-4 flex items-center shrink-0">
                                  {isRtl ? "تكرار محتمل" : "Possible Duplicate"}
                                </Badge>
                              )}
                            </p>
                            <p className="text-muted-foreground text-[10px] mt-0.5">{isRtl ? "مادة:" : "Material:"} {d.materialCategory}</p>
                            {d.notes && (
                              <p className={`mt-1 text-[10px] italic ${isDup ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"}`}>
                                “{d.notes.replace("[DUPLICATE_WARNING] ", "")}”
                              </p>
                            )}
                          </div>
                          <span className="text-[10px] text-muted-foreground font-mono flex items-center gap-1 shrink-0">
                            <Calendar className="h-3 w-3" />
                            {d.deliveryDate}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Assigned Organization Info */}
              <div className="bg-muted/25 rounded-xl border p-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div>
                    <h4 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">{isRtl ? "المنظمة المكلّفة بالترميم" : "Assigned Organization"}</h4>
                    <span className="text-sm font-semibold text-foreground block mt-0.5">
                      {selectedCase.assignedOrgId 
                        ? (allOrgs.find(o => o.id === selectedCase.assignedOrgId)
                          ? (isRtl ? allOrgs.find(o => o.id === selectedCase.assignedOrgId)?.nameAr : allOrgs.find(o => o.id === selectedCase.assignedOrgId)?.nameEn)
                          : (isRtl ? "مؤسسة مسجلة" : "Registered Partner Organization"))
                        : (isRtl ? "غير مكلف لأي شريك حالياً" : "Unassigned")}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Controls (Authorized partners/admins only) */}
              {isAuthed && canEditCase() && (
                <form onSubmit={handleUpdateCase} className="border border-warning/20 rounded-xl p-5 bg-warning/[0.01] space-y-4">
                  <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <HardHat className="h-5 w-5 text-warning" />
                    {isRtl ? "إجراءات التحديث والتنسيق للشركاء" : "Partner Coordination Actions"}
                  </h4>

                  {actionError && (
                    <div className="p-3 bg-destructive/10 text-destructive rounded-lg border border-destructive/20 text-xs flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4" />
                      <span>{actionError}</span>
                    </div>
                  )}

                  {actionSuccess && (
                    <div className="p-3 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-300 rounded-lg border border-emerald-500/20 text-xs flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{actionSuccess}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Status Select */}
                    <div className="space-y-1.5">
                      <Label htmlFor="status-select" className="text-xs">{isRtl ? "تغيير حالة الترميم" : "Update Recovery Status"}</Label>
                      <Select value={newStatus} onValueChange={setNewStatus}>
                        <SelectTrigger id="status-select" className="h-9"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.keys(statusMeta).map(key => (
                            <SelectItem key={key} value={key}>{isRtl ? statusMeta[key].labelAr : statusMeta[key].labelEn}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Org Assignment Select */}
                    <div className="space-y-1.5">
                      <Label htmlFor="org-select" className="text-xs">{isRtl ? "تكليف شريك منفذ" : "Assign Executing Partner"}</Label>
                      <Select value={newOrgId} onValueChange={setNewOrgId}>
                        <SelectTrigger id="org-select" className="h-9"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{isRtl ? "إلغاء التكليف" : "Unassign"}</SelectItem>
                          {isSuperAdmin ? (
                            allOrgs.map(o => (
                              <SelectItem key={o.id} value={o.id}>{isRtl ? o.nameAr || o.nameEn : o.nameEn}</SelectItem>
                            ))
                          ) : (
                            myOrgs.map(o => (
                              <SelectItem key={o.id} value={o.id}>{isRtl ? o.nameAr || o.nameEn : o.nameEn}</SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <Button type="submit" className="w-full h-10 mt-2 transition-all duration-300 active:scale-[0.98]" disabled={isUpdatingCase}>
                    {isUpdatingCase ? (
                      <div className="flex items-center justify-center gap-2">
                        <HardHat className="h-4 w-4 animate-spin text-primary-foreground" />
                        <span className="animate-pulse text-xs">
                          {isRtl ? "جاري حفظ التكليف وتحديث الملف..." : "Saving assignments & updating..."}
                        </span>
                      </div>
                    ) : (
                      isRtl ? "حفظ التحديثات والتكليف" : "Save changes & assign"
                    )}
                  </Button>
                </form>
              )}

            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
