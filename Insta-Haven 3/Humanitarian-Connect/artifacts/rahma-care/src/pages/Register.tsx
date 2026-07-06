import React, { useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useRegisterPartner } from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";

const PARTNER_TYPES = [
  { value: "ngo", labelEn: "NGO / Aid organization", labelAr: "منظمة غير حكومية" },
  { value: "clinic", labelEn: "Clinic / Medical team", labelAr: "عيادة / فريق طبي" },
  { value: "shelter_provider", labelEn: "Shelter provider", labelAr: "مزوّد مأوى" },
  { value: "food_provider", labelEn: "Food provider / Kitchen", labelAr: "مزوّد طعام / مطبخ" },
  { value: "volunteer", labelEn: "Individual volunteer", labelAr: "متطوّع فردي" },
  { value: "donor", labelEn: "Donor / Funder", labelAr: "مانح" },
] as const;

const GOVERNORATES = ["North Gaza", "Gaza City", "Central Gaza", "Khan Yunis", "Rafah"];
const SUPPORT_TYPES = [
  "food", "water", "shelter", "medical", "cash", "hygiene", "baby_supplies", "disability_support", "psychosocial", "transport", "other",
];

const MAX_DOCS = 10;

type ApiError = { data?: { message?: string } };

type DocUpload = {
  id: string;
  file: File;
  name: string;
  size: number;
  contentType: string;
  status: "uploading" | "success" | "error";
  progress: number;
  error?: string;
  objectPath?: string;
};

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export default function Register() {
  const { isRtl, language } = useLanguage();
  const mut = useRegisterPartner();
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploads, setUploads] = useState<DocUpload[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const dragCounter = React.useRef(0);
  const idCounter = React.useRef(0);
  const { uploadFile, isUploading } = useUpload();
  const [form, setForm] = useState({
    organizationName: "",
    contactName: "",
    email: "",
    contactPhone: "",
    password: "",
    partnerType: "",
    coverageAreas: [] as string[],
    supportTypes: [] as string[],
    notes: "",
  });

  const toggleArr = (key: "coverageAreas" | "supportTypes", v: string) => {
    setForm((p) => ({
      ...p,
      [key]: p[key].includes(v) ? p[key].filter((x) => x !== v) : [...p[key], v],
    }));
  };

  const updateUpload = (id: string, patch: Partial<DocUpload>) => {
    setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  };

  const runUpload = React.useCallback(
    async (item: DocUpload) => {
      updateUpload(item.id, { status: "uploading", progress: 0, error: undefined });
      const res = await uploadFile(item.file, {
        onProgress: (pct) => updateUpload(item.id, { progress: pct }),
        onError: (e) =>
          updateUpload(item.id, { status: "error", error: e.message, progress: 0 }),
      });
      if (res) {
        const ct = item.file.type || res.metadata.contentType;
        updateUpload(item.id, {
          status: "success",
          progress: 100,
          objectPath: res.objectPath,
          contentType: ct,
        });
      }
    },
    [uploadFile],
  );

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError("");
    const remaining = MAX_DOCS - uploads.length;
    const incoming = Array.from(files);
    if (incoming.length > remaining) {
      setUploadError(isRtl ? `الحد الأقصى ${MAX_DOCS} ملفات.` : `Up to ${MAX_DOCS} files only.`);
    }
    const accepted = incoming.slice(0, Math.max(0, remaining));
    const newItems: DocUpload[] = accepted.map((file) => {
      idCounter.current += 1;
      return {
        id: `u-${idCounter.current}`,
        file,
        name: file.name,
        size: file.size,
        contentType: file.type || "application/octet-stream",
        status: "uploading",
        progress: 0,
      };
    });
    if (newItems.length > 0) {
      setUploads((prev) => [...prev, ...newItems]);
      // Sequential to avoid overwhelming bandwidth/server, but UI stays
      // responsive because each upload is async and reports progress as it goes.
      for (const item of newItems) {
        await runUpload(item);
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const onDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer?.types?.includes("Files")) {
      dragCounter.current += 1;
      setIsDragging(true);
    }
  };
  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = Math.max(0, dragCounter.current - 1);
    if (dragCounter.current === 0) setIsDragging(false);
  };
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    setIsDragging(false);
    if (uploads.length >= MAX_DOCS) return;
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) void handleFiles(files);
  };

  const removeUpload = (id: string) => {
    setUploads((prev) => prev.filter((u) => u.id !== id));
  };

  const retryUpload = (id: string) => {
    const item = uploads.find((u) => u.id === id);
    if (!item) return;
    void runUpload(item);
  };

  const successCount = uploads.filter((u) => u.status === "success").length;
  const hasFailures = uploads.some((u) => u.status === "error");
  const hasInFlight = uploads.some((u) => u.status === "uploading");

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.partnerType) {
      setError(isRtl ? "اختر نوع الشريك." : "Choose a partner type.");
      return;
    }
    if (form.coverageAreas.length === 0 || form.supportTypes.length === 0) {
      setError(isRtl ? "اختر منطقة تغطية واحدة على الأقل ونوع دعم واحد." : "Pick at least one coverage area and one support type.");
      return;
    }
    if (form.password.length < 10) {
      setError(isRtl ? "كلمة المرور يجب أن تكون 10 أحرف على الأقل، تتضمّن حرفًا كبيرًا، صغيرًا، ورقمًا." : "Password must be at least 10 characters with upper, lower, and a number.");
      return;
    }
    if (hasInFlight) {
      setError(isRtl ? "يرجى الانتظار حتى ينتهي رفع الملفات." : "Please wait for file uploads to finish.");
      return;
    }
    if (hasFailures) {
      setError(
        isRtl
          ? "بعض الملفات فشلت في الرفع. يمكنك إعادة المحاولة أو إزالتها قبل الإرسال."
          : "Some files failed to upload. Retry or remove them before submitting.",
      );
      return;
    }
    const verificationDocuments = uploads
      .filter((u) => u.status === "success" && u.objectPath)
      .map((u) => ({
        objectPath: u.objectPath as string,
        filename: u.name,
        contentType: u.contentType,
        size: u.size,
      }));
    mut.mutate(
      {
        data: {
          email: form.email,
          password: form.password,
          contactName: form.contactName,
          organizationName: form.organizationName,
          partnerType: form.partnerType as never,
          coverageAreas: form.coverageAreas,
          supportTypes: form.supportTypes,
          contactPhone: form.contactPhone,
          verificationDocuments,
          notes: form.notes || null,
          preferredLanguage: language,
        },
      },
      {
        onSuccess: () => setDone(true),
        onError: (err: unknown) => {
          const apiErr = err as ApiError;
          setError(apiErr?.data?.message ?? (isRtl ? "تعذّر إرسال التسجيل." : "Could not submit registration."));
        },
      },
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <div id="main-content" tabIndex={-1} className="outline-none" />
      <section className="py-14 px-4 text-center bg-primary/5 border-b">
        <div className="container mx-auto max-w-3xl">
          <h1 className="text-display-2 text-balance text-foreground mb-3" data-testid="register-title">
            {isRtl ? "سجّل منظّمتك في المنصّة" : "Register your organization on the platform"}
          </h1>
          <p className="text-muted-foreground max-w-xl mx-auto">
            {isRtl
              ? "خدمة ذاتية للمنظّمات والعيادات والمتطوّعين للانضمام إلى دليل الخدمات. ستتم مراجعة طلبك من قِبل أحد المسؤولين قبل التفعيل."
              : "Self-service onboarding for NGOs, clinics, shelters, food providers, donors, and volunteers. An administrator will review your application before your listing goes live."}
          </p>
        </div>
      </section>

      <div className="py-12 px-4">
        <div className="container mx-auto max-w-3xl">
          {done ? (
            <div className="bg-primary/10 border border-primary/20 rounded-xl p-10 text-center" data-testid="register-success">
              <div className="text-4xl mb-3">✅</div>
              <h2 className="text-xl font-semibold text-foreground">
                {isRtl ? "تم استلام طلبك" : "Registration received"}
              </h2>
              <p className="text-muted-foreground mt-2 max-w-lg mx-auto">
                {isRtl
                  ? "حسابك بانتظار مراجعة المسؤول. سيتم تفعيل حسابك ونشر إدراجك في الدليل بمجرد الموافقة."
                  : "Your account is pending administrator review. Once approved, your account will activate and your directory listing will go live."}
              </p>
              <div className="mt-6 flex gap-3 justify-center">
                <Link href="/login"><Button variant="outline">{isRtl ? "صفحة الدخول" : "Login page"}</Button></Link>
                <Link href="/services"><Button>{isRtl ? "تصفّح الدليل" : "Browse directory"}</Button></Link>
              </div>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="bg-card border rounded-xl p-6 md:p-8 space-y-6 shadow-sm" data-testid="register-form">
              {error && (
                <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md border border-destructive/20" role="alert">
                  {error}
                </div>
              )}

              <fieldset className="space-y-4">
                <legend className="font-semibold text-foreground">{isRtl ? "نوع المسجِّل" : "Type of registrant"}</legend>
                <div className="grid sm:grid-cols-2 gap-2">
                  {PARTNER_TYPES.map((p) => (
                    <button
                      type="button"
                      key={p.value}
                      onClick={() => setForm((s) => ({ ...s, partnerType: p.value }))}
                      data-testid={`partner-type-${p.value}`}
                      className={`text-start border rounded-lg p-3 text-sm rc-lift ${
                        form.partnerType === p.value
                          ? "border-primary bg-primary/10 ring-2 ring-primary/30"
                          : "border-border hover:bg-muted/50 hover:border-primary/30"
                      }`}
                    >
                      <div className="font-medium">{isRtl ? p.labelAr : p.labelEn}</div>
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>{isRtl ? "اسم المنظّمة / الفريق" : "Organization / team name"}</Label>
                  <Input
                    aria-label={isRtl ? "اسم المنظّمة / الفريق" : "Organization / team name"}
                    value={form.organizationName}
                    onChange={(e) => setForm((s) => ({ ...s, organizationName: e.target.value }))}
                    required
                    data-testid="input-org-name"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{isRtl ? "اسم جهة الاتّصال" : "Primary contact name"}</Label>
                  <Input
                    aria-label={isRtl ? "اسم جهة الاتّصال" : "Primary contact name"}
                    value={form.contactName}
                    onChange={(e) => setForm((s) => ({ ...s, contactName: e.target.value }))}
                    required
                    data-testid="input-contact-name"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{isRtl ? "البريد الإلكتروني" : "Email"}</Label>
                  <Input
                    type="email"
                    dir="ltr"
                    aria-label={isRtl ? "البريد الإلكتروني" : "Email"}
                    value={form.email}
                    onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
                    required
                    data-testid="input-email"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{isRtl ? "هاتف الاتّصال" : "Contact phone"}</Label>
                  <Input
                    dir="ltr"
                    aria-label={isRtl ? "هاتف الاتّصال" : "Contact phone"}
                    value={form.contactPhone}
                    onChange={(e) => setForm((s) => ({ ...s, contactPhone: e.target.value }))}
                    required
                    data-testid="input-phone"
                  />
                </div>
                <div className="md:col-span-2 space-y-1.5">
                  <Label>{isRtl ? "كلمة المرور (للحساب)" : "Password (for your account)"}</Label>
                  <Input
                    type="password"
                    dir="ltr"
                    aria-label={isRtl ? "كلمة المرور (للحساب)" : "Password (for your account)"}
                    value={form.password}
                    onChange={(e) => setForm((s) => ({ ...s, password: e.target.value }))}
                    required
                    data-testid="input-password"
                  />
                  <p className="text-xs text-muted-foreground">
                    {isRtl
                      ? "10 أحرف على الأقل، تتضمّن حرفًا كبيرًا، صغيرًا، ورقمًا."
                      : "Min 10 characters with uppercase, lowercase, and a number."}
                  </p>
                </div>
              </div>

              <fieldset className="space-y-2">
                <legend className="font-semibold text-foreground">{isRtl ? "مناطق التغطية" : "Coverage areas"}</legend>
                <div className="flex flex-wrap gap-2">
                  {GOVERNORATES.map((g) => {
                    const checked = form.coverageAreas.includes(g);
                    return (
                      <label
                        key={g}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-full border cursor-pointer text-sm ${
                          checked ? "bg-primary/10 border-primary" : "bg-background hover:bg-muted/50"
                        }`}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleArr("coverageAreas", g)}
                          data-testid={`coverage-${g.replace(/\s+/g, "-").toLowerCase()}`}
                        />
                        {g}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="space-y-2">
                <legend className="font-semibold text-foreground">{isRtl ? "أنواع الدعم المُقدَّم" : "Types of support offered"}</legend>
                <div className="flex flex-wrap gap-2">
                  {SUPPORT_TYPES.map((s) => {
                    const checked = form.supportTypes.includes(s);
                    return (
                      <label
                        key={s}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-full border cursor-pointer text-sm capitalize ${
                          checked ? "bg-primary/10 border-primary" : "bg-background hover:bg-muted/50"
                        }`}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleArr("supportTypes", s)}
                          data-testid={`support-${s}`}
                        />
                        {s.replace(/_/g, " ")}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="space-y-2">
                <Label>{isRtl ? "مستندات التحقّق" : "Verification documents"}</Label>
                <p className="text-xs text-muted-foreground">
                  {isRtl
                    ? "أرفق صور أو ملفات PDF لشهادات التسجيل أو التراخيص أو الهوية. تُحفظ بشكل خاص ولا يطّلع عليها سوى المسؤولين. الحد الأقصى 15 ميغابايت لكل ملف."
                    : "Attach PDF or image scans of your registration certificates, licenses, or ID documents. Files are stored privately and only administrators can read them. Max 15 MB per file."}
                </p>
                <div
                  onDragEnter={onDragEnter}
                  onDragOver={onDragOver}
                  onDragLeave={onDragLeave}
                  onDrop={onDrop}
                  className={`rounded-lg border-2 border-dashed p-5 transition-colors ${
                    isDragging
                      ? "border-primary bg-primary/10"
                      : "border-border bg-muted/20 hover:bg-muted/30"
                  }`}
                  data-testid="doc-dropzone"
                  data-dragging={isDragging ? "true" : "false"}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="application/pdf,image/png,image/jpeg,image/webp,image/heic,image/heif,image/gif"
                    onChange={(e) => void handleFiles(e.target.files)}
                    className="hidden"
                    data-testid="input-doc-file"
                  />
                  <div className="flex flex-col items-center text-center gap-2">
                    <div className="text-2xl" aria-hidden="true">📄</div>
                    <p className="text-sm text-foreground">
                      {isDragging
                        ? isRtl ? "أفلت الملفات هنا للرفع" : "Drop the files here to upload"
                        : isRtl ? "اسحب الملفات وأفلتها هنا، أو" : "Drag and drop files here, or"}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploads.length >= MAX_DOCS}
                      data-testid="btn-upload-doc"
                      className="rc-lift"
                    >
                      {isUploading ? (
                        <span className="inline-flex items-center gap-2">
                          <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                          <span>
                            {isRtl
                              ? "جارٍ الرفع — يمكنك إضافة المزيد"
                              : "Uploading — you can add more"}
                          </span>
                        </span>
                      ) : (
                        isRtl ? "اختر ملفات للرفع" : "Choose files to upload"
                      )}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      {isRtl
                        ? `${successCount} / ${MAX_DOCS} مرفوعة`
                        : `${successCount} / ${MAX_DOCS} uploaded`}
                    </span>
                  </div>
                </div>
                {uploadError && (
                  <p className="text-xs text-destructive" data-testid="upload-error">
                    {uploadError}
                  </p>
                )}
                {uploads.length > 0 && (
                  <ul className="space-y-2 text-sm" data-testid="doc-list">
                    {uploads.map((d, i) => (
                      <li
                        key={d.id}
                        className={`p-2.5 rounded border ${
                          d.status === "error"
                            ? "bg-destructive/5 border-destructive/30"
                            : d.status === "success"
                              ? "bg-muted/40 border-transparent"
                              : "bg-muted/30 border-transparent"
                        }`}
                        data-testid={`doc-item-${i}`}
                        data-upload-status={d.status}
                      >
                        <div className="flex items-center gap-2">
                          <span className="truncate flex-1" title={d.name}>
                            {d.name}
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                            {formatBytes(d.size)}
                          </span>
                          {d.status === "uploading" && (
                            <span
                              className="text-xs text-muted-foreground tabular-nums w-10 text-end shrink-0"
                              data-testid={`doc-progress-text-${i}`}
                            >
                              {d.progress}%
                            </span>
                          )}
                          {d.status === "success" && (
                            <span
                              className="text-xs text-primary font-medium shrink-0"
                              data-testid={`doc-status-success-${i}`}
                            >
                              {isRtl ? "تم الرفع" : "Uploaded"}
                            </span>
                          )}
                          {d.status === "error" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => retryUpload(d.id)}
                              data-testid={`btn-retry-doc-${i}`}
                            >
                              {isRtl ? "إعادة المحاولة" : "Retry"}
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => removeUpload(d.id)}
                            disabled={d.status === "uploading"}
                            data-testid={`btn-remove-doc-${i}`}
                          >
                            {isRtl ? "حذف" : "Remove"}
                          </Button>
                        </div>
                        {(d.status === "uploading" || d.status === "error") && (
                          <div
                            className="mt-2 h-1.5 w-full rounded-full bg-muted overflow-hidden"
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={d.progress}
                            aria-label={
                              isRtl
                                ? `تقدم رفع ${d.name}`
                                : `Upload progress for ${d.name}`
                            }
                            data-testid={`doc-progress-${i}`}
                          >
                            <div
                              className={`h-full transition-all ${
                                d.status === "error" ? "bg-destructive" : "bg-primary"
                              }`}
                              style={{ width: `${d.progress}%` }}
                            />
                          </div>
                        )}
                        {d.status === "error" && d.error && (
                          <p
                            className="text-xs text-destructive mt-1.5"
                            data-testid={`doc-error-${i}`}
                          >
                            {d.error}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>{isRtl ? "ملاحظات إضافية للمراجِع" : "Notes to the reviewer"}</Label>
                <Textarea
                  rows={4}
                  aria-label={isRtl ? "ملاحظات إضافية للمراجِع" : "Notes to the reviewer"}
                  value={form.notes}
                  onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))}
                  data-testid="input-notes"
                />
              </div>

              <Button
                type="submit"
                className="w-full h-11 text-[15px]"
                disabled={mut.isPending || hasInFlight}
                data-testid="btn-submit-registration"
              >
                {mut.isPending ? (
                  <span className="inline-flex items-center gap-2.5">
                    <span className="rc-dots" aria-hidden><span /><span /><span /></span>
                    <span>{isRtl ? "جارٍ الإرسال" : "Submitting"}</span>
                  </span>
                ) : hasInFlight ? (
                  isRtl ? "جارٍ رفع الملفات…" : "Waiting for uploads…"
                ) : (
                  isRtl ? "إرسال التسجيل" : "Submit registration"
                )}
              </Button>

              <p className="text-xs text-muted-foreground text-center">
                {isRtl ? (
                  <>لديك حساب فعلًا؟ <Link href="/login" className="underline">سجّل الدخول</Link></>
                ) : (
                  <>Already have an account? <Link href="/login" className="underline">Sign in</Link></>
                )}
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
