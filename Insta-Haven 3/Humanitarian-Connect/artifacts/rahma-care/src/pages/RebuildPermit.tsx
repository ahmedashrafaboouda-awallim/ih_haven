import React, { useState, useEffect } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import TrustStrip from "@/components/TrustStrip";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertCircle, CheckCircle2, Flame, Hammer, HardHat, ShieldCheck, Sparkles, Camera, Fingerprint, BadgeCheck, MapPin, Building2 } from "lucide-react";
import { signWithMnemonic, getSessionMnemonic } from "@/lib/howeity";

const GOVERNORATES = [
  { value: "North Gaza", labelKey: "gov.north_gaza" },
  { value: "Gaza City", labelKey: "gov.gaza_city" },
  { value: "Central Gaza", labelKey: "gov.central_gaza" },
  { value: "Khan Yunis", labelKey: "gov.khan_yunis" },
  { value: "Rafah", labelKey: "gov.rafah" },
];

const BUILDING_TYPES = [
  { value: "family_home", labelAr: "منزل عائلة مستقل", labelEn: "Family Home" },
  { value: "residential_apartment", labelAr: "شقة سكنية في عمارة", labelEn: "Residential Apartment" },
  { value: "commercial", labelAr: "مبنى تجاري", labelEn: "Commercial Building" },
  { value: "public_facility", labelAr: "منشأة عامة (مدرسة/مستشفى)", labelEn: "Public Facility" },
  { value: "infrastructure", labelAr: "منشأة بنية تحتية (مياه/كهرباء)", labelEn: "Infrastructure Facility" },
];

const DAMAGE_TYPES = [
  { value: "structural", labelAr: "أضرار هيكلية وأساسات", labelEn: "Structural / Foundation" },
  { value: "roof_walls", labelAr: "انهيار سقف أو جدران", labelEn: "Roof / Walls Collapse" },
  { value: "windows_doors", labelAr: "تضرر النوافذ والأبواب فقط", labelEn: "Windows & Doors Only" },
  { value: "water_sanitation", labelAr: "تضرر شبكة المياه والصرف الصحي", labelEn: "Water & Sanitation" },
  { value: "electricity", labelAr: "تضرر الشبكة الكهربائية", labelEn: "Electrical System" },
  { value: "total_destruction", labelAr: "دمار كامل للمبنى", labelEn: "Total Destruction" },
];

interface FormData {
  requesterName: string;
  requesterPhone: string;
  governorate: string;
  area: string;
  block: string;
  buildingType: string;
  damageType: string;
  damageDescription: string;
  imageUrl: string;
  familySize: number;
  urgencyLevel: string;
  ageOver60: number;
  childrenUnder5: number;
  chronicConditions: boolean;
  lossOfIncome: boolean;
}

const initial: FormData = {
  requesterName: "",
  requesterPhone: "",
  governorate: "",
  area: "",
  block: "",
  buildingType: "family_home",
  damageType: "roof_walls",
  damageDescription: "",
  imageUrl: "",
  familySize: 4,
  urgencyLevel: "medium",
  ageOver60: 0,
  childrenUnder5: 0,
  chronicConditions: false,
  lossOfIncome: false,
};

