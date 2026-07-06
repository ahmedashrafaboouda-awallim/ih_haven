import { useRef, useState, type FormEvent } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Lock,
  ShieldCheck,
  Upload,
  KeyRound,
  Loader2,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  CalendarDays,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const KINDS = [
  "id_card",
  "birth_cert",
  "medical_record",
  "property_deed",
  "marriage_cert",
  "education_cert",
  "family_book",
  "other",
] as const;
type Kind = (typeof KINDS)[number];

const KIND_LABELS: Record<Kind, { ar: string; en: string }> = {
  id_card: { ar: "بطاقة هويّة", en: "ID card" },
  birth_cert: { ar: "شهادة ميلاد", en: "Birth certificate" },
  medical_record: { ar: "سجل طبي", en: "Medical record" },
  property_deed: { ar: "سند ملكية", en: "Property deed" },
  marriage_cert: { ar: "عقد زواج", en: "Marriage certificate" },
  education_cert: { ar: "شهادة تعليمية", en: "Education certificate" },
  family_book: { ar: "دفتر عائلة", en: "Family book" },
  other: { ar: "أخرى", en: "Other" },
};

const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp,image/heic,image/heif";

type RecoveredDoc = {
  id: string;
  kindKey: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
  expiresAt: string | null;
  downloadUrl: string;
};

