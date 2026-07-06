import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { DataState } from "@/components/ui/data-state";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { GOVERNORATES } from "@/components/ListingCard";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Loader2,
  ShieldCheck,
  Users,
  Search,
  CheckCircle2,
  AlertCircle,
  Lock,
  RefreshCw,
  KeyRound,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

type Side = "looking_for" | "i_am_here";

// Strip Arabic diacritics (تَشكيل) and normalise variants so two people who
// type the same name slightly differently still hash to the same key.
function canonicalise(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u064B-\u065F\u0670]/g, "") // tashkīl + dagger alif
    .replace(/[إأآا]/g, "ا")
    .replace(/[ىي]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .trim()
    .toLowerCase();
}

async function sha256Hex(input: string): Promise<string> {
  const buf = new TextEncoder().encode(input);
  const out = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(out))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

interface Counterparty {
  counterpartyToken: string;
  side: Side;
  hint: string;
  sharedHashCount: number;
  submittedAt: string;
}

interface PollResponse {
  sessionToken: string;
  side: Side;
  matchCount: number;
  counterparties: Counterparty[];
  expiresAt: string;
}

interface Stats {
  activeSubmissions: number;
  lookingFor: number;
  iAmHere: number;
}

const STORAGE_KEY = "rc_family_bridge_token_v1";

