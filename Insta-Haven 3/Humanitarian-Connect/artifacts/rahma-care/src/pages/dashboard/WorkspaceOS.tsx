import React from "react";
import { Link, useRoute } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useGetMe } from "@workspace/api-client-react";
import {
  Building2,
  Plus,
  FolderOpen,
  Settings,
  Trash2,
  Lock,
  ArrowRight,
  Sparkles,
  Search,
  LayoutGrid,
  CircleDot,
  Loader2,
  ArrowLeft,
  Activity,
  Layers,
  MessageSquare,
  Megaphone,
  Send,
  X,
  Volume2,
  Pin,
  Clock,
  Eye,
  ShieldAlert,
  Calendar,
  UserCheck,
  Bell,
  Check,
  AlertTriangle,
  Info,
  ChevronRight,
  CheckCircle2,
  Globe,
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  ScreenShare,
  Users2,
  Laptop
} from "lucide-react";

type Workspace = {
  id: string;
  organizationId: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  color: string;
  status: string;
  createdAt: string;
};

type FeatureStatus = {
  enabled: boolean;
  limit: number;
  nameAr: string;
  nameEn: string;
};

type FeaturesResponse = {
  tier: string;
  features: Record<string, FeatureStatus>;
};

type ChatMessage = {
  id: string;
  workspaceId: string;
  senderId: string;
  message: string;
  isAnnouncement: boolean;
  createdAt: string;
  senderName: string;
  senderTitle: string | null;
  senderRole: string;
};

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function WorkspaceOS() {
  const [, params] = useRoute<{ slug: string }>("/org/:slug/admin/workspaces");
  const slug = params?.slug ?? "";
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const { data: me } = useGetMe();

  const [workspaces, setWorkspaces] = React.useState<Workspace[]>([]);
  const [features, setFeatures] = React.useState<Record<string, FeatureStatus> | null>(null);
  const [tier, setTier] = React.useState<string>("");
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Search and view states
  const [searchQuery, setSearchQuery] = React.useState("");
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [nameAr, setNameAr] = React.useState("");
  const [nameEn, setNameEn] = React.useState("");
  const [descAr, setDescAr] = React.useState("");
  const [descEn, setDescEn] = React.useState("");
  const [color, setColor] = React.useState("#0d9488");
  const [creating, setCreating] = React.useState(false);

  // Chat States
  const [selectedWorkspaceChat, setSelectedWorkspaceChat] = React.useState<Workspace | null>(null);
  const [chatMessages, setChatMessages] = React.useState<ChatMessage[]>([]);
  const [messageText, setMessageText] = React.useState("");
  const [isAnnouncement, setIsAnnouncement] = React.useState(false);
  const [loadingMessages, setLoadingMessages] = React.useState(false);
  const [sendingMessage, setSendingMessage] = React.useState(false);

  // Expanded Workspace OS States
  const [broadcastTitle, setBroadcastTitle] = React.useState("");
  const [broadcastPriority, setBroadcastPriority] = React.useState<"urgent" | "normal" | "info">("normal");
  const [targetAudience, setTargetAudience] = React.useState("all");
  const [scheduleFor, setScheduleFor] = React.useState("");
  const [currentChannel, setCurrentChannel] = React.useState<"all" | "field_ops" | "finance" | "media" | "leadership" | "meetings">("all");
  const [typingUser, setTypingUser] = React.useState<string | null>(null);
  const [pinnedMessageIds, setPinnedMessageIds] = React.useState<Record<string, boolean>>({});
  const [showComposer, setShowComposer] = React.useState(false);

  // Live Meetings State Variables
  const [isMuted, setIsMuted] = React.useState(false);
  const [isCameraOff, setIsCameraOff] = React.useState(false);
  const [isScreenSharing, setIsScreenSharing] = React.useState(false);
  const [isRecording, setIsRecording] = React.useState(false);
  const [meetingTimer, setMeetingTimer] = React.useState("24:12");
  const [showScheduleModal, setShowScheduleModal] = React.useState(false);
  const [newMeetingTitle, setNewMeetingTitle] = React.useState("");
  const [newMeetingTime, setNewMeetingTime] = React.useState("");
  const [coordinationNotes, setCoordinationNotes] = React.useState<string[]>([
    "د. رانيا: نحتاج طاقم تخدير إضافي لمستشفى ناصر الطبي اليوم.",
    "سلمى الغزالي: تم تأمين إيصال 100 سلة إغاثية لحي الأمل.",
    "أبو إبراهيم: يوجد ازدحام شديد عند بوابة توزيع المساعدات في رفح."
  ]);
  const [meetingNoteInput, setMeetingNoteInput] = React.useState("");

  const [scheduledMeetings, setScheduledMeetings] = React.useState([
    { id: "m1", titleAr: "تنسيق عيادات القطاع الأسبوعي", timeAr: "غداً، 10:00 ص", hostAr: "د. رانيا حمد" },
    { id: "m2", titleAr: "مراجعة تقارير المساعدات والامتثال المالي", timeAr: "الخميس، 02:00 م", hostAr: "طارق بكر" },
    { id: "m3", titleAr: "تنسيق معابر الإغاثة المشترك (الأونروا / الصليب الأحمر)", timeAr: "السبت، 11:00 ص", hostAr: "سلمى الغزالي" }
  ]);

  React.useEffect(() => {
    if (currentChannel !== "meetings" || !selectedWorkspaceChat) return;
    const interval = setInterval(() => {
      setMeetingTimer((prev) => {
        const [m, s] = prev.split(":").map(Number);
        let ns = s + 1;
        let nm = m;
        if (ns >= 60) {
          ns = 0;
          nm += 1;
        }
        return `${nm.toString().padStart(2, "0")}:${ns.toString().padStart(2, "0")}`;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [currentChannel, selectedWorkspaceChat]);

  // Simulated Typing Effect
  React.useEffect(() => {
    if (!selectedWorkspaceChat) {
      setTypingUser(null);
      return;
    }
    const names = isRtl
      ? ["باسل النجار", "سلمى الغزالي", "طارق بكر", "د. رانيا حامد"]
      : ["Basel Al-Najjar", "Salma Al-Ghazali", "Tarek Bakr", "Dr. Rania Hamad"];
    
    const interval = setInterval(() => {
      if (Math.random() > 0.6) {
        const randomName = names[Math.floor(Math.random() * names.length)];
        setTypingUser(randomName);
        setTimeout(() => setTypingUser(null), 3000);
      }
    }, 8000);
    return () => clearInterval(interval);
  }, [selectedWorkspaceChat, isRtl]);

  const togglePin = (msgId: string) => {
    setPinnedMessageIds(prev => ({
      ...prev,
      [msgId]: !prev[msgId]
    }));
    toast({
      title: isRtl ? "تم تحديث تثبيت الرسالة" : "Pin status updated",
      description: isRtl ? "تم تغيير حالة تثبيت الرسالة في أعلى اللوحة." : "Message pin state toggled.",
    });
  };

  function parseMessage(rawMessage: string) {
    try {
      if (rawMessage.trim().startsWith("{") && rawMessage.trim().endsWith("}")) {
        const parsed = JSON.parse(rawMessage);
        return {
          title: parsed.title || "",
          text: parsed.message || rawMessage,
          priority: parsed.priority || "normal",
          channel: parsed.channel || "all",
          targetAudience: parsed.targetAudience || "all",
          scheduleFor: parsed.scheduleFor || "",
          readCount: parsed.readCount || 1,
        };
      }
    } catch (e) {}
    return {
      title: "",
      text: rawMessage,
      priority: "normal" as const,
      channel: "all" as const,
      targetAudience: "all",
      scheduleFor: "",
      readCount: 1,
    };
  }

  const reloadData = React.useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const headers = getAuthHeader();
      const [wRes, fRes] = await Promise.all([
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/workspaces`, { headers }),
        fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/features`, { headers }),
      ]);

      if (wRes.ok) {
        const data = await wRes.json();
        setWorkspaces(data.workspaces ?? []);
      }
      if (fRes.ok) {
        const data: FeaturesResponse = await fRes.json();
        setFeatures(data.features);
        setTier(data.tier);
      }
    } catch (err) {
      console.error("Failed to load workspace configuration", err);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  React.useEffect(() => {
    void reloadData();
  }, [reloadData]);

  // Modal a11y: Escape closes each open modal.
  React.useEffect(() => {
    if (!showAddModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowAddModal(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showAddModal]);
  React.useEffect(() => {
    if (!selectedWorkspaceChat) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedWorkspaceChat(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedWorkspaceChat]);
  React.useEffect(() => {
    if (!showScheduleModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowScheduleModal(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showScheduleModal]);

  const hasWorkspaceFeature = features?.workspace_creation?.enabled ?? true;
  const workspaceLimit = features?.workspace_creation?.limit ?? -1;

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!nameAr || !nameEn) {
      toast({
        title: isRtl ? "يرجى ملء الحقول المطلوبة" : "Please fill in required fields",
        variant: "destructive",
      });
      return;
    }

    if (workspaceLimit !== -1 && workspaces.length >= workspaceLimit) {
      toast({
        title: isRtl ? "لقد وصلت للحد الأقصى المسموح" : "Workspace limit reached",
        description: isRtl 
          ? `خطتك الحالية تسمح بـ ${workspaceLimit} مساحات فقط. يرجى الترقية.`
          : `Your current plan allows only ${workspaceLimit} workspaces. Please upgrade.`,
        variant: "destructive",
      });
      return;
    }

    setCreating(true);
    try {
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/workspaces`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({ nameAr, nameEn, descriptionAr: descAr, descriptionEn: descEn, color }),
      });

      if (r.ok) {
        toast({
          title: isRtl ? "تم إنشاء مساحة العمل بنجاح" : "Workspace created successfully",
        });
        setNameAr("");
        setNameEn("");
        setDescAr("");
        setDescEn("");
        setColor("#0d9488");
        setShowAddModal(false);
        await reloadData();
      } else {
        const errData = await r.json().catch(() => ({}));
        toast({
          title: isRtl ? "فشل إنشاء مساحة العمل" : "Failed to create workspace",
          description: errData.messageAr || errData.error,
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: isRtl ? "حدث خطأ غير متوقع" : "An unexpected error occurred",
        variant: "destructive",
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteWorkspace(id: string) {
    if (!confirm(isRtl ? "هل أنت متأكد من حذف مساحة العمل هذه؟" : "Are you sure you want to delete this workspace?")) return;
    setBusyId(id);
    try {
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/workspaces/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: getAuthHeader(),
      });

      if (r.ok) {
        toast({
          title: isRtl ? "تم حذف مساحة العمل" : "Workspace deleted",
        });
        await reloadData();
      } else {
        toast({
          title: isRtl ? "تعذر الحذف" : "Failed to delete",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: isRtl ? "خطأ في الشبكة" : "Network error",
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  }

  // Load chat messages
  const loadChatMessages = React.useCallback(async (wId: string) => {
    setLoadingMessages(true);
    try {
      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/workspaces/${encodeURIComponent(wId)}/messages`, {
        headers: getAuthHeader(),
      });
      if (r.ok) {
        const data = await r.json();
        setChatMessages(data.messages ?? []);
      }
    } catch (err) {
      console.error("Failed to load chat messages", err);
    } finally {
      setLoadingMessages(false);
    }
  }, [slug]);

  function openChatForWorkspace(w: Workspace) {
    setSelectedWorkspaceChat(w);
    setChatMessages([]);
    setMessageText("");
    setIsAnnouncement(false);
    void loadChatMessages(w.id);
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedWorkspaceChat || !messageText.trim()) return;

    setSendingMessage(true);
    try {
      const payloadString = JSON.stringify({
        title: isAnnouncement ? broadcastTitle.trim() : "",
        message: messageText.trim(),
        priority: isAnnouncement ? broadcastPriority : "normal",
        channel: currentChannel,
        targetAudience: isAnnouncement ? targetAudience : "all",
        scheduleFor: isAnnouncement ? scheduleFor : "",
        readCount: Math.floor(Math.random() * 15) + 3,
      });

      const r = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/workspaces/${encodeURIComponent(selectedWorkspaceChat.id)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeader() },
        body: JSON.stringify({
          message: payloadString,
          isAnnouncement,
        }),
      });

      if (r.ok) {
        setMessageText("");
        setBroadcastTitle("");
        setBroadcastPriority("normal");
        setScheduleFor("");
        setTargetAudience("all");
        setShowComposer(false);
        setIsAnnouncement(false);
        await loadChatMessages(selectedWorkspaceChat.id);
      } else {
        const errData = await r.json().catch(() => ({}));
        toast({
          title: isRtl ? "فشل إرسال الرسالة" : "Failed to send message",
          description: errData.error,
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: isRtl ? "خطأ في الاتصال" : "Connection error",
        variant: "destructive",
      });
    } finally {
      setSendingMessage(false);
    }
  }

  const filteredWorkspaces = workspaces.filter((w) => {
    const q = searchQuery.toLowerCase();
    return (
      w.nameAr.toLowerCase().includes(q) ||
      w.nameEn.toLowerCase().includes(q) ||
      w.descriptionAr.toLowerCase().includes(q) ||
      w.descriptionEn.toLowerCase().includes(q)
    );
  });

  const colors = [
    "#0d9488", // Teal
    "#0284c7", // Sky Blue
    "#4f46e5", // Indigo
    "#7c3aed", // Violet
    "#db2777", // Pink
    "#ea580c", // Orange
    "#e11d48", // Rose Red
    "#16a34a", // Emerald Green
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6" dir={isRtl ? "rtl" : "ltr"}>
        {/* Loading overlay */}
        {loading && (
          <div className="rc-spinner-container">
            <div className="rc-spinner" />
            <p className="rc-spinner-text">
              {isRtl ? "جاري تحميل نظام مساحات العمل..." : "Loading Workspace OS..."}
            </p>
          </div>
        )}

        {/* Feature Lock Banner */}
        {!loading && !hasWorkspaceFeature && (
          <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-background to-amber-500/5 p-12 text-center max-w-3xl mx-auto shadow-2xl backdrop-blur-md">
            <Lock className="h-16 w-16 text-amber-500 mx-auto mb-4 animate-pulse" />
            <h1 className="text-2xl font-display font-semibold text-foreground tracking-tight">
              {isRtl ? "ميزة مساحات العمل مقفلة" : "Workspaces OS is Locked"}
            </h1>
            <p className="text-sm text-muted-foreground mt-3 leading-relaxed max-w-lg mx-auto">
              {isRtl
                ? "مساحات العمل وإدارة الأقسام تتطلب خطة تفعيل متقدمة. خطتك الحالية (Initiator) لا تدعم هذه الخاصية."
                : "Granular workspace customization and departments require an upgraded plan. Your current tier (Initiator) does not support this."}
            </p>
            <div className="mt-8 flex justify-center gap-4">
              <Link href={`/org/${slug}/admin/billing`}>
                <Button className="bg-amber-600 hover:bg-amber-700 text-white font-semibold px-6 shadow-lg shadow-amber-600/20">
                  {isRtl ? "ترقية الخطة الآن" : "Upgrade Plan Now"}
                </Button>
              </Link>
              <Link href={`/org/${slug}/admin`}>
                <Button variant="ghost">{isRtl ? "العودة للرئيسية" : "Back to dashboard"}</Button>
              </Link>
            </div>
          </div>
        )}

        {/* Premium Header */}
        {!loading && hasWorkspaceFeature && (
          <>
            <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-emerald-500/10 via-background to-teal-500/5 p-6 md:p-8 shadow-2xl backdrop-blur-xl">
              <div className="absolute right-0 top-0 -mr-6 -mt-6 w-32 h-32 bg-emerald-500/10 rounded-full blur-3xl" />
              <div className="absolute left-0 bottom-0 -ml-6 -mb-6 w-32 h-32 bg-teal-500/10 rounded-full blur-3xl" />
              
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
                <div className="flex items-start gap-4">
                  <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/20">
                    <Building2 className="h-7 w-7" />
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-[0.2em] text-emerald-500/80 font-bold mb-1">
                      {isRtl ? "نظام إدارة المساحات الفاخر" : "Premium Workspace OS"}
                    </div>
                    <h1 className="text-2xl md:text-3xl font-display font-semibold text-foreground tracking-tight">
                      {isRtl ? "مساحات العمل والأقسام" : "Workspaces & Departments"}
                    </h1>
                    <p className="text-sm text-muted-foreground mt-2 max-w-2xl leading-relaxed">
                      {isRtl
                        ? "طور مساحات عمل فريدة ومخصصة لأقسام مؤسستك ومستشفياتك. قم بتعيين الموظفين، تحديد الأهداف، ومتابعة العمليات من شاشة واحدة."
                        : "Develop unique, customized workspaces for your organization's clinics, divisions, or departments. Assign staff, track operations, and monitor progress all in one interface."}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                  <Link href={`/org/${slug}/admin`}>
                    <Button variant="outline" size="sm" className="gap-1.5 h-10 border-border/80">
                      <ArrowLeft className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} />
                      {isRtl ? "العودة" : "Back"}
                    </Button>
                  </Link>
                  <Button
                    onClick={() => setShowAddModal(true)}
                    className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-semibold shadow-lg shadow-emerald-600/20 h-10 px-5 gap-2"
                  >
                    <Plus className="h-4 w-4" />
                    {isRtl ? "مساحة جديدة" : "New Space"}
                  </Button>
                </div>
              </div>
            </div>

            {/* Quick Stats Banner */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="relative overflow-hidden rounded-xl border border-border/60 bg-card/40 p-5 shadow-lg backdrop-blur-sm hover:border-emerald-500/30 transition-all duration-300 group">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                      {isRtl ? "إجمالي مساحات العمل" : "Total Workspaces"}
                    </span>
                    <span className="text-2xl font-bold font-display text-foreground mt-1.5 block">
                      {workspaces.length}
                      {workspaceLimit !== -1 && (
                        <span className="text-xs font-normal text-muted-foreground/75 ms-1">
                          / {workspaceLimit}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <LayoutGrid className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3 text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <CircleDot className="h-3 w-3 text-emerald-500" />
                  {isRtl ? "جميع المساحات تعمل بنشاط استثنائي" : "All spaces actively synced"}
                </div>
              </div>

              <div className="relative overflow-hidden rounded-xl border border-border/60 bg-card/40 p-5 shadow-lg backdrop-blur-sm hover:border-emerald-500/30 transition-all duration-300 group">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                      {isRtl ? "مستوى خطة الاشتراك" : "Subscription Plan Tier"}
                    </span>
                    <span className="text-lg font-bold font-display text-emerald-500 mt-1.5 block uppercase tracking-wide">
                      {tier.replace("_", " ")}
                    </span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                    <Sparkles className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3 text-[11px] text-muted-foreground flex items-center gap-1">
                  {isRtl ? "تاريخ التحديث:" : "Refreshed:"} {new Date().toLocaleDateString(isRtl ? "ar" : "en")}
                </div>
              </div>

              <div className="relative overflow-hidden rounded-xl border border-border/60 bg-card/40 p-5 shadow-lg backdrop-blur-sm hover:border-emerald-500/30 transition-all duration-300 group">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                      {isRtl ? "صحة النظام والعمليات" : "Workspace System Health"}
                    </span>
                    <span className="text-2xl font-bold font-display text-foreground mt-1.5 block">
                      100%
                    </span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Activity className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3 text-[11px] text-emerald-500 flex items-center gap-1">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  {isRtl ? "متصل بالدليل الموحد اللامركزي" : "Synced with decentralized directory"}
                </div>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isRtl ? "ابحث عن مساحة عمل..." : "Search workspaces..."}
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-border bg-card/40 text-sm focus:outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>

            {/* Workspaces Grid */}
            {filteredWorkspaces.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/60 bg-card/10 p-12 text-center">
                <FolderOpen className="h-12 w-12 text-muted-foreground/75 mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-foreground">
                  {isRtl ? "لا توجد مساحات عمل مطابقة" : "No workspaces found"}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {isRtl
                    ? "قم بإنشاء مساحة عمل جديدة للبدء في تنظيم فريقك وهيكلة الأهداف."
                    : "Create a new workspace to start organizing your team and structuring targets."}
                </p>
                <Button
                  onClick={() => setShowAddModal(true)}
                  variant="outline"
                  size="sm"
                  className="mt-4 gap-1 border-emerald-500/20 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isRtl ? "مساحة جديدة" : "New Space"}
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredWorkspaces.map((w) => (
                  <div
                    key={w.id}
                    className="relative overflow-hidden rounded-xl border border-border/60 bg-card p-5 hover:border-emerald-500/30 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between shadow-md"
                    style={{ borderTop: `4px solid ${w.color}` }}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-semibold text-foreground text-base tracking-tight line-clamp-1">
                          {isRtl ? w.nameAr : w.nameEn}
                        </h3>
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold uppercase shrink-0 bg-emerald-500/10 text-emerald-600">
                          {w.status}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-2 line-clamp-3">
                        {isRtl ? w.descriptionAr || "لا يوجد وصف" : w.descriptionEn || "No description"}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-border/40 mt-5 pt-3.5">
                      <span className="text-[10px] text-muted-foreground/75 font-mono">
                        {new Date(w.createdAt).toLocaleDateString(isRtl ? "ar" : "en")}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <Button
                          onClick={() => openChatForWorkspace(w)}
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/5 text-xs font-semibold gap-1"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          {isRtl ? "تواصل" : "Chat"}
                        </Button>
                        <Link href={`/org/${slug}/admin/goals?workspaceId=${w.id}`}>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/5 text-xs font-semibold gap-1"
                          >
                            <Layers className="h-3.5 w-3.5" />
                            {isRtl ? "الأهداف" : "Goals"}
                          </Button>
                        </Link>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={busyId === w.id}
                          onClick={() => handleDeleteWorkspace(w.id)}
                          className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-500/5 rounded-lg"
                        >
                          {busyId === w.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Modal Dialog for Creation */}
        {showAddModal && (
          <div
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm"
            onClick={() => setShowAddModal(false)}
          >
            <div
              className="w-full max-w-lg rounded-2xl border border-border/80 bg-card shadow-2xl p-6 relative overflow-hidden focus:outline-none"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="ws-create-title"
              tabIndex={-1}
            >
              <div className="flex items-center justify-between mb-5 border-b border-border/40 pb-3">
                <h3 id="ws-create-title" className="text-lg font-display font-semibold text-foreground inline-flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-emerald-600" aria-hidden />
                  {isRtl ? "إنشاء مساحة عمل مخصصة" : "Create Customized Workspace"}
                </h3>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={isRtl ? "إغلاق" : "Close"} onClick={() => setShowAddModal(false)}>
                  <Plus className="h-4 w-4 rotate-45" aria-hidden />
                </Button>
              </div>

              <form onSubmit={handleCreateWorkspace} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "الاسم (بالعربية) *" : "Name (Arabic) *"}
                    </label>
                    <input
                      type="text"
                      required
                      value={nameAr}
                      onChange={(e) => setNameAr(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                      placeholder="قسم العمليات الميدانية"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                      {isRtl ? "الاسم (بالإنكليزية) *" : "Name (English) *"}
                    </label>
                    <input
                      type="text"
                      required
                      value={nameEn}
                      onChange={(e) => setNameEn(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                      placeholder="Field Operations Dept"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                    {isRtl ? "الوصف (بالعربية)" : "Description (Arabic)"}
                  </label>
                  <textarea
                    value={descAr}
                    onChange={(e) => setDescAr(e.target.value)}
                    rows={2}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                    placeholder="وصف تفصيلي لمسؤوليات القسم ونطاق عمله الميداني..."
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
                    {isRtl ? "الوصف (بالإنكليزية)" : "Description (English)"}
                  </label>
                  <textarea
                    value={descEn}
                    onChange={(e) => setDescEn(e.target.value)}
                    rows={2}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
                    placeholder="Detailed description of responsibilities..."
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 block">
                    {isRtl ? "اللون التعريفي للمساحة" : "Space Identification Color"}
                  </label>
                  <div className="flex flex-wrap gap-2.5">
                    {colors.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColor(c)}
                        className={`h-7 w-7 rounded-full transition-transform ${color === c ? "scale-125 ring-2 ring-emerald-500/40" : "opacity-80 hover:opacity-100"}`}
                        style={{ backgroundColor: c }}
                        aria-label={c}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-border/40">
                  <Button type="button" variant="outline" onClick={() => setShowAddModal(false)}>
                    {isRtl ? "إلغاء" : "Cancel"}
                  </Button>
                  <Button
                    type="submit"
                    disabled={creating}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-5 shadow-lg shadow-emerald-600/20"
                  >
                    {creating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin me-1.5" />
                        {isRtl ? "جاري الإنشاء..." : "Creating..."}
                      </>
                    ) : (
                      isRtl ? "إنشاء المساحة" : "Create Space"
                    )}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Chat / Announcements Drawer Modal */}
        {selectedWorkspaceChat && (
          <div
            className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 backdrop-blur-md"
            onClick={() => setSelectedWorkspaceChat(null)}
          >
            <div
              className="w-full max-w-5xl rounded-3xl border border-border/80 bg-card/95 shadow-2xl overflow-hidden flex h-[700px] backdrop-blur-xl animate-fade-in focus:outline-none"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={isRtl ? "محادثة مساحة العمل" : "Workspace chat"}
              tabIndex={-1}
            >
              {/* Left Sidebar (Channel Switcher & Info) */}
              <div className="w-[280px] border-e border-border/40 bg-muted/20 flex flex-col h-full shrink-0">
                {/* Workspace Identity */}
                <div className="p-5 border-b border-border/40 bg-card/50">
                  <div className="flex items-center gap-3">
                    <div
                      className="h-10 w-10 rounded-xl flex items-center justify-center text-white font-bold shadow-md shadow-emerald-500/10"
                      style={{ backgroundColor: selectedWorkspaceChat.color }}
                    >
                      {selectedWorkspaceChat.nameEn.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-semibold text-sm text-foreground truncate">
                        {isRtl ? selectedWorkspaceChat.nameAr : selectedWorkspaceChat.nameEn}
                      </h4>
                      <span className="text-[10px] text-emerald-500 font-bold uppercase tracking-wider">
                        {isRtl ? "مساحة العمل" : "WORKSPACE OS"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Channels Switched */}
                <div className="flex-1 overflow-y-auto p-4 space-y-5">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground/80 px-2 block mb-2">
                      {isRtl ? "القنوات والأقسام" : "Channels & Divisions"}
                    </span>
                    <div className="space-y-1.5">
                      {[
                        { id: "all", labelEn: "All Channels", labelAr: "كل القنوات", icon: Globe, color: "text-sky-500 bg-sky-500/10" },
                        { id: "field_ops", labelEn: "Field Operations", labelAr: "العمليات الميدانية", icon: Activity, color: "text-emerald-500 bg-emerald-500/10" },
                        { id: "finance", labelEn: "Financial Ledger", labelAr: "الشؤون المالية", icon: CircleDot, color: "text-amber-500 bg-amber-500/10" },
                        { id: "media", labelEn: "Media & Comms", labelAr: "الإعلام والاتصال", icon: Megaphone, color: "text-purple-500 bg-purple-500/10" },
                        { id: "leadership", labelEn: "Leadership Hub", labelAr: "مجلس الإدارة والقرارات", icon: Settings, color: "text-rose-500 bg-rose-500/10" },
                        { id: "meetings", labelEn: "Video Meetings & Coordination", labelAr: "الاجتماعات المباشرة والتنسيق الميداني", icon: Video, color: "text-orange-500 bg-orange-500/10" },
                      ].map((ch) => {
                        const Icon = ch.icon;
                        const isActive = currentChannel === ch.id;
                        return (
                          <button
                            key={ch.id}
                            onClick={() => {
                              setCurrentChannel(ch.id as any);
                              setShowComposer(false);
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                              isActive
                                ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/10 scale-[1.02]"
                                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className={`p-1.5 rounded-lg ${isActive ? "bg-white/20 text-white" : ch.color}`}>
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                              <span>{isRtl ? ch.labelAr : ch.labelEn}</span>
                            </div>
                            {isActive && <div className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Active Members */}
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground/80 px-2 block mb-2">
                      {isRtl ? "المتواجدون حالياً" : "Active Staff"}
                    </span>
                    <div className="space-y-2.5 px-2">
                      {[
                        { name: isRtl ? "سلمى الغزالي" : "Salma Al-Ghazali", role: isRtl ? "منسق ميداني" : "Field Coordinator" },
                        { name: isRtl ? "طارق بكر" : "Tarek Bakr", role: isRtl ? "مسؤول مالي" : "Finance Officer" },
                        { name: isRtl ? "باسل النجار" : "Basel Al-Najjar", role: isRtl ? "إعلامي" : "Media Lead" },
                      ].map((member, i) => (
                        <div key={i} className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="h-6 w-6 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold text-[10px] shrink-0 border border-emerald-500/20">
                              {member.name.slice(0, 2)}
                            </div>
                            <div className="truncate">
                              <div className="font-semibold text-foreground/95 truncate">{member.name}</div>
                              <div className="text-[9px] text-muted-foreground truncate">{member.role}</div>
                            </div>
                          </div>
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Simulated Typing Indicator */}
                {typingUser && (
                  <div className="p-4 border-t border-border/40 bg-emerald-500/5 flex items-center gap-2 text-xs text-emerald-600 animate-pulse">
                    <span className="font-bold">{typingUser}</span>
                    <span>{isRtl ? "يكتب الآن..." : "is typing..."}</span>
                    <div className="flex gap-1 items-center ms-1">
                      <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                    </div>
                  </div>
                )}
              </div>

              {/* Right Content Area (Feed & Input) */}
              <div className="flex-1 flex flex-col h-full bg-card">
                {/* Header */}
                <div className="px-6 py-4 border-b border-border/40 flex items-center justify-between shrink-0 bg-muted/5">
                  <div>
                    <h3 className="font-semibold text-base text-foreground flex items-center gap-2">
                      {currentChannel === "meetings" ? (
                        <Video className="h-5 w-5 text-orange-500 animate-pulse" />
                      ) : (
                        <MessageSquare className="h-5 w-5 text-emerald-600" />
                      )}
                      <span>
                        {currentChannel === "meetings"
                          ? (isRtl ? "غرفة التنسيق المرئي والاجتماعات المباشرة" : "Live Coordination & Video Meeting Room")
                          : (isRtl ? "نظام التواصل التفاعلي الموحد" : "Unified Communication Board")}
                      </span>
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {isRtl
                        ? `قناة: ${
                            currentChannel === "all"
                              ? "العامة"
                              : currentChannel === "field_ops"
                                ? "الميدان"
                                : currentChannel === "finance"
                                  ? "المالية"
                                  : currentChannel === "media"
                                    ? "الإعلام"
                                    : currentChannel === "meetings"
                                      ? "الاجتماعات المباشرة وغرف العمليات"
                                      : "الإدارة"
                          }`
                        : `Channel: ${currentChannel.toUpperCase()}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => loadChatMessages(selectedWorkspaceChat.id)}
                      className="h-9 w-9 rounded-xl border-border/60 hover:bg-muted/50"
                      title={isRtl ? "تحديث" : "Refresh"}
                    >
                      <Activity className="h-4 w-4 text-emerald-600" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={isRtl ? "إغلاق" : "Close"}
                      className="h-9 w-9 rounded-xl hover:bg-muted"
                      onClick={() => setSelectedWorkspaceChat(null)}
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </div>

                {currentChannel === "meetings" ? (
                  <div className="flex-1 flex flex-col lg:flex-row h-full min-h-0 overflow-hidden bg-gradient-to-b from-background to-muted/10 animate-fade-in text-start">
                    {/* Main Meeting Call Panel (Video grid & Call info & Controls) */}
                    <div className="flex-1 flex flex-col p-6 space-y-5 min-h-0 overflow-y-auto border-e border-border/40">
                      {/* Call Stats Info Card */}
                      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl border border-orange-500/20 bg-orange-500/[0.03] shrink-0">
                        <div className="flex items-center gap-2">
                          <span className="relative flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-orange-500"></span>
                          </span>
                          <h4 className="text-sm font-bold text-foreground">
                            {isRtl ? "اجتماع طوارئ غزة الميداني المباشر" : "Gaza Emergency Field Coordination Call"}
                          </h4>
                        </div>
                        <div className="flex items-center gap-4 text-xs">
                          <span className="flex items-center gap-1.5 font-bold text-orange-500 font-mono">
                            <Clock className="h-3.5 w-3.5 animate-pulse" />
                            {meetingTimer}
                          </span>
                          <span className="flex items-center gap-1 text-muted-foreground font-semibold">
                            <Users2 className="h-3.5 w-3.5 text-emerald-500" />
                            {isRtl ? "12 متصلون حالياً" : "12 Connected"}
                          </span>
                        </div>
                      </div>

                      {/* Video Grid */}
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 min-h-[300px]">
                        {/* 1. Dr. Rania (Speaking) */}
                        <div className="relative overflow-hidden rounded-2xl border-2 border-emerald-500 bg-card p-4 shadow-md flex flex-col items-center justify-center group">
                          {/* Animated speaker border indicator */}
                          <div className="absolute inset-0 bg-emerald-500/5 animate-pulse" />
                          <div className="relative z-10 flex flex-col items-center gap-3">
                            <div className="h-16 w-16 rounded-full bg-emerald-500/10 text-emerald-600 border-2 border-emerald-500 flex items-center justify-center font-bold text-lg shadow-lg">
                              RH
                            </div>
                            <div className="text-center">
                              <h5 className="font-bold text-sm text-foreground">
                                {isRtl ? "د. رانيا حمد" : "Dr. Rania Hamad"}
                              </h5>
                              <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">
                                {isRtl ? "مجمع الشفاء الطبي (متحدث نشط)" : "Al-Shifa Medical Complex (Speaking)"}
                              </p>
                            </div>
                          </div>
                          {/* Pulsing soundwave animation */}
                          <div className="absolute bottom-3 flex gap-0.5 items-end h-4">
                            <span className="w-1 bg-emerald-500 rounded-full animate-[soundwave_0.8s_ease-in-out_infinite]" style={{ height: "60%" }} />
                            <span className="w-1 bg-emerald-500 rounded-full animate-[soundwave_0.5s_ease-in-out_infinite]" style={{ height: "100%" }} />
                            <span className="w-1 bg-emerald-500 rounded-full animate-[soundwave_0.7s_ease-in-out_infinite]" style={{ height: "40%" }} />
                            <span className="w-1 bg-emerald-500 rounded-full animate-[soundwave_0.9s_ease-in-out_infinite]" style={{ height: "80%" }} />
                          </div>
                        </div>

                        {/* 2. Salma Al-Ghazali */}
                        <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-sm flex flex-col items-center justify-center group">
                          <div className="relative z-10 flex flex-col items-center gap-3">
                            <div className="h-16 w-16 rounded-full bg-blue-500/10 text-blue-600 border border-blue-500/20 flex items-center justify-center font-bold text-lg">
                              SG
                            </div>
                            <div className="text-center">
                              <h5 className="font-bold text-sm text-foreground">
                                {isRtl ? "سلمى الغزالي" : "Salma Al-Ghazali"}
                              </h5>
                              <p className="text-[10px] text-muted-foreground mt-0.5">
                                {isRtl ? "منسقة إغاثة خان يونس (صامت)" : "Khan Younis Coordinator (Muted)"}
                              </p>
                            </div>
                          </div>
                          <span className="absolute top-3 right-3 text-[9px] bg-emerald-500/10 text-emerald-600 px-1.5 py-0.5 rounded-full font-bold">
                            {isRtl ? "كاميرا نشطة 🟢" : "Camera On"}
                          </span>
                        </div>

                        {/* 3. Basel Al-Najjar (Camera Off) */}
                        <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-sm flex flex-col items-center justify-center bg-muted/20 group">
                          <div className="relative z-10 flex flex-col items-center gap-3">
                            <div className="h-16 w-16 rounded-full bg-muted text-muted-foreground border border-border flex items-center justify-center font-bold text-lg">
                              BN
                            </div>
                            <div className="text-center">
                              <h5 className="font-bold text-sm text-foreground/80">
                                {isRtl ? "باسل النجار" : "Basel Al-Najjar"}
                              </h5>
                              <p className="text-[10px] text-muted-foreground mt-0.5">
                                {isRtl ? "إعلامي (كاميرا مغلقة)" : "Media Officer (Camera Off)"}
                              </p>
                            </div>
                          </div>
                          <span className="absolute top-3 right-3 text-[9px] bg-rose-500/10 text-rose-600 px-1.5 py-0.5 rounded-full font-bold">
                            {isRtl ? "الكاميرا مغلقة 🔴" : "Camera Off"}
                          </span>
                        </div>

                        {/* 4. Abu Ibrahim (Speaking) */}
                        <div className="relative overflow-hidden rounded-2xl border-2 border-emerald-500 bg-card p-4 shadow-md flex flex-col items-center justify-center group">
                          <div className="absolute inset-0 bg-emerald-500/5 animate-pulse" />
                          <div className="relative z-10 flex flex-col items-center gap-3">
                            <div className="h-16 w-16 rounded-full bg-amber-500/10 text-amber-600 border-2 border-emerald-500 flex items-center justify-center font-bold text-lg shadow-lg">
                              AI
                            </div>
                            <div className="text-center">
                              <h5 className="font-bold text-sm text-foreground">
                                {isRtl ? "أبو إبراهيم" : "Abu Ibrahim"}
                              </h5>
                              <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">
                                {isRtl ? "توزيع رفح (مباشر ميدان)" : "Rafah Distribution (Live Field)"}
                              </p>
                            </div>
                          </div>
                          <div className="absolute bottom-3 flex gap-0.5 items-end h-4">
                            <span className="w-1 bg-emerald-500 rounded-full animate-[soundwave_0.6s_ease-in-out_infinite]" style={{ height: "50%" }} />
                            <span className="w-1 bg-emerald-500 rounded-full animate-[soundwave_0.8s_ease-in-out_infinite]" style={{ height: "80%" }} />
                            <span className="w-1 bg-emerald-500 rounded-full animate-[soundwave_0.4s_ease-in-out_infinite]" style={{ height: "30%" }} />
                          </div>
                        </div>

                        {/* 5. Local User (You) */}
                        <div className={`relative overflow-hidden rounded-2xl border bg-card p-4 shadow-md flex flex-col items-center justify-center transition-all ${
                          isCameraOff ? "border-border bg-muted/10" : "border-orange-500 bg-orange-500/[0.02]"
                        }`}>
                          <div className="relative z-10 flex flex-col items-center gap-3">
                            <div className={`h-16 w-16 rounded-full flex items-center justify-center font-bold text-lg transition-colors ${
                              isCameraOff ? "bg-muted text-muted-foreground border border-border" : "bg-orange-500/15 text-orange-600 border-2 border-orange-500 shadow-lg"
                            }`}>
                              {me?.name?.slice(0, 2).toUpperCase() || "ME"}
                            </div>
                            <div className="text-center">
                              <h5 className="font-bold text-sm text-foreground">
                                {isRtl ? "أنت (مدير المنصة)" : "You (Admin)"}
                              </h5>
                              <p className="text-[10px] text-muted-foreground mt-0.5">
                                {isRtl
                                  ? `${isMuted ? "المايك كاتم" : "المايك نشط"} • ${isCameraOff ? "الكاميرا مغلقة" : "الكاميرا نشطة"}`
                                  : `${isMuted ? "Muted" : "Active"} • ${isCameraOff ? "Camera Off" : "Camera On"}`}
                              </p>
                            </div>
                          </div>
                          <span className={`absolute top-3 right-3 text-[9px] px-1.5 py-0.5 rounded-full font-bold ${
                            isCameraOff ? "bg-rose-500/10 text-rose-600" : "bg-emerald-500/10 text-emerald-600"
                          }`}>
                            {isCameraOff ? (isRtl ? "الكاميرا مغلقة 🔴" : "Camera Off") : (isRtl ? "بثك المباشر نشط 🟢" : "Basting Live")}
                          </span>
                        </div>
                      </div>

                      {/* Conference Call Controls Panel */}
                      <div className="flex flex-wrap items-center justify-center gap-3 bg-muted/20 p-4 rounded-2xl border border-border/40 shrink-0">
                        {/* Mic Button */}
                        <Button
                          onClick={() => setIsMuted(!isMuted)}
                          variant="outline"
                          className={`h-12 w-12 rounded-xl flex items-center justify-center p-0 ${
                            isMuted ? "bg-rose-500 border-rose-500 text-white hover:bg-rose-600 hover:text-white" : "border-border hover:bg-muted/50 text-foreground"
                          }`}
                        >
                          {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                        </Button>

                        {/* Camera Button */}
                        <Button
                          onClick={() => setIsCameraOff(!isCameraOff)}
                          variant="outline"
                          className={`h-12 w-12 rounded-xl flex items-center justify-center p-0 ${
                            isCameraOff ? "bg-rose-500 border-rose-500 text-white hover:bg-rose-600 hover:text-white" : "border-border hover:bg-muted/50 text-foreground"
                          }`}
                        >
                          {isCameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                        </Button>

                        {/* Screen Share Button */}
                        <Button
                          onClick={() => {
                            setIsScreenSharing(!isScreenSharing);
                            toast({
                              title: isRtl ? "مشاركة الشاشة" : "Screen Sharing",
                              description: isRtl
                                ? (!isScreenSharing ? "تم تفعيل مشاركة الشاشة للفرق." : "تم إيقاف مشاركة الشاشة.")
                                : (!isScreenSharing ? "Screen sharing started." : "Screen sharing stopped."),
                            });
                          }}
                          variant="outline"
                          className={`h-12 w-12 rounded-xl flex items-center justify-center p-0 ${
                            isScreenSharing ? "bg-emerald-500 border-emerald-500 text-white hover:bg-emerald-600 hover:text-white" : "border-border hover:bg-muted/50 text-foreground"
                          }`}
                        >
                          <ScreenShare className="h-5 w-5" />
                        </Button>

                        {/* Record Button */}
                        <Button
                          onClick={() => {
                            setIsRecording(!isRecording);
                            toast({
                              title: isRtl ? "تسجيل المكالمة" : "Call Recording",
                              description: isRtl
                                ? (!isRecording ? "بدأ تسجيل الاجتماع الأمني المشفر." : "تم حفظ تسجيل الاجتماع بنجاح.")
                                : (!isRecording ? "Call recording started." : "Call recording saved successfully."),
                            });
                          }}
                          variant="outline"
                          className={`h-12 px-4 rounded-xl flex items-center gap-2 border-border hover:bg-muted/50 text-foreground`}
                        >
                          <span className={`h-2.5 w-2.5 rounded-full bg-rose-500 shrink-0 ${isRecording ? "animate-ping" : ""}`} />
                          <span className="text-xs font-bold font-mono">
                            {isRecording
                              ? (isRtl ? "جاري التسجيل..." : "RECORDING...")
                              : (isRtl ? "تسجيل" : "RECORD")}
                          </span>
                        </Button>

                        {/* Spacer */}
                        <div className="w-px h-8 bg-border/40 mx-2 hidden sm:block" />

                        {/* Leave Room Button */}
                        <Button
                          onClick={() => {
                            setCurrentChannel("all");
                            toast({
                              title: isRtl ? "مغادرة الغرفة" : "Left Call",
                              description: isRtl ? "تم قطع الاتصال بالاجتماع الافتراضي." : "Disconnected from virtual coordination meeting.",
                            });
                          }}
                          className="bg-rose-600 hover:bg-rose-700 text-white font-bold h-12 px-6 rounded-xl flex items-center gap-2"
                        >
                          <PhoneOff className="h-4.5 w-4.5" />
                          <span className="text-xs">{isRtl ? "إنهاء ومغادرة" : "Leave Room"}</span>
                        </Button>
                      </div>
                    </div>

                    {/* Right Panel (Notes & Scheduled meetings list) */}
                    <div className="w-full lg:w-[320px] flex flex-col p-6 space-y-6 overflow-y-auto shrink-0 bg-muted/5">
                      {/* Section: Live Meeting notes */}
                      <div className="flex-1 flex flex-col min-h-0 bg-card rounded-2xl border border-border/60 p-4 shadow-sm">
                        <div className="flex items-center gap-1.5 pb-2 border-b border-border/40 mb-3 text-xs font-bold text-foreground">
                          <MessageSquare className="h-4 w-4 text-orange-500" />
                          <span>{isRtl ? "ملاحظات التنسيق الفورية" : "Live Meeting Notes"}</span>
                        </div>

                        <div className="flex-1 overflow-y-auto space-y-2 mb-3 text-xs">
                          {coordinationNotes.map((note, index) => (
                            <div key={index} className="p-2.5 rounded-xl bg-muted/30 border border-border/40 text-start">
                              <p className="leading-relaxed text-foreground/90">{note}</p>
                            </div>
                          ))}
                        </div>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!meetingNoteInput.trim()) return;
                            setCoordinationNotes((prev) => [...prev, `${me?.name || "مدير"}: ${meetingNoteInput.trim()}`]);
                            setMeetingNoteInput("");
                          }}
                          className="flex gap-1.5 shrink-0"
                        >
                          <input
                            type="text"
                            value={meetingNoteInput}
                            onChange={(e) => setMeetingNoteInput(e.target.value)}
                            placeholder={isRtl ? "ملاحظة عاجلة..." : "Add urgent note..."}
                            className="flex-1 rounded-xl border border-border bg-background px-3 py-1.5 text-xs focus:outline-none focus:border-orange-500/50"
                          />
                          <Button type="submit" size="sm" className="bg-orange-500 hover:bg-orange-600 text-white shrink-0">
                            {isRtl ? "أضف" : "Add"}
                          </Button>
                        </form>
                      </div>

                      {/* Section: Upcoming scheduled calls */}
                      <div className="bg-card rounded-2xl border border-border/60 p-4 shadow-sm space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-border/40 text-xs font-bold text-foreground">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="h-4 w-4 text-orange-500" />
                            <span>{isRtl ? "الاجتماعات المجدولة" : "Upcoming Scheduled Calls"}</span>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setShowScheduleModal(true)}
                            className="h-6 w-6 rounded-lg text-orange-500 hover:bg-orange-500/10 hover:text-orange-600"
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>

                        <div className="space-y-2">
                          {scheduledMeetings.map((call) => (
                            <div key={call.id} className="p-3 rounded-xl border border-border/40 hover:bg-muted/10 transition-colors text-xs space-y-1.5">
                              <h5 className="font-bold text-foreground line-clamp-1">{call.titleAr}</h5>
                              <div className="flex justify-between items-center text-[10px] text-muted-foreground">
                                <span className="font-semibold text-orange-500">{call.timeAr}</span>
                                <span>{call.hostAr}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Schedule New Call Sub-Modal */}
                    {showScheduleModal && (
                      <div className="fixed inset-0 z-[110] bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm shadow-xl" onClick={() => setShowScheduleModal(false)}>
                        <div role="dialog" aria-modal="true" aria-labelledby="ws-schedule-title" tabIndex={-1} className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-2xl p-5 relative overflow-hidden focus:outline-none" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-between pb-3 border-b border-border/40 mb-4">
                            <h4 id="ws-schedule-title" className="font-bold text-sm text-foreground inline-flex items-center gap-2">
                              <Calendar className="h-4 w-4 text-orange-500" aria-hidden />
                              {isRtl ? "جدولة مكالمة تنسيق جديدة" : "Schedule New Call"}
                            </h4>
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={isRtl ? "إغلاق" : "Close"} onClick={() => setShowScheduleModal(false)}>
                              <X className="h-4 w-4" aria-hidden />
                            </Button>
                          </div>

                          <div className="space-y-4">
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase">{isRtl ? "عنوان الاجتماع" : "Meeting Title"}</label>
                              <input
                                type="text"
                                value={newMeetingTitle}
                                onChange={(e) => setNewMeetingTitle(e.target.value)}
                                placeholder="مثال: مراجعة خطة طوارئ رفح..."
                                className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs focus:outline-none focus:border-orange-500/50"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase">{isRtl ? "الوقت والتاريخ" : "Time & Date"}</label>
                              <input
                                type="text"
                                value={newMeetingTime}
                                onChange={(e) => setNewMeetingTime(e.target.value)}
                                placeholder="مثال: الخميس القادم، 01:00 م"
                                className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs focus:outline-none focus:border-orange-500/50"
                              />
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t border-border/40">
                              <Button variant="outline" size="sm" onClick={() => setShowScheduleModal(false)}>{isRtl ? "إلغاء" : "Cancel"}</Button>
                              <Button
                                size="sm"
                                onClick={() => {
                                  if (!newMeetingTitle.trim() || !newMeetingTime.trim()) return;
                                  const newId = `m-${Date.now()}`;
                                  setScheduledMeetings((prev) => [
                                    ...prev,
                                    { id: newId, titleAr: newMeetingTitle.trim(), timeAr: newMeetingTime.trim(), hostAr: me?.name || (isRtl ? "أنت" : "You") }
                                  ]);
                                  toast({
                                    title: isRtl ? "تمت الجدولة بنجاح" : "Meeting Scheduled",
                                    description: isRtl ? "تم تسجيل المكالمة وجدولتها في نظام التنسيق الميداني." : "Registered the call in the coordination schedule.",
                                  });
                                  setNewMeetingTitle("");
                                  setNewMeetingTime("");
                                  setShowScheduleModal(false);
                                }}
                                className="bg-orange-500 hover:bg-orange-600 text-white font-semibold text-xs"
                              >
                                {isRtl ? "تأكيد الجدولة" : "Schedule"}
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Timeline and Thread Feed */}
                    <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-gradient-to-b from-background to-muted/10">
                  {loadingMessages ? (
                    <div className="flex flex-col items-center justify-center h-full gap-2 text-muted-foreground">
                      <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
                      <span className="text-sm font-semibold">{isRtl ? "جاري تحميل اللوحة التفاعلية..." : "Syncing board messages..."}</span>
                    </div>
                  ) : (
                    <>
                      {/* Pinned Messages Shelf */}
                      {chatMessages.some((msg) => pinnedMessageIds[msg.id]) && (
                        <div className="space-y-3">
                          <div className="flex items-center gap-1.5 px-2 text-xs font-bold text-amber-500 uppercase tracking-wider">
                            <Pin className="h-3.5 w-3.5 fill-amber-500 animate-pulse" />
                            <span>{isRtl ? "الرسائل المثبتة للأهمية" : "Pinned Announcements"}</span>
                          </div>
                          <div className="grid grid-cols-1 gap-3">
                            {chatMessages
                              .filter((msg) => pinnedMessageIds[msg.id])
                              .map((msg) => {
                                const parsed = parseMessage(msg.message);
                                return (
                                  <div
                                    key={`pinned-${msg.id}`}
                                    className="relative overflow-hidden rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-amber-500/[0.02] to-transparent p-4 shadow-md backdrop-blur-md"
                                  >
                                    <div className="flex items-start justify-between gap-4">
                                      <div className="flex items-start gap-3">
                                        <div className="h-8 w-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                                          <Megaphone className="h-4 w-4" />
                                        </div>
                                        <div>
                                          {parsed.title && <h5 className="text-xs font-bold text-amber-600 mb-1">{parsed.title}</h5>}
                                          <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap">{parsed.text}</p>
                                          <span className="text-[9px] text-muted-foreground mt-2 block font-semibold">
                                            {msg.senderName} • {new Date(msg.createdAt).toLocaleTimeString()}
                                          </span>
                                        </div>
                                      </div>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => togglePin(msg.id)}
                                        className="h-6 w-6 rounded-lg text-amber-500 hover:text-amber-600 hover:bg-amber-500/10 shrink-0"
                                      >
                                        <Pin className="h-3.5 w-3.5 fill-amber-500" />
                                      </Button>
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}

                      {/* Main Message Thread */}
                      {chatMessages.filter((msg) => {
                        const parsed = parseMessage(msg.message);
                        return currentChannel === "all" || parsed.channel === currentChannel;
                      }).length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground p-12">
                          <Volume2 className="h-12 w-12 text-muted-foreground/40 mb-3 animate-pulse" />
                          <h4 className="text-sm font-semibold text-foreground/80">{isRtl ? "مستند التواصل خالٍ" : "No updates in this channel"}</h4>
                          <p className="text-xs mt-1.5 max-w-sm leading-relaxed">
                            {isRtl
                              ? "لا يوجد رسائل أو تعاميم في هذا القسم حالياً. شارك أول تعميم أو عصف ذهني الآن."
                              : "This department's channel is quiet. Be the first to share an announcement or team communication."}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {chatMessages
                            .filter((msg) => {
                              const parsed = parseMessage(msg.message);
                              return currentChannel === "all" || parsed.channel === currentChannel;
                            })
                            .map((msg) => {
                              const isSelf = msg.senderId === me?.id;
                              const parsed = parseMessage(msg.message);
                              const isPinned = !!pinnedMessageIds[msg.id];

                              if (msg.isAnnouncement || parsed.title) {
                                // Premium Circular Announcement Block
                                return (
                                  <div
                                    key={msg.id}
                                    className={`relative overflow-hidden rounded-2xl border p-4 shadow-lg transition-all duration-300 ${
                                      parsed.priority === "urgent"
                                        ? "border-rose-500/30 bg-gradient-to-br from-rose-500/10 via-background to-rose-500/[0.02]"
                                        : parsed.priority === "info"
                                          ? "border-sky-500/30 bg-gradient-to-br from-sky-500/10 via-background to-sky-500/[0.02]"
                                          : "border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-background to-amber-500/[0.02]"
                                    }`}
                                  >
                                    <div className="flex items-start gap-4">
                                      <div
                                        className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
                                          parsed.priority === "urgent"
                                            ? "bg-rose-500/10 text-rose-500"
                                            : parsed.priority === "info"
                                              ? "bg-sky-500/10 text-sky-500"
                                              : "bg-amber-500/10 text-amber-500"
                                        }`}
                                      >
                                        <Megaphone className="h-4.5 w-4.5 animate-bounce" />
                                      </div>
                                      <div className="space-y-2 flex-1 min-w-0">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex items-center gap-2">
                                            <span
                                              className={`text-[9px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full ${
                                                parsed.priority === "urgent"
                                                  ? "bg-rose-500/20 text-rose-600"
                                                  : parsed.priority === "info"
                                                    ? "bg-sky-500/20 text-sky-600"
                                                    : "bg-amber-500/20 text-amber-600"
                                              }`}
                                            >
                                              {parsed.priority === "urgent"
                                                ? (isRtl ? "تعميم عاجل جداً" : "CRITICAL CIRCULAR")
                                                : parsed.priority === "info"
                                                  ? (isRtl ? "تعميم تنظيمي" : "INFO CIRCULAR")
                                                  : (isRtl ? "تعميم هام" : "IMPORTANT CIRCULAR")}
                                            </span>
                                            {parsed.targetAudience !== "all" && (
                                              <span className="text-[9px] bg-muted text-muted-foreground px-2 py-0.5 rounded-full font-bold">
                                                {isRtl ? `موجه لـ: ${parsed.targetAudience}` : `To: ${parsed.targetAudience}`}
                                              </span>
                                            )}
                                          </div>
                                          <div className="flex items-center gap-2">
                                            <span className="text-[10px] text-muted-foreground/75 font-mono">
                                              {new Date(msg.createdAt).toLocaleTimeString(isRtl ? "ar" : "en", { hour: "2-digit", minute: "2-digit" })}
                                            </span>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              onClick={() => togglePin(msg.id)}
                                              className={`h-6 w-6 rounded-lg ${isPinned ? "text-amber-500" : "text-muted-foreground hover:text-amber-500"}`}
                                            >
                                              <Pin className={`h-3.5 w-3.5 ${isPinned ? "fill-amber-500" : ""}`} />
                                            </Button>
                                          </div>
                                        </div>

                                        {parsed.title && (
                                          <h4 className="font-semibold text-sm text-foreground tracking-tight leading-snug">
                                            {parsed.title}
                                          </h4>
                                        )}

                                        <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap">
                                          {parsed.text}
                                        </p>

                                        <div className="flex items-center justify-between border-t border-border/20 pt-2 mt-2">
                                          <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                                            <span className="font-bold text-foreground">{msg.senderName}</span>
                                            {msg.senderTitle && <span className="text-muted-foreground/80">({msg.senderTitle})</span>}
                                          </div>
                                          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground/80">
                                            <Eye className="h-3 w-3 text-emerald-500" />
                                            <span>{isRtl ? `قرأها ${parsed.readCount} موظفين` : `${parsed.readCount} read`}</span>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              }

                              // Premium Conversational Message Bubble
                              return (
                                <div
                                  key={msg.id}
                                  className={`flex items-start gap-3 max-w-[80%] transition-all duration-300 ${
                                    isSelf ? "ms-auto flex-row-reverse" : "me-auto"
                                  }`}
                                >
                                  <div className="h-9 w-9 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-500/20 font-bold text-xs shadow-sm">
                                    {msg.senderName?.slice(0, 2).toUpperCase()}
                                  </div>
                                  <div className="space-y-1">
                                    <div className={`flex items-baseline gap-2 text-[10px] text-muted-foreground ${isSelf ? "justify-end" : ""}`}>
                                      <span className="font-bold text-foreground/90">{msg.senderName}</span>
                                      {msg.senderTitle && <span>({msg.senderTitle})</span>}
                                    </div>
                                    <div
                                      className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm relative group ${
                                        isSelf
                                          ? "bg-gradient-to-br from-emerald-600 to-teal-600 text-white rounded-te-none"
                                          : "bg-card border border-border/80 text-foreground rounded-ts-none"
                                      }`}
                                    >
                                      <p className="whitespace-pre-wrap">{parsed.text}</p>
                                      
                                      {/* Micro interactions overlay on hover */}
                                      <div className={`absolute top-0 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 bg-card/90 border border-border shadow-md rounded-lg p-1 z-10 ${isSelf ? "-left-12" : "-right-12"}`}>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          onClick={() => togglePin(msg.id)}
                                          className={`h-5 w-5 rounded ${isPinned ? "text-amber-500" : "text-muted-foreground hover:text-amber-500"}`}
                                        >
                                          <Pin className={`h-3 w-3 ${isPinned ? "fill-amber-500" : ""}`} />
                                        </Button>
                                      </div>
                                    </div>
                                    <div className={`flex items-center gap-2 text-[9px] text-muted-foreground/75 font-mono ${isSelf ? "justify-end" : ""}`}>
                                      <span>{new Date(msg.createdAt).toLocaleTimeString(isRtl ? "ar" : "en", { hour: "2-digit", minute: "2-digit" })}</span>
                                      <span>•</span>
                                      <span className="flex items-center gap-0.5">
                                        <Eye className="h-2.5 w-2.5 text-emerald-500" />
                                        {parsed.readCount}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Input panel & Broadcast Composer */}
                <div className="border-t border-border/40 p-4 bg-muted/5 shrink-0">
                  {showComposer ? (
                    /* Broadcast Circular Composer Panel */
                    <form onSubmit={handleSendMessage} className="space-y-4 border border-emerald-500/20 bg-emerald-500/[0.02] p-5 rounded-2xl animate-fade-in">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-emerald-600 font-bold text-xs uppercase tracking-wider">
                          <Megaphone className="h-4.5 w-4.5 text-amber-500" />
                          <span>{isRtl ? "محرر التعاميم الرسمية والمستندات" : "Official Broadcast Composer"}</span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setShowComposer(false);
                            setIsAnnouncement(false);
                          }}
                          className="h-7 text-xs text-muted-foreground hover:text-foreground"
                        >
                          {isRtl ? "إلغاء والعودة للمحادثة" : "Cancel & chat"}
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-muted-foreground uppercase">
                            {isRtl ? "عنوان التعميم" : "Broadcast Title"}
                          </label>
                          <input
                            type="text"
                            required
                            value={broadcastTitle}
                            onChange={(e) => setBroadcastTitle(e.target.value)}
                            placeholder={isRtl ? "مثال: تحديث أمني للعيادات الشمالية..." : "e.g. Clinic security update north..."}
                            className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs focus:outline-none focus:border-emerald-500/50"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-muted-foreground uppercase">
                            {isRtl ? "مستوى الأولوية والأهمية" : "Priority Level"}
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { id: "normal", labelAr: "اعتيادي", labelEn: "Normal", color: "border-border text-foreground hover:bg-muted/50" },
                              { id: "info", labelAr: "توجيهي", labelEn: "Info", color: "border-sky-500/20 text-sky-600 bg-sky-500/5" },
                              { id: "urgent", labelAr: "عاجل جداً 🚨", labelEn: "Urgent 🚨", color: "border-rose-500/20 text-rose-600 bg-rose-500/5" },
                            ].map((pr) => (
                              <button
                                key={pr.id}
                                type="button"
                                onClick={() => setBroadcastPriority(pr.id as any)}
                                className={`h-10 rounded-xl border text-xs font-semibold flex items-center justify-center transition-all ${
                                  broadcastPriority === pr.id
                                    ? pr.id === "urgent"
                                      ? "border-rose-500 bg-rose-500 text-white shadow-lg shadow-rose-500/20"
                                      : pr.id === "info"
                                        ? "border-sky-500 bg-sky-500 text-white shadow-lg shadow-sky-500/20"
                                        : "border-emerald-600 bg-emerald-600 text-white shadow-lg shadow-emerald-600/20"
                                    : pr.color
                                }`}
                              >
                                {isRtl ? pr.labelAr : pr.labelEn}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-muted-foreground uppercase">
                            {isRtl ? "الفئة المستهدفة بالخطاب" : "Target Audience"}
                          </label>
                          <select
                            value={targetAudience}
                            onChange={(e) => setTargetAudience(e.target.value)}
                            className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs focus:outline-none focus:border-emerald-500/50"
                          >
                            <option value="all">{isRtl ? "كل الكادر الإداري والميداني" : "All Team Members"}</option>
                            <option value="org_admin">{isRtl ? "مدراء الأقسام والمساحة فقط" : "Admins Only"}</option>
                            <option value="field_responder">{isRtl ? "المستجيبون والمسعفون الميدانيون" : "Field Responders"}</option>
                            <option value="accountant">{isRtl ? "المحاسبون والشؤون المالية" : "Finance Officers"}</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-muted-foreground uppercase">
                            {isRtl ? "جدولة النشر التلقائي (اختياري)" : "Schedule for Later (Optional)"}
                          </label>
                          <input
                            type="datetime-local"
                            value={scheduleFor}
                            onChange={(e) => setScheduleFor(e.target.value)}
                            className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs focus:outline-none focus:border-emerald-500/50 text-muted-foreground"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-muted-foreground uppercase">
                          {isRtl ? "نص التعميم الرسمي" : "Circular Body Message"}
                        </label>
                        <textarea
                          required
                          value={messageText}
                          onChange={(e) => setMessageText(e.target.value)}
                          rows={4}
                          placeholder={isRtl ? "اكتب تفاصيل التوجيه أو التعميم للموظفين..." : "Write details of guidelines or administrative announcement..."}
                          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs focus:outline-none focus:border-emerald-500/50 resize-none"
                        />
                      </div>

                      <div className="flex justify-end gap-2 border-t border-border/20 pt-3">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setShowComposer(false);
                            setIsAnnouncement(false);
                          }}
                          className="h-10 text-xs px-4"
                        >
                          {isRtl ? "تراجع" : "Cancel"}
                        </Button>
                        <Button
                          type="submit"
                          disabled={sendingMessage || !messageText.trim()}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-lg shadow-emerald-600/20 h-10 px-5 gap-2 text-xs"
                        >
                          {sendingMessage ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <>
                              <Megaphone className="h-3.5 w-3.5" />
                              {isRtl ? "نشر وتعميم الخطاب فوراً 📢" : "Broadcast Announcement 📢"}
                            </>
                          )}
                        </Button>
                      </div>
                    </form>
                  ) : (
                    /* Normal Chat Composer */
                    <form onSubmit={handleSendMessage} className="space-y-3">
                      {/* Announcement Composer shortcut triggers */}
                      {(me?.role === "super_admin" || me?.role === "org_admin") && (
                        <div className="flex items-center justify-between bg-muted/20 hover:bg-muted/40 p-2 rounded-xl border border-border/40 transition-colors">
                          <span className="text-[10px] text-muted-foreground flex items-center gap-1 cursor-pointer select-none">
                            <Megaphone className="h-3.5 w-3.5 text-amber-500" />
                            {isRtl ? "هل تريد نشر تعميم رسمي عاجل، جدولة تعاميم، أو تحديد مستلم مقيد؟" : "Want to send an official circular, schedule it, or restrict target roles?"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setShowComposer(true);
                              setIsAnnouncement(true);
                            }}
                            className="text-[10px] bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500 hover:text-white px-3 py-1.5 rounded-lg font-bold transition-all"
                          >
                            {isRtl ? "محرر التعاميم 📣" : "Circular Editor 📣"}
                          </button>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <textarea
                          value={messageText}
                          onChange={(e) => setMessageText(e.target.value)}
                          rows={2}
                          className="w-full rounded-2xl border border-border bg-background px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500/50 resize-none shadow-sm"
                          placeholder={isRtl ? "اكتب رسالة عامة للدردشة المباشرة مع الفريق..." : "Write a direct group message to the department staff..."}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              void handleSendMessage(e);
                            }
                          }}
                        />
                        <Button
                          type="submit"
                          disabled={sendingMessage || !messageText.trim()}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-lg shadow-emerald-600/20 h-full aspect-square flex items-center justify-center shrink-0 rounded-2xl"
                        >
                          {sendingMessage ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Send className={`h-4.5 w-4.5 ${isRtl ? "rotate-180" : ""}`} />
                          )}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            )}
                </div>
              </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
