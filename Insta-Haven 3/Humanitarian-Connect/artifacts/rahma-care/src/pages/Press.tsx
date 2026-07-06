import React from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { CinematicHero } from "@/components/ui/cinematic-hero";
import { useLanguage } from "@/lib/i18n";
import {
  Mail,
  Download,
  ShieldCheck,
  Quote,
  Hash,
  ArrowRight,
  ArrowLeft,
  Newspaper,
} from "lucide-react";

const FACTS_AR = [
  { k: "نموذج التحقّق", v: "Ed25519 + hash chain + Merkle anchoring" },
  { k: "زمن التحقّق", v: "أقل من ثانية لكل إيصال" },
  { k: "اللغة", v: "عربية أوّلاً، إنجليزية كاملة" },
  { k: "الترخيص", v: "بروتوكول مفتوح، الكود قابل للمراجعة" },
  { k: "التأسيس", v: "2025" },
  { k: "المقرّ", v: "موزّع · بدون مقرّ مركزي" },
];

const FACTS_EN = [
  { k: "Verification model", v: "Ed25519 + hash chain + Merkle anchoring" },
  { k: "Time to verify", v: "Under 1 second per receipt" },
  { k: "Languages", v: "Arabic-first, full English" },
  { k: "License", v: "Open protocol, auditable code" },
  { k: "Founded", v: "2025" },
  { k: "Headquarters", v: "Distributed · no central HQ" },
];

