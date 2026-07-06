import { useEffect, useMemo, useState } from "react";
import { useSearch } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";
import { useLanguage } from "@/lib/i18n";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollText, AlertTriangle } from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

// Defense-in-depth: a challenge's evidenceUrl is submitted anonymously and
// rendered here as a clickable <a href>. A javascript:/data:/vbscript: URL
// would run in the viewer's session (token theft). Only bind http(s) URLs to
// href; render unsafe values as plain text instead.
function isSafeHttpUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const u = new URL(value, window.location.origin);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

interface AuditItem {
  id: string;
  action: string;
  description: { ar: string; en: string } | null;
  role: { ar: string; en: string };
  createdAt: string;
  metadata: unknown;
}

interface ChallengeItem {
  id: string;
  metricKey: string;
  claimedValue: string | null;
  challengeText: string;
  evidenceUrl: string | null;
  submitterInitial: string | null;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  resolutionNoteAr: string | null;
  resolutionNoteEn: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  open: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  under_review: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  resolved_corrected: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  resolved_unchanged: "bg-gray-500/15 text-gray-700 dark:text-gray-300 border-gray-500/30",
  dismissed: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
};

const STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  open: { ar: "مَفتوح", en: "Open" },
  under_review: { ar: "قَيد المُراجَعة", en: "Under review" },
  resolved_corrected: { ar: "مَحلول — صُحِّح", en: "Resolved — corrected" },
  resolved_unchanged: { ar: "مَحلول — بِلا تَغيير", en: "Resolved — unchanged" },
  dismissed: { ar: "مَرفوض", en: "Dismissed" },
};

function useQueryParam(name: string): string {
  const search = useSearch();
  return useMemo(() => {
    const params = new URLSearchParams(search);
    return params.get(name) ?? "";
  }, [search, name]);
}

