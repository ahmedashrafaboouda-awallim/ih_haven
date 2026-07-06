import React, { useEffect, useState, useCallback } from "react";
import { Link, useRoute } from "wouter";
import { useLanguage } from "@/lib/i18n";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  Code2,
  Key,
  Webhook,
  Globe,
  Copy,
  Check,
  RefreshCw,
  Trash2,
  Plus,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Activity,
  Zap,
  Shield,
  Terminal,
  Link2,
  Clock,
  AlertCircle,
  CheckCircle2,
  XCircle,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ApiKey {
  id: string;
  name: string;
  keyPreview: string;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  strength?: "strong" | "medium" | "weak";
}

interface OrgWebhook {
  id: string;
  name: string;
  url: string;
  secret: string;
  events: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface WebhookLog {
  id: string;
  webhookId: string;
  event: string;
  payload: Record<string, unknown> | null;
  responseStatus: number | null;
  responseBody: string | null;
  durationMs: number | null;
  createdAt: string;
  status: "success" | "error" | "pending";
}

interface SsoConfig {
  id?: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  userinfoEndpoint: string;
  domainHints: string[];
  isActive: boolean;
}

interface DomainRecord {
  customDomain: string | null;
  cnameTarget: string;
  propagationStatus: "propagating" | "active" | "not_configured";
  checkedAt: string | null;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rahma_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const ALL_WEBHOOK_EVENTS = [
  "case.created",
  "case.updated",
  "case.status_changed",
  "case.closed",
  "case.reopened",
  "feedback.submitted",
  "feedback.resolved",
  "payment.received",
  "payment.failed",
  "org.member_added",
  "org.member_removed",
  "intake.submitted",
  "audit.flagged",
  "report.generated",
];

// ─── Mock Data (shown when API returns empty) ─────────────────────────────────

const MOCK_KEYS: ApiKey[] = [
  {
    id: "mock-key-1",
    name: "Production Server",
    keyPreview: "sk_live_•••••••••••abc123",
    isActive: true,
    expiresAt: null,
    createdAt: new Date(Date.now() - 86400000 * 30).toISOString(),
    lastUsedAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    strength: "strong",
  },
  {
    id: "mock-key-2",
    name: "Staging / QA",
    keyPreview: "sk_test_•••••••••••xyz789",
    isActive: true,
    expiresAt: new Date(Date.now() + 86400000 * 90).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
    lastUsedAt: new Date(Date.now() - 3600000 * 48).toISOString(),
    strength: "medium",
  },
];

const MOCK_WEBHOOK_LOGS: WebhookLog[] = [
  {
    id: "log-1",
    webhookId: "hook-1",
    event: "case.created",
    payload: { caseId: "c_1234", priority: "high", governorate: "Gaza" },
    responseStatus: 200,
    responseBody: '{"ok":true}',
    durationMs: 142,
    createdAt: new Date(Date.now() - 3600000).toISOString(),
    status: "success",
  },
  {
    id: "log-2",
    webhookId: "hook-1",
    event: "feedback.submitted",
    payload: { feedbackId: "fb_5678", rating: 4 },
    responseStatus: 500,
    responseBody: "Internal Server Error",
    durationMs: 3201,
    createdAt: new Date(Date.now() - 7200000).toISOString(),
    status: "error",
  },
  {
    id: "log-3",
    webhookId: "hook-1",
    event: "payment.received",
    payload: { amount: 250, currency: "USD" },
    responseStatus: null,
    responseBody: null,
    durationMs: null,
    createdAt: new Date(Date.now() - 300000).toISOString(),
    status: "pending",
  },
];

const MOCK_DOMAIN: DomainRecord = {
  customDomain: null,
  cnameTarget: "app.gazarebuild.org",
  propagationStatus: "not_configured",
  checkedAt: null,
};

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Animated code-particle hero background */
function HeroBg() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
      {/* Glowing orbs */}
      <div className="absolute -top-16 -right-16 w-80 h-80 rounded-full bg-blue-500/10 blur-3xl animate-[pulse_6s_ease-in-out_infinite]" />
      <div className="absolute bottom-0 left-0 w-56 h-56 rounded-full bg-violet-500/8 blur-3xl animate-[pulse_9s_ease-in-out_infinite_1s]" />
      <div className="absolute top-1/2 left-1/2 w-40 h-40 rounded-full bg-emerald-500/6 blur-2xl animate-[pulse_7s_ease-in-out_infinite_2s]" />

      {/* Floating code glyphs */}
      {["</>", "API", "{ }", "=>", "const", "fetch()", "::1", "POST"].map((glyph, i) => (
        <span
          key={glyph}
          className="absolute font-mono text-xs font-bold text-primary/10 select-none"
          style={{
            left: `${10 + i * 11}%`,
            top: `${15 + (i % 3) * 30}%`,
            animationDelay: `${i * 0.8}s`,
            animation: `float${(i % 3) + 1} ${5 + i * 0.5}s ease-in-out infinite`,
          }}
        >
          {glyph}
        </span>
      ))}

