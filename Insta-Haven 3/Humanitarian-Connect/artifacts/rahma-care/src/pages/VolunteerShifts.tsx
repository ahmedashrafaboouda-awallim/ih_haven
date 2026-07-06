import { useCallback, useEffect, useMemo, useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { useGetMe } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { GOVERNORATES } from "@/components/ListingCard";
import { DataState } from "@/components/ui/data-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Users,
  Loader2,
  CalendarClock,
  MapPin,
  ShieldCheck,
  Plus,
  CheckCircle2,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const SKILLS = [
  "medical",
  "cooking",
  "translation",
  "logistics",
  "childcare",
  "distribution",
  "other",
] as const;
type Skill = (typeof SKILLS)[number];

const STATUS_TONE: Record<string, string> = {
  open: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300",
  full: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300",
  closed: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900/40 dark:text-slate-300",
  cancelled: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300",
};

type Shift = {
  id: string;
  orgName: string;
  titleAr: string;
  titleEn: string;
  locationName: string;
  governorate: string;
  area: string;
  startTime: string;
  endTime: string;
  capacity: number;
  descriptionAr: string;
  descriptionEn: string;
  skillsRequired: string[];
  status: string;
  confirmedCount: number;
};
type ListResp = { total: number; page: number; pageSize: number; entries: Shift[] };

function govLabel(value: string, isRtl: boolean): string {
  if (!value) return "";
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

function todayIso(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
    .toISOString()
    .slice(0, 10);
}

function formatTimeWindow(startIso: string, endIso: string, lang: "ar" | "en"): string {
  try {
    const fmt = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    const tfmt = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const s = new Date(startIso);
    const e = new Date(endIso);
    return `${fmt.format(s)} → ${tfmt.format(e)}`;
  } catch {
    return `${startIso} → ${endIso}`;
  }
}

function relativeChip(startIso: string, endIso: string, t: (k: string, vars?: Record<string, string | number>) => string, lang: "ar" | "en"): string {
  const now = Date.now();
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (now >= end) return t("shifts.ended");
  if (now >= start) return t("shifts.started");
  const ms = start - now;
  const minutes = Math.round(ms / 60000);
  let value: string;
  if (minutes < 60) {
    value = lang === "ar" ? `${minutes} د` : `${minutes}m`;
  } else if (minutes < 60 * 24) {
    const h = Math.round(minutes / 60);
    value = lang === "ar" ? `${h} س` : `${h}h`;
  } else {
    const d = Math.round(minutes / (60 * 24));
    value = lang === "ar" ? `${d} ي` : `${d}d`;
  }
  return t("shifts.starts_in", { value });
}

export default function VolunteerShifts() {
  const { language, isRtl, t } = useLanguage();
  const lang: "ar" | "en" = language === "ar" ? "ar" : "en";
  const { toast } = useToast();
  const { data: me } = useGetMe();

  const [gov, setGov] = useState<string>("all");
  const [skill, setSkill] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<string>(todayIso());
  const [dateTo, setDateTo] = useState<string>("");
  const [openOnly, setOpenOnly] = useState<boolean>(true);

  const [data, setData] = useState<ListResp | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // signup dialog state
  const [signupShift, setSignupShift] = useState<Shift | null>(null);
  const [sName, setSName] = useState("");
  const [sContact, setSContact] = useState("");
  const [sNote, setSNote] = useState("");
  const [signingUp, setSigningUp] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);

  // create dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [cOrgName, setCOrgName] = useState("");
  const [cTitleAr, setCTitleAr] = useState("");
  const [cTitleEn, setCTitleEn] = useState("");
  const [cLocation, setCLocation] = useState("");
  const [cGov, setCGov] = useState<string>(GOVERNORATES[0]?.value ?? "");
  const [cArea, setCArea] = useState("");
  const [cStart, setCStart] = useState("");
  const [cEnd, setCEnd] = useState("");
  const [cCapacity, setCCapacity] = useState<number>(1);
  const [cDescAr, setCDescAr] = useState("");
  const [cDescEn, setCDescEn] = useState("");
  const [cSkills, setCSkills] = useState<Skill[]>([]);
  const [cContactName, setCContactName] = useState("");
  const [cContactPhone, setCContactPhone] = useState("");

  const fetchList = useCallback(() => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (gov !== "all") params.set("governorate", gov);
    if (skill !== "all") params.set("skill", skill);
    if (dateFrom) params.set("dateFrom", new Date(dateFrom).toISOString());
    if (dateTo) params.set("dateTo", new Date(`${dateTo}T23:59:59`).toISOString());
    if (openOnly) params.set("openOnly", "true");
    params.set("pageSize", "60");
    fetch(`${API_BASE}/volunteer-shifts?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error("network");
        return r.json() as Promise<ListResp>;
      })
      .then(setData)
      .catch(() => setError(t("shifts.error_load")))
      .finally(() => setLoading(false));
  }, [gov, skill, dateFrom, dateTo, openOnly, t]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const isLoggedIn = !!me?.id;

  const skillLabel = useMemo(() => {
    return (s: string) => t(`shifts.skills.${s}`) || s;
  }, [t]);

  const statusLabel = (s: string) => t(`shifts.status.${s}`) || s;

  function resetSignup() {
    setSName("");
    setSContact("");
    setSNote("");
    setSignupSuccess(false);
  }

  async function submitSignup() {
    if (!signupShift) return;
    setSigningUp(true);
    try {
      const r = await fetch(`${API_BASE}/volunteer-shifts/${signupShift.id}/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volunteerName: sName.trim(),
          volunteerContact: sContact.trim(),
          volunteerSkillNote: sNote.trim() || undefined,
        }),
      });
      if (!r.ok) {
        const j = (await r.json().catch(() => null)) as
          | { message?: { ar?: string; en?: string } }
          | null;
        throw new Error(j?.message?.[lang] || "fail");
      }
      setSignupSuccess(true);
      fetchList();
    } catch (err) {
      toast({
        title: (err as Error).message || t("shifts.error_save"),
        variant: "destructive",
      });
    } finally {
      setSigningUp(false);
    }
  }

  function resetCreate() {
    setCOrgName("");
    setCTitleAr("");
    setCTitleEn("");
    setCLocation("");
    setCGov(GOVERNORATES[0]?.value ?? "");
    setCArea("");
    setCStart("");
    setCEnd("");
    setCCapacity(1);
    setCDescAr("");
    setCDescEn("");
    setCSkills([]);
    setCContactName("");
    setCContactPhone("");
  }

  async function submitCreate() {
    setCreating(true);
    try {
      const token = localStorage.getItem("rahma_token") ?? "";
      const r = await fetch(`${API_BASE}/volunteer-shifts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orgName: cOrgName.trim(),
          titleAr: cTitleAr.trim(),
          titleEn: cTitleEn.trim(),
          locationName: cLocation.trim(),
          governorate: cGov,
          area: cArea.trim(),
          startTime: new Date(cStart).toISOString(),
          endTime: new Date(cEnd).toISOString(),
          capacity: cCapacity,
          descriptionAr: cDescAr.trim(),
          descriptionEn: cDescEn.trim(),
          skillsRequired: cSkills,
          contactName: cContactName.trim(),
          contactPhone: cContactPhone.trim(),
        }),
      });
      if (!r.ok) throw new Error("fail");
      toast({ title: t("shifts.create_success") });
      setCreateOpen(false);
      resetCreate();
      fetchList();
    } catch {
      toast({ title: t("shifts.error_save"), variant: "destructive" });
    } finally {
      setCreating(false);
    }
  }

  function toggleCreateSkill(s: Skill) {
    setCSkills((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="border-b bg-gradient-to-b from-primary/[0.07] via-primary/[0.03] to-transparent">
          <div className="container mx-auto px-4 py-12 md:py-16 max-w-6xl">
            <Badge variant="outline" className="mb-4 inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {isRtl ? "تنسيق المتطوّعين" : "Volunteer coordination"}
            </Badge>
            <h1 className="text-display-2 text-balance mb-4">
              {isRtl ? "تطوّع بنوبة محدّدة" : "Sign up for a shift"}
            </h1>
            <p className="text-lg text-muted-foreground max-w-3xl leading-relaxed">
              {t("shifts.subtitle")}
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              {isLoggedIn ? (
                <Dialog open={createOpen} onOpenChange={(o) => { setCreateOpen(o); if (!o) resetCreate(); }}>
                  <DialogTrigger asChild>
                    <Button size="lg" className="gap-2" data-testid="shifts-cta-post">
                      <Plus className="h-4 w-4" />
                      {t("shifts.cta_post")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>{t("shifts.create_dialog_title")}</DialogTitle>
                      <DialogDescription>{t("shifts.create_dialog_desc")}</DialogDescription>
                    </DialogHeader>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="md:col-span-2 space-y-1.5">
                        <Label>{t("shifts.create_org")}</Label>
                        <Input value={cOrgName} onChange={(e) => setCOrgName(e.target.value)} aria-label={t("shifts.create_org")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_title_ar")}</Label>
                        <Input value={cTitleAr} onChange={(e) => setCTitleAr(e.target.value)} dir="rtl" aria-label={t("shifts.create_title_ar")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_title_en")}</Label>
                        <Input value={cTitleEn} onChange={(e) => setCTitleEn(e.target.value)} dir="ltr" aria-label={t("shifts.create_title_en")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_location")}</Label>
                        <Input value={cLocation} onChange={(e) => setCLocation(e.target.value)} aria-label={t("shifts.create_location")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_governorate")}</Label>
                        <Select value={cGov} onValueChange={setCGov}>
                          <SelectTrigger aria-label={t("shifts.create_governorate")}><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {GOVERNORATES.map((g) => (
                              <SelectItem key={g.slug} value={g.value}>{govLabel(g.value, isRtl)}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_area")}</Label>
                        <Input value={cArea} onChange={(e) => setCArea(e.target.value)} aria-label={t("shifts.create_area")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_capacity")}</Label>
                        <Input
                          type="number"
                          min={1}
                          value={cCapacity}
                          onChange={(e) => setCCapacity(Math.max(1, Number(e.target.value) || 1))}
                          aria-label={t("shifts.create_capacity")}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_start")}</Label>
                        <Input
                          type="datetime-local"
                          value={cStart}
                          onChange={(e) => setCStart(e.target.value)}
                          aria-label={t("shifts.create_start")}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_end")}</Label>
                        <Input
                          type="datetime-local"
                          value={cEnd}
                          onChange={(e) => setCEnd(e.target.value)}
                          aria-label={t("shifts.create_end")}
                        />
                      </div>
                      <div className="md:col-span-2 space-y-1.5">
                        <Label>{t("shifts.create_skills")}</Label>
                        <div className="flex flex-wrap gap-2">
                          {SKILLS.map((s) => {
                            const on = cSkills.includes(s);
                            return (
                              <button
                                type="button"
                                key={s}
                                onClick={() => toggleCreateSkill(s)}
                                className={`px-3 py-1 text-xs rounded-full border transition-colors ${
                                  on
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "bg-background text-muted-foreground border-border hover:text-foreground"
                                }`}
                              >
                                {skillLabel(s)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_desc_ar")}</Label>
                        <Textarea value={cDescAr} onChange={(e) => setCDescAr(e.target.value)} dir="rtl" rows={3} aria-label={t("shifts.create_desc_ar")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_desc_en")}</Label>
                        <Textarea value={cDescEn} onChange={(e) => setCDescEn(e.target.value)} dir="ltr" rows={3} aria-label={t("shifts.create_desc_en")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_contact_name")}</Label>
                        <Input value={cContactName} onChange={(e) => setCContactName(e.target.value)} aria-label={t("shifts.create_contact_name")} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("shifts.create_contact_phone")}</Label>
                        <Input value={cContactPhone} onChange={(e) => setCContactPhone(e.target.value)} dir="ltr" aria-label={t("shifts.create_contact_phone")} />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button
                        onClick={() => void submitCreate()}
                        disabled={
                          creating ||
                          !cOrgName.trim() ||
                          !cGov ||
                          !cStart ||
                          !cEnd ||
                          cCapacity < 1
                        }
                        data-testid="shifts-submit-create"
                      >
                        {creating && <Loader2 className="h-4 w-4 animate-spin me-2" />}
                        {t("shifts.create_submit")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              ) : null}
            </div>

            <div className="mt-8 rounded-xl border border-primary/20 bg-primary/[0.04] p-5 flex gap-3">
              <ShieldCheck className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-foreground mb-1">
                  {isRtl ? "خصوصية المتطوّع محفوظة" : "Volunteer privacy is protected"}
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  {isRtl
                    ? "لا تُعرض معلومات تواصل المتطوّعين علنًا. تُشارك فقط مع منظّم النوبة بعد التأكيد."
                    : "Volunteer contact details are never shown publicly. They are shared with the shift organizer only after confirmation."}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Filters */}
        <section className="container mx-auto px-4 py-8 max-w-6xl">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <Select value={gov} onValueChange={setGov}>
              <SelectTrigger data-testid="shifts-gov-filter" aria-label={isRtl ? "تصفية حسب المحافظة" : "Filter by governorate"}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("shifts.all_governorates")}</SelectItem>
                {GOVERNORATES.map((g) => (
                  <SelectItem key={g.slug} value={g.value}>{govLabel(g.value, isRtl)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={skill} onValueChange={setSkill}>
              <SelectTrigger data-testid="shifts-skill-filter" aria-label={isRtl ? "تصفية حسب المهارة" : "Filter by skill"}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("shifts.all_skills")}</SelectItem>
                {SKILLS.map((s) => (
                  <SelectItem key={s} value={s}>{skillLabel(s)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label={t("shifts.filter_date_from")}
              data-testid="shifts-date-from"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label={t("shifts.filter_date_to")}
              data-testid="shifts-date-to"
            />
            <label className="inline-flex items-center gap-2 px-3 rounded-md border border-border bg-background cursor-pointer">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => setOpenOnly(e.target.checked)}
                className="h-4 w-4"
                data-testid="shifts-open-only"
              />
              <span className="text-sm">{t("shifts.filter_open_only")}</span>
            </label>
          </div>

          {/* Results */}
          <div className="mt-6">
            <DataState
              isLoading={loading}
              isError={!!error}
              onRetry={() => fetchList()}
              errorDescription={error ?? undefined}
              skeleton={
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-56 w-full rounded-xl" />
                  ))}
                </div>
              }
            >
            {data && data.entries.length === 0 && (
              (gov !== "all" || skill !== "all" || dateFrom || dateTo || !openOnly) ? (
                <div className="rounded-2xl border border-border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
                  {isRtl ? "لا تُوجَد وِردِيّات تُطابِق هَذِه التَصفية." : "No shifts match this filter."}
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-8 text-center space-y-3">
                  <Users className="h-8 w-8 mx-auto text-amber-600 dark:text-amber-400" />
                  <h3 className="text-lg font-semibold text-foreground">
                    {isRtl ? "تَجريبيّ — وِردِيّات التَطَوُّع قَيد الإِعداد" : "Pilot — volunteer shifts coming soon"}
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">
                    {isRtl
                      ? "نِظام التَطَوُّع جاهِز — التَسجيل والتَأكيد والمُتابَعة كُلّها تَعمَل. نَنتَظِر أَن تُنشِئ المُنَظَّمات المَيدانيّة وِردِيّاتها الأولى."
                      : "The volunteer system is ready — signup, confirmation, and tracking all work. We are waiting for field organizations to create their first shifts."}
                  </p>
                </div>
              )
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data?.entries.map((e) => {
                const title = lang === "ar" ? e.titleAr || e.titleEn : e.titleEn || e.titleAr;
                const desc = lang === "ar" ? e.descriptionAr || e.descriptionEn : e.descriptionEn || e.descriptionAr;
                const filled = e.confirmedCount;
                const pct = e.capacity > 0 ? Math.min(100, Math.round((filled / e.capacity) * 100)) : 0;
                const isOpen = e.status === "open";
                return (
                  <Card key={e.id} className="h-full hover:border-primary/50 transition-colors">
                    <CardContent className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs text-muted-foreground truncate">{e.orgName}</div>
                          <div className="font-semibold text-foreground line-clamp-2">{title || "—"}</div>
                        </div>
                        <Badge variant="outline" className={`shrink-0 ${STATUS_TONE[e.status] ?? ""}`}>
                          {statusLabel(e.status)}
                        </Badge>
                      </div>

                      <div className="text-xs text-muted-foreground space-y-1">
                        <div className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5" />
                          {e.locationName ? `${e.locationName} · ` : ""}
                          {govLabel(e.governorate, isRtl)}{e.area ? ` · ${e.area}` : ""}
                        </div>
                        <div className="inline-flex items-center gap-1.5">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {formatTimeWindow(e.startTime, e.endTime, lang)}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <span className="text-[11px] px-2 py-0.5 rounded-full border border-primary/30 text-primary bg-primary/5">
                          {relativeChip(e.startTime, e.endTime, t, lang)}
                        </span>
                        {(e.skillsRequired ?? []).map((s) => (
                          <span key={s} className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                            {skillLabel(s)}
                          </span>
                        ))}
                      </div>

                      {desc && (
                        <p className="text-sm text-muted-foreground line-clamp-3">{desc}</p>
                      )}

                      <div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1">
                          <span>{t("shifts.capacity", { filled, total: e.capacity })}</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all"
                            style={{ width: `${pct}%` }}
                            aria-hidden
                          />
                        </div>
                      </div>

                      {isOpen ? (
                        <Dialog
                          open={signupShift?.id === e.id}
                          onOpenChange={(o) => {
                            if (o) { setSignupShift(e); resetSignup(); }
                            else { setSignupShift(null); resetSignup(); }
                          }}
                        >
                          <DialogTrigger asChild>
                            <Button size="sm" className="w-full mt-1" data-testid={`shifts-signup-btn-${e.id}`}>
                              {t("shifts.cta_signup")}
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="max-w-md">
                            {signupSuccess ? (
                              <div className="text-center py-4 space-y-3">
                                <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
                                <h3 className="text-lg font-semibold">{t("shifts.signup_success_title")}</h3>
                                <p className="text-sm text-muted-foreground">{t("shifts.signup_success_desc")}</p>
                                <Button
                                  onClick={() => { setSignupShift(null); resetSignup(); }}
                                  className="mt-2"
                                >
                                  {isRtl ? "إغلاق" : "Close"}
                                </Button>
                              </div>
                            ) : (
                              <>
                                <DialogHeader>
                                  <DialogTitle>{t("shifts.signup_dialog_title")}</DialogTitle>
                                  <DialogDescription>{t("shifts.signup_dialog_desc")}</DialogDescription>
                                </DialogHeader>
                                <div className="space-y-3">
                                  <div className="space-y-1.5">
                                    <Label>{t("shifts.signup_name")}</Label>
                                    <Input value={sName} onChange={(ev) => setSName(ev.target.value)} aria-label={t("shifts.signup_name")} />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label>{t("shifts.signup_contact")}</Label>
                                    <Input value={sContact} onChange={(ev) => setSContact(ev.target.value)} dir="ltr" aria-label={t("shifts.signup_contact")} />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label>{t("shifts.signup_skill_note")}</Label>
                                    <Textarea
                                      value={sNote}
                                      onChange={(ev) => setSNote(ev.target.value)}
                                      rows={3}
                                      aria-label={t("shifts.signup_skill_note")}
                                    />
                                  </div>
                                </div>
                                <DialogFooter>
                                  <Button
                                    onClick={() => void submitSignup()}
                                    disabled={signingUp || !sName.trim() || sContact.trim().length < 3}
                                    data-testid={`shifts-submit-signup-${e.id}`}
                                  >
                                    {signingUp && <Loader2 className="h-4 w-4 animate-spin me-2" />}
                                    {t("shifts.signup_submit")}
                                  </Button>
                                </DialogFooter>
                              </>
                            )}
                          </DialogContent>
                        </Dialog>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
            </DataState>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
