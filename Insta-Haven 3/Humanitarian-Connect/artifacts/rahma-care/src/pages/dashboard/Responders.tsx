import React, { useEffect, useMemo, useState } from "react";
import { useSearch } from "wouter";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { useListResponders, useCreateResponder, useUpdateResponder, useGetMe } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { EyeOff } from "lucide-react";

const RESPONDER_TYPES = ["ngo","volunteer","clinic","food_provider","shelter_provider","donor","other"];
const GOVERNORATES = ["North Gaza","Gaza City","Central Gaza","Khan Yunis","Rafah"];

// SUPPORT_TYPES is the single source of truth shared by:
//   - the admin partners create/edit form (this file),
//   - the public /services directory and its coverage heatmap,
//   - the new /api/responders/coverage-gaps endpoint that drives the
//     CoverageGaps card on the dashboard.
// It MUST stay in sync with ALLOWED_SUPPORT in
// `artifacts/api-server/src/routes/responders.ts` — the API rejects any
// other support keys with HTTP 400, so a mismatch here would silently
// make the form unsavable.
const SUPPORT_TYPES = ["medical","food","water","shelter","clothing","psychosocial","financial","transport"] as const;
const SUPPORT_TYPES_SET = new Set<string>(SUPPORT_TYPES);

const INSTITUTIONAL_TYPES = new Set(["ngo", "clinic", "shelter_provider", "food_provider"]);

// Compact "N units ago" formatter for the self-deactivation timestamp shown
// next to the "Inactive (self)" badge. Mirrors the inline ago helpers used
// elsewhere in the app (e.g. EvidenceBadge, LiveServices, TrustRoom): we
// avoid pulling in date-fns just for this single label, and keep the Arabic
// string flipped to "قبل {n} {unit}" for RTL.
function formatSelfDeactivatedAgo(iso: string, isRtl: boolean): string | null {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const diffMs = Date.now() - ts;
  // Tiny clock skews ("just deactivated, server clock 200ms ahead") would
  // otherwise render as a negative count. Clamp at 0 so we always show a
  // sensible label for fresh events.
  const safeMs = Math.max(0, diffMs);
  const minutes = Math.floor(safeMs / 60_000);
  if (minutes < 1) return isRtl ? "قبل لحظات" : "just now";
  if (minutes < 60) return isRtl ? `قبل ${minutes} د` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return isRtl ? `قبل ${hours} س` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return isRtl ? `قبل ${days} يوم` : `${days}d ago`;
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return isRtl ? `قبل ${weeks} أسبوع` : `${weeks}w ago`;
  }
  if (days < 365) {
    const months = Math.floor(days / 30);
    return isRtl ? `قبل ${months} شهر` : `${months}mo ago`;
  }
  const years = Math.floor(days / 365);
  return isRtl ? `قبل ${years} سنة` : `${years}y ago`;
}

interface ResponderForm {
  name: string; type: string;
  contactName: string; contactPhone: string; contactEmail: string;
  coverageAreas: string[]; supportTypes: string[]; isActive: boolean;
  isPhonePublic: boolean; isEmailPublic: boolean;
}

const emptyForm: ResponderForm = {
  name: "", type: "ngo",
  contactName: "", contactPhone: "", contactEmail: "",
  coverageAreas: [], supportTypes: [], isActive: true,
  isPhonePublic: true, isEmailPublic: true,
};

