import { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Megaphone,
  CheckCircle2,
  XCircle,
  Loader2,
  Clock,
  MapPin,
  Users,
  Eye,
  ShieldCheck,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

const STATUSES = [
  "pending_review",
  "published",
  "rejected",
  "fulfilled",
  "withdrawn",
  "draft",
  "all",
] as const;

const STATUS_LABEL: Record<string, { ar: string; en: string; cls: string }> = {
  pending_review: {
    ar: "بانتظار المراجعة",
    en: "Pending review",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
  published: {
    ar: "منشورة",
    en: "Published",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  rejected: {
    ar: "مرفوضة",
    en: "Rejected",
    cls: "bg-red-50 text-red-700 border-red-200",
  },
  fulfilled: {
    ar: "مكتملة",
    en: "Fulfilled",
    cls: "bg-sky-50 text-sky-700 border-sky-200",
  },
  withdrawn: {
    ar: "مسحوبة",
    en: "Withdrawn",
    cls: "bg-stone-50 text-stone-600 border-stone-200",
  },
  draft: {
    ar: "مسوّدة",
    en: "Draft",
    cls: "bg-slate-50 text-slate-600 border-slate-200",
  },
  all: { ar: "الكلّ", en: "All", cls: "" },
};

const URGENCY_LABEL: Record<string, { ar: string; en: string; cls: string }> = {
  critical: { ar: "حرجة", en: "Critical", cls: "bg-red-100 text-red-800" },
  high: { ar: "عالية", en: "High", cls: "bg-amber-100 text-amber-800" },
  medium: { ar: "متوسّطة", en: "Medium", cls: "bg-sky-100 text-sky-800" },
  low: { ar: "منخفضة", en: "Low", cls: "bg-slate-100 text-slate-700" },
};

type AdminAppeal = {
  id: string;
  responderId: string;
  responderName: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  urgency: string;
  categories: string[];
  targetGovernorate: string;
  targetQuantity: string;
  deadline: string | null;
  contactPhone: string;
  contactEmail: string;
  contactNotes: string;
  status: string;
  publishedAt: string | null;
  rejectionReason: string;
  responseCount: number;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
};

export default function AppealsAdmin() {
  const { isRtl } = useLanguage();
  const [tab, setTab] = useState<string>("pending_review");
  const [entries, setEntries] = useState<AdminAppeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState<AdminAppeal | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/appeals/admin/queue?status=${tab}`, {
        credentials: "include",
      });
      if (r.ok) {
        const j = (await r.json()) as { entries: AdminAppeal[] };
        setEntries(j.entries);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [tab]);

  return (
    <DashboardLayout>
      <div dir={isRtl ? "rtl" : "ltr"} className="space-y-5">
        <header>
          <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-emerald-700" />
            {isRtl ? "مراجعة المناشدات" : "Appeals moderation"}
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            {isRtl
              ? "كلّ مناشدة يقدّمها شريكٌ موثَّق تظهر هنا للمراجعة. عند النشر تظهر فورًا على الجدار العامّ."
              : "Every appeal submitted by a verified partner appears here. Once you publish, it goes live on the public board immediately."}
          </p>
        </header>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex flex-wrap h-auto">
            {STATUSES.map((s) => (
              <TabsTrigger key={s} value={s} data-testid={`tab-${s}`}>
                {isRtl ? STATUS_LABEL[s].ar : STATUS_LABEL[s].en}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Card className="border-slate-200">
          {loading ? (
            <div className="p-10 grid place-items-center">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
            </div>
          ) : entries.length === 0 ? (
            <div className="p-10 text-center">
              <Megaphone className="h-10 w-10 mx-auto text-slate-300" />
              <p className="mt-3 text-sm text-slate-500">
                {isRtl
                  ? "لا توجد مناشدات في هذه الحالة."
                  : "No appeals in this state."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {entries.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setReviewing(a)}
                  className="w-full p-4 text-start hover:bg-slate-50 transition-colors"
                  data-testid={`admin-appeal-${a.id}`}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className={`${STATUS_LABEL[a.status]?.cls} text-[10px]`}>
                      {isRtl ? STATUS_LABEL[a.status]?.ar : STATUS_LABEL[a.status]?.en}
                    </Badge>
                    <Badge className={`${URGENCY_LABEL[a.urgency]?.cls} text-[10px]`}>
                      {isRtl ? URGENCY_LABEL[a.urgency]?.ar : URGENCY_LABEL[a.urgency]?.en}
                    </Badge>
                    {a.targetGovernorate && (
                      <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {a.targetGovernorate}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-sm font-medium text-slate-900 line-clamp-1">
                    {(isRtl ? a.titleAr || a.titleEn : a.titleEn || a.titleAr) || (isRtl ? "(بدون عنوان)" : "(no title)")}
                  </h3>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>{a.responderName}</span>
                    <span className="inline-flex items-center gap-3">
                      <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" />{a.viewCount}</span>
                      <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" />{a.responseCount}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{new Date(a.createdAt).toLocaleDateString(isRtl ? "ar-EG" : "en-US")}</span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      {reviewing && (
        <ReviewDialog
          appeal={reviewing}
          isRtl={isRtl}
          onClose={() => setReviewing(null)}
          onActioned={() => {
            setReviewing(null);
            load();
          }}
        />
      )}
    </DashboardLayout>
  );
}

function ReviewDialog({
  appeal,
  isRtl,
  onClose,
  onActioned,
}: {
  appeal: AdminAppeal;
  isRtl: boolean;
  onClose: () => void;
  onActioned: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const publish = async () => {
    setBusy("publish");
    setErr(null);
    try {
      const r = await fetch(`${API_BASE}/appeals/admin/${appeal.id}/publish`, {
        method: "POST",
        credentials: "include",
      });
      if (!r.ok) {
        const j = await r.json().catch(() => null);
        const msg = j?.message?.[isRtl ? "ar" : "en"] ?? (isRtl ? "تعذّر النشر." : "Could not publish.");
        setErr(msg);
      } else {
        onActioned();
      }
    } finally {
      setBusy(null);
    }
  };

  const reject = async () => {
    if (!reason.trim()) {
      setErr(isRtl ? "أَدخل سبب الرفض." : "Enter a rejection reason.");
      return;
    }
    setBusy("reject");
    setErr(null);
    try {
      const r = await fetch(`${API_BASE}/appeals/admin/${appeal.id}/reject`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      if (!r.ok) {
        setErr(isRtl ? "تعذّر الرفض." : "Could not reject.");
      } else {
        onActioned();
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" dir={isRtl ? "rtl" : "ltr"}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 flex-wrap">
            <span>{(isRtl ? appeal.titleAr : appeal.titleEn) || appeal.titleEn || appeal.titleAr}</span>
            <Badge className={URGENCY_LABEL[appeal.urgency]?.cls}>
              {isRtl ? URGENCY_LABEL[appeal.urgency]?.ar : URGENCY_LABEL[appeal.urgency]?.en}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {appeal.responderName} · {new Date(appeal.createdAt).toLocaleString(isRtl ? "ar-EG" : "en-US")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {appeal.titleAr && (
            <section>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">العنوان (عربي)</div>
              <p className="mt-1 text-sm text-slate-900" dir="rtl">{appeal.titleAr}</p>
            </section>
          )}
          {appeal.titleEn && (
            <section>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">Title (English)</div>
              <p className="mt-1 text-sm text-slate-900">{appeal.titleEn}</p>
            </section>
          )}
          {appeal.bodyAr && (
            <section>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">الوصف (عربي)</div>
              <p className="mt-1 text-sm text-slate-700 whitespace-pre-wrap" dir="rtl">{appeal.bodyAr}</p>
            </section>
          )}
          {appeal.bodyEn && (
            <section>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">Description (English)</div>
              <p className="mt-1 text-sm text-slate-700 whitespace-pre-wrap">{appeal.bodyEn}</p>
            </section>
          )}

          <section className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">{isRtl ? "المحافظة" : "Governorate"}</div>
              <p className="mt-1 text-slate-700">{appeal.targetGovernorate || "—"}</p>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">{isRtl ? "الكميّة" : "Quantity"}</div>
              <p className="mt-1 text-slate-700">{appeal.targetQuantity || "—"}</p>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">{isRtl ? "الفئات" : "Categories"}</div>
              <p className="mt-1 text-slate-700">{appeal.categories.join(", ") || "—"}</p>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">{isRtl ? "المهلة" : "Deadline"}</div>
              <p className="mt-1 text-slate-700">{appeal.deadline ? new Date(appeal.deadline).toLocaleDateString(isRtl ? "ar-EG" : "en-US") : "—"}</p>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">{isRtl ? "هاتف الشريك" : "Partner phone"}</div>
              <p className="mt-1 text-slate-700">{appeal.contactPhone || "—"}</p>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">{isRtl ? "بريد الشريك" : "Partner email"}</div>
              <p className="mt-1 text-slate-700">{appeal.contactEmail || "—"}</p>
            </div>
          </section>

          {appeal.status === "pending_review" && (
            <section className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <label className="text-xs font-medium text-amber-900">
                {isRtl ? "سبب الرفض (إن قرّرت الرفض)" : "Rejection reason (if rejecting)"}
              </label>
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                className="mt-1 bg-white"
                placeholder={isRtl ? "اكتب سببًا واضحًا يُرسَل للشريك…" : "Write a clear reason that will be shared with the partner…"}
              />
            </section>
          )}

          {appeal.rejectionReason && (
            <section className="rounded-lg border border-red-200 bg-red-50 p-3">
              <div className="text-xs font-medium text-red-900">
                {isRtl ? "سبب الرفض السابق" : "Previous rejection reason"}
              </div>
              <p className="mt-1 text-sm text-red-800">{appeal.rejectionReason}</p>
            </section>
          )}

          {err && <p className="text-xs text-red-600">{err}</p>}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy !== null}>
            {isRtl ? "إغلاق" : "Close"}
          </Button>
          {appeal.status === "pending_review" && (
            <>
              <Button
                variant="outline"
                onClick={reject}
                disabled={busy !== null}
                className="border-red-300 text-red-700 hover:bg-red-50"
                data-testid="admin-appeal-reject"
              >
                {busy === "reject" ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4 me-1" />}
                {isRtl ? "رفض" : "Reject"}
              </Button>
              <Button
                onClick={publish}
                disabled={busy !== null}
                className="bg-emerald-700 hover:bg-emerald-800"
                data-testid="admin-appeal-publish"
              >
                {busy === "publish" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4 me-1" />}
                {isRtl ? "نشر" : "Publish"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
