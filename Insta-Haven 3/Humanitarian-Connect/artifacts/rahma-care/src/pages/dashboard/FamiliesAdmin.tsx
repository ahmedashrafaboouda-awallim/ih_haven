import { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Heart,
  Loader2,
  CheckCircle2,
  XCircle,
  Pause,
  Play,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

interface Row {
  id: string;
  responderName: string;
  familyCodeAr: string;
  familyCodeEn: string;
  householdSize: number;
  childrenCount: number;
  governorate: string;
  storyAr: string;
  storyEn: string;
  urgentNeeds: string[];
  monthlyNeedUsd: number;
  targetSponsors: number;
  activeSponsorCount: number;
  pledgedAmountUsd: number;
  status: string;
  rejectionReason: string;
  verificationNotes: string;
  publishedAt: string | null;
  createdAt: string;
}

const TABS = ["pending_review", "active", "fulfilled", "paused", "closed"] as const;
const TAB_LABEL: Record<string, { ar: string; en: string }> = {
  pending_review: { ar: "بانتظار المراجعة", en: "Pending" },
  active: { ar: "نَشِطة", en: "Active" },
  fulfilled: { ar: "مكتملة", en: "Fulfilled" },
  paused: { ar: "موقوفة", en: "Paused" },
  closed: { ar: "مُغلَقة", en: "Closed" },
};

export default function FamiliesAdmin() {
  const { language } = useLanguage();
  const isAr = language === "ar";
  const [tab, setTab] = useState<string>("pending_review");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<Row | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const r = await fetch(
        `${API_BASE}/family-sponsorships/admin/queue?status=${tab}`,
        { credentials: "include" },
      );
      const j = await r.json();
      setRows(j.entries ?? []);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, [tab]);

  async function action(path: string, body?: Record<string, unknown>) {
    if (!active) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(
        `${API_BASE}/family-sponsorships/admin/${active.id}/${path}`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body ?? {}),
        },
      );
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError((j.message?.[isAr ? "ar" : "en"] as string) ?? j.error ?? "Failed");
        return;
      }
      setActive(null);
      setReason("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Heart className="h-6 w-6 text-rose-400" />
            {isAr ? "مراجعة عائلات الكَفالة" : "Sponsorship Family Review"}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {isAr
              ? "اعتمد العائلات قبل نشرها على اللوحة العامّة، أو أوقفها مؤقَّتًا."
              : "Approve families before they appear on the public board, or pause them."}
          </p>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex flex-wrap">
            {TABS.map((t) => (
              <TabsTrigger key={t} value={t}>
                {TAB_LABEL[t][isAr ? "ar" : "en"]}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={tab} className="mt-4">
            {loading ? (
              <div className="flex justify-center py-16">
                <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
              </div>
            ) : rows.length === 0 ? (
              <Card className="p-12 text-center text-slate-400">
                {isAr ? "لا يوجد." : "Nothing here."}
              </Card>
            ) : (
              <div className="grid gap-3">
                {rows.map((r) => (
                  <Card
                    key={r.id}
                    className="p-4 cursor-pointer hover:border-rose-500/30"
                    onClick={() => setActive(r)}
                    data-testid={`row-admin-family-${r.id}`}
                  >
                    <div className="flex items-start justify-between flex-wrap gap-3">
                      <div>
                        <p className="font-semibold">
                          {isAr ? r.familyCodeAr : r.familyCodeEn}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          {r.responderName} · {r.householdSize} {isAr ? "أفراد" : "members"} ·{" "}
                          {r.governorate}
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="text-sm text-emerald-300 font-bold">
                          ${r.pledgedAmountUsd}/{isAr ? "شهر" : "mo"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {r.activeSponsorCount}/{r.targetSponsors} {isAr ? "كافل" : "sponsors"}
                        </p>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {active && (isAr ? active.familyCodeAr : active.familyCodeEn)}
            </DialogTitle>
            <DialogDescription>
              {active?.responderName} · {active?.governorate}
            </DialogDescription>
          </DialogHeader>
          {active && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <Box label={isAr ? "أفراد" : "Members"} v={active.householdSize} />
                <Box label={isAr ? "أطفال" : "Children"} v={active.childrenCount} />
                <Box label={isAr ? "حاجة شهريّة ($)" : "Monthly need ($)"} v={active.monthlyNeedUsd} />
              </div>
              <div>
                <p className="text-xs text-slate-400 mb-1">{isAr ? "القصّة" : "Story"}</p>
                <p className="text-sm bg-slate-800/40 p-3 rounded">
                  {isAr ? active.storyAr : active.storyEn}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {active.urgentNeeds.map((n) => (
                  <Badge key={n} className="bg-amber-500/15 text-amber-200 border-amber-500/30 border">
                    {n}
                  </Badge>
                ))}
              </div>
              {active.verificationNotes && (
                <div>
                  <p className="text-xs text-slate-400 mb-1">
                    {isAr ? "ملاحظات الشريك للتحقُّق" : "Partner verification notes"}
                  </p>
                  <p className="text-sm bg-slate-800/40 p-3 rounded">
                    {active.verificationNotes}
                  </p>
                </div>
              )}
              {active.status === "pending_review" && (
                <div>
                  <Textarea
                    placeholder={isAr ? "سبب الرفض (إن لزم)" : "Rejection reason (if rejecting)"}
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
              )}
              {error && <p className="text-sm text-rose-400">{error}</p>}
            </div>
          )}
          <DialogFooter className="gap-2 flex-wrap">
            {active?.status === "pending_review" && (
              <>
                <Button
                  onClick={() => action("approve")}
                  disabled={busy}
                  className="bg-emerald-500 hover:bg-emerald-400"
                  data-testid="btn-approve-family"
                >
                  {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                  <CheckCircle2 className="me-2 h-4 w-4" />
                  {isAr ? "اعتماد ونشر" : "Approve & publish"}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => action("reject", { reason })}
                  disabled={busy || reason.length < 3}
                >
                  <XCircle className="me-2 h-4 w-4" />
                  {isAr ? "رفض" : "Reject"}
                </Button>
              </>
            )}
            {active?.status === "active" && (
              <Button variant="outline" onClick={() => action("pause")} disabled={busy}>
                <Pause className="me-2 h-4 w-4" />
                {isAr ? "إيقاف مؤقَّت" : "Pause"}
              </Button>
            )}
            {active?.status === "paused" && (
              <Button onClick={() => action("resume")} disabled={busy}>
                <Play className="me-2 h-4 w-4" />
                {isAr ? "استئناف" : "Resume"}
              </Button>
            )}
            <Button variant="ghost" onClick={() => setActive(null)}>
              {isAr ? "إغلاق" : "Close"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

function Box({ label, v }: { label: string; v: number }) {
  return (
    <div className="rounded bg-slate-800/40 p-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{v}</p>
    </div>
  );
}
