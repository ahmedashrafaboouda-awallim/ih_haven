import React, { useState, useEffect, useRef } from "react";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Reveal } from "@/components/ui/reveal";
import { signWithMnemonic, getSessionMnemonic } from "@/lib/howeity";
import {
  Users,
  QrCode,
  Clock,
  CheckCircle,
  AlertTriangle,
  Mic,
  MicOff,
  UserCheck,
  CalendarDays,
  Activity,
  Trash2,
  Fingerprint,
  BadgeCheck
} from "lucide-react";

interface ClinicOption {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
}

interface TicketDetails {
  id: string;
  name: string;
  phone: string;
  purpose: "clinic" | "supplies";
  queueNumber: number;
  peopleAhead: number;
  estWaitMin: number;
  qrData: string;
  status: string;
  isVerified?: boolean;
  requesterDid?: string;
  // Clinic/org this ticket is booked at (R3-16). null = no clinic selected.
  orgId?: string | null;
  // Opaque self-cancel secret returned ONCE at booking time (R2-29). Held only
  // here / in sessionStorage and sent back to cancel THIS ticket; the public
  // queue feed never exposes it.
  ticketSecret?: string;
}

// sessionStorage key for the active ticket, so a reload during the wait still
// lets the beneficiary self-cancel (the secret lives only client-side).
const ACTIVE_TICKET_KEY = "dawri_active_ticket";

