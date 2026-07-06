import React, { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import {
  useGetMyResponder,
  useUpdateMyResponder,
  getGetMyResponderQueryKey,
  useGetMe,
  useUpdateMe,
  getGetMeQueryKey,
  type Responder,
  type UpdateResponderBody,
  ResponderType,
  ApiError,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import ListingCard from "@/components/ListingCard";
import { ExternalLink, Link as LinkIcon, Check, Handshake, AlertTriangle } from "lucide-react";

const RESPONDER_TYPES: ResponderType[] = [
  ResponderType.ngo,
  ResponderType.volunteer,
  ResponderType.clinic,
  ResponderType.food_provider,
  ResponderType.shelter_provider,
  ResponderType.donor,
  ResponderType.other,
];
const GOVERNORATES = ["North Gaza","Gaza City","Central Gaza","Khan Yunis","Rafah"];
const SUPPORT_TYPES = ["medical","food","water","shelter","clothing","psychosocial","financial","transport"];

interface ListingForm {
  name: string;
  type: ResponderType;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  coverageAreas: string[];
  supportTypes: string[];
  isActive: boolean;
  isPhonePublic: boolean;
  isEmailPublic: boolean;
}

const emptyForm: ListingForm = {
  name: "",
  type: ResponderType.ngo,
  contactName: "", contactPhone: "", contactEmail: "",
  coverageAreas: [], supportTypes: [], isActive: true,
  isPhonePublic: true, isEmailPublic: true,
};

function fromResponder(r: Responder): ListingForm {
  return {
    name: r.name,
    type: r.type,
    contactName: r.contactName,
    contactPhone: r.contactPhone,
    contactEmail: r.contactEmail ?? "",
    coverageAreas: r.coverageAreas,
    supportTypes: r.supportTypes,
    isActive: r.isActive,
    isPhonePublic: r.isPhonePublic,
    isEmailPublic: r.isEmailPublic,
  };
}

export default function MyListing() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { data: responder, isLoading, error } = useGetMyResponder();
  const { data: me } = useGetMe();
  const updateListing = useUpdateMyResponder();
  const updateMyAccount = useUpdateMe();
  const [form, setForm] = useState<ListingForm>(emptyForm);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
  const [langSavedAt, setLangSavedAt] = useState<number | null>(null);
  const [shareCopiedAt, setShareCopiedAt] = useState<number | null>(null);
  const [shareCopyError, setShareCopyError] = useState(false);

  const currentLang: "en" | "ar" = me?.preferredLanguage === "ar" ? "ar" : "en";

  const handleLanguageChange = (next: "en" | "ar") => {
    if (next === currentLang) return;
    updateMyAccount.mutate(
      { data: { preferredLanguage: next } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
          setLangSavedAt(Date.now());
        },
      },
    );
  };

  useEffect(() => {
    if (responder) setForm(fromResponder(responder));
  }, [responder]);

  const update = <K extends keyof ListingForm>(k: K, v: ListingForm[K]) =>
    setForm(prev => ({ ...prev, [k]: v }));

  const toggleMulti = (arr: string[], val: string): string[] =>
    arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val];

  const handleSave = () => {
    const data: UpdateResponderBody = {
      name: form.name,
      type: form.type,
      contactName: form.contactName || "—",
      contactPhone: form.contactPhone || "—",
      contactEmail: form.contactEmail || null,
      coverageAreas: form.coverageAreas,
      supportTypes: form.supportTypes,
      isActive: form.isActive,
      isPhonePublic: form.isPhonePublic,
      isEmailPublic: form.isEmailPublic,
    };
    updateListing.mutate({ data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetMyResponderQueryKey() });
        setSavedAt(Date.now());
      },
    });
  };

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="text-center p-12 text-muted-foreground">{t("common.loading")}</div>
      </DashboardLayout>
    );
  }

  const status = error instanceof ApiError ? error.status : null;
  if (status === 404) {
    return (
      <DashboardLayout>
        <div className="bg-card rounded-xl border p-12 text-center">
          <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-3 mx-auto">
            <Handshake className="h-7 w-7" />
          </div>
          <div className="font-medium text-foreground">{t("my_listing.empty")}</div>
          <div className="text-sm text-muted-foreground mt-1">{t("my_listing.empty_desc")}</div>
        </div>
      </DashboardLayout>
    );
  }
  if (error || !responder) {
    return (
      <DashboardLayout>
        <div className="bg-card rounded-xl border p-12 text-center">
          <div className="h-14 w-14 rounded-2xl bg-destructive/10 flex items-center justify-center text-destructive mb-3 mx-auto">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <div className="font-medium text-foreground">{t("my_listing.load_error")}</div>
          <div className="text-sm text-muted-foreground mt-1">{t("my_listing.load_error_desc")}</div>
        </div>
      </DashboardLayout>
    );
  }

  const previewData = {
    id: responder.id,
    name: form.name,
    type: form.type,
    coverageAreas: form.coverageAreas,
    supportTypes: form.supportTypes,
    contactPhone: form.isPhonePublic && form.contactPhone.trim() ? form.contactPhone : null,
    contactEmail: form.isEmailPublic && form.contactEmail.trim() ? form.contactEmail : null,
  };
  // Prefer the canonical /services/{slug} deep link so the URL the partner
  // copies is short and brand-friendly. Fall back to the legacy hash anchor
  // only if a slug somehow isn't available (e.g. an older API response that
  // predates this feature).
  const publicListingPath = responder.slug
    ? `/services/${responder.slug}`
    : `/services#responder-${responder.id}`;
  const shareUrl = typeof window !== "undefined"
    ? `${window.location.origin}${publicListingPath}`
    : publicListingPath;

  const handleCopyShareUrl = async () => {
    setShareCopyError(false);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        // Fallback for older browsers / non-secure contexts: synthesize a
        // textarea so document.execCommand("copy") still works.
        const ta = document.createElement("textarea");
        ta.value = shareUrl;
        ta.setAttribute("readonly", "");
        ta.style.position = "absolute";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("execCommand copy failed");
      }
      setShareCopiedAt(Date.now());
    } catch {
      setShareCopyError(true);
    }
  };

  return (
    <DashboardLayout>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("my_listing.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("my_listing.subtitle")}</p>
        </div>
        <a
          href={publicListingPath}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline whitespace-nowrap"
          data-testid="my-listing-view-public"
        >
          {t("my_listing.view_public")}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>

      <div className="mb-6 rounded-xl border bg-card p-4 sm:p-5" data-testid="my-listing-share">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">{t("my_listing.share_title")}</h2>
            <p className="text-xs text-muted-foreground mt-1 max-w-xl">
              {t("my_listing.share_desc")}
            </p>
          </div>
          <div className="flex items-center gap-2 ms-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyShareUrl}
              data-testid="my-listing-share-copy"
              aria-label={t("my_listing.share_copy_aria")}
            >
              {shareCopiedAt && !shareCopyError ? (
                <>
                  <Check className="h-3.5 w-3.5 me-1.5" aria-hidden />
                  {t("my_listing.share_copied")}
                </>
              ) : (
                <>
                  <LinkIcon className="h-3.5 w-3.5 me-1.5" aria-hidden />
                  {t("my_listing.share_copy")}
                </>
              )}
            </Button>
          </div>
        </div>
        <div className="mt-3">
          <Input
            readOnly
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
            dir="ltr"
            className="font-mono text-xs"
            data-testid="my-listing-share-url"
            aria-label={t("my_listing.share_url_aria")}
          />
          {shareCopyError && (
            <p className="mt-2 text-xs text-destructive" data-testid="my-listing-share-error">
              {t("my_listing.share_copy_error")}
            </p>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem] gap-6 items-start">
        <div className="bg-card rounded-xl border shadow-sm p-6">
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>{t("responders.name")}</Label>
            <Input value={form.name} onChange={e => update("name", e.target.value)} aria-label={t("responders.name")} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("responders.type")}</Label>
            <Select value={form.type} onValueChange={v => update("type", v as ResponderType)}>
              <SelectTrigger aria-label={t("responders.type")}><SelectValue /></SelectTrigger>
              <SelectContent>
                {RESPONDER_TYPES.map(type => (
                  <SelectItem key={type} value={type}>{t(`responder.${type}`)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("responders.contact")}</Label>
            <Input value={form.contactName} onChange={e => update("contactName", e.target.value)} aria-label={t("responders.contact")} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("responders.phone")}</Label>
            <Input value={form.contactPhone} onChange={e => update("contactPhone", e.target.value)} dir="ltr" aria-label={t("responders.phone")} />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input value={form.contactEmail} onChange={e => update("contactEmail", e.target.value)} type="email" dir="ltr" aria-label="Email" />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <div>
            <Label className="mb-2 block">{t("responders.coverage")}</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {GOVERNORATES.map(g => (
                <label key={g} className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox checked={form.coverageAreas.includes(g)} onCheckedChange={() => update("coverageAreas", toggleMulti(form.coverageAreas, g))} />
                  {g}
                </label>
              ))}
            </div>
          </div>
          <div>
            <Label className="mb-2 block">{t("responders.support")}</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {SUPPORT_TYPES.map(s => (
                <label key={s} className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox checked={form.supportTypes.includes(s)} onCheckedChange={() => update("supportTypes", toggleMulti(form.supportTypes, s))} />
                  {t(`need.${s}`) || s}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t pt-4 mb-5">
          <Label className="mb-2 block">{t("responders.public_visibility")}</Label>
          <p className="text-xs text-muted-foreground mb-3">{t("responders.public_visibility_desc")}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={form.isPhonePublic} onCheckedChange={v => update("isPhonePublic", !!v)} />
              {t("responders.show_phone_public")}
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={form.isEmailPublic} onCheckedChange={v => update("isEmailPublic", !!v)} />
              {t("responders.show_email_public")}
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox
                checked={form.isActive}
                onCheckedChange={v => {
                  if (form.isActive && !v) {
                    setShowDeactivateConfirm(true);
                  } else {
                    update("isActive", !!v);
                  }
                }}
              />
              {t("responders.active")}
            </label>
          </div>
        </div>

        <div className="border-t pt-4 mb-5">
          <Label className="mb-2 block">{t("my_listing.notification_language")}</Label>
          <p className="text-xs text-muted-foreground mb-3">{t("my_listing.notification_language_desc")}</p>
          <div className="flex items-center gap-3 flex-wrap">
            <Select
              value={currentLang}
              onValueChange={(v) => handleLanguageChange(v as "en" | "ar")}
              disabled={updateMyAccount.isPending}
            >
              <SelectTrigger className="w-56" dir="ltr" aria-label={t("my_listing.notification_language")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">{t("my_listing.lang_en")}</SelectItem>
                <SelectItem value="ar">{t("my_listing.lang_ar")}</SelectItem>
              </SelectContent>
            </Select>
            {updateMyAccount.isPending && (
              <span className="text-sm text-muted-foreground">{t("responders.saving")}</span>
            )}
            {!updateMyAccount.isPending && langSavedAt && (
              <span className="text-sm text-emerald-600">{t("my_listing.lang_saved")}</span>
            )}
            {updateMyAccount.isError && (
              <span className="text-sm text-destructive">{t("my_listing.save_error")}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button onClick={handleSave} disabled={updateListing.isPending || !form.name.trim()}>
            {updateListing.isPending ? t("responders.saving") : t("responders.save")}
          </Button>
          {savedAt && !updateListing.isPending && (
            <span className="text-sm text-emerald-600">{t("my_listing.saved")}</span>
          )}
          {updateListing.isError && (
            <span className="text-sm text-destructive">{t("my_listing.save_error")}</span>
          )}
        </div>
        </div>

        <aside className="lg:sticky lg:top-6" aria-label={t("my_listing.preview_title")}>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground uppercase tracking-wider">
              {t("my_listing.preview_title")}
            </h2>
          </div>
          <p className="text-xs text-muted-foreground mb-3">{t("my_listing.preview_desc")}</p>
          <div data-testid="my-listing-preview">
            <ListingCard responder={previewData} testId="my-listing-preview-card" />
          </div>
          {(!form.isPhonePublic || !form.isEmailPublic) && (
            <p className="mt-3 text-xs text-muted-foreground">{t("my_listing.preview_hidden_note")}</p>
          )}
          {!form.isActive && (
            <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">{t("my_listing.preview_inactive_note")}</p>
          )}
        </aside>
      </div>

      <AlertDialog open={showDeactivateConfirm} onOpenChange={setShowDeactivateConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("my_listing.deactivate_title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("my_listing.deactivate_desc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("my_listing.deactivate_cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                update("isActive", false);
                setShowDeactivateConfirm(false);
              }}
            >
              {t("my_listing.deactivate_confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
