import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Bell,
  BellOff,
  CheckCircle2,
  Loader2,
  MapPin,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";
import {
  usePushSubscribe,
  type PushTopic,
} from "@/lib/usePushSubscribe";

const GOVERNORATES = [
  { value: "north_gaza", ar: "شمال غزة", en: "North Gaza" },
  { value: "gaza_city", ar: "مدينة غزة", en: "Gaza City" },
  { value: "central_gaza", ar: "الوسطى", en: "Central Gaza" },
  { value: "khan_yunis", ar: "خان يونس", en: "Khan Yunis" },
  { value: "rafah", ar: "رفح", en: "Rafah" },
];

const AREA_TOPICS: Array<{ id: PushTopic; ar: string; en: string }> = [
  { id: "convoy_in_area", ar: "قوافل الإغاثة", en: "Aid convoys" },
  { id: "shelter_open", ar: "افتتاح ملاجئ", en: "Shelter openings" },
  { id: "sitrep_critical", ar: "تنبيهات حرجة", en: "Critical sit-rep" },
];

export default function Notifications() {
  const { isRtl, t } = useLanguage();
  const { toast } = useToast();
  const push = usePushSubscribe();

  const [code, setCode] = useState("");
  const [submittingCode, setSubmittingCode] = useState(false);

  const [gov, setGov] = useState<string>("");
  const [topics, setTopics] = useState<PushTopic[]>(["convoy_in_area"]);
  const [submittingArea, setSubmittingArea] = useState(false);

  const onSubscribeCase = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      toast({
        title: isRtl ? "رمز التتبع مطلوب" : "Tracking code required",
        description: isRtl
          ? "أدخل رمز التتبع المستلم عند تقديم طلبك."
          : "Enter the tracking code you received when you submitted.",
        variant: "destructive",
      });
      return;
    }
    setSubmittingCode(true);
    const ok = await push.subscribe({
      trackingCode: trimmed,
      topics: ["case_status"],
    });
    setSubmittingCode(false);
    if (ok) {
      toast({
        title: isRtl ? t("push.toast_subscribed_title") : "Notifications enabled",
        description: isRtl
          ? "ستتلقى تنبيهًا عند تحديث حالتك."
          : "You will receive a push when your case status changes.",
      });
    } else if (push.permission === "denied") {
      toast({
        title: isRtl ? "الإذن مرفوض" : "Permission denied",
        description: isRtl
          ? "فعّل التنبيهات من إعدادات المتصفح ثم أعد المحاولة."
          : "Enable notifications from your browser settings and try again.",
        variant: "destructive",
      });
    } else {
      toast({
        title: isRtl ? "تعذّر الاشتراك" : "Subscription failed",
        description: push.error ?? "",
        variant: "destructive",
      });
    }
  };

  const onSubscribeArea = async (e: FormEvent) => {
    e.preventDefault();
    if (!gov) {
      toast({
        title: isRtl ? "اختر منطقة" : "Pick a governorate",
        variant: "destructive",
      });
      return;
    }
    if (topics.length === 0) {
      toast({
        title: isRtl ? "اختر موضوعًا واحدًا على الأقل" : "Pick at least one topic",
        variant: "destructive",
      });
      return;
    }
    setSubmittingArea(true);
    const ok = await push.subscribe({
      savedGovernorate: gov,
      topics,
    });
    setSubmittingArea(false);
    if (ok) {
      toast({
        title: isRtl ? "تم تفعيل تنبيهات منطقتك" : "Area alerts enabled",
        description: isRtl
          ? "ستصلك تنبيهات عند الأحداث المهمّة في منطقتك."
          : "You will receive alerts when important events happen in your area.",
      });
    } else if (push.permission === "denied") {
      toast({
        title: isRtl ? "الإذن مرفوض" : "Permission denied",
        variant: "destructive",
      });
    } else {
      toast({
        title: isRtl ? "تعذّر الاشتراك" : "Subscription failed",
        description: push.error ?? "",
        variant: "destructive",
      });
    }
  };

  const onUnsubscribe = async () => {
    const ok = await push.unsubscribe();
    if (ok) {
      toast({
        title: isRtl ? "تم إلغاء الاشتراك" : "Unsubscribed",
        description: isRtl
          ? "لن تتلقى تنبيهات بعد الآن."
          : "You will no longer receive push notifications.",
      });
    }
  };

  const toggleTopic = (id: PushTopic, checked: boolean) => {
    setTopics((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return Array.from(next);
    });
  };

  const permissionLabel = (() => {
    switch (push.permission) {
      case "granted":
        return { ar: "الإذن: مفعّل", en: "Permission: granted" };
      case "denied":
        return { ar: "الإذن: مرفوض", en: "Permission: denied" };
      case "unsupported":
        return { ar: "غير مدعوم في هذا المتصفح", en: "Not supported in this browser" };
      default:
        return { ar: "الإذن: لم يُطلب بعد", en: "Permission: not yet requested" };
    }
  })();

  const permTone =
    push.permission === "granted"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900"
      : push.permission === "denied"
        ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900"
        : push.permission === "unsupported"
          ? "bg-muted text-muted-foreground border-border"
          : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <section className="border-b bg-gradient-to-b from-primary/10 to-transparent">
          <div className="container mx-auto px-4 py-12 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary mb-3">
              <Bell className="h-3.5 w-3.5" aria-hidden />
              {isRtl ? "تنبيهات فوريّة" : "Real-time push"}
            </div>
            <h1 className="text-display-2 text-balance mb-3">
              {isRtl ? "تنبيهات فوريّة" : "Stay Notified"}
            </h1>
            <p className="text-muted-foreground leading-relaxed max-w-2xl">
              {isRtl
                ? "اشترك لتلقّي تنبيهات على متصفحك أو هاتفك عند تحديث حالة طلبك، أو دخول قافلة إغاثة لمنطقتك، أو افتتاح مأوى قريب. لا حاجة لتسجيل دخول. يمكنك إلغاء الاشتراك في أي وقت."
                : "Subscribe to receive browser/device push when your case status changes, when an aid convoy enters your governorate, or when a new shelter opens nearby. No login required. Unsubscribe anytime."}
            </p>
            <Link
              href="/inbox"
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline underline-offset-4"
              data-testid="notifications-to-inbox"
            >
              <Bell className="h-4 w-4" aria-hidden />
              {isRtl ? "تريد رؤية التحديثات السابقة؟ افتح صندوق التحديثات" : "Want to see past updates? Open your updates inbox"}
            </Link>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              <Badge variant="outline" className={`${permTone} border px-3 py-1 text-xs`}>
                {isRtl ? permissionLabel.ar : permissionLabel.en}
              </Badge>
              <Badge
                variant="outline"
                className={`border px-3 py-1 text-xs ${
                  push.subscribed
                    ? "bg-primary/10 text-primary border-primary/30"
                    : "bg-muted text-muted-foreground border-border"
                }`}
              >
                {push.subscribed
                  ? isRtl
                    ? "مُشترَك"
                    : "Subscribed"
                  : isRtl
                    ? "غير مُشترَك"
                    : "Not subscribed"}
              </Badge>
              {push.subscribed && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onUnsubscribe}
                  disabled={push.loading}
                  className="h-7 text-xs"
                  data-testid="button-unsubscribe"
                >
                  <BellOff className="h-3.5 w-3.5 me-1.5" aria-hidden />
                  {isRtl ? "إلغاء الاشتراك" : "Unsubscribe"}
                </Button>
              )}
            </div>
          </div>
        </section>

        {push.permission === "unsupported" && (
          <section className="container mx-auto px-4 py-6 max-w-3xl">
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 dark:bg-amber-950/20 dark:border-amber-900 p-4 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden />
              <p>
                {isRtl
                  ? "متصفحك الحالي لا يدعم التنبيهات الدفعية. جرّب Chrome أو Edge أو Safari على الهاتف، أو ابقَ على الصفحة لرؤية تحديثات الحالة."
                  : "Your current browser does not support web push. Try Chrome, Edge, or Safari on mobile, or keep this page open for live updates."}
              </p>
            </div>
          </section>
        )}

        <section className="container mx-auto px-4 py-6 max-w-3xl grid gap-6 md:grid-cols-2">
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" aria-hidden />
                <h2 className="text-lg font-semibold">
                  {isRtl ? "اشترك بتنبيهات حالتي" : "Alerts for my case"}
                </h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {isRtl
                  ? "أدخل رمز التتبع الذي استلمته عند تقديم الطلب لتلقّي تنبيهات فور تحديث الحالة."
                  : "Enter the tracking code you received when you submitted to receive push the moment the status changes."}
              </p>
              <form onSubmit={onSubscribeCase} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="push-code" className="text-xs">
                    {isRtl ? "رمز التتبع" : "Tracking code"}
                  </Label>
                  <Input
                    id="push-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="MED-XXXXXX"
                    dir="ltr"
                    autoCapitalize="characters"
                    className="font-mono uppercase"
                    data-testid="input-tracking-code"
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={submittingCode || push.permission === "unsupported"}
                  data-testid="button-subscribe-case"
                >
                  {submittingCode ? (
                    <>
                      <Loader2 className="h-4 w-4 me-2 animate-spin" aria-hidden />
                      {isRtl ? "جارٍ الاشتراك…" : "Subscribing…"}
                    </>
                  ) : (
                    <>
                      <Bell className="h-4 w-4 me-2" aria-hidden />
                      {isRtl ? "تفعيل التنبيهات" : "Enable case alerts"}
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-primary" aria-hidden />
                <h2 className="text-lg font-semibold">
                  {isRtl ? "اشترك بتنبيهات منطقتي" : "Alerts for my area"}
                </h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {isRtl
                  ? "اختر محافظتك واختَر نوع التنبيهات التي تهمّك."
                  : "Choose your governorate and pick the topics that matter to you."}
              </p>
              <form onSubmit={onSubscribeArea} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isRtl ? "المحافظة" : "Governorate"}
                  </Label>
                  <Select value={gov} onValueChange={setGov}>
                    <SelectTrigger data-testid="select-governorate">
                      <SelectValue
                        placeholder={isRtl ? "اختر محافظة" : "Pick a governorate"}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {GOVERNORATES.map((g) => (
                        <SelectItem key={g.value} value={g.value}>
                          {isRtl ? g.ar : g.en}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs">
                    {isRtl ? "المواضيع" : "Topics"}
                  </Label>
                  <div className="space-y-2">
                    {AREA_TOPICS.map((opt) => {
                      const checked = topics.includes(opt.id);
                      return (
                        <label
                          key={opt.id}
                          className="flex items-center gap-2.5 rounded-md border border-border bg-card px-3 py-2 text-sm cursor-pointer hover:bg-muted/40 transition-colors"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(v) => toggleTopic(opt.id, v === true)}
                            data-testid={`checkbox-topic-${opt.id}`}
                          />
                          <span>{isRtl ? opt.ar : opt.en}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={submittingArea || push.permission === "unsupported"}
                  data-testid="button-subscribe-area"
                >
                  {submittingArea ? (
                    <>
                      <Loader2 className="h-4 w-4 me-2 animate-spin" aria-hidden />
                      {isRtl ? "جارٍ الاشتراك…" : "Subscribing…"}
                    </>
                  ) : (
                    <>
                      <Bell className="h-4 w-4 me-2" aria-hidden />
                      {isRtl ? "تفعيل تنبيهات المنطقة" : "Enable area alerts"}
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </section>

        <section className="container mx-auto px-4 pb-12 max-w-3xl">
          <Card className="bg-muted/30 border-dashed">
            <CardContent className="p-5 text-sm text-muted-foreground leading-relaxed flex gap-3 items-start">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-primary mt-0.5" aria-hidden />
              <div>
                <p className="font-medium text-foreground mb-1">
                  {isRtl ? "خصوصيتك أوّلاً" : "Privacy first"}
                </p>
                <p>
                  {isRtl
                    ? "لا نطلب اسمك أو بريدك للتنبيهات. نحفظ فقط معرّف الاشتراك الخاص بمتصفحك ومحافظتك ومواضيعك. يمكنك إلغاء الاشتراك في أي وقت."
                    : "We never ask for your name or email for alerts. We only store your browser's push subscription ID, your selected governorate, and topics. You can unsubscribe at any time."}
                </p>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>
      <Footer />
    </div>
  );
}
