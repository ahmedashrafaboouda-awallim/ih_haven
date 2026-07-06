import { useState } from "react";
import { useLocation } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { GOVERNORATES } from "@/components/ListingCard";
import {
  AlertTriangle,
  Copy,
  CheckCircle2,
  Loader2,
  Search,
  ShieldAlert,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAnnounce } from "@/components/A11yAnnouncer";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const INJURY_TYPES = [
  "shrapnel",
  "burn",
  "amputation",
  "spinal",
  "head",
  "chest",
  "organ_failure",
  "cancer",
  "chronic",
  "other",
] as const;

const INJURY_LABELS_AR: Record<string, string> = {
  shrapnel: "إصابة شظايا",
  burn: "حروق",
  amputation: "بتر",
  spinal: "إصابة في العمود الفقري",
  head: "إصابة في الرأس",
  chest: "إصابة في الصدر",
  organ_failure: "فشل في عضو",
  cancer: "سرطان",
  chronic: "مرض مزمن",
  other: "أخرى",
};
const INJURY_LABELS_EN: Record<string, string> = {
  shrapnel: "Shrapnel wound",
  burn: "Burn",
  amputation: "Amputation",
  spinal: "Spinal injury",
  head: "Head injury",
  chest: "Chest injury",
  organ_failure: "Organ failure",
  cancer: "Cancer",
  chronic: "Chronic illness",
  other: "Other",
};

const URGENCY_OPTIONS: Array<{
  value: "critical" | "severe" | "urgent";
  ar: string;
  en: string;
  arDesc: string;
  enDesc: string;
}> = [
  {
    value: "critical",
    ar: "حرج — خطر مباشر على الحياة",
    en: "Critical — immediate threat to life",
    arDesc: "المريض في خطر مباشر، كل ساعة تَفرق. يحتاج إخلاء فوري.",
    enDesc: "Patient at immediate risk; every hour matters. Needs evacuation now.",
  },
  {
    value: "severe",
    ar: "شديد — تدهور سريع متوقَّع",
    en: "Severe — rapid deterioration expected",
    arDesc: "حالة متدهورة، يحتاج إخلاء خلال أيام قليلة لمنع تفاقم لا يمكن إصلاحه.",
    enDesc: "Worsening condition; needs evacuation within days to prevent irreversible harm.",
  },
  {
    value: "urgent",
    ar: "عاجل — حاجة طبية لا يمكن تلبيتها داخل غزة",
    en: "Urgent — medical need cannot be met inside Gaza",
    arDesc: "حالة لا تسمح بها قدرات المستشفيات الحالية في غزة. يحتاج إخلاء مُجدوَل.",
    enDesc: "Care unavailable in Gaza's current hospital capacity. Needs scheduled evacuation.",
  },
];

const STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  submitted: { ar: "تم الاستلام", en: "Submitted" },
  reviewing: { ar: "قيد المراجعة الطبية", en: "Under medical review" },
  awaiting_coord: { ar: "بانتظار التنسيق على المعبر", en: "Awaiting border coordination" },
  in_transit: { ar: "في طريقه للإخلاء", en: "In transit" },
  completed: { ar: "تم الإخلاء", en: "Evacuation completed" },
  declined: { ar: "لم يُقبل الطلب", en: "Request declined" },
};

type FormState = {
  patientName: string;
  patientAge: string;
  patientGender: "male" | "female" | "unknown";
  injuryType: string;
  injuryDescription: string;
  urgencyLevel: "critical" | "severe" | "urgent" | "";
  currentLocation: string;
  currentLocationGov: string;
  contactPhone: string;
  companionInfo: string;
  needsBorder: "rafah" | "erez" | "either";
  requiresPediatric: boolean;
};

const EMPTY_FORM: FormState = {
  patientName: "",
  patientAge: "",
  patientGender: "unknown",
  injuryType: "shrapnel",
  injuryDescription: "",
  urgencyLevel: "",
  currentLocation: "",
  currentLocationGov: "",
  contactPhone: "",
  companionInfo: "",
  needsBorder: "either",
  requiresPediatric: false,
};

function govLabel(value: string, isRtl: boolean): string {
  if (!isRtl) return value;
  const slug = GOVERNORATES.find((g) => g.value === value)?.slug;
  switch (slug) {
    case "north_gaza": return "شمال غزة";
    case "gaza_city": return "مدينة غزة";
    case "central_gaza": return "المنطقة الوسطى";
    case "khan_yunis": return "خان يونس";
    case "rafah": return "رفح";
    default: return value;
  }
}