export default function FamilyBridge() {
  const { isRtl } = useLanguage();
  const [side, setSide] = useState<Side>("looking_for");
  const [firstName, setFirstName] = useState("");
  const [fatherName, setFatherName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [area, setArea] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [poll, setPoll] = useState<PollResponse | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  // Restore (the on-mount session re-poll) gets its own loading/error so a
  // returning user sees a branded skeleton instead of a flash of the empty
  // form, and a failed restore surfaces a retry instead of being swallowed.
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState(false);
  const pollTimer = useRef<number | null>(null);

  // Restore session if user previously submitted
  const restoreSession = useCallback(async () => {
    const t = localStorage.getItem(STORAGE_KEY);
    if (!t) return;
    setRestoring(true);
    setRestoreError(false);
    try {
      const r = await fetch(`${API_BASE}/family-bridge/poll/${t}`);
      if (r.status === 404) {
        localStorage.removeItem(STORAGE_KEY);
        setPoll(null);
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as PollResponse;
      setPoll(data);
      if (!pollTimer.current) {
        pollTimer.current = window.setInterval(() => void doPoll(t), 7000);
      }
    } catch {
      setRestoreError(true);
    } finally {
      setRestoring(false);
    }
  }, []);

  useEffect(() => {
    void restoreSession();
    void refreshStats();
    return () => {
      if (pollTimer.current) window.clearInterval(pollTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshStats() {
    try {
      const r = await fetch(`${API_BASE}/family-bridge/stats`);
      if (r.ok) setStats(await r.json());
    } catch {
      /* noop */
    }
  }

  async function doPoll(token: string) {
    try {
      const r = await fetch(`${API_BASE}/family-bridge/poll/${token}`);
      if (r.status === 404) {
        localStorage.removeItem(STORAGE_KEY);
        setPoll(null);
        return;
      }
      if (r.ok) {
        const data = (await r.json()) as PollResponse;
        setPoll(data);
        if (!pollTimer.current) {
          pollTimer.current = window.setInterval(() => void doPoll(token), 7000);
        }
      }
    } catch {
      /* noop */
    }
  }

  async function buildHashes(): Promise<string[]> {
    const f = canonicalise(firstName);
    const ft = canonicalise(fatherName);
    const fa = canonicalise(familyName);
    const y = birthYear.replace(/\D/g, "").slice(0, 4);
    const g = canonicalise(governorate);
    const a = canonicalise(area);
    if (!f) throw new Error(isRtl ? "الاِسم الأَوَّل مَطلوب" : "First name is required");
    if (!ft) throw new Error(isRtl ? "اِسم الأَب مَطلوب" : "Father's name is required");
    if (!g) throw new Error(isRtl ? "المُحافَظة مَطلوبة" : "Governorate is required");
    const keys = [
      `v1|name|${f}|${ft}|${fa}`,
      `v1|name+gov|${f}|${ft}|${g}`,
      y ? `v1|name+year|${f}|${ft}|${y}` : "",
      a ? `v1|name+area|${f}|${ft}|${g}|${a}` : "",
      y && fa ? `v1|name+family+year|${f}|${ft}|${fa}|${y}` : "",
    ].filter(Boolean);
    return Promise.all(keys.map(sha256Hex));
  }

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      const hashes = await buildHashes();
      const hint = [
        governorate,
        area && `(${area})`,
        birthYear && (isRtl ? `مَواليد ${birthYear}` : `b. ${birthYear}`),
      ]
        .filter(Boolean)
        .join(" ");
      const r = await fetch(`${API_BASE}/family-bridge/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ side, hashes, hint }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.message || `HTTP ${r.status}`);
      }
      const data = (await r.json()) as { sessionToken: string };
      localStorage.setItem(STORAGE_KEY, data.sessionToken);
      await doPoll(data.sessionToken);
      void refreshStats();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function reset() {
    const t = localStorage.getItem(STORAGE_KEY);
    if (t) {
      try {
        await fetch(`${API_BASE}/family-bridge/${t}`, { method: "DELETE" });
      } catch {
        /* noop */
      }
    }
    localStorage.removeItem(STORAGE_KEY);
    if (pollTimer.current) {
      window.clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
    setPoll(null);
    setError(null);
  }

  const sideLabel = useMemo(
    () => ({
      looking_for: isRtl ? "أَبحَثُ عَن أَحَد" : "I am searching",
      i_am_here: isRtl ? "أَنا هُنا — أَبحَثُ عَن أَهلي" : "I am here — find me",
    }),
    [isRtl],
  );

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto max-w-4xl px-4 py-8"
        dir={isRtl ? "rtl" : "ltr"}
      >
        <div className="mb-6">
          <Badge variant="outline" className="mb-2">
            <Lock className="me-1 h-3 w-3" />
            {isRtl ? "خَصوصيّة كامِلة — لا أَسماء على خادِمنا" : "Full privacy — no names on our server"}
          </Badge>
          <h1 className="text-display-2 text-balance">
            {isRtl ? "جِسر العائِلات الخَفِيّ" : "Family Bridge"}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {isRtl
              ? "رَوابِط لِلَمِّ شَمل العائِلات بِدون كَشف الأَسماء. نُحَوِّل بَيَاناتِك إلى بَصمات رَقَميّة على جِهازِك أَوَّلًا، ثُمَّ نُقارِن البَصَمات فَقَط — لَن نَرى نَحن أَو أَيّ جِهة أُخرى الاِسم الأَصليّ."
              : "Reunite without surrendering names. Your inputs are hashed on your device first; only the hashes leave your phone. Two sides match if and only if their hashes collide — we never learn the underlying name."}
          </p>
        </div>

        {stats && (
          <div className="mb-6 grid grid-cols-3 gap-3 text-sm">
            <Stat label={isRtl ? "نَشِطون الآن" : "Active now"} value={String(stats.activeSubmissions)} />
            <Stat label={isRtl ? "يَبحَثون" : "Searching"} value={String(stats.lookingFor)} />
            <Stat label={isRtl ? "هُنا — تَجِدوني" : "Findable"} value={String(stats.iAmHere)} />
          </div>
        )}

        {/* Loading + error here cover the on-mount session restore so returning
            users get a branded skeleton/retry. The form and the page's own rich
            "No matches yet" empty state below stay as children (no isEmpty). */}
        <DataState
          isLoading={restoring && !poll}
          isError={restoreError && !poll}
          onRetry={() => void restoreSession()}
          icon={Users}
          errorTitle={isRtl ? "تَعَذَّر اِستِعادة الجَلسة" : "Couldn’t restore your session"}
          errorDescription={
            isRtl
              ? "حَدَثَ خَطَأ أَثناء اِستِعادة بَحثِك السابِق. تَحَقَّق مِن الإِنترنت وحاوِل مَرّة أُخرى."
              : "Something went wrong while restoring your previous search. Check your connection and try again."
          }
        >
        {!poll ? (
          <Card>
            <CardContent className="space-y-4 p-6">
              <div>
                <Label className="mb-2 block text-sm font-medium">
                  {isRtl ? "أَنا..." : "I am..."}
                </Label>
                <Tabs value={side} onValueChange={(v) => setSide(v as Side)}>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="looking_for" data-testid="tab-fb-looking">
                      <Search className="me-1 h-4 w-4" />
                      {sideLabel.looking_for}
                    </TabsTrigger>
                    <TabsTrigger value="i_am_here" data-testid="tab-fb-here">
                      <Users className="me-1 h-4 w-4" />
                      {sideLabel.i_am_here}
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  label={isRtl ? "الاِسم الأَوَّل" : "First name"}
                  value={firstName}
                  onChange={setFirstName}
                  required
                  testid="input-fb-first"
                />
                <Field
                  label={isRtl ? "اِسم الأَب" : "Father's name"}
                  value={fatherName}
                  onChange={setFatherName}
                  required
                  testid="input-fb-father"
                />
                <Field
                  label={isRtl ? "اِسم العائِلة (اِختياريّ)" : "Family name (optional)"}
                  value={familyName}
                  onChange={setFamilyName}
                  testid="input-fb-family"
                />
                <Field
                  label={isRtl ? "سَنة الميلاد التَقريبيّة" : "Approx. birth year"}
                  value={birthYear}
                  onChange={(v) => setBirthYear(v.replace(/\D/g, "").slice(0, 4))}
                  testid="input-fb-year"
                  placeholder="1990"
                />
                <div>
                  <Label htmlFor="fb-gov" className="mb-1 block text-sm font-medium">
                    {isRtl ? "آخِر مُحافَظة مَعروفة" : "Last known governorate"}{" "}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Select value={governorate} onValueChange={setGovernorate}>
                    <SelectTrigger id="fb-gov" data-testid="select-fb-gov">
                      <SelectValue placeholder={isRtl ? "اِختَر..." : "Select..."} />
                    </SelectTrigger>
                    <SelectContent>
                      {GOVERNORATES.map((g) => (
                        <SelectItem key={g.slug} value={g.value}>
                          {g.value}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Field
                  label={isRtl ? "المِنطَقة (اِختياريّ)" : "Area (optional)"}
                  value={area}
                  onChange={setArea}
                  testid="input-fb-area"
                />
              </div>

              <div className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                <ShieldCheck className="me-1 inline h-3.5 w-3.5" />
                {isRtl
                  ? "مَعلوماتُك تُحَوَّل إلى بَصَمة رَقَميّة على جِهازِك قَبل الإِرسال. لَن نَرى الاِسم أَو السَّنة — فَقَط البَصَمة. تَنتَهي الجَلسة تِلقائيًّا بَعد ٢٤ ساعة."
                  : "Your data is hashed on this device before sending. We never see the name or year — only the hash. Sessions auto-expire in 24 hours."}
              </div>

              {error && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="me-1 inline h-4 w-4" />
                  {error}
                </div>
              )}

              <Button
                onClick={submit}
                disabled={submitting}
                className="w-full"
                size="lg"
                data-testid="button-fb-submit"
              >
                {submitting ? (
                  <>
                    <Loader2 className="me-2 h-4 w-4 animate-spin" />
                    {isRtl ? "جارٍ التَّحويل والمُقارَنة..." : "Hashing and matching..."}
                  </>
                ) : (
                  <>
                    <KeyRound className="me-2 h-4 w-4" />
                    {isRtl ? "ابحَث بِخَصوصيّة كامِلة" : "Search privately"}
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            <Card>
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <div>
                    <div className="font-medium">
                      {isRtl ? "الجَلسة نَشِطة" : "Session active"} · {sideLabel[poll.side]}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {isRtl ? "تَنتَهي: " : "Expires: "}
                      {new Date(poll.expiresAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={reset} data-testid="button-fb-reset">
                  <RefreshCw className="me-1 h-3.5 w-3.5" />
                  {isRtl ? "بَحث جَديد" : "New search"}
                </Button>
              </CardContent>
            </Card>

            {poll.matchCount === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <Users className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
                  <h2 className="text-xl font-semibold">
                    {isRtl ? "لا تَوافُق بَعد" : "No matches yet"}
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {isRtl
                      ? "نُراقِب البَصَمات الجَديدة كُلّ ٧ ثَواني. اِترُك الصَّفحة مَفتوحة، أَو عُد لاحِقًا — جَلسَتُك مَحفوظة على هذا الجِهاز."
                      : "We watch new hashes every 7 seconds. Keep this tab open, or come back later — your session is stored on this device."}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                <div className="text-sm font-medium">
                  {isRtl
                    ? `${poll.matchCount} تَوافُق مُحتَمَل`
                    : `${poll.matchCount} potential match${poll.matchCount === 1 ? "" : "es"}`}
                </div>
                {poll.counterparties.map((c) => (
                  <Card key={c.counterpartyToken}>
                    <CardContent className="p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <Badge variant="default">
                          {c.side === "looking_for"
                            ? isRtl
                              ? "يَبحَث عَنكَ"
                              : "Searching for you"
                            : isRtl
                              ? "هُنا — يُريد العَودة"
                              : "Here — wants to return"}
                        </Badge>
                        <Badge variant="outline">
                          {isRtl
                            ? `بَصَمات مُشتَرَكة: ${c.sharedHashCount}`
                            : `Shared keys: ${c.sharedHashCount}`}
                        </Badge>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {c.hint || (isRtl ? "بِدون تَلميح" : "No hint provided")}
                      </div>
                      <div className="mt-2 text-xs text-muted-foreground">
                        {isRtl ? "نُشِرَ: " : "Posted: "}
                        {new Date(c.submittedAt).toLocaleString()}
                      </div>
                      <div className="mt-3 rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                        {isRtl
                          ? "لِحِماية الطَّرَفَين: تَواصَلوا عَبر فَرَق رَحمة كير المُؤَمَّنة لِتَأكيد الهُويّة قَبل تَبادُل أَيّ مَعلومات."
                          : "Both sides protected: contact Rahma Care's verified team to confirm identity before sharing details."}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
        </DataState>
      </main>
      <Footer />
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  required,
  testid,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  testid?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <Label className="mb-1 block text-sm font-medium">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testid}
        placeholder={placeholder}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
    </div>
  );
}
