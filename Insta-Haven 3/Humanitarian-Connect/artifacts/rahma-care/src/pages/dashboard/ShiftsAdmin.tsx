import { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Loader2,
  Users,
  XCircle,
  Lock,
  CheckCircle2,
  UserX,
  Eye,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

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
  status: string;
  confirmedCount: number;
};

type Signup = {
  id: string;
  shiftId: string;
  volunteerName: string;
  volunteerContact: string;
  volunteerSkillNote: string | null;
  status: string;
  createdAt: string;
};

const STATUS_TONE: Record<string, string> = {
  open: "bg-emerald-50 text-emerald-700 border-emerald-200",
  full: "bg-blue-50 text-blue-700 border-blue-200",
  closed: "bg-slate-100 text-slate-700 border-slate-200",
  cancelled: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function ShiftsAdmin() {
  const { language, isRtl, t } = useLanguage();
  const lang: "ar" | "en" = language === "ar" ? "ar" : "en";
  const { toast } = useToast();

  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const [pendingSignups, setPendingSignups] = useState<Array<Signup & { shift?: Shift }>>([]);
  const [pendingLoading, setPendingLoading] = useState(false);

  // signups dialog state
  const [signupsForShift, setSignupsForShift] = useState<Shift | null>(null);
  const [signupsList, setSignupsList] = useState<Signup[]>([]);
  const [signupsLoading, setSignupsLoading] = useState(false);

  const token = () => localStorage.getItem("rahma_token") ?? "";
  const authHeaders = (): Record<string, string> => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${token()}`,
  });

  const loadShifts = () => {
    setLoading(true);
    fetch(`${API_BASE}/volunteer-shifts?pageSize=100`)
      .then((r) => r.json())
      .then((j) => setShifts(j.entries ?? []))
      .catch(() => toast({ title: t("shifts.error_load"), variant: "destructive" }))
      .finally(() => setLoading(false));
  };

  const loadPending = async () => {
    setPendingLoading(true);
    try {
      const r = await fetch(`${API_BASE}/volunteer-shifts?pageSize=100`);
      const data = await r.json();
      const list: Shift[] = data.entries ?? [];
      const all: Array<Signup & { shift?: Shift }> = [];
      for (const sh of list) {
        try {
          const sr = await fetch(`${API_BASE}/volunteer-shifts/${sh.id}/signups`, {
            headers: authHeaders(),
          });
          if (!sr.ok) continue;
          const sj = (await sr.json()) as { entries: Signup[] };
          for (const s of sj.entries) {
            if (s.status === "pending") all.push({ ...s, shift: sh });
          }
        } catch {
          /* skip */
        }
      }
      all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      setPendingSignups(all);
    } finally {
      setPendingLoading(false);
    }
  };

  useEffect(() => {
    loadShifts();
    void loadPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function patchShift(id: string, body: Record<string, unknown>) {
    setBusy(id);
    try {
      const r = await fetch(`${API_BASE}/volunteer-shifts/${id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error();
      toast({ title: isRtl ? "تم التحديث" : "Updated" });
      loadShifts();
    } catch {
      toast({ title: t("shifts.error_save"), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  }

  async function patchSignup(shiftId: string, signupId: string, status: string) {
    setBusy(signupId);
    try {
      const r = await fetch(
        `${API_BASE}/volunteer-shifts/${shiftId}/signups/${signupId}`,
        {
          method: "PATCH",
          headers: authHeaders(),
          body: JSON.stringify({ status }),
        },
      );
      if (!r.ok) throw new Error();
      toast({ title: isRtl ? "تم التحديث" : "Updated" });
      void loadPending();
      if (signupsForShift?.id === shiftId) void openSignups(signupsForShift);
    } catch {
      toast({ title: t("shifts.error_save"), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  }

  async function openSignups(sh: Shift) {
    setSignupsForShift(sh);
    setSignupsLoading(true);
    setSignupsList([]);
    try {
      const r = await fetch(`${API_BASE}/volunteer-shifts/${sh.id}/signups`, {
        headers: authHeaders(),
      });
      if (!r.ok) throw new Error();
      const j = (await r.json()) as { entries: Signup[] };
      setSignupsList(j.entries ?? []);
    } catch {
      toast({ title: t("shifts.error_load"), variant: "destructive" });
    } finally {
      setSignupsLoading(false);
    }
  }

  function statusLabel(s: string) {
    return t(`shifts.status.${s}`) || s;
  }

  function signupStatusLabel(s: string) {
    return t(`shifts.signup_status.${s}`) || s;
  }

  function formatWhen(startIso: string, endIso: string) {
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
      return `${fmt.format(new Date(startIso))} → ${tfmt.format(new Date(endIso))}`;
    } catch {
      return `${startIso} → ${endIso}`;
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold flex items-center gap-2">
            <Users className="h-6 w-6 text-primary" />
            {t("shifts.admin.title")}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("shifts.admin.subtitle")}
          </p>
        </div>

        <Tabs defaultValue="open">
          <TabsList>
            <TabsTrigger value="open" data-testid="shifts-admin-tab-open">
              {t("shifts.admin.tab_open")}
            </TabsTrigger>
            <TabsTrigger value="pending" data-testid="shifts-admin-tab-pending">
              {t("shifts.admin.tab_pending")}
              {pendingSignups.length > 0 && (
                <Badge variant="secondary" className="ms-2">{pendingSignups.length}</Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="open" className="mt-4">
            <Card>
              <CardContent className="p-0">
                {loading ? (
                  <div className="p-10 flex items-center gap-3 justify-center text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    {t("shifts.loading")}
                  </div>
                ) : shifts.length === 0 ? (
                  <div className="p-10 text-center text-muted-foreground">
                    {t("shifts.no_results")}
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("shifts.admin.col_shift")}</TableHead>
                        <TableHead>{t("shifts.admin.col_when")}</TableHead>
                        <TableHead>{t("shifts.admin.col_capacity")}</TableHead>
                        <TableHead>{t("shifts.admin.col_status")}</TableHead>
                        <TableHead>{t("shifts.admin.col_actions")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shifts.map((s) => {
                        const title = lang === "ar" ? s.titleAr || s.titleEn : s.titleEn || s.titleAr;
                        return (
                          <TableRow key={s.id}>
                            <TableCell>
                              <div className="font-medium">{s.orgName}</div>
                              <div className="text-xs text-muted-foreground">{title || "—"}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {s.locationName}{s.area ? ` · ${s.area}` : ""}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              {formatWhen(s.startTime, s.endTime)}
                            </TableCell>
                            <TableCell className="text-sm">
                              {s.confirmedCount}/{s.capacity}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className={STATUS_TONE[s.status] ?? ""}>
                                {statusLabel(s.status)}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void openSignups(s)}
                                  data-testid={`shifts-view-signups-${s.id}`}
                                >
                                  <Eye className="h-4 w-4 me-1" />
                                  {t("shifts.admin.action_view")}
                                </Button>
                                {s.status === "open" && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={busy === s.id}
                                      onClick={() => void patchShift(s.id, { status: "closed" })}
                                    >
                                      <Lock className="h-4 w-4 me-1" />
                                      {t("shifts.admin.action_close")}
                                    </Button>
                                    <AlertDialog>
                                      <AlertDialogTrigger asChild>
                                        <Button size="sm" variant="ghost" className="text-destructive">
                                          <XCircle className="h-4 w-4 me-1" />
                                          {t("shifts.admin.action_cancel")}
                                        </Button>
                                      </AlertDialogTrigger>
                                      <AlertDialogContent>
                                        <AlertDialogHeader>
                                          <AlertDialogTitle>
                                            {isRtl ? "إلغاء النوبة؟" : "Cancel this shift?"}
                                          </AlertDialogTitle>
                                          <AlertDialogDescription>
                                            {isRtl
                                              ? "سيتم إخطار التسجيلات بأن النوبة ملغاة."
                                              : "Signups will be marked that this shift is cancelled."}
                                          </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                          <AlertDialogCancel>{isRtl ? "تراجع" : "Back"}</AlertDialogCancel>
                                          <AlertDialogAction onClick={() => void patchShift(s.id, { status: "cancelled" })}>
                                            {t("shifts.admin.action_cancel")}
                                          </AlertDialogAction>
                                        </AlertDialogFooter>
                                      </AlertDialogContent>
                                    </AlertDialog>
                                  </>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="pending" className="mt-4">
            <Card>
              <CardContent className="p-0">
                {pendingLoading ? (
                  <div className="p-10 flex items-center gap-3 justify-center text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    {t("shifts.loading")}
                  </div>
                ) : pendingSignups.length === 0 ? (
                  <div className="p-10 text-center text-muted-foreground">
                    {t("shifts.admin.no_pending")}
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("shifts.admin.col_shift")}</TableHead>
                        <TableHead>{isRtl ? "المتطوّع" : "Volunteer"}</TableHead>
                        <TableHead>{isRtl ? "الاتصال" : "Contact"}</TableHead>
                        <TableHead>{isRtl ? "ملاحظة" : "Note"}</TableHead>
                        <TableHead>{t("shifts.admin.col_actions")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingSignups.map((s) => {
                        const title = lang === "ar"
                          ? s.shift?.titleAr || s.shift?.titleEn
                          : s.shift?.titleEn || s.shift?.titleAr;
                        return (
                          <TableRow key={s.id}>
                            <TableCell>
                              <div className="font-medium">{s.shift?.orgName ?? "—"}</div>
                              <div className="text-xs text-muted-foreground">{title || "—"}</div>
                            </TableCell>
                            <TableCell className="text-sm">{s.volunteerName}</TableCell>
                            <TableCell className="text-xs" dir="ltr">{s.volunteerContact}</TableCell>
                            <TableCell className="text-xs text-muted-foreground max-w-[16rem] truncate">
                              {s.volunteerSkillNote ?? "—"}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  size="sm"
                                  disabled={busy === s.id}
                                  onClick={() => void patchSignup(s.shiftId, s.id, "confirmed")}
                                  data-testid={`shifts-confirm-${s.id}`}
                                >
                                  <CheckCircle2 className="h-4 w-4 me-1" />
                                  {t("shifts.admin.confirm_signup")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busy === s.id}
                                  onClick={() => void patchSignup(s.shiftId, s.id, "no_show")}
                                >
                                  <UserX className="h-4 w-4 me-1" />
                                  {t("shifts.admin.no_show_signup")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive"
                                  disabled={busy === s.id}
                                  onClick={() => void patchSignup(s.shiftId, s.id, "cancelled")}
                                >
                                  <XCircle className="h-4 w-4 me-1" />
                                  {t("shifts.admin.cancel_signup")}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <Dialog
          open={!!signupsForShift}
          onOpenChange={(o) => { if (!o) { setSignupsForShift(null); setSignupsList([]); } }}
        >
          <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {t("shifts.admin.signups_for")}: {signupsForShift?.orgName}
              </DialogTitle>
              <DialogDescription>
                {signupsForShift
                  ? formatWhen(signupsForShift.startTime, signupsForShift.endTime)
                  : ""}
              </DialogDescription>
            </DialogHeader>
            {signupsLoading ? (
              <div className="p-6 flex items-center gap-3 justify-center text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                {t("shifts.loading")}
              </div>
            ) : signupsList.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground text-sm">
                {isRtl ? "لا تسجيلات بعد." : "No signups yet."}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{isRtl ? "المتطوّع" : "Volunteer"}</TableHead>
                    <TableHead>{isRtl ? "الاتصال" : "Contact"}</TableHead>
                    <TableHead>{isRtl ? "الحالة" : "Status"}</TableHead>
                    <TableHead>{t("shifts.admin.col_actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {signupsList.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="text-sm">{s.volunteerName}</TableCell>
                      <TableCell className="text-xs" dir="ltr">{s.volunteerContact}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{signupStatusLabel(s.status)}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1.5">
                          {s.status !== "confirmed" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === s.id}
                              onClick={() => void patchSignup(s.shiftId, s.id, "confirmed")}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 me-1" />
                              {t("shifts.admin.confirm_signup")}
                            </Button>
                          )}
                          {s.status !== "no_show" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === s.id}
                              onClick={() => void patchSignup(s.shiftId, s.id, "no_show")}
                            >
                              <UserX className="h-3.5 w-3.5 me-1" />
                              {t("shifts.admin.no_show_signup")}
                            </Button>
                          )}
                          {s.status !== "cancelled" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              disabled={busy === s.id}
                              onClick={() => void patchSignup(s.shiftId, s.id, "cancelled")}
                            >
                              <XCircle className="h-3.5 w-3.5 me-1" />
                              {t("shifts.admin.cancel_signup")}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