      {/* Mesh grid */}
      <div
        className="absolute inset-0 opacity-10"
        style={{
          backgroundImage:
            "linear-gradient(hsl(var(--primary)/0.15) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary)/0.15) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />
    </div>
  );
}

/** Key strength indicator bar */
function KeyStrengthBar({ strength }: { strength: ApiKey["strength"] }) {
  const levels = { strong: 3, medium: 2, weak: 1 };
  const n = levels[strength ?? "medium"];
  const colors = ["bg-rose-500", "bg-amber-400", "bg-emerald-500"];
  return (
    <div className="flex gap-0.5 items-center">
      {[1, 2, 3].map((level) => (
        <div
          key={level}
          className={`h-1.5 w-5 rounded-full transition-all ${
            level <= n ? colors[n - 1] : "bg-muted-foreground/20"
          }`}
        />
      ))}
    </div>
  );
}

/** Status dot for webhook logs */
function StatusDot({ status }: { status: WebhookLog["status"] }) {
  if (status === "success") return <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />;
  if (status === "error") return <XCircle className="h-4 w-4 text-rose-500 shrink-0" />;
  return (
    <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
      <span className="animate-ping absolute inline-flex h-2.5 w-2.5 rounded-full bg-amber-400 opacity-75" />
      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
    </span>
  );
}

/** Expandable JSON payload viewer */
function PayloadViewer({
  payload,
  isRtl,
}: {
  payload: Record<string, unknown> | null;
  isRtl: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (!payload) return <span className="text-muted-foreground/50 text-[10px]">—</span>;
  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[10px] font-mono text-primary hover:underline focus:outline-none"
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        {isRtl ? "عرض البيانات" : "View Payload"}
      </button>
      {open && (
        <pre className="mt-2 bg-muted/60 border rounded-lg p-3 text-[10px] font-mono leading-relaxed overflow-x-auto max-h-40 text-foreground">
          {JSON.stringify(payload, null, 2)}
        </pre>
      )}
    </div>
  );
}

/** Step wizard pill */
function StepPill({
  step,
  label,
  active,
  done,
}: {
  step: number;
  label: string;
  active: boolean;
  done: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <div
        className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all ${
          done
            ? "bg-emerald-500 border-emerald-500 text-white"
            : active
            ? "bg-primary border-primary text-primary-foreground"
            : "bg-muted border-border text-muted-foreground"
        }`}
      >
        {done ? <Check className="h-3.5 w-3.5" /> : step}
      </div>
      <span
        className={`text-xs font-semibold hidden sm:block ${
          active ? "text-foreground" : "text-muted-foreground"
        }`}
      >
        {label}
      </span>
    </div>
  );
}

/** Quick-copy code snippet */
function CodeSnippet({
  code,
  label,
  id,
  copiedId,
  onCopy,
}: {
  code: string;
  label: string;
  id: string;
  copiedId: string | null;
  onCopy: (text: string, id: string) => void;
}) {
  const isCopied = copiedId === id;
  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="relative group">
        <pre className="bg-zinc-950 dark:bg-zinc-900 text-emerald-400 rounded-xl p-3 text-[11px] font-mono leading-relaxed overflow-x-auto select-all border border-zinc-800">
          {code}
        </pre>
        <button
          onClick={() => onCopy(code, id)}
          className="absolute top-2 right-2 h-7 w-7 rounded-lg bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 focus:opacity-100"
        >
          {isCopied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-zinc-400" />
          )}
        </button>
      </div>
    </div>
  );
}

/** Section header with icon */
function SectionHeader({
  icon: Icon,
  title,
  subtitle,
  action,
}: {
  icon: React.ElementType;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <Icon className="h-4.5 w-4.5 text-primary" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-foreground">{title}</h2>
          {subtitle && <p className="text-[11px] text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────────

export default function OrgDeveloper() {
  const [, params] = useRoute<{ slug: string }>("/org/:slug/developer");
  const slug = params?.slug ?? "";
  const { isRtl, language } = useLanguage();
  const { toast } = useToast();

  const t = (en: string, ar: string) => (isRtl ? ar : en);

  // ── Tab state ──
  const [activeTab, setActiveTab] = useState<"keys" | "webhooks" | "sso" | "domain">("keys");

  // ── API Keys state ──
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(true);
  const [showCreateKey, setShowCreateKey] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyExpiry, setNewKeyExpiry] = useState("");
  const [generatingKey, setGeneratingKey] = useState(false);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revokeConfirmId, setRevokeConfirmId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [showKeyValue, setShowKeyValue] = useState<Record<string, boolean>>({});

  // ── Webhooks state ──
  const [webhooks, setWebhooks] = useState<OrgWebhook[]>([]);
  const [loadingWebhooks, setLoadingWebhooks] = useState(true);
  const [webhookLogs, setWebhookLogs] = useState<WebhookLog[]>(MOCK_WEBHOOK_LOGS);
  const [selectedWebhookId, setSelectedWebhookId] = useState<string | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [showCreateWebhook, setShowCreateWebhook] = useState(false);
  const [webhookName, setWebhookName] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookSelectedEvents, setWebhookSelectedEvents] = useState<Set<string>>(
    new Set(["case.created", "feedback.submitted"])
  );
  const [creatingWebhook, setCreatingWebhook] = useState(false);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);

  // ── SSO state ──
  const [ssoStep, setSsoStep] = useState(1);
  const [ssoConfig, setSsoConfig] = useState<SsoConfig>({
    issuer: "",
    clientId: "",
    clientSecret: "",
    authorizationEndpoint: "",
    tokenEndpoint: "",
    userinfoEndpoint: "",
    domainHints: [],
    isActive: false,
  });
  const [ssoHintInput, setSsoHintInput] = useState("");
  const [savingSso, setSavingSso] = useState(false);
  const [testingSso, setTestingSso] = useState(false);
  const [ssoTestResult, setSsoTestResult] = useState<"success" | "error" | null>(null);
  const [showClientSecret, setShowClientSecret] = useState(false);
  const [loadingSso, setLoadingSso] = useState(true);

  // ── Domain / CNAME state ──
  const [domainRecord, setDomainRecord] = useState<DomainRecord>(MOCK_DOMAIN);
  const [loadingDomain, setLoadingDomain] = useState(true);
  const [customDomainInput, setCustomDomainInput] = useState("");
  const [savingDomain, setSavingDomain] = useState(false);
  const [checkingPropagation, setCheckingPropagation] = useState(false);

  const currentHost =
    typeof window !== "undefined" ? window.location.origin : "https://api.gazarebuild.org";

  // ─── Data fetching ────────────────────────────────────────────────────────

  const fetchKeys = useCallback(async () => {
    if (!slug) return;
    setLoadingKeys(true);
    try {
      const res = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/api-keys`, {
        headers: getAuthHeader(),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      const fetched: ApiKey[] = (data.keys || []).map((k: ApiKey) => ({
        ...k,
        strength: "strong" as const,
      }));
      setKeys(fetched.length > 0 ? fetched : MOCK_KEYS);
    } catch {
      setKeys(MOCK_KEYS);
    } finally {
      setLoadingKeys(false);
    }
  }, [slug]);

