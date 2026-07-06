import React from "react";
import { useLanguage } from "@/lib/i18n";
import GazaMotif from "./GazaMotif";

const COPY = {
  en: {
    eyebrow: "Sovereign humanitarian identity · born in Gaza",
    title: "An identity that belongs to the person — and is recognized everywhere they go.",
    sub: "BuildersPalestine is being built as a sovereign humanitarian identity layer: rooted in Gaza's reality, designed to scale into a global humanitarian standard. The person stays in control. The institutions agree to recognize. No central database owns the human.",
    archiveLabel: "Recognition archive · v1",
    archiveCaption: "One identity at the center, recognized through consent-bound channels by trusted institutions.",
    principles: [
      {
        n: "01",
        t: "The person owns the identity",
        d: "A beneficiary's record is theirs. They grant — and revoke — recognition to each partner organization. No silent re-purposing.",
      },
      {
        n: "02",
        t: "Verified once, recognized many times",
        d: "Re-registration is a tax on the most vulnerable. BuildersPalestine verifies once, then federates trust across participating institutions.",
      },
      {
        n: "03",
        t: "Consent is a first-class data type",
        d: "Every partner access is bound to an explicit, scoped consent. Revocation is not a feature request — it's a built-in right.",
      },
      {
        n: "04",
        t: "Sovereignty over the data lifecycle",
        d: "Data lives where it should: close to the community it describes. We do not centralize what we do not need, and we do not sell what we hold.",
      },
      {
        n: "05",
        t: "Designed in Gaza, built for the world",
        d: "The constraints of Gaza — connectivity, language, literacy, safety — set the floor of the design. If it works here, it works in the next humanitarian theatre.",
      },
    ],
    proofTitle: "Grounded in code, not in a press release.",
    proofItems: [
      "8-role permission matrix enforced server-side and in the UI",
      "Append-only audit log surfaced to auditor + super admin roles",
      "12-hour DB-backed sessions, server-revocable on logout / reset / deactivation",
      "Scrypt password hashing · account lockout after 5 failed sign-ins",
      "OpenAPI contract drives both server validation and the typed client",
      "Consent-bound partner intake · no third-party trackers on this site",
    ],
    closing: "Born in Gaza. Designed to be recognized everywhere humanitarian aid travels.",
  },
  ar: {
    eyebrow: "هويّة إنسانيّة سياديّة · وُلدت في غزّة",
    title: "هويّة يملكها صاحبها — ويُعترَف بها أينما ذهب.",
    sub: "نبني بنّاؤو فلسطين طبقةَ هويّةٍ إنسانيّة سياديّة: متجذّرة في واقع غزّة، مُصمَّمة لتكبر إلى معيار إنسانيّ عالميّ. الإنسانُ يبقى في موقع التحكّم، والمؤسّسات تتّفق على الاعتراف، ولا قاعدة بياناتٍ مركزيّة تملك الإنسان.",
    archiveLabel: "أرشيف الاعتراف · الإصدار 1",
    archiveCaption: "هويّة واحدة في المركز، يُعترَف بها عبر قنوات مقيّدة بالموافقة من قِبَل مؤسّسات موثوقة.",
    principles: [
      {
        n: "01",
        t: "الإنسان يملك هويّته",
        d: "سجلّ المستفيد ملكُه. هو من يمنح — ومن يسحب — الاعتراف من كلّ شريك. لا إعادة استخدامٍ صامتة.",
      },
      {
        n: "02",
        t: "يُتحقَّق مرّةً واحدة، ويُعترَف به مرّاتٍ عديدة",
        d: "إعادة التسجيل ضريبةٌ على الأكثر هشاشةً. بنّاؤو فلسطين يتحقّق مرّةً واحدة، ثمّ يُوزِّع الثقة عبر المؤسّسات المشاركة.",
      },
      {
        n: "03",
        t: "الموافقة نوعٌ أساسيّ من البيانات",
        d: "كلُّ وصولٍ من شريكٍ مرتبطٌ بموافقةٍ صريحةٍ ومحدودة النطاق. والسحب ليس طلب ميزة — بل حقٌّ مُضمَّن.",
      },
      {
        n: "04",
        t: "السياديّة على دورة حياة البيانات",
        d: "البيانات تعيش حيث ينبغي: قريبةً من المجتمع الذي تصفه. لا نُمَركِز ما لا نحتاج، ولا نبيع ما نحفظ.",
      },
      {
        n: "05",
        t: "صُمِّم في غزّة، بُني للعالم",
        d: "قيود غزّة — الاتصال، اللغة، القراءة، الأمان — هي أرضيّة التصميم. إذا نَجَح هنا، يَنجح في المسرح الإنسانيّ التالي.",
      },
    ],
    proofTitle: "مُعزَّز بالشيفرة، لا ببيان صحفيّ.",
    proofItems: [
      "مصفوفة صلاحيّاتٍ بثمانية أدوار، مفروضة على الخادم وفي الواجهة",
      "سجلّ تدقيق غير قابل للتعديل، مرئيّ لأدوار المدقّق والمدير العام",
      "جلسات في قاعدة البيانات لاثنتي عشرة ساعة، قابلة للإبطال من الخادم",
      "تجزئة كلمات المرور بـ Scrypt · قفل الحساب بعد خمس محاولاتٍ فاشلة",
      "عقد OpenAPI يُغذّي تحقّق الخادم والعميل المعرَّف بأنواع",
      "استقبال الشركاء بالموافقة · دون أيّ مُتتبّعٍ خارجيّ على هذا الموقع",
    ],
    closing: "وُلدت في غزّة. مُصمَّمة لتُعترَف بها أينما تذهب المساعدة الإنسانيّة.",
  },
} as const;