export default function TrustAudit() {
  const { isRtl } = useLanguage();
  const initialTab = useQueryParam("tab") === "challenges" ? "challenges" : "audit";
  const [tab, setTab] = useState<string>(initialTab);

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
          <PageHeader
            className="mb-4"
            crumbs={[
              { label: isRtl ? "الرئيسية" : "Home", href: "/" },
              { label: isRtl ? "غُرفة الثِّقة" : "Trust Room", href: "/trust" },
              { label: isRtl ? "السِّجِلّ العَلَنيّ" : "Public ledger" },
            ]}
          />
          <h1 className="text-display-2 text-balance text-foreground">
            {isRtl ? "السِّجِلّ العَلَنيّ" : "Public ledger"}
          </h1>
          <p className="mt-3 text-base text-muted-foreground max-w-2xl leading-relaxed">
            {isRtl
              ? "كُلّ إِجراء عَلى المِنَصّة يَظهَر هُنا — مُجَهَّلًا. الاِعتِراضات العامّة عَلى أَرقامِنا تَظهَر في تَبويب مُستَقِلّ، مَع قَرارِنا."
              : "Every platform action appears here — anonymized. Public challenges to our numbers appear in their own tab, with our decision."}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10">
        <div className="container mx-auto max-w-6xl">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="audit" data-testid="tab-audit">
                <ScrollText className="h-4 w-4 me-1.5" aria-hidden />
                {isRtl ? "السِّجِلّ" : "Audit log"}
              </TabsTrigger>
              <TabsTrigger value="challenges" data-testid="tab-challenges">
                <AlertTriangle className="h-4 w-4 me-1.5" aria-hidden />
                {isRtl ? "الاِعتِراضات" : "Challenges"}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="audit" className="mt-6">
              <AuditTab />
            </TabsContent>
            <TabsContent value="challenges" className="mt-6">
              <ChallengesTab />
            </TabsContent>
          </Tabs>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function AuditTab() {
  const { isRtl } = useLanguage();
  const [items, setItems] = useState<AuditItem[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [action, setAction] = useState<string>("__all__");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (action && action !== "__all__") params.set("action", action);
    fetch(`${API_BASE}/trust/audit?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "load_failed");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, pageSize, action]);

  const distinctActions = useMemo(() => {
    const set = new Set(items.map((i) => i.action));
    return Array.from(set).sort();
  }, [items]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Select value={action} onValueChange={(v) => { setPage(1); setAction(v); }}>
          <SelectTrigger className="w-64" data-testid="audit-action-filter" aria-label={isRtl ? "تَصفِية حَسَب الإِجراء" : "Filter by action"}>
            <SelectValue placeholder={isRtl ? "كُلّ الإِجراءات" : "All actions"} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">{isRtl ? "كُلّ الإِجراءات" : "All actions"}</SelectItem>
            {distinctActions.map((a) => (
              <SelectItem key={a} value={a}>{a}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 mb-4 text-sm text-red-700 dark:text-red-300">
          {isRtl ? "تَعَذَّرَ تَحميل السِّجِلّ." : "Could not load audit log."}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-start">{isRtl ? "الوَقت" : "Time"}</th>
              <th className="px-4 py-3 text-start">{isRtl ? "الإِجراء" : "Action"}</th>
              <th className="px-4 py-3 text-start">{isRtl ? "الدَّور" : "Role"}</th>
              <th className="px-4 py-3 text-start">{isRtl ? "وَصف" : "Summary"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {loading ? (
              <tr><td colSpan={4} className="px-4 py-12 text-center text-sm text-muted-foreground">{isRtl ? "جارٍ التَحميل…" : "Loading…"}</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-12 text-center text-sm text-muted-foreground">{isRtl ? "لا سِجِلّات." : "No entries."}</td></tr>
            ) : items.map((it) => (
              <tr key={it.id} data-testid={`audit-row-${it.id}`}>
                <td className="px-4 py-2.5 whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                  {new Date(it.createdAt).toLocaleString(isRtl ? "ar" : "en")}
                </td>
                <td className="px-4 py-2.5 font-mono text-xs text-foreground">{it.action}</td>
                <td className="px-4 py-2.5 text-xs">
                  <Badge variant="outline">{isRtl ? it.role.ar : it.role.en}</Badge>
                </td>
                <td className="px-4 py-2.5 text-foreground/80 max-w-md truncate">{it.description ? (isRtl ? it.description.ar : it.description.en) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
        <span>{isRtl ? `الإِجمالي: ${total}` : `Total: ${total}`}</span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            data-testid="audit-prev"
          >
            {isRtl ? "السَّابِق" : "Prev"}
          </Button>
          <span>{page} / {totalPages}</span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
            data-testid="audit-next"
          >
            {isRtl ? "التَّالي" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ChallengesTab() {
  const { isRtl } = useLanguage();
  const [items, setItems] = useState<ChallengeItem[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<string>("__all__");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (status && status !== "__all__") params.set("status", status);
    fetch(`${API_BASE}/trust/challenges?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "load_failed");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, pageSize, status]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Select value={status} onValueChange={(v) => { setPage(1); setStatus(v); }}>
          <SelectTrigger className="w-64" data-testid="challenges-status-filter" aria-label={isRtl ? "تَصفِية حَسَب الحالة" : "Filter by status"}>
            <SelectValue placeholder={isRtl ? "كُلّ الحالات" : "All statuses"} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">{isRtl ? "كُلّ الحالات" : "All statuses"}</SelectItem>
            {Object.keys(STATUS_LABELS).map((s) => (
              <SelectItem key={s} value={s}>{isRtl ? STATUS_LABELS[s].ar : STATUS_LABELS[s].en}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3 mb-4 text-sm text-red-700 dark:text-red-300">
          {isRtl ? "تَعَذَّرَ تَحميل الاِعتِراضات." : "Could not load challenges."}
        </div>
      )}

      <div className="space-y-3">
        {loading ? (
          <p className="text-sm text-muted-foreground py-12 text-center">{isRtl ? "جارٍ التَحميل…" : "Loading…"}</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground py-12 text-center">{isRtl ? "لا اِعتِراضات بَعد." : "No challenges yet."}</p>
        ) : items.map((c) => {
          const sLabel = STATUS_LABELS[c.status] ?? { ar: c.status, en: c.status };
          const note = isRtl ? c.resolutionNoteAr : c.resolutionNoteEn;
          return (
            <article
              key={c.id}
              className="rounded-2xl border bg-card p-4 sm:p-5"
              data-testid={`challenge-${c.id}`}
            >
              <header className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <div className="text-xs text-muted-foreground font-mono">{c.metricKey}</div>
                  {c.claimedValue && (
                    <div className="text-sm text-foreground mt-1">
                      <span className="text-muted-foreground">{isRtl ? "القيمة المُقتَرَحة: " : "Claimed: "}</span>
                      <span className="font-semibold">{c.claimedValue}</span>
                    </div>
                  )}
                </div>
                <Badge variant="outline" className={`border ${STATUS_COLORS[c.status] ?? ""}`}>
                  {isRtl ? sLabel.ar : sLabel.en}
                </Badge>
              </header>
              <p className="text-sm text-foreground/90 leading-relaxed line-clamp-3">{c.challengeText}</p>
              {c.evidenceUrl && (
                isSafeHttpUrl(c.evidenceUrl) ? (
                  <a
                    href={c.evidenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-block text-xs text-primary hover:underline break-all"
                  >
                    {c.evidenceUrl}
                  </a>
                ) : (
                  <span className="mt-2 inline-block text-xs text-muted-foreground break-all">
                    {c.evidenceUrl}
                  </span>
                )
              )}
              {note && (
                <div className="mt-3 rounded-lg bg-muted/40 px-3 py-2 text-xs text-foreground/80">
                  <span className="font-semibold">{isRtl ? "رَدُّنا: " : "Our response: "}</span>
                  {note}
                </div>
              )}
              <footer className="mt-3 flex items-center gap-3 text-[11px] text-muted-foreground">
                <span>{new Date(c.createdAt).toLocaleString(isRtl ? "ar" : "en")}</span>
                {c.submitterInitial && <span>· {c.submitterInitial}</span>}
              </footer>
            </article>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
        <span>{isRtl ? `الإِجمالي: ${total}` : `Total: ${total}`}</span>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} data-testid="challenges-prev">
            {isRtl ? "السَّابِق" : "Prev"}
          </Button>
          <span>{page} / {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)} data-testid="challenges-next">
            {isRtl ? "التَّالي" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  );
}
