import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { DataState } from "@/components/ui/data-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Bell,
  Search,
  Bookmark,
  Link2,
  Inbox as InboxIcon,
  CheckCircle2,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type CaseEvent = {
  id: string;
  kind: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  createdAt: string;
};

export default function Inbox() {
  const { isRtl, language } = useLanguage();
  const [location, navigate] = useLocation();

  const initialCode = useMemo(() => {
    if (typeof window === "undefined") return "";
    const params = new URLSearchParams(window.location.search);
    return (params.get("code") ?? "").trim().toUpperCase();
  }, [location]);

  const [code, setCode] = useState(initialCode);
  const [query, setQuery] = useState(initialCode);
  const [events, setEvents] = useState<CaseEvent[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);

  useEffect(() => {
    setCode(initialCode);
    setQuery(initialCode);
  }, [initialCode]);

  const loadEvents = useCallback(
    (signal?: { cancelled: boolean }) => {
      if (!code) {
        setEvents(null);
        return;
      }
      setLoading(true);
      setError(null);
      fetch(`${API_BASE}/case-events/${encodeURIComponent(code)}`)
        .then(async (r) => {
          if (!r.ok) throw new Error("network");
          return (await r.json()) as { events: CaseEvent[] };
        })
        .then((j) => {
          if (!signal?.cancelled) setEvents(j.events ?? []);
        })
        .catch(() => {
          if (!signal?.cancelled) {
            setError(
              isRtl
                ? "تعذّر تحميل التحديثات. حاول مجددًا."
                : "Could not load updates. Try again.",
            );
          }
        })
        .finally(() => {
          if (!signal?.cancelled) setLoading(false);
        });
    },
    [code, isRtl],
  );

  useEffect(() => {
    const signal = { cancelled: false };
    loadEvents(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [loadEvents]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const next = query.trim().toUpperCase();
    if (!next) return;
    navigate(`/inbox?code=${encodeURIComponent(next)}`);
    setCode(next);
  };

  const onCopyLink = async () => {
    if (!code) return;
    const url = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}/inbox?code=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const onBookmark = () => {
    if (!code) return;
    try {
      const raw = localStorage.getItem("rahma_inbox_bookmarks") ?? "[]";
      const arr: string[] = JSON.parse(raw);
      if (!arr.includes(code)) arr.unshift(code);
      localStorage.setItem(
        "rahma_inbox_bookmarks",
        JSON.stringify(arr.slice(0, 20)),
      );
      setBookmarked(true);
      window.setTimeout(() => setBookmarked(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString(isRtl ? "ar-EG" : "en-GB", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <section className="border-b bg-primary/5">
          <div className="container mx-auto px-4 py-10 max-w-2xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Bell className="h-5 w-5 text-primary" aria-hidden />
              </div>
              <h1 className="text-display-2 text-balance">
                {isRtl ? "صندوق التحديثات" : "Updates Inbox"}
              </h1>
            </div>
            <p className="text-muted-foreground text-sm md:text-base leading-relaxed">
              {isRtl
                ? "أدخل رمز التتبع الخاص بطلبك (مثال: MED-XXXXXX أو RC-2025-XXXXX) لمتابعة كل التحديثات بدون إنشاء حساب."
                : "Enter your tracking code (e.g. MED-XXXXXX or RC-2025-XXXXX) to follow every update — no account required."}
            </p>
            <Link
              href="/notifications"
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline underline-offset-4"
              data-testid="inbox-to-notifications"
            >
              <Bell className="h-4 w-4" aria-hidden />
              {isRtl ? "تريد تنبيهات فورية للتحديثات القادمة؟ فعّل الإشعارات" : "Want instant alerts for future updates? Enable notifications"}
            </Link>
          </div>
        </section>

        <section className="container mx-auto px-4 py-8 max-w-2xl">
          <form onSubmit={handleSearch} className="flex gap-2 mb-6">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isRtl ? "رمز التتبع" : "Tracking code"}
              dir="ltr"
              className="h-11 font-mono tracking-wider"
              data-testid="input-inbox-code"
            />
            <Button type="submit" className="h-11 gap-2" data-testid="button-inbox-search">
              <Search className="h-4 w-4" aria-hidden />
              {isRtl ? "بحث" : "Search"}
            </Button>
          </form>

          {code && (
            <div className="flex flex-wrap items-center gap-2 mb-4 text-xs">
              <span className="text-muted-foreground">
                {isRtl ? "الرمز:" : "Code:"}
              </span>
              <code className="font-mono font-semibold" dir="ltr">{code}</code>
              <div className="ms-auto flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onBookmark}
                  className="h-8 gap-1.5"
                  data-testid="button-inbox-bookmark"
                >
                  {bookmarked ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <Bookmark className="h-3.5 w-3.5" aria-hidden />}
                  {bookmarked
                    ? isRtl
                      ? "تم الحفظ"
                      : "Saved"
                    : isRtl
                      ? "حفظ"
                      : "Bookmark"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onCopyLink}
                  className="h-8 gap-1.5"
                  data-testid="button-inbox-copy-link"
                >
                  {copied ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <Link2 className="h-3.5 w-3.5" aria-hidden />}
                  {copied
                    ? isRtl
                      ? "تم النسخ"
                      : "Copied"
                    : isRtl
                      ? "نسخ الرابط"
                      : "Copy link"}
                </Button>
              </div>
            </div>
          )}

          {code && (
            <DataState
              isLoading={loading}
              isError={!!error}
              onRetry={() => loadEvents()}
              icon={InboxIcon}
              errorTitle={isRtl ? "تعذّر تحميل التحديثات" : "Couldn’t load updates"}
              errorDescription={error}
            >
              {events && events.length === 0 && (
                <Card>
                  <CardContent className="p-8 text-center">
                    <InboxIcon className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">
                      {isRtl
                        ? "لم يتم العثور على تحديثات لهذا الرمز"
                        : "No updates found for this code"}
                    </p>
                  </CardContent>
                </Card>
              )}

              {events && events.length > 0 && (
                <ol className="relative ms-3" data-testid="inbox-timeline">
                  {events.map((ev, i) => {
                    const title = language === "ar" ? ev.titleAr : ev.titleEn;
                    const body = language === "ar" ? ev.bodyAr : ev.bodyEn;
                    return (
                      <li
                        key={ev.id}
                        className="relative ps-6 pb-6 last:pb-0"
                        data-testid={`inbox-event-${i}`}
                      >
                        {i < events.length - 1 && (
                          <span
                            className="absolute top-3 start-[5px] bottom-0 w-px bg-border"
                            aria-hidden
                          />
                        )}
                        <span
                          className="absolute top-1.5 start-0 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-background"
                          aria-hidden
                        />
                        <div className="text-[11px] uppercase tracking-widest text-muted-foreground mb-1">
                          {formatTime(ev.createdAt)}
                        </div>
                        <div className="font-semibold text-foreground leading-snug">
                          {title || ev.kind}
                        </div>
                        {body && (
                          <p className="mt-1 text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                            {body}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </DataState>
          )}

          {!code && (
            <Card>
              <CardContent className="p-8 text-center">
                <InboxIcon className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">
                  {isRtl
                    ? "أدخل رمز التتبع أعلاه لعرض التحديثات."
                    : "Enter a tracking code above to view updates."}
                </p>
              </CardContent>
            </Card>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