export default function Dawri() {
  const { t, isRtl } = useLanguage();
  
  // Form states
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [purpose, setPurpose] = useState<"clinic" | "supplies">("clinic");
  // Target clinic/org this ticket is booked at (R3-16). Empty string = no
  // clinic chosen yet (an UNASSIGNED ticket — still allowed for single-clinic
  // field sites). Binds the ticket so only that clinic's staff can serve it.
  const [clinicSlug, setClinicSlug] = useState<string>("");
  const [clinics, setClinics] = useState<ClinicOption[]>([]);

  // Sovereign DID identity
  const [sovereignDid, setSovereignDid] = useState<string | null>(null);
  
  // Booking result. Lazily restored from sessionStorage so a reload during the
  // wait keeps the ticket (and its self-cancel secret) available.
  const [activeTicket, setActiveTicket] = useState<TicketDetails | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const saved = sessionStorage.getItem(ACTIVE_TICKET_KEY);
      return saved ? (JSON.parse(saved) as TicketDetails) : null;
    } catch {
      return null;
    }
  });
  
  // Live stats from server
  const [totalWaiting, setTotalWaiting] = useState(0);
  const [isBooking, setIsBooking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceBookingLog, setVoiceBookingLog] = useState("");

  const recognitionRef = useRef<any>(null);

  // Poll current queue status
  const fetchQueueStats = async () => {
    try {
      const res = await fetch("/api/dawri/queue");
      if (res.ok) {
        const data = await res.json();
        setTotalWaiting(data.totalWaiting);
        
        // Update active ticket details if booked
        if (activeTicket) {
          const matched = data.activeQueue.find((q: any) => q.id === activeTicket.id);
          if (matched) {
            const waitingAhead = data.activeQueue.filter((q: any) => q.status === "waiting" && q.queueNumber < matched.queueNumber);
            setActiveTicket(prev => prev ? {
              ...prev,
              peopleAhead: waitingAhead.length,
              estWaitMin: Math.max(5, waitingAhead.length * 6),
              status: matched.status
            } : null);
          } else {
            // Checked in / resolved
            setActiveTicket(null);
          }
        }
      }
    } catch (err) {
      console.error("Failed to load queue stats", err);
    }
  };

  useEffect(() => {
    fetchQueueStats();
    const interval = setInterval(fetchQueueStats, 10000);
    return () => clearInterval(interval);
  }, [activeTicket]);

  // Mirror the active ticket (incl. its self-cancel secret) into sessionStorage
  // so a reload mid-wait can still cancel; clear it once the ticket is gone.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (activeTicket) {
        sessionStorage.setItem(ACTIVE_TICKET_KEY, JSON.stringify(activeTicket));
      } else {
        sessionStorage.removeItem(ACTIVE_TICKET_KEY);
      }
    } catch {
      /* sessionStorage unavailable (private mode) — degrade to in-memory only */
    }
  }, [activeTicket]);

  // Load the list of clinics/orgs the beneficiary can book against (R3-16) so
  // each ticket records its target org. Failure is non-fatal: the selector just
  // stays empty and the booking falls back to an UNASSIGNED ticket.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/orgs?limit=100");
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const list: ClinicOption[] = (data.organizations || [])
          .filter((o: any) => o.slug && (o.type === "clinic" || o.type === "hospital" || o.type === "ngo"))
          .map((o: any) => ({ id: o.id, slug: o.slug, nameAr: o.nameAr, nameEn: o.nameEn }));
        setClinics(list);
      } catch (err) {
        console.error("Failed to load clinics", err);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Load Howeity sovereign identity from localStorage on mount
  useEffect(() => {
    const did = localStorage.getItem("howeity_did");
    const profile = sessionStorage.getItem("howeity_profile");
    if (did) setSovereignDid(did);
    if (profile) {
      try {
        const parsed = JSON.parse(profile);
        if (parsed.name && !name) setName(parsed.name);
      } catch {}
    }
  }, []);

  // Voice command setup
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = isRtl ? "ar-PS" : "en-US";

      rec.onresult = (e: any) => {
        const text = e.results[0][0].transcript;
        setVoiceBookingLog(text);
        handleProcessVoiceBooking(text);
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
      setVoiceBookingLog("");
      recognitionRef.current.start();
    }
  };

  const handleProcessVoiceBooking = (text: string) => {
    const term = text.toLowerCase();
    
    // Parse patient name and booking purpose
    let selectedPurpose: "clinic" | "supplies" = "clinic";
    if (term.includes("تموين") || term.includes("مساعدات") || term.includes("سلة") || term.includes("supplies") || term.includes("aid")) {
      selectedPurpose = "supplies";
    }

    // Try to extract name
    const nameMatch = text.match(/(?:اسمي|اسم|الاسم)\s+([\u0600-\u06FF\w\s]+)/i);
    const extractedName = nameMatch ? nameMatch[1]!.trim() : (isRtl ? "حجز صوتي" : "Voice Booking");

    setName(extractedName);
    setPurpose(selectedPurpose);
    setPhone("+970 59-0000000"); // default/placeholder for voice-only
  };

  const handleBookSlot = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!name.trim() || !phone.trim()) return;

    setIsBooking(true);
    try {
      // Build deterministic payload to sign
      const signedPayload = JSON.stringify({
        name: name.trim(),
        purpose,
        ts: new Date().toISOString().split("T")[0],
      });

      // Attempt Ed25519 signing with stored mnemonic
      let requesterDid: string | undefined;
      let signature: string | undefined;
      const storedMnemonic = getSessionMnemonic();
      const storedDid = localStorage.getItem("howeity_did");
      if (storedMnemonic && storedDid) {
        try {
          signature = await signWithMnemonic(storedMnemonic, signedPayload);
          requesterDid = storedDid;
        } catch { /* proceed unsigned */ }
      }

      const res = await fetch("/api/dawri/queue/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          purpose,
          // Bind the ticket to the chosen clinic so only that clinic's staff can
          // serve it (R3-16); omitted when no clinic is selected.
          orgSlug: clinicSlug || undefined,
          requesterDid,
          signature,
          signedPayload: requesterDid ? signedPayload : undefined
        })
      });

      if (res.ok) {
        const data = await res.json();
        setActiveTicket(data);
      }
    } catch (err) {
      console.error("Booking queue slot failed", err);
    } finally {
      setIsBooking(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!activeTicket) return;

    try {
      // Self-cancel requires the opaque secret returned at booking time
      // (R2-29). Sent as a header so it never lands in URLs/logs. Without it
      // the server 403s, so only the booker can drop their own ticket.
      const headers: Record<string, string> = {};
      if (activeTicket.ticketSecret) {
        headers["x-dawri-ticket-secret"] = activeTicket.ticketSecret;
      }
      const res = await fetch(`/api/dawri/queue/${activeTicket.id}`, {
        method: "DELETE",
        headers,
      });

      if (res.ok) {
        setActiveTicket(null);
      }
    } catch (err) {
      console.error("Cancelling queue slot failed", err);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      
      <main id="main-content" className="flex-1 container mx-auto max-w-5xl px-4 py-8">
        
        {/* Header */}
        <Reveal className="page-hero">
          <div className="page-hero-content">
            <div className="page-hero-icon-container">
              <Users className="page-hero-icon" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                {isRtl ? "تنظيم الطوابير بكرامة" : "Dignified Queue Management"}
              </span>
              <h1 className="page-hero-title mt-1">
                {isRtl ? "نظام حجز وتنسيق الطوابير الرقمي (دوري)" : "Dawri: Clinic Queue & Crowd Management"}
              </h1>
              <p className="page-hero-subtitle">
                {isRtl
                  ? "لمتلقي الخدمة في العيادات ومراكز التوزيع: احجز دورك للعيادة أو المساعدات لتجنب الازدحامات والمحافظة على التباعد والنظام."
                  : "For people visiting clinics and distribution hubs: book check-in slots to maintain dignity and prevent crowding."}
              </p>
            </div>
          </div>
          <Button onClick={toggleRecording} className="gap-2 shrink-0 self-start">
            <Mic className="h-4 w-4" />
            {isRtl ? "احجز دورك بالصوت" : "Book by voice"}
          </Button>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
          
          {/* Left panel: Booking & Stats (3/5 width) */}
          <div className="md:col-span-3 space-y-6">
            
            {/* Live Stats */}
            <div className="grid grid-cols-2 gap-4">
              <div className="stat-card">
                <div className="stat-card-content p-4">
                  <div className="stat-card-icon-container">
                    <Users className="stat-card-icon" />
                  </div>
                  <div>
                    <span className="stat-card-label">{isRtl ? "المنتظرون في الطابور" : "Waiting in Queue"}</span>
                    <span className="stat-card-value text-xl font-bold font-mono">{totalWaiting} {isRtl ? "أفراد" : "people"}</span>
                  </div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-card-content p-4">
                  <div className="stat-card-icon-container bg-gold/10 text-gold">
                    <Activity className="stat-card-icon" />
                  </div>
                  <div>
                    <span className="stat-card-label">{isRtl ? "معدل الانتظار التقريبي" : "Est. Serving Time"}</span>
                    <span className="stat-card-value text-xl font-bold font-mono text-gold">~6 {isRtl ? "دقائق / شخص" : "mins / person"}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Booking Form */}
            {!activeTicket && (
              <Card className="border shadow-sm bg-card/50 backdrop-blur">
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <div>
                    <CardTitle className="text-base">{isRtl ? "حجز تذكرة دور جديدة" : "Book Queue Ticket"}</CardTitle>
                    <CardDescription>{isRtl ? "املأ بياناتك أو احجز موعدك بالصوت" : "Fill details or voice-book a slot"}</CardDescription>
                  </div>
                  
                  <Button 
                    type="button" 
                    variant={isRecording ? "destructive" : "outline"} 
                    size="sm" 
                    onClick={toggleRecording} 
                    className="h-8 gap-1 shadow-sm shrink-0"
                  >
                    {isRecording ? <MicOff className="h-3.5 w-3.5 animate-pulse" /> : <Mic className="h-3.5 w-3.5" />}
                    {isRecording ? (isRtl ? "جاري الاستماع" : "Listening") : (isRtl ? "حجز صوتي" : "Voice Booking")}
                  </Button>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleBookSlot} className="space-y-4">
                    {voiceBookingLog && (
                      <div className="p-3 bg-muted/40 border rounded-xl text-center text-xs space-y-2">
                        <div>
                          <span className="font-bold text-primary block mb-0.5">{isRtl ? "النص الملتقط:" : "Heard:"}</span>
                          <span className="italic">“{voiceBookingLog}”</span>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 border-t border-border/40">
                          <span className="text-[10px] text-muted-foreground">{isRtl ? "تفاصيل مستخرجة:" : "Extracted:"}</span>
                          <span className="px-2 py-0.5 bg-primary/10 text-primary border border-primary/20 rounded-full font-medium text-[10px]">
                            {name || (isRtl ? "حجز صوتي" : "Voice Booking")}
                          </span>
                          <span className="px-2 py-0.5 bg-gold/10 text-gold border border-gold/20 rounded-full font-medium text-[10px]">
                            {purpose === "clinic" ? (isRtl ? "عيادة" : "Clinic") : (isRtl ? "مساعدات" : "Supplies")}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="q-name">{isRtl ? "اسم متلقي الخدمة" : "Beneficiary Name"}</Label>
                      <Input 
                        id="q-name"
                        value={name} 
                        onChange={e => setName(e.target.value)} 
                        placeholder={isRtl ? "الاسم الكامل" : "Full Name"} 
                        required 
                      />
                    </div>
                    
                    <div className="space-y-1.5">
                      <Label htmlFor="q-phone">{isRtl ? "رقم الهاتف للاتصال" : "Contact Phone"}</Label>
                      <Input 
                        id="q-phone"
                        value={phone} 
                        onChange={e => setPhone(e.target.value)} 
                        placeholder="+970 59-XXXXXXX" 
                        required 
                      />
                    </div>

                    {clinics.length > 0 && (
                      <div className="space-y-1.5">
                        <Label htmlFor="q-clinic">{isRtl ? "العيادة / مركز الخدمة" : "Clinic / Service Centre"}</Label>
                        <Select value={clinicSlug} onValueChange={(v: any) => setClinicSlug(v)}>
                          <SelectTrigger id="q-clinic" className="h-9">
                            <SelectValue placeholder={isRtl ? "اختر العيادة (اختياري)" : "Choose a clinic (optional)"} />
                          </SelectTrigger>
                          <SelectContent>
                            {clinics.map(c => (
                              <SelectItem key={c.id} value={c.slug}>
                                {isRtl ? c.nameAr || c.nameEn : c.nameEn || c.nameAr}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-[10px] text-muted-foreground">
                          {isRtl
                            ? "اختيار العيادة يضمن وصول حجزك إلى الفريق الصحيح فقط."
                            : "Choosing a clinic ensures your booking reaches only the right team."}
                        </p>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="q-purpose">{isRtl ? "الغرض من الحجز" : "Booking Purpose"}</Label>
                      <Select value={purpose} onValueChange={(v: any) => setPurpose(v)}>
                        <SelectTrigger id="q-purpose" className="h-9"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="clinic">{isRtl ? "مراجعة العيادة الميدانية" : "Field Clinic Review"}</SelectItem>
                          <SelectItem value="supplies">{isRtl ? "استلام حصة إغاثية / مواد" : "Aid Supply Collection"}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <Button type="submit" className="w-full h-10 mt-2 transition-all duration-300 active:scale-[0.98]" disabled={isBooking}>
                      {isBooking ? (
                        <div className="flex items-center justify-center gap-2">
                          <QrCode className="h-4 w-4 animate-spin text-primary-foreground" />
                          <span className="animate-pulse text-xs">
                            {isRtl ? "جاري حجز مقعدك وتوليد التذكرة..." : "Reserving Slot & Generating Ticket..."}
                          </span>
                        </div>
                      ) : (
                        isRtl ? "تأكيد الحجز والحصول على التذكرة" : "Book Queue Ticket"
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}

            {activeTicket && (
              <Card className="border shadow-sm bg-card/50 backdrop-blur border-emerald-500/20">
                <CardHeader>
                  <CardTitle className="text-base text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle className="h-5 w-5" />
                    {isRtl ? "حجزك نشط ومؤكد حالياً" : "Your queue booking is confirmed"}
                  </CardTitle>
                  {/* Sovereign DID Badge */}
                  {activeTicket.isVerified && activeTicket.requesterDid && (
                    <div className="flex items-center gap-1.5 mt-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 w-fit">
                      <BadgeCheck className="h-3 w-3 text-emerald-500 shrink-0" />
                      <div>
                        <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-300 block">
                          {isRtl ? "هوية سيادية موثّقة بتوقيع Ed25519" : "Sovereign Identity Verified (Ed25519)"}
                        </span>
                        <span className="text-[8px] font-mono text-emerald-600/60 dark:text-emerald-400/50 truncate max-w-[200px] block" dir="ltr">
                          {activeTicket.requesterDid}
                        </span>
                      </div>
                      <Fingerprint className="h-3 w-3 text-emerald-500/50 shrink-0" />
                    </div>
                  )}
                  <CardDescription>
                    {isRtl ? "يرجى التواجد عند البوابة بمجرد اقتراب دورك وعرض كود التذكرة للمشرف." : "Please show this screen at the entrance check-in when your turn arrives."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="p-4 bg-muted/40 rounded-xl space-y-3">
                    <div className="flex items-center justify-between border-b pb-2 text-xs">
                      <span className="text-muted-foreground">{isRtl ? "الاسم:" : "Name:"}</span>
                      <span className="font-semibold text-foreground">{activeTicket.name}</span>
                    </div>
                    <div className="flex items-center justify-between border-b pb-2 text-xs">
                      <span className="text-muted-foreground">{isRtl ? "نوع الخدمة:" : "Purpose:"}</span>
                      <span className="font-semibold text-foreground capitalize">{activeTicket.purpose.replace("_", " ")}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">{isRtl ? "حالة الدور:" : "Queue Status:"}</span>
                      <Badge variant={activeTicket.status === "serving" ? "default" : "outline"} className="capitalize text-[10px]">
                        {activeTicket.status === "serving" ? (isRtl ? "يجري تقديم الخدمة" : "Now Serving") : (isRtl ? "انتظار" : "Waiting")}
                      </Badge>
                    </div>
                  </div>

                  <Button variant="destructive" onClick={handleCancelBooking} className="w-full h-10 gap-1.5">
                    <Trash2 className="h-4 w-4" />
                    {isRtl ? "إلغاء حجز الدور" : "Cancel Booking Slot"}
                  </Button>
                </CardContent>
              </Card>
            )}

          </div>

          {/* Right panel: Digital Ticket & QR (2/5 width) */}
          <div className="md:col-span-2 space-y-6">
            <Card className={`border shadow-md bg-card/60 backdrop-blur relative overflow-visible transition-all duration-300 hover:shadow-lg ${activeTicket ? "ticket-card" : ""}`}>
              <div className="absolute top-0 left-0 w-full h-1.5 bg-primary rounded-t-xl" />
              <CardHeader className="text-center pb-2">
                <CardTitle className="text-sm uppercase tracking-wider text-muted-foreground">{isRtl ? "تذكرة الدخول الرقمية" : "Entry Pass Ticket"}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-center justify-center p-6 text-center space-y-6 relative">
                {activeTicket ? (
                  <>
                    {/* Queue Number display */}
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground uppercase font-black tracking-wider block">{isRtl ? "رقمك في الطابور" : "Your Queue Number"}</span>
                      <span className="text-5xl font-black font-mono text-primary block leading-none">{activeTicket.queueNumber}</span>
                      {/* Sovereign DID verified indicator */}
                      {activeTicket.isVerified && (
                        <div className="flex items-center justify-center gap-1 mt-1">
                          <BadgeCheck className="h-3 w-3 text-emerald-500" />
                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-semibold">
                            {isRtl ? "موثّق بهوية Howeity" : "Howeity Verified"}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* QR Code Container */}
                    <div className="w-44 h-44 bg-white p-2.5 border rounded-2xl flex items-center justify-center shadow-sm relative group hover:scale-[1.02] transition-transform duration-300">
                      <QrCode className="h-36 w-36 text-slate-800" />
                      <div className="absolute inset-0 border border-primary/20 rounded-2xl pointer-events-none group-hover:border-primary/50 transition-colors" />
                    </div>

                    {/* Physical Ticket Divider: dashed line and circular cutouts */}
                    <div className="relative w-full -mx-6 my-2">
                      {/* Left cutout notch */}
                      <div className="absolute -left-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-background border border-border z-10 shadow-[inner_0_2px_4px_rgba(0,0,0,0.05)]" />
                      {/* Right cutout notch */}
                      <div className="absolute -right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-background border border-border z-10 shadow-[inner_0_2px_4px_rgba(0,0,0,0.05)]" />
                      {/* Dashed cut line */}
                      <div className="border-t-2 border-dashed border-border/60 w-full" />
                    </div>

                    {/* Countdown Metadata */}
                    <div className="grid grid-cols-2 gap-4 w-full">
                      <div className="p-3 border rounded-xl bg-card hover:bg-muted/30 transition-colors">
                        <span className="text-[9px] text-muted-foreground block uppercase font-bold">{isRtl ? "الأشخاص أمامك" : "People Ahead"}</span>
                        <span key={activeTicket.peopleAhead} className="text-lg font-extrabold font-mono text-foreground mt-0.5 block ticker-fade">{activeTicket.peopleAhead}</span>
                      </div>
                      
                      <div className="p-3 border rounded-xl bg-card hover:bg-muted/30 transition-colors">
                        <span className="text-[9px] text-muted-foreground block uppercase font-bold">{isRtl ? "وقت الانتظار المتوقع" : "Est. Wait Time"}</span>
                        <span key={activeTicket.estWaitMin} className="text-lg font-extrabold font-mono text-foreground mt-0.5 block ticker-fade">{activeTicket.estWaitMin} {isRtl ? "دقائق" : "mins"}</span>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="rc-empty-container py-16">
                    <div className="rc-empty-icon-container">
                      <QrCode className="rc-empty-icon animate-pulse" />
                    </div>
                    <h3 className="rc-empty-title">{isRtl ? "لا توجد تذكرة نشطة" : "No Active Ticket"}</h3>
                    <p className="rc-empty-description text-xs">{isRtl ? "قم بحجز موعد للحصول على تذكرتك الرقمية ورمز الاستجابة السريعة." : "Book a slot first to receive your digital ticket and QR pass."}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

        </div>

      </main>
    </div>
  );
}
