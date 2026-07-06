import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useRoute } from "wouter";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/ui/data-state";
import {
  BadgeCheck,
  Copy,
  Download,
  ExternalLink,
  FileBadge,
  Loader2,
  QrCode,
  ShieldCheck,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

interface Organization {
  id: string;
  slug: string;
  nameAr?: string;
  nameEn?: string;
  did?: string | null;
  subscriptionTier?: string | null;
  trustScore?: number | null;
  verificationStatus?: string;
}

interface VerifiableCredential {
  did?: string;
  credential?: unknown;
  jws?: string;
  [key: string]: unknown;
}

function buildQrUrl(payload: string): string {
  const safe = encodeURIComponent(payload);
  return `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=8&data=${safe}`;
}

export default function OrgCredentials() {
  const { isRtl } = useLanguage();
  const [, params] = useRoute<{ slug: string }>("/org/:slug/credentials");
  const slug = params?.slug ?? "";

  const [org, setOrg] = useState<Organization | null>(null);
  const [vc, setVc] = useState<VerifiableCredential | null>(null);
  const [loadingOrg, setLoadingOrg] = useState(true);
  const [loadingVc, setLoadingVc] = useState(true);
  const [orgError, setOrgError] = useState<string | null>(null);
  const [vcError, setVcError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoadingOrg(true);
    setOrgError(null);
    fetch(`${API_BASE}/orgs/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return (await r.json()) as Organization;
      })
      .then((data) => {
        if (!cancelled) setOrg(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) setOrgError(err instanceof Error ? err.message : "Failed to load org");
      })
      .finally(() => {
        if (!cancelled) setLoadingOrg(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const loadVc = useCallback(() => {
    if (!slug) return () => {};
    let cancelled = false;
    setLoadingVc(true);
    setVcError(null);
    fetch(`${API_BASE}/did/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return (await r.json()) as VerifiableCredential;
      })
      .then((data) => {
        if (!cancelled) setVc(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) setVcError(err instanceof Error ? err.message : "Failed to load credential");
      })
      .finally(() => {
        if (!cancelled) setLoadingVc(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    const cleanup = loadVc();
    return cleanup;
  }, [loadVc]);

  const did = vc?.did || org?.did || "";
  const vcJson = useMemo(() => (vc ? JSON.stringify(vc, null, 2) : ""), [vc]);
  const downloadHref = useMemo(() => {
    if (!vcJson) return "";
    return `data:application/json;charset=utf-8,${encodeURIComponent(vcJson)}`;
  }, [vcJson]);
  const qrUrl = useMemo(() => (did ? buildQrUrl(did) : ""), [did]);

  async function handleCopy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800);
    } catch {
      // ignored
    }
  }

  const orgName = org ? (isRtl ? org.nameAr : org.nameEn) || org.slug : slug;

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
        <div className="container mx-auto max-w-5xl px-4 sm:px-6 py-10 sm:py-14">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link href="/orgs" className="hover:text-foreground">
              {isRtl ? "المُنَظَّمات" : "Organizations"}
            </Link>
            <span aria-hidden>/</span>
            <Link href={`/org/${slug}`} className="hover:text-foreground">
              {orgName}
            </Link>
            <span aria-hidden>/</span>
            <span className="text-foreground">
              {isRtl ? "الشَّهادات" : "Credentials"}
            </span>
          </div>
          <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "هُوِيّة لامَركَزيّة" : "Decentralized identity"}
          </span>
          <h1 className="mt-3 text-display-2 text-balance text-foreground">
            {orgName}
          </h1>
          <p className="mt-3 text-base text-muted-foreground max-w-2xl leading-relaxed">
            {isRtl
              ? "هُوِيّة DID وَشَهادة W3C قابِلة لِلتَّحَقُّق تُثبِت تَسجيل المُنَظَّمة عَلى مِنَصَّة رَحمة كير."
              : "A DID and W3C verifiable credential proving this organization's registration on the Rahma Care platform."}
          </p>
        </div>
      </section>

      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-10">
        <div className="container mx-auto max-w-5xl grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <section
              className="rounded-2xl border bg-card p-6"
              data-testid="org-credentials-did"
            >
              <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" aria-hidden />
                {isRtl ? "المُعَرِّف اللاَّمَركَزيّ (DID)" : "Decentralized Identifier (DID)"}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {isRtl
                  ? "مُعَرِّف فَريد ثابِت لِهَذِه المُنَظَّمة، يُمكِن مُشارَكَتُه عَلَنًا."
                  : "A unique, stable identifier for this organization that you can share publicly."}
              </p>
              {loadingOrg || loadingVc ? (
                <div className="mt-4 flex items-center text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin me-2" aria-hidden />
                  {isRtl ? "جاري التَّحميل…" : "Loading…"}
                </div>
              ) : did ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <code className="flex-1 min-w-0 rounded-lg border bg-muted/40 px-3 py-2 font-mono text-xs sm:text-sm break-all">
                    {did}
                  </code>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopy(did, "did")}
                    data-testid="org-credentials-copy-did"
                  >
                    <Copy className="h-4 w-4 me-2" aria-hidden />
                    {copied === "did"
                      ? isRtl
                        ? "تَمَّ النَّسخ"
                        : "Copied"
                      : isRtl
                      ? "نَسخ"
                      : "Copy"}
                  </Button>
                </div>
              ) : (
                <div className="mt-4 rounded-lg border border-amber-300/40 bg-amber-50/60 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  {isRtl
                    ? "لَم يُصدَر DID لِهَذِه المُنَظَّمة بَعد."
                    : "No DID has been issued for this organization yet."}
                </div>
              )}
              {(orgError || vcError) && (
                <p className="mt-3 text-xs text-destructive">
                  {orgError || vcError}
                </p>
              )}
            </section>

            <section
              className="rounded-2xl border bg-card p-6"
              data-testid="org-credentials-vc"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-foreground">
                  {isRtl ? "شَهادة W3C القابِلة لِلتَّحَقُّق" : "W3C Verifiable Credential"}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!vcJson}
                    onClick={() => handleCopy(vcJson, "vc")}
                    data-testid="org-credentials-copy-vc"
                  >
                    <Copy className="h-4 w-4 me-2" aria-hidden />
                    {copied === "vc"
                      ? isRtl
                        ? "تَمَّ"
                        : "Copied"
                      : isRtl
                      ? "نَسخ JSON"
                      : "Copy JSON"}
                  </Button>
                  <Button
                    asChild
                    size="sm"
                    variant="default"
                    disabled={!downloadHref}
                  >
                    <a
                      href={downloadHref || "#"}
                      download={`${slug}-credential.json`}
                      data-testid="org-credentials-download-vc"
                    >
                      <Download className="h-4 w-4 me-2" aria-hidden />
                      {isRtl ? "تَنزيل" : "Download"}
                    </a>
                  </Button>
                  <Button asChild size="sm" variant="ghost">
                    <a
                      href={`${API_BASE}/did/${encodeURIComponent(slug)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="h-4 w-4 me-2" aria-hidden />
                      API
                    </a>
                  </Button>
                </div>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {isRtl
                  ? "وَثيقة JSON-LD مُوَقَّعة وَفقَ مَعيار W3C، صالِحة لِإِعادة التَّحَقُّق مِن أَيّ جِهة مُستَقِلَّة."
                  : "A signed JSON-LD document compliant with W3C, suitable for independent third-party verification."}
              </p>
              <DataState
                isLoading={loadingVc}
                isError={!!vcError}
                isEmpty={!vc}
                onRetry={loadVc}
                icon={FileBadge}
                className="mt-4"
                skeletonRows={1}
                skeletonClassName="[&>*]:h-40"
                errorTitle={isRtl ? "تعذّر تحميل الشَّهادة" : "Couldn’t load the credential"}
                errorDescription={vcError ?? undefined}
                emptyTitle={isRtl ? "لَم تُصدَر أَيّ شَهادة بَعد" : "No credentials issued yet"}
                emptyDescription={
                  isRtl
                    ? "لَم يَتِمّ إِصدار شَهادة قابِلة لِلتَّحَقُّق لِهَذِه المُنَظَّمة حَتَّى الآن."
                    : "No verifiable credential has been issued for this organization yet."
                }
              >
                <pre
                  className="max-h-96 overflow-auto rounded-lg border bg-muted/30 p-3 font-mono text-[11px] leading-relaxed text-foreground/90"
                  dir="ltr"
                  data-testid="org-credentials-vc-json"
                >
                  {vcJson || "{}"}
                </pre>
              </DataState>
            </section>
          </div>

          <aside className="space-y-6">
            <section
              className="rounded-2xl border bg-card p-6 text-center"
              data-testid="org-credentials-qr"
            >
              <h2 className="text-base font-semibold text-foreground flex items-center justify-center gap-2">
                <QrCode className="h-4 w-4 text-primary" aria-hidden />
                {isRtl ? "رَمز الاِستِجابة السَّريعة" : "QR Code"}
              </h2>
              <p className="mt-2 text-xs text-muted-foreground">
                {isRtl
                  ? "اِمسَح لِفَتح DID المُنَظَّمة."
                  : "Scan to open this organization's DID."}
              </p>
              {qrUrl ? (
                <img
                  src={qrUrl}
                  alt={isRtl ? "رَمز DID" : "DID QR code"}
                  className="mt-4 mx-auto h-48 w-48 rounded-xl border bg-white p-2"
                  loading="lazy"
                />
              ) : (
                <div className="mt-4 mx-auto h-48 w-48 rounded-xl border bg-muted/40 flex items-center justify-center text-xs text-muted-foreground">
                  {isRtl ? "غَير مُتَوَفِّر" : "Unavailable"}
                </div>
              )}
            </section>

            <section className="rounded-2xl border bg-card p-6 text-sm">
              <h3 className="font-semibold text-foreground">
                {isRtl ? "كَيف أُتَحَقَّق؟" : "How do I verify?"}
              </h3>
              <ol className="mt-3 space-y-2 text-muted-foreground list-decimal list-inside">
                <li>
                  {isRtl
                    ? "نَزِّل ملف الشَّهادة JSON."
                    : "Download the credential JSON file."}
                </li>
                <li>
                  {isRtl
                    ? "اِستَخدِم أَيّ مُتَحَقِّق W3C VC مَفتوح المَصدَر."
                    : "Use any open-source W3C VC verifier."}
                </li>
                <li>
                  {isRtl
                    ? "تَأَكَّد مِن تَطابُق المُعَرِّف DID وَالتَّوقيع."
                    : "Confirm the DID and signature match this page."}
                </li>
              </ol>
              <Button asChild variant="outline" size="sm" className="mt-4 w-full">
                <Link href="/trust/score-explained">
                  {isRtl ? "تَعَرَّف عَلى الثِّقة" : "About trust"}
                </Link>
              </Button>
            </section>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  );
}