function formatBytes(n: number): string {
  if (!n) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
  return `${(n / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export default function Vault() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [tab, setTab] = useState<"save" | "recover">("save");

  // Save state
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploadedKey, setUploadedKey] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ownerName, setOwnerName] = useState("");
  const [ownerDob, setOwnerDob] = useState("");
  const [kindKey, setKindKey] = useState<Kind>("id_card");
  const [recoveryQuestion, setRecoveryQuestion] = useState("");
  const [recoveryAnswer, setRecoveryAnswer] = useState("");
  const [savedTrackingCode, setSavedTrackingCode] = useState<string>("");
  const [savedMessage, setSavedMessage] = useState<{ ar: string; en: string } | null>(null);

  // Recover state
  const [rTracking, setRTracking] = useState("");
  const [rAnswer, setRAnswer] = useState("");
  const [recovering, setRecovering] = useState(false);
  const [recoverError, setRecoverError] = useState("");
  const [recovered, setRecovered] = useState<RecoveredDoc[] | null>(null);

  const handleFile = async (selected: File | null) => {
    setFile(selected);
    setUploadedKey("");
    if (!selected) return;
    setUploading(true);
    try {
      const r = await fetch(`${API_BASE}/vault/uploads/request-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: selected.name,
          size: selected.size,
          contentType: selected.type || "application/octet-stream",
        }),
      });
      if (!r.ok) throw new Error("upload-url");
      const { uploadURL, objectPath } = (await r.json()) as {
        uploadURL: string;
        objectPath: string;
      };
      const put = await fetch(uploadURL, {
        method: "PUT",
        headers: { "Content-Type": selected.type || "application/octet-stream" },
        body: selected,
      });
      if (!put.ok) throw new Error("put");
      setUploadedKey(objectPath);
      toast({
        title: isRtl ? "تمّ رفع الملف بأمان" : "File uploaded securely",
      });
    } catch {
      toast({
        title: isRtl ? "تعذّر رفع الملف. حاول مجدّدًا." : "Upload failed. Please try again.",
        variant: "destructive",
      });
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !uploadedKey) {
      toast({
        title: isRtl ? "ارفع ملفًا أولًا" : "Please upload a file first",
        variant: "destructive",
      });
      return;
    }
    if (!ownerName.trim() || !ownerDob || !recoveryQuestion.trim() || !recoveryAnswer.trim()) {
      toast({
        title: isRtl ? "أكمل جميع الحقول" : "Please fill in all fields",
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${API_BASE}/vault/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: ownerName.trim(),
          ownerDob,
          kindKey,
          fileName: file.name,
          storageKey: uploadedKey,
          sizeBytes: file.size,
          mimeType: file.type || "application/octet-stream",
          recoveryQuestion: recoveryQuestion.trim(),
          recoveryAnswer: recoveryAnswer.trim(),
        }),
      });
      const data = (await r.json()) as {
        trackingCode?: string;
        message?: { ar: string; en: string };
        error?: string;
      };
      if (!r.ok || !data.trackingCode) {
        throw new Error(data.error ?? "submit");
      }
      setSavedTrackingCode(data.trackingCode);
      setSavedMessage(data.message ?? null);
      // Clear sensitive fields
      setFile(null);
      setUploadedKey("");
      setOwnerName("");
      setOwnerDob("");
      setRecoveryQuestion("");
      setRecoveryAnswer("");
      if (fileRef.current) fileRef.current.value = "";
    } catch {
      toast({
        title: isRtl ? "تعذّر الحفظ. حاول مجدّدًا." : "Could not save. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecover = async (e: FormEvent) => {
    e.preventDefault();
    setRecovered(null);
    setRecoverError("");
    if (!rTracking.trim() || !rAnswer.trim()) {
      setRecoverError(isRtl ? "أدخل الرمز والإجابة." : "Enter tracking code and answer.");
      return;
    }
    setRecovering(true);
    try {
      const r = await fetch(`${API_BASE}/vault/recover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trackingCode: rTracking.trim().toUpperCase(),
          recoveryAnswer: rAnswer.trim(),
        }),
      });
      if (r.status === 401) {
        setRecoverError(
          isRtl ? "الرمز أو الإجابة غير صحيحة." : "Incorrect recovery code or answer.",
        );
        return;
      }
      if (r.status === 429) {
        setRecoverError(
          isRtl ? "محاولات كثيرة. حاول لاحقًا." : "Too many attempts. Try again later.",
        );
        return;
      }
      if (!r.ok) {
        setRecoverError(isRtl ? "تعذّر الاسترجاع." : "Recovery failed.");
        return;
      }
      const data = (await r.json()) as { documents: RecoveredDoc[] };
      setRecovered(data.documents);
    } catch {
      setRecoverError(isRtl ? "تعذّر الاسترجاع." : "Recovery failed.");
    } finally {
      setRecovering(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <section className="container mx-auto max-w-5xl px-5 lg:px-8 py-12 md:py-16">
          {/* Hero */}
          <div className="mb-8 md:mb-10">
            <div className="inline-flex items-center gap-2 mb-4">
              <Badge variant="outline" className="gap-1.5 border-primary/30 text-primary">
                <Lock className="h-3.5 w-3.5" />
                {isRtl ? "مشفّر · مجاني · سرّيّ" : "Encrypted · free · private"}
              </Badge>
            </div>
            <h1 className="text-display-2 text-balance mb-4">
              {isRtl ? "خزنة الوثائق" : "Document Vault"}
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground leading-relaxed max-w-3xl mb-3">
              {isRtl
                ? "لا تفقد هويّتك مع البيت. احفظ صور هويتك وشهادات الميلاد والسجلات الطبية وسندات الملكية في مكان مشفّر، واسترجعها لاحقًا برمزٍ تحفظه أنت وحدك."
                : "Don't lose your identity along with your home. Store IDs, birth certificates, medical records, and property deeds in an encrypted vault — recoverable later by a code only you keep."}
            </p>
          </div>

          {/* Privacy notice */}
          <Card className="mb-8 border-emerald-200/60 bg-emerald-50/50 dark:bg-emerald-900/10 dark:border-emerald-800/30">
            <CardContent className="p-4 md:p-5 flex gap-3">
              <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <p className="text-sm leading-relaxed text-emerald-900 dark:text-emerald-200">
                {isRtl
                  ? "ملفّاتك مشفّرة. لن نطّلع عليها أبدًا. سترتبط فقط بالرمز الذي ستحفظه."
                  : "Your files are encrypted. We will never view them. They are linked only to the code you keep."}
              </p>
            </CardContent>
          </Card>

          <Tabs value={tab} onValueChange={(v) => setTab(v as "save" | "recover")}>
            <TabsList className="grid grid-cols-2 w-full max-w-md mb-8">
              <TabsTrigger value="save" data-testid="tab-vault-save">
                {isRtl ? "احفظ وثيقة" : "Save a document"}
              </TabsTrigger>
              <TabsTrigger value="recover" data-testid="tab-vault-recover">
                {isRtl ? "استرجع وثائقي" : "Recover my documents"}
              </TabsTrigger>
            </TabsList>

            {tab === "save" && (
              <div className="grid gap-6">
                {savedTrackingCode ? (
                  <Card className="border-primary/40 bg-primary/5">
                    <CardContent className="p-6 md:p-8 text-center space-y-4">
                      <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
                      <h2 className="font-display text-2xl font-semibold">
                        {isRtl ? "تمّ حفظ وثيقتك بأمان" : "Your document was stored securely"}
                      </h2>
                      <p className="text-sm text-muted-foreground max-w-md mx-auto">
                        {savedMessage?.[isRtl ? "ar" : "en"] ??
                          (isRtl
                            ? "احتفظ بهذا الرمز جيّدًا — لن نستطيع استعادته بدونه."
                            : "Save this code carefully — we cannot recover it without it.")}
                      </p>
                      <div className="bg-background rounded-lg border-2 border-dashed border-primary/40 px-6 py-5 inline-block">
                        <div className="text-[11px] uppercase tracking-widest text-muted-foreground mb-2">
                          {isRtl ? "رمز الاسترجاع" : "Recovery code"}
                        </div>
                        <code
                          dir="ltr"
                          className="font-mono text-2xl md:text-3xl font-semibold tracking-wider text-primary"
                          data-testid="text-vault-tracking-code"
                        >
                          {savedTrackingCode}
                        </code>
                      </div>
                      <div className="flex items-start gap-2 max-w-lg mx-auto rounded-md bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40 px-4 py-3 text-start">
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                        <p className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                          {isRtl
                            ? "اكتبه واحفظه — لن نستطيع استعادته بدونه. أيّ شخص يملك هذا الرمز والإجابة سيستطيع تنزيل وثائقك."
                            : "Write it down and store it safely — we cannot recover it without it. Anyone with this code and your answer can download your documents."}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 justify-center pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setSavedTrackingCode("");
                            setSavedMessage(null);
                          }}
                          data-testid="button-vault-save-another"
                        >
                          {isRtl ? "حفظ وثيقة أخرى" : "Save another document"}
                        </Button>
                        <Button
                          type="button"
                          onClick={() => {
                            setRTracking(savedTrackingCode);
                            setTab("recover");
                          }}
                        >
                          {isRtl ? "اذهب إلى الاسترجاع" : "Go to recovery"}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <form onSubmit={handleSubmit} className="grid gap-6">
                    <Card>
                      <CardContent className="p-5 md:p-6 space-y-4">
                        <div>
                          <h3 className="font-display text-lg font-semibold mb-1">
                            {isRtl ? "1 · ارفع الوثيقة" : "1 · Upload the document"}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {isRtl
                              ? "PDF أو صور (PNG, JPEG, WEBP, HEIC). الحدّ الأقصى 15 ميغابايت."
                              : "PDF or images (PNG, JPEG, WEBP, HEIC). 15 MB maximum."}
                          </p>
                        </div>
                        <div className="rounded-lg border-2 border-dashed border-border bg-muted/30 px-5 py-6 text-center">
                          <input
                            ref={fileRef}
                            type="file"
                            accept={ACCEPT}
                            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                            className="hidden"
                            id="vault-file"
                            data-testid="input-vault-file"
                          />
                          <label
                            htmlFor="vault-file"
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-md border bg-background hover:bg-muted cursor-pointer text-sm font-medium"
                          >
                            {uploading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Upload className="h-4 w-4" />
                            )}
                            {file
                              ? file.name
                              : isRtl
                                ? "اختر ملفًا للرفع"
                                : "Choose a file to upload"}
                          </label>
                          {file ? (
                            <p className="mt-3 text-xs text-muted-foreground">
                              {formatBytes(file.size)}
                              {uploadedKey ? (
                                <span className="ml-2 text-emerald-600">
                                  ·{" "}
                                  {isRtl
                                    ? "تمّ الرفع بنجاح"
                                    : "Uploaded successfully"}
                                </span>
                              ) : null}
                            </p>
                          ) : null}
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardContent className="p-5 md:p-6 space-y-4">
                        <div>
                          <h3 className="font-display text-lg font-semibold mb-1">
                            {isRtl ? "2 · هويّة المالك" : "2 · Owner identity"}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {isRtl
                              ? "تُحفظ كاختصار مشفّر فقط — الاسم وتاريخ الميلاد لا يُخزّنان كنصّ صريح."
                              : "Stored as a hashed fingerprint only — name and DOB are never stored in plain text."}
                          </p>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-4">
                          <div>
                            <Label htmlFor="vault-owner">
                              {isRtl ? "الاسم الكامل" : "Full name"}
                            </Label>
                            <Input
                              id="vault-owner"
                              value={ownerName}
                              onChange={(e) => setOwnerName(e.target.value)}
                              placeholder={isRtl ? "مثل: محمد عبد الله" : "e.g. Mohammed Abdullah"}
                              data-testid="input-vault-owner-name"
                              maxLength={200}
                            />
                          </div>
                          <div>
                            <Label htmlFor="vault-dob">
                              {isRtl ? "تاريخ الميلاد" : "Date of birth"}
                            </Label>
                            <Input
                              id="vault-dob"
                              type="date"
                              value={ownerDob}
                              onChange={(e) => setOwnerDob(e.target.value)}
                              data-testid="input-vault-owner-dob"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <Label>{isRtl ? "نوع الوثيقة" : "Document kind"}</Label>
                            <Select value={kindKey} onValueChange={(v) => setKindKey(v as Kind)}>
                              <SelectTrigger data-testid="select-vault-kind">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {KINDS.map((k) => (
                                  <SelectItem key={k} value={k}>
                                    {isRtl ? KIND_LABELS[k].ar : KIND_LABELS[k].en}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardContent className="p-5 md:p-6 space-y-4">
                        <div>
                          <h3 className="font-display text-lg font-semibold mb-1">
                            {isRtl ? "3 · سؤال الاسترجاع" : "3 · Recovery question"}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {isRtl
                              ? "اختر سؤالاً وإجابة لا يعرفهما إلا أنت. ستحتاجهما مع الرمز لاسترجاع الوثائق."
                              : "Pick a question and answer only you know. You will need both the code and the answer to recover."}
                          </p>
                        </div>
                        <div className="grid gap-4">
                          <div>
                            <Label htmlFor="vault-rq">
                              {isRtl ? "السؤال" : "Question"}
                            </Label>
                            <Input
                              id="vault-rq"
                              value={recoveryQuestion}
                              onChange={(e) => setRecoveryQuestion(e.target.value)}
                              placeholder={
                                isRtl
                                  ? "مثل: اسم حيّك في غزة قبل النزوح؟"
                                  : "e.g. Name of your neighborhood before displacement?"
                              }
                              data-testid="input-vault-recovery-question"
                              maxLength={200}
                            />
                          </div>
                          <div>
                            <Label htmlFor="vault-ra">
                              {isRtl ? "الإجابة" : "Answer"}
                            </Label>
                            <Input
                              id="vault-ra"
                              type="text"
                              value={recoveryAnswer}
                              onChange={(e) => setRecoveryAnswer(e.target.value)}
                              placeholder={isRtl ? "اكتب إجابتك" : "Type your answer"}
                              data-testid="input-vault-recovery-answer"
                              maxLength={200}
                            />
                            <p className="mt-1.5 text-[11px] text-muted-foreground">
                              {isRtl
                                ? "غير حسّاسة لحالة الأحرف. ستُخزَّن كاختصار مشفّر فقط."
                                : "Case-insensitive. Stored as a hashed fingerprint only."}
                            </p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    <Button
                      type="submit"
                      size="lg"
                      disabled={submitting || uploading || !uploadedKey}
                      className="gap-2"
                      data-testid="button-vault-submit"
                    >
                      {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                      {isRtl ? "احفظ في الخزنة" : "Save to vault"}
                    </Button>
                  </form>
                )}
              </div>
            )}

            {tab === "recover" && (
              <div className="grid gap-6">
                <form onSubmit={handleRecover} className="grid gap-4">
                  <Card>
                    <CardContent className="p-5 md:p-6 space-y-4">
                      <div className="flex items-center gap-2 mb-1">
                        <KeyRound className="h-5 w-5 text-primary" />
                        <h3 className="font-display text-lg font-semibold">
                          {isRtl ? "أدخل رمزك وإجابتك" : "Enter your code and answer"}
                        </h3>
                      </div>
                      <div>
                        <Label htmlFor="vault-rtrack">
                          {isRtl ? "رمز الاسترجاع" : "Recovery code"}
                        </Label>
                        <Input
                          id="vault-rtrack"
                          dir="ltr"
                          value={rTracking}
                          onChange={(e) => setRTracking(e.target.value.toUpperCase())}
                          placeholder="VAULT-XXXXXX"
                          className="font-mono uppercase tracking-wider"
                          data-testid="input-vault-r-tracking"
                          maxLength={40}
                        />
                      </div>
                      <div>
                        <Label htmlFor="vault-ranswer">
                          {isRtl ? "إجابة سؤال الاسترجاع" : "Recovery answer"}
                        </Label>
                        <Input
                          id="vault-ranswer"
                          value={rAnswer}
                          onChange={(e) => setRAnswer(e.target.value)}
                          placeholder={isRtl ? "اكتب الإجابة" : "Type your answer"}
                          data-testid="input-vault-r-answer"
                          maxLength={200}
                        />
                      </div>
                      {recoverError ? (
                        <div className="flex items-start gap-2 rounded-md bg-destructive/10 text-destructive border border-destructive/30 px-3 py-2 text-sm">
                          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                          <span>{recoverError}</span>
                        </div>
                      ) : null}
                      <Button
                        type="submit"
                        size="lg"
                        disabled={recovering}
                        className="gap-2"
                        data-testid="button-vault-recover"
                      >
                        {recovering ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                        {isRtl ? "استرجع وثائقي" : "Recover documents"}
                      </Button>
                    </CardContent>
                  </Card>
                </form>

                {recovered ? (
                  <Card>
                    <CardContent className="p-5 md:p-6">
                      <div className="flex items-center gap-2 mb-3">
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        <h3 className="font-display text-lg font-semibold">
                          {isRtl
                            ? `وثائقك (${recovered.length})`
                            : `Your documents (${recovered.length})`}
                        </h3>
                      </div>
                      <p className="text-xs text-muted-foreground mb-4">
                        {isRtl
                          ? "روابط التنزيل صالحة لخمس دقائق فقط. حمّل الملفات الآن."
                          : "Download links are valid for 5 minutes only. Download now."}
                      </p>
                      {recovered.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          {isRtl ? "لا توجد وثائق محفوظة بهذا الرمز." : "No documents stored under this code."}
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-start border-b">
                                <th className="text-start py-2 font-medium text-muted-foreground">
                                  {isRtl ? "الوثيقة" : "Document"}
                                </th>
                                <th className="text-start py-2 font-medium text-muted-foreground">
                                  {isRtl ? "النوع" : "Kind"}
                                </th>
                                <th className="text-start py-2 font-medium text-muted-foreground">
                                  {isRtl ? "الحجم" : "Size"}
                                </th>
                                <th className="text-start py-2 font-medium text-muted-foreground">
                                  {isRtl ? "التاريخ" : "Saved"}
                                </th>
                                <th className="text-end py-2 font-medium text-muted-foreground"></th>
                              </tr>
                            </thead>
                            <tbody>
                              {recovered.map((d) => {
                                const kind = (KIND_LABELS as Record<string, { ar: string; en: string }>)[
                                  d.kindKey
                                ];
                                return (
                                  <tr key={d.id} className="border-b last:border-0">
                                    <td className="py-2.5">
                                      <div className="flex items-center gap-2">
                                        <FileText className="h-4 w-4 text-muted-foreground" />
                                        <span className="font-medium">{d.fileName}</span>
                                      </div>
                                    </td>
                                    <td className="py-2.5 text-muted-foreground">
                                      {kind ? (isRtl ? kind.ar : kind.en) : d.kindKey}
                                    </td>
                                    <td className="py-2.5 text-muted-foreground" dir="ltr">
                                      {formatBytes(d.sizeBytes)}
                                    </td>
                                    <td className="py-2.5 text-muted-foreground">
                                      <span className="inline-flex items-center gap-1.5">
                                        <CalendarDays className="h-3.5 w-3.5" />
                                        {new Date(d.createdAt).toLocaleDateString(
                                          isRtl ? "ar" : "en",
                                          { year: "numeric", month: "short", day: "numeric" },
                                        )}
                                      </span>
                                    </td>
                                    <td className="py-2.5 text-end">
                                      <Button
                                        asChild
                                        size="sm"
                                        variant="outline"
                                        className="gap-1.5"
                                        data-testid={`button-vault-download-${d.id}`}
                                      >
                                        <a
                                          href={d.downloadUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          download={d.fileName}
                                        >
                                          <Download className="h-3.5 w-3.5" />
                                          {isRtl ? "تنزيل" : "Download"}
                                        </a>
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
                ) : null}
              </div>
            )}
          </Tabs>
        </section>
      </main>
      <Footer />
    </div>
  );
}