export default function MedicalEvacuation() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const { announce, announceAssertive } = useAnnounce();
  const [, setLocation] = useLocation();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<{ trackingCode: string; id: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trackInput, setTrackInput] = useState("");

  function setField<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((prev) => ({ ...prev, [k]: v }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.urgencyLevel) {
      const msg = isRtl ? "يرجى اختيار مستوى الأولوية." : "Please choose an urgency level.";
      setError(msg);
      announceAssertive(msg);
      return;
    }
    if (!form.patientName.trim() || !form.injuryDescription.trim() ||
        !form.currentLocation.trim() || !form.currentLocationGov ||
        !form.contactPhone.trim()) {
      const msg = isRtl ? "يرجى تعبئة جميع الحقول المطلوبة." : "Please fill all required fields.";
      setError(msg);
      announceAssertive(msg);
      return;
    }
    setSubmitting(true);
    try {
      const body = {
        patientName: form.patientName.trim(),
        patientAge: form.patientAge.trim() === "" ? null : Number(form.patientAge),
        patientGender: form.patientGender,
        injuryType: form.injuryType,
        injuryDescription: form.injuryDescription.trim(),
        urgencyLevel: form.urgencyLevel,
        currentLocation: form.currentLocation.trim(),
        currentLocationGov: form.currentLocationGov,
        contactPhone: form.contactPhone.trim(),
        companionInfo: form.companionInfo.trim(),
        needsBorder: form.needsBorder,
        requiresPediatric: form.requiresPediatric,
      };
      const r = await fetch(`${API_BASE}/medical-evacuations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.message || "submit failed");
      }
      const j = (await r.json()) as { id: string; trackingCode: string };
      setSuccess({ id: j.id, trackingCode: j.trackingCode });
      announce(isRtl
        ? `تم استلام طلب الإخلاء. رمز التتبع ${j.trackingCode}.`
        : `Evacuation request received. Tracking code ${j.trackingCode}.`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const msg = isRtl
        ? "تعذّر إرسال الطلب. تحقّق من الاتصال وحاول مجددًا."
        : "Could not submit the request. Check your connection and try again.";
      setError(msg);
      announceAssertive(msg);
    } finally {
      setSubmitting(false);
    }
  }

  function copyCode() {
    if (!success) return;
    void navigator.clipboard.writeText(success.trackingCode).then(() => {
      toast({
        title: isRtl ? "تم نسخ الرمز" : "Code copied",
      });
    });
  }

  function goTrack() {
    const code = trackInput.trim().toUpperCase();
    if (!code) return;
    setLocation(`/medical-evacuation/track/${encodeURIComponent(code)}`);
  }

  if (success) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Navbar />
        <main id="main-content" className="flex-1">
          <section className="border-b bg-gradient-to-b from-red-600/10 to-transparent">
            <div className="container mx-auto px-4 py-12 max-w-2xl text-center">
              <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center mb-6">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-300" />
              </div>
              <h1 className="text-display-2 text-balance mb-3">
                {isRtl ? "تم استلام طلبك" : "Your request was received"}
              </h1>
              <p className="text-muted-foreground mb-8">
                {isRtl
                  ? "احفظ هذا الرمز. ستحتاجه في كل مرة تتحقّق فيها من حالة الطلب. سنتواصل معك على الرقم الذي قدّمتَه."
                  : "Save this code. You'll need it every time you check status. We will contact you on the phone you provided."}
              </p>

              <Card className="border-2 border-red-600/30 bg-red-50/40 dark:bg-red-950/20 mb-6">
                <CardContent className="p-6">
                  <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
                    {isRtl ? "رمز التتبع" : "Tracking code"}
                  </div>
                  <div
                    className="text-4xl md:text-5xl font-mono font-bold tracking-wider text-red-700 dark:text-red-300 select-all break-all"
                    data-testid="text-tracking-code"
                    dir="ltr"
                  >
                    {success.trackingCode}
                  </div>
                  <Button
                    onClick={copyCode}
                    variant="outline"
                    className="mt-4"
                    data-testid="button-copy-code"
                  >
                    <Copy className="h-4 w-4 me-2" />
                    {isRtl ? "نسخ الرمز" : "Copy code"}
                  </Button>
                </CardContent>
              </Card>

              <div className="rounded-xl border bg-card p-5 text-start space-y-2 mb-6">
                <p className="font-semibold">
                  {isRtl ? "احفظ هذا الرمز — Save this code." : "Save this code — احفظ هذا الرمز."}
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {isRtl
                    ? "استخدمه في صفحة التتبع لمتابعة حالة طلب الإخلاء. سنتواصل معك على رقم الهاتف الذي قدّمته إذا توفّر تأكيد أو احتجنا معلومات إضافية."
                    : "Use it on the tracking page to check the status of your evacuation request. We will contact you on the phone you provided if a slot opens or if we need more information."}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button
                  onClick={() => setLocation(`/medical-evacuation/track/${encodeURIComponent(success.trackingCode)}`)}
                  className="bg-red-600 hover:bg-red-700 text-white"
                  data-testid="button-go-track"
                >
                  {isRtl ? "اذهب إلى صفحة التتبع" : "Go to tracking page"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => { setSuccess(null); setForm(EMPTY_FORM); }}
                  data-testid="button-new-request"
                >
                  {isRtl ? "إرسال طلب آخر" : "Submit another request"}
                </Button>
              </div>
            </div>
          </section>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" className="flex-1">
        {/* URGENT hero */}
        <section className="relative border-b bg-gradient-to-b from-red-600/10 via-red-500/5 to-transparent">
          <div className="absolute inset-x-0 top-0 h-1 bg-red-600" aria-hidden />
          <div className="container mx-auto px-4 py-10 md:py-12 max-w-3xl">
            <div className="flex items-center gap-2 mb-3">
              <Badge variant="destructive" className="gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                {isRtl ? "أولوية حياة" : "Life-critical priority"}
              </Badge>
            </div>
            <h1 className="text-display-2 text-balance mb-3">
              {isRtl ? "إخلاء طبّي عاجل" : "Urgent Medical Evacuation"}
              <span className="block text-lg md:text-xl text-muted-foreground font-normal mt-2">
                {isRtl
                  ? "Urgent Medical Evacuation — للحالات التي تهدّد الحياة وتحتاج عبور خارج غزة"
                  : "إخلاء طبّي عاجل — for life-threatening cases needing transit out of Gaza"}
              </span>
            </h1>
            <p className="text-muted-foreground leading-relaxed max-w-2xl">
              {isRtl
                ? "هذا المسار مخصّص للحالات الحرجة فقط. ستُراجَع الطلبات يدويًا بأسرع وقت ممكن. الرجاء تعبئة كل المعلومات بدقة — كل تفصيل يُسرّع القرار."
                : "This intake is for critical cases only. Submissions are reviewed manually as fast as possible. Please fill every field accurately — every detail speeds the decision."}
            </p>
          </div>
        </section>

        <section className="container mx-auto px-4 py-8 max-w-3xl">
          <form onSubmit={submit} className="space-y-8" data-testid="form-medevac">
            {/* Patient identity */}
            <Card>
              <CardContent className="p-6 space-y-5">
                <h2 className="text-lg font-semibold">
                  {isRtl ? "معلومات المريض" : "Patient information"}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="med-name">
                      {isRtl ? "الاسم الكامل للمريض" : "Patient full name"}
                      <span className="text-red-600 ms-1">*</span>
                    </Label>
                    <Input
                      id="med-name"
                      value={form.patientName}
                      onChange={(e) => setField("patientName", e.target.value)}
                      required
                      aria-required="true"
                      aria-describedby={error ? "med-form-error" : undefined}
                      data-testid="input-patient-name"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="med-age">{isRtl ? "العمر (سنوات)" : "Age (years)"}</Label>
                    <Input
                      id="med-age"
                      type="number"
                      min={0}
                      max={130}
                      value={form.patientAge}
                      onChange={(e) => setField("patientAge", e.target.value)}
                      dir="ltr"
                      data-testid="input-patient-age"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{isRtl ? "الجنس" : "Gender"}</Label>
                    <Select
                      value={form.patientGender}
                      onValueChange={(v) => setField("patientGender", v as FormState["patientGender"])}
                    >
                      <SelectTrigger data-testid="select-gender" aria-label={isRtl ? "الجنس" : "Gender"}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="male">{isRtl ? "ذكر" : "Male"}</SelectItem>
                        <SelectItem value="female">{isRtl ? "أنثى" : "Female"}</SelectItem>
                        <SelectItem value="unknown">{isRtl ? "غير محدد" : "Unspecified"}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Medical condition */}
            <Card>
              <CardContent className="p-6 space-y-5">
                <h2 className="text-lg font-semibold">
                  {isRtl ? "الحالة الطبية" : "Medical condition"}
                </h2>
                <div className="space-y-1.5">
                  <Label>{isRtl ? "نوع الإصابة / المرض" : "Injury / illness type"}<span className="text-red-600 ms-1">*</span></Label>
                  <Select
                    value={form.injuryType}
                    onValueChange={(v) => setField("injuryType", v)}
                  >
                    <SelectTrigger data-testid="select-injury-type" aria-label={isRtl ? "نوع الإصابة / المرض" : "Injury / illness type"}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {INJURY_TYPES.map((it) => (
                        <SelectItem key={it} value={it}>
                          {(isRtl ? INJURY_LABELS_AR : INJURY_LABELS_EN)[it]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="med-desc">
                    {isRtl ? "وصف الحالة الطبية" : "Medical description"}
                    <span className="text-red-600 ms-1">*</span>
                  </Label>
                  <Textarea
                    id="med-desc"
                    rows={4}
                    value={form.injuryDescription}
                    onChange={(e) => setField("injuryDescription", e.target.value)}
                    placeholder={isRtl
                      ? "اكتب التشخيص، تاريخ الإصابة، الأعراض الحالية، أي علاج تلقّاه المريض حتى الآن."
                      : "Diagnosis, date of injury, current symptoms, any treatment received so far."}
                    required
                    aria-required="true"
                    aria-describedby={error ? "med-form-error" : undefined}
                    data-testid="textarea-injury-description"
                  />
                </div>

                <div className="space-y-3 pt-2">
                  <Label className="text-sm font-semibold">
                    {isRtl ? "مستوى الأولوية" : "Urgency level"}
                    <span className="text-red-600 ms-1">*</span>
                  </Label>
                  <RadioGroup
                    value={form.urgencyLevel}
                    onValueChange={(v) => setField("urgencyLevel", v as FormState["urgencyLevel"])}
                    className="space-y-3"
                  >
                    {URGENCY_OPTIONS.map((opt) => {
                      const tone = opt.value === "critical"
                        ? "border-red-600/50 bg-red-50/40 dark:bg-red-950/20"
                        : opt.value === "severe"
                        ? "border-orange-500/50 bg-orange-50/40 dark:bg-orange-950/20"
                        : "border-amber-500/50 bg-amber-50/40 dark:bg-amber-950/20";
                      return (
                        <label
                          key={opt.value}
                          className={`flex items-start gap-3 rounded-lg border-2 p-4 cursor-pointer transition-colors hover:bg-accent/30 ${form.urgencyLevel === opt.value ? tone : "border-border"}`}
                        >
                          <RadioGroupItem
                            value={opt.value}
                            className="mt-1"
                            data-testid={`radio-urgency-${opt.value}`}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold">
                              {isRtl ? opt.ar : opt.en}
                            </div>
                            <div className="text-sm text-muted-foreground mt-1 leading-relaxed">
                              {isRtl ? opt.arDesc : opt.enDesc}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </RadioGroup>
                </div>

                <label className="flex items-start gap-3 pt-2 cursor-pointer">
                  <Checkbox
                    checked={form.requiresPediatric}
                    onCheckedChange={(v) => setField("requiresPediatric", !!v)}
                    data-testid="checkbox-pediatric"
                    className="mt-0.5"
                  />
                  <span className="text-sm leading-snug">
                    {isRtl
                      ? "المريض طفل أو يحتاج رعاية طبية متخصّصة للأطفال."
                      : "Patient is a child or needs specialised pediatric care."}
                  </span>
                </label>
              </CardContent>
            </Card>

            {/* Location & contact */}
            <Card>
              <CardContent className="p-6 space-y-5">
                <h2 className="text-lg font-semibold">
                  {isRtl ? "الموقع وبيانات الاتصال" : "Location & contact"}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="med-loc">
                      {isRtl ? "العنوان الحالي / المستشفى" : "Current address / hospital"}
                      <span className="text-red-600 ms-1">*</span>
                    </Label>
                    <Input
                      id="med-loc"
                      value={form.currentLocation}
                      onChange={(e) => setField("currentLocation", e.target.value)}
                      placeholder={isRtl ? "مثال: مستشفى الشفاء، الحي…" : "e.g. Al-Shifa hospital, neighborhood…"}
                      required
                      aria-required="true"
                      aria-describedby={error ? "med-form-error" : undefined}
                      data-testid="input-current-location"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{isRtl ? "المحافظة" : "Governorate"}<span className="text-red-600 ms-1">*</span></Label>
                    <Select
                      value={form.currentLocationGov}
                      onValueChange={(v) => setField("currentLocationGov", v)}
                    >
                      <SelectTrigger data-testid="select-governorate" aria-label={isRtl ? "المحافظة" : "Governorate"}>
                        <SelectValue placeholder={isRtl ? "اختر…" : "Select…"} />
                      </SelectTrigger>
                      <SelectContent>
                        {GOVERNORATES.map((g) => (
                          <SelectItem key={g.slug} value={g.value}>
                            {govLabel(g.value, isRtl)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="med-phone">
                      {isRtl ? "رقم هاتف للتواصل" : "Contact phone"}
                      <span className="text-red-600 ms-1">*</span>
                    </Label>
                    <Input
                      id="med-phone"
                      value={form.contactPhone}
                      onChange={(e) => setField("contactPhone", e.target.value)}
                      placeholder="+970 59 xxx xxxx"
                      dir="ltr"
                      required
                      aria-required="true"
                      aria-describedby={error ? "med-form-error" : undefined}
                      data-testid="input-contact-phone"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20 p-3 flex gap-3 text-sm">
                  <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
                  <p className="text-amber-900 dark:text-amber-100 leading-relaxed">
                    {isRtl
                      ? "خصوصية: رقم الهاتف يبقى داخل لوحة الإدارة الطبية فقط. لا يظهر أبدًا في صفحة التتبع العامة."
                      : "Privacy: your phone number stays inside the medical operations console only. It never appears on the public tracking page."}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="med-companion">
                    {isRtl ? "المرافق (اسم وعلاقة، إن وُجد)" : "Companion (name and relation, if any)"}
                  </Label>
                  <Input
                    id="med-companion"
                    value={form.companionInfo}
                    onChange={(e) => setField("companionInfo", e.target.value)}
                    placeholder={isRtl ? "مثال: الأم، فاطمة" : "e.g. Mother, Fatima"}
                    data-testid="input-companion"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-semibold">
                    {isRtl ? "المعبر المُفضَّل" : "Preferred crossing"}
                  </Label>
                  <RadioGroup
                    value={form.needsBorder}
                    onValueChange={(v) => setField("needsBorder", v as FormState["needsBorder"])}
                    className="grid grid-cols-1 md:grid-cols-3 gap-2"
                  >
                    {(["rafah", "erez", "either"] as const).map((b) => (
                      <label key={b} className={`flex items-center gap-2 rounded-md border p-3 cursor-pointer hover:bg-accent/30 ${form.needsBorder === b ? "border-red-600/50 bg-red-50/30 dark:bg-red-950/10" : ""}`}>
                        <RadioGroupItem value={b} data-testid={`radio-border-${b}`} />
                        <span className="text-sm">
                          {b === "rafah" && (isRtl ? "معبر رفح" : "Rafah crossing")}
                          {b === "erez" && (isRtl ? "معبر إيرز" : "Erez crossing")}
                          {b === "either" && (isRtl ? "أي معبر متاح" : "Either available")}
                        </span>
                      </label>
                    ))}
                  </RadioGroup>
                </div>
              </CardContent>
            </Card>

            {error && (
              <div
                id="med-form-error"
                role="alert"
                aria-live="assertive"
                className="rounded-lg border border-red-600/40 bg-red-50/60 dark:bg-red-950/30 p-4 text-sm text-red-800 dark:text-red-200"
              >
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={submitting}
              size="lg"
              className="w-full h-14 text-base font-semibold bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/20"
              data-testid="button-submit"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 me-2 animate-spin" />
                  {isRtl ? "جارٍ الإرسال…" : "Submitting…"}
                </>
              ) : (
                <>{isRtl ? "أرسل الطلب الآن — Submit Request Now" : "Submit Request Now — أرسل الطلب الآن"}</>
              )}
            </Button>

            <p className="text-xs text-muted-foreground text-center">
              {isRtl
                ? "بإرسالك للطلب توافق على مشاركة هذه المعلومات مع الفريق الطبي والشركاء على المعابر لأغراض الإخلاء فقط."
                : "By submitting you consent to share this information with the medical team and crossing partners strictly for evacuation coordination."}
            </p>
          </form>

          {/* Track existing */}
          <div className="mt-12 border-t pt-8">
            <h3 className="text-lg font-semibold mb-2">
              {isRtl ? "هل لديك رمز تتبّع سابق؟" : "Already have a tracking code?"}
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              {isRtl
                ? "أدخل الرمز للتحقّق من حالة طلب إخلاء سبق إرساله."
                : "Enter your code to check the status of a previously submitted request."}
            </p>
            <div className="flex gap-2">
              <Input
                value={trackInput}
                onChange={(e) => setTrackInput(e.target.value)}
                placeholder="MED-XXXXXX"
                aria-label={isRtl ? "رمز التتبّع" : "Tracking code"}
                dir="ltr"
                className="font-mono uppercase tracking-wider"
                data-testid="input-track-code"
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); goTrack(); } }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={goTrack}
                data-testid="button-track-go"
              >
                <Search className="h-4 w-4 me-2" />
                {isRtl ? "تتبّع" : "Track"}
              </Button>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

void STATUS_LABELS;
