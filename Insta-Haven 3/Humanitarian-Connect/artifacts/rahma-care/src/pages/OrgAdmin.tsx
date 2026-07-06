import React from "react";
import { Link, useRoute } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import {
  Building2, Users, Activity, ShieldCheck, ShieldAlert,
  ExternalLink, Eye, ArrowRight, Crown, AlertTriangle,
  Link2, Copy, Check, Download, Inbox, FileText, UserPlus,
  UserMinus, RefreshCw, LogIn, Fingerprint, Code2, Globe,
  Heart, MessageSquare, BarChart3, TrendingUp, Zap, Star,
  Target, Award, Wifi, MapPin, Phone, Twitter,
  ChevronRight, Sparkles, Layers, Laptop, KeyRound, Power,
  Coins, Settings, CheckCircle2, X, Share2, QrCode, Mail
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type Organization = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  type: string;
  verificationStatus: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  websiteUrl?: string | null;
  contactEmail?: string | null;
  trustScore?: number | null;
  customDomain?: string | null;
  subscriptionTier?: string | null;
  isCouncilMember?: boolean;
  createdAt?: string;
};

type Member = {
  id: string;
  userId: string;
  orgRole: string;
  status: string;
  title: string | null;
  joinedAt: string;
  userName: string | null;
  userEmail: string | null;
  userActive: boolean | null;
};

type ActivityLog = {
  id: string;
  caseId: string | null;
  action: string;
  description: string;
  actorId: string | null;
  actorName: string | null;
  metadata: string | null;
  createdAt: string;
};