export default function SovereignSection() {
  const { language, isRtl } = useLanguage();
  const t = COPY[language === "ar" ? "ar" : "en"];

  return (
    <section
      id="sovereign"
      className="relative overflow-hidden border-y border-border bg-card/40"
      aria-labelledby="sovereign-title"
    >
      <GazaMotif
        variant="background"
        className="absolute inset-0 w-full h-full text-primary pointer-events-none"
        ariaLabel={isRtl ? "خلفية فنّيّة مُستوحاة من ساحل غزّة" : "Art-directed motif inspired by Gaza's coastline"}
      />

      <div className="relative container mx-auto max-w-7xl px-5 lg:px-8 py-24 lg:py-32">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-background/70 backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            <span className="text-[11.5px] font-medium tracking-wide text-foreground">{t.eyebrow}</span>
          </div>
          <h2
            id="sovereign-title"
            className="font-display text-[clamp(2rem,4.6vw,3.6rem)] font-semibold leading-[1.08] tracking-tightest text-foreground mt-6 text-balance"
          >
            {t.title}
          </h2>
          <p className="mt-6 text-lg text-muted-foreground leading-relaxed max-w-2xl text-pretty">{t.sub}</p>
        </div>

        <div className="mt-14 grid gap-12 lg:grid-cols-12 lg:gap-16 items-start">
          <div className="lg:col-span-5 order-2 lg:order-1">
            <ol className="space-y-7">
              {t.principles.map((p) => (
                <li key={p.n} className="flex gap-5 group">
                  <span
                    className="shrink-0 font-mono text-[11px] tracking-[0.2em] text-primary/80 pt-1"
                    dir="ltr"
                  >
                    {p.n}
                  </span>
                  <div className="border-s border-border ps-5">
                    <h3 className="font-display text-lg font-semibold text-foreground leading-snug">{p.t}</h3>
                    <p className="mt-2 text-[14.5px] text-muted-foreground leading-relaxed text-pretty">{p.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="lg:col-span-7 order-1 lg:order-2">
            <figure className="relative rounded-2xl border border-border bg-background/80 backdrop-blur-sm shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/40">
                <span
                  className="font-mono text-[10.5px] tracking-[0.18em] text-muted-foreground uppercase"
                  dir="ltr"
                >
                  {t.archiveLabel}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary/60" />
                  <span className="h-1.5 w-1.5 rounded-full bg-primary/40" />
                  <span className="h-1.5 w-1.5 rounded-full bg-primary/20" />
                </span>
              </div>
              <div className="p-5 sm:p-7">
                <GazaMotif
                  variant="panel"
                  className="w-full h-auto text-primary"
                  ariaLabel={
                    isRtl
                      ? "هويّة موثّقة في المركز، مرتبطة بستّ مؤسّسات إنسانيّة عبر قنوات اعتراف"
                      : "A verified identity at the center, connected to six humanitarian institutions through recognition channels"
                  }
                />
              </div>
              <figcaption className="px-5 sm:px-7 pb-5 text-[12.5px] text-muted-foreground leading-relaxed border-t border-border pt-4">
                {t.archiveCaption}
              </figcaption>
            </figure>

            <div className="mt-8 rounded-2xl border border-border bg-background/80 backdrop-blur-sm p-6 sm:p-7">
              <p className="font-display text-base font-semibold text-foreground">{t.proofTitle}</p>
              <ul className="mt-4 grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
                {t.proofItems.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[13.5px] text-muted-foreground leading-relaxed">
                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />
                    <span className="text-pretty">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <p className="mt-14 lg:mt-20 max-w-3xl font-display text-xl lg:text-2xl text-foreground leading-snug text-balance border-s-2 border-primary/60 ps-5">
          {t.closing}
        </p>
      </div>
    </section>
  );
}
