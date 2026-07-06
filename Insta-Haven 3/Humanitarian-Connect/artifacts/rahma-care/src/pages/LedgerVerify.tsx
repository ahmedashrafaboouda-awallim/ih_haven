import { useEffect, useState } from "react";
import { useSearch, Link } from "wouter";
import * as ed from "@noble/ed25519";

// Browser-native sha256 via Web Crypto. Returns hex.
async function sha256Hex(bytes: Uint8Array): Promise<string> {
  // Copy into a fresh ArrayBuffer to satisfy strict BufferSource typing.
  const buf = new Uint8Array(bytes).buffer;
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck, CheckCircle2, XCircle, KeyRound, ArrowLeft } from "lucide-react";

// ---------------------------------------------------------------------------
// Browser-side verification.
//
// This page does NOT trust the server. It:
//   1. Fetches the raw event JSON from /api/ledger/:id
//   2. Fetches the platform's public key from /api/.well-known/rahmacare-pubkey
//   3. Re-canonicalizes the subject locally (same algorithm as the server)
//   4. Re-computes the chain hash from (sequence, type, actorOrgId, subject, previousHash)
//   5. Verifies the ed25519 signature using @noble/ed25519 in the browser
//
// If steps 4 + 5 succeed, the event is provably what the server claims and
// was signed by the platform's published key. The user can also paste the
// raw event JSON to verify an event they received out-of-band (e.g. from
// a journalist's archive) without ever calling /api/ledger/:id at all.
// ---------------------------------------------------------------------------

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

interface LedgerEvent {
  id: string;
  sequenceNumber: number;
  type: string;
  actorOrgId: string | null;
  actorOrgSlug: string | null;
  subject: Record<string, unknown>;
  previousHash: string;
  hash: string;
  signature: string;
  signingKeyId: string;
  createdAt: string;
}

interface PlatformKey {
  id: string;
  algorithm: string;
  publicKeyHex: string;
  status: string;
}

type Step = {
  label: { ar: string; en: string };
  status: "pending" | "running" | "ok" | "fail";
  detail?: string;
};