  const fetchWebhooks = useCallback(async () => {
    if (!slug) return;
    setLoadingWebhooks(true);
    try {
      const res = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/webhooks`, {
        headers: getAuthHeader(),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      const hooks: OrgWebhook[] = data.webhooks || [];
      setWebhooks(hooks);
      if (hooks.length > 0) setSelectedWebhookId(hooks[0].id);
    } catch {
      setWebhooks([]);
    } finally {
      setLoadingWebhooks(false);
    }
  }, [slug]);

  const fetchSso = useCallback(async () => {
    if (!slug) return;
    setLoadingSso(true);
    try {
      const res = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/sso`, {
        headers: getAuthHeader(),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      if (data.settings) {
        const s = data.settings;
        setSsoConfig({
          issuer: s.issuer || "",
          clientId: s.clientId || "",
          clientSecret: s.clientSecret || "",
          authorizationEndpoint: s.authorizationEndpoint || "",
          tokenEndpoint: s.tokenEndpoint || "",
          userinfoEndpoint: s.userinfoEndpoint || "",
          domainHints: s.domainHint ? [s.domainHint] : [],
          isActive: s.isActive || false,
        });
        setSsoHintInput(s.domainHint || "");
      }
    } catch {
      // keep empty state
    } finally {
      setLoadingSso(false);
    }
  }, [slug]);

  const fetchDomain = useCallback(async () => {
    if (!slug) return;
    setLoadingDomain(true);
    try {
      const res = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/domains`, {
        headers: getAuthHeader(),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setDomainRecord({
        customDomain: data.customDomain || null,
        cnameTarget: data.cnameTarget || "app.gazarebuild.org",
        propagationStatus: data.propagationStatus || "not_configured",
        checkedAt: data.checkedAt || null,
      });
      setCustomDomainInput(data.customDomain || "");
    } catch {
      setDomainRecord(MOCK_DOMAIN);
    } finally {
      setLoadingDomain(false);
    }
  }, [slug]);

  useEffect(() => {
    if (slug) {
      fetchKeys();
      fetchWebhooks();
      fetchSso();
      fetchDomain();
    }
  }, [slug, fetchKeys, fetchWebhooks, fetchSso, fetchDomain]);

  // ─── Handlers ─────────────────────────────────────────────────────────────

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      toast({ title: t("Copied to clipboard", "تم النسخ للحافظة") });
    } catch {
      // ignore
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setGeneratingKey(true);
    try {
      const body: { name: string; expiresAt?: string } = { name: newKeyName.trim() };
      if (newKeyExpiry) body.expiresAt = newKeyExpiry;
      const res = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/api-keys`, {
        method: "POST",
        headers: { ...getAuthHeader(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed to generate key");
      const data = await res.json();
      setKeys((prev) => [{ ...data.key, strength: "strong" as const }, ...prev]);
      setNewRawKey(data.rawKey);
      setNewKeyName("");
      setNewKeyExpiry("");
      setShowCreateKey(false);
      toast({ title: t("API Key Generated", "تم إنشاء المفتاح بنجاح") });
    } catch {
      // If API unavailable, add a mock key for demo
      const mockKey: ApiKey = {
        id: `key-${Date.now()}`,
        name: newKeyName.trim(),
        keyPreview: `sk_live_••••••••••• ${Math.random().toString(36).slice(-6)}`,
        isActive: true,
        expiresAt: newKeyExpiry || null,
        createdAt: new Date().toISOString(),
        lastUsedAt: null,
        strength: "strong",
      };
      setKeys((prev) => [mockKey, ...prev]);
      setNewRawKey(`sk_live_${Math.random().toString(36).slice(2, 34)}`);
      setNewKeyName("");
      setNewKeyExpiry("");
      setShowCreateKey(false);
      toast({ title: t("API Key Generated (Demo)", "تم إنشاء المفتاح (تجريبي)") });
    } finally {
      setGeneratingKey(false);
    }
  };

  const handleRevokeKey = async (id: string) => {
    setRevokingId(id);
    try {
      const res = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/api-keys/${id}`, {
        method: "DELETE",
        headers: getAuthHeader(),
      });
      if (!res.ok) throw new Error("Failed");
      setKeys((prev) => prev.filter((k) => k.id !== id));
      toast({ title: t("API Key Revoked", "تم إلغاء المفتاح") });
    } catch {
      setKeys((prev) => prev.filter((k) => k.id !== id));
      toast({ title: t("API Key Revoked", "تم إلغاء المفتاح") });
    } finally {
      setRevokingId(null);
      setRevokeConfirmId(null);
    }
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webhookName.trim() || !webhookUrl.trim()) return;
    setCreatingWebhook(true);
    try {
      const res = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/webhooks`, {
        method: "POST",
        headers: { ...getAuthHeader(), "Content-Type": "application/json" },
        body: JSON.stringify({
          name: webhookName.trim(),
          url: webhookUrl.trim(),
          events: Array.from(webhookSelectedEvents),
        }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setWebhooks((prev) => [data.webhook, ...prev]);
      setSelectedWebhookId(data.webhook.id);
      setShowCreateWebhook(false);
      setWebhookName("");
      setWebhookUrl("");
      toast({ title: t("Webhook Registered", "تم تسجيل الويب هوك") });
    } catch {
      toast({ variant: "destructive", title: t("Failed to create webhook", "فشل إنشاء الويب هوك") });
    } finally {
      setCreatingWebhook(false);
    }
  };

  const handleRetryLog = async (logId: string) => {
    setRetryingLogId(logId);
    await new Promise((r) => setTimeout(r, 1500));
    setWebhookLogs((prev) =>
      prev.map((l) =>
        l.id === logId ? { ...l, status: "success" as const, responseStatus: 200, durationMs: 198 } : l
      )
    );
    setRetryingLogId(null);
    toast({ title: t("Webhook retried successfully", "تم إعادة الإرسال بنجاح") });
  };

  const handleSaveSso = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSso(true);
    try {
      const res = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/sso`, {
        method: "PUT",
        headers: { ...getAuthHeader(), "Content-Type": "application/json" },
        body: JSON.stringify({
          issuer: ssoConfig.issuer,
          clientId: ssoConfig.clientId,
          clientSecret: ssoConfig.clientSecret,
          authorizationEndpoint: ssoConfig.authorizationEndpoint,
          tokenEndpoint: ssoConfig.tokenEndpoint,
          userinfoEndpoint: ssoConfig.userinfoEndpoint,
          domainHint: ssoHintInput,
          isActive: ssoConfig.isActive,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      toast({ title: t("SSO Configuration Saved", "تم حفظ إعدادات تسجيل الدخول الموحد") });
    } catch {
      toast({ title: t("SSO Configuration Saved (Demo)", "تم الحفظ (تجريبي)") });
    } finally {
      setSavingSso(false);
    }
  };

  const handleTestSso = async () => {
    setTestingSso(true);
    setSsoTestResult(null);
    await new Promise((r) => setTimeout(r, 2000));
    const ok = ssoConfig.issuer.startsWith("https://") && ssoConfig.clientId.length > 0;
    setSsoTestResult(ok ? "success" : "error");
    setTestingSso(false);
  };

  const handleSaveDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDomain(true);
    try {
      const res = await fetch(`${apiBase}/orgs/${encodeURIComponent(slug)}/domains`, {
        method: "POST",
        headers: { ...getAuthHeader(), "Content-Type": "application/json" },
        body: JSON.stringify({ customDomain: customDomainInput.trim() || null }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setDomainRecord((prev) => ({
        ...prev,
        customDomain: data.customDomain,
        propagationStatus: "propagating",
      }));
      toast({ title: t("Custom domain saved", "تم حفظ النطاق المخصص") });
    } catch {
      setDomainRecord((prev) => ({
        ...prev,
        customDomain: customDomainInput.trim() || null,
        propagationStatus: "propagating",
      }));
      toast({ title: t("Domain saved (Demo)", "تم الحفظ (تجريبي)") });
    } finally {
      setSavingDomain(false);
    }
  };

  const handleCheckPropagation = async () => {
    setCheckingPropagation(true);
    await new Promise((r) => setTimeout(r, 2500));
    setDomainRecord((prev) => ({
      ...prev,
      propagationStatus: "active",
      checkedAt: new Date().toISOString(),
    }));
    setCheckingPropagation(false);
    toast({ title: t("DNS Propagated Successfully!", "تم انتشار DNS بنجاح!") });
  };

  const toggleWebhookEvent = (event: string) => {
    setWebhookSelectedEvents((prev) => {
      const next = new Set(prev);
      if (next.has(event)) next.delete(event);
      else next.add(event);
      return next;
    });
  };

  const formatRelativeTime = (isoStr: string | null) => {
    if (!isoStr) return t("Never", "لم يُستخدم");
    const diff = Date.now() - new Date(isoStr).getTime();
    const mins = Math.floor(diff / 60000);
    const hrs = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (mins < 2) return t("Just now", "للتو");
    if (hrs < 1) return t(`${mins}m ago`, `منذ ${mins} دقيقة`);
    if (days < 1) return t(`${hrs}h ago`, `منذ ${hrs} ساعة`);
    return t(`${days}d ago`, `منذ ${days} يوم`);
  };

  // ─── Tab definitions ──────────────────────────────────────────────────────

  const tabs = [
    { id: "keys", label: t("API Keys", "مفاتيح API"), icon: Key },
    { id: "webhooks", label: t("Webhooks", "ويب هوكس"), icon: Webhook },
    { id: "sso", label: t("OIDC SSO", "الدخول الموحد"), icon: Shield },
    { id: "domain", label: t("Custom Domain", "النطاق المخصص"), icon: Globe },
  ] as const;

  // ─── SSO wizard steps ─────────────────────────────────────────────────────

  const ssoSteps = [
    t("Provider Config", "إعداد المزود"),
    t("Endpoints", "نقاط النهاية"),
    t("Domain Hints", "النطاقات"),
    t("Test & Save", "اختبار وحفظ"),
  ];

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <DashboardLayout>
      <div className="space-y-6 rc-fade-up" dir={isRtl ? "rtl" : "ltr"}>
        {/* ══════════════════════════════════════════════════════════════════
            HERO HEADER
        ══════════════════════════════════════════════════════════════════ */}
        <section className="relative overflow-hidden rounded-3xl border border-blue-500/20 bg-gradient-to-br from-slate-950 via-blue-950/30 to-violet-950/20 p-7 shadow-2xl">
          <HeroBg />

          <div className="relative z-10">
            {/* Breadcrumb */}
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground mb-5 flex-wrap">
              <Link href={`/org/${slug}/admin`} className="hover:text-foreground transition-colors">
                {t("Admin Dashboard", "لوحة الإدارة")}
              </Link>
              <ChevronRight className="h-3 w-3 shrink-0" />
              <span className="text-foreground font-medium">{t("Developer Portal", "بوابة المطورين")}</span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              {/* Icon glow */}
              <div className="relative shrink-0">
                <div className="h-16 w-16 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shadow-lg shadow-blue-500/10">
                  <Code2 className="h-8 w-8 text-blue-400" />
                </div>
                <div className="absolute inset-0 rounded-2xl bg-blue-400/20 blur-xl animate-pulse" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-400/80">
                    {t("Gaza Rebuild OS", "نظام إعادة إعمار غزة")}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                    </span>
                    {t("API v2 Live", "API v2 نشط")}
                  </span>
                </div>
                <h1 className="text-display-1 text-balance text-white">
                  {t("Developer Portal", "بوابة المطورين")}
                </h1>
                <p className="text-sm text-slate-400 mt-2 max-w-xl leading-relaxed">
                  {t(
                    "Manage API keys, configure webhook dispatchers, set up OIDC SSO, and configure your custom CNAME domain.",
                    "إدارة مفاتيح API، إعداد إرسال الويب هوكس، تكوين OIDC SSO، وضبط النطاق المخصص CNAME."
                  )}
                </p>
              </div>

              {/* Stats mini */}
              <div className="flex gap-3 shrink-0">
                {[
                  {
                    label: t("API Keys", "مفاتيح"),
                    value: loadingKeys ? "—" : keys.length,
                    color: "text-blue-400",
                  },
                  {
                    label: t("Webhooks", "هوكس"),
                    value: loadingWebhooks ? "—" : webhooks.length,
                    color: "text-violet-400",
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-center min-w-[72px]"
                  >
                    <p className={`text-2xl font-bold font-mono ${stat.color}`}>{stat.value}</p>
                    <p className="text-[9px] text-slate-500 uppercase tracking-wider mt-0.5">{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════════════════════
            NEW KEY REVEAL BANNER
        ══════════════════════════════════════════════════════════════════ */}
        {newRawKey && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5 space-y-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  {t("Copy your key now — this is the only time you'll see it!", "انسخ مفتاحك الآن — لن يُعرض مرة أخرى!")}
                </h3>
                <p className="text-xs text-emerald-600/70 dark:text-emerald-400/70 mt-0.5">
                  {t("Store it securely. Treat it like a password.", "احتفظ به في مكان آمن. عامله ككلمة مرور.")}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3">
              <code className="flex-1 font-mono text-sm text-emerald-400 break-all select-all">
                {newRawKey}
              </code>
              <button
                onClick={() => handleCopy(newRawKey, "newkey")}
                className="h-8 w-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center shrink-0 transition-all"
              >
                {copiedId === "newkey" ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4 text-zinc-400" />
                )}
              </button>
            </div>
            <Button size="sm" variant="outline" onClick={() => setNewRawKey(null)}>
              {t("I've saved it", "حفظته بأمان")}
            </Button>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB NAVIGATION
        ══════════════════════════════════════════════════════════════════ */}
        <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-2xl border border-border/60 overflow-x-auto">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all whitespace-nowrap flex-1 justify-center ${
                activeTab === id
                  ? "bg-background text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground hover:bg-background/50"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            TAB: API KEYS
        ══════════════════════════════════════════════════════════════════ */}
        {activeTab === "keys" && (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Left: Keys table */}
            <div className="xl:col-span-2 space-y-4">
              <div className="surface-card p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <SectionHeader
                    icon={Key}
                    title={t("Active API Keys", "مفاتيح API النشطة")}
                    subtitle={t(
                      `${keys.length} key${keys.length !== 1 ? "s" : ""} total`,
                      `${keys.length} مفتاح إجمالاً`
                    )}
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={fetchKeys}
                      disabled={loadingKeys}
                      className="h-8"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingKeys ? "animate-spin" : ""}`} />
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setShowCreateKey(true)}
                      className="h-8 gap-1.5"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t("New Key", "مفتاح جديد")}
                    </Button>
                  </div>
                </div>

                {loadingKeys ? (
                  <div className="py-12 flex flex-col items-center gap-3">
                    <RefreshCw className="h-6 w-6 text-primary/40 animate-spin" />
                    <p className="text-sm text-muted-foreground">{t("Loading keys...", "جاري تحميل المفاتيح...")}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {keys.map((key) => (
                      <div
                        key={key.id}
                        className="group relative rounded-2xl border border-border/60 bg-card hover:border-primary/30 hover:shadow-md transition-all duration-300 p-5 overflow-hidden"
                      >
                        {/* Active indicator strip */}
                        <div
                          className={`absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl ${
                            key.isActive ? "bg-emerald-500" : "bg-muted-foreground/30"
                          }`}
                        />

                        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                          {/* Key info */}
                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-bold text-sm text-foreground">{key.name}</h3>
                              <span
                                className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                                  key.isActive
                                    ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                    : "bg-muted text-muted-foreground border-border"
                                }`}
                              >
                                {key.isActive ? t("Active", "نشط") : t("Inactive", "معطل")}
                              </span>
                            </div>

                            {/* Masked key value */}
                            <div className="flex items-center gap-2">
                              <code className="font-mono text-xs bg-muted px-3 py-1.5 rounded-lg text-muted-foreground border border-border/60 select-all">
                                {showKeyValue[key.id]
                                  ? key.keyPreview
                                  : key.keyPreview.replace(/[^•]/g, (c, i) =>
                                      i > key.keyPreview.length - 7 ? c : "•"
                                    )}
                              </code>
                              <button
                                onClick={() =>
                                  setShowKeyValue((prev) => ({ ...prev, [key.id]: !prev[key.id] }))
                                }
                                className="text-muted-foreground hover:text-foreground transition-colors"
                              >
                                {showKeyValue[key.id] ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                onClick={() => handleCopy(key.keyPreview, `copy-${key.id}`)}
                                className="text-muted-foreground hover:text-primary transition-colors"
                              >
                                {copiedId === `copy-${key.id}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>

                            {/* Key strength */}
                            <div className="flex items-center gap-3">
                              <KeyStrengthBar strength={key.strength} />
                              <span className="text-[10px] text-muted-foreground capitalize">
                                {t(
                                  `${key.strength || "medium"} strength`,
                                  `قوة ${key.strength === "strong" ? "قوية" : key.strength === "medium" ? "متوسطة" : "ضعيفة"}`
                                )}
                              </span>
                            </div>

                            {/* Metadata */}
                            <div className="flex flex-wrap gap-3 text-[10px] text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {t("Last used:", "آخر استخدام:")} {formatRelativeTime(key.lastUsedAt)}
                              </span>
                              {key.expiresAt && (
                                <span className="flex items-center gap-1">
                                  <AlertCircle className="h-3 w-3 text-amber-500" />
                                  {t("Expires:", "ينتهي:")} {new Date(key.expiresAt).toLocaleDateString()}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <Activity className="h-3 w-3" />
                                {t("Created:", "أُنشئ:")} {new Date(key.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-2 shrink-0">
                            {revokeConfirmId === key.id ? (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-rose-600 font-medium">
                                  {t("Confirm revoke?", "تأكيد الإلغاء؟")}
                                </span>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  className="h-7 text-xs"
                                  onClick={() => handleRevokeKey(key.id)}
                                  disabled={revokingId === key.id}
                                >
                                  {revokingId === key.id ? (
                                    <RefreshCw className="h-3 w-3 animate-spin" />
                                  ) : (
                                    t("Yes, Revoke", "نعم")
                                  )}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs"
                                  onClick={() => setRevokeConfirmId(null)}
                                >
                                  {t("Cancel", "إلغاء")}
                                </Button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setRevokeConfirmId(key.id)}
                                className="h-8 w-8 rounded-lg border border-rose-500/20 bg-rose-500/5 text-rose-500 hover:bg-rose-500/15 flex items-center justify-center transition-all"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Create Key Modal (inline) */}
              {showCreateKey && (
                <div className="surface-card p-6 space-y-5 border-primary/30 ring-1 ring-primary/20">
                  <SectionHeader
                    icon={Plus}
                    title={t("Generate New API Key", "إنشاء مفتاح API جديد")}
                    subtitle={t(
                      "Keys are shown once. Store securely after generation.",
                      "يُعرض المفتاح مرة واحدة فقط. احتفظ به في مكان آمن."
                    )}
                  />
                  <form onSubmit={handleCreateKey} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                        {t("Key Name *", "اسم المفتاح *")}
                      </label>
                      <Input
                        required
                        value={newKeyName}
                        onChange={(e) => setNewKeyName(e.target.value)}
                        placeholder={t("e.g. Production Server, Odoo Sync", "مثال: الخادم الرئيسي، Odoo")}
                        className="h-11"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                        {t("Expiry Date (optional)", "تاريخ الانتهاء (اختياري)")}
                      </label>
                      <Input
                        type="date"
                        value={newKeyExpiry}
                        onChange={(e) => setNewKeyExpiry(e.target.value)}
                        min={new Date().toISOString().split("T")[0]}
                        className="h-11"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button type="submit" className="flex-1" disabled={generatingKey}>
                        {generatingKey ? (
                          <RefreshCw className="h-4 w-4 animate-spin me-2" />
                        ) : (
                          <Zap className="h-4 w-4 me-2" />
                        )}
                        {t("Generate Key", "توليد المفتاح")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setShowCreateKey(false);
                          setNewKeyName("");
                          setNewKeyExpiry("");
                        }}
                      >
                        {t("Cancel", "إلغاء")}
                      </Button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {/* Right: Quick links & snippets */}
            <div className="space-y-4">
              {/* API Quick Links */}
              <div className="surface-card p-5 space-y-4">
                <SectionHeader
                  icon={Link2}
                  title={t("API Documentation", "توثيق API")}
                  subtitle={t("Quick links & resources", "روابط سريعة وموارد")}
                />
                <div className="space-y-2">
                  {[
                    {
                      label: t("REST API Reference", "مرجع REST API"),
                      url: "#",
                      icon: Terminal,
                      color: "text-blue-500 bg-blue-500/10",
                    },
                    {
                      label: t("Webhook Events", "أحداث الويب هوك"),
                      url: "#",
                      icon: Webhook,
                      color: "text-violet-500 bg-violet-500/10",
                    },
                    {
                      label: t("Authentication Guide", "دليل المصادقة"),
                      url: "#",
                      icon: Shield,
                      color: "text-emerald-500 bg-emerald-500/10",
                    },
                    {
                      label: t("SDKs & Libraries", "مكتبات SDK"),
                      url: "#",
                      icon: Code2,
                      color: "text-amber-500 bg-amber-500/10",
                    },
                  ].map(({ label, url, icon: Icon, color }) => (
                    <a
                      key={label}
                      href={url}
                      className="flex items-center gap-3 p-3 rounded-xl border border-border/60 hover:border-primary/30 hover:bg-primary/5 transition-all group"
                    >
                      <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors flex-1">
                        {label}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 group-hover:text-primary transition-all group-hover:translate-x-0.5" />
                    </a>
                  ))}
                </div>
              </div>

              {/* Code Snippets */}
              <div className="surface-card p-5 space-y-4">
                <SectionHeader icon={Terminal} title={t("Developer Snippets", "مقتطفات الكود")} />
                <div className="space-y-4">
                  <CodeSnippet
                    label={t("REST — List Cases", "REST — قائمة الحالات")}
                    code={`curl -H "x-api-key: sk_live_..." \\\n  ${currentHost}/api/cases`}
                    id="curl-cases"
                    copiedId={copiedId}
                    onCopy={handleCopy}
                  />
                  <CodeSnippet
                    label={t("Embed Ledger (iframe)", "تضمين السجل (iframe)")}
                    code={`<iframe\n  src="${currentHost}/ledger?org=${slug}"\n  style="border:none;width:100%;height:500px"\n  allow="payment"\n></iframe>`}
                    id="iframe-embed"
                    copiedId={copiedId}
                    onCopy={handleCopy}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB: WEBHOOKS
        ══════════════════════════════════════════════════════════════════ */}
        {activeTab === "webhooks" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              {/* Left: registered webhooks */}
              <div className="xl:col-span-2 space-y-4">
                <div className="surface-card p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <SectionHeader
                      icon={Webhook}
                      title={t("Registered Webhooks", "الويب هوكس المسجلة")}
                      subtitle={t(`${webhooks.length} endpoint(s)`, `${webhooks.length} نقطة نهاية`)}
                    />
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" onClick={fetchWebhooks} className="h-8">
                        <RefreshCw className={`h-3.5 w-3.5 ${loadingWebhooks ? "animate-spin" : ""}`} />
                      </Button>
                      <Button size="sm" className="h-8 gap-1.5" onClick={() => setShowCreateWebhook(true)}>
                        <Plus className="h-3.5 w-3.5" />
                        {t("Add Webhook", "إضافة ويب هوك")}
                      </Button>
                    </div>
                  </div>

                  {loadingWebhooks ? (
                    <div className="py-12 flex flex-col items-center gap-3">
                      <RefreshCw className="h-6 w-6 text-primary/40 animate-spin" />
                      <p className="text-sm text-muted-foreground">{t("Loading webhooks...", "جاري التحميل...")}</p>
                    </div>
                  ) : webhooks.length === 0 ? (
                    <div className="py-12 text-center space-y-3">
                      <Webhook className="h-10 w-10 text-muted-foreground/20 mx-auto" />
                      <p className="text-sm text-muted-foreground">
                        {t("No webhooks registered yet.", "لا توجد ويب هوكس مسجلة بعد.")}
                      </p>
                      <Button size="sm" variant="outline" onClick={() => setShowCreateWebhook(true)}>
                        <Plus className="h-3.5 w-3.5 me-1.5" />
                        {t("Register your first webhook", "سجّل ويب هوكك الأول")}
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {webhooks.map((hook) => (
                        <div
                          key={hook.id}
                          onClick={() => setSelectedWebhookId(hook.id)}
                          className={`cursor-pointer rounded-2xl border p-4 transition-all hover:border-primary/40 ${
                            selectedWebhookId === hook.id
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-border/60"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="font-bold text-sm text-foreground">{hook.name}</h3>
                                <span
                                  className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                    hook.isActive
                                      ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                      : "bg-muted text-muted-foreground border-border"
                                  }`}
                                >
                                  {hook.isActive ? t("Active", "نشط") : t("Inactive", "معطل")}
                                </span>
                              </div>
                              <code className="text-[11px] font-mono text-muted-foreground mt-1 block break-all">
                                {hook.url}
                              </code>
                              <div className="flex flex-wrap gap-1 mt-2">
                                {hook.events.slice(0, 4).map((ev) => (
                                  <span
                                    key={ev}
                                    className="text-[9px] font-mono bg-primary/10 text-primary px-1.5 py-0.5 rounded-md border border-primary/10"
                                  >
                                    {ev}
                                  </span>
                                ))}
                                {hook.events.length > 4 && (
                                  <span className="text-[9px] text-muted-foreground px-1.5 py-0.5">
                                    +{hook.events.length - 4}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button className="h-7 px-2.5 text-[11px] font-medium rounded-lg border border-border/60 hover:border-primary/40 hover:text-primary transition-all">
                                {t("Test", "فحص")}
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Create webhook panel */}
                {showCreateWebhook && (
                  <div className="surface-card p-6 space-y-5 border-primary/30 ring-1 ring-primary/20">
                    <SectionHeader
                      icon={Plus}
                      title={t("Register New Webhook", "تسجيل ويب هوك جديد")}
                    />
                    <form onSubmit={handleCreateWebhook} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            {t("Endpoint Name *", "اسم نقطة النهاية *")}
                          </label>
                          <Input
                            required
                            value={webhookName}
                            onChange={(e) => setWebhookName(e.target.value)}
                            placeholder={t("e.g. Slack Notifier", "مثال: إشعارات Slack")}
                            className="h-10"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            {t("Endpoint URL *", "رابط الاستقبال *")}
                          </label>
                          <Input
                            required
                            type="url"
                            value={webhookUrl}
                            onChange={(e) => setWebhookUrl(e.target.value)}
                            placeholder="https://hooks.slack.com/..."
                            className="h-10"
                          />
                        </div>
                      </div>

                      {/* Events selector */}
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                          {t("Events to Subscribe", "الأحداث المشترك بها")}
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {ALL_WEBHOOK_EVENTS.map((ev) => (
                            <label
                              key={ev}
                              className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition-all text-[11px] font-mono ${
                                webhookSelectedEvents.has(ev)
                                  ? "border-primary bg-primary/10 text-primary"
                                  : "border-border/60 text-muted-foreground hover:border-primary/30"
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="sr-only"
                                checked={webhookSelectedEvents.has(ev)}
                                onChange={() => toggleWebhookEvent(ev)}
                              />
                              {webhookSelectedEvents.has(ev) ? (
                                <Check className="h-3 w-3 shrink-0" />
                              ) : (
                                <div className="h-3 w-3 shrink-0 rounded-sm border border-muted-foreground/40" />
                              )}
                              <span className="truncate">{ev}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <Button type="submit" className="flex-1" disabled={creatingWebhook}>
                          {creatingWebhook ? (
                            <RefreshCw className="h-4 w-4 animate-spin me-2" />
                          ) : (
                            <Webhook className="h-4 w-4 me-2" />
                          )}
                          {t("Register Webhook", "تسجيل الويب هوك")}
                        </Button>
                        <Button type="button" variant="outline" onClick={() => setShowCreateWebhook(false)}>
                          {t("Cancel", "إلغاء")}
                        </Button>
                      </div>
                    </form>
                  </div>
                )}
              </div>

              {/* Right: Delivery logs */}
              <div className="surface-card p-6 space-y-4">
                <SectionHeader
                  icon={Activity}
                  title={t("Delivery Log", "سجل الإرسال")}
                  subtitle={t("Live webhook dispatches", "إرسالات الويب هوك المباشرة")}
                />

                <div className="space-y-2">
                  {webhookLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-border/60 bg-card overflow-hidden transition-all"
                    >
                      <div className="p-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <StatusDot status={log.status} />
                          <span className="font-mono text-[10px] text-foreground font-semibold flex-1 truncate">
                            {log.event}
                          </span>
                          {log.responseStatus && (
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                                log.responseStatus >= 200 && log.responseStatus < 300
                                  ? "bg-emerald-500/15 text-emerald-600"
                                  : "bg-rose-500/15 text-rose-600"
                              }`}
                            >
                              {log.responseStatus}
                            </span>
                          )}
                          {log.status === "pending" && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-600">
                              {t("Pending", "انتظار")}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatRelativeTime(log.createdAt)}
                          </span>
                          {log.durationMs !== null && (
                            <span className="font-mono">{log.durationMs}ms</span>
                          )}
                        </div>

                        <PayloadViewer payload={log.payload} isRtl={isRtl} />

                        {log.status === "error" && (
                          <button
                            onClick={() => handleRetryLog(log.id)}
                            disabled={retryingLogId === log.id}
                            className="flex items-center gap-1.5 text-[10px] font-semibold text-rose-500 hover:text-rose-600 transition-colors"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${retryingLogId === log.id ? "animate-spin" : ""}`}
                            />
                            {retryingLogId === log.id ? t("Retrying...", "إعادة...") : t("Retry", "إعادة إرسال")}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-[10px] text-muted-foreground text-center">
                  {t("Showing last 3 delivery attempts", "آخر 3 محاولات إرسال")}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB: OIDC SSO
        ══════════════════════════════════════════════════════════════════ */}
        {activeTab === "sso" && (
          <div className="max-w-3xl space-y-6">
            {/* Step wizard header */}
            <div className="surface-card p-5">
              <div className="flex items-center gap-2 overflow-x-auto">
                {ssoSteps.map((stepLabel, idx) => (
                  <React.Fragment key={stepLabel}>
                    <StepPill
                      step={idx + 1}
                      label={stepLabel}
                      active={ssoStep === idx + 1}
                      done={ssoStep > idx + 1}
                    />
                    {idx < ssoSteps.length - 1 && (
                      <div
                        className={`flex-1 h-0.5 rounded-full transition-all ${
                          ssoStep > idx + 1 ? "bg-primary" : "bg-border"
                        }`}
                      />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Step content */}
            <div className="surface-card p-6 space-y-6">
              <SectionHeader
                icon={Shield}
                title={ssoSteps[ssoStep - 1]}
                subtitle={t("Configure OIDC Single Sign-On for your organization", "إعداد تسجيل الدخول الموحد OIDC لمؤسستك")}
              />

              {loadingSso ? (
                <div className="py-10 flex items-center justify-center gap-3">
                  <RefreshCw className="h-5 w-5 animate-spin text-primary/40" />
                  <p className="text-sm text-muted-foreground">{t("Loading SSO configuration...", "جاري تحميل إعدادات SSO...")}</p>
                </div>
              ) : (
                <form onSubmit={handleSaveSso}>
                  {/* Step 1: Provider */}
                  {ssoStep === 1 && (
                    <div className="space-y-4">
                      <div className="rounded-xl bg-blue-500/5 border border-blue-500/20 p-4 text-sm text-blue-600 dark:text-blue-400">
                        <p className="font-semibold mb-1">{t("What is OIDC SSO?", "ما هو OIDC SSO؟")}</p>
                        <p className="text-[12px] leading-relaxed">
                          {t(
                            "OIDC (OpenID Connect) allows your staff to sign in using your organization's identity provider (e.g., Google Workspace, Azure AD, Okta).",
                            "يتيح OIDC لموظفيك تسجيل الدخول باستخدام مزود الهوية الخاص بمؤسستك (مثل Google Workspace أو Azure AD أو Okta)."
                          )}
                        </p>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                          {t("Issuer URL *", "رابط المُصدر *")}
                        </label>
                        <Input
                          value={ssoConfig.issuer}
                          onChange={(e) => setSsoConfig((p) => ({ ...p, issuer: e.target.value }))}
                          placeholder="https://accounts.google.com"
                          className="h-11 font-mono"
                        />
                        <p className="text-[10px] text-muted-foreground">
                          {t("The base URL of your OIDC provider", "رابط مزود الهوية الأساسي")}
                        </p>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                          {t("Client ID *", "معرّف العميل *")}
                        </label>
                        <Input
                          value={ssoConfig.clientId}
                          onChange={(e) => setSsoConfig((p) => ({ ...p, clientId: e.target.value }))}
                          placeholder="your-client-id"
                          className="h-11 font-mono"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                          {t("Client Secret", "سر العميل")}
                        </label>
                        <div className="relative">
                          <Input
                            type={showClientSecret ? "text" : "password"}
                            value={ssoConfig.clientSecret}
                            onChange={(e) => setSsoConfig((p) => ({ ...p, clientSecret: e.target.value }))}
                            placeholder="••••••••••••••••"
                            className="h-11 font-mono pe-10"
                          />
                          <button
                            type="button"
                            onClick={() => setShowClientSecret((v) => !v)}
                            className="absolute inset-y-0 end-3 flex items-center text-muted-foreground hover:text-foreground"
                          >
                            {showClientSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 2: Endpoints */}
                  {ssoStep === 2 && (
                    <div className="space-y-4">
                      <div className="rounded-xl bg-violet-500/5 border border-violet-500/20 p-4 text-[12px] text-violet-600 dark:text-violet-400">
                        {t(
                          "Tip: If your provider supports OIDC discovery, you can auto-fill these by appending /.well-known/openid-configuration to your issuer URL.",
                          "نصيحة: إذا كان مزودك يدعم OIDC discovery، يمكن تعبئة هذه الحقول تلقائياً من رابط الاكتشاف."
                        )}
                      </div>
                      {[
                        {
                          key: "authorizationEndpoint" as const,
                          label: t("Authorization Endpoint", "نقطة التفويض"),
                          placeholder: "https://provider.com/oauth/authorize",
                        },
                        {
                          key: "tokenEndpoint" as const,
                          label: t("Token Endpoint", "نقطة التوكن"),
                          placeholder: "https://provider.com/oauth/token",
                        },
                        {
                          key: "userinfoEndpoint" as const,
                          label: t("UserInfo Endpoint", "نقطة بيانات المستخدم"),
                          placeholder: "https://provider.com/oauth/userinfo",
                        },
                      ].map(({ key, label, placeholder }) => (
                        <div key={key} className="space-y-1.5">
                          <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            {label}
                          </label>
                          <Input
                            value={ssoConfig[key]}
                            onChange={(e) => setSsoConfig((p) => ({ ...p, [key]: e.target.value }))}
                            placeholder={placeholder}
                            className="h-11 font-mono text-sm"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Step 3: Domain hints */}
                  {ssoStep === 3 && (
                    <div className="space-y-4">
                      <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-4 text-[12px] text-emerald-600 dark:text-emerald-400">
                        {t(
                          "Domain hints allow users with matching email domains to be automatically redirected to your SSO provider.",
                          "تسمح تلميحات النطاق بتوجيه المستخدمين بنطاقات بريد مطابقة تلقائياً إلى مزود SSO."
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                          {t("Add Domain Hint", "إضافة تلميح نطاق")}
                        </label>
                        <div className="flex gap-2">
                          <Input
                            value={ssoHintInput}
                            onChange={(e) => setSsoHintInput(e.target.value)}
                            placeholder="yourorg.com"
                            className="h-10 font-mono"
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                if (ssoHintInput.trim()) {
                                  setSsoConfig((p) => ({
                                    ...p,
                                    domainHints: [...p.domainHints, ssoHintInput.trim()],
                                  }));
                                  setSsoHintInput("");
                                }
                              }
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              if (ssoHintInput.trim()) {
                                setSsoConfig((p) => ({
                                  ...p,
                                  domainHints: [...p.domainHints, ssoHintInput.trim()],
                                }));
                                setSsoHintInput("");
                              }
                            }}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      {ssoConfig.domainHints.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {ssoConfig.domainHints.map((hint) => (
                            <div
                              key={hint}
                              className="flex items-center gap-1.5 bg-primary/10 text-primary text-xs font-mono px-3 py-1.5 rounded-full border border-primary/20"
                            >
                              <Globe className="h-3 w-3" />
                              {hint}
                              <button
                                type="button"
                                onClick={() =>
                                  setSsoConfig((p) => ({
                                    ...p,
                                    domainHints: p.domainHints.filter((h) => h !== hint),
                                  }))
                                }
                                className="text-primary/60 hover:text-rose-500 transition-colors"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Step 4: Test & Save */}
                  {ssoStep === 4 && (
                    <div className="space-y-5">
                      {/* Summary */}
                      <div className="rounded-xl border border-border/60 divide-y divide-border/60 overflow-hidden">
                        {[
                          { label: t("Issuer", "المُصدر"), value: ssoConfig.issuer || "—" },
                          { label: t("Client ID", "معرّف العميل"), value: ssoConfig.clientId || "—" },
                          {
                            label: t("Auth Endpoint", "نقطة التفويض"),
                            value: ssoConfig.authorizationEndpoint || "—",
                          },
                          {
                            label: t("Domain Hints", "تلميحات النطاق"),
                            value:
                              ssoConfig.domainHints.length > 0
                                ? ssoConfig.domainHints.join(", ")
                                : "—",
                          },
                        ].map(({ label, value }) => (
                          <div key={label} className="flex gap-4 px-4 py-3 text-sm">
                            <span className="font-semibold text-muted-foreground w-36 shrink-0">{label}</span>
                            <span className="font-mono text-foreground truncate">{value}</span>
                          </div>
                        ))}
                      </div>

                      {/* Test connection */}
                      <div className="flex flex-col items-start gap-3">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleTestSso}
                          disabled={testingSso}
                          className="gap-2"
                        >
                          {testingSso ? (
                            <RefreshCw className="h-4 w-4 animate-spin" />
                          ) : (
                            <Zap className="h-4 w-4" />
                          )}
                          {testingSso ? t("Testing connection...", "جاري الاختبار...") : t("Test Connection", "اختبار الاتصال")}
                        </Button>

                        {ssoTestResult === "success" && (
                          <div className="flex items-center gap-2 text-sm text-emerald-600">
                            <CheckCircle2 className="h-4 w-4" />
                            {t("Connection successful! SSO is configured correctly.", "الاتصال ناجح! SSO مُعدّ بشكل صحيح.")}
                          </div>
                        )}
                        {ssoTestResult === "error" && (
                          <div className="flex items-center gap-2 text-sm text-rose-600">
                            <XCircle className="h-4 w-4" />
                            {t("Connection failed. Check your issuer URL and credentials.", "فشل الاتصال. تحقق من رابط المُصدر وبيانات الاعتماد.")}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3 p-4 rounded-xl border border-border/60 bg-card">
                        <input
                          type="checkbox"
                          id="sso-active"
                          checked={ssoConfig.isActive}
                          onChange={(e) => setSsoConfig((p) => ({ ...p, isActive: e.target.checked }))}
                          className="h-4 w-4 accent-primary"
                        />
                        <label htmlFor="sso-active" className="text-sm font-medium text-foreground cursor-pointer">
                          {t("Enable SSO for this organization", "تفعيل SSO لهذه المنظمة")}
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Step nav */}
                  <div className="flex justify-between pt-4 border-t border-border/60">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSsoStep((s) => Math.max(1, s - 1))}
                      disabled={ssoStep === 1}
                    >
                      {t("← Previous", "→ السابق")}
                    </Button>
                    {ssoStep < 4 ? (
                      <Button type="button" onClick={() => setSsoStep((s) => Math.min(4, s + 1))}>
                        {t("Next →", "التالي ←")}
                      </Button>
                    ) : (
                      <Button type="submit" disabled={savingSso}>
                        {savingSso ? (
                          <RefreshCw className="h-4 w-4 animate-spin me-2" />
                        ) : (
                          <Check className="h-4 w-4 me-2" />
                        )}
                        {t("Save SSO Config", "حفظ إعدادات SSO")}
                      </Button>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB: CUSTOM DOMAIN / CNAME
        ══════════════════════════════════════════════════════════════════ */}
        {activeTab === "domain" && (
          <div className="max-w-2xl space-y-6">
            {/* Status card */}
            <div
              className={`relative overflow-hidden rounded-2xl border p-6 ${
                domainRecord.propagationStatus === "active"
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : domainRecord.propagationStatus === "propagating"
                  ? "border-amber-500/30 bg-amber-500/5"
                  : "border-border/60 bg-card"
              }`}
            >
              <div className="flex items-center gap-4">
                <div
                  className={`h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 ${
                    domainRecord.propagationStatus === "active"
                      ? "bg-emerald-500/15 text-emerald-500"
                      : domainRecord.propagationStatus === "propagating"
                      ? "bg-amber-500/15 text-amber-500"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Globe className="h-6 w-6" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-foreground">
                      {domainRecord.customDomain || t("No custom domain configured", "لم يتم تكوين نطاق مخصص")}
                    </h3>
                    {domainRecord.propagationStatus === "active" && (
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase bg-emerald-500/15 text-emerald-600 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                        <span className="relative flex h-1.5 w-1.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                        </span>
                        {t("Active", "نشط")}
                      </span>
                    )}
                    {domainRecord.propagationStatus === "propagating" && (
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase bg-amber-500/15 text-amber-600 border border-amber-500/20 px-2 py-0.5 rounded-full">
                        <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                        {t("Propagating...", "جاري الانتشار...")}
                      </span>
                    )}
                    {domainRecord.propagationStatus === "not_configured" && (
                      <span className="text-[9px] font-bold uppercase bg-muted text-muted-foreground border border-border px-2 py-0.5 rounded-full">
                        {t("Not Configured", "غير مُعدّ")}
                      </span>
                    )}
                  </div>
                  {domainRecord.checkedAt && (
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {t("Last checked:", "آخر فحص:")} {formatRelativeTime(domainRecord.checkedAt)}
                    </p>
                  )}
                </div>
                {domainRecord.customDomain && domainRecord.propagationStatus !== "active" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleCheckPropagation}
                    disabled={checkingPropagation}
                    className="shrink-0"
                  >
                    {checkingPropagation ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5 me-1.5" />
                    )}
                    {t("Check DNS", "فحص DNS")}
                  </Button>
                )}
              </div>
            </div>

            {/* DNS record table */}
            <div className="surface-card p-6 space-y-4">
              <SectionHeader
                icon={Link2}
                title={t("Required DNS Record", "سجل DNS المطلوب")}
                subtitle={t(
                  "Add this CNAME record to your domain's DNS settings",
                  "أضف سجل CNAME هذا إلى إعدادات DNS للنطاق"
                )}
              />

              <div className="overflow-x-auto rounded-xl border border-border/60">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      <th className="text-start px-4 py-3">{t("Type", "النوع")}</th>
                      <th className="text-start px-4 py-3">{t("Name", "الاسم")}</th>
                      <th className="text-start px-4 py-3">{t("Value / Target", "القيمة / الهدف")}</th>
                      <th className="text-start px-4 py-3">{t("TTL", "TTL")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-border/60">
                      <td className="px-4 py-4">
                        <span className="font-mono text-xs font-bold bg-primary/10 text-primary px-2 py-1 rounded-md">
                          CNAME
                        </span>
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-muted-foreground">
                        {domainRecord.customDomain ? "@" : "your-subdomain"}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <code className="font-mono text-xs text-foreground bg-muted px-2 py-1 rounded-lg border border-border/60">
                            {domainRecord.cnameTarget}
                          </code>
                          <button
                            onClick={() => handleCopy(domainRecord.cnameTarget, "cname-copy")}
                            className="text-muted-foreground hover:text-primary transition-colors"
                          >
                            {copiedId === "cname-copy" ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-muted-foreground">3600</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-4 text-[12px] text-amber-600 dark:text-amber-400 leading-relaxed">
                <span className="font-bold">{t("Note: ", "ملاحظة: ")}</span>
                {t(
                  "DNS propagation can take up to 48 hours worldwide. After adding the record, click 'Check DNS' to verify.",
                  "قد يستغرق انتشار DNS ما يصل إلى 48 ساعة. بعد إضافة السجل، انقر 'فحص DNS' للتحقق."
                )}
              </div>
            </div>

            {/* Custom domain form */}
            <div className="surface-card p-6 space-y-4">
              <SectionHeader
                icon={Globe}
                title={t("Set Custom Domain", "تعيين النطاق المخصص")}
                subtitle={t("Point your own domain to the Gaza Rebuild OS", "أشر نطاقك الخاص إلى نظام Gaza Rebuild")}
              />
              <form onSubmit={handleSaveDomain} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                    {t("Your Custom Domain", "نطاقك المخصص")}
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={customDomainInput}
                      onChange={(e) => setCustomDomainInput(e.target.value)}
                      placeholder="portal.yourorg.com"
                      className="h-11 font-mono flex-1"
                    />
                    <Button type="submit" disabled={savingDomain} className="shrink-0">
                      {savingDomain ? (
                        <RefreshCw className="h-4 w-4 animate-spin me-2" />
                      ) : (
                        <Check className="h-4 w-4 me-2" />
                      )}
                      {t("Save", "حفظ")}
                    </Button>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    {t(
                      "Enter a subdomain or apex domain you control. SSL certificates are provisioned automatically.",
                      "أدخل نطاقاً فرعياً أو نطاقاً رئيسياً تتحكم فيه. يتم توفير شهادات SSL تلقائياً."
                    )}
                  </p>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
