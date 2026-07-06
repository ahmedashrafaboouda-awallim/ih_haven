import React, { useRef, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  useGetMyVerificationDocuments,
  useAddMyVerificationDocument,
  useRemoveMyVerificationDocument,
  getGetMyVerificationDocumentsQueryKey,
  getMyVerificationDocumentDownloadUrl,
  ApiError,
} from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ExternalLink, Trash2, Upload, FileText, AlertTriangle, CloudUpload } from "lucide-react";

const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp,image/heic,image/heif,image/gif";
const MAX_DOCS = 10;

export default function MyDocuments() {
  const { isRtl, t } = useLanguage();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useGetMyVerificationDocuments();
  const addMut = useAddMyVerificationDocument();
  const removeMut = useRemoveMyVerificationDocument();
  const [docInput, setDocInput] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragCounter = useRef(0);
  const { uploadFile, isUploading } = useUpload({
    onError: (e) => setUploadError(e.message),
  });

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: getGetMyVerificationDocumentsQueryKey() });

  const reportError = (err: unknown, fallback: string) => {
    const msg =
      err instanceof ApiError
        ? (err.data as { message?: string } | undefined)?.message
        : undefined;
    setErrorMsg(msg ?? fallback);
  };

  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    const url = docInput.trim();
    if (!url) return;
    addMut.mutate(
      { data: { url } },
      {
        onSuccess: () => {
          setDocInput("");
          refresh();
        },
        onError: (err: unknown) =>
          reportError(err, isRtl ? "تعذّر إضافة المستند." : "Could not add document."),
      },
    );
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg("");
    setUploadError("");
    const currentCount = data?.verificationDocuments.length ?? 0;
    const remaining = MAX_DOCS - currentCount;
    const incoming = Array.from(files);
    if (remaining <= 0) {
      setUploadError(
        isRtl
          ? `الحدّ الأقصى ${MAX_DOCS} مستندات.`
          : `You already have ${MAX_DOCS} documents on file.`,
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (incoming.length > remaining) {
      setUploadError(
        isRtl
          ? `سيُرفع أوّل ${remaining} ملفات فقط.`
          : `Only the first ${remaining} file(s) will be uploaded.`,
      );
    }
    for (const file of incoming.slice(0, remaining)) {
      const res = await uploadFile(file);
      if (!res) break;
      await new Promise<void>((resolve) => {
        addMut.mutate(
          {
            data: {
              objectPath: res.objectPath,
              filename: file.name,
              contentType: file.type || res.metadata.contentType,
              size: file.size,
            },
          },
          {
            onSuccess: () => {
              refresh();
              resolve();
            },
            onError: (err: unknown) => {
              reportError(
                err,
                isRtl ? "تعذّر حفظ الملف المرفوع." : "Could not save the uploaded file.",
              );
              resolve();
            },
          },
        );
      });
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
    const currentCount = data?.verificationDocuments.length ?? 0;
    if (currentCount >= MAX_DOCS || isUploading) return;
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) void handleFiles(files);
  };

  const handleRemove = (index: number) => {
    setErrorMsg("");
    removeMut.mutate(
      { index },
      {
        onSuccess: () => refresh(),
        onError: (err: unknown) =>
          reportError(err, isRtl ? "تعذّر حذف المستند." : "Could not remove document."),
      },
    );
  };

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="text-center p-12 text-muted-foreground">{t("common.loading")}</div>
      </DashboardLayout>
    );
  }

  const status = error instanceof ApiError ? error.status : null;
  if (status === 403) {
    return (
      <DashboardLayout>
        <div className="bg-card rounded-xl border p-12 text-center">
          <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-3 mx-auto">
            <FileText className="h-7 w-7" />
          </div>
          <div className="font-medium text-foreground">
            {isRtl ? "هذه الصفحة للشركاء فقط" : "Only partner accounts have verification documents"}
          </div>
          <div className="text-sm text-muted-foreground mt-1">
            {isRtl
              ? "يظهر هذا القسم للحسابات التي سجّلت كشريك أو متطوّع."
              : "This section is available to accounts that registered as a partner or volunteer."}
          </div>
        </div>
      </DashboardLayout>
    );
  }
  if (error || !data) {
    return (
      <DashboardLayout>
        <div className="bg-card rounded-xl border p-12 text-center">
          <div className="h-14 w-14 rounded-2xl bg-destructive/10 flex items-center justify-center text-destructive mb-3 mx-auto">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <div className="font-medium text-foreground">
            {isRtl ? "تعذّر تحميل المستندات" : "Could not load your documents"}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const docs = data.verificationDocuments;
  const atLimit = docs.length >= MAX_DOCS;

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground" data-testid="my-documents-title">
          {isRtl ? "مستندات التحقّق" : "My verification documents"}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {isRtl
            ? "ارفع ملفات PDF أو صور (حتى 15 ميغابايت) أو ألصق روابط إذا طلب المسؤول إثباتاً جديداً. تظهر المستندات الجديدة فوراً في قائمة مراجعة المسؤول."
            : "Upload PDF or image files (up to 15 MB each) or paste a link if an administrator requested it. New documents appear in the admin review queue immediately."}
        </p>
        <div className="mt-3 inline-flex items-center gap-2 text-xs px-2.5 py-1 rounded-full border bg-muted/40">
          <span className="font-medium text-muted-foreground">
            {isRtl ? "حالة الحساب" : "Account status"}:
          </span>
          <span className="capitalize" data-testid="verification-status">
            {data.verificationStatus}
          </span>
        </div>
      </div>

      <div className="bg-card rounded-xl border shadow-sm p-6 space-y-6">
        <div>
          <Label className="mb-2 block">
            {isRtl ? "المستندات على الملف" : "Documents on file"}
          </Label>
          {docs.length === 0 ? (
            <div className="text-sm text-muted-foreground p-4 bg-muted/30 rounded border border-dashed">
              {isRtl
                ? "لا توجد مستندات بعد. ارفع ملفاً أو أضف رابطاً أدناه."
                : "No documents on file yet. Upload a file or add a link below."}
            </div>
          ) : (
            <ul className="space-y-2" data-testid="my-doc-list">
              {docs.map((d, i) => {
                const isUpload = d.url.startsWith("/objects/");
                return (
                  <li
                    key={`${i}-${d.url}`}
                    className="flex items-center gap-2 p-3 bg-muted/30 rounded border"
                    data-testid={`my-doc-row-${i}`}
                  >
                    {isUpload ? (
                      <button
                        type="button"
                        onClick={async () => {
                          setErrorMsg("");
                          try {
                            const link = await getMyVerificationDocumentDownloadUrl(i);
                            window.open(link.url, "_blank", "noopener,noreferrer");
                          } catch (err: unknown) {
                            reportError(
                              err,
                              isRtl
                                ? "تعذّر إنشاء رابط التنزيل."
                                : "Could not generate download link.",
                            );
                          }
                        }}
                        className="truncate flex-1 inline-flex items-center gap-1.5 text-primary underline text-start bg-transparent border-0 p-0 cursor-pointer"
                        data-testid={`my-doc-name-${i}`}
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{d.filename}</span>
                        <span className="text-xs text-muted-foreground">
                          {isRtl ? "(مرفوع)" : "(uploaded)"}
                        </span>
                      </button>
                    ) : (
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline truncate flex-1 inline-flex items-center gap-1.5"
                        dir="ltr"
                        data-testid={`my-doc-link-${i}`}
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{d.filename || d.url}</span>
                      </a>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => handleRemove(i)}
                      disabled={removeMut.isPending}
                      data-testid={`my-doc-remove-${i}`}
                    >
                      <Trash2 className="h-4 w-4 me-1" />
                      {isRtl ? "حذف" : "Remove"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t pt-5 space-y-2">
          <Label>
            {isRtl ? "رفع ملف من جهازك" : "Upload a file from your device"}
          </Label>
          <p className="text-xs text-muted-foreground">
            {isRtl
              ? "ملفات PDF أو صور (PNG, JPEG, WEBP, HEIC, GIF). الحدّ الأقصى 15 ميغابايت لكل ملف، وحتى 10 مستندات إجمالاً."
              : "PDF or image files (PNG, JPEG, WEBP, HEIC, GIF). Max 15 MB per file, up to 10 documents total."}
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
            data-testid="my-doc-dropzone"
            data-dragging={isDragging ? "true" : "false"}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPT}
              onChange={(e) => void handleFiles(e.target.files)}
              className="hidden"
              data-testid="input-my-doc-file"
            />
            <div className="flex flex-col items-center text-center gap-2">
              <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary mx-auto" aria-hidden="true">
                <CloudUpload className="h-5 w-5" />
              </div>
              <p className="text-sm text-foreground">
                {isDragging
                  ? isRtl
                    ? "أفلت الملفات هنا للرفع"
                    : "Drop the files here to upload"
                  : isRtl
                    ? "اسحب الملفات وأفلتها هنا، أو"
                    : "Drag and drop files here, or"}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading || atLimit || addMut.isPending}
                data-testid="btn-upload-my-doc"
              >
                <Upload className="h-4 w-4 me-2" />
                {isUploading
                  ? isRtl
                    ? "جارٍ الرفع..."
                    : "Uploading..."
                  : isRtl
                    ? "اختر ملفات للرفع"
                    : "Choose files to upload"}
              </Button>
              <span className="text-xs text-muted-foreground">
                {isRtl
                  ? `${docs.length} / ${MAX_DOCS} مستندات`
                  : `${docs.length} / ${MAX_DOCS} documents`}
              </span>
            </div>
          </div>
          {uploadError && (
            <p className="text-xs text-destructive" role="alert" data-testid="my-doc-upload-error">
              {uploadError}
            </p>
          )}
        </div>

        <form onSubmit={handleAddUrl} className="border-t pt-5 space-y-2">
          <Label htmlFor="my-doc-input">
            {isRtl ? "أو أضف رابطاً (URL)" : "Or add a hosted link (URL)"}
          </Label>
          <p className="text-xs text-muted-foreground">
            {isRtl
              ? "روابط https لشهادات أو مستندات موجودة بالفعل على خدمة استضافة."
              : "An https URL to a certificate or document you already host elsewhere."}
          </p>
          <div className="flex gap-2">
            <Input
              id="my-doc-input"
              dir="ltr"
              placeholder="https://..."
              value={docInput}
              onChange={(e) => setDocInput(e.target.value)}
              data-testid="input-my-doc-url"
              disabled={atLimit}
            />
            <Button
              type="submit"
              disabled={addMut.isPending || !docInput.trim() || atLimit}
              data-testid="btn-add-my-doc"
            >
              {addMut.isPending ? "..." : isRtl ? "إضافة" : "Add"}
            </Button>
          </div>
          {errorMsg && (
            <div
              className="text-sm text-destructive"
              role="alert"
              data-testid="my-doc-error"
            >
              {errorMsg}
            </div>
          )}
        </form>
      </div>
    </DashboardLayout>
  );
}