// Canonical JSON — must match server's canonicalize() byte-for-byte.
function canonicalize(value: unknown): string {
  return JSON.stringify(canonicalSort(value));
}
function canonicalSort(value: unknown): unknown {
  if (value === null) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("non-finite number cannot be canonicalized");
    return value;
  }
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalSort);
  const obj = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(obj).sort()) out[k] = canonicalSort(obj[k]);
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.toLowerCase();
  if (!/^[0-9a-f]*$/.test(clean) || clean.length % 2 !== 0) {
    throw new Error(`invalid hex (length=${clean.length})`);
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function chainHash(input: {
  sequenceNumber: number;
  type: string;
  actorOrgId: string | null;
  subject: unknown;
  previousHash: string;
}): Promise<string> {
  const payload = canonicalize({
    sequenceNumber: input.sequenceNumber,
    type: input.type,
    actorOrgId: input.actorOrgId,
    subject: input.subject,
  });
  const material = `${input.sequenceNumber}:${payload}:${input.previousHash}`;
  return sha256Hex(new TextEncoder().encode(material));
}

export default function LedgerVerify() {
  const { isRtl } = useLanguage();
  const search = useSearch();
  const initialId = new URLSearchParams(search).get("id") ?? "";
  const [mode, setMode] = useState<"id" | "json">("id");
  const [eventId, setEventId] = useState(initialId);
  const [pastedJson, setPastedJson] = useState("");
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [verdict, setVerdict] = useState<"unknown" | "valid" | "invalid">("unknown");
  const [event, setEvent] = useState<LedgerEvent | null>(null);

  useEffect(() => {
    if (initialId) {
      void runVerification(initialId, null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runVerification = async (id: string | null, jsonText: string | null) => {
    setRunning(true);
    setVerdict("unknown");
    setEvent(null);
    const localSteps: Step[] = [
      { label: { ar: "جَلب الحَدَث", en: "Fetch event" }, status: "running" },
      { label: { ar: "جَلب المِفتاح العام", en: "Fetch public key" }, status: "pending" },
      { label: { ar: "إعادة احتِساب الهاش", en: "Recompute chain hash" }, status: "pending" },
      { label: { ar: "التَّحَقُّق من التَّوقيع", en: "Verify ed25519 signature" }, status: "pending" },
    ];
    setSteps([...localSteps]);

    const update = (idx: number, patch: Partial<Step>) => {
      localSteps[idx] = { ...localSteps[idx]!, ...patch };
      setSteps([...localSteps]);
    };

    try {
      // Step 1 — get the event.
      let evt: LedgerEvent;
      if (jsonText !== null) {
        try {
          evt = JSON.parse(jsonText) as LedgerEvent;
        } catch {
          throw new Error(isRtl ? "JSON غَير صالِح" : "Invalid JSON");
        }
        update(0, { status: "ok", detail: isRtl ? "تَحميل مِن النَصّ المَلصوق" : "loaded from paste" });
      } else if (id) {
        const r = await fetch(`${API_BASE}/ledger/${encodeURIComponent(id)}`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const body = (await r.json()) as { event: LedgerEvent };
        evt = body.event;
        update(0, { status: "ok", detail: `#${evt.sequenceNumber}` });
      } else {
        throw new Error(isRtl ? "أَدخِل مُعَرِّف الحَدَث أَو ألصِق JSON" : "Enter an event id or paste JSON");
      }
      setEvent(evt);

      // Step 2 — get the public key matching this signing key id.
      update(1, { status: "running" });
      const keyResp = await fetch(`${API_BASE}/.well-known/rahmacare-pubkey`);
      if (!keyResp.ok) throw new Error(`pubkey HTTP ${keyResp.status}`);
      const keyBody = (await keyResp.json()) as { keys: PlatformKey[] };
      const matchingKey = keyBody.keys.find((k) => k.id === evt.signingKeyId);
      if (!matchingKey) {
        update(1, { status: "fail", detail: isRtl ? "لا يوجَد مِفتاح مُطابِق" : "no matching key published" });
        setVerdict("invalid");
        return;
      }
      update(1, { status: "ok", detail: matchingKey.publicKeyHex });

      // Step 3 — recompute chain hash.
      update(2, { status: "running" });
      const recomputed = await chainHash({
        sequenceNumber: evt.sequenceNumber,
        type: evt.type,
        actorOrgId: evt.actorOrgId,
        subject: evt.subject,
        previousHash: evt.previousHash,
      });
      const hashOk = recomputed === evt.hash;
      update(2, {
        status: hashOk ? "ok" : "fail",
        detail: hashOk ? recomputed : `expected ${evt.hash} got ${recomputed}`,
      });
      if (!hashOk) {
        setVerdict("invalid");
        return;
      }

      // Step 4 — verify signature.
      update(3, { status: "running" });
      const sigOk = await ed.verifyAsync(
        hexToBytes(evt.signature),
        hexToBytes(evt.hash),
        hexToBytes(matchingKey.publicKeyHex),
      );
      update(3, {
        status: sigOk ? "ok" : "fail",
        detail: sigOk ? (isRtl ? "صَحيح" : "valid") : (isRtl ? "غَير صَحيح" : "invalid"),
      });
      setVerdict(sigOk ? "valid" : "invalid");
    } catch (err) {
      const msg = (err as Error).message;
      const idx = localSteps.findIndex((s) => s.status === "running");
      if (idx >= 0) update(idx, { status: "fail", detail: msg });
      setVerdict("invalid");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div id="main-content" tabIndex={-1} className="outline-none" />
      <section className="border-b border-border bg-gradient-to-b from-background to-muted/30">
        <div className="container mx-auto max-w-4xl px-6 pt-12 pb-8">
          <Link href="/ledger" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} />
            {isRtl ? "العَودة إلى الدَفتَر" : "Back to ledger"}
          </Link>
          <div className="mt-3 flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{isRtl ? "تَحَقُّق مَحَلِّيّ" : "Local verification"}</span>
          </div>
          <h1 className="mt-2 text-display-2 text-balance">
            {isRtl
              ? "تَحَقَّق دون أَن تَثِقَ بِنا."
              : "Verify without trusting us."}
          </h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            {isRtl
              ? "هذِه الصَفحة تُعيدُ احتِسابَ الهاشِ والتَوقيعِ بِالكامِل في مُتَصَفِّحِك. لا نُرسِلُ نَتيجةَ تَحَقُّقٍ — أَنتَ تَحسِبُها بِنَفسِك. الكود مَفتوح لِلتَّدقيق."
              : "This page recomputes the chain hash and verifies the ed25519 signature entirely in your browser. We never send you a verdict — you compute one. The code is auditable."}
          </p>
        </div>
      </section>

      <section className="container mx-auto max-w-4xl px-6 py-8 space-y-6">
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="flex gap-2 mb-4">
            <ModeTab active={mode === "id"} onClick={() => setMode("id")}>
              {isRtl ? "بِواسِطة المُعَرِّف" : "By event id"}
            </ModeTab>
            <ModeTab active={mode === "json"} onClick={() => setMode("json")}>
              {isRtl ? "ألصِق JSON" : "Paste JSON"}
            </ModeTab>
          </div>

          {mode === "id" ? (
            <div className="space-y-3">
              <label className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {isRtl ? "مُعَرِّف الحَدَث" : "Event id"}
              </label>
              <input
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                placeholder="06e92b61-…"
                className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-foreground/20"
              />
              <Button
                onClick={() => runVerification(eventId.trim(), null)}
                disabled={running || !eventId.trim()}
                className="gap-2"
              >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {isRtl ? "تَحَقَّق" : "Verify"}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {isRtl ? "JSON الحَدَث الكامِل" : "Full event JSON"}
              </label>
              <textarea
                value={pastedJson}
                onChange={(e) => setPastedJson(e.target.value)}
                placeholder='{"id":"…","sequenceNumber":42,"type":"…","subject":{…},"hash":"…","signature":"…","signingKeyId":"…"}'
                rows={8}
                className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-foreground/20"
              />
              <Button
                onClick={() => runVerification(null, pastedJson)}
                disabled={running || !pastedJson.trim()}
                className="gap-2"
              >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {isRtl ? "تَحَقَّق" : "Verify"}
              </Button>
            </div>
          )}
        </div>

        {steps.length > 0 ? (
          <div className="rounded-lg border border-border bg-card p-5 space-y-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5" />
              {isRtl ? "خُطُوات التَّحَقُّق" : "Verification steps"}
            </div>
            {steps.map((s, i) => (
              <div key={i} className="flex items-start gap-3 text-sm">
                <StepIcon status={s.status} />
                <div className="flex-1 min-w-0">
                  <div className="font-medium">{isRtl ? s.label.ar : s.label.en}</div>
                  {s.detail ? (
                    <div className="font-mono text-[11px] text-muted-foreground break-all">{s.detail}</div>
                  ) : null}
                </div>
              </div>
            ))}

            {verdict !== "unknown" ? (
              <div
                className={`mt-3 rounded-md border p-4 flex items-start gap-3 ${
                  verdict === "valid"
                    ? "text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-900"
                    : "text-red-700 bg-red-50 border-red-200 dark:text-red-300 dark:bg-red-950/40 dark:border-red-900"
                }`}
              >
                {verdict === "valid" ? (
                  <CheckCircle2 className="h-5 w-5 mt-0.5" />
                ) : (
                  <XCircle className="h-5 w-5 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold">
                    {verdict === "valid"
                      ? isRtl
                        ? "صَحيح. هذا الحَدَث مُوَقَّعٌ مِن مِنَصّة رَحمَة."
                        : "Valid. Signed by the BuildersPalestine platform key."
                      : isRtl
                      ? "فَشِل التَّحَقُّق. لا تَثِق بِهذا الحَدَث."
                      : "Verification failed. Do not trust this event."}
                  </div>
                  {event ? (
                    <div className="mt-1 text-xs font-mono">
                      seq=#{event.sequenceNumber} · type={event.type}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
      <Footer />
    </div>
  );
}

function ModeTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 text-sm font-medium rounded-md border transition-colors ${
        active
          ? "bg-foreground text-background border-foreground"
          : "bg-transparent text-muted-foreground border-border hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function StepIcon({ status }: { status: Step["status"] }) {
  if (status === "running") return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground mt-0.5" />;
  if (status === "ok") return <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5" />;
  if (status === "fail") return <XCircle className="h-4 w-4 text-red-500 mt-0.5" />;
  return <div className="h-4 w-4 rounded-full border-2 border-muted-foreground/40 mt-0.5" />;
}
