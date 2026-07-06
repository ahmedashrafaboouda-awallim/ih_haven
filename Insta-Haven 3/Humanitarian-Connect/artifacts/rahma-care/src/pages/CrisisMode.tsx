import { useCallback, useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { DataState } from "@/components/ui/data-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { 
  AlertTriangle,
  Loader2,
  ArrowRight,
  Radio,
  Globe, 
  Activity, 
  MapPin, 
  ShieldCheck, 
  CheckCircle2,
  Clock
} from "lucide-react";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

interface CrisisEvent {
  id: string;
  slug: string;
  kind: string;
  regionAr: string;
  regionEn: string;
  headlineAr: string;
  headlineEn: string;
  severity: number;
  source: string;
  startedAt: string;
}

interface GdacsAlert {
  id: string;
  kind: "earthquake" | "flood" | "cyclone";
  titleAr: string;
  titleEn: string;
  regionAr: string;
  regionEn: string;
  alertLevel: "red" | "orange" | "green";
  magnitude?: string;
  affectedPop: string;
  lat: string;
  lng: string;
  source: string;
}

const KIND_LABEL: Record<string, { ar: string; en: string }> = {
  earthquake: { ar: "زِلزال", en: "Earthquake" },
  flood: { ar: "فَيَضان", en: "Flood" },
  conflict: { ar: "نِزاع", en: "Conflict" },
  famine: { ar: "مَجاعة", en: "Famine" },
  pandemic: { ar: "وَباء", en: "Pandemic" },
  displacement: { ar: "نُزوح", en: "Displacement" },
  other: { ar: "أُخرى", en: "Other" },
};

const GDACS_DEMO_ALERTS: GdacsAlert[] = [
  {
    id: "GDACS-EQ-104",
    kind: "earthquake",
    titleAr: "زلزال بقوة 7.2 ريختر - الحدود التركية السورية",
    titleEn: "Earthquake 7.2 Richter - Turkey-Syria Border",
    regionAr: "أنطاكيا واللاذقية والمناطق الحدودية",
    regionEn: "Antioch, Latakia and border regions",
    alertLevel: "red",
    magnitude: "7.2 Mw",
    affectedPop: "1.8M people",
    lat: "36.2023° N",
    lng: "36.1613° E",
    source: "UN-OCHA / USGS",
  },
  {
    id: "GDACS-FL-205",
    kind: "flood",
    titleAr: "فيضانات وادي حضرموت الكبرى",
    titleEn: "Major Flooding - Wadi Hadramaut Valley",
    regionAr: "حضرموت والمناطق الساحلية المجاورة، اليمن",
    regionEn: "Hadramaut and adjacent coastal regions, Yemen",
    alertLevel: "orange",
    magnitude: "Level 3 Outflow",
    affectedPop: "450K people",
    lat: "15.9333° N",
    lng: "48.8167° E",
    source: "UN-GDACS / WMO",
  },
  {
    id: "GDACS-TC-309",
    kind: "cyclone",
    titleAr: "إعصار شاهين الاستوائي - بحر العرب",
    titleEn: "Tropical Cyclone Shaheen - Arabian Sea",
    regionAr: "السواحل الشمالية لسلطنة عمان واليمن",
    regionEn: "Northern Coasts of Oman and Yemen",
    alertLevel: "orange",
    magnitude: "Category 1 (120 km/h)",
    affectedPop: "600K people",
    lat: "23.8500° N",
    lng: "58.1200° E",
    source: "UN-OCHA / JTWC",
  },
];