export default function Press() {
  const { isRtl } = useLanguage();
  const Arrow = isRtl ? ArrowLeft : ArrowRight;
  const facts = isRtl ? FACTS_AR : FACTS_EN;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="flex-1">
        {/* HERO */}
        <CinematicHero
          testId="press-hero"
          eyebrow={isRtl ? "ملف الصحافة" : "Press kit"}
          eyebrowIcon={Newspaper}
          title={isRtl
            ? "كل ما تحتاجه الصحافة لتغطية BuildersPalestine."
            : "Everything the press needs to cover BuildersPalestine."}
          subtitle={isRtl
            ? "بيان الإطلاق، الشعارات، الحقائق، وقائمة الاقتباسات. كل شيء قابل للنسخ والاستشهاد."
            : "Launch release, logos, facts, and quotes. Everything is copy-paste ready and citation-friendly."}
        >
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="rounded-full">
              <a href="mailto:press@builderspalestine.com">
                <Mail className="me-2 h-4 w-4" />
                press@builderspalestine.com
              </a>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="rounded-full border-white/25 bg-white/5 text-[hsl(40_30%_96%)] hover:bg-white/10 hover:text-[hsl(40_30%_96%)]"
            >
              <Link href="/launch">
                {isRtl ? "صفحة الإطلاق" : "Launch page"}
                <Arrow className="ms-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </CinematicHero>

        {/* PRESS RELEASE */}
        <section className="border-b border-border/40 py-12 sm:py-16">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-primary">
              {isRtl ? "بيان الإطلاق · للنشر فوراً" : "Launch release · for immediate publication"}
            </p>
            <h2 className={`mt-3 text-display-3 text-balance ${isRtl ? "text-right" : ""}`}>
              {isRtl
                ? "BuildersPalestine تُطلق أوّل دفتر إغاثة قابل للتحقّق رياضياً."
                : "BuildersPalestine launches the first humanitarian ledger you can verify mathematically."}
            </h2>

            <div className={`prose prose-neutral dark:prose-invert mt-8 max-w-none ${isRtl ? "text-right" : ""}`}>
              {isRtl ? (
                <>
                  <p>
                    اليوم، تُطلق BuildersPalestine منصّة إغاثة مفتوحة بنموذج تحقّق
                    لم يُستخدم من قبل في القطاع الإنساني: كل حدث يُسجَّل في
                    دفتر علني، يُوقَّع بـ Ed25519، يُربط بسلسلة hash، ويُثبَّت
                    يومياً في شجرة Merkle. النتيجة: لا أحد — لا الحكومات،
                    لا المنظّمات، ولا حتى المؤسّسون أنفسهم — يستطيع تعديل
                    حدث ماضٍ دون أن يُكتشَف الأمر فوراً.
                  </p>
                  <p>
                    «انتهى عصر &quot;ثقوا بنا&quot;،» تقول المنصّة في بيانها.
                    «من اليوم، الإغاثة تُثبت نفسها رياضياً.»
                  </p>
                  <p>
                    تتيح المنصّة ثلاثة أبواب بسيطة: إرسال نجدة صوتية في 30
                    ثانية، تتبّع حالة برمز واحد بدون تسجيل، والتحقّق العلني
                    من أي إيصال. الكود مفتوح والبروتوكول قابل للمراجعة من
                    أي طرف ثالث.
                  </p>
                  <p>
                    المنصّة متاحة على الويب وكتطبيق جوّال يدعم العربية
                    أوّلاً، مع التزام صريح بألا تفرض رسوماً على المستفيدين
                    أبداً.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Today, BuildersPalestine launches an open humanitarian platform
                    with a verification model never before used in the
                    aid sector: every event is recorded in a public
                    ledger, signed with Ed25519, hash-chained, and
                    anchored daily in a Merkle tree. The result:
                    nobody — not governments, not NGOs, not even the
                    founders — can alter a past event without it being
                    detectable instantly.
                  </p>
                  <p>
                    &ldquo;The era of &lsquo;trust us&rsquo; is over,&rdquo; the
                    platform says in its release. &ldquo;From today,
                    humanitarian aid proves itself mathematically.&rdquo;
                  </p>
                  <p>
                    The platform offers three simple doors: send a
                    voice SOS in 30 seconds, track a case by a single
                    token without signing in, and publicly verify any
                    receipt. The code is open and the protocol is
                    auditable by any third party.
                  </p>
                  <p>
                    Available on the web and as an Arabic-first mobile
                    app, BuildersPalestine commits to never charging beneficiaries
                    a fee.
                  </p>
                </>
              )}
            </div>
          </div>
        </section>

        {/* QUOTES */}
        <section className="border-b border-border/40 py-12 sm:py-16 bg-muted/30">
          <div className="mx-auto max-w-5xl px-5 sm:px-8">
            <h2 className={`text-display-3 text-balance ${isRtl ? "text-right" : ""}`}>
              {isRtl ? "اقتباسات جاهزة للنشر" : "Quotes ready to publish"}
            </h2>
            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-5">
              {(isRtl
                ? [
                    {
                      q: "نحن لا نطلب الثقة. نقدّم الإثبات.",
                      who: "بيان المؤسّسين، يوم الإطلاق",
                    },
                    {
                      q: "كل إيصال يحمل توقيعاً يستطيع أيّ صحفي التحقّق منه في أقل من ثانية.",
                      who: "وثيقة البروتوكول العلني",
                    },
                  ]
                : [
                    {
                      q: "We don't ask for trust. We offer proof.",
                      who: "Founders' statement, launch day",
                    },
                    {
                      q: "Every receipt carries a signature any journalist can verify in under a second.",
                      who: "Public protocol document",
                    },
                  ]
              ).map((c) => (
                <figure
                  key={c.q}
                  className={`rounded-2xl border border-border bg-card p-7 ${isRtl ? "text-right" : ""}`}
                >
                  <Quote className="h-6 w-6 text-primary opacity-70" />
                  <blockquote className="mt-4 font-display text-lg leading-relaxed text-balance">
                    “{c.q}”
                  </blockquote>
                  <figcaption className="mt-4 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    {c.who}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* FACTS */}
        <section className="border-b border-border/40 py-12 sm:py-16">
          <div className="mx-auto max-w-5xl px-5 sm:px-8">
            <div className={isRtl ? "text-right" : ""}>
              <p className="text-xs font-semibold tracking-[0.2em] uppercase text-primary inline-flex items-center gap-2">
                <Hash className="h-3.5 w-3.5" />
                {isRtl ? "ورقة الحقائق" : "Fact sheet"}
              </p>
              <h2 className="mt-3 text-display-3 text-balance">
                {isRtl ? "حقائق سريعة" : "Quick facts"}
              </h2>
            </div>
            <dl className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
              {facts.map((f) => (
                <div
                  key={f.k}
                  className={`flex items-baseline justify-between gap-4 border-b border-dashed border-border pb-3`}
                >
                  <dt className="text-sm uppercase tracking-[0.16em] text-muted-foreground">
                    {f.k}
                  </dt>
                  <dd className={`font-medium text-foreground ${isRtl ? "text-right" : "text-end"}`}>
                    {f.v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* DOWNLOADS */}
        <section className="py-12 sm:py-16">
          <div className="mx-auto max-w-5xl px-5 sm:px-8">
            <div className={isRtl ? "text-right" : ""}>
              <h2 className="text-display-3 text-balance">
                {isRtl ? "الأصول والشعارات" : "Assets & logos"}
              </h2>
              <p className="mt-3 text-muted-foreground max-w-2xl">
                {isRtl
                  ? "للحصول على الأصول الرسمية بدقّة الطباعة، تواصلوا معنا. لقطات الشاشة الحيّة من المنصّة متوفّرة عبر الروابط أدناه."
                  : "For print-resolution official assets, contact us. Live screenshots from the platform are linked below."}
              </p>
            </div>
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { name: isRtl ? "صفحة الإطلاق (لقطة)" : "Launch page (screenshot)", href: "/launch" },
                { name: isRtl ? "الدفتر المباشر" : "Live ledger", href: "/launch#ledger" },
                { name: isRtl ? "البروتوكول الكامل" : "Full protocol", href: "/protocol" },
                { name: isRtl ? "خريطة غزّة" : "Gaza atlas", href: "/gaza" },
                { name: isRtl ? "النداء الصوتي" : "Voice SOS", href: "/request-aid/voice" },
                { name: isRtl ? "تتبّع حالة" : "Track a case", href: "/track" },
              ].map((a) => (
                <Link
                  key={a.name}
                  href={a.href}
                  className={`group flex items-center justify-between rounded-xl border border-border bg-card px-5 py-4 transition-colors hover:bg-muted/40`}
                >
                  <span className="font-medium">{a.name}</span>
                  <Download className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                </Link>
              ))}
            </div>

            <div className="mt-12 rounded-2xl border border-border bg-card p-7 flex flex-col sm:flex-row items-start sm:items-center gap-5 justify-between">
              <div className={`flex items-start gap-3`}>
                <ShieldCheck className="h-6 w-6 text-emerald-500 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">
                    {isRtl ? "تحقّقوا قبل أن تنشروا." : "Verify before you publish."}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {isRtl
                      ? "كل رقم في هذا الملف قابل للتحقّق علنياً عبر الدفتر."
                      : "Every number in this kit is verifiable via the public ledger."}
                  </div>
                </div>
              </div>
              <Button asChild className="rounded-full shrink-0">
                <a href="mailto:press@builderspalestine.com">
                  <Mail className="me-2 h-4 w-4" />
                  {isRtl ? "تواصلوا مع الصحافة" : "Contact press"}
                </a>
              </Button>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
