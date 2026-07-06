import { useEffect, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Send,
  Quote,
  MapPin,
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  Star,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Mood = "hope" | "grief" | "urgency" | "gratitude" | "prayer";
type Governorate =
  | "north_gaza"
  | "gaza_city"
  | "deir_al_balah"
  | "khan_younis"
  | "rafah";
type Status = "pending" | "approved" | "rejected";

interface MyVoice {
  id: string;
  governorate: Governorate;
  mood: Mood;
  language: "ar" | "en" | "both";
  bodyAr: string;
  bodyEn: string;
  status: Status;
  rejectionReason: string;
  viewCount: number;
  featured: boolean;
  createdAt: string;
  moderatedAt: string | null;
}

const MOODS: Mood[] = ["hope", "grief", "urgency", "gratitude", "prayer"];
const GOVS: Governorate[] = [
  "north_gaza",
  "gaza_city",
  "deir_al_balah",
  "khan_younis",
  "rafah",
];

const MOOD_LABEL_AR: Record<Mood, string> = {
  hope: "أَمَل",
  grief: "حُزن",
  urgency: "نِداء عاجِل",
  gratitude: "اِمتِنان",
  prayer: "دُعاء",
};
const MOOD_LABEL_EN: Record<Mood, string> = {
  hope: "Hope",
  grief: "Grief",
  urgency: "Urgent",
  gratitude: "Gratitude",
  prayer: "Prayer",
};
const GOV_LABEL_AR: Record<Governorate, string> = {
  north_gaza: "شَمال غَزّة",
  gaza_city: "مَدينة غَزّة",
  deir_al_balah: "دير البَلَح",
  khan_younis: "خانيونس",
  rafah: "رَفَح",
};
const GOV_LABEL_EN: Record<Governorate, string> = {
  north_gaza: "North Gaza",
  gaza_city: "Gaza City",
  deir_al_balah: "Deir al-Balah",
  khan_younis: "Khan Younis",
  rafah: "Rafah",
};

const DAILY_LIMIT = 5;

export default function MyVoices() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [items, setItems] = useState<MyVoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [governorate, setGovernorate] = useState<Governorate>("gaza_city");
  const [mood, setMood] = useState<Mood>("hope");
  const [language, setLanguage] = useState<"ar" | "en" | "both">("ar");
  const [bodyAr, setBodyAr] = useState("");
  const [bodyEn, setBodyEn] = useState("");

  const token = () => localStorage.getItem("rahma_token");

  const fetchAll = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/voices/me`, {
        headers: { Authorization: `Bearer ${token()}` },
      });
      const j = await r.json();
      if (j?.ok) setItems(j.items);
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const todayCount = items.filter((v) => {
    const d = new Date(v.createdAt);
    return d.toDateString() === new Date().toDateString();
  }).length;
  const remainingToday = Math.max(0, DAILY_LIMIT - todayCount);

  const submit = async () => {
    const ar = bodyAr.trim();
    const en = bodyEn.trim();
    if (language === "ar" && ar.length < 10) {
      toast({
        variant: "destructive",
        title: isRtl ? "النَصّ العَرَبيّ قَصير جدًّا" : "Arabic text too short",
      });
      return;
    }
    if (language === "en" && en.length < 10) {
      toast({
        variant: "destructive",
        title: isRtl ? "النَصّ الإنجليزيّ قَصير جدًّا" : "English text too short",
      });
      return;
    }
    if (language === "both" && (ar.length < 10 || en.length < 10)) {
      toast({
        variant: "destructive",
        title: isRtl ? "اِملأ كِلتا اللُغَتَين" : "Fill both languages",
      });
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${API_BASE}/voices/me`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ governorate, mood, language, bodyAr: ar, bodyEn: en }),
      });
      const j = await r.json();
      if (!r.ok || !j?.ok) {
        toast({
          variant: "destructive",
          title: isRtl ? (j?.error_ar ?? "فَشَل الإرسال") : (j?.error ?? "Submit failed"),
        });
      } else {
        toast({
          title: isRtl ? "تَمّ الإرسال — قَيد المُراجَعة" : "Submitted — pending review",
        });
        setBodyAr("");
        setBodyEn("");
        fetchAll();
      }
    } catch {
      toast({
        variant: "destructive",
        title: isRtl ? "خَطأ في الشَبَكة" : "Network error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (s: Status) => {
    const cfg: Record<Status, { ar: string; en: string; cls: string; Icon: typeof Clock }> = {
      pending: {
        ar: "قَيد المُراجَعة",
        en: "Pending",
        cls: "bg-amber-100 text-amber-900 border-amber-300",
        Icon: Clock,
      },
      approved: {
        ar: "مَنشور",
        en: "Published",
        cls: "bg-emerald-100 text-emerald-900 border-emerald-300",
        Icon: CheckCircle2,
      },
      rejected: {
        ar: "مَرفوض",
        en: "Rejected",
        cls: "bg-rose-100 text-rose-900 border-rose-300",
        Icon: XCircle,
      },
    };
    const c = cfg[s];
    const I = c.Icon;
    return (
      <Badge className={c.cls}>
        <I className="h-3 w-3 me-1" />
        {isRtl ? c.ar : c.en}
      </Badge>
    );
  };

  return (
    <DashboardLayout>
      <div className="space-y-6" dir={isRtl ? "rtl" : "ltr"}>
        <header>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Quote className="h-6 w-6 text-emerald-700" />
            {isRtl ? "شَهاداتي مِن غَزّة" : "My Voices from Gaza"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isRtl
              ? "اِكتُب شَهادة قَصيرة (٢٠–٤٠٠ حَرف). يُمكنك إرسال حَتّى ٥ شَهادات يَوميًّا. تَظهَر بَعد المُراجَعة."
              : "Write a short testimony (20–400 chars). Up to 5 per day. Goes live after moderation."}
          </p>
        </header>

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-semibold">
              {isRtl ? "صَوت جَديد" : "New voice"}
            </h2>
            <Badge variant={remainingToday > 0 ? "secondary" : "destructive"}>
              {isRtl
                ? `مُتَبَقٍّ اليَوم: ${remainingToday}/${DAILY_LIMIT}`
                : `Remaining today: ${remainingToday}/${DAILY_LIMIT}`}
            </Badge>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">{isRtl ? "المُحافَظة" : "Governorate"}</Label>
              <Select value={governorate} onValueChange={(v) => setGovernorate(v as Governorate)}>
                <SelectTrigger data-testid="my-voice-governorate" aria-label={isRtl ? "المُحافَظة" : "Governorate"}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GOVS.map((g) => (
                    <SelectItem key={g} value={g}>
                      <MapPin className="inline h-3 w-3 me-1" />
                      {isRtl ? GOV_LABEL_AR[g] : GOV_LABEL_EN[g]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">{isRtl ? "الإحساس" : "Feeling"}</Label>
              <Select value={mood} onValueChange={(v) => setMood(v as Mood)}>
                <SelectTrigger data-testid="my-voice-mood" aria-label={isRtl ? "الإحساس" : "Feeling"}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MOODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {isRtl ? MOOD_LABEL_AR[m] : MOOD_LABEL_EN[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">{isRtl ? "اللُغَة" : "Language"}</Label>
              <Select value={language} onValueChange={(v) => setLanguage(v as "ar" | "en" | "both")}>
                <SelectTrigger data-testid="my-voice-language" aria-label={isRtl ? "اللُغَة" : "Language"}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ar">{isRtl ? "عَرَبي" : "Arabic"}</SelectItem>
                  <SelectItem value="en">{isRtl ? "إنجليزي" : "English"}</SelectItem>
                  <SelectItem value="both">{isRtl ? "كِلاهُما" : "Both"}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {(language === "ar" || language === "both") && (
            <div>
              <Label className="text-xs">
                {isRtl ? "النَصّ العَرَبيّ" : "Arabic text"}{" "}
                <span className="text-muted-foreground">
                  ({bodyAr.length}/400)
                </span>
              </Label>
              <Textarea
                value={bodyAr}
                onChange={(e) => setBodyAr(e.target.value.slice(0, 400))}
                rows={4}
                dir="rtl"
                aria-label={isRtl ? "النَصّ العَرَبيّ" : "Arabic text"}
                placeholder={isRtl ? "اِكتُب شَهادَتَك..." : "Write your testimony..."}
                data-testid="my-voice-body-ar"
              />
            </div>
          )}

          {(language === "en" || language === "both") && (
            <div>
              <Label className="text-xs">
                {isRtl ? "النَصّ الإنجليزيّ" : "English text"}{" "}
                <span className="text-muted-foreground">
                  ({bodyEn.length}/400)
                </span>
              </Label>
              <Textarea
                value={bodyEn}
                onChange={(e) => setBodyEn(e.target.value.slice(0, 400))}
                rows={4}
                dir="ltr"
                aria-label={isRtl ? "النَصّ الإنجليزيّ" : "English text"}
                placeholder="Write your testimony..."
                data-testid="my-voice-body-en"
              />
            </div>
          )}

          <Button
            onClick={submit}
            disabled={submitting || remainingToday === 0}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700"
            data-testid="my-voice-submit"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {isRtl ? "إرسال لِلمُراجَعة" : "Submit for review"}
          </Button>
        </Card>

        <section>
          <h2 className="font-semibold mb-3">
            {isRtl ? "شَهاداتي السابِقة" : "My previous voices"}
          </h2>
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : items.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              {isRtl ? "لَم تَكتُب أَيّ شَهادة بَعد." : "You have not written any voice yet."}
            </Card>
          ) : (
            <div className="space-y-3">
              {items.map((v) => (
                <Card key={v.id} className="p-4" data-testid={`my-voice-${v.id}`}>
                  <div className="flex items-start justify-between gap-3 flex-wrap mb-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {statusBadge(v.status)}
                      {v.featured && (
                        <Badge className="bg-amber-100 text-amber-900 border-amber-300">
                          <Star className="h-3 w-3 me-1 fill-amber-600" />
                          {isRtl ? "مُمَيَّز" : "Featured"}
                        </Badge>
                      )}
                      <Badge variant="outline" className="text-[10px]">
                        <MapPin className="h-3 w-3 me-1" />
                        {isRtl ? GOV_LABEL_AR[v.governorate] : GOV_LABEL_EN[v.governorate]}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {isRtl ? MOOD_LABEL_AR[v.mood] : MOOD_LABEL_EN[v.mood]}
                      </Badge>
                      {v.viewCount > 0 && (
                        <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" />
                          {v.viewCount}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {new Date(v.createdAt).toLocaleString(isRtl ? "ar-EG" : "en-GB")}
                    </div>
                  </div>
                  {v.bodyAr && (
                    <div dir="rtl" className="text-sm whitespace-pre-wrap mb-1">
                      {v.bodyAr}
                    </div>
                  )}
                  {v.bodyEn && (
                    <div dir="ltr" className="text-sm whitespace-pre-wrap text-muted-foreground">
                      {v.bodyEn}
                    </div>
                  )}
                  {v.rejectionReason && (
                    <div className="mt-2 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 dark:text-rose-300 rounded px-3 py-2">
                      {isRtl ? "سَبَب الرَفض: " : "Rejection reason: "}{v.rejectionReason}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
