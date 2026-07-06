import { useEffect, useRef, useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  Code2,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  MessageSquare,
  Trash2,
  RefreshCw,
  Eye,
  CheckCircle2,
  AlertCircle
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;
const SWAGGER_VERSION = "5.17.14";
const SWAGGER_CSS = `https://unpkg.com/swagger-ui-dist@${SWAGGER_VERSION}/swagger-ui.css`;
const SWAGGER_JS = `https://unpkg.com/swagger-ui-dist@${SWAGGER_VERSION}/swagger-ui-bundle.js`;

declare global {
  interface Window {
    SwaggerUIBundle?: (config: Record<string, unknown>) => unknown;
  }
}

function loadStylesheet(href: string): void {
  if (document.querySelector(`link[data-swagger="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.dataset.swagger = href;
  document.head.appendChild(link);
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-swagger="${src}"]`,
    );
    if (existing) {
      if (window.SwaggerUIBundle) {
        resolve();
      } else {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener(
          "error",
          () => reject(new Error(`Failed to load ${src}`)),
          { once: true },
        );
      }
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.swagger = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(script);
  });
}

export default function Developers() {
  const { isRtl } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [swaggerLoading, setSwaggerLoading] = useState(true);
  const [swaggerError, setSwaggerError] = useState<string | null>(null);

  // Tabs: simulator (default) or docs (Swagger)
  const [activeTab, setActiveTab] = useState<"simulator" | "docs">("simulator");

  // Simulator State
  const [emails, setEmails] = useState<any[]>([]);
  const [dispatches, setDispatches] = useState<any[]>([]);
  const [selectedEmail, setSelectedEmail] = useState<any | null>(null);
  const [clearing, setClearing] = useState(false);

  const fetchDevData = async () => {
    try {
      const [resEmails, resDispatches] = await Promise.all([
        fetch(`${API_BASE}/dev/emails`),
        fetch(`${API_BASE}/dev/dispatches`),
      ]);
      if (resEmails.ok) setEmails(await resEmails.json());
      if (resDispatches.ok) setDispatches(await resDispatches.json());
    } catch (err) {
      console.error("Failed to fetch simulator data", err);
    }
  };

  useEffect(() => {
    if (activeTab !== "simulator") return;
    fetchDevData();
    const interval = setInterval(fetchDevData, 3000);
    return () => clearInterval(interval);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "docs") return;
    setSwaggerLoading(true);
    setSwaggerError(null);
    loadStylesheet(SWAGGER_CSS);
    loadScript(SWAGGER_JS)
      .then(() => {
        if (!window.SwaggerUIBundle) {
          throw new Error("SwaggerUIBundle not available");
        }
        if (!containerRef.current) return;
        containerRef.current.innerHTML = "";
        window.SwaggerUIBundle({
          url: `${API_BASE}/openapi.json`,
          domNode: containerRef.current,
          deepLinking: true,
          docExpansion: "list",
          defaultModelsExpandDepth: 0,
          tryItOutEnabled: true,
        });
        setSwaggerLoading(false);
      })
      .catch((err: unknown) => {
        setSwaggerError(err instanceof Error ? err.message : "Failed to load Swagger UI");
        setSwaggerLoading(false);
      });
  }, [activeTab]);

  // Modal a11y: Escape closes the email-preview modal.
  useEffect(() => {
    if (!selectedEmail) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedEmail(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedEmail]);

  const handleClean = async () => {
    setClearing(true);
    try {
      await fetch(`${API_BASE}/dev/clean`, { method: "POST" });
      setEmails([]);
      setDispatches([]);
    } catch (err) {
      console.error("Failed to clean mock data", err);
    } finally {
      setClearing(false);
    }
  };

  // Helper to extract absolute URL from text
  const extractUrls = (text: string) => {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    return text.match(urlRegex) || [];
  };

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />

      {/* Header banner */}
      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            <Code2 className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "بيئة تطوير بنّاؤو فلسطين" : "BuildersPalestine Dev Sandbox"}
          </span>
          <h1 className="mt-4 text-display-2 text-balance text-foreground">
            {isRtl
              ? "محاكي المعاملات وتوثيق النظام"
              : "Live Transaction Simulator & Docs"}
          </h1>
          <p className="mt-4 text-base text-muted-foreground max-w-2xl leading-relaxed">
            {isRtl
              ? "تصفح البريد المحاكى، وانسخ روابط التقييم النصية في الوقت الفعلي، أو تصفح وثائق واجهات البرمجة التفاعلية."
              : "Inspect mock emails, copy SMS links in real time, or explore the live interactive API documentation."}
          </p>

          {/* Tab Toggles */}
          <div className="mt-8 flex border-b border-border">
            <button
              onClick={() => setActiveTab("simulator")}
              className={`pb-4 px-6 font-semibold text-sm transition-all duration-200 border-b-2 ${
                activeTab === "simulator"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {isRtl ? "📱 محاكي البريد والرسائل (مباشر)" : "📱 Live Mail & SMS Simulator"}
            </button>
            <button
              onClick={() => setActiveTab("docs")}
              className={`pb-4 px-6 font-semibold text-sm transition-all duration-200 border-b-2 ${
                activeTab === "docs"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {isRtl ? "📖 توثيق OpenAPI (Swagger)" : "📖 OpenAPI Specs (Swagger)"}
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-8 sm:py-10 bg-muted/10">
        <div className="container mx-auto max-w-6xl">
          {activeTab === "simulator" ? (
            <div className="space-y-6">
              {/* Simulator Action Bar */}
              <div className="flex flex-wrap justify-between items-center gap-4 bg-background p-4 rounded-2xl border border-border/40 shadow-sm">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {isRtl
                      ? "تحديث تلقائي نشط (كل 3 ثوانٍ)"
                      : "Live auto-polling active (every 3s)"}
                  </span>
                </div>
                <Button
                  onClick={handleClean}
                  disabled={clearing || (emails.length === 0 && dispatches.length === 0)}
                  variant="destructive"
                  size="sm"
                  className="rounded-xl"
                >
                  <Trash2 className="h-4 w-4 me-2" />
                  {isRtl ? "مسح سجلات المحاكاة" : "Clear Simulator Logs"}
                </Button>
              </div>

              {/* Grid Layout: Emails and SMS */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Column 1: Emails */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Mail className="h-5 w-5 text-primary" />
                    <h2 className="text-lg font-bold text-foreground">
                      {isRtl ? "صندوق البريد المحاكى" : "Mock Email Mailbox"}
                    </h2>
                    <span className="bg-primary/10 text-primary text-xs font-semibold px-2 py-0.5 rounded-full">
                      {emails.length}
                    </span>
                  </div>

                  <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                    {emails.length === 0 ? (
                      <div className="bg-background rounded-2xl border border-border/40 p-12 text-center text-muted-foreground flex flex-col items-center">
                        <Mail className="h-10 w-10 text-muted-foreground/40 mb-3" />
                        <p className="text-sm">
                          {isRtl
                            ? "لا توجد رسائل بريد صادرة بعد."
                            : "No outbound emails captured yet."}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {isRtl
                            ? "حاول تسجيل شريك أو استرجاع كلمة المرور لرؤية النتائج."
                            : "Try inviting a partner or changing password to see emails."}
                        </p>
                      </div>
                    ) : (
                      emails.map((email) => (
                        <div
                          key={email.id}
                          className="bg-background p-4 rounded-xl border border-border/40 hover:shadow-md transition-all duration-200 space-y-3 relative group"
                        >
                          <div className="flex justify-between items-start">
                            <span className="text-xs text-muted-foreground">
                              {new Date(email.timestamp).toLocaleTimeString()}
                            </span>
                            <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">
                              {email.language === "ar" ? "العربية" : "English"}
                            </span>
                          </div>
                          <div>
                            <h4 className="font-semibold text-foreground text-sm">{email.subject}</h4>
                            <p className="text-xs text-muted-foreground mt-1">To: {email.to}</p>
                          </div>
                          <div className="flex justify-end pt-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedEmail(email)}
                              className="text-xs py-1 h-8 rounded-lg"
                            >
                              <Eye className="h-3.5 w-3.5 me-1.5" />
                              {isRtl ? "عرض محتوى البريد" : "View HTML Email"}
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Column 2: SMS/WhatsApp */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-5 w-5 text-emerald-600" />
                    <h2 className="text-lg font-bold text-foreground">
                      {isRtl ? "رسائل الهاتف المحاكاة (SMS/WhatsApp)" : "Mock SMS & WhatsApp"}
                    </h2>
                    <span className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-2 py-0.5 rounded-full">
                      {dispatches.length}
                    </span>
                  </div>

                  <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                    {dispatches.length === 0 ? (
                      <div className="bg-background rounded-2xl border border-border/40 p-12 text-center text-muted-foreground flex flex-col items-center">
                        <MessageSquare className="h-10 w-10 text-muted-foreground/40 mb-3" />
                        <p className="text-sm">
                          {isRtl
                            ? "لا توجد رسائل هاتفية صادرة بعد."
                            : "No mobile messages dispatched yet."}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {isRtl
                            ? "سيتم التقاط الرسائل عند إغلاق الحالات وبدء استبيانات المستفيدين."
                            : "Messages are captured when closing cases to start feedback loops."}
                        </p>
                      </div>
                    ) : (
                      dispatches.map((disp) => {
                        const urls = extractUrls(disp.messagePreview || "");
                        return (
                          <div
                            key={disp.id}
                            className="bg-background p-4 rounded-xl border border-border/40 hover:shadow-md transition-all duration-200 space-y-3"
                          >
                            <div className="flex justify-between items-start">
                              <span className="text-xs text-muted-foreground">
                                {new Date(disp.timestamp).toLocaleTimeString()}
                              </span>
                              <span
                                className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                                  disp.channel === "whatsapp"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-blue-100 text-blue-800"
                                }`}
                              >
                                {disp.channel}
                              </span>
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-foreground">
                                {isRtl ? "المستلم:" : "Recipient:"} {disp.recipient}
                              </p>
                              <p className="text-xs text-muted-foreground bg-muted/30 p-2.5 rounded-lg mt-2 leading-relaxed whitespace-pre-line font-mono">
                                {disp.messagePreview}
                              </p>
                            </div>
                            {urls.length > 0 && (
                              <div className="pt-1 flex flex-col gap-1.5">
                                {urls.map((url, idx) => (
                                  <a
                                    key={idx}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center text-xs text-primary hover:underline font-semibold"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5 me-1.5" />
                                    {isRtl ? "افتح رابط التقييم الإنساني" : "Open Humanitarian Feedback Link"}
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            // Tab: OpenAPI / Swagger Docs
            <div>
              <div className="mb-6 flex flex-wrap gap-3">
                <Button asChild variant="outline" size="sm" data-testid="developers-download-spec">
                  <a href={`${API_BASE}/openapi.json`} download="rahma-openapi.json">
                    <Download className="h-4 w-4 me-2" aria-hidden />
                    {isRtl ? "تنزيل openapi.json" : "Download openapi.json"}
                  </a>
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <a
                    href={`${API_BASE}/openapi.json`}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="developers-open-spec"
                  >
                    <ExternalLink className="h-4 w-4 me-2" aria-hidden />
                    {isRtl ? "فتح الملف الخام" : "Open raw spec"}
                  </a>
                </Button>
              </div>

              {swaggerError && (
                <div className="mb-6 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive flex items-start gap-2">
                  <AlertCircle className="h-5 w-5 mt-0.5" />
                  <div>
                    {isRtl ? "تعذر تحميل واجهة Swagger:" : "Failed to load Swagger UI:"} {swaggerError}
                    <div className="mt-2 text-xs">
                      {isRtl
                        ? "يمكنك تنزيل المواصفة مباشرة من الزر في الأعلى."
                        : "You can still download the spec directly from the button above."}
                    </div>
                  </div>
                </div>
              )}
              {swaggerLoading && !swaggerError && (
                <div className="flex items-center justify-center py-20 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin me-2" aria-hidden />
                  {isRtl ? "جاري تحميل واجهة Swagger…" : "Loading Swagger UI…"}
                </div>
              )}
              <div
                ref={containerRef}
                dir="ltr"
                className="swagger-ui-container rounded-2xl bg-white p-2 sm:p-4 [&_.swagger-ui]:text-sm"
                data-testid="swagger-container"
              />
            </div>
          )}
        </div>
      </main>

      {/* Glassmorphic Email View Modal */}
      {selectedEmail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="email-preview-title"
            tabIndex={-1}
            className="bg-background rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl border border-border overflow-hidden animate-in zoom-in-95 duration-200 focus:outline-none"
          >
            <div className="p-4 border-b border-border flex justify-between items-center bg-muted/30">
              <div>
                <h3 id="email-preview-title" className="font-bold text-foreground text-sm sm:text-base">{selectedEmail.subject}</h3>
                <p className="text-xs text-muted-foreground">To: {selectedEmail.to}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedEmail(null)} className="rounded-xl">
                {isRtl ? "إغلاق" : "Close"}
              </Button>
            </div>
            <div className="flex-1 bg-white p-1 sm:p-2 min-h-[450px]">
              <iframe
                src={`${API_BASE}/dev/emails/${selectedEmail.id}/html`}
                className="w-full h-full min-h-[450px] border-none"
                title="Email Preview"
              />
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
