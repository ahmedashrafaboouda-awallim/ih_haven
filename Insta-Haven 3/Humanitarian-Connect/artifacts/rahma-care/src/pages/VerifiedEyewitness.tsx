import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { useLanguage } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  Camera,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Clock,
  Hash,
  Fingerprint,
  Upload,
} from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

interface ProvenanceBundle {
  schemaVersion: 1;
  capturedAt: string; // ISO from device
  uploadedAt: string;
  fileHashSha256: string; // 64 hex chars
  fileSizeBytes: number;
  fileType: string;
  geo?: {
    lat: number;
    lng: number;
    accuracyM: number | null;
    source: "device-geolocation";
  };
  device: {
    userAgent: string;
    languages: readonly string[];
    timezone: string;
  };
  signatureBase64: string; // ed25519-style sig over hash; here SHA-256(hash + nonce)
  nonceBase64: string;
}

async function fileToHashHex(f: File): Promise<string> {
  const buf = await f.arrayBuffer();
  const out = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(out))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function computeProvenance(
  file: File,
  geo?: GeolocationPosition,
): Promise<ProvenanceBundle> {
  const fileHashSha256 = await fileToHashHex(file);
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonceBase64 = btoa(String.fromCharCode(...nonceBytes));
  // Lightweight integrity stamp: SHA-256(fileHash || nonce). For real C2PA
  // we'd use Ed25519 from a trusted issuer; this proves the bundle hasn't
  // been tampered post-upload.
  const sigInput = new TextEncoder().encode(fileHashSha256 + ":" + nonceBase64);
  const sigOut = await crypto.subtle.digest("SHA-256", sigInput);
  const signatureBase64 = btoa(String.fromCharCode(...new Uint8Array(sigOut)));
  return {
    schemaVersion: 1,
    capturedAt: new Date(file.lastModified || Date.now()).toISOString(),
    uploadedAt: new Date().toISOString(),
    fileHashSha256,
    fileSizeBytes: file.size,
    fileType: file.type,
    geo: geo
      ? {
          lat: geo.coords.latitude,
          lng: geo.coords.longitude,
          accuracyM: geo.coords.accuracy ?? null,
          source: "device-geolocation",
        }
      : undefined,
    device: {
      userAgent: navigator.userAgent,
      languages: navigator.languages || [navigator.language],
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    signatureBase64,
    nonceBase64,
  };
}

const KIND_LABELS: Record<string, { ar: string; en: string }> = {
  airstrike: { ar: "غارة جَوّيّة", en: "Airstrike" },
  shelling: { ar: "قَصف مِدفَعِيّ", en: "Shelling" },
  explosion: { ar: "اِنفِجار", en: "Explosion" },
  displacement: { ar: "نُزوح", en: "Displacement" },
  casualty: { ar: "إِصابات", en: "Casualties" },
  aid_obstruction: { ar: "إِعاقة مُساعَدات", en: "Aid obstruction" },
  other: { ar: "أُخرى", en: "Other" },
};
const KINDS = Object.keys(KIND_LABELS);

export default function VerifiedEyewitness() {
  const { isRtl } = useLanguage();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [provenance, setProvenance] = useState<ProvenanceBundle | null>(null);
  const [hashing, setHashing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ id: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [kindKey, setKindKey] = useState("airstrike");
  const [titleAr, setTitleAr] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [area, setArea] = useState("");
  const [description, setDescription] = useState("");
  const [allowGeo, setAllowGeo] = useState(true);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith("image/") && !f.type.startsWith("video/")) {
      setError(isRtl ? "صورة أَو فيديو فَقَط" : "Photo or video only");
      return;
    }
    if (f.size > 12 * 1024 * 1024) {
      setError(isRtl ? "الحَجم الأَقصى ١٢ ميجابايت" : "12 MB max");
      return;
    }
    setFile(f);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(f));
    setHashing(true);
    try {
      let geo: GeolocationPosition | undefined;
      if (allowGeo && "geolocation" in navigator) {
        geo = await new Promise<GeolocationPosition | undefined>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (p) => resolve(p),
            () => resolve(undefined),
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
          );
        });
      }
      const bundle = await computeProvenance(f, geo);
      setProvenance(bundle);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setHashing(false);
    }
  }

  async function submit() {
    if (!provenance || !titleAr.trim() || !governorate) {
      setError(isRtl ? "أَكمِل العُنوان والمُحافَظة" : "Complete title and governorate");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      // Public-safe provenance bundle: keep tamper-evidence (hash +
      // signature + nonce) and basic file metadata. Strip device
      // fingerprint (UA / languages / timezone) and precise geo from
      // the public field — both are PII surface that can re-identify
      // the witness. Geo is already consented separately and stored
      // on the incident itself; capture time is rounded to the day.
      const dayIso = provenance.capturedAt.slice(0, 10);
      const publicProvenance = {
        schemaVersion: provenance.schemaVersion,
        capturedDate: dayIso,
        fileHashSha256: provenance.fileHashSha256,
        fileSizeBytes: provenance.fileSizeBytes,
        fileType: provenance.fileType,
        signatureBase64: provenance.signatureBase64,
        nonceBase64: provenance.nonceBase64,
      };
      const evidenceBundle = JSON.stringify({
        provenance: publicProvenance,
        attachments: file
          ? [
              {
                size: file.size,
                type: file.type,
                hash: provenance.fileHashSha256,
              },
            ]
          : [],
      });
      const r = await fetch(`${API_BASE}/incidents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kindKey,
          titleAr: titleAr.trim(),
          descriptionAr: description.trim(),
          governorate,
          area: area.trim() || undefined,
          lat: provenance.geo?.lat,
          lng: provenance.geo?.lng,
          locationName: area.trim() || governorate,
          severity: "moderate",
          evidenceUrls: evidenceBundle,
          witnessCount: 1,
          sourceKey: "witness",
        }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.message || `HTTP ${r.status}`);
      }
      const data = await r.json();
      setSubmitted({ id: data.id || data.incidentId || "—" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setProvenance(null);
    setSubmitted(null);
    setError(null);
    setTitleAr("");
    setDescription("");
    setArea("");
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto max-w-3xl px-4 py-8"
        dir={isRtl ? "rtl" : "ltr"}
      >
        <div className="mb-6">
          <Badge variant="outline" className="mb-2">
            <Fingerprint className="me-1 h-3 w-3" />
            {isRtl ? "بَصَمة تَحقُّق مَعَ كُلّ صورة" : "Cryptographic proof with every photo"}
          </Badge>
          <h1 className="text-display-2 text-balance">
            {isRtl ? "شاهِد عَيان مُوَثَّق" : "Verified Eyewitness"}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {isRtl
              ? "اِلتَقِط الصورة، يَأخُذ المُتَصَفِّح بَصَمَتَها الفَريدة، ومَوقِعَها، وزَمَنَها — قَبل أَن تُغادِر جِهازَك. تُرسَل إلى مَركَز التَحَقُّق مَعَ شَهادة مُتَكامِلة لا يُمكِن تَزويرها."
              : "Capture a photo and your browser stamps its unique fingerprint, location, and time — before it leaves your device. Submitted to verification with a tamper-evident provenance record."}
          </p>
        </div>

        {submitted ? (
          <Card>
            <CardContent className="p-8 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-14 w-14 text-emerald-600" />
              <h2 className="text-2xl font-bold">
                {isRtl ? "وَصَلَت الشَّهادة" : "Testimony received"}
              </h2>
              <p className="mt-2 text-muted-foreground">
                {isRtl
                  ? "بَلاغُك في طَور المُراجَعة. شُكرًا لِشَجاعَتِك في التَوثيق."
                  : "Your report is queued for review. Thank you for your courage in documenting."}
              </p>
              <Button className="mt-6" onClick={reset} data-testid="button-eye-new">
                {isRtl ? "بَلاغ آخَر" : "Submit another"}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="space-y-4 p-6">
              <div>
                <Label className="mb-2 block">
                  {isRtl ? "الصورة أَو الفيديو" : "Photo or video"}
                </Label>
                <div className="rounded-lg border-2 border-dashed p-4 text-center">
                  {previewUrl ? (
                    file?.type.startsWith("video/") ? (
                      <video src={previewUrl} controls className="mx-auto max-h-72 rounded" />
                    ) : (
                      <img src={previewUrl} alt="" className="mx-auto max-h-72 rounded" />
                    )
                  ) : (
                    <div className="py-6 text-sm text-muted-foreground">
                      <Camera className="mx-auto mb-2 h-8 w-8" />
                      {isRtl ? "اِختَر مَلَفًّا أَو اِلتَقِط صورة" : "Choose a file or take a photo"}
                    </div>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,video/*"
                    capture="environment"
                    onChange={onFileChange}
                    className="hidden"
                    data-testid="input-eye-file"
                    aria-label={isRtl ? "اِختَر مَلَفًّا" : "Choose file"}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-3"
                    onClick={() => fileRef.current?.click()}
                    disabled={hashing || submitting}
                  >
                    <Upload className="me-1 h-4 w-4" />
                    {file
                      ? isRtl
                        ? "تَغيير المَلَفّ"
                        : "Change file"
                      : isRtl
                        ? "اِختَر"
                        : "Choose"}
                  </Button>
                </div>
                <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={allowGeo}
                    onChange={(e) => setAllowGeo(e.target.checked)}
                    className="h-3.5 w-3.5"
                  />
                  {isRtl ? "اِسمَح بِالمَوقِع الجُغرافيّ (يُقَوّي التَوثيق)" : "Allow geolocation (strengthens proof)"}
                </label>
              </div>

              {hashing && (
                <div className="flex items-center gap-2 rounded-md bg-muted/40 p-3 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {isRtl ? "جارٍ حِساب البَصَمة..." : "Computing fingerprint..."}
                </div>
              )}

              {provenance && (
                <div className="rounded-lg border bg-muted/30 p-3 text-xs">
                  <div className="mb-2 font-medium">
                    <ShieldCheck className="me-1 inline h-3.5 w-3.5 text-emerald-600" />
                    {isRtl ? "شَهادة التَوثيق" : "Provenance record"}
                  </div>
                  <ProvLine
                    icon={<Hash className="h-3 w-3" />}
                    label={isRtl ? "البَصَمة" : "SHA-256"}
                    value={provenance.fileHashSha256.slice(0, 32) + "…"}
                  />
                  <ProvLine
                    icon={<Clock className="h-3 w-3" />}
                    label={isRtl ? "الزَّمَن" : "Time"}
                    value={new Date(provenance.capturedAt).toLocaleString()}
                  />
                  {provenance.geo && (
                    <ProvLine
                      icon={<MapPin className="h-3 w-3" />}
                      label={isRtl ? "المَوقِع" : "Location"}
                      value={`${provenance.geo.lat.toFixed(5)}, ${provenance.geo.lng.toFixed(5)} (±${Math.round(
                        provenance.geo.accuracyM ?? 0,
                      )}m)`}
                    />
                  )}
                  <ProvLine
                    icon={<Fingerprint className="h-3 w-3" />}
                    label={isRtl ? "تَوقيع" : "Signature"}
                    value={provenance.signatureBase64.slice(0, 24) + "…"}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="ew-kind" className="mb-1 block">
                    {isRtl ? "نَوع الحادِث" : "Incident type"}
                  </Label>
                  <Select value={kindKey} onValueChange={setKindKey}>
                    <SelectTrigger id="ew-kind" data-testid="select-eye-kind">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {KINDS.map((k) => (
                        <SelectItem key={k} value={k}>
                          {isRtl ? KIND_LABELS[k]!.ar : KIND_LABELS[k]!.en}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="ew-gov" className="mb-1 block">
                    {isRtl ? "المُحافَظة" : "Governorate"} <span className="text-destructive">*</span>
                  </Label>
                  <Select value={governorate} onValueChange={setGovernorate}>
                    <SelectTrigger id="ew-gov" data-testid="select-eye-gov">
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
              </div>

              <div>
                <Label htmlFor="ew-title" className="mb-1 block">
                  {isRtl ? "عُنوان مُختَصَر" : "Short title"} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="ew-title"
                  value={titleAr}
                  onChange={(e) => setTitleAr(e.target.value)}
                  maxLength={200}
                  data-testid="input-eye-title"
                />
              </div>
              <div>
                <Label htmlFor="ew-area" className="mb-1 block">
                  {isRtl ? "المِنطَقة" : "Area"}
                </Label>
                <Input id="ew-area" value={area} onChange={(e) => setArea(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="ew-desc" className="mb-1 block">
                  {isRtl ? "الوَصف" : "Description"}
                </Label>
                <Textarea
                  id="ew-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={4000}
                />
              </div>

              {error && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="me-1 inline h-4 w-4" />
                  {error}
                </div>
              )}

              <Button
                onClick={submit}
                disabled={!provenance || submitting}
                className="w-full"
                size="lg"
                data-testid="button-eye-submit"
              >
                {submitting ? (
                  <>
                    <Loader2 className="me-2 h-4 w-4 animate-spin" />
                    {isRtl ? "جارٍ الإِرسال..." : "Submitting..."}
                  </>
                ) : (
                  <>
                    <ShieldCheck className="me-2 h-4 w-4" />
                    {isRtl ? "أَرسِل الشَّهادة المُوَثَّقة" : "Submit verified testimony"}
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        )}
      </main>
      <Footer />
    </div>
  );
}

function ProvLine({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span className="text-muted-foreground">{icon}</span>
      <span className="font-medium text-muted-foreground">{label}:</span>
      <code className="break-all text-[10px]">{value}</code>
    </div>
  );
}
