import React, { useEffect, useState } from "react";
import { Link, useRoute } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { AlertCircle, ArrowRight, ArrowLeft, Search, Shield } from "lucide-react";
import CasePassportCard, {
  type CasePassport as CasePassportData,
} from "@/components/CasePassportCard";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

export default function CasePassport() {
  const { isRtl, dir } = useLanguage();
  const [, params] = useRoute<{ trackingCode: string }>("/case/:trackingCode/passport");
  const trackingCode = params?.trackingCode?.toUpperCase() ?? "";
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  const [data, setData] = useState<CasePassportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trackingCode) {
      setLoading(false);
      setNotFound(true);
      return;
    }
    let alive = true;
    setLoading(true);
    setNotFound(false);
    setError(null);
    // Clear any prior passport so a 404 / error after navigating from a
    // valid passport doesn't render the stale card next to the new state.
    setData(null);
    fetch(`${API_BASE}/cases/passport/${encodeURIComponent(trackingCode)}`)
      .then(async (res) => {
        if (!alive) return;
        if (res.status === 404) {
          setNotFound(true);
          return;
        }
        if (!res.ok) {
          setError(isRtl ? "حَدَثَ خَطَأ أَثناء جَلب الجَواز." : "Failed to load passport.");
          return;
        }
        const j: CasePassportData = await res.json();
        setData(j);
      })
      .catch(() => {
        if (alive) setError(isRtl ? "خَطَأ في الشَّبَكة." : "Network error.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [trackingCode, isRtl]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />

      <section className="border-b border-border bg-muted/20 py-12 sm:py-16">
        <div className="container mx-auto max-w-4xl px-5 lg:px-8">
          <div className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground mb-3">
            <Shield className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "صَفحة عامّة • قابِلة لِلاقتِباس" : "Public page • citable"}
          </div>
          <h1 className="text-display-2 text-balance text-foreground">
            {isRtl ? "جَواز الحالة" : "Case passport"}
          </h1>
          <p className="mt-3 text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
            {isRtl
              ? "صَفحة قابِلة لِلمُشارَكة تُلَخِّص ما يَعرِفُه النِظام عَن هَذِه الحالة — دون كَشف هُوِيّة مُقَدِّم الطَّلَب."
              : "A shareable summary of what the system knows about this case — without revealing the requester's identity."}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 py-10 sm:py-14">
        <div className="container mx-auto max-w-4xl px-5 lg:px-8 space-y-6">
          {loading && (
            <div className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground">
              {isRtl ? "جارٍ التَّحميل…" : "Loading…"}
            </div>
          )}

          {!loading && notFound && (
            <div className="rounded-2xl border border-border bg-card p-8">
              <div className="flex items-start gap-3 mb-5">
                <AlertCircle className="h-5 w-5 text-rose-500 flex-shrink-0 mt-0.5" aria-hidden />
                <div>
                  <h2 className="text-lg font-semibold text-foreground mb-1">
                    {isRtl ? "لَم نَعثُر على هَذا الجَواز" : "We couldn't find this passport"}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {isRtl
                      ? "تَأَكَّد مِن صِحّة رَمز التَّتَبُّع. الصِّيغة: RC-YYYY-XXXXX."
                      : "Check the tracking code. Format: RC-YYYY-XXXXX."}
                  </p>
                </div>
              </div>
              <Link href="/track" className="inline-block">
                <Button variant="outline" className="inline-flex items-center gap-2">
                  <Search className="h-4 w-4" aria-hidden />
                  {isRtl ? "ابحَث بِرَمز آخَر" : "Search a different code"}
                </Button>
              </Link>
            </div>
          )}

          {!loading && error && !notFound && (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5">
              <AlertCircle className="h-5 w-5 text-rose-500 flex-shrink-0 mt-0.5" aria-hidden />
              <p className="text-sm text-rose-700 dark:text-rose-300">{error}</p>
            </div>
          )}

          {!loading && data && (
            <>
              <CasePassportCard passport={data} isRtl={isRtl} />
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <Link
                  href={`/track?id=${encodeURIComponent(data.trackingCode)}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
                  data-testid="passport-link-track"
                >
                  {isRtl ? "تَتَبَّع هَذِه الحالة" : "Track this case"}
                  <Arrow className="h-3.5 w-3.5" aria-hidden />
                </Link>
                <Link
                  href="/trust-room"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
                  data-testid="passport-link-trust-room"
                >
                  {isRtl ? "كَيف نَتَحَقَّق" : "How we verify"}
                  <Arrow className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