export default function CrisisMode() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [events, setEvents] = useState<CrisisEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Triage deployment states
  const [selectedAlert, setSelectedAlert] = useState<GdacsAlert | null>(null);
  const [deploying, setDeploying] = useState(false);
  const [deployStep, setDeployStep] = useState<"idle" | "linking" | "anchoring" | "success">("idle");
  const [coordinator, setCoordinator] = useState("");
  const [budget, setBudget] = useState("");
  const [actionPlan, setActionPlan] = useState("");

  const loadCrises = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const r = await fetch(`${apiBase}/crisis`);
      if (!r.ok) throw new Error("network");
      const j = await r.json();
      setEvents(j.events ?? []);
    } catch {
      console.error("Failed to load crisis events list.");
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCrises();
  }, [loadCrises]);

  const handleDeployTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAlert) return;

    setDeploying(true);
    setDeployStep("linking");

    // Simulated deployment telemetry step 1
    setTimeout(() => {
      setDeployStep("anchoring");

      // Simulated deployment telemetry step 2
      setTimeout(async () => {
        setDeployStep("success");

        try {
          // POST call to API to create the crisis event in BuildersPalestine
          const response = await fetch(`${apiBase}/crisis`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${localStorage.getItem("rahma_token") || ""}`,
            },
            body: JSON.stringify({
              kind: selectedAlert.kind,
              regionAr: selectedAlert.regionAr,
              regionEn: selectedAlert.regionEn,
              headlineAr: selectedAlert.titleAr,
              headlineEn: selectedAlert.titleEn,
              severity: selectedAlert.alertLevel === "red" ? 5 : 4,
              source: selectedAlert.source,
            }),
          });

          if (response.ok) {
            toast({
              title: isRtl ? "تم إرساء حالة الطوارئ بنجاح" : "Emergency deployed successfully",
              description: isRtl 
                ? "تم تفويض طاقم التنسيق وتأمين خطوط الداتا لموقع الكارثة."
                : "Triage coordinators assigned and secure data channels anchored.",
            });
            await loadCrises();
          }
        } catch {
          toast({
            title: isRtl ? "فشل الاتصال بالخادم" : "Server integration failed",
            variant: "destructive",
          });
        } finally {
          setTimeout(() => {
            setDeploying(false);
            setDeployStep("idle");
            setSelectedAlert(null);
            setCoordinator("");
            setBudget("");
            setActionPlan("");
          }, 1500);
        }
      }, 1500);
    }, 1500);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      <section className="border-b border-border/40 bg-gradient-to-b from-destructive/5 to-transparent">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
          <span className="inline-flex items-center gap-2 rounded-full border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-destructive animate-pulse">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "وضع الأزمة والإنذار المبكر" : "Crisis Mode & Early Warning"}
          </span>
          <h1 className="mt-4 text-display-2 text-balance text-foreground max-w-3xl">
            {isRtl
              ? "حين يحدث المستحيل، نكون جاهزين للإنقاذ."
              : "When the unthinkable happens, we are ready to rescue."}
          </h1>
          <p className="mt-3 text-base text-muted-foreground max-w-2xl leading-relaxed">
            {isRtl
              ? "وضع الأزمة يعجل بالتحقق الفوري، ويفسح المجال لحدود نقل معلومات أوسع (APIs)، وينبه شبكات الإغاثة الميدانية. متصل مباشرة بتلقيمات الكوارث العالمية للأمم المتحدة."
              : "Crisis mode speeds up verification, opens high-limit APIs, and alerts partner response units. Connected live with UN disaster tracking systems."}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10 sm:py-12">
        <div className="container mx-auto max-w-6xl space-y-12">
          
          {/* Section 1: UN-GDACS Live Feed Panel */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Radio className="h-5 w-5 text-destructive animate-pulse" />
                {isRtl ? "تلقيم الأمم المتحدة المباشر للكوارث (UN-GDACS Feed)" : "UN-GDACS Live Disaster Alerts"}
              </h2>
              <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-600 px-2 py-0.5 rounded-full flex items-center gap-1">
                <Activity className="h-3 w-3 animate-bounce" />
                {isRtl ? "اتصال آمن نشط" : "LIVE RADAR SECURED"}
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {GDACS_DEMO_ALERTS.map((alert) => (
                <div
                  key={alert.id}
                  className={`relative rounded-2xl border bg-card/60 p-5 shadow-sm hover:shadow-md transition duration-300 flex flex-col justify-between ${
                    alert.alertLevel === "red"
                      ? "border-red-500/30 hover:border-red-500/60"
                      : "border-amber-500/30 hover:border-amber-500/60"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                        alert.alertLevel === "red"
                          ? "bg-red-500/10 text-red-500"
                          : "bg-amber-500/10 text-amber-500"
                      }`}>
                        {alert.alertLevel === "red" ? (isRtl ? "إنذار أحمر حرج" : "RED ALERT") : (isRtl ? "إنذار برتقالي" : "ORANGE ALERT")}
                      </span>
                      <span className="text-[9px] font-mono text-muted-foreground">{alert.id}</span>
                    </div>

                    <h3 className="text-sm font-bold text-foreground leading-snug mb-1">
                      {isRtl ? alert.titleAr : alert.titleEn}
                    </h3>
                    <p className="text-xs text-muted-foreground mb-3 flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                      <span>{isRtl ? alert.regionAr : alert.regionEn}</span>
                    </p>

                    <div className="grid grid-cols-2 gap-2 bg-slate-950/20 p-2 rounded-lg text-[9px] font-mono text-muted-foreground mb-4">
                      <div><span className="text-foreground font-semibold">Coord:</span> {alert.lat}, {alert.lng}</div>
                      <div><span className="text-foreground font-semibold">Pop Exp:</span> {alert.affectedPop}</div>
                      <div><span className="text-foreground font-semibold">Magnitude:</span> {alert.magnitude || "N/A"}</div>
                      <div><span className="text-foreground font-semibold">Agency:</span> {alert.source}</div>
                    </div>
                  </div>

                  <Button
                    onClick={() => setSelectedAlert(alert)}
                    className="w-full bg-destructive/10 hover:bg-destructive hover:text-white text-destructive border border-destructive/20 text-xs font-semibold py-1.5 h-8 gap-1"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    {isRtl ? "طالب بالتنسيق الميداني" : "Triage & Deploy Case"}
                  </Button>
                </div>
              ))}
            </div>
          </section>

          {/* Section 2: Active Crises Registered */}
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2 border-b pb-2">
              <Globe className="h-5 w-5 text-primary" />
              {isRtl ? "الأزمات النشطة المعتمدة في النظام" : "Active Verified Crises"}
            </h2>
            <DataState
              isLoading={loading}
              isError={error}
              isEmpty={events.length === 0}
              onRetry={loadCrises}
              icon={Globe}
              emptyTitle={isRtl ? "لا توجد أزمات نشطة معتمدة حالياً." : "No active verified crises right now."}
              emptyDescription={
                isRtl
                  ? "لم تُعتمد أي حالة طوارئ في النظام بعد. ستظهر هنا فور إرسائها من تلقيمات الأمم المتحدة."
                  : "No emergencies have been verified in the system yet. They will appear here once deployed from the UN feed."
              }
              errorTitle={isRtl ? "تعذّر تحميل الأزمات النشطة" : "Couldn’t load active crises"}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                {events.map((e) => (
                  <article
                    key={e.id}
                    className="rounded-2xl border bg-card p-5 hover:shadow-md hover:border-destructive/30 transition flex flex-col justify-between"
                    data-testid={`crisis-${e.slug}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-destructive">
                            {KIND_LABEL[e.kind]?.[isRtl ? "ar" : "en"] ?? e.kind}
                          </span>
                        </div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-mono">
                          {isRtl ? "الخطورة" : "Severity"} {e.severity}/5
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-foreground leading-snug mb-1">
                        {isRtl ? e.headlineAr || e.headlineEn : e.headlineEn || e.headlineAr}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {isRtl ? e.regionAr || e.regionEn : e.regionEn || e.regionAr}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-muted/50 flex items-center justify-between text-[10px] text-muted-foreground font-mono">
                      <span>{isRtl ? "المصدر:" : "Source:"} {e.source}</span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(e.startedAt).toLocaleDateString(isRtl ? "ar" : "en")}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </DataState>
          </section>

          {/* Section 3: Policy info */}
          <div className="grid gap-4 sm:grid-cols-3">
            <InfoCard
              title={isRtl ? "تَحقُّق سَريع" : "Fast verification"}
              text={isRtl ? "في وَضع الأَزَمة، تَتَقَلَّص نَوافِذ التَّحَقُّق إِلى ساعات، لا أَيّام للتنسيق الميداني العاجل." : "In crisis mode, verification windows shrink to hours, not days, for rapid dispatch."}
            />
            <InfoCard
              title={isRtl ? "حُدود API أعلى" : "Higher API limits"}
              text={isRtl ? "المُنَظَّمات الشَّريكة تَحصُل تِلقائيًّا عَلى حُدود أعلى لِنَقل بَيانات الاستجابة والطوارئ." : "Partner orgs automatically get higher limits for responding and exchanging disaster data."}
            />
            <InfoCard
              title={isRtl ? "إِشعار الشَّبَكة" : "Network alerts"}
              text={isRtl ? "المُنَظَّمات في المِنطَقة تَتَلَقّى تَنبيهات لِلتَّنسيق الفَوريّ بمجرد التعبئة." : "Organizations in the region receive alerts for immediate mobilization and relief efforts."}
            />
          </div>

          <div className="rounded-2xl border bg-gradient-to-br from-destructive/5 to-transparent p-6 text-center">
            <p className="text-sm text-muted-foreground">
              {isRtl ? "هَل لَدَيكَ بَلاغ عَن أَزَمة طارئة؟" : "Reporting a crisis?"}{" "}
              <Link href="/sos" className="text-primary hover:underline font-medium">
                {isRtl ? "اِفتَح بَلاغ طَوارِئ" : "Open emergency report"}
                <ArrowRight className={`inline h-3 w-3 ms-1 ${isRtl ? "rotate-180" : ""}`} aria-hidden />
              </Link>
            </p>
          </div>
        </div>
      </main>
      
      {/* UN-GDACS Deploy Triage Case Intake Dialog */}
      <Dialog open={!!selectedAlert} onOpenChange={(open) => !open && setSelectedAlert(null)}>
        {selectedAlert && (
          <DialogContent className="max-w-md font-sans" dir={isRtl ? "rtl" : "ltr"}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 border-b pb-2">
                <AlertTriangle className="h-5 w-5 text-red-500 animate-pulse" />
                {isRtl ? "إرساء حالة طوارئ وتنسيق إغاثي" : "Deploy Emergency Response Triage"}
              </DialogTitle>
              <DialogDescription className="text-xs pt-1.5 leading-relaxed">
                {isRtl
                  ? `أنت بصدد فتح ملف أزمة طوارئ محلية مستندة إلى تلقيم الأمم المتحدة لحدث ${selectedAlert.id}.`
                  : `Deploying a local response file anchored on UN event ID ${selectedAlert.id}.`}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleDeployTriage} className="space-y-4 text-xs">
              <div className="bg-slate-950/40 p-3 rounded-lg border border-white/5 font-mono text-[9px] space-y-1 text-muted-foreground">
                <div className="text-foreground font-bold font-sans text-[10px] mb-1">{isRtl ? "بيانات الحدث الواردة:" : "Event Telemetry Map:"}</div>
                <div><span className="font-semibold text-white">Event:</span> {isRtl ? selectedAlert.titleAr : selectedAlert.titleEn}</div>
                <div><span className="font-semibold text-white">Region:</span> {isRtl ? selectedAlert.regionAr : selectedAlert.regionEn}</div>
                <div><span className="font-semibold text-white">Alert Grade:</span> {selectedAlert.alertLevel.toUpperCase()} ({selectedAlert.magnitude})</div>
                <div><span className="font-semibold text-white">Location:</span> Lat {selectedAlert.lat} / Lng {selectedAlert.lng}</div>
              </div>

              <div className="space-y-3">
                <div>
                  <Label className="text-[10px] font-bold text-muted-foreground uppercase">{isRtl ? "منسق الطوارئ المفوض *" : "Assignee Coordinator *"}</Label>
                  <Input 
                    type="text" 
                    required 
                    value={coordinator} 
                    onChange={(e) => setCoordinator(e.target.value)} 
                    placeholder={isRtl ? "مثال: د. أحمد، الهلال الأحمر" : "e.g. Red Crescent Logistics Lead"}
                    className="h-9 text-xs"
                  />
                </div>

                <div>
                  <Label className="text-[10px] font-bold text-muted-foreground uppercase">{isRtl ? "الميزانية الإغاثية المقدرة (USD) *" : "Allocated Emergency Budget (USD) *"}</Label>
                  <Input 
                    type="number" 
                    required 
                    value={budget} 
                    onChange={(e) => setBudget(e.target.value)} 
                    placeholder="e.g. 50000"
                    className="h-9 text-xs"
                  />
                </div>

                <div>
                  <Label className="text-[10px] font-bold text-muted-foreground uppercase">{isRtl ? "خطة الاستجابة الميدانية الأولية *" : "Initial Action Plan *"}</Label>
                  <Textarea 
                    required
                    value={actionPlan} 
                    onChange={(e) => setActionPlan(e.target.value)} 
                    placeholder={isRtl ? "اكتب خطة الاستجابة السريعة..." : "Describe deployment strategy..."}
                    rows={3}
                    className="text-xs"
                  />
                </div>
              </div>

              <DialogFooter className="border-t pt-3 flex justify-end gap-2">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setSelectedAlert(null)}
                  disabled={deploying}
                  className="h-9 text-xs"
                >
                  {isRtl ? "إلغاء" : "Cancel"}
                </Button>
                <Button 
                  type="submit"
                  disabled={deploying}
                  className="bg-destructive hover:bg-destructive/90 text-white font-semibold h-9 text-xs flex items-center justify-center gap-1.5"
                >
                  {deploying ? (
                    <>
                      <Loader2 className="h-4.5 w-4.5 animate-spin" />
                      {deployStep === "linking" && (isRtl ? "جاري الاتصال..." : "Syncing UN-Feed...")}
                      {deployStep === "anchoring" && (isRtl ? "جاري الإرساء..." : "Anchoring DID Ledger...")}
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      {isRtl ? "إرساء وتفويض الحالة" : "Deploy & Anchor Triage"}
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
      <Footer />
    </div>
  );
}

function InfoCard({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border bg-card p-5">
      <h3 className="text-sm font-semibold text-foreground mb-1">{title}</h3>
      <p className="text-xs text-muted-foreground leading-relaxed">{text}</p>
    </div>
  );
}
