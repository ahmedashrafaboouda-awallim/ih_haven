import React, { useState } from "react";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreatePartnership } from "@workspace/api-client-react";
import HonestyBadge from "@/components/HonestyBadge";

const PARTNER_TYPES = [
  { value: "ngo", key: "responder.ngo" },
  { value: "volunteer", key: "responder.volunteer" },
  { value: "clinic", key: "responder.clinic" },
  { value: "food_provider", key: "responder.food_provider" },
  { value: "shelter_provider", key: "responder.shelter_provider" },
  { value: "donor", key: "responder.donor" },
  { value: "other", key: "responder.other" },
];

type ApiError = { data?: { message?: string } };

export default function Partner() {
  const { t, isRtl } = useLanguage();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", email: "", type: "", message: "" });
  const mut = useCreatePartnership();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.type) {
      setError(isRtl ? "يرجى اختيار نوع الشريك." : "Please select a partner type.");
      return;
    }
    mut.mutate(
      { data: { name: form.name, email: form.email, partnerType: form.type, message: form.message || undefined } },
      {
        onSuccess: () => setSent(true),
        onError: (err: unknown) => {
          const apiErr = err as ApiError;
          setError(apiErr?.data?.message ?? (isRtl ? "تعذّر إرسال الطلب." : "Could not submit request."));
        },
      },
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <div id="main-content" tabIndex={-1} className="outline-none" />

      <section className="py-20 px-4 text-center bg-primary/5 border-b">
        <div className="container mx-auto max-w-3xl">
          <h1 className="text-display-2 text-balance text-foreground mb-4 inline-flex items-center justify-center gap-3 flex-wrap">
            <span>{t("partner.title")}</span>
            <HonestyBadge
              status="partial"
              label={{ ar: "نَستَقبِل الطَلَبات", en: "Accepting requests" }}
              size="sm"
            />
          </h1>
          <p className="text-lg text-muted-foreground max-w-xl mx-auto">{t("partner.subtitle")}</p>
          <p className="mt-3 text-sm text-muted-foreground/90 max-w-xl mx-auto">
            {isRtl
              ? "لا نَعرِض أَيّ شَريك تَجريبيّ — كُلّ جِهة تَظهَر في النِظام تَمَّ التَحَقُّق مِنها يَدَويًّا."
              : "We do not list any sample partners — every organization that appears in the system has been manually verified."}
          </p>
        </div>
      </section>

      <div className="py-16 px-4">
        <div className="container mx-auto max-w-5xl">
          <div className="grid md:grid-cols-2 gap-12">
            <div>
              <h2 className="text-display-3 text-balance text-foreground mb-6">{t("partner.types.title")}</h2>
              <div className="space-y-4">
                {[
                  { icon: "🏢", type: t("responder.ngo"), desc: isRtl ? "منظمات غير حكومية تعمل في مجال الإغاثة الإنسانية" : "NGOs working in humanitarian relief" },
                  { icon: "🏥", type: t("responder.clinic"), desc: isRtl ? "عيادات طبية ومستشفيات ميدانية" : "Medical clinics and field hospitals" },
                  { icon: "🍲", type: t("responder.food_provider"), desc: isRtl ? "مطابخ مجتمعية ومورّدو الغذاء" : "Community kitchens and food suppliers" },
                  { icon: "🏠", type: t("responder.shelter_provider"), desc: isRtl ? "مورّدو المواد الإنشائية والخيام" : "Shelter material and tent suppliers" },
                  { icon: "🤝", type: t("responder.volunteer"), desc: isRtl ? "متطوعون أفراد على الأرض" : "Individual volunteers on the ground" },
                  { icon: "💰", type: t("responder.donor"), desc: isRtl ? "جهات مانحة تدعم التمويل" : "Funding bodies and donor organizations" },
                ].map(({ icon, type, desc }) => (
                  <div key={type} className="flex gap-4 p-4 rounded-xl bg-card border">
                    <div className="text-2xl flex-shrink-0">{icon}</div>
                    <div>
                      <div className="font-semibold text-foreground">{type}</div>
                      <div className="text-sm text-muted-foreground mt-0.5">{desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-display-3 text-balance text-foreground mb-6">{t("partner.form.title")}</h2>
              {sent ? (
                <div className="bg-primary/10 border border-primary/20 rounded-xl p-8 text-center">
                  <div className="text-4xl mb-4">✅</div>
                  <p className="font-semibold text-foreground">{t("partner.form.success")}</p>
                  <p className="text-sm text-muted-foreground mt-2">
                    {isRtl ? "سنتواصل معك خلال أيام العمل." : "We will reach out within business days."}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="bg-card border rounded-xl p-6 space-y-5 shadow-sm">
                  {error && (
                    <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md border border-destructive/20" role="alert">
                      {error}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label>{t("partner.form.name")}</Label>
                    <Input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required aria-label={t("partner.form.name")} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t("partner.form.email")}</Label>
                    <Input type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} required dir="ltr" aria-label={t("partner.form.email")} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t("partner.form.type")}</Label>
                    <Select value={form.type} onValueChange={(v) => setForm((p) => ({ ...p, type: v }))}>
                      <SelectTrigger aria-label={t("partner.form.type")}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {PARTNER_TYPES.map(({ value, key }) => (
                          <SelectItem key={value} value={value}>{t(key)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t("partner.form.message")}</Label>
                    <Textarea value={form.message} onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))} rows={4} aria-label={t("partner.form.message")} />
                  </div>
                  <Button type="submit" className="w-full" disabled={mut.isPending}>
                    {mut.isPending ? "..." : t("partner.form.submit")}
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