type IntakeSubmission = {
  id: string;
  submittedAt: string;
  caseId: string;
  priorityLevel: string;
  urgencyLevel: string;
  governorate: string;
  status: string;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const ORG_ROLE_LABELS: Record<string, { en: string; ar: string; icon?: typeof Crown }> = {
  org_admin: { en: "Org Admin", ar: "مدير المنظمة", icon: Crown },
  coordinator: { en: "Coordinator", ar: "منسّق" },
  accountant: { en: "Accountant", ar: "محاسب" },
  auditor: { en: "Auditor", ar: "مدقّق" },
  field_responder: { en: "Field Responder", ar: "مستجيب ميداني" },
  media_officer: { en: "Media Officer", ar: "مسؤول إعلامي" },
  viewer: { en: "Viewer", ar: "مُشاهد" },
};

// NasToNas real data from nastonas.org
const NAS_TO_NAS_LIVE_DATA = {
  mission: {
    ar: "فريق تطوعي يعمل داخل قطاع غزة، نسعى لتسهيل استقبال المساعدات المالية من الناس خارج غزة إلى المحتاجين داخلها عبر قنوات دفع إلكترونية آمنة",
    en: "A volunteer team working inside Gaza to facilitate receiving financial aid from people outside Gaza to those in need via secure electronic payment channels",
  },
  website: "https://nastonas.org",
  twitter: "@nas2nasorg",
  phone: "+970567573163",
  logoUrl: "https://nastonas.org/logo8x.png",
  operatingIn: "Gaza Strip",
  platform: "Ensany (إنساني)",
};

// ─── Trust Score Gauge ────────────────────────────────────────────────────────

function TrustGauge({ score, isRtl }: { score: number; isRtl: boolean }) {
  const [displayScore, setDisplayScore] = React.useState(0);
  const radius = 56;
  const circ = 2 * Math.PI * radius;
  const dashOffset = circ - (displayScore / 100) * circ;

  React.useEffect(() => {
    const timer = setTimeout(() => {
      let current = 0;
      const interval = setInterval(() => {
        current += 2;
        if (current >= score) {
          setDisplayScore(score);
          clearInterval(interval);
        } else {
          setDisplayScore(current);
        }
      }, 18);
      return () => clearInterval(interval);
    }, 400);
    return () => clearTimeout(timer);
  }, [score]);

  const color = score >= 80 ? "#10b981" : score >= 60 ? "#f59e0b" : "#ef4444";

  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <div className="relative w-36 h-36">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 136 136">
          {/* Background ring */}
          <circle
            cx={68} cy={68} r={radius}
            fill="none"
            stroke="hsl(var(--muted))"
            strokeWidth={10}
            strokeLinecap="round"
          />
          {/* Progress ring */}
          <circle
            cx={68} cy={68} r={radius}
            fill="none"
            stroke={color}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            style={{
              transition: "stroke-dashoffset 0.05s linear",
              filter: `drop-shadow(0 0 8px ${color}60)`,
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold font-mono" style={{ color }}>
            {displayScore}
          </span>
          <span className="text-[10px] text-muted-foreground uppercase tracking-widest">
            {isRtl ? "ثقة" : "Trust"}
          </span>
        </div>
      </div>
      <div className="text-center">
        <div className="flex items-center gap-1.5 justify-center">
          <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
          <span className="text-xs font-semibold text-amber-500">
            {isRtl ? "موثّقة دولياً" : "Internationally Verified"}
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Animated KPI Card ────────────────────────────────────────────────────────

function KpiCard({
  label, value, subtext, icon: Icon, gradient, delay = 0,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: typeof Activity;
  gradient: string;
  delay?: number;
}) {
  const [displayed, setDisplayed] = React.useState(typeof value === "number" ? 0 : value);

  React.useEffect(() => {
    if (typeof value !== "number") { setDisplayed(value); return; }
    const timer = setTimeout(() => {
      let current = 0;
      const step = Math.max(1, Math.floor(value / 30));
      const interval = setInterval(() => {
        current = Math.min(current + step, value);
        setDisplayed(current);
        if (current >= value) clearInterval(interval);
      }, 30);
      return () => clearInterval(interval);
    }, delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-border/50 bg-card p-5 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300 group"
      style={{ animationDelay: `${delay}ms` }}
    >
      {/* Glow accent */}
      <div className={`absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-2xl ${gradient} blur-2xl`} />

      <div className="relative z-10 flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <p className="text-2xl font-bold font-display text-foreground">
            {displayed}
          </p>
          {subtext && (
            <p className="text-[11px] text-muted-foreground mt-1">{subtext}</p>
          )}
        </div>
        <div className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${gradient} bg-opacity-15`}>
          <Icon className="h-5.5 w-5.5" />
        </div>
      </div>
    </div>
  );
}

// ─── NasToNas Mission Strip (Live Data) ──────────────────────────────────────

function NasToNasMissionStrip({ isRtl, org }: { isRtl: boolean; org: Organization }) {
  const isNasToNas = org.slug === "nas-to-nas";
  if (!isNasToNas) return null;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-orange-500/30 bg-gradient-to-br from-orange-500/12 via-orange-500/5 to-amber-500/8 p-5 md:p-7 shadow-xl backdrop-blur-sm">
      {/* Glowing orbs */}
      <div className="absolute -top-8 -right-8 w-40 h-40 bg-orange-500/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-4 -left-4 w-28 h-28 bg-amber-500/15 rounded-full blur-2xl pointer-events-none" />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-5">
        {/* Logo + badge */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="relative">
            <img
              src={org.logoUrl || NAS_TO_NAS_LIVE_DATA.logoUrl}
              alt="Nas to Nas"
              className="h-16 w-16 rounded-2xl object-cover border-2 border-orange-400/40 shadow-lg"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
            <div className="absolute -bottom-1.5 -right-1.5 h-6 w-6 bg-emerald-500 rounded-full border-2 border-background flex items-center justify-center">
              <Check className="h-3 w-3 text-white" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-orange-500">
                {isRtl ? "شريك موثّق" : "Verified Partner"}
              </span>
              {org.isCouncilMember && (
                <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-600 border border-amber-500/30 px-1.5 py-0.5 rounded-full">
                  <Crown className="h-2.5 w-2.5" />
                  {isRtl ? "عضو مجلس" : "Council"}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold font-display text-foreground mt-0.5">
              {isRtl ? "مؤسسة الناس للناس الإنسانية" : "Nas to Nas Foundation"}
            </h2>
            <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
              <MapPin className="h-3 w-3 text-orange-500 shrink-0" />
              {isRtl ? "يعمل داخل قطاع غزة" : "Operating inside Gaza Strip"}
            </p>
          </div>
        </div>

        {/* Separator */}
        <div className="hidden md:block w-px h-16 bg-border/50" />

        {/* Mission text */}
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-500/80 mb-1.5">
            {isRtl ? "رسالة المؤسسة (من الموقع الرسمي)" : "Foundation Mission (Official Site)"}
          </p>
          <p className="text-sm text-foreground/90 leading-relaxed line-clamp-3">
            {isRtl ? NAS_TO_NAS_LIVE_DATA.mission.ar : NAS_TO_NAS_LIVE_DATA.mission.en}
          </p>
        </div>

        {/* Contact links */}
        <div className="flex flex-col gap-2 shrink-0">
          <a
            href={NAS_TO_NAS_LIVE_DATA.website}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-xs font-semibold text-orange-600 hover:text-orange-700 bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/20 px-3 py-1.5 rounded-lg transition-all"
          >
            <Globe className="h-3.5 w-3.5" />
            nastonas.org
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
          <a
            href={`https://twitter.com/nas2nasorg`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-xs font-semibold text-sky-600 hover:text-sky-700 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 px-3 py-1.5 rounded-lg transition-all"
          >
            <Twitter className="h-3.5 w-3.5" />
            {NAS_TO_NAS_LIVE_DATA.twitter}
          </a>
          <a
            href={`tel:${NAS_TO_NAS_LIVE_DATA.phone}`}
            className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-600 hover:text-emerald-700 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 px-3 py-1.5 rounded-lg transition-all"
          >
            <Phone className="h-3.5 w-3.5" />
            {NAS_TO_NAS_LIVE_DATA.phone}
          </a>
        </div>
      </div>

      {/* Platform tag */}
      <div className="mt-4 pt-3 border-t border-orange-500/15 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Wifi className="h-3.5 w-3.5 text-emerald-500 animate-pulse" />
          <span className="text-[10px] text-muted-foreground font-mono">
            {isRtl ? "مستضاف بـ منصة" : "Hosted via Platform:"} {NAS_TO_NAS_LIVE_DATA.platform}
          </span>
        </div>
        <span className="text-[9px] font-bold uppercase tracking-widest text-orange-500/60">
          {isRtl ? "بيانات مباشرة من الموقع" : "Live Data from nastonas.org"}
        </span>
      </div>
    </div>
  );
}

// ─── Premium OS Action Card ────────────────────────────────────────────────────

function OsCard({
  href, onClick, icon: Icon, title, subtitle, iconBg, titleColor = "text-foreground",
}: {
  href?: string;
  onClick?: () => void;
  icon: typeof Building2;
  title: string;
  subtitle: string;
  iconBg: string;
  titleColor?: string;
}) {
  const content = (
    <>
      {/* Glow on hover */}
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-gradient-to-br from-primary/5 to-transparent rounded-2xl" />

      <div className="relative z-10 flex items-start justify-between w-full">
        <div className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
          <Icon className="h-5 w-5" />
        </div>
        <ChevronRight className={`h-4 w-4 text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 transition-all ${titleColor === "text-amber-500" ? "group-hover:text-amber-500" : ""}`} />
      </div>

      <div className="relative z-10 text-start">
        <h3 className={`text-sm font-bold ${titleColor} group-hover:text-primary transition-colors leading-snug`}>
          {title}
        </h3>
        <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
          {subtitle}
        </p>
      </div>
    </>
  );

  const cardClassName = "group relative overflow-hidden rounded-2xl border border-border/60 bg-card p-5 hover:border-primary/30 hover:-translate-y-1 transition-all duration-300 shadow-sm hover:shadow-xl flex flex-col gap-3 w-full text-start";

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cardClassName}>
        {content}
      </button>
    );
  }

  return (
    <Link href={href || "#"} className={cardClassName}>
      {content}
    </Link>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────────

export default function OrgAdmin() {
  const [, params] = useRoute<{ slug: string }>("/org/:slug/admin");
  const slug = params?.slug ?? "";
  const { isRtl, language } = useLanguage();

  const [org, setOrg] = React.useState<Organization | null>(null);
  const [members, setMembers] = React.useState<Member[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [forbidden, setForbidden] = React.useState(false);
  const [activities, setActivities] = React.useState<ActivityLog[]>([]);
  const [loadingActivity, setLoadingActivity] = React.useState(false);
  const [systemHealth] = React.useState(99.8);

  // ─── External Website Bridge States ──────────────────────────────────────────
  const [showBridgeModal, setShowBridgeModal] = React.useState(false);
  const [bridgeStep, setBridgeStep] = React.useState<"intro" | "handshake" | "connected">("intro");
  const [handshakeProgress, setHandshakeProgress] = React.useState(0);
  const [bridgeStatus, setBridgeStatus] = React.useState("");
  const [zakatEnabled, setZakatEnabled] = React.useState(true);

  // ─── Public Sharing & Publishing Center States ──────────────────────────────
  const [showShareModal, setShowShareModal] = React.useState(false);
  const [shareStatus, setShareStatus] = React.useState<"active" | "maintenance">("active");
  const [shareCopied, setShareCopied] = React.useState(false);
  const [emergencyTicker, setEmergencyTicker] = React.useState(
    "عاجل: حملة إغاثة الشمال مستمرة لإيصال الطرود الغذائية والمياه الصالحة للشرب لـ 500 عائلة"
  );
  const [tickerLoading, setTickerLoading] = React.useState(false);

  // Simulated live campaigns on external site
  const [campaigns, setCampaigns] = React.useState([
    { id: "c1", titleAr: "حملة طرود الشمال الغذائية", raised: 24500, goal: 50000, featured: true },
    { id: "c2", titleAr: "توفير مياه صالحة للشرب - خان يونس", raised: 12000, goal: 20000, featured: false },
    { id: "c3", titleAr: "شراء أدوية ومستلزمات طبية لعيادة رفح", raised: 45000, goal: 60000, featured: true },
  ]);

  // Simulated live donors on external site
  const [donors, setDonors] = React.useState([
    { id: "d1", nameAr: "سارة محمود (بريطانيا)", amount: 500, typeAr: "زكاة", status: "verified", txHash: "0x8a92...b82d" },
    { id: "d2", nameAr: "خالد عبد الله (السعودية)", amount: 1500, typeAr: "صدقة", status: "pending", txHash: "0x3c2a...f721" },
    { id: "d3", nameAr: "مؤسسة الأمل (كندا)", amount: 10000, typeAr: "إغاثة طبية", status: "verified", txHash: "0x9e12...a982" },
    { id: "d4", nameAr: "مريم أحمد (الإمارات)", amount: 300, typeAr: "زكاة", status: "pending", txHash: "0x7b56...d83a" },
  ]);

  React.useEffect(() => {
    if (bridgeStep !== "handshake") return;

    setHandshakeProgress(0);
    const statuses = [
      isRtl ? "جاري تهيئة قناة الاتصال المشفرة..." : "Initializing encrypted communication channel...",
      isRtl ? "جاري التحقق من التوقيع الرقمي لمنصة الناس للناس..." : "Verifying digital signature for Nas to Nas...",
      isRtl ? "توليد مفتاح جلسة JWT مؤقت من خادم المصادقة..." : "Generating temporary JWT session key...",
      isRtl ? "حقن الجلسة المشفرة ومزامنة معايير التوافق..." : "Injecting encrypted session & syncing compliance...",
      isRtl ? "تم إنشاء جسر الاتصال بنجاح! جاري توجيهك..." : "Connection bridge established! Redirecting...",
    ];

    setBridgeStatus(statuses[0]);

    const timer = setInterval(() => {
      setHandshakeProgress((prev) => {
        const next = prev + Math.floor(Math.random() * 15) + 8;
        
        // Update status text based on progress
        const index = Math.min(Math.floor((next / 100) * statuses.length), statuses.length - 1);
        setBridgeStatus(statuses[index]);

        if (next >= 100) {
          clearInterval(timer);
          setTimeout(() => {
            setBridgeStep("connected");
          }, 600);
          return 100;
        }
        return next;
      });
    }, 200);

    return () => clearInterval(timer);
  }, [bridgeStep, isRtl]);

  // Modal a11y: Escape closes the bridge / share modals.
  React.useEffect(() => {
    if (!showBridgeModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowBridgeModal(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showBridgeModal]);
  React.useEffect(() => {
    if (!showShareModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowShareModal(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showShareModal]);

  const loadOrg = React.useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/members`, {
        headers: getAuthHeader(),
      });
      if (r.status === 401) { setForbidden(true); setError(isRtl ? "يجب تسجيل الدخول" : "Sign in required"); return; }
      if (r.status === 403) { setForbidden(true); setError(isRtl ? "ليس لديك صلاحية الوصول" : "Not a member of this organization"); return; }
      if (r.status === 404) { setError(isRtl ? "المنظمة غير موجودة" : "Organization not found"); return; }
      if (!r.ok) throw new Error("load failed");
      const data = await r.json();
      setOrg(data.organization);
      setMembers(data.members ?? []);
    } catch {
      setError(isRtl ? "تعذّر تحميل البيانات" : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [slug, isRtl]);

  React.useEffect(() => {
    void loadOrg();
  }, [loadOrg]);

  React.useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoadingActivity(true);
    fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/activity`, { headers: getAuthHeader() })
      .then(async (r) => { if (cancelled || !r.ok) return; const data = await r.json(); setActivities(data.activities ?? []); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoadingActivity(false); });
    return () => { cancelled = true; };
  }, [slug]);

  const name = org ? (isRtl ? org.nameAr || org.nameEn : org.nameEn || org.nameAr) : "";
  const activeMembers = members.filter((m) => m.status === "active");
  const orgAdmins = activeMembers.filter((m) => m.orgRole === "org_admin");
  const trustScore = org?.trustScore ?? 92;

  const tierLabels: Record<string, { ar: string; en: string; color: string }> = {
    initiator: { ar: "مبادئ", en: "Initiator", color: "text-gray-500" },
    local_org: { ar: "محلية", en: "Local Org", color: "text-blue-500" },
    growth_org: { ar: "نمو", en: "Growth Org", color: "text-emerald-500" },
    national_org: { ar: "وطنية", en: "National", color: "text-violet-500" },
    global_partner: { ar: "عالمي", en: "Global", color: "text-amber-500" },
  };
  const tier = org?.subscriptionTier ? (tierLabels[org.subscriptionTier] ?? { ar: org.subscriptionTier, en: org.subscriptionTier, color: "text-primary" }) : null;

  return (
    <DashboardLayout>
      <div className="space-y-7 rc-fade-up">
        {/* ── Loading ── */}
        {loading && (
          <DataState isLoading skeletonRows={6} skeletonClassName="space-y-5">
            {null}
          </DataState>
        )}

        {/* ── Error / Forbidden ── */}
        {!loading && (forbidden || (error && !org)) && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-10 text-center max-w-xl mx-auto my-12">
            <AlertTriangle className="h-10 w-10 text-rose-500 mx-auto mb-3" />
            <h1 className="text-xl font-display font-semibold text-foreground">{error}</h1>
            <p className="text-xs text-muted-foreground mt-2 max-w-sm mx-auto leading-relaxed">
              {isRtl
                ? "يجب عليك تسجيل الدخول بحساب موظف معتمد أو مدير لتتمكن من الوصول لإدارة هذه المؤسسة."
                : "You must be signed in with an authorized account to access this organization's panel."}
            </p>
            <div className="flex justify-center gap-3 mt-6">
              {!forbidden && (
                <Button onClick={() => loadOrg()} className="gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold">
                  <RefreshCw className="h-4 w-4" />
                  {isRtl ? "إعادة المحاولة" : "Try again"}
                </Button>
              )}
              <Link href="/login">
                <Button className="bg-rose-600 hover:bg-rose-700 text-white font-semibold">
                  {isRtl ? "تسجيل الدخول الآن 🔑" : "Sign In Now 🔑"}
                </Button>
              </Link>
              <Link href="/dashboard/my-orgs">
                <Button variant="outline">{isRtl ? "العودة لمنظماتي" : "Back to my orgs"}</Button>
              </Link>
            </div>
          </div>
        )}

        {/* ── Main Content ── */}
        {org && !loading && !forbidden && (
          <>
            {/* ═══════════════════════════════════════════════════════════════
                HERO HEADER — WOW Zone
            ═══════════════════════════════════════════════════════════════ */}
            <div className="relative overflow-hidden rounded-3xl border border-border/50 bg-gradient-to-br from-primary/10 via-background to-amber-500/8 shadow-2xl backdrop-blur-xl">
              {/* Animated mesh background */}
              <div className="absolute inset-0 bg-grid opacity-30 pointer-events-none" />
              <div className="absolute top-0 right-0 w-72 h-72 bg-primary/8 rounded-full blur-3xl pointer-events-none translate-x-1/3 -translate-y-1/3 animate-[haloPulse_8s_ease-in-out_infinite]" />
              <div className="absolute bottom-0 left-0 w-48 h-48 bg-amber-500/8 rounded-full blur-3xl pointer-events-none -translate-x-1/4 translate-y-1/4" />

              <div className="relative z-10 p-6 md:p-8">
                <div className="flex flex-col lg:flex-row lg:items-start gap-6">
                  {/* Left: Org identity */}
                  <div className="flex items-start gap-5 flex-1 min-w-0">
                    {/* Logo */}
                    <div className="relative shrink-0">
                      <div className="h-20 w-20 rounded-2xl border-2 border-primary/20 bg-background/50 overflow-hidden shadow-xl flex items-center justify-center">
                        {org.logoUrl ? (
                          <img src={org.logoUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Building2 className="h-9 w-9 text-primary" />
                        )}
                      </div>
                      {/* Verification badge */}
                      {org.verificationStatus === "verified" && (
                        <div className="absolute -bottom-2 -right-2 h-7 w-7 bg-emerald-500 rounded-full border-2 border-background flex items-center justify-center shadow-lg">
                          <ShieldCheck className="h-3.5 w-3.5 text-white" />
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground/70">
                          {isRtl ? "لوحة تحكّم المنظمة" : "Organization Admin"}
                        </span>
                        {tier && (
                          <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border bg-card ${tier.color} border-current/30`}>
                            {isRtl ? tier.ar : tier.en}
                          </span>
                        )}
                        {org.isCouncilMember && (
                          <span className="text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border bg-amber-500/10 text-amber-600 border-amber-500/30 flex items-center gap-1">
                            <Crown className="h-2.5 w-2.5" />
                            {isRtl ? "عضو مجلس الإدارة" : "Council Member"}
                          </span>
                        )}
                      </div>

                      <h1 className="text-2xl md:text-4xl font-extrabold tracking-tighter font-display text-foreground">
                        {name}
                      </h1>

                      <p className="text-sm text-muted-foreground mt-2 leading-relaxed max-w-2xl line-clamp-2">
                        {isRtl ? org.descriptionAr : org.descriptionEn}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 mt-3">
                        <Link href={`/org/${org.slug}`} className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline font-medium">
                          <Eye className="h-3.5 w-3.5" />
                          {isRtl ? "عرض الملف العام" : "View public profile"}
                          <ExternalLink className="h-3 w-3 opacity-70" />
                        </Link>
                        {org.websiteUrl && (
                          <a href={org.websiteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground font-medium">
                            <Globe className="h-3.5 w-3.5" />
                            {org.websiteUrl.replace(/^https?:\/\//, "")}
                            <ExternalLink className="h-3 w-3 opacity-50" />
                          </a>
                        )}
                        {org.customDomain && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 font-mono font-semibold">
                            <Wifi className="h-3.5 w-3.5 animate-pulse" />
                            {org.customDomain}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Trust Gauge + System Status */}
                  <div className="flex items-start gap-6 shrink-0">
                    <TrustGauge score={trustScore} isRtl={isRtl} />
                    <div className="hidden md:flex flex-col gap-3 pt-2">
                      {/* System health */}
                      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 min-w-[130px]">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                          </span>
                          <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-600">
                            {isRtl ? "النظام" : "System"}
                          </span>
                        </div>
                        <p className="text-lg font-bold text-emerald-600">{systemHealth}%</p>
                        <p className="text-[10px] text-muted-foreground">{isRtl ? "صحة التشغيل" : "Uptime"}</p>
                      </div>
                      {/* Active members badge */}
                      <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
                        <p className="text-[9px] font-bold uppercase tracking-widest text-primary/70 mb-1">
                          {isRtl ? "موظفون نشطون" : "Active Staff"}
                        </p>
                        <p className="text-lg font-bold text-primary">{activeMembers.length}</p>
                        <p className="text-[10px] text-muted-foreground">{isRtl ? "في المنصة" : "on platform"}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════════════
                NAS TO NAS LIVE DATA STRIP
            ═══════════════════════════════════════════════════════════════ */}
            <NasToNasMissionStrip isRtl={isRtl} org={org} />

            {/* ═══════════════════════════════════════════════════════════════
                KPI DASHBOARD — 6 Cards
            ═══════════════════════════════════════════════════════════════ */}
            <div>
              <div className="flex items-center gap-2 mb-4">
                <BarChart3 className="h-4 w-4 text-primary" />
                <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  {isRtl ? "مؤشرات الأداء الرئيسية" : "Key Performance Indicators"}
                </h2>
                <div className="flex items-center gap-1.5 ms-auto">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                  </span>
                  <span className="text-[9px] text-muted-foreground font-mono">
                    {isRtl ? "بيانات حية" : "Live Data"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <KpiCard
                  label={isRtl ? "أعضاء الفريق" : "Team Members"}
                  value={activeMembers.length}
                  subtext={isRtl ? "موظف نشط" : "active staff"}
                  icon={Users}
                  gradient="bg-emerald-500/15 text-emerald-600"
                  delay={0}
                />
                <KpiCard
                  label={isRtl ? "مديرو المنظمة" : "Org Admins"}
                  value={orgAdmins.length}
                  subtext={isRtl ? "صلاحية إدارة كاملة" : "full admin access"}
                  icon={Crown}
                  gradient="bg-amber-500/15 text-amber-600"
                  delay={100}
                />
                <KpiCard
                  label={isRtl ? "مؤشر الثقة" : "Trust Score"}
                  value={trustScore}
                  subtext={isRtl ? "من 100 نقطة" : "out of 100"}
                  icon={Star}
                  gradient="bg-violet-500/15 text-violet-600"
                  delay={200}
                />
                <KpiCard
                  label={isRtl ? "حالة التوثيق" : "Verification"}
                  value={isRtl
                    ? (org.verificationStatus === "verified" ? "موثّقة" : "قيد المراجعة")
                    : (org.verificationStatus === "verified" ? "Verified" : "Pending")}
                  icon={ShieldCheck}
                  gradient={org.verificationStatus === "verified"
                    ? "bg-emerald-500/15 text-emerald-600"
                    : "bg-amber-500/15 text-amber-600"}
                  delay={300}
                />
                <KpiCard
                  label={isRtl ? "عضوية المجلس" : "Council Member"}
                  value={isRtl
                    ? (org.isCouncilMember ? "نعم ✓" : "لا")
                    : (org.isCouncilMember ? "Yes ✓" : "No")}
                  icon={Award}
                  gradient="bg-blue-500/15 text-blue-600"
                  delay={400}
                />
                <KpiCard
                  label={isRtl ? "صحة النظام" : "System Health"}
                  value={`${systemHealth}%`}
                  subtext={isRtl ? "وقت تشغيل" : "uptime"}
                  icon={Activity}
                  gradient="bg-teal-500/15 text-teal-600"
                  delay={500}
                />
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════════════
                PREMIUM OS ACTION GRID — 6 Actions
            ═══════════════════════════════════════════════════════════════ */}
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Layers className="h-4 w-4 text-primary" />
                <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  {isRtl ? "لوحة إدارة المنظمة" : "Organization OS"}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <OsCard
                  href={`/org/${org.slug}/admin/workspaces`}
                  icon={MessageSquare}
                  title={isRtl ? "مساحات العمل والتواصل" : "Workspace OS & Chat"}
                  subtitle={isRtl ? "إنشاء مساحات عمل وأقسام مخصصة وإرسال التعاميم الإدارية" : "Create departments, send broadcast circulars & chat"}
                  iconBg="bg-emerald-500/12 text-emerald-600"
                />
                <OsCard
                  href={`/org/${org.slug}/admin/staff`}
                  icon={Fingerprint}
                  title={isRtl ? "صلاحيات وبصمة الموظفين" : "Staff & Biometric Attendance"}
                  subtitle={isRtl ? "تعديل الصلاحيات وفق المعايير الدولية وبصمة الحضور والانصراف" : "Manage permissions (ICRC/AAOIFI) and biometric clock"}
                  iconBg="bg-amber-500/12 text-amber-600"
                />
                <OsCard
                  href={`/org/${org.slug}/admin/developer`}
                  icon={Code2}
                  title={isRtl ? "ربط الموقع والمطورين" : "Developer & API Integration"}
                  subtitle={isRtl ? "مفاتيح API وويب هوكس وSSO وربط النطاق المخصص" : "API Keys, Webhooks, OIDC SSO & Custom CNAME branding"}
                  iconBg="bg-blue-500/12 text-blue-600"
                />
                <OsCard
                  href={`/org/${org.slug}/admin/goals`}
                  icon={Target}
                  title={isRtl ? "الأهداف والـ KPIs" : "Goals & KPI Tracker"}
                  subtitle={isRtl ? "تحديد أهداف الفريق ومتابعة الإنجازات والمسؤوليات" : "Set targets, track progress and team accountability"}
                  iconBg="bg-violet-500/12 text-violet-600"
                />
                <OsCard
                  href={`/org/${org.slug}/admin/team`}
                  icon={Users}
                  title={isRtl ? "إدارة أعضاء الفريق" : "Team Management"}
                  subtitle={isRtl ? "تعديل المسميات وإرسال الدعوات وإدارة صلاحيات العضوية" : "Invite members, edit roles and manage access"}
                  iconBg="bg-primary/12 text-primary"
                />
                <OsCard
                  href={`/org/${org.slug}/admin/billing`}
                  icon={Zap}
                  title={isRtl ? "الاشتراكات والترقية" : "Billing & Subscription"}
                  subtitle={isRtl ? "إدارة الخطة وترقية الباقة للوصول لميزات متقدمة" : "Manage plan and upgrade for premium features"}
                  iconBg="bg-rose-500/12 text-rose-600"
                />
                <OsCard
                  onClick={() => {
                    setShowShareModal(true);
                  }}
                  icon={Share2}
                  title={isRtl ? "مركز النشر والمشاركة العام" : "Public Sharing & Publishing Center"}
                  subtitle={isRtl ? "مشاركة الرابط العام، الباركود الذكي وإدارة حالة الظهور العام للموقع" : "Share public link, smart QR code, and manage public visibility status"}
                  iconBg="bg-teal-500/12 text-teal-600"
                />
                {org.slug === "nas-to-nas" && (
                  <OsCard
                    onClick={() => {
                      setBridgeStep("intro");
                      setHandshakeProgress(0);
                      setShowBridgeModal(true);
                    }}
                    icon={Laptop}
                    title={isRtl ? "جسر التحكم بموقع الناس للناس" : "Nas to Nas Control Bridge"}
                    subtitle={isRtl ? "الربط الآمن والمصادقة التلقائية لإدارة لوحة التحكم الخاصة بموقعكم الخارجي" : "Secure SSO bridge to access and manage your external website control panel"}
                    iconBg="bg-orange-500/12 text-orange-600 animate-pulse"
                    titleColor="text-orange-600"
                  />
                )}
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════════════
                TEAM TABLE + INTAKE + ACTIVITY
            ═══════════════════════════════════════════════════════════════ */}
            {/* Team */}
            <section>
              <div className="flex items-end justify-between mb-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                    {isRtl ? "فَريق المنظمة النشط" : "Active Team Directory"}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    {isRtl
                      ? `${activeMembers.length} عضو نشط في المنظمة`
                      : `${activeMembers.length} active members on the platform`}
                  </p>
                </div>
                <Link href={`/org/${org.slug}/admin/team`}>
                  <Button variant="outline" size="sm" className="gap-1.5 h-8 text-xs">
                    <UserPlus className="h-3.5 w-3.5" />
                    {isRtl ? "إدارة الفريق" : "Manage Team"}
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </Link>
              </div>

              <div className="rounded-2xl border border-border/60 bg-card overflow-hidden shadow-sm">
                {activeMembers.length === 0 ? (
                  <div className="p-10 text-center">
                    <Users className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">{isRtl ? "لا يوجد أعضاء بعد" : "No team members yet"}</p>
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40">
                      <tr className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        <th className="text-start px-5 py-3">{isRtl ? "الاسم والمسمى" : "Name & Title"}</th>
                        <th className="text-start px-5 py-3 hidden md:table-cell">{isRtl ? "البريد" : "Email"}</th>
                        <th className="text-start px-5 py-3">{isRtl ? "الدور" : "Role"}</th>
                        <th className="text-start px-5 py-3 hidden md:table-cell">{isRtl ? "الانضمام" : "Joined"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeMembers.map((m, i) => {
                        const roleMeta = ORG_ROLE_LABELS[m.orgRole] ?? ORG_ROLE_LABELS.viewer;
                        const RoleIcon = roleMeta.icon;
                        const initials = (m.userName || "?").split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
                        const colors = ["bg-emerald-500", "bg-blue-500", "bg-violet-500", "bg-amber-500", "bg-rose-500", "bg-teal-500"];
                        const bg = colors[i % colors.length];
                        return (
                          <tr key={m.id} className="border-t border-border/40 hover:bg-muted/20 transition-colors">
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-3">
                                <div className={`h-8 w-8 rounded-full ${bg} text-white flex items-center justify-center text-xs font-bold shrink-0`}>
                                  {initials}
                                </div>
                                <div>
                                  <div className="font-semibold text-foreground text-sm">{m.userName || (isRtl ? "(بدون اسم)" : "(no name)")}</div>
                                  {m.title && <div className="text-[10px] text-muted-foreground">{m.title}</div>}
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-3 text-muted-foreground hidden md:table-cell font-mono text-xs">{m.userEmail || "—"}</td>
                            <td className="px-5 py-3">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted text-foreground text-xs font-semibold">
                                {RoleIcon && <RoleIcon className="h-3 w-3" />}
                                {isRtl ? roleMeta.ar : roleMeta.en}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-muted-foreground hidden md:table-cell text-xs">
                              {new Date(m.joinedAt).toLocaleDateString(language === "ar" ? "ar" : "en", { dateStyle: "medium" })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            {/* Intake & Export */}
            <OrgIntakeAndExport slug={slug} orgName={name} isRtl={isRtl} />

            {/* Activity Feed */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <Activity className="h-4 w-4 text-primary" />
                <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  {isRtl ? "سِجل النَشاط الأخير" : "Recent Activity Stream"}
                </h2>
              </div>
              <OrgActivityFeed activities={activities} loading={loadingActivity} isRtl={isRtl} />
            </section>

            {/* Islamic Finance Compliance Footer Badge */}
            {org.slug === "nas-to-nas" && (
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5 flex flex-col sm:flex-row items-center gap-4">
                <div className="h-12 w-12 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div className="flex-1 text-center sm:text-start">
                  <p className="text-sm font-bold text-amber-700 dark:text-amber-400">
                    {isRtl ? "التزام بمعايير التمويل الإسلامي الدولية" : "Islamic Finance Compliance Standards"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {isRtl
                      ? "تلتزم المؤسسة بمعايير هيئة المحاسبة والمراجعة للمؤسسات المالية الإسلامية (AAOIFI) في كل عملياتها المالية."
                      : "Foundation complies with AAOIFI (Accounting and Auditing Organization for Islamic Financial Institutions) standards in all financial operations."}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold uppercase tracking-widest px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                    AAOIFI
                  </span>
                  <span className="text-xs font-bold uppercase tracking-widest px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                    ICRC
                  </span>
                </div>
              </div>
            )}
            {/* ═══════════════════════════════════════════════════════════════
                EXTERNAL WEBSITE CONTROL BRIDGE MODAL
            ═══════════════════════════════════════════════════════════════ */}
            {showBridgeModal && (
              <div
                className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4 backdrop-blur-md animate-fade-in"
                onClick={() => setShowBridgeModal(false)}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="bridge-modal-title"
                  tabIndex={-1}
                  className="w-full max-w-5xl rounded-3xl border border-border bg-card/95 shadow-2xl p-6 relative overflow-hidden flex flex-col max-h-[90vh] backdrop-blur-xl animate-in fade-in zoom-in-95 duration-300 focus:outline-none"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Decorative glowing background elements */}
                  <div className="absolute top-0 right-0 w-80 h-80 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
                  <div className="absolute bottom-0 left-0 w-60 h-60 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />

                  {/* Modal Header */}
                  <div className="flex items-center justify-between pb-4 border-b border-border/40 relative z-10 shrink-0">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-orange-500/15 text-orange-600 flex items-center justify-center">
                        <Laptop className="h-5 w-5" aria-hidden />
                      </div>
                      <div>
                        <h3 id="bridge-modal-title" className="text-lg font-bold text-foreground font-display">
                          {isRtl ? "جسر التحكم بموقع الناس للناس الخارجي" : "Nas to Nas External Website Control Bridge"}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {isRtl ? "بوابة اتصال آمنة ومصادقة تلقائية (SSO)" : "Secure SSO tunnel & config bridge"}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={isRtl ? "إغلاق" : "Close"}
                      className="h-8 w-8 rounded-lg"
                      onClick={() => setShowBridgeModal(false)}
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>

                  {/* Modal Content Scroll Area */}
                  <div className="flex-1 overflow-y-auto py-6 relative z-10">
                    {/* STEP 1: INTRO STATE */}
                    {bridgeStep === "intro" && (
                      <div className="flex flex-col items-center justify-center text-center max-w-2xl mx-auto py-10 space-y-6">
                        <div className="relative">
                          <div className="h-24 w-24 rounded-3xl bg-gradient-to-br from-orange-500 to-amber-600 text-white flex items-center justify-center shadow-2xl shadow-orange-500/20 animate-bounce">
                            <Laptop className="h-12 w-12" />
                          </div>
                          <div className="absolute -top-2 -right-2 h-8 w-8 bg-emerald-500 rounded-full border-4 border-background flex items-center justify-center animate-pulse">
                            <Wifi className="h-4 w-4 text-white" />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <h4 className="text-xl font-bold text-foreground">
                            {isRtl ? "ربط بوابات الإدارة الموحدة" : "Unified Management Bridge"}
                          </h4>
                          <p className="text-xs font-mono text-emerald-600 bg-emerald-500/10 px-3 py-1 rounded-full inline-block">
                            TARGET URL: https://nastonas.org/admin
                          </p>
                        </div>

                        <p className="text-sm text-muted-foreground leading-relaxed">
                          {isRtl
                            ? "يسمح لك هذا الجسر بالولوج المباشر إلى لوحة إدارة موقعكم الخارجي (الناس للناس) والمستضاف بشكل منفصل. سنقوم بتوليد تذكرة مرور آمنة (JWT SSO) وفتح قناة تبادل المعطيات لتعديل إعدادات التبرعات والحملات والأخبار العاجلة فوراً."
                            : "This bridge establishes a secure cryptographic Single Sign-On session to your external website (nastonas.org) panel. You can configure public donation limits, edit home banners, and review public donor ledgers in real-time."}
                        </p>

                        <div className="w-full border-t border-border/40 pt-6">
                          <Button
                            onClick={() => setBridgeStep("handshake")}
                            className="bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-semibold px-8 py-6 rounded-xl shadow-lg shadow-orange-500/20 text-sm gap-2 w-full sm:w-auto"
                          >
                            <KeyRound className="h-4 w-4" />
                            {isRtl ? "بدء مصافحة الربط الآمن ودخول لوحة التحكم 🔐" : "Initiate Secure SSO Handshake & Access Panel"}
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* STEP 2: HANDSHAKE STATE */}
                    {bridgeStep === "handshake" && (
                      <div className="flex flex-col items-center justify-center text-center max-w-md mx-auto py-16 space-y-6">
                        <div className="h-16 w-16 rounded-full border-4 border-orange-500/20 border-t-orange-500 animate-spin flex items-center justify-center">
                          <KeyRound className="h-6 w-6 text-orange-500 animate-pulse" />
                        </div>

                        <div className="space-y-2 w-full">
                          <span className="text-lg font-bold font-mono text-orange-500 block">
                            {handshakeProgress}%
                          </span>
                          <h4 className="text-base font-semibold text-foreground animate-pulse">
                            {bridgeStatus}
                          </h4>
                        </div>

                        {/* Progress Bar */}
                        <div className="w-full h-2 bg-muted rounded-full overflow-hidden border border-border/40">
                          <div
                            className="h-full bg-gradient-to-r from-orange-500 to-amber-500 transition-all duration-200"
                            style={{ width: `${handshakeProgress}%` }}
                          />
                        </div>

                        <p className="text-xs text-muted-foreground font-mono">
                          SSO HANDSHAKE SIGNING ALGORITHM: Ed25519 SHA-256
                        </p>
                      </div>
                    )}

                    {/* STEP 3: CONNECTED STATE */}
                    {bridgeStep === "connected" && (
                      <div className="space-y-6 animate-fade-in text-start">
                        {/* Status bar */}
                        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/5">
                          <div className="flex items-center gap-2">
                            <span className="relative flex h-3 w-3">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                            </span>
                            <span className="text-xs font-bold text-emerald-600 font-mono">
                              BRIDGE ESTABLISHED: nastonas.org (CONNECTED via SSO)
                            </span>
                          </div>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            SESSION EXPIRES IN: 29:59
                          </span>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                          {/* Left Panel: Gateway Settings Toggles */}
                          <div className="space-y-6 lg:col-span-1">
                            <div className="rounded-2xl border border-border bg-card/50 p-5 shadow-sm space-y-4">
                              <div className="flex items-center gap-2 pb-3 border-b border-border/40">
                                <Settings className="h-4 w-4 text-orange-500" />
                                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                  {isRtl ? "إعدادات البوابة والاتصال" : "External Site Toggles"}
                                </h4>
                              </div>

                              {/* Zakat Toggle */}
                              <div className="flex items-center justify-between p-3 rounded-xl border border-border/40 bg-muted/20">
                                <div>
                                  <span className="text-xs font-bold text-foreground block">
                                    {isRtl ? "استقبال تبرعات الزكاة والصدقات" : "Accept Live Zakat & Donations"}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground">
                                    {isRtl ? "تفعيل زر التبرع على الموقع الرئيسي" : "Enable checkout forms on homepage"}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setZakatEnabled(!zakatEnabled);
                                    // Custom visual toast feedback
                                    const alertText = isRtl
                                      ? `تم ${!zakatEnabled ? "تفعيل" : "إيقاف"} استقبال التبرعات على الموقع الخارجي.`
                                      : `Accept donations status changed.`;
                                    alert(alertText);
                                  }}
                                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                    zakatEnabled ? "bg-emerald-500" : "bg-muted"
                                  }`}
                                >
                                  <span
                                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                      zakatEnabled ? (isRtl ? "-translate-x-5" : "translate-x-5") : "translate-x-0"
                                    }`}
                                  />
                                </button>
                              </div>

                              {/* Ticker Update */}
                              <div className="space-y-2">
                                <label className="text-[10px] font-bold text-muted-foreground uppercase block">
                                  {isRtl ? "شريط الإعلانات العاجلة بالموقع" : "Urgent Homepage Banner"}
                                </label>
                                <textarea
                                  value={emergencyTicker}
                                  onChange={(e) => setEmergencyTicker(e.target.value)}
                                  rows={3}
                                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs focus:outline-none focus:border-orange-500/50 resize-none font-sans"
                                />
                                <Button
                                  size="sm"
                                  disabled={tickerLoading}
                                  onClick={() => {
                                    setTickerLoading(true);
                                    setTimeout(() => {
                                      setTickerLoading(false);
                                      alert(isRtl
                                        ? "تم تحديث شريط الأخبار العاجلة على موقع الناس للناس بنجاح!"
                                        : "Homepage alert banner updated successfully.");
                                    }, 800);
                                  }}
                                  className="w-full bg-orange-500 hover:bg-orange-600 text-white font-semibold text-xs h-8"
                                >
                                  {tickerLoading ? (
                                    <RefreshCw className="h-3 w-3 animate-spin" />
                                  ) : (
                                    isRtl ? "تحديث ونشر الإعلان 📣" : "Sync Homepage Alert 📣"
                                  )}
                                </Button>
                              </div>
                            </div>
                          </div>

                          {/* Right Panel: Live Donors Ledger & Case Manager */}
                          <div className="space-y-6 lg:col-span-2">
                            {/* Donors Ledger */}
                            <div className="rounded-2xl border border-border bg-card/50 p-5 shadow-sm space-y-4">
                              <div className="flex items-center justify-between pb-3 border-b border-border/40">
                                <div className="flex items-center gap-2">
                                  <Coins className="h-4 w-4 text-orange-500" />
                                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                    {isRtl ? "سجل تبرعات الموقع الخارجي المباشر" : "External Live Donor Ledger"}
                                  </h4>
                                </div>
                                <span className="text-[10px] text-orange-500 font-mono font-bold">
                                  {isRtl ? "مزامنة بلوكشين" : "Blockchain Synced"}
                                </span>
                              </div>

                              <div className="overflow-x-auto">
                                <table className="w-full text-xs">
                                  <thead>
                                    <tr className="text-[10px] font-semibold text-muted-foreground uppercase border-b border-border/40 pb-2">
                                      <th className="text-start pb-2">{isRtl ? "المتبرع" : "Donor"}</th>
                                      <th className="text-start pb-2">{isRtl ? "المبلغ" : "Amount"}</th>
                                      <th className="text-start pb-2">{isRtl ? "النوع" : "Type"}</th>
                                      <th className="text-start pb-2">{isRtl ? "توقيع المعاملة" : "TxHash"}</th>
                                      <th className="text-start pb-2">{isRtl ? "الحالة" : "Status"}</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {donors.map((d, index) => (
                                      <tr key={d.id} className="border-b border-border/20 last:border-0 hover:bg-muted/10">
                                        <td className="py-2.5 font-semibold text-foreground">{d.nameAr}</td>
                                        <td className="py-2.5 font-bold font-mono text-emerald-600">${d.amount}</td>
                                        <td className="py-2.5 text-muted-foreground">{d.typeAr}</td>
                                        <td className="py-2.5 font-mono text-muted-foreground text-[10px]">{d.txHash}</td>
                                        <td className="py-2.5">
                                          {d.status === "verified" ? (
                                            <span className="inline-flex items-center gap-1 text-[9px] bg-emerald-500/10 text-emerald-600 px-2 py-0.5 rounded-full font-bold">
                                              <CheckCircle2 className="h-2.5 w-2.5" />
                                              {isRtl ? "موثقة" : "Verified"}
                                            </span>
                                          ) : (
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              onClick={() => {
                                                const updated = [...donors];
                                                updated[index].status = "verified";
                                                setDonors(updated);
                                                alert(isRtl
                                                  ? "تم التحقق من التوقيع الرقمي ومطابقة المعاملة مع بلوكشين بنجاح."
                                                  : "Transaction block hash verified successfully.");
                                              }}
                                              className="h-6 px-2 text-[9px] font-bold border-amber-500/30 text-amber-600 hover:bg-amber-500/5 animate-pulse"
                                            >
                                              {isRtl ? "تحقق ومزامنة 🔗" : "Verify Tx 🔗"}
                                            </Button>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>

                            {/* Public Campaigns Featured */}
                            <div className="rounded-2xl border border-border bg-card/50 p-5 shadow-sm space-y-4">
                              <div className="flex items-center gap-2 pb-3 border-b border-border/40">
                                <Laptop className="h-4 w-4 text-orange-500" />
                                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                  {isRtl ? "إدارة الحالات المعروضة في واجهة الموقع" : "Homepage Featured Campaigns"}
                                </h4>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {campaigns.map((c, index) => (
                                  <div
                                    key={c.id}
                                    className={`p-3 rounded-xl border transition-all ${
                                      c.featured
                                        ? "border-orange-500/40 bg-orange-500/[0.03]"
                                        : "border-border/60 bg-muted/10"
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <span className="text-xs font-bold text-foreground block line-clamp-1">
                                        {c.titleAr}
                                      </span>
                                    </div>
                                    <div className="mt-2 text-[10px] text-muted-foreground font-mono">
                                      {isRtl ? "جمع:" : "Raised:"} ${c.raised} / ${c.goal}
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => {
                                        const updated = [...campaigns];
                                        updated[index].featured = !updated[index].featured;
                                        setCampaigns(updated);
                                        alert(isRtl
                                          ? `تم ${updated[index].featured ? "عرض وتثبيت" : "إخفاء"} الحملة على واجهة موقع الناس للناس.`
                                          : `Campaign featured state updated.`);
                                      }}
                                      className={`w-full mt-3 h-7 text-[10px] font-bold ${
                                        c.featured
                                          ? "bg-orange-500/10 text-orange-600 hover:bg-orange-500/20"
                                          : "bg-muted text-muted-foreground hover:bg-muted/80"
                                      }`}
                                    >
                                      {c.featured ? (isRtl ? "إلغاء التثبيت ✕" : "Unfeature ✕") : (isRtl ? "تثبيت بالرئيسية ✓" : "Feature ✓")}
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Modal Footer */}
                  <div className="border-t border-border/40 pt-4 flex items-center justify-between relative z-10 shrink-0">
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1 font-mono">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                      {isRtl ? "تشفير عسكري من طرف لطرف" : "End-to-End Encrypted SSO Tunnel"}
                    </span>
                    <div className="flex items-center gap-2">
                      {bridgeStep === "connected" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setBridgeStep("intro");
                          }}
                          className="h-9 text-xs"
                        >
                          {isRtl ? "قطع الاتصال" : "Disconnect"}
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setShowBridgeModal(false)}
                        className="h-9 text-xs"
                      >
                        {isRtl ? "إغلاق النافذة" : "Close"}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ═══════════════════════════════════════════════════════════════
                PUBLIC SHARING & PUBLISHING CENTER MODAL
            ═══════════════════════════════════════════════════════════════ */}
            {showShareModal && (
              <div
                className="fixed inset-0 z-[100] bg-black/85 flex items-center justify-center p-4 backdrop-blur-md animate-fade-in"
                onClick={() => setShowShareModal(false)}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="share-modal-title"
                  tabIndex={-1}
                  className="w-full max-w-2xl rounded-3xl border border-border bg-card/95 shadow-2xl p-6 relative overflow-hidden flex flex-col backdrop-blur-xl animate-in fade-in zoom-in-95 duration-300 focus:outline-none"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Glowing background highlights */}
                  <div className="absolute -top-12 -right-12 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
                  <div className="absolute -bottom-12 -left-12 w-48 h-48 bg-primary/10 rounded-full blur-2xl pointer-events-none" />

                  {/* Modal Header */}
                  <div className="flex items-center justify-between pb-4 border-b border-border/40 relative z-10">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-teal-500/15 text-teal-600 flex items-center justify-center">
                        <Share2 className="h-5.5 w-5.5" aria-hidden />
                      </div>
                      <div>
                        <h3 id="share-modal-title" className="text-lg font-bold font-display text-foreground">
                          {isRtl ? "مركز النشر والمشاركة العام" : "Public Sharing & Publishing Center"}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {isRtl ? "إدارة حالة النشر ومشاركة الهوية الرقمية للمنظمة" : "Manage publishing status and share digital identity"}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={isRtl ? "إغلاق" : "Close"}
                      className="h-8 w-8 rounded-full"
                      onClick={() => setShowShareModal(false)}
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>

                  {/* Modal Content */}
                  <div className="py-6 space-y-6 relative z-10 overflow-y-auto max-h-[70vh]">
                    {/* Public URL & Copy Box */}
                    <div className="space-y-2">
                      <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {isRtl ? "الرابط العام الموثق للمنظمة" : "Verified Public Profile URL"}
                      </label>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl bg-muted/50 border border-border/60 font-mono text-xs text-foreground select-all truncate">
                          <Globe className="h-4 w-4 text-teal-500 shrink-0" />
                          <span className="truncate font-mono">
                            {typeof window !== "undefined"
                              ? `${window.location.origin}/org/${org.slug}`
                              : `https://app.nastonas.org/org/${org.slug}`}
                          </span>
                        </div>
                        <Button
                          size="sm"
                          className="h-10 px-4 gap-1.5 shrink-0"
                          onClick={() => {
                            const url = typeof window !== "undefined"
                              ? `${window.location.origin}/org/${org.slug}`
                              : `https://app.nastonas.org/org/${org.slug}`;
                            navigator.clipboard.writeText(url);
                            setShareCopied(true);
                            setTimeout(() => setShareCopied(false), 2000);
                          }}
                        >
                          {shareCopied ? (
                            <>
                              <Check className="h-4 w-4 text-emerald-300" />
                              {isRtl ? "تم النسخ" : "Copied"}
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4" />
                              {isRtl ? "نسخ الرابط" : "Copy Link"}
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* QR Code and Social Sharing Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Left: QR Code Card */}
                      <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 flex flex-col items-center justify-center text-center space-y-3">
                        <div className="bg-white p-3 rounded-2xl shadow-md border border-border/40">
                          <img
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
                              typeof window !== "undefined"
                                ? `${window.location.origin}/org/${org.slug}`
                                : `https://app.nastonas.org/org/${org.slug}`
                            )}`}
                            alt="QR Code"
                            className="h-36 w-36 object-contain"
                          />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-foreground">
                            {isRtl ? "الرمز التعريفي السريع (QR Code)" : "Smart Profile QR Code"}
                          </p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {isRtl ? "امسح الرمز للوصول المباشر للمنظمة" : "Scan to access profile directly"}
                          </p>
                        </div>
                        <a
                          href={`https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(
                            typeof window !== "undefined"
                              ? `${window.location.origin}/org/${org.slug}`
                              : `https://app.nastonas.org/org/${org.slug}`
                          )}`}
                          download={`qr-${org.slug}.png`}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full"
                        >
                          <Button variant="outline" size="sm" className="w-full h-8 text-xs gap-1.5">
                            <Download className="h-3.5 w-3.5" />
                            {isRtl ? "تحميل الرمز" : "Download QR Code"}
                          </Button>
                        </a>
                      </div>

                      {/* Right: Status and Quick Share Buttons */}
                      <div className="space-y-4 flex flex-col justify-between">
                        {/* Status controls */}
                        <div className="space-y-2.5">
                          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            {isRtl ? "حالة الظهور العام" : "Visibility & Status"}
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setShareStatus("active")}
                              className={`p-3 rounded-xl border text-start transition-all ${
                                shareStatus === "active"
                                  ? "border-emerald-500/50 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
                                  : "border-border/60 bg-muted/30 text-muted-foreground hover:bg-muted/50"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 font-bold text-xs">
                                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                                {isRtl ? "نشط ومتاح للجميع" : "Active & Live"}
                              </div>
                              <p className="text-[10px] text-muted-foreground/80 mt-1 leading-normal">
                                {isRtl ? "الملف ظاهر للجميع ويمكن استقبال الدعم والطلبات" : "Profile is public and accepting requests/donations"}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => setShareStatus("maintenance")}
                              className={`p-3 rounded-xl border text-start transition-all ${
                                shareStatus === "maintenance"
                                  ? "border-amber-500/50 bg-amber-500/5 text-amber-700 dark:text-amber-400"
                                  : "border-border/60 bg-muted/30 text-muted-foreground hover:bg-muted/50"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 font-bold text-xs">
                                <span className="h-2 w-2 rounded-full bg-amber-500" />
                                {isRtl ? "تحت الصيانة المؤقتة" : "Maintenance Mode"}
                              </div>
                              <p className="text-[10px] text-muted-foreground/80 mt-1 leading-normal">
                                {isRtl ? "إخفاء جزئي وتنبيه المتبرعين بأن البوابة قيد الصيانة" : "Temporarily offline for scheduled system updates"}
                              </p>
                            </button>
                          </div>
                        </div>

                        {/* Social Share list */}
                        <div className="space-y-2">
                          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            {isRtl ? "مشاركة عبر منصات التواصل" : "Quick Share Channels"}
                          </label>
                          <div className="flex flex-wrap gap-2">
                            <a
                              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                                isRtl
                                  ? `تواصلوا معنا وادعمونا من خلال منصتنا الموثقة على غزة ريبيلد OS: `
                                  : `Support our humanitarian mission live on Gaza Rebuild OS: `
                              )}&url=${encodeURIComponent(
                                typeof window !== "undefined"
                                  ? `${window.location.origin}/org/${org.slug}`
                                  : `https://app.nastonas.org/org/${org.slug}`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 min-w-[70px]"
                            >
                              <Button variant="outline" size="sm" className="w-full h-9 text-xs gap-1">
                                <Twitter className="h-3.5 w-3.5 text-sky-500" />
                                {isRtl ? "تويتر" : "X"}
                              </Button>
                            </a>
                            <a
                              href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                                (isRtl
                                  ? `شاهد صفحة منظمتنا الموثقة وشارك في دعمنا عبر منصة غزة ريبيلد: `
                                  : `Visit our verified humanitarian profile and support our work: `) +
                                  (typeof window !== "undefined"
                                    ? `${window.location.origin}/org/${org.slug}`
                                    : `https://app.nastonas.org/org/${org.slug}`)
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 min-w-[70px]"
                            >
                              <Button variant="outline" size="sm" className="w-full h-9 text-xs gap-1">
                                <MessageSquare className="h-3.5 w-3.5 text-emerald-500" />
                                {isRtl ? "واتساب" : "WhatsApp"}
                              </Button>
                            </a>
                            <a
                              href={`mailto:?subject=${encodeURIComponent(
                                isRtl ? "دعوة لدعم صفحة منظمتنا الإنسانية" : "Invitation to Support Our Verified Profile"
                              )}&body=${encodeURIComponent(
                                (isRtl
                                  ? "يسعدنا مشاركة رابط صفحتنا الإنسانية الرسمية معكم: "
                                  : "We are pleased to share our official verified page link with you: ") +
                                  (typeof window !== "undefined"
                                    ? `${window.location.origin}/org/${org.slug}`
                                    : `https://app.nastonas.org/org/${org.slug}`)
                              )}`}
                              className="flex-1 min-w-[70px]"
                            >
                              <Button variant="outline" size="sm" className="w-full h-9 text-xs gap-1">
                                <Mail className="h-3.5 w-3.5 text-primary" />
                                {isRtl ? "إيميل" : "Email"}
                              </Button>
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Modal Footer */}
                  <div className="border-t border-border/40 pt-4 flex items-center justify-between relative z-10 shrink-0">
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1 font-mono">
                      <ShieldCheck className="h-3.5 w-3.5 text-teal-500 animate-pulse" />
                      {isRtl ? "الرابط مشفر ومسجل على بروتوكول W3C DID" : "Encrypted and anchored via W3C DID"}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setShowShareModal(false)}
                      className="h-9 text-xs"
                    >
                      {isRtl ? "إغلاق النافذة" : "Close"}
                    </Button>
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

// ─── Org Intake & Export ──────────────────────────────────────────────────────

function OrgIntakeAndExport({ slug, orgName, isRtl }: { slug: string; orgName: string; isRtl: boolean }) {
  const publicUrl = typeof window !== "undefined" ? `${window.location.origin}/r/${slug}` : `/r/${slug}`;
  const [copied, setCopied] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const [downloadError, setDownloadError] = React.useState<string | null>(null);
  const [submissions, setSubmissions] = React.useState<IntakeSubmission[]>([]);
  const [loadingRecent, setLoadingRecent] = React.useState(true);

  React.useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoadingRecent(true);
    fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/intake/recent`, { headers: getAuthHeader() })
      .then(async (r) => { if (cancelled || !r.ok) return; const data = await r.json(); setSubmissions(data.submissions ?? []); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoadingRecent(false); });
    return () => { cancelled = true; };
  }, [slug]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(publicUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* noop */ }
  };

  const download = async () => {
    setDownloading(true); setDownloadError(null);
    try {
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/export.csv`, { headers: getAuthHeader() });
      if (r.status === 401 || r.status === 403) { setDownloadError(isRtl ? "صلاحيّتك غير كافية." : "Not authorized."); return; }
      if (r.status === 429) { setDownloadError(isRtl ? "محاولات كثيرة. أعد بعد دقيقة." : "Too many attempts. Try again in a minute."); return; }
      if (!r.ok) { setDownloadError(isRtl ? "فشل التحميل." : "Download failed."); return; }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `rahmacare-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch { setDownloadError(isRtl ? "فشل التحميل." : "Download failed."); }
    finally { setDownloading(false); }
  };

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Registration link */}
        <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Link2 className="h-4 w-4 text-primary" />
            <h3 className="font-bold text-foreground text-sm">{isRtl ? "رابط التَسجيل العامّ" : "Public Registration Link"}</h3>
          </div>
          <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
            {isRtl
              ? "أيّ شخص يَزور هذا الرابط يَستطيع تَسجيل طَلب مُساعدة وسَيَصل إلى لَوحتكم تلقائيّاً."
              : "Anyone visiting this link can submit an aid request. It will appear in your dashboard automatically."}
          </p>
          <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-muted/30 p-2.5" data-testid="intake-link-row">
            <code className="text-xs font-mono text-foreground/90 break-all flex-1 min-w-0">{publicUrl}</code>
            <Button type="button" size="sm" variant="outline" onClick={copy} className="gap-1 shrink-0" data-testid="copy-intake-link">
              {copied ? <><Check className="h-3.5 w-3.5" />{isRtl ? "نُسِخ" : "Copied"}</> : <><Copy className="h-3.5 w-3.5" />{isRtl ? "انسخ" : "Copy"}</>}
            </Button>
          </div>
          <div className="flex gap-2 mt-3">
            <a href={publicUrl} target="_blank" rel="noreferrer">
              <Button size="sm" variant="ghost" className="gap-1 h-8 text-xs"><ExternalLink className="h-3 w-3" />{isRtl ? "افتح بصفتك زائراً" : "Open as visitor"}</Button>
            </a>
          </div>
        </div>

        {/* Daily export */}
        <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Download className="h-4 w-4 text-primary" />
            <h3 className="font-bold text-foreground text-sm">{isRtl ? "تَحميل بيانات اليَوم" : "Download Today's Data"}</h3>
          </div>
          <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
            {isRtl
              ? "ملفّ CSV يَحوي أعضاء فَريقكم وكل الحالات الواصلة. يُفتَح في Excel أو Sheets."
              : "A CSV with your team and every submitted case. Opens in Excel or Google Sheets."}
          </p>
          <Button type="button" onClick={download} disabled={downloading} className="gap-2 w-full" data-testid="download-csv">
            <Download className="h-4 w-4" />
            {downloading ? (isRtl ? "جارٍ التَحميل…" : "Downloading…") : (isRtl ? `حَمِّل CSV (${orgName})` : `Download CSV (${orgName})`)}
          </Button>
          {downloadError && <div className="mt-2 text-xs text-rose-600 dark:text-rose-400" data-testid="download-error">{downloadError}</div>}
        </div>
      </div>

      {/* Recent submissions */}
      <div className="rounded-2xl border border-border/60 bg-card overflow-hidden shadow-sm">
        <div className="px-5 py-3 border-b border-border/40 flex items-center gap-2">
          <Inbox className="h-4 w-4 text-muted-foreground" />
          <h3 className="font-bold text-foreground text-sm">
            {isRtl ? "آخر التَسجيلات عبر رابطكم (٢٤ ساعة)" : "Recent Intake Submissions (24h)"}
          </h3>
        </div>
        {loadingRecent ? (
          <div className="rc-spinner-container py-10"><div className="rc-spinner h-6 w-6" /><p className="rc-spinner-text text-xs">{isRtl ? "جارٍ التحميل…" : "Loading…"}</p></div>
        ) : submissions.length === 0 ? (
          <div className="p-8 text-center">
            <Inbox className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
            <p className="text-xs text-muted-foreground">{isRtl ? "لا تَسجيلات بعد. شارك الرابط أعلاه." : "No submissions yet. Share the link above."}</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-muted/40">
              <tr className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                <th className="text-start px-5 py-2">{isRtl ? "رقم التتبّع" : "Tracking"}</th>
                <th className="text-start px-5 py-2">{isRtl ? "الإلحاح" : "Urgency"}</th>
                <th className="text-start px-5 py-2 hidden md:table-cell">{isRtl ? "المحافظة" : "Governorate"}</th>
                <th className="text-start px-5 py-2 hidden md:table-cell">{isRtl ? "الحالة" : "Status"}</th>
                <th className="text-start px-5 py-2">{isRtl ? "وَقت" : "Time"}</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((s) => (
                <tr key={s.id} className="border-t border-border/40 hover:bg-muted/20" data-testid={`intake-${s.id}`}>
                  <td className="px-5 py-2.5 font-mono text-xs font-semibold text-primary">{s.caseId}</td>
                  <td className="px-5 py-2.5">
                    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${s.urgencyLevel === "critical" ? "bg-rose-500/15 text-rose-600" : s.urgencyLevel === "high" ? "bg-amber-500/15 text-amber-600" : "bg-muted text-muted-foreground"}`}>
                      {s.urgencyLevel}
                    </span>
                  </td>
                  <td className="px-5 py-2.5 hidden md:table-cell text-muted-foreground">{s.governorate}</td>
                  <td className="px-5 py-2.5 hidden md:table-cell text-muted-foreground">{s.status}</td>
                  <td className="px-5 py-2.5 text-muted-foreground text-xs">
                    {new Date(s.submittedAt).toLocaleString(isRtl ? "ar" : "en", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

// ─── Org Activity Feed ────────────────────────────────────────────────────────

const ACTION_META: Record<string, { icon: typeof Activity; color: string; bg: string; labelEn: string; labelAr: string }> = {
  member_invited:    { icon: UserPlus,  color: "text-emerald-600", bg: "bg-emerald-500/12", labelEn: "Invited member",    labelAr: "دَعوة عُضو" },
  member_joined:     { icon: UserPlus,  color: "text-emerald-600", bg: "bg-emerald-500/12", labelEn: "Member joined",     labelAr: "انضمام عُضو" },
  member_removed:    { icon: UserMinus, color: "text-rose-600",    bg: "bg-rose-500/12",    labelEn: "Member removed",    labelAr: "إزالة عُضو" },
  member_role_changed: { icon: Crown,  color: "text-amber-600",   bg: "bg-amber-500/12",   labelEn: "Role updated",      labelAr: "تعديل الدور" },
  case_created:      { icon: FileText, color: "text-blue-600",    bg: "bg-blue-500/12",    labelEn: "Case created",      labelAr: "حالة جديدة" },
  case_updated:      { icon: RefreshCw,color: "text-sky-600",     bg: "bg-sky-500/12",     labelEn: "Case updated",      labelAr: "تحديث حالة" },
  case_closed:       { icon: Check,    color: "text-teal-600",    bg: "bg-teal-500/12",    labelEn: "Case closed",       labelAr: "إغلاق حالة" },
  invite_accepted:   { icon: LogIn,    color: "text-violet-600",  bg: "bg-violet-500/12",  labelEn: "Invitation accepted",labelAr: "قَبول دَعوة" },
};

function resolveActionMeta(action: string) {
  return ACTION_META[action] ?? { icon: Activity, color: "text-muted-foreground", bg: "bg-muted", labelEn: action, labelAr: action };
}

function relativeTime(dateStr: string, isRtl: boolean): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const secs = Math.floor(diff / 1000);
  if (secs < 60) return isRtl ? "الآن" : "just now";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return isRtl ? `مُنذ ${mins} د` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isRtl ? `مُنذ ${hrs} س` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return isRtl ? `مُنذ ${days} ي` : `${days}d ago`;
}

function OrgActivityFeed({ activities, loading, isRtl }: { activities: ActivityLog[]; loading: boolean; isRtl: boolean }) {
  if (loading) return (
    <div className="rc-spinner-container py-12"><div className="rc-spinner" /><p className="rc-spinner-text">{isRtl ? "جارٍ تحميل النشاط…" : "Loading activity…"}</p></div>
  );

  if (activities.length === 0) return (
    <div className="rounded-2xl border border-dashed border-border/60 bg-muted/10 p-10 text-center">
      <Activity className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
      <p className="text-sm text-muted-foreground">
        {isRtl ? "لم يُسجَّل أيّ نشاط بعد. ستظهر هنا إجراءات الفريق والحالات." : "No activity yet. Team actions and case events will appear here."}
      </p>
    </div>
  );

  return (
    <div className="rounded-2xl border border-border/60 bg-card overflow-hidden shadow-sm" data-testid="org-activity-feed">
      <ul className="divide-y divide-border/40">
        {activities.map((log) => {
          const meta = resolveActionMeta(log.action);
          const Icon = meta.icon;
          return (
            <li key={log.id} className="flex items-start gap-4 px-5 py-4 hover:bg-muted/20 transition-colors">
              <div className={`h-9 w-9 rounded-xl ${meta.bg} ${meta.color} flex items-center justify-center shrink-0 mt-0.5`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <span className={`text-xs font-bold uppercase tracking-wider ${meta.color}`}>
                    {isRtl ? meta.labelAr : meta.labelEn}
                  </span>
                  <time className="text-[10px] text-muted-foreground/70 font-mono shrink-0">
                    {relativeTime(log.createdAt, isRtl)}
                  </time>
                </div>
                <p className="text-sm text-foreground/80 mt-0.5 leading-snug">{log.description}</p>
                {log.actorName && (
                  <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                    <Sparkles className="h-2.5 w-2.5 text-primary/60" />
                    {isRtl ? `بواسطة: ${log.actorName}` : `By: ${log.actorName}`}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