export default function RebuildPermit() {
  const { t, isRtl } = useLanguage();
  const [form, setForm] = useState<FormData>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<{
    id: string;
    caseId: string;
    priorityScore: number;
    aiAnalysis: {
      severity: "minor" | "moderate" | "severe" | "catastrophic";
      safetyRisk: "low" | "medium" | "high";
      recommendedMaterials: string[];
      reasoning: string;
    };
  } | null>(null);

  // Load Howeity sovereign identity from localStorage
  const [sovereignDid, setSovereignDid] = useState<string | null>(null);
  const [isSigned, setIsSigned] = useState(false);

  useEffect(() => {
    const did = localStorage.getItem("howeity_did");
    const profile = sessionStorage.getItem("howeity_profile");
    if (did) setSovereignDid(did);
    if (profile) {
      try {
        const parsed = JSON.parse(profile);
        if (parsed.name) setForm(prev => ({ ...prev, requesterName: parsed.name }));
        if (parsed.area) setForm(prev => ({ ...prev, area: parsed.area }));
        if (parsed.governorate) setForm(prev => ({ ...prev, governorate: parsed.governorate }));
      } catch {}
    }
  }, []);

  const update = <K extends keyof FormData>(key: K, val: FormData[K]) => {
    setForm(prev => ({ ...prev, [key]: val }));
    if (errors[key]) setErrors(prev => ({ ...prev, [key]: undefined }));
  };

  const validate = (): boolean => {
    const e: Partial<Record<keyof FormData, string>> = {};
    if (!form.requesterName.trim()) e.requesterName = t("form.required");
    if (!form.requesterPhone.trim()) e.requesterPhone = t("form.required");
    if (!form.governorate) e.governorate = t("form.required");
    if (!form.area.trim()) e.area = t("form.required");
    if (!form.damageDescription.trim()) e.damageDescription = t("form.required");
    if (form.familySize < 1) e.familySize = isRtl ? "يجب أن يكون شخص واحد على الأقل" : "Must be at least 1 person";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    setSubmitError("");
    setIsSigned(false);

    try {
      // Build deterministic payload to sign
      const payload = JSON.stringify({
        requesterName: form.requesterName,
        governorate: form.governorate,
        area: form.area,
        damageType: form.damageType,
        urgencyLevel: form.urgencyLevel,
        ts: new Date().toISOString().split("T")[0],
      });

      // Attempt Ed25519 signing with stored mnemonic
      let requesterDid: string | undefined;
      let signature: string | undefined;
      const storedMnemonic = getSessionMnemonic();
      const storedDid = localStorage.getItem("howeity_did");
      if (storedMnemonic && storedDid) {
        try {
          signature = await signWithMnemonic(storedMnemonic, payload);
          requesterDid = storedDid;
          setIsSigned(true);
        } catch {
          // Continue without signing if key derivation fails
        }
      }

      const res = await fetch("/api/rebuild/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          requesterDid,
          signature,
          signedPayload: requesterDid ? payload : undefined,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(isRtl ? errorData.messageAr : errorData.messageEn || "Failed to submit rebuild request");
      }

      const data = await res.json();
      setResult(data);
    } catch (err: any) {
      setSubmitError(err.message || t("common.error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (result) {
    const severityColors = {
      minor: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-300 dark:border-emerald-900/50",
      moderate: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-300 dark:border-amber-900/50",
      severe: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/20 dark:text-orange-300 dark:border-orange-900/50",
      catastrophic: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/20 dark:text-rose-300 dark:border-rose-900/50",
    };

    const riskColors = {
      low: "text-emerald-600 dark:text-emerald-400",
      medium: "text-amber-600 dark:text-amber-400",
      high: "text-rose-600 dark:text-rose-400",
    };

    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Navbar />
        <main id="main-content" className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="w-full max-w-2xl text-center" role="status" aria-live="polite">
            <div className="relative w-16 h-16 mx-auto mb-6">
              <span className="absolute inset-0 rounded-full bg-emerald-500/15 animate-pulse" aria-hidden />
              <div className="relative w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center border-2 border-emerald-500/30">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>

            <h1 className="text-2xl font-bold text-foreground mb-2">{t("rebuild.request.success")}</h1>
            <p className="text-muted-foreground mb-8">
              {isRtl ? "تم استلام الطلب وتمريره عبر نظام ذكاء السلامة لجدولة الأولويات." : "Request received and analyzed for recovery prioritisation."}
            </p>

            <div className="bg-muted/50 border rounded-xl p-6 mb-8 text-start space-y-6">
              <div className="flex items-center justify-between border-b pb-4">
                <div>
                  <span className="text-xs text-muted-foreground uppercase tracking-wider block">{isRtl ? "رمز التتبع" : "Tracking Code"}</span>
                  <span className="text-2xl font-bold text-primary font-mono tracking-wider">{result.caseId}</span>
                  {/* Sovereign DID Signature Badge */}
                  {isSigned && sovereignDid && (
                    <div className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 w-fit">
                      <BadgeCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div>
                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 block">
                          {isRtl ? "موقّع سيادياً بـ Howeity" : "Sovereignly Signed via Howeity"}
                        </span>
                        <span className="text-[9px] font-mono text-emerald-600/70 dark:text-emerald-400/60 block truncate max-w-[220px]" dir="ltr">
                          {sovereignDid}
                        </span>
                      </div>
                      <Fingerprint className="h-3.5 w-3.5 text-emerald-500/60 shrink-0" />
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <div className="relative flex items-center justify-center">
                    <svg className="w-16 h-16 transform -rotate-90">
                      <circle cx="32" cy="32" r="28" className="stroke-muted" strokeWidth="4" fill="transparent" />
                      <circle
                        cx="32"
                        cy="32"
                        r="28"
                        className="stroke-primary transition-all duration-1000 ease-out"
                        strokeWidth="4"
                        fill="transparent"
                        strokeDasharray={175.93}
                        strokeDashoffset={175.93 * (1 - result.priorityScore / 100)}
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="absolute text-sm font-extrabold font-mono text-foreground">{result.priorityScore}%</span>
                  </div>
                  <div className="text-start">
                    <span className="text-xs text-muted-foreground uppercase tracking-wider block">{isRtl ? "رقم الأولوية الإجمالي" : "Overall Priority Score"}</span>
                    <span className="text-xs font-semibold text-primary">{isRtl ? "تحليل ذكاء السلامة" : "Safety AI Analytics"}</span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-foreground flex items-center gap-2 mb-3">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  {t("rebuild.request.ai_title")}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className={`p-4 border rounded-lg flex flex-col justify-between ${severityColors[result.aiAnalysis.severity]}`}>
                    <span className="text-xs opacity-80 uppercase tracking-wider block mb-1">{t("rebuild.request.severity")}</span>
                    <span className="text-lg font-bold capitalize">
                      {isRtl ? {
                        minor: "ضرر طفيف",
                        moderate: "ضرر متوسط",
                        severe: "ضرر شديد",
                        catastrophic: "انهيار كامل / كارثي",
                      }[result.aiAnalysis.severity] : result.aiAnalysis.severity}
                    </span>
                  </div>

                  <div className="p-4 border rounded-lg flex flex-col justify-between bg-card">
                    <span className="text-xs text-muted-foreground uppercase tracking-wider block mb-1">{t("rebuild.request.safety")}</span>
                    <span className={`text-lg font-bold capitalize flex items-center gap-1.5 ${riskColors[result.aiAnalysis.safetyRisk]}`}>
                      <HardHat className="h-4 w-4" />
                      {isRtl ? {
                        low: "منخفض الخطورة",
                        medium: "متوسط الخطورة",
                        high: "خطورة عالية / خطر الانهيار",
                      }[result.aiAnalysis.safetyRisk] : result.aiAnalysis.safetyRisk}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs text-muted-foreground uppercase tracking-wider block">{t("rebuild.request.ai_reasoning")}</span>
                <p className="text-sm text-foreground bg-card p-4 border rounded-lg leading-relaxed font-sans">{result.aiAnalysis.reasoning}</p>
              </div>

              <div className="space-y-2">
                <span className="text-xs text-muted-foreground uppercase tracking-wider block">{t("rebuild.request.materials")}</span>
                <div className="flex flex-wrap gap-2">
                  {result.aiAnalysis.recommendedMaterials.map((mat, i) => (
                    <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium border border-primary/20">
                      <Hammer className="h-3 w-3" />
                      {mat}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button asChild>
                <Link href="/rebuild">
                  {isRtl ? "لوحة الإعمار" : "Rebuild Dashboard"}
                </Link>
              </Button>
              <Button variant="outline" onClick={() => setResult(null)}>
                {isRtl ? "تقديم طلب آخر" : "Submit Another"}
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" className="flex-1 px-4 py-10">
        <div className="container mx-auto max-w-2xl">
          <div className="page-hero">
            <div className="page-hero-content">
              <div className="page-hero-icon-container">
                <Flame className="page-hero-icon" />
              </div>
              <div>
                <h1 className="page-hero-title">{t("rebuild.permit.title")}</h1>
                <p className="page-hero-subtitle">{t("rebuild.permit.subtitle")}</p>
              </div>
            </div>
          </div>

          <TrustStrip className="mb-8" />

          <form onSubmit={handleSubmit} className="space-y-6">
            {submitError && (
              <div className="p-4 bg-destructive/10 text-destructive border border-destructive/20 rounded-lg text-sm flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {/* CARD 1: Applicant Details */}
            <div className="bg-card rounded-xl border shadow-sm p-6 space-y-4">
              <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground border-b pb-2">
                <Fingerprint className="h-4.5 w-4.5 text-primary" />
                {isRtl ? "بيانات مقدم الطلب" : "Applicant Details"}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="name">{isRtl ? "اسم مقدم الطلب" : "Applicant Name"}</Label>
                  <Input id="name" value={form.requesterName} onChange={e => update("requesterName", e.target.value)} required />
                  {errors.requesterName && <span className="text-xs text-destructive">{errors.requesterName}</span>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="phone">{isRtl ? "الهاتف / الواتساب" : "Phone / WhatsApp"}</Label>
                  <Input id="phone" value={form.requesterPhone} onChange={e => update("requesterPhone", e.target.value)} placeholder="+970" dir="ltr" required />
                  {errors.requesterPhone && <span className="text-xs text-destructive">{errors.requesterPhone}</span>}
                </div>
              </div>
            </div>

            {/* CARD 2: Location Information */}
            <div className="bg-card rounded-xl border shadow-sm p-6 space-y-4">
              <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground border-b pb-2">
                <MapPin className="h-4.5 w-4.5 text-primary" />
                {isRtl ? "معلومات الموقع الجغرافي" : "Location Information"}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="gov">{t("request.governorate")}</Label>
                  <Select value={form.governorate} onValueChange={v => update("governorate", v)}>
                    <SelectTrigger id="gov"><SelectValue placeholder={t("request.governorate")} /></SelectTrigger>
                    <SelectContent>
                      {GOVERNORATES.map(g => (
                        <SelectItem key={g.value} value={g.value}>{t(g.labelKey)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.governorate && <span className="text-xs text-destructive">{errors.governorate}</span>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="area">{isRtl ? "الحي / المخيم" : "Neighborhood / Area"}</Label>
                  <Input id="area" value={form.area} onChange={e => update("area", e.target.value)} placeholder={isRtl ? "مثال: الرمال" : "e.g. Al-Rimal"} required />
                  {errors.area && <span className="text-xs text-destructive">{errors.area}</span>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="block">{isRtl ? "البلوك / الشارع (إن وجد)" : "Block / Street (Optional)"}</Label>
                  <Input id="block" value={form.block} onChange={e => update("block", e.target.value)} placeholder={isRtl ? "مثال: A3" : "e.g. A3"} />
                </div>
              </div>
            </div>

            {/* CARD 3: Building & Damage Specifications */}
            <div className="bg-card rounded-xl border shadow-sm p-6 space-y-4">
              <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground border-b pb-2">
                <Building2 className="h-4.5 w-4.5 text-primary" />
                {isRtl ? "تفاصيل المبنى والأضرار" : "Building & Damage Specifications"}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="building-type">{isRtl ? "نوع المبنى" : "Building Type"}</Label>
                  <Select value={form.buildingType} onValueChange={v => update("buildingType", v)}>
                    <SelectTrigger id="building-type"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {BUILDING_TYPES.map(b => (
                        <SelectItem key={b.value} value={b.value}>{isRtl ? b.labelAr : b.labelEn}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="damage-type">{isRtl ? "نوع الضرر الرئيسي" : "Primary Damage Type"}</Label>
                  <Select value={form.damageType} onValueChange={v => update("damageType", v)}>
                    <SelectTrigger id="damage-type"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {DAMAGE_TYPES.map(d => (
                        <SelectItem key={d.value} value={d.value}>{isRtl ? d.labelAr : d.labelEn}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="family-size">{isRtl ? "عدد أفراد الأسرة المستفيدة" : "Number of Family Members"}</Label>
                  <Input id="family-size" type="number" min={1} value={form.familySize} onChange={e => update("familySize", parseInt(e.target.value) || 1)} dir="ltr" required />
                  {errors.familySize && <span className="text-xs text-destructive">{errors.familySize}</span>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="urgency">{isRtl ? "مستوى الاستعجال التقديري" : "Estimated Urgency"}</Label>
                  <Select value={form.urgencyLevel} onValueChange={v => update("urgencyLevel", v)}>
                    <SelectTrigger id="urgency"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">{t("urgency.low")}</SelectItem>
                      <SelectItem value="medium">{t("urgency.medium")}</SelectItem>
                      <SelectItem value="high">{t("urgency.high")}</SelectItem>
                      <SelectItem value="critical">{t("urgency.critical")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="image">{isRtl ? "صورة الأضرار (رابط الصورة / اختياري)" : "Damage Image (URL / Optional)"}</Label>
                <div className="border border-dashed border-border rounded-xl p-6 text-center hover:bg-muted/10 transition-all relative overflow-hidden group">
                  <div className="absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-primary/20 group-hover:border-primary transition-colors"></div>
                  <div className="absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-primary/20 group-hover:border-primary transition-colors"></div>
                  <div className="absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-primary/20 group-hover:border-primary transition-colors"></div>
                  <div className="absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-primary/20 group-hover:border-primary transition-colors"></div>
                  
                  {form.imageUrl ? (
                    <div className="space-y-3">
                      <img src={form.imageUrl} alt="Damage preview" className="max-h-36 mx-auto rounded-lg object-cover border shadow-sm" onError={(e) => { (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1594913785162-e6785b49eed9?w=500'; }} />
                      <div className="flex gap-2 justify-center">
                        <Input
                          id="image"
                          type="url"
                          value={form.imageUrl}
                          onChange={e => update("imageUrl", e.target.value)}
                          placeholder="http://..."
                          className="max-w-xs text-xs"
                          dir="ltr"
                        />
                        <Button variant="ghost" size="sm" onClick={() => update("imageUrl", "")} className="h-8">
                          {isRtl ? "إلغاء" : "Clear"}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 cursor-pointer" onClick={() => {
                      const url = prompt(isRtl ? "أدخل رابط الصورة لتجربتها:" : "Enter image URL for demo:");
                      if (url) update("imageUrl", url);
                    }}>
                      <Camera className="h-10 w-10 text-muted-foreground/45 mx-auto group-hover:scale-105 transition-transform" />
                      <p className="text-xs font-semibold text-foreground">{isRtl ? "انقر لإضافة رابط الصورة" : "Click to add image URL"}</p>
                      <p className="text-[10px] text-muted-foreground">{isRtl ? "محاكاة رفع الصور لمعاينة الأضرار" : "Simulate image upload for damage inspection"}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="desc">{isRtl ? "وصف الأضرار بالتفصيل" : "Detailed Damage Description"}</Label>
                <Textarea id="desc" value={form.damageDescription} onChange={e => update("damageDescription", e.target.value)} rows={4} placeholder={isRtl ? "يرجى كتابة تفاصيل الأضرار وحجم الضرر في الهيكل الداخلي أو الخارجي..." : "Provide detailed description of cracked walls, structural damage, water connections..."} required />
                {errors.damageDescription && <span className="text-xs text-destructive">{errors.damageDescription}</span>}
              </div>
            </div>

            {/* CARD 4: VulneraMind Vulnerability Assessment Section */}
            <div className="border border-primary/20 rounded-xl p-6 bg-primary/[0.01] shadow-sm space-y-4">
              <h3 className="text-sm font-semibold flex items-center gap-1.5 text-foreground">
                <ShieldCheck className="h-5 w-5 text-primary" />
                {isRtl ? "مؤشرات الهشاشة والضعف (VulneraMind)" : "Vulnerability Assessment (VulneraMind)"}
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="age-over-60">{isRtl ? "عدد كبار السن في الأسرة (أكبر من 60 سنة)" : "Elderly members (60+)"}</Label>
                  <Input id="age-over-60" type="number" min={0} value={form.ageOver60} onChange={e => update("ageOver60", parseInt(e.target.value) || 0)} dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="children-under-5">{isRtl ? "عدد الأطفال (أقل من 5 سنوات)" : "Children under 5"}</Label>
                  <Input id="children-under-5" type="number" min={0} value={form.childrenUnder5} onChange={e => update("childrenUnder5", parseInt(e.target.value) || 0)} dir="ltr" />
                </div>
              </div>

               <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <label className="flex items-start gap-3 p-4 rounded-xl border bg-card hover:bg-muted/40 cursor-pointer transition-all duration-300 active:scale-[0.98] has-[:checked]:border-primary has-[:checked]:bg-primary/[0.02] has-[:checked]:shadow-[0_0_12px_rgba(var(--primary),0.1)]">
                  <input
                    type="checkbox"
                    id="chronic-conditions"
                    checked={form.chronicConditions}
                    onChange={e => update("chronicConditions", e.target.checked)}
                    className="rounded border-gray-300 text-primary focus:ring-primary/20 h-4 w-4 mt-0.5 transition-colors cursor-pointer"
                  />
                  <div className="space-y-0.5">
                    <span className="text-xs font-semibold text-foreground select-none block">
                      {isRtl ? "أمراض مزمنة أو إعاقات" : "Chronic Conditions / Disabilities"}
                    </span>
                    <span className="text-[10px] text-muted-foreground block">
                      {isRtl ? "وجود أمراض مزمنة أو إعاقات حادة بالمنزل" : "Presence of chronic illness or severe disabilities"}
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-4 rounded-xl border bg-card hover:bg-muted/40 cursor-pointer transition-all duration-300 active:scale-[0.98] has-[:checked]:border-primary has-[:checked]:bg-primary/[0.02] has-[:checked]:shadow-[0_0_12px_rgba(var(--primary),0.1)]">
                  <input
                    type="checkbox"
                    id="loss-of-income"
                    checked={form.lossOfIncome}
                    onChange={e => update("lossOfIncome", e.target.checked)}
                    className="rounded border-gray-300 text-primary focus:ring-primary/20 h-4 w-4 mt-0.5 transition-colors cursor-pointer"
                  />
                  <div className="space-y-0.5">
                    <span className="text-xs font-semibold text-foreground select-none block">
                      {isRtl ? "فقدان تام لمصدر الدخل" : "Loss of Income"}
                    </span>
                    <span className="text-[10px] text-muted-foreground block">
                      {isRtl ? "فقدان كامل لمصدر الدخل بسبب الأوضاع الحالية" : "Complete loss of income or severe financial distress"}
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <Button type="submit" className="w-full h-11 transition-all duration-300 active:scale-[0.98]" disabled={isSubmitting}>
              {isSubmitting ? (
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="h-4 w-4 animate-spin text-primary-foreground" />
                  <span className="animate-pulse">
                    {isRtl ? "جاري تحليل هيكل المبنى بواسطة VulneraMind AI..." : "VulneraMind AI Analyzing Structural Integrity..."}
                  </span>
                </span>
              ) : (
                <span className="flex items-center justify-center gap-2">
                  <Flame className="h-4 w-4" />
                  {isRtl ? "إرسال طلب إذن الترميم والتقييم" : "Submit and Run AI Assessment"}
                </span>
              )}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