export default function Responders() {
  const { t, isRtl } = useLanguage();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ResponderForm>(emptyForm);

  const { data: me } = useGetMe();
  const canCreate = me?.role === "super_admin";

  // Honor ?recruit=1&gov=...&support=... deep-links from the dashboard
  // CoverageGaps card. We only fire the auto-prefill once per nav, so the
  // user can keep editing the form after the initial pre-fill.
  const search = useSearch();
  const recruitContext = useMemo(() => {
    const params = new URLSearchParams(search);
    if (params.get("recruit") !== "1") return null;
    const gov = params.get("gov") || "";
    const support = params.get("support") || "";
    if (!gov || !GOVERNORATES.includes(gov)) return null;
    if (!support || !SUPPORT_TYPES_SET.has(support)) return null;
    return { gov, support };
  }, [search]);
  const [recruitDismissed, setRecruitDismissed] = useState(false);
  useEffect(() => {
    setRecruitDismissed(false);
  }, [recruitContext?.gov, recruitContext?.support]);
  useEffect(() => {
    if (!recruitContext || !canCreate) return;
    setEditingId(null);
    setForm({
      ...emptyForm,
      coverageAreas: [recruitContext.gov],
      supportTypes: [recruitContext.support],
    });
    setShowForm(true);
    // Auto-prefill exactly once per recruit context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recruitContext?.gov, recruitContext?.support, canCreate]);
  const govLabelFor = (g: string) => {
    const slug = g === "North Gaza" ? "north_gaza"
      : g === "Gaza City" ? "gaza_city"
      : g === "Central Gaza" ? "central_gaza"
      : g === "Khan Yunis" ? "khan_yunis"
      : g === "Rafah" ? "rafah" : null;
    return slug ? t(`gov.${slug}`) : g;
  };
  const supportLabelFor = (s: string) => {
    // Canonical labels live under services.support.* in i18n. For any
    // legacy keys we encounter on a responder row that pre-dates the
    // canonical taxonomy, fall back to need.* and finally the raw key.
    if (SUPPORT_TYPES_SET.has(s)) return t(`services.support.${s}`);
    const legacy = t(`need.${s}`);
    return legacy === `need.${s}` ? s : legacy;
  };
  const { data: respondersRaw = [], isLoading, refetch } = useListResponders();
  const createResponder = useCreateResponder();
  const updateResponder = useUpdateResponder();

  const allResponders: any[] = Array.isArray(respondersRaw) ? respondersRaw : [];
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "self_inactive">("all");
  const [visibilityFilter, setVisibilityFilter] = useState<"all" | "phone_hidden" | "email_hidden" | "either_hidden">("all");
  const statusFiltered = allResponders.filter((r) => {
    if (statusFilter === "active") return r.isActive;
    if (statusFilter === "inactive") return !r.isActive;
    if (statusFilter === "self_inactive") return !r.isActive && r.selfDeactivated === true;
    return true;
  });
  const responders = statusFiltered.filter((r) => {
    if (visibilityFilter === "phone_hidden") return r.isPhonePublic === false;
    if (visibilityFilter === "email_hidden") return r.isEmailPublic === false;
    if (visibilityFilter === "either_hidden") return r.isPhonePublic === false || r.isEmailPublic === false;
    return true;
  });
  const counts = {
    all: allResponders.length,
    active: allResponders.filter((r) => r.isActive).length,
    inactive: allResponders.filter((r) => !r.isActive).length,
    self_inactive: allResponders.filter((r) => !r.isActive && r.selfDeactivated === true).length,
  };
  const visibilityCounts = {
    all: statusFiltered.length,
    phone_hidden: statusFiltered.filter((r) => r.isPhonePublic === false).length,
    email_hidden: statusFiltered.filter((r) => r.isEmailPublic === false).length,
    either_hidden: statusFiltered.filter((r) => r.isPhonePublic === false || r.isEmailPublic === false).length,
  };

  const update = <K extends keyof ResponderForm>(k: K, v: ResponderForm[K]) =>
    setForm(prev => ({ ...prev, [k]: v }));

  const toggleMulti = (arr: string[], val: string): string[] =>
    arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val];

  const handleCreate = () => {
    createResponder.mutate({
      data: {
        name: form.name, type: form.type as any,
        contactName: form.contactName || "—",
        contactPhone: form.contactPhone || "—",
        contactEmail: form.contactEmail || undefined,
        coverageAreas: form.coverageAreas,
        supportTypes: form.supportTypes,
        isActive: form.isActive,
        isPhonePublic: form.isPhonePublic,
        isEmailPublic: form.isEmailPublic,
      }
    }, {
      onSuccess: () => { refetch(); setShowForm(false); setForm(emptyForm); },
    });
  };

  const handleEdit = (r: any) => {
    setEditingId(r.id);
    const coverageAreas = (() => { try { return typeof r.coverageAreas === "string" ? JSON.parse(r.coverageAreas) : r.coverageAreas; } catch { return []; } })();
    const supportTypes = (() => { try { return typeof r.supportTypes === "string" ? JSON.parse(r.supportTypes) : r.supportTypes; } catch { return []; } })();
    setForm({
      name: r.name, type: r.type,
      contactName: r.contactName || "", contactPhone: r.contactPhone || "", contactEmail: r.contactEmail || "",
      coverageAreas, supportTypes, isActive: r.isActive,
      isPhonePublic: r.isPhonePublic !== false,
      isEmailPublic: r.isEmailPublic !== false,
    });
    setShowForm(true);
  };

  const handleUpdate = () => {
    if (!editingId) return;
    updateResponder.mutate({
      id: editingId,
      data: {
        name: form.name, type: form.type as any,
        contactName: form.contactName || "—",
        contactPhone: form.contactPhone || "—",
        contactEmail: form.contactEmail || undefined,
        coverageAreas: form.coverageAreas,
        supportTypes: form.supportTypes,
        isActive: form.isActive,
        isPhonePublic: form.isPhonePublic,
        isEmailPublic: form.isEmailPublic,
      }
    }, {
      onSuccess: () => { refetch(); setShowForm(false); setEditingId(null); setForm(emptyForm); },
    });
  };

  const isPending = createResponder.isPending || updateResponder.isPending;

  return (
    <DashboardLayout>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-foreground">{t("responders.title")}</h1>
        {canCreate && (
          <Button onClick={() => { setEditingId(null); setForm(emptyForm); setShowForm(true); }}>
            + {t("responders.add")}
          </Button>
        )}
      </div>

      {recruitContext && !recruitDismissed && (
        <div
          className="mb-5 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 p-4"
          data-testid="responders-recruit-banner"
          role="status"
        >
          <div className="flex items-start gap-3">
            <div className="text-xl leading-none" aria-hidden>🧭</div>
            <div className="flex-1 text-sm text-amber-900 dark:text-amber-100">
              <div className="font-semibold mb-0.5">{t("responders.recruit_banner.title")}</div>
              <div>
                {(canCreate
                  ? t("responders.recruit_banner.body")
                  : t("responders.recruit_banner.body_no_create")
                )
                  .replace("{support}", supportLabelFor(recruitContext.support))
                  .replace("{gov}", govLabelFor(recruitContext.gov))}
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRecruitDismissed(true)}
              data-testid="responders-recruit-banner-dismiss"
            >
              {t("responders.recruit_banner.dismiss")}
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-3" data-testid="responders-status-filter">
        {(["all", "active", "inactive", "self_inactive"] as const).map((key) => {
          const isActive = statusFilter === key;
          const labelKey = `responders.filter_${key}`;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              data-testid={`filter-${key}`}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-foreground border-border hover:bg-muted"
              }`}
            >
              {t(labelKey)}
              <span className={`ms-1.5 ${isActive ? "opacity-90" : "text-muted-foreground"}`}>
                ({counts[key]})
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-6" data-testid="responders-visibility-filter">
        <span className="text-xs text-muted-foreground me-1">{t("responders.visibility_filter_label")}</span>
        {(["all", "phone_hidden", "email_hidden", "either_hidden"] as const).map((key) => {
          const isActive = visibilityFilter === key;
          const labelKey = `responders.visibility_filter_${key}`;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setVisibilityFilter(key)}
              data-testid={`visibility-filter-${key}`}
              aria-pressed={isActive}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors inline-flex items-center gap-1 ${
                isActive
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-foreground border-border hover:bg-muted"
              }`}
            >
              {key !== "all" && <EyeOff className="h-3 w-3" aria-hidden />}
              {t(labelKey)}
              <span className={`ms-1 ${isActive ? "opacity-90" : "text-muted-foreground"}`}>
                ({visibilityCounts[key]})
              </span>
            </button>
          );
        })}
      </div>

      {/* Inline form */}
      {showForm && (
        <div className="bg-card rounded-xl border shadow-sm p-6 mb-6">
          <h2 className="text-lg font-semibold text-foreground mb-5">{editingId ? t("responders.edit") : t("responders.create")}</h2>
          <div className="grid sm:grid-cols-2 gap-4 mb-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>{t("responders.name")}</Label>
              <Input aria-label={isRtl ? "اسم المنظمة" : "Organization Name"} value={form.name} onChange={e => update("name", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t("responders.type")}</Label>
              <Select value={form.type} onValueChange={v => {
                const inst = INSTITUTIONAL_TYPES.has(v);
                setForm(prev => ({ ...prev, type: v, isPhonePublic: inst, isEmailPublic: inst }));
              }}>
                <SelectTrigger aria-label={isRtl ? "النوع" : "Type"}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {RESPONDER_TYPES.map(type => (
                    <SelectItem key={type} value={type}>{t(`responder.${type}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("responders.contact")}</Label>
              <Input aria-label={isRtl ? "جهة الاتصال" : "Contact"} value={form.contactName} onChange={e => update("contactName", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t("responders.phone")}</Label>
              <Input aria-label={isRtl ? "الهاتف" : "Phone"} value={form.contactPhone} onChange={e => update("contactPhone", e.target.value)} dir="ltr" />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input aria-label="Email" value={form.contactEmail} onChange={e => update("contactEmail", e.target.value)} type="email" dir="ltr" />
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
                {(() => {
                  // Render the canonical 8 support types, plus any legacy
                  // values the row already has so admins can see + uncheck
                  // them. Without this, an old row with e.g. "hygiene" would
                  // silently keep that value on save with no visible UI.
                  const extras = form.supportTypes.filter((s) => !SUPPORT_TYPES_SET.has(s));
                  const all = [...SUPPORT_TYPES, ...extras];
                  return all.map(s => (
                    <label key={s} className="flex items-center gap-2 text-sm cursor-pointer">
                      <Checkbox checked={form.supportTypes.includes(s)} onCheckedChange={() => update("supportTypes", toggleMulti(form.supportTypes, s))} />
                      {supportLabelFor(s)}
                    </label>
                  ));
                })()}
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
                <Checkbox checked={form.isActive} onCheckedChange={v => update("isActive", !!v)} />
                {t("responders.active")}
              </label>
            </div>
          </div>

          <div className="flex gap-3">
            <Button onClick={editingId ? handleUpdate : handleCreate} disabled={isPending || !form.name.trim()}>
              {isPending
                ? (editingId ? t("responders.saving") : t("responders.creating"))
                : (editingId ? t("responders.save") : t("responders.create"))
              }
            </Button>
            <Button variant="outline" onClick={() => { setShowForm(false); setEditingId(null); setForm(emptyForm); }}>
              {t("responders.cancel")}
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="text-center p-12 text-muted-foreground">{t("common.loading")}</div>
      ) : responders.length === 0 ? (
        <div className="bg-card rounded-xl border p-12 text-center">
          <div className="text-4xl mb-3">🤝</div>
          <div className="font-medium text-foreground">{t("responders.empty")}</div>
          <div className="text-sm text-muted-foreground mt-1">{t("responders.empty_desc")}</div>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {responders.map((r: any) => {
            const coverageAreas: string[] = (() => {
              try { return typeof r.coverageAreas === "string" ? JSON.parse(r.coverageAreas) : (r.coverageAreas || []); }
              catch { return []; }
            })();
            const supportTypes: string[] = (() => {
              try { return typeof r.supportTypes === "string" ? JSON.parse(r.supportTypes) : (r.supportTypes || []); }
              catch { return []; }
            })();
            return (
              <div key={r.id} className={`bg-card border rounded-xl p-5 shadow-sm ${!r.isActive ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between mb-3 gap-2">
                  <div>
                    <div className="font-semibold text-foreground">{r.name}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{t(`responder.${r.type}`)}</div>
                  </div>
                  <div className="flex flex-col items-end gap-0.5">
                    <span
                      data-testid={`responder-status-${r.id}`}
                      className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${
                        r.isActive
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : r.selfDeactivated
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-gray-50 text-gray-500 border-gray-200"
                      }`}
                    >
                      {r.isActive
                        ? t("responders.active")
                        : r.selfDeactivated
                          ? t("responders.inactive_self")
                          : t("responders.inactive")}
                    </span>
                    {r.selfDeactivated && r.selfDeactivatedAt && (() => {
                      const ago = formatSelfDeactivatedAgo(r.selfDeactivatedAt, isRtl);
                      if (!ago) return null;
                      const absolute = (() => {
                        const ts = Date.parse(r.selfDeactivatedAt);
                        return Number.isFinite(ts) ? new Date(ts).toLocaleString() : r.selfDeactivatedAt;
                      })();
                      return (
                        <span
                          data-testid={`responder-self-deactivated-ago-${r.id}`}
                          className="text-[10.5px] text-amber-700 dark:text-amber-300 whitespace-nowrap"
                          title={absolute}
                        >
                          {ago}
                        </span>
                      );
                    })()}
                  </div>
                </div>
                {(r.isPhonePublic === false || r.isEmailPublic === false) && (
                  <div className="flex flex-wrap gap-1.5 mb-3" data-testid={`responder-hidden-badges-${r.id}`}>
                    {r.isPhonePublic === false && (
                      <span
                        className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200"
                        data-testid={`badge-phone-hidden-${r.id}`}
                      >
                        <EyeOff className="h-3 w-3" aria-hidden />
                        {t("responders.phone_hidden_badge")}
                      </span>
                    )}
                    {r.isEmailPublic === false && (
                      <span
                        className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200"
                        data-testid={`badge-email-hidden-${r.id}`}
                      >
                        <EyeOff className="h-3 w-3" aria-hidden />
                        {t("responders.email_hidden_badge")}
                      </span>
                    )}
                  </div>
                )}
                {r.contactName && <div className="text-sm text-muted-foreground mb-1">{r.contactName}</div>}
                {r.contactPhone && (
                  <div className="text-sm text-muted-foreground mb-1 flex items-center gap-2">
                    <span dir="ltr">{r.contactPhone}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${r.isPhonePublic ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                      {r.isPhonePublic ? t("responders.badge_public") : t("responders.badge_private")}
                    </span>
                  </div>
                )}
                {r.contactEmail && (
                  <div className="text-sm text-muted-foreground mb-2 flex items-center gap-2">
                    <span dir="ltr">{r.contactEmail}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${r.isEmailPublic ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                      {r.isEmailPublic ? t("responders.badge_public") : t("responders.badge_private")}
                    </span>
                  </div>
                )}
                {coverageAreas.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {coverageAreas.map((a: string) => (
                      <span key={a} className="text-xs bg-muted px-1.5 py-0.5 rounded">{a}</span>
                    ))}
                  </div>
                )}
                {supportTypes.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-3">
                    {supportTypes.map((s: string) => (
                      <span key={s} className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded">{supportLabelFor(s)}</span>
                    ))}
                  </div>
                )}
                <Button variant="outline" size="sm" onClick={() => handleEdit(r)} className="w-full">
                  {t("responders.edit")}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
