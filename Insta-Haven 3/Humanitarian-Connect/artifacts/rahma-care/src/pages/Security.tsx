import React from "react";
import { Link } from "wouter";
import {
  ShieldCheck, Lock, KeyRound, Users, FileSearch, Activity,
  AlertTriangle, ArrowLeft, ArrowRight, Globe, Database, Eye, Server,
} from "lucide-react";
import RahmaMark from "@/components/brand/RahmaMark";
import { useLanguage } from "@/lib/i18n";

interface ControlItem {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
  status: "live" | "roadmap";
}

export default function Security() {
  const { isRtl, language, setLanguage } = useLanguage();
  const ArrowBack = isRtl ? ArrowRight : ArrowLeft;

  const t = (en: string, ar: string) => (isRtl ? ar : en);

  const controls: ControlItem[] = [
    {
      icon: Users,
      status: "live",
      title: t("Role-Based Access Control (8 roles)", "تحكّم بالوصول بناء على الأدوار (8 أدوار)"),
      body: t(
        "Every endpoint enforces a permission scoped to one of: super_admin, org_admin, regional_admin, case_manager, volunteer_coordinator, partner_org, beneficiary, auditor. Permissions are checked at the route layer, not assumed from session metadata.",
        "كل نقطة طرفية تفرض إذناً مقيداً بأحد هذه الأدوار: super_admin، org_admin، regional_admin، case_manager، volunteer_coordinator، partner_org، beneficiary، auditor. التحقّق يتمّ في طبقة المسار، وليس استنباطاً من بيانات الجلسة.",
      ),
    },
    {
      icon: KeyRound,
      status: "live",
      title: t("Account Lockout on Failed Logins", "إقفال الحساب بعد محاولات فاشلة"),
      body: t(
        "Each user record tracks failed login attempts and a lockedUntil timestamp. Repeated failures return HTTP 423 Locked instead of leaking whether the password was wrong, mitigating credential stuffing.",
        "يتمّ تتبّع محاولات الدخول الفاشلة لكل مستخدم مع طابع زمني للقفل. المحاولات المتكرّرة تُرجع HTTP 423 بدل الإفصاح عن صحّة كلمة السر، مما يحدّ من هجمات حشو الاعتمادات.",
      ),
    },
    {
      icon: Activity,
      status: "live",
      title: t("Rate Limiting on Sensitive Routes", "حدود معدّل على المسارات الحسّاسة"),
      body: t(
        "Login: 30 attempts / 15 min. Register: 20 attempts / hour. Change password: 10 attempts / hour. Public case submission: 10 / 15 min. File upload URL minting and partner directory queries each have their own dedicated limiters.",
        "تسجيل الدخول: 30 محاولة / 15 دقيقة. التسجيل: 20 / ساعة. تغيير كلمة المرور: 10 / ساعة. تقديم الحالات العام: 10 / 15 دقيقة. توقيع روابط رفع الملفات وقوائم الشركاء العامة لكل منها محدّد خاص.",
      ),
    },
    {
      icon: ShieldCheck,
      status: "live",
      title: t("Hardened HTTP Headers (Helmet + CSP)", "ترويسات HTTP مقوّاة (Helmet + CSP)"),
      body: t(
        "Server applies Helmet defaults plus a strict Content-Security-Policy: default-src 'self', frame-ancestors 'none' (clickjacking), object-src 'none', base-uri 'self'. Referrer-Policy is strict-origin-when-cross-origin. HSTS enforced in production.",
        "الخادم يطبّق إعدادات Helmet الافتراضية مع سياسة محتوى صارمة: default-src 'self'، frame-ancestors 'none' (مكافحة Clickjacking)، object-src 'none'، base-uri 'self'. سياسة المرجع strict-origin-when-cross-origin، وHSTS يُفرض في الإنتاج.",
      ),
    },
    {
      icon: FileSearch,
      status: "live",
      title: t("Append-Only Audit Log", "سجلّ تدقيق غير قابل للتعديل"),
      body: t(
        "Every privileged action — partnership approvals, document acknowledgements, reviewer-note edits, settings changes, scheduled and manual cleanups — is written to activity_logs with actor id, actor name, timestamp, and structured metadata. Visible at /dashboard/audit.",
        "كل إجراء ذي صلاحية — إقرار الشراكات، تأكيد المستندات، تعديلات ملاحظات المراجعين، تغييرات الإعدادات، عمليات التنظيف المجدولة واليدوية — يُسجَّل في activity_logs مع معرّف الفاعل واسمه والطابع الزمني وبيانات وصفية منظّمة. يظهر في /dashboard/audit.",
      ),
    },
    {
      icon: Database,
      status: "live",
      title: t("Data Retention & Cleanup", "سياسة الاحتفاظ والتنظيف"),
      body: t(
        "Email delivery history and abandoned uploads are pruned by scheduled jobs with admin-tunable retention windows. Each run is recorded in the audit log with row counts; admins can also trigger runs manually and review history.",
        "سجلّ تسليم البريد ورفع الملفات المهجورة تُنظَّف بواسطة مهامّ مجدولة بنوافذ احتفاظ قابلة للضبط من قِبَل المسؤولين. كل تشغيل يُسجَّل مع عدد السجلات، ويمكن للمسؤولين تشغيلها يدوياً ومراجعة التاريخ.",
      ),
    },
    {
      icon: Lock,
      status: "live",
      title: t("Password Hashing (bcrypt)", "تجزئة كلمات السر (bcrypt)"),
      body: t(
        "Passwords are stored as bcrypt hashes with per-user salt. The plaintext password never appears in logs, sessions, or the database. Password reset enforces a mustChangePassword flag that blocks dashboard access until rotated.",
        "كلمات السر تُخزَّن كتجزئات bcrypt مع ملح خاص بكل مستخدم. النصّ الصريح لا يظهر في السجلات أو الجلسات أو قاعدة البيانات. إعادة التعيين تفرض علم mustChangePassword الذي يمنع الوصول للوحة التحكم حتى التغيير.",
      ),
    },
    {
      icon: Server,
      status: "live",
      title: t("Session-Based Authentication", "مصادقة مبنية على الجلسات"),
      body: t(
        "Sessions are signed and stored server-side with SESSION_SECRET. Logout invalidates the server session, not just the client token. CORS is configured with credentials: true to a known origin set.",
        "الجلسات موقَّعة وتُخزَّن في الخادم باستخدام SESSION_SECRET. تسجيل الخروج يُبطل الجلسة على الخادم، وليس فقط الرمز في العميل. CORS مضبوط مع credentials: true لمجموعة مصادر معروفة.",
      ),
    },
    {
      icon: Eye,
      status: "live",
      title: t("Consent-Bound Data Handling", "معالجة بيانات مقيّدة بالموافقة"),
      body: t(
        "We do not resell data. The Ecosystem section of the homepage explicitly lists the humanitarian organizations we recognize and clarifies that no formal partnership exists with any of them. We say what is true, not what is convenient.",
        "لا نبيع البيانات. قسم المنظومة في الصفحة الرئيسية يذكر بصراحة المنظمات الإنسانية التي نعترف بها ويوضّح أنّه لا توجد شراكة رسمية مع أيٍّ منها. نقول ما هو صحيح، لا ما هو مريح.",
      ),
    },
    {
      icon: AlertTriangle,
      status: "roadmap",
      title: t("AI Identity Verification (Face / Voice / Liveness)", "التوثيق بالذكاء الاصطناعي (الوجه / الصوت / الحضور الحيّ)"),
      body: t(
        "Not yet implemented. We will not display a 'verified' badge until a real cryptographic verification pipeline exists. Listed here so reviewers can audit the gap directly.",
        "لم يُنفَّذ بعد. لن نعرض شارة 'موثَّق' حتى يتوفّر خطّ توثيق تشفيري حقيقي. مذكور هنا ليتمكّن المراجعون من تدقيق الفجوة مباشرة.",
      ),
    },
    {
      icon: Globe,
      status: "roadmap",
      title: t("Independent Penetration Test", "اختبار اختراق مستقلّ"),
      body: t(
        "Planned before any production rollout with real beneficiary data. Until then, the platform should be treated as a credible technical preview, not as a certified humanitarian system of record.",
        "مخطّط له قبل أي إطلاق إنتاجي ببيانات مستفيدين حقيقيين. حتى ذلك الحين، يُعامل النظام كمعاينة تقنية موثوقة لا كنظام إنسانيٍّ معتمد.",
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/60 bg-background/85 backdrop-blur sticky top-0 z-20">
        <div className="container mx-auto max-w-6xl px-5 lg:px-8 h-14 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5 group">
            <RahmaMark className="h-7 w-7 text-primary transition-transform group-hover:scale-105" />
            <span className="font-display text-lg font-semibold tracking-tight">BuildersPalestine</span>
          </Link>
          <div className="flex items-center gap-1.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowBack className="h-4 w-4" />
              {t("Back to home", "عودة للرئيسية")}
            </Link>
            <button
              onClick={() => setLanguage(language === "en" ? "ar" : "en")}
              className="text-xs uppercase tracking-wider px-2 py-1 rounded border border-border/60 hover:bg-muted/60 transition-colors ms-3"
            >
              {language === "en" ? "AR" : "EN"}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="container mx-auto max-w-4xl px-5 lg:px-8 py-16 lg:py-24">
        <div className="mb-12">
          <div className="inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.2em] text-primary/90 bg-primary/10 px-2.5 py-1 rounded">
            <ShieldCheck className="h-3.5 w-3.5" />
            {t("Security & Compliance Posture", "وضع الأمان والامتثال")}
          </div>
          <h1 className="mt-5 text-display-2 text-balance">
            {t(
              "What protects this platform — and what does not, yet.",
              "ما يحمي هذه المنصّة — وما لا يحميها بعد.",
            )}
          </h1>
          <p className="mt-5 text-[15px] lg:text-base text-muted-foreground leading-relaxed max-w-2xl">
            {t(
              "We publish our security posture honestly. Each control below states what is live in code today, and each roadmap item states what is not. We will never display a 'verified' or 'trusted' badge that is not backed by an actual control on this page.",
              "نَعرض وضعنا الأمنيّ بصدق. كل ضابط أدناه يوضّح ما هو منفَّذ في الكود اليوم، وكل بند في خارطة الطريق يوضّح ما لم يُنفَّذ بعد. لن نَعرض أبداً شارة 'موثَّق' لا يدعمها ضابط فعلي مذكور في هذه الصفحة.",
            )}
          </p>
        </div>

        <div className="grid gap-4">
          {controls.map((c) => {
            const isLive = c.status === "live";
            return (
              <div
                key={c.title}
                className="rounded-lg border border-border/60 bg-card p-5 lg:p-6 hover:border-border transition-colors"
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`shrink-0 h-10 w-10 rounded-md flex items-center justify-center ${
                      isLive
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    <c.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <h2 className="font-display text-[17px] font-semibold tracking-tight">
                        {c.title}
                      </h2>
                      <span
                        className={`text-[10.5px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded ${
                          isLive
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {isLive ? t("Live", "مفعَّل") : t("Roadmap", "خارطة طريق")}
                      </span>
                    </div>
                    <p className="text-[14px] text-muted-foreground leading-relaxed">{c.body}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-16 pt-10 border-t border-border/60">
          <h3 className="font-display text-lg font-semibold tracking-tight mb-3">
            {t("Reporting a vulnerability", "الإبلاغ عن ثغرة")}
          </h3>
          <p className="text-[14px] text-muted-foreground leading-relaxed max-w-2xl">
            {t(
              "If you believe you have found a security issue, please contact us at ",
              "إذا اكتشفت مشكلة أمنية، يرجى التواصل معنا على ",
            )}
            <a
              href="mailto:security@builderspalestine.com"
              className="text-foreground font-medium underline-offset-4 hover:underline"
              dir="ltr"
            >
              security@builderspalestine.com
            </a>
            {t(
              ". We respond within 72 hours and will publicly credit responsible disclosures.",
              ". نردّ خلال 72 ساعة، ونشكر الإفصاحات المسؤولة بشكل علني.",
            )}
          </p>
        </div>

        <div className="mt-12 text-[11.5px] text-muted-foreground/80">
          {t("Last reviewed: ", "آخر مراجعة: ")}
          {new Date().toLocaleDateString(isRtl ? "ar" : "en", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </div>
      </main>
    </div>
  );
}
