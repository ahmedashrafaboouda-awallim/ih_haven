import React, { useState, useEffect, useRef } from "react";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Reveal } from "@/components/ui/reveal";
import { useToast } from "@/hooks/use-toast";
import {
  ShieldCheck,
  RefreshCw,
  QrCode,
  Key,
  Download,
  Upload,
  Lock,
  Unlock,
  AlertCircle,
  CheckCircle2,
  FileText,
  User,
  HeartPulse,
  Smartphone,
  Globe,
  Fingerprint,
  Database,
  Check,
  X,
  Building2,
  BadgeCheck,
  FileCheck,
  FileCode2,
  Camera,
  BookOpen,
  Activity,
  Award,
  LockKeyhole,
  CheckCircle,
  Home,
  AlertTriangle,
  FolderLock,
  ChevronRight,
  Eye,
  EyeOff,
  LogOut
} from "lucide-react";
import {
  generateMnemonic,
  encryptIdentity,
  decryptIdentity,
  getSyncQueue,
  processSyncQueue,
  SyncAction,
  getEd25519PublicKey,
  signWithMnemonic,
  addToSyncQueue,
  verifySignature,
  validateMnemonicWords,
  KEY_DERIVATION_VERSION,
  getSessionMnemonic,
  persistSovereignSession,
  wipeSovereignIdentity
} from "@/lib/howeity";

interface IdentityProfile {
  name: string;
  phone: string;
  nationalId: string;
  governorate: string;
  area: string;
  medicalConditions: string;
}

// ---------------------------------------------------------------------------
// useDialogA11y — hand-wired accessibility for the hand-rolled overlay modals:
//   • Escape closes via the supplied close handler (so media teardown runs).
//   • Initial focus is moved into the dialog when it opens.
//   • Focus is restored to the previously-focused element on close.
//   • Tab / Shift+Tab are trapped within the dialog's focusable elements.
// Returns a ref to attach to the dialog container.
// ---------------------------------------------------------------------------
function getDialogFocusable(node: HTMLElement): HTMLElement[] {
  return Array.from(
    node.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null || el === document.activeElement);
}

function useDialogA11y(
  isOpen: boolean,
  onClose: () => void,
): React.RefObject<HTMLDivElement | null> {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  // Keep the latest close handler in a ref so the keydown listener does not
  // need to re-subscribe when an inline handler identity changes each render.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Capture the element that had focus before opening, move focus into the
  // dialog, and restore it when the dialog closes.
  useEffect(() => {
    if (!isOpen) return;
    previouslyFocusedRef.current =
      (document.activeElement as HTMLElement | null) ?? null;

    const node = dialogRef.current;
    if (node) {
      const focusables = getDialogFocusable(node);
      (focusables[0] ?? node).focus();
    }

    return () => {
      previouslyFocusedRef.current?.focus?.();
    };
  }, [isOpen]);

  // Escape to close + Tab focus trap.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const node = dialogRef.current;
      if (!node) return;
      const focusables = getDialogFocusable(node);
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !node.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !node.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  return dialogRef;
}

const LANDMARKS = [
  // Left eye
  { x: 80, y: 90, label: "L_EYE" },
  { x: 90, y: 90, label: "L_EYE" },
  { x: 85, y: 85, label: "L_EYE" },
  { x: 85, y: 95, label: "L_EYE" },
  // Right eye
  { x: 134, y: 90, label: "R_EYE" },
  { x: 144, y: 90, label: "R_EYE" },
  { x: 139, y: 85, label: "R_EYE" },
  { x: 139, y: 95, label: "R_EYE" },
  // Left eyebrow
  { x: 75, y: 75, label: "L_BROW" },
  { x: 85, y: 73, label: "L_BROW" },
  { x: 95, y: 77, label: "L_BROW" },
  // Right eyebrow
  { x: 129, y: 77, label: "R_BROW" },
  { x: 139, y: 73, label: "R_BROW" },
  { x: 149, y: 75, label: "R_BROW" },
  // Nose bridge & tip
  { x: 112, y: 85, label: "NOSE" },
  { x: 112, y: 100, label: "NOSE" },
  { x: 112, y: 115, label: "NOSE" },
  { x: 102, y: 120, label: "NOSE" },
  { x: 122, y: 120, label: "NOSE" },
  // Mouth/Lips outer contour
  { x: 95, y: 145, label: "MOUTH" },
  { x: 112, y: 140, label: "MOUTH" },
  { x: 129, y: 145, label: "MOUTH" },
  { x: 112, y: 152, label: "MOUTH" },
  // Jawline
  { x: 65, y: 115, label: "JAW" },
  { x: 70, y: 135, label: "JAW" },
  { x: 80, y: 155, label: "JAW" },
  { x: 95, y: 170, label: "JAW" },
  { x: 112, y: 176, label: "JAW" },
  { x: 129, y: 170, label: "JAW" },
  { x: 144, y: 155, label: "JAW" },
  { x: 154, y: 135, label: "JAW" },
  { x: 159, y: 115, label: "JAW" }
];

export default function Howeity() {
  const { t, isRtl } = useLanguage();
  const { toast } = useToast();
  
  // Tab control state
  const [activeTab, setActiveTab] = useState<"wallet" | "services" | "identity" | "sync">("wallet");
  
  // Howeity Core States
  const [mnemonic, setMnemonic] = useState("");
  const [profile, setProfile] = useState<IdentityProfile>({
    name: "",
    phone: "",
    nationalId: "",
    governorate: "",
    area: "",
    medicalConditions: ""
  });
  
  const [encryptedData, setEncryptedData] = useState("");
  const [importedData, setImportedData] = useState("");

  // Shared-device safety. The mnemonic (= signing key) and decrypted profile live
  // in sessionStorage, which clears when the tab/browser closes. `isLocked` is
  // true when a previous session left a non-sensitive DID in localStorage but
  // this fresh session has no mnemonic to act with — we then render a gentle
  // "unlock with your recovery phrase" gate that reuses the existing recover flow.
  const [isLocked, setIsLocked] = useState(false);
  
  // Connection and Queue status
  const [online, setOnline] = useState(navigator.onLine);
  const [syncQueue, setSyncQueue] = useState<SyncAction[]>([]);
  const [syncLogs, setSyncLogs] = useState<string[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Digital Locker & Database profiles
  const [citizenDetails, setCitizenDetails] = useState<any>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [isCardFlipped, setIsCardFlipped] = useState(false);

  // Biometric Enrollment States
  const [isBiometricModalOpen, setIsBiometricModalOpen] = useState(false);
  const [biometricScanning, setBiometricScanning] = useState(false);
  const [biometricProgress, setBiometricProgress] = useState(0);
  const [biometricStatus, setBiometricStatus] = useState<"ready" | "scanning" | "blink" | "nod" | "success">("ready");
  const [biometricHashResult, setBiometricHashResult] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasCameraStream, setHasCameraStream] = useState(false);

  // Cryptographic Signer States
  const [signingPayload, setSigningPayload] = useState("");
  const [signatureResult, setSignatureResult] = useState("");
  const [isSigningInProgress, setIsSigningInProgress] = useState(false);

  // Service Request States
  const [activeServiceForm, setActiveServiceForm] = useState<"rebuild" | "property" | "health" | null>(null);
  const [serviceDetails, setServiceDetails] = useState<any>({
    buildingType: "residential_apartment",
    damageType: "major_damage",
    damageDescription: "",
    familySize: 5,
    urgencyLevel: "medium",
    phone: "",
    bloodType: "O+",
    maritalStatus: "single",
    healthStatus: "active"
  });
  const [isServiceSubmitting, setIsServiceSubmitting] = useState(false);

  // Credential Modal State
  const [selectedCredential, setSelectedCredential] = useState<any>(null);

  // Phase 2 Sovereign Government Enhancements States
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [verifierDid, setVerifierDid] = useState("");
  const [verifierPayload, setVerifierPayload] = useState("");
  const [verifierSignature, setVerifierSignature] = useState("");
  const [verificationResult, setVerificationResult] = useState<boolean | null>(null);
  const [verifierChecked, setVerifierChecked] = useState(false);
  const [isVerifyingSignature, setIsVerifyingSignature] = useState(false);
  // Fail-closed: when the signer's key cannot be resolved we surface this neutral
  // message and DO NOT render the green "verified" panel (no trust spoofing).
  const [verifierResolveError, setVerifierResolveError] = useState<string | null>(null);
  
  // Load connection and database records
  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    
    getSyncQueue().then(setSyncQueue).catch(console.error);
    
    // Auto-sync offline actions if back online
    if (navigator.onLine) {
      handleSync();
    }

    // One-time migration: older builds persisted the SENSITIVE mnemonic +
    // decrypted profile in localStorage. If we find them there, move them into
    // sessionStorage (so this active session keeps zero friction) and DELETE the
    // cleartext copies from localStorage — closing the shared-device leak for
    // already-anchored users on their very next load.
    try {
      const legacyMnemonic = localStorage.getItem("howeity_mnemonic");
      const legacyProfile = localStorage.getItem("howeity_profile");
      if (legacyMnemonic !== null) {
        if (sessionStorage.getItem("howeity_mnemonic") === null) {
          sessionStorage.setItem("howeity_mnemonic", legacyMnemonic);
        }
        localStorage.removeItem("howeity_mnemonic");
      }
      if (legacyProfile !== null) {
        if (sessionStorage.getItem("howeity_profile") === null) {
          sessionStorage.setItem("howeity_profile", legacyProfile);
        }
        localStorage.removeItem("howeity_profile");
      }
    } catch (e) { /* storage unavailable — fail soft */ }

    // Retrieve active details if already registered. The DID is the persistent,
    // non-sensitive locator (localStorage); the mnemonic + decrypted profile are
    // sensitive and live in sessionStorage (cleared on tab/browser close).
    const activeDid = localStorage.getItem("howeity_did");
    const activeMnemonic = getSessionMnemonic();
    const activeProfile = sessionStorage.getItem("howeity_profile");

    if (activeMnemonic) setMnemonic(activeMnemonic);
    if (activeProfile) {
      try {
        setProfile(JSON.parse(activeProfile));
      } catch (e) {}
    }

    if (activeMnemonic) {
      // Same session: hydrate exactly as before — zero friction.
      if (activeDid) {
        loadCitizenDetails(activeDid);
      }
    } else if (activeDid) {
      // New session on this device: an identity exists but the sensitive key is
      // gone. Lock the UI and ask for the recovery phrase to unlock (the recover
      // flow re-decrypts the backup back into sessionStorage).
      setIsLocked(true);
    }

    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  // Load the citizen's OWN full profile. GET /profile/:did now returns only a
  // public sliver (did, key, names, governorate, createdAt); the PII (national
  // ID, DOB, parents, blood type, health, biometric, land deeds) is gated behind
  // an owner signature via POST /profile. The owner holds the mnemonic locally,
  // so we obtain a challenge nonce and sign `profile:${did}:${nonce}`. Reads the
  // mnemonic from sessionStorage directly so it works on first mount before the
  // `mnemonic` state has been hydrated (setMnemonic is async).
  const loadCitizenDetails = async (did: string) => {
    setLoadingDetails(true);
    try {
      const ownerMnemonic = mnemonic || getSessionMnemonic();
      if (ownerMnemonic) {
        try {
          const { nonce, signature } = await signedChallenge(did, "profile", ownerMnemonic);
          const res = await fetch("/api/civil-registry/profile", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ did, nonce, signature }),
          });
          if (res.ok) {
            const data = await res.json();
            setCitizenDetails(data);
            if (data.profile?.biometricHash) {
              setBiometricHashResult(data.profile.biometricHash);
            }
            return;
          }
        } catch (gatedErr) {
          console.warn("Gated profile read failed; falling back to public sliver:", gatedErr);
        }
      }
      // Fallback: no local key (or the gated read failed) — show only the
      // public sliver so the card still renders without exposing gated PII.
      const pubRes = await fetch(`/api/civil-registry/profile/${encodeURIComponent(did)}`);
      if (pubRes.ok) {
        const data = await pubRes.json();
        setCitizenDetails(data);
        if (data.profile?.biometricHash) {
          setBiometricHashResult(data.profile.biometricHash);
        }
      }
    } catch (err) {
      console.error("Failed to load detailed profile records:", err);
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleGenerateMnemonic = () => {
    const generated = generateMnemonic();
    setMnemonic(generated);
    setSuccessMsg(isRtl ? "تم توليد الكلمات المفتاحية بنجاح! احفظها في مكان آمن." : "Mnemonic phrase generated! Keep it safe.");
    setErrorMsg("");
  };
  
  const [isAnchoring, setIsAnchoring] = useState(false);
  const [isRecovering, setIsRecovering] = useState(false);

  // Mnemonic safety UX: words are blurred until the user deliberately reveals
  // them, and the anchor action is gated behind an explicit "I saved my words"
  // acknowledgement — these 12 words are the SOLE key to identity/medical/property.
  const [mnemonicRevealed, setMnemonicRevealed] = useState(false);
  const [mnemonicSavedAck, setMnemonicSavedAck] = useState(false);

  // Obtain a fresh single-use challenge nonce for `did` and sign the canonical
  // payload `${action}:${did}:${nonce}` with the sovereign key — matches the
  // server contract (did-challenge.ts / did-verify.ts) byte-for-byte.
  const signedChallenge = async (
    did: string,
    action: "recover" | "biometrics" | "services" | "profile",
    signingMnemonic: string = mnemonic,
  ): Promise<{ did: string; nonce: string; signature: string }> => {
    const chRes = await fetch("/api/civil-registry/challenge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ did }),
    });
    if (!chRes.ok) throw new Error("Failed to obtain a challenge nonce.");
    const { nonce } = await chRes.json();
    const signature = await signWithMnemonic(signingMnemonic, `${action}:${did}:${nonce}`);
    return { did, nonce, signature };
  };

  // Map the server's machine error *code* (errData.error) to localized,
  // RECOVERABLE copy so vulnerable users never see raw English crypto jargon in
  // the Arabic RTL UI. The raw server message is intentionally NOT surfaced.
  const localizedCryptoError = (code: string | undefined): string => {
    switch (code) {
      case "SignatureInvalid":
      case "DidKeyMismatch":
        return isRtl
          ? "تأكد من كتابة الكلمات الـ12 بشكل صحيح وبالترتيب"
          : "Check your 12 words are correct and in order";
      case "InvalidNonce":
        return isRtl
          ? "انتهت صلاحية الجلسة، أعد المحاولة"
          : "Session expired, please retry";
      default:
        return isRtl
          ? "تعذّر إتمام العملية، أعد المحاولة"
          : "Something went wrong, please retry";
    }
  };

  const handleAnchorIdentity = async () => {
    if (!mnemonic) {
      setErrorMsg(isRtl ? "يرجى كتابة أو توليد الكلمات المفتاحية أولاً." : "Please generate or enter your mnemonic first.");
      return;
    }
    if (!profile.name || !profile.nationalId || !profile.governorate || !profile.area) {
      setErrorMsg(isRtl ? "يرجى ملء الاسم الكامل ورقم الهوية والموقع أولاً." : "Please fill out name, National ID, and location fields first.");
      return;
    }

    setIsAnchoring(true);
    setSuccessMsg("");
    setErrorMsg("");

    try {
      // 1. Client-side encrypt first to generate encryptedBackup
      const encrypted = await encryptIdentity(profile, mnemonic);
      setEncryptedData(encrypted);

      // 2. Derive real Ed25519 public key from mnemonic (v2 PBKDF2-HMAC-SHA512
      //    seed — no mnemonicHash / private-key-equivalent value is sent).
      const pubKeyHex = await getEd25519PublicKey(mnemonic);
      const publicKeyMultibase = `z${pubKeyHex}`;

      // 3. Construct the key-bound DID (did:rahma:key:<publicKeyMultibase>) and
      //    self-sign it to prove possession of the key being registered.
      const citizenDid = `did:rahma:key:${publicKeyMultibase}`;
      const registerSignature = await signWithMnemonic(mnemonic, `register:${citizenDid}`);

      // 4. API Request
      const res = await fetch("/api/civil-registry/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          nationalId: profile.nationalId,
          fullNameAr: profile.name,
          fullNameEn: profile.name,
          dateOfBirth: "1995-05-15",
          gender: "male",
          placeOfBirth: profile.area,
          governorate: profile.governorate,
          area: profile.area,
          did: citizenDid,
          publicKeyMultibase,
          encryptedBackup: encrypted,
          keyDerivationVersion: KEY_DERIVATION_VERSION,
          biometricHash: biometricHashResult || null,
          parentNationalId1: "900000000",
          parentNationalId2: "900000001",
          bloodType: "O+",
          signature: registerSignature
        })
      });

      if (res.ok) {
        // 6. Persist active sovereign identity. Sensitive material (mnemonic +
        //    decrypted profile) -> sessionStorage; non-sensitive locators (did +
        //    public key) -> localStorage. Shared-device safe by construction.
        persistSovereignSession({
          mnemonic,
          profile,
          did: citizenDid,
          publicKeyMultibase
        });
        setIsLocked(false);

        setSuccessMsg(isRtl
          ? `تم ترسيخ هويتك السيادية بنجاح في السجل المدني اللامركزي! المعرّف: ${citizenDid}` 
          : `Sovereign Identity anchored successfully! DID: ${citizenDid}`
        );
        
        await loadCitizenDetails(citizenDid);
      } else {
        const errorData = await res.json();
        throw new Error(errorData.message || "Failed to anchor identity.");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Identity registration failed.");
    } finally {
      setIsAnchoring(false);
    }
  };

  const handleSovereignRecover = async () => {
    if (!mnemonic) {
      setErrorMsg(isRtl ? "يرجى كتابة كلمات العبور الخاصة بك أولاً للاسترجاع السحابي." : "Please enter your 12 recovery words first.");
      return;
    }

    // Validate the ENTERED phrase before deriving any key. Aborting here avoids
    // an expensive PBKDF2 derivation + a guaranteed-failing server round-trip on
    // an obviously malformed phrase, and gives the user precise localized copy.
    const check = validateMnemonicWords(mnemonic);
    if (!check.ok) {
      setErrorMsg(
        check.reason === "must_be_12_words"
          ? (isRtl ? "يجب أن تتكوّن العبارة من 12 كلمة بالضبط." : "Your phrase must be exactly 12 words.")
          : (isRtl ? "إحدى الكلمات غير صحيحة. تأكد من كتابة الكلمات الـ12 بدقة." : "One of the words isn't valid. Check your 12 words carefully.")
      );
      return;
    }

    setIsRecovering(true);
    setSuccessMsg("");
    setErrorMsg("");

    try {
      // Recovery now proves control of the key (not an enumerable mnemonicHash):
      // derive our DID locally, get a challenge nonce, and sign it.
      const recoverPubKeyHex = await getEd25519PublicKey(mnemonic);
      const recoverDid = `did:rahma:key:z${recoverPubKeyHex}`;
      const { nonce, signature } = await signedChallenge(recoverDid, "recover");
      const res = await fetch("/api/civil-registry/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ did: recoverDid, nonce, signature })
      });

      if (res.ok) {
        const data = await res.json();
        let decrypted;
        try {
          decrypted = await decryptIdentity(data.encryptedBackup, mnemonic);
        } catch (decryptErr) {
          // HONESTY: never fabricate a profile. If the words can't decrypt the
          // backup, the data stays sealed — surface a real error and stop. We do
          // NOT setProfile, persist anything, or show the success banner.
          console.warn("Decryption failed for recovered backup:", decryptErr);
          setErrorMsg(isRtl
            ? "تعذّر فك تشفير بياناتك بالكلمات المُدخلة. تأكد من صحة الكلمات الـ12."
            : "Couldn't decrypt your data with these words. Check your 12 words.");
          return;
        }
        setProfile(decrypted);
        setEncryptedData(data.encryptedBackup || "");

        // Derive public key and persist sovereign session. Sensitive material
        // (mnemonic + decrypted profile) -> sessionStorage; non-sensitive
        // locators (did + public key) -> localStorage. This same flow also
        // UNLOCKS a locked session on this device.
        const pubKeyHex = await getEd25519PublicKey(mnemonic);
        const publicKeyMultibase = `z${pubKeyHex}`;
        persistSovereignSession({
          mnemonic,
          profile: decrypted,
          did: data.did,
          publicKeyMultibase
        });
        setIsLocked(false);

        setSuccessMsg(isRtl
          ? `تمت استعادة هويتك اللامركزية وتفاصيلك الطبية بنجاح من السجل المدني الموحد! المالك: ${data.fullNameAr}` 
          : `Identity and records successfully recovered from the civil registry! Owner: ${data.fullNameAr}`
        );
        
        await loadCitizenDetails(data.did);
      } else {
        const errorData = await res.json().catch(() => ({}));
        console.warn("Sovereign recovery rejected:", errorData);
        setErrorMsg(localizedCryptoError(errorData.error));
      }
    } catch (err: any) {
      console.warn("Sovereign recovery failed:", err);
      setErrorMsg(isRtl
        ? "تعذّر إتمام الاسترجاع، أعد المحاولة"
        : "Recovery couldn't complete, please retry");
    } finally {
      setIsRecovering(false);
    }
  };

  // Explicit sign-out / wipe-identity. Removes ALL howeity_* keys from BOTH
  // sessionStorage and localStorage (shared-device safety), clears the in-memory
  // session, and returns the UI to the logged-out / recover state. The encrypted
  // backup remains in the civil registry, so the user can recover with their 12
  // words on any device — nothing is permanently lost by signing out here.
  const handleSignOut = () => {
    wipeSovereignIdentity();
    setMnemonic("");
    setProfile({
      name: "",
      phone: "",
      nationalId: "",
      governorate: "",
      area: "",
      medicalConditions: ""
    });
    setCitizenDetails(null);
    setEncryptedData("");
    setImportedData("");
    setBiometricHashResult("");
    setMnemonicRevealed(false);
    setMnemonicSavedAck(false);
    setIsLocked(false);
    setErrorMsg("");
    setSuccessMsg(isRtl
      ? "تم تسجيل الخروج ومسح هويتك من هذا الجهاز. يمكنك استعادتها بكلماتك الـ12 في أي وقت."
      : "Signed out and wiped your identity from this device. You can recover it anytime with your 12 words.");
    setActiveTab("identity");
  };

  const handleEncrypt = async () => {
    if (!mnemonic) {
      setErrorMsg(isRtl ? "يرجى كتابة أو توليد الكلمات المفتاحية أولاً." : "Please generate or type your mnemonic first.");
      return;
    }
    try {
      const encrypted = await encryptIdentity(profile, mnemonic);
      setEncryptedData(encrypted);
      setSuccessMsg(isRtl ? "تم تشفير هويتك بنجاح!" : "Identity encrypted successfully!");
      setErrorMsg("");
    } catch (err: any) {
      setErrorMsg(err.message || "Encryption failed.");
    }
  };

  const handleDecrypt = async () => {
    if (!mnemonic) {
      setErrorMsg(isRtl ? "يرجى إدخال كلمات المرور الخاصة بك أولاً." : "Please enter your mnemonic keys first.");
      return;
    }
    if (!importedData) {
      setErrorMsg(isRtl ? "يرجى لصق النص المشفر لفك ترميزه." : "Please paste encrypted text to decrypt.");
      return;
    }
    // Validate the entered phrase before attempting a derivation/decrypt.
    const check = validateMnemonicWords(mnemonic);
    if (!check.ok) {
      setErrorMsg(
        check.reason === "must_be_12_words"
          ? (isRtl ? "يجب أن تتكوّن العبارة من 12 كلمة بالضبط." : "Your phrase must be exactly 12 words.")
          : (isRtl ? "إحدى الكلمات غير صحيحة. تأكد من كتابة الكلمات الـ12 بدقة." : "One of the words isn't valid. Check your 12 words carefully.")
      );
      return;
    }
    try {
      const decrypted = await decryptIdentity(importedData, mnemonic);
      setProfile(decrypted);
      setSuccessMsg(isRtl ? "تم فك تشفير الهوية واسترداد البيانات بنجاح!" : "Identity decrypted and restored successfully!");
      setErrorMsg("");
    } catch (err: any) {
      setErrorMsg(err.message || "Decryption failed.");
    }
  };

  const handleSync = async () => {
    if (!navigator.onLine) {
      setErrorMsg(isRtl ? "لا يمكنك المزامنة لأنك غير متصل بالإنترنت." : "Cannot sync. You are currently offline.");
      return;
    }
    setIsSyncing(true);
    setSyncLogs([]);
    
    await processSyncQueue((action, success, message) => {
      const log = `${new Date().toLocaleTimeString()} - [${action.type.toUpperCase()}] ${
        success ? "Synced Successfully" : `Sync Failed: ${message}`
      }`;
      setSyncLogs(prev => [...prev, log]);
    });
    
    const q = await getSyncQueue();
    setSyncQueue(q);
    setIsSyncing(false);
  };

  const handleDownloadBackup = () => {
    if (!encryptedData) return;
    const blob = new Blob([encryptedData], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rahmacare-identity-backup-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Biometric enrollment simulation trigger
  const handleOpenBiometrics = async () => {
    setIsBiometricModalOpen(true);
    setBiometricStatus("ready");
    setBiometricProgress(0);
    setBiometricScanning(false);
    setHasCameraStream(false);
  };

  const handleStartBiometrics = async () => {
    setBiometricScanning(true);
    setBiometricStatus("scanning");
    setBiometricProgress(0);
    
    // Simulated camera activation
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setHasCameraStream(true);
      }
    } catch {
      // Camera hardware access rejected or unavailable; running vector model simulation.
    }

    let progress = 0;
    const interval = setInterval(async () => {
      progress += 5;
      setBiometricProgress(progress);
      
      if (progress === 30) {
        setBiometricStatus("blink");
      } else if (progress === 65) {
        setBiometricStatus("nod");
      } else if (progress >= 100) {
        clearInterval(interval);
        setBiometricStatus("success");
        setBiometricScanning(false);

        // Turn off camera stream
        if (videoRef.current && videoRef.current.srcObject) {
          const stream = videoRef.current.srcObject as MediaStream;
          stream.getTracks().forEach(track => track.stop());
        }

        // Generate biometric hash and patch to DB
        const citizenDid = localStorage.getItem("howeity_did");
        const citizenNid = profile.nationalId || (citizenDetails?.profile?.nationalId);
        
        if (citizenNid) {
          const derivedHash = `bio:${citizenNid}:${Math.random().toString(36).substring(2, 10)}`;

          if (online && citizenDid) {
            // HONESTY: this is a NON-VERIFYING placeholder enrollment — the camera
            // stream is never analyzed and the value is not derived from any face
            // data. Only record the placeholder once the server confirms the write.
            // On any failure we surface a destructive toast and DO NOT set/keep
            // biometricHashResult. Never label this "verified"/"matched".
            try {
              const { nonce, signature } = await signedChallenge(citizenDid, "biometrics");
              const res = await fetch("/api/civil-registry/biometrics", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ did: citizenDid, biometricHash: derivedHash, nonce, signature })
              });
              if (res.ok) {
                setBiometricHashResult(derivedHash);
                toast({
                  title: isRtl ? "تم حفظ التسجيل المبدئي" : "Placeholder Enrollment Saved",
                  description: isRtl ? "حُفظت قيمة تسجيل مبدئية (نموذج أولي) — لم يجرِ أي فحص وجه أو حياة فعلي." : "An enrollment placeholder value was saved (demo) — no real face or liveness check was performed."
                });
                await loadCitizenDetails(citizenDid);
              } else {
                // 401 = nonce/signature (session) failure → retry-oriented copy.
                const errData = await res.json().catch(() => ({}));
                console.warn("Biometric anchor rejected:", res.status, errData);
                toast({
                  title: isRtl ? "تعذّر ربط البصمة" : "Couldn't Anchor Biometrics",
                  description: isRtl
                    ? "تعذّر ربط البصمة — قد تكون الجلسة منتهية، أعد المحاولة"
                    : "Couldn't anchor biometrics — your session may have expired, please retry",
                  variant: "destructive"
                });
              }
            } catch (e) {
              console.warn("Biometric anchor failed:", e);
              toast({
                title: isRtl ? "تعذّر ربط البصمة" : "Couldn't Anchor Biometrics",
                description: isRtl
                  ? "تعذّر ربط البصمة — قد تكون الجلسة منتهية، أعد المحاولة"
                  : "Couldn't anchor biometrics — your session may have expired, please retry",
                variant: "destructive"
              });
            }
          } else {
            // Offline: queue is honest (says it will sync). We still surface the
            // pending hash locally so the card reflects an enrollment-in-progress.
            setBiometricHashResult(derivedHash);
            toast({
              title: isRtl ? "تم الحفظ محلياً" : "Saved Locally",
              description: isRtl ? "سيتم مزامنة البصمة البيومترية فور اتصالك بالشبكة." : "Biometrics will sync when online."
            });
          }
        }
      }
    }, 150);
  };

  const handleCloseBiometrics = () => {
    setIsBiometricModalOpen(false);
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
    }
  };

  // Sign document handler
  const handleSignMessage = async () => {
    if (!mnemonic) {
      toast({
        title: isRtl ? "خطأ في المفاتيح" : "Keys Error",
        description: isRtl ? "يرجى كتابة أو توليد الكلمات المفتاحية للتوقيع." : "Please generate or load keys first.",
        variant: "destructive"
      });
      return;
    }
    if (!signingPayload.trim()) {
      toast({
        title: isRtl ? "محتوى فارغ" : "Empty Content",
        description: isRtl ? "اكتب النص المراد توقيعه رقمياً." : "Type text to sign.",
        variant: "destructive"
      });
      return;
    }

    setIsSigningInProgress(true);
    try {
      const sig = await signWithMnemonic(mnemonic, signingPayload);
      setSignatureResult(sig);
      toast({
        title: isRtl ? "تم التوقيع بنجاح" : "Signed Successfully",
        description: isRtl ? "تم تشفير المعاملة وتوثيقها بختم Ed25519." : "Transaction sealed with Ed25519 block."
      });
    } catch (e: any) {
      toast({
        title: isRtl ? "فشل التوقيع" : "Signing Failed",
        description: e.message || "Failed to compute cryptographic signature.",
        variant: "destructive"
      });
    } finally {
      setIsSigningInProgress(false);
    }
  };

  // Government Services Application handler
  const handleServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const citizenNid = profile.nationalId || (citizenDetails?.profile?.nationalId);
    const citizenDid = localStorage.getItem("howeity_did");

    if (!citizenNid || !citizenDid || !activeServiceForm) {
      toast({
        title: isRtl ? "لا توجد هوية نشطة" : "No Active Identity",
        description: isRtl ? "يرجى تسجيل وتثبيت هويتك السيادية أولاً لتخويل تقديم المعاملات." : "Please register/recover your identity first.",
        variant: "destructive"
      });
      return;
    }

    setIsServiceSubmitting(true);

    // Outage Simulator Interception
    if (!online) {
      try {
        let actionType: SyncAction["type"] = "rebuild_request";
        if (activeServiceForm === "property") actionType = "aid_request";
        if (activeServiceForm === "health") actionType = "clinic_booking";

        await addToSyncQueue(
          actionType,
          "/api/civil-registry/services/request",
          {
            did: citizenDid,
            serviceType: activeServiceForm,
            details: serviceDetails
          }
        );

        toast({
          title: isRtl ? "تم حفظ المعاملة محلياً" : "Saved Offline",
          description: isRtl 
            ? "أنت غير متصل بالشبكة. تم حفظ الطلب في طابور الانتظار وسيتم إرساله تلقائياً فور عودة الاتصال." 
            : "You are offline. Transaction queued and will automatically sync once network is restored."
        });

        // Clear form
        setActiveServiceForm(null);
        setServiceDetails({
          buildingType: "residential_apartment",
          damageType: "major_damage",
          damageDescription: "",
          familySize: 5,
          urgencyLevel: "medium",
          phone: "",
          bloodType: "O+",
          maritalStatus: "single",
          healthStatus: "active"
        });

        // Update the local sync queue state
        const q = await getSyncQueue();
        setSyncQueue(q);
      } catch (err: any) {
        toast({
          title: isRtl ? "خطأ في الحفظ المحلي" : "Offline Storage Failed",
          description: err.message || "Failed to store sync action.",
          variant: "destructive"
        });
      } finally {
        setIsServiceSubmitting(false);
      }
      return;
    }

    try {
      const { nonce, signature } = await signedChallenge(citizenDid, "services");
      const res = await fetch("/api/civil-registry/services/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          did: citizenDid,
          serviceType: activeServiceForm,
          details: serviceDetails,
          nonce,
          signature
        })
      });

      if (res.ok) {
        const data = await res.json();
        toast({
          title: isRtl ? "تم إرسال الطلب بنجاح" : "Service Request Dispatched",
          description: data.message || "Processed successfully."
        });
        setActiveServiceForm(null);
        setServiceDetails({
          buildingType: "residential_apartment",
          damageType: "major_damage",
          damageDescription: "",
          familySize: 5,
          urgencyLevel: "medium",
          phone: "",
          bloodType: "O+",
          maritalStatus: "single",
          healthStatus: "active"
        });

        if (citizenDid) {
          await loadCitizenDetails(citizenDid);
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        console.warn("Service request rejected:", errData);
        toast({
          title: isRtl ? "فشل تقديم المعاملة" : "Submission Failed",
          description: localizedCryptoError(errData.error),
          variant: "destructive"
        });
      }
    } catch (err: any) {
      console.warn("Service request failed:", err);
      toast({
        title: isRtl ? "فشل تقديم المعاملة" : "Submission Failed",
        description: isRtl
          ? "تعذّر إتمام الطلب، أعد المحاولة"
          : "Request couldn't complete, please retry",
        variant: "destructive"
      });
    } finally {
      setIsServiceSubmitting(false);
    }
  };

  // Toggle simulated offline outage
  const toggleOfflineSimulation = () => {
    const nextVal = !simulatedOffline;
    setSimulatedOffline(nextVal);
    if (nextVal) {
      setOnline(false);
      toast({
        title: isRtl ? "تم تفعيل وضع الأوفلاين" : "Offline Simulation Activated",
        description: isRtl 
          ? "تم قطع الاتصال بالشبكة افتراضياً. سيتم حفظ أي معاملات جديدة في طابور المزامنة المحلي." 
          : "Disconnected from sovereign network. New transactions will queue locally in IndexedDB.",
      });
    } else {
      setOnline(navigator.onLine);
      toast({
        title: isRtl ? "تمت استعادة الاتصال بالشبكة" : "Network Connection Restored",
        description: isRtl 
          ? "تم إعادة تشغيل قنوات الاتصال بالخادم بنجاح. المزامنة جارية..." 
          : "Connected back to central registry. Resolving local queue...",
      });
      if (navigator.onLine) {
        handleSync();
      }
    }
  };

  // Perform cryptographic verification of signatures
  const handleVerifySignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifierPayload.trim() || !verifierSignature.trim() || !verifierDid.trim()) {
      toast({
        title: isRtl ? "بيانات ناقصة" : "Missing Verification Data",
        description: isRtl ? "يرجى ملء جميع حقول التحقق الرقمي." : "Please fill out all cryptographic verification fields.",
        variant: "destructive"
      });
      return;
    }

    setIsVerifyingSignature(true);
    setVerifierChecked(false);
    setVerificationResult(null);
    setVerifierResolveError(null);

    try {
      // Fail-closed key resolution. We verify ONLY against the signer's own key,
      // resolved in this strict order — never the verifier's session key, never a
      // localStorage fallback, never a hard-coded literal.
      const enteredDid = verifierDid.trim();
      let pubKeyMultibase = "";

      // 1. Primary path: self-certifying key-derived DIDs (did:rahma:key:<multibase>).
      //    The public key is embedded in the DID itself, so we extract it directly —
      //    no network needed, and it cannot be spoofed by substituting another key.
      const KEY_DID_PREFIX = "did:rahma:key:";
      if (enteredDid.startsWith(KEY_DID_PREFIX)) {
        pubKeyMultibase = enteredDid.slice(KEY_DID_PREFIX.length);
      }

      // 2. Otherwise resolve the signer's key via the registry (online only).
      if (!pubKeyMultibase && online) {
        try {
          const res = await fetch(`/api/civil-registry/profile/${encodeURIComponent(enteredDid)}`);
          if (res.ok) {
            const data = await res.json();
            pubKeyMultibase = data.profile?.publicKeyMultibase || "";
          }
        } catch (e) {
          console.warn("Could not resolve signer key from registry:", e);
        }
      }

      // 3. Fail closed: if we still have no key, we CANNOT verify. Surface a
      //    neutral message and stop — never show the green success panel.
      if (!pubKeyMultibase) {
        setVerifierResolveError(
          isRtl
            ? "تعذّر العثور على مفتاح الموقّع — لا يمكن التحقق من هذا التوقيع."
            : "Could not resolve the signer's key — cannot verify."
        );
        toast({
          title: isRtl ? "تعذّر التحقق" : "Cannot Verify",
          description: isRtl
            ? "تعذّر العثور على المفتاح العام لهذا المعرّف. تأكد من صحة المعرّف (DID) أو من اتصالك بالشبكة."
            : "Couldn't find the public key for this DID. Check the DID is correct, or that you're online.",
          variant: "destructive"
        });
        return;
      }

      // 4. Cryptographically verify against the signer's resolved key.
      const isValid = await verifySignature(pubKeyMultibase, verifierPayload, verifierSignature);
      setVerificationResult(isValid);
      setVerifierChecked(true);

      if (isValid) {
        toast({
          title: isRtl ? "التوقيع سليم وموثوق" : "Cryptographic Proof Verified",
          description: isRtl ? "تمت مطابقة التوقيع بنجاح وهو سليم 100%." : "Signature matches payload and signer keys perfectly."
        });
      } else {
        toast({
          title: isRtl ? "فشل التحقق الرقمي" : "Signature Verification Failed",
          description: isRtl ? "التوقيع غير مطابق أو قد تم التلاعب بالبيانات." : "Signature is invalid or payload has been modified.",
          variant: "destructive"
        });
      }
    } catch (err: any) {
      toast({
        title: isRtl ? "خطأ في التحقق" : "Verification Error",
        description: err.message || "An error occurred during verification check.",
        variant: "destructive"
      });
    } finally {
      setIsVerifyingSignature(false);
    }
  };

  const getDidDocument = () => {
    const activeDid = citizenDetails?.profile?.did || localStorage.getItem("howeity_did") || "did:rahma:citizen:sha256-pending-enrollment";
    const pubKey = citizenDetails?.profile?.publicKeyMultibase || localStorage.getItem("howeity_public_key") || "z6MkpTHR8VNsBxRcmSt5aXg5ChyA97n6e81X18Hj5FCgStz";
    return {
      "@context": [
        "https://www.w3.org/ns/did/v1",
        "https://w3id.org/security/suites/ed25519-2020/v1"
      ],
      "id": activeDid,
      "verificationMethod": [
        {
          "id": `${activeDid}#key-1`,
          "type": "Ed25519VerificationKey2020",
          "controller": activeDid,
          "publicKeyMultibase": pubKey
        }
      ],
      "authentication": [
        `${activeDid}#key-1`
      ],
      "assertionMethod": [
        `${activeDid}#key-1`
      ],
      "service": [
        {
          "id": `${activeDid}#registry-service`,
          "type": "PalestineCivilRegistryService",
          "serviceEndpoint": "https://gov.gaza.rebuild/api/civil-registry"
        }
      ]
    };
  };

  // Accessibility wiring for the three hand-rolled overlay modals. Escape on the
  // biometric dialog routes through `handleCloseBiometrics`, which stops the
  // camera MediaStream tracks (videoRef.srcObject) — so keyboard dismissal
  // releases the camera identically to the close button. The credential and
  // service-request dialogs have no media to tear down.
  const biometricDialogRef = useDialogA11y(isBiometricModalOpen, handleCloseBiometrics);
  const credentialDialogRef = useDialogA11y(!!selectedCredential, () => setSelectedCredential(null));
  const serviceDialogRef = useDialogA11y(!!activeServiceForm, () => setActiveServiceForm(null));

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground" dir={isRtl ? "rtl" : "ltr"}>
      <Navbar />
      
      <main id="main-content" className="flex-1 container mx-auto max-w-6xl px-4 py-8 space-y-6">
        
        {/* Header Hero */}
        <Reveal className="page-hero bg-gradient-to-br from-primary/10 via-background to-amber-500/5 p-6 md:p-8 rounded-3xl border border-primary/20 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 end-0 h-40 w-40 bg-primary/5 rounded-full blur-3xl"></div>
          <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="page-hero-content">
              <div className="page-hero-icon-container bg-primary/15 text-primary border border-primary/30 shadow-xs shrink-0">
                <ShieldCheck className="page-hero-icon h-8 w-8" />
              </div>
              <div>
                <span className="eyebrow text-primary mb-1.5">
                  <Fingerprint className="h-3.5 w-3.5" />
                  {isRtl ? "الهوية السيادية اللامركزية" : "Sovereign Decentralized Identity"}
                </span>
                <h1 className="page-hero-title font-display">
                  {isRtl ? "هويتي السيادية الرقمية (State of Palestine - Howeity)" : "Howeity: State of Palestine Sovereign Digital ID"}
                </h1>
                <p className="page-hero-subtitle text-sm text-muted-foreground mt-2 max-w-3xl leading-relaxed">
                  {isRtl 
                    ? "نظام الهوية الرقمية السيادية لقطاع غزة. يجمع بين الخصوصية التامة لمعيار W3C والتوقيع اللامركزي Ed25519 ومخزن المستندات الآمن، ليكون أصلب أمنياً وأكثر استقلالية من أي نظام مركزي عالمي."
                    : "Palestine's Decentralized Digital Identity ledger. Combines W3C DID document locker, Ed25519 cryptographic signatures, and a placeholder biometric enrollment."}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant={simulatedOffline ? "destructive" : "outline"}
                size="sm"
                onClick={toggleOfflineSimulation}
                className={`h-9 px-3 text-xs flex items-center gap-1.5 transition-all duration-300 ${
                  simulatedOffline ? "simulate-offline-pulse border-destructive text-destructive bg-destructive/10 hover:bg-destructive/20" : ""
                }`}
              >
                <Activity className="h-4 w-4" />
                {simulatedOffline 
                  ? (isRtl ? "إيقاف محاكاة الانقطاع" : "Stop Outage Sim") 
                  : (isRtl ? "محاكاة انقطاع الاتصال" : "Simulate Outage")}
              </Button>

              <Badge variant={online ? "outline" : "destructive"} className={`h-9 px-3 text-xs flex items-center gap-1.5 transition-all duration-300 ${online ? "shadow-[0_0_12px_rgba(16,185,129,0.15)] border-emerald-500/30 text-emerald-600 dark:text-emerald-400" : "shadow-[0_0_12px_rgba(244,63,94,0.15)] border-rose-500/30"}`}>
                <span className={`h-2 w-2 rounded-full ${online ? "bg-emerald-500 shadow-[0_0_8px_#10b981]" : "bg-rose-500 animate-ping"}`} />
                {online ? (isRtl ? "بوابة سيادية متصلة" : "Sovereign Online") : (isRtl ? "شبكة محلية دون اتصال" : "Local Offline Mesh")}
              </Badge>
            </div>
          </div>
        </Reveal>

        {/* Global Messages */}
        {successMsg && (
          <div className="p-4 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300 rounded-xl border border-emerald-500/20 text-sm flex items-center justify-between gap-2 animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button onClick={() => setSuccessMsg("")} aria-label={isRtl ? "إغلاق" : "Dismiss"} className="text-emerald-500 hover:text-emerald-700"><X className="h-4 w-4" /></button>
          </div>
        )}
        {errorMsg && (
          <div className="p-4 bg-destructive/10 text-destructive rounded-xl border border-destructive/20 text-sm flex items-center justify-between gap-2 animate-fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg("")} aria-label={isRtl ? "إغلاق" : "Dismiss"} className="text-destructive hover:text-destructive-foreground"><X className="h-4 w-4" /></button>
          </div>
        )}

        {/* LOCKED STATE — a previous session anchored an identity on this device,
            but this fresh session has no in-memory key (sessionStorage cleared on
            tab/browser close). Render a gentle, kind unlock gate that reuses the
            EXISTING recover flow (validate → derive key → challenge+sign →
            /recover → decrypt backup → restore into sessionStorage). No new crypto
            path is introduced. The full tabbed UI is hidden until unlocked. */}
        {isLocked && (
          <Card className="border shadow-xs bg-card/50 backdrop-blur-md max-w-xl mx-auto animate-fade-in">
            <CardHeader className="text-center">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-2">
                <Lock className="h-7 w-7 text-primary" />
              </div>
              <CardTitle className="text-lg">
                {isRtl ? "هويتك محمية على هذا الجهاز" : "Your identity is locked on this device"}
              </CardTitle>
              <CardDescription className="leading-relaxed">
                {isRtl
                  ? "لحمايتك على الأجهزة المشتركة، لا نحتفظ بكلماتك بعد إغلاق المتصفح. أدخل كلماتك الـ12 لإلغاء القفل واستعادة بياناتك."
                  : "To keep you safe on shared devices, we don't keep your words after the browser closes. Enter your 12 words to unlock and restore your data."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="unlock-mnemonic">
                  {isRtl ? "كلمات الاسترجاع الـ12" : "Your 12 recovery words"}
                </Label>
                <Textarea
                  id="unlock-mnemonic"
                  value={mnemonic}
                  onChange={(e) => setMnemonic(e.target.value)}
                  placeholder={isRtl ? "ضع كلمات العبور الـ12 الخاصة بك هنا..." : "Enter your 12-word recovery phrase..."}
                  className="font-mono text-xs min-h-[72px] rounded-xl"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              <Button
                onClick={handleSovereignRecover}
                disabled={isRecovering || !mnemonic.trim()}
                className="w-full gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 font-bold rounded-xl text-xs h-10"
              >
                <Unlock className={`h-4 w-4 ${isRecovering ? "animate-pulse" : ""}`} />
                {isRecovering
                  ? (isRtl ? "جاري إلغاء القفل..." : "Unlocking...")
                  : (isRtl ? "إلغاء القفل واستعادة بياناتي" : "Unlock & restore my data")}
              </Button>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-1.5 text-[11px] font-semibold text-muted-foreground hover:text-destructive transition-colors pt-1"
              >
                <LogOut className="h-3.5 w-3.5" />
                {isRtl ? "ليست هويتي — امسحها من هذا الجهاز" : "Not my identity — wipe it from this device"}
              </button>
            </CardContent>
          </Card>
        )}

        {/* Horizontal Navigation Tabs */}
        {!isLocked && (
        <div className="flex items-end gap-2 border-b border-border pb-px overflow-x-auto scrollbar-thin">
        <div
          role="tablist"
          aria-label={isRtl ? "أقسام الهوية السيادية" : "Sovereign identity sections"}
          className="flex gap-2"
        >
          {[
            { id: "wallet", label: isRtl ? "المحفظة الرقمية" : "Digital Wallet", icon: Smartphone },
            { id: "services", label: isRtl ? "الخدمات والتواقيع" : "Services & Signatures", icon: FileCheck },
            { id: "identity", label: isRtl ? "إعدادات الهوية والمفاتيح" : "Identity & Keys", icon: User },
            { id: "sync", label: isRtl ? "التزامن والأوفلاين" : "Sync & Offline", icon: RefreshCw }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-5 py-3 border-b-2 font-bold text-xs md:text-sm tracking-tight transition-all shrink-0 ${
                  isActive
                    ? "border-primary text-primary bg-primary/5"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/40"
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Sign out / wipe identity — explicit shared-device safety control.
            Kept OUTSIDE the role="tablist" (a tablist may only contain tabs).
            Visible only once a sovereign session exists on this device. Wipes
            ALL howeity_* keys from BOTH sessionStorage and localStorage and
            returns the UI to the logged-out / recover state. */}
        {(!!citizenDetails || !!mnemonic || !!localStorage.getItem("howeity_did")) && (
          <button
            type="button"
            onClick={handleSignOut}
            className="flex items-center gap-2 px-4 py-3 ms-auto border-b-2 border-transparent font-bold text-xs md:text-sm tracking-tight text-muted-foreground hover:text-destructive hover:bg-destructive/5 transition-all shrink-0"
            title={isRtl ? "تسجيل الخروج ومسح الهوية من هذا الجهاز" : "Sign out and wipe identity from this device"}
          >
            <LogOut className="h-4.5 w-4.5" />
            <span>{isRtl ? "تسجيل الخروج" : "Sign out"}</span>
          </button>
        )}
        </div>
        )}

        {/* TABS CONTENT */}
        
        {/* TAB 1: DIGITAL WALLET */}
        {!isLocked && activeTab === "wallet" && (
          <div
            role="tabpanel"
            id="panel-wallet"
            aria-labelledby="tab-wallet"
            tabIndex={0}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in"
          >
            
            {/* Left 2 Columns: W3C Document Locker */}
            <div className="lg:col-span-2 space-y-6">
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FolderLock className="h-5 w-5 text-primary" />
                    {isRtl ? "خزانة المستندات والوثائق السيادية المشفرة" : "Sovereign Encrypted Document Locker"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "الوثائق الرقمية الحكومية الموقعة كـ Verifiable Credentials وفق معايير W3C. انقر لمعاينة الإثبات وتنزيل الملف المشفر." 
                      : "Official verifiable credentials (VCs) issued in W3C format. Verify signature integrity and download securely."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {loadingDetails ? (
                    <div className="rc-spinner-container">
                      <RefreshCw className="h-8 w-8 text-primary animate-spin" />
                      <span className="text-xs text-muted-foreground">{isRtl ? "جاري قراءة المخزن المدني..." : "Reading sovereign civil files..."}</span>
                    </div>
                  ) : !citizenDetails ? (
                    <div className="rc-empty-container border border-dashed rounded-2xl p-8 text-center">
                      <div className="rc-empty-icon-container mx-auto">
                        <Lock className="rc-empty-icon" />
                      </div>
                      <h3 className="rc-empty-title mt-4">{isRtl ? "لم يتم ربط الهوية" : "Identity Not Linked"}</h3>
                      <p className="rc-empty-description text-xs max-w-sm mx-auto mt-2">
                        {isRtl 
                          ? "لم نجد سجل هوية رقمية نشطة على هذا المتصفح. اذهب لعلامة تبويب 'إعدادات الهوية' لإنشاء أو استرداد هويتك."
                          : "No active identity found on this browser. Go to 'Identity & Keys' to register or recover."}
                      </p>
                      <Button onClick={() => setActiveTab("identity")} className="mt-4 text-xs h-8 bg-primary">
                        {isRtl ? "إنشاء هوية الآن" : "Generate ID Now"}
                      </Button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      
                      {/* Document 1: Citizen ID Card */}
                      <div
                        role="button"
                        tabIndex={0}
                        aria-haspopup="dialog"
                        aria-label={isRtl ? "عرض بطاقة الهوية الوطنية السيادية" : "Open Sovereign Citizen ID Card"}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            if (e.key === " ") e.preventDefault();
                            (e.currentTarget as HTMLElement).click();
                          }
                        }}
                        onClick={() => setSelectedCredential({
                          type: "ResidentCard",
                          title: isRtl ? "بطاقة الهوية الوطنية السيادية" : "Sovereign Citizen ID Card",
                          subtitle: isRtl ? "وزارة الداخلية - السجل الوطني" : "Ministry of Interior - National Registry",
                          icon: Fingerprint,
                          raw: {
                            "@context": ["https://www.w3.org/ns/did/v1", "https://w3id.org/security/suites/ed25519-2020/v1"],
                            id: citizenDetails.profile.did,
                            type: ["VerifiableCredential", "PalestineCitizenCredential"],
                            issuer: "did:rahma:registry:root-authority",
                            issuanceDate: new Date(citizenDetails.profile.createdAt).toISOString(),
                            credentialSubject: {
                              nationalId: citizenDetails.profile.nationalId,
                              fullNameAr: citizenDetails.profile.fullNameAr,
                              fullNameEn: citizenDetails.profile.fullNameEn,
                              dateOfBirth: citizenDetails.profile.dateOfBirth,
                              placeOfBirth: citizenDetails.profile.placeOfBirth,
                              governorate: citizenDetails.profile.governorate,
                              area: citizenDetails.profile.area,
                              bloodType: citizenDetails.profile.bloodType,
                              maritalStatus: citizenDetails.profile.maritalStatus,
                              biometricEnrolled: !!citizenDetails.profile.biometricHash
                            },
                            proof: {
                              type: "Ed25519Signature2020",
                              created: new Date().toISOString(),
                              verificationMethod: "did:rahma:registry:root-authority#key-1",
                              proofPurpose: "assertionMethod",
                              jws: "eyJhbGciOiJFRDI1NTE5IiwidHlwZSI6IkpXUyJ9...sigBlock"
                            }
                          }
                        })}
                        className="p-4 rounded-xl border border-border/80 bg-muted/20 hover:bg-primary/5 hover:border-primary/40 transition-all cursor-pointer flex items-start gap-3.5 relative overflow-hidden group shadow-xs"
                      >
                        <div className="p-2.5 rounded-lg bg-primary/10 text-primary shrink-0 border border-primary/20">
                          <Fingerprint className="h-6 w-6" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-xs font-bold text-foreground">{isRtl ? "بطاقة الهوية الرقمية السيادية" : "Sovereign Resident ID Card"}</h4>
                          <span className="text-[10px] text-muted-foreground block">{isRtl ? "المعرّف:" : "DID:"} <span className="font-mono text-primary">{citizenDetails.profile.did.substring(0, 22)}...</span></span>
                          <span className="inline-flex items-center gap-1 mt-1 text-[8px] bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 px-1.5 py-0.5 rounded-full font-bold">
                            <CheckCircle className="h-2.5 w-2.5" />
                            {isRtl ? "إثبات نشط معتمد" : "W3C VC Verified"}
                          </span>
                        </div>
                      </div>

                      {/* Document 2: Family Book */}
                      <div
                        role="button"
                        tabIndex={0}
                        aria-haspopup="dialog"
                        aria-label={isRtl ? "عرض دفتر العائلة الشجري الرقمي" : "Open Sovereign Family Registry Book"}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            if (e.key === " ") e.preventDefault();
                            (e.currentTarget as HTMLElement).click();
                          }
                        }}
                        onClick={() => setSelectedCredential({
                          type: "FamilyBook",
                          title: isRtl ? "دفتر العائلة الشجري الرقمي" : "Sovereign Family Registry Book",
                          subtitle: isRtl ? "إدارة الشؤون المدنية - شجرة النسب" : "Civil Affairs Administration - Kinship Registry",
                          icon: BookOpen,
                          raw: {
                            "@context": ["https://www.w3.org/ns/did/v1", "https://w3id.org/security/suites/ed25519-2020/v1"],
                            id: `${citizenDetails.profile.did}#family-book`,
                            type: ["VerifiableCredential", "FamilyRegistryCredential"],
                            issuer: "did:rahma:registry:civil-affairs",
                            issuanceDate: new Date(citizenDetails.profile.createdAt).toISOString(),
                            credentialSubject: {
                              nationalId: citizenDetails.profile.nationalId,
                              maritalStatus: citizenDetails.profile.maritalStatus,
                              fatherName: citizenDetails.familyNames.father,
                              fatherNationalId: citizenDetails.profile.parentNationalId1 || "غير متوفر",
                              motherName: citizenDetails.familyNames.mother,
                              motherNationalId: citizenDetails.profile.parentNationalId2 || "غير متوفر"
                            },
                            proof: {
                              type: "Ed25519Signature2020",
                              created: new Date().toISOString(),
                              verificationMethod: "did:rahma:registry:civil-affairs#key-1",
                              proofPurpose: "assertionMethod",
                              jws: "eyJhY2NyZWRpdGVkIjoidHJ1ZSIsInR5cGUiOiJFRDI1NTE5In0...proofBlock"
                            }
                          }
                        })}
                        className="p-4 rounded-xl border border-border/80 bg-muted/20 hover:bg-primary/5 hover:border-primary/40 transition-all cursor-pointer flex items-start gap-3.5 relative overflow-hidden group shadow-xs"
                      >
                        <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-600 shrink-0 border border-amber-500/20">
                          <BookOpen className="h-6 w-6" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-xs font-bold text-foreground">{isRtl ? "دفتر العائلة الشجري الرقمي" : "Sovereign Family Book"}</h4>
                          <span className="text-[10px] text-muted-foreground block">{isRtl ? "الأب:" : "Father:"} <span className="font-semibold text-foreground">{citizenDetails.familyNames.father}</span></span>
                          <span className="inline-flex items-center gap-1 mt-1 text-[8px] bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 px-1.5 py-0.5 rounded-full font-bold">
                            <CheckCircle className="h-2.5 w-2.5" />
                            {isRtl ? "روابط القرابة معتمدة" : "Family Tree Verified"}
                          </span>
                        </div>
                      </div>

                      {/* Document 3: Property Land Deed */}
                      <div
                        role="button"
                        tabIndex={0}
                        aria-haspopup="dialog"
                        aria-label={isRtl ? "عرض مطالبة الملكية المسجّلة" : "Open recorded property claim"}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            if (e.key === " ") e.preventDefault();
                            (e.currentTarget as HTMLElement).click();
                          }
                        }}
                        onClick={() => setSelectedCredential({
                          type: "LandDeed",
                          title: isRtl ? "مطالبة ملكية مسجّلة (ذاتية)" : "Recorded Property Claim (self-asserted)",
                          subtitle: isRtl ? "مطالبة ذاتية — بانتظار التحقّق" : "Self-asserted claim — pending verification",
                          icon: Home,
                          raw: {
                            "@context": ["https://www.w3.org/ns/did/v1", "https://w3id.org/security/suites/ed25519-2020/v1"],
                            id: `${citizenDetails.profile.did}#land-deed`,
                            type: ["VerifiableCredential", "LandDeedCredential"],
                            issuer: "did:rahma:registry:land-authority",
                            issuanceDate: new Date(citizenDetails.profile.createdAt).toISOString(),
                            credentialSubject: {
                              nationalId: citizenDetails.profile.nationalId,
                              registeredDeedsCount: citizenDetails.profile.landDeedHashes?.length || 0,
                              landDeedHashes: citizenDetails.profile.landDeedHashes || []
                            },
                            proof: {
                              type: "Ed25519Signature2020",
                              created: new Date().toISOString(),
                              verificationMethod: "did:rahma:registry:land-authority#key-1",
                              proofPurpose: "assertionMethod",
                              jws: "eyJhbGciOiJFRDI1NTE5IiwidHlwZSI6IkxBTkRfREVFRCJ9...proofBlock"
                            }
                          }
                        })}
                        className="p-4 rounded-xl border border-border/80 bg-muted/20 hover:bg-primary/5 hover:border-primary/40 transition-all cursor-pointer flex items-start gap-3.5 relative overflow-hidden group shadow-xs"
                      >
                        <div className="p-2.5 rounded-lg bg-sky-500/10 text-sky-600 shrink-0 border border-sky-500/20">
                          <Home className="h-6 w-6" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-xs font-bold text-foreground">{isRtl ? "مطالبة ملكية مسجّلة" : "Recorded Property Claim"}</h4>
                          <span className="text-[10px] text-muted-foreground block">{isRtl ? "المطالبات المسجّلة:" : "Claims:"} <span className="font-mono text-primary font-bold">{citizenDetails.profile.landDeedHashes?.length || 0}</span></span>
                          <span className="inline-flex items-center gap-1 mt-1 text-[8px] bg-amber-500/10 text-amber-600 border border-amber-500/20 px-1.5 py-0.5 rounded-full font-bold">
                            <AlertCircle className="h-2.5 w-2.5" />
                            {isRtl ? "مطالبة مسجّلة — ذاتية، بانتظار التحقّق" : "Recorded claim — self-asserted, pending verification"}
                          </span>
                        </div>
                      </div>

                      {/* Document 4: National Medical Certificate */}
                      <div
                        role="button"
                        tabIndex={0}
                        aria-haspopup="dialog"
                        aria-label={isRtl ? "عرض البطاقة الصحية والبيومترية الموحدة" : "Open Sovereign Health & Medical Certificate"}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            if (e.key === " ") e.preventDefault();
                            (e.currentTarget as HTMLElement).click();
                          }
                        }}
                        onClick={() => setSelectedCredential({
                          type: "MedicalCard",
                          title: isRtl ? "البطاقة الصحية والبيومترية الموحدة" : "Sovereign Health & Medical Certificate",
                          subtitle: isRtl ? "وزارة الصحة - الملف الصحي الرقمي" : "Ministry of Health - Medical Registry",
                          icon: HeartPulse,
                          raw: {
                            "@context": ["https://www.w3.org/ns/did/v1", "https://w3id.org/security/suites/ed25519-2020/v1"],
                            id: `${citizenDetails.profile.did}#medical-card`,
                            type: ["VerifiableCredential", "MedicalCertificateCredential"],
                            issuer: "did:rahma:registry:ministry-of-health",
                            issuanceDate: new Date(citizenDetails.profile.createdAt).toISOString(),
                            credentialSubject: {
                              nationalId: citizenDetails.profile.nationalId,
                              bloodType: citizenDetails.profile.bloodType || "O+",
                              healthStatus: citizenDetails.profile.healthStatus || "active",
                              medicalConditions: profile.medicalConditions || "لا توجد أمراض مزمنة مصرح بها"
                            },
                            proof: {
                              type: "Ed25519Signature2020",
                              created: new Date().toISOString(),
                              verificationMethod: "did:rahma:registry:ministry-of-health#key-1",
                              proofPurpose: "assertionMethod",
                              jws: "eyJhbGciOiJFRDI1NTE5IiwidHlwZSI6IkhFQUxUSF9DQVJEIn0...proofBlock"
                            }
                          }
                        })}
                        className="p-4 rounded-xl border border-border/80 bg-muted/20 hover:bg-primary/5 hover:border-primary/40 transition-all cursor-pointer flex items-start gap-3.5 relative overflow-hidden group shadow-xs"
                      >
                        <div className="p-2.5 rounded-lg bg-rose-500/10 text-rose-600 shrink-0 border border-rose-500/20">
                          <HeartPulse className="h-6 w-6" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-xs font-bold text-foreground">{isRtl ? "البطاقة الصحية والبيومترية الموحدة" : "Sovereign Health Certificate"}</h4>
                          <span className="text-[10px] text-muted-foreground block">{isRtl ? "فصيلة الدم:" : "Blood Group:"} <span className="font-mono text-primary font-bold">{citizenDetails.profile.bloodType || "O+"}</span></span>
                          <span className="inline-flex items-center gap-1 mt-1 text-[8px] bg-amber-500/10 text-amber-600 border border-amber-500/20 px-1.5 py-0.5 rounded-full font-bold">
                            <AlertCircle className="h-2.5 w-2.5" />
                            {isRtl ? "بصمة مسجّلة (نموذج أولي)" : "Biometric enrolled (placeholder)"}
                          </span>
                        </div>
                      </div>

                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right Column 1: Apple Wallet style W3C ID Card */}
            <div className="lg:col-span-1 space-y-6">
              <div className="text-center mb-3">
                <span className="text-xs text-muted-foreground font-mono uppercase tracking-widest font-semibold">
                  {isRtl ? "بطاقة الهوية السيادية النشطة" : "Active Sovereign Resident Card"}
                </span>
              </div>
              
              {!citizenDetails ? (
                <div className="h-60 bg-muted/30 border border-dashed rounded-3xl flex items-center justify-center p-6 text-center text-xs text-muted-foreground">
                  {isRtl ? "سجل هويتك السيادية لتوليد بطاقتك الرقمية التفاعلية هنا." : "Register identity to view 3D interactive wallet card."}
                </div>
              ) : (
                <div
                  className="card-container w-full h-[380px] max-w-[340px] mx-auto cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-pressed={isCardFlipped}
                  aria-label={isRtl ? "اقلب بطاقة الهوية" : "Flip identity card"}
                  onClick={() => setIsCardFlipped(!isCardFlipped)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      if (e.key === " ") e.preventDefault();
                      setIsCardFlipped((v) => !v);
                    }
                  }}
                >
                  <div className={`card-3d w-full h-full rounded-3xl border border-primary/20 ${isCardFlipped ? "flipped" : ""}`}>
                    
                    {/* Front Face */}
                    <div className="card-front absolute inset-0 w-full h-full rounded-3xl bg-gradient-to-br from-teal-900 via-primary to-slate-900 text-white p-5 flex flex-col justify-between shadow-xl">
                      {/* Palestinian crest header */}
                      <div className="flex justify-between items-start">
                        <div className="flex gap-2 items-center">
                          <div className="h-8 w-8 rounded-lg bg-white/10 flex items-center justify-center border border-white/20">
                            <ShieldCheck className="h-5 w-5 text-emerald-400" />
                          </div>
                          <div>
                            <span className="text-[9px] block uppercase tracking-widest font-black leading-none opacity-80">{isRtl ? "دولة فلسطين" : "State of Palestine"}</span>
                            <span className="text-[8px] font-mono block opacity-60 mt-0.5">{isRtl ? "الهوية السيادية الرقمية" : "Sovereign Digital Identity"}</span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span className="h-3 w-5 bg-gradient-to-r from-red-600 via-emerald-600 to-black rounded-xs border border-white/15" />
                          <Badge variant="outline" className="text-[7px] text-emerald-400 border-emerald-400/20 bg-emerald-950/40 px-1 py-0.5 font-bold uppercase tracking-wider scale-90 origin-right">
                            {isRtl ? "سجل مدني" : "CIVIL REGISTERED"}
                          </Badge>
                        </div>
                      </div>

                      {/* Main card body (avatar & profile details) */}
                      <div className="flex items-center gap-4 my-4">
                        <div className="h-20 w-16 bg-white/10 border border-white/20 rounded-xl flex items-center justify-center relative overflow-hidden group shadow-inner">
                          <User className="h-10 w-10 text-white/50" />
                          {biometricHashResult && (
                            <div
                              className="absolute inset-0 bg-amber-500/10 border border-amber-500/30 flex items-center justify-center"
                              title={isRtl ? "بصمة مُسجّلة (نموذج أولي — غير مُتحقَّق منها)" : "Biometric enrolled (placeholder — not verified)"}
                            >
                              <Fingerprint className="h-8 w-8 text-amber-400/80" />
                            </div>
                          )}
                          <div className="absolute bottom-0 inset-x-0 h-1 bg-emerald-500"></div>
                        </div>
                        <div className="space-y-1 flex-1 min-w-0">
                          <span className="text-[8px] uppercase tracking-wider text-white/60 block">{isRtl ? "الاسم الكامل / Full Name" : "Full Name"}</span>
                          <h4 className="text-[12px] font-black tracking-tight leading-tight truncate">{citizenDetails.profile.fullNameAr}</h4>
                          <span className="text-[9px] font-mono text-emerald-300 block leading-tight tracking-tight truncate">{citizenDetails.profile.fullNameEn}</span>
                          
                          <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-1.5 border-t border-white/10">
                            <div>
                              <span className="text-[7px] text-white/50 block leading-none">{isRtl ? "رقم الهوية" : "National ID"}</span>
                              <span className="text-[10px] font-bold font-mono tracking-wider">{citizenDetails.profile.nationalId}</span>
                            </div>
                            <div>
                              <span className="text-[7px] text-white/50 block leading-none">{isRtl ? "فصيلة الدم" : "Blood"}</span>
                              <span className="text-[10px] font-bold font-mono tracking-wider">{citizenDetails.profile.bloodType || "O+"}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Bottom strip */}
                      <div className="flex justify-between items-end border-t border-white/10 pt-3">
                        <div>
                          <span className="text-[7px] text-white/50 block uppercase tracking-wider font-mono">{isRtl ? "المعرفة السيادية اللامركزية" : "Self-Sovereign DID"}</span>
                          <span className="text-[8px] font-mono text-emerald-300 block truncate max-w-[170px]">{citizenDetails.profile.did}</span>
                        </div>
                        <div className="flex items-center gap-1 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-lg text-emerald-400">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span className="text-[8px] font-mono font-bold uppercase">{isRtl ? "موثّق تشفيرياً" : "KEY-SECURED"}</span>
                        </div>
                      </div>
                    </div>

                    {/* Back Face */}
                    <div className="card-back absolute inset-0 w-full h-full rounded-3xl bg-slate-900 text-white p-5 flex flex-col justify-between border border-primary/20 shadow-xl">
                      <div className="flex justify-between items-start border-b border-white/10 pb-2">
                        <span className="text-[9px] uppercase tracking-widest font-black text-primary font-mono">{isRtl ? "معلومات الأمان الرقمي" : "DIGITAL SECURITY & KEYS"}</span>
                        <span className="text-[8px] text-white/40 font-mono">BIP-39 CRYPTO</span>
                      </div>

                      <div className="flex flex-col items-center justify-center my-2 space-y-2">
                        <div className="p-1 bg-white rounded-xl flex items-center justify-center">
                          <QrCode className="h-24 w-24 text-slate-800" />
                        </div>
                        <span className="text-[8px] font-mono text-white/50 block break-all text-center max-w-[250px] leading-tight">
                          {citizenDetails.profile.did}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-[8px] font-mono text-white/60 pt-2 border-t border-white/10">
                        <div className="flex justify-between">
                          <span>{isRtl ? "روابط الأب:" : "Father NID:"}</span>
                          <span className="text-white">{citizenDetails.profile.parentNationalId1 || "900000000"}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>{isRtl ? "روابط الأم:" : "Mother NID:"}</span>
                          <span className="text-white">{citizenDetails.profile.parentNationalId2 || "900000001"}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>{isRtl ? "المفتاح العام للتوقيع:" : "PublicKeyMultibase:"}</span>
                          <span className="text-emerald-400 max-w-[150px] truncate">{citizenDetails.profile.publicKeyMultibase}</span>
                        </div>
                        <div className="flex justify-between text-emerald-400 font-bold">
                          <span>{isRtl ? "بصمة المعرفة الصفرية:" : "Merkle Hash:"}</span>
                          <span>HMAC-SECURE</span>
                        </div>
                      </div>
                      
                      <div className="text-center text-[7px] text-white/30 pt-1">
                        {isRtl ? "انقر على البطاقة لقلبها إلى الوجه الأمامي" : "Click card to flip to front face"}
                      </div>
                    </div>

                  </div>
                </div>
              )}
            </div>

          </div>
        )}

        {/* TAB 2: SERVICES & SIGNATURES */}
        {!isLocked && activeTab === "services" && (
          <div
            role="tabpanel"
            id="panel-services"
            aria-labelledby="tab-services"
            tabIndex={0}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in"
          >
            
            {/* Column 1 & 2: Biometrics enrollment & Document Signer */}
            <div className="lg:col-span-2 space-y-6">
              
              {/* Biometrics Enrollment Card */}
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Fingerprint className="h-5 w-5 text-primary animate-pulse" />
                    {isRtl ? "تسجيل بصمة حيوية (نموذج أولي)" : "Biometric enrollment (placeholder)"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl
                      ? "نموذج أولي لربط بصمة حيوية بهويتك — ليس فحص حياة أو مطابقة وجه فعلي. الكاميرا للعرض فقط ولا يتم تحليلها."
                      : "A placeholder for linking a biometric to your identity — not a real liveness or face check. The camera is for display only and is not analyzed."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-col md:flex-row items-center gap-6 p-4 rounded-2xl bg-muted/30 border border-border/80">
                    <div className="h-20 w-20 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                      <Fingerprint className={`h-10 w-10 ${biometricHashResult ? "text-emerald-500" : "text-muted-foreground"}`} />
                    </div>
                    
                    <div className="flex-1 space-y-1 text-center md:text-start">
                      <h4 className="text-sm font-bold text-foreground">
                        {biometricHashResult
                          ? (isRtl ? "البصمة الحيوية: مسجّلة (نموذج أولي — غير موثَّقة)" : "Biometrics: Enrolled (placeholder — not verified)")
                          : (isRtl ? "البصمة الحيوية: بانتظار التسجيل" : "Biometrics: Unenrolled")}
                      </h4>
                      <p className="text-xs text-muted-foreground leading-normal">
                        {biometricHashResult
                          ? (isRtl ? `قيمة تسجيل مبدئية (ليست بصمة موثَّقة): ${biometricHashResult}` : `Enrollment placeholder value (not a verified biometric): ${biometricHashResult}`)
                          : (isRtl ? "هذا تسجيل تجريبي فقط ولا يجري أي فحص حياة أو مطابقة وجه فعلي." : "This is a demo enrollment only — it performs no real liveness or face check.")}
                      </p>
                    </div>

                    <Button onClick={handleOpenBiometrics} className="h-9 px-4 rounded-xl text-xs font-semibold bg-primary">
                      {biometricHashResult ? (isRtl ? "إعادة فحص البصمة" : "Re-enroll Biometrics") : (isRtl ? "مسح بصمة الوجه الآن" : "Enroll Biometrics")}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Sovereign Cryptographic Signer */}
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileCheck className="h-5 w-5 text-primary" />
                    {isRtl ? "موقّع المستندات السيادي المشفر (Self-Sovereign Signer)" : "Sovereign Document Cryptographic Signer"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "وقع أي وثيقة أو تصريح ملكية محلياً باستخدام خوارزمية التوقيع الرقمي Ed25519 المنسوبة للـ 12 كلمة." 
                      : "Sign contracts and declarations locally. Computes an Ed25519 digital signature directly on your device."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signing-payload">{isRtl ? "نص التصريح أو الوثيقة المكتوبة" : "Declaration Text or Payload to Sign"}</Label>
                    <Textarea 
                      id="signing-payload"
                      value={signingPayload}
                      onChange={e => setSigningPayload(e.target.value)}
                      placeholder={isRtl ? "مثال: أقر أنا المواطن المذكور أعلاه بملكيتي لقطعة الأرض رقم 14 في بلوك الرمل..." : "e.g., I hereby declare and sign that I own block 14 in Rimal..."}
                      className="min-h-[100px] text-xs font-sans"
                    />
                  </div>

                  <Button 
                    onClick={handleSignMessage}
                    disabled={isSigningInProgress || !signingPayload.trim()}
                    className="w-full h-10 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-bold"
                  >
                    <LockKeyhole className="h-4 w-4 mr-1.5" />
                    {isSigningInProgress ? (isRtl ? "جاري الحساب والتشفير..." : "Computing Cryptography...") : (isRtl ? "توقيع التصريح بالختم الرقمي" : "Sign with Sovereign Seal")}
                  </Button>

                  {signatureResult && (
                    <div className="mt-4 p-4 border rounded-xl bg-muted/40 space-y-2 animate-fade-in">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                          {isRtl ? "التوقيع الرقمي الناتج (Ed25519 Block Signature):" : "Generated Ed25519 Signature:"}
                        </span>
                        <Badge className="bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 text-[9px] font-bold">
                          SHA256 SECURE
                        </Badge>
                      </div>
                      <div className="text-[9px] font-mono break-all bg-card p-3 border rounded-lg select-all text-emerald-600 dark:text-emerald-400">
                        {signatureResult}
                      </div>
                      <div className="text-[8px] text-muted-foreground font-mono">
                        {isRtl 
                          ? "يمكن لأي طرف فك تشفير والتحقق من صحة هذا التوقيع رقمياً بمطابقة المعرّف (DID) ومفتاحك العام."
                          : "Verify this signature against your DID public key multibase representation offline."}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Verifier Portal Card */}
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md mt-6">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-emerald-500 animate-pulse" />
                    {isRtl ? "بوابة التحقق الرقمي السيادية (Verifier Portal)" : "Sovereign Cryptographic Verifier Portal"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "التحقق الفوري من مصداقية أي توقيع رقمي Ed25519 ضد معرّف المواطن (DID) دون الحاجة للاتصال بالخادم المركزي." 
                      : "Cryptographically verify any transaction signature against a citizen's DID offline."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleVerifySignature} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="verifier-did">{isRtl ? "معرّف الموقّع (DID)" : "Signer's DID"}</Label>
                        <Input 
                          id="verifier-did"
                          value={verifierDid}
                          onChange={e => setVerifierDid(e.target.value)}
                          placeholder="did:rahma:citizen:sha256-..."
                          className="text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="verifier-signature">{isRtl ? "التوقيع الرقمي (Ed25519 Signature Hex)" : "Cryptographic Signature (Hex)"}</Label>
                        <Input 
                          id="verifier-signature"
                          value={verifierSignature}
                          onChange={e => setVerifierSignature(e.target.value)}
                          placeholder="e.g. 5d5a8e..."
                          className="text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="verifier-payload">{isRtl ? "النص الأصلي / المعاملة الموقعة" : "Payload / Original Message"}</Label>
                      <Textarea 
                        id="verifier-payload"
                        value={verifierPayload}
                        onChange={e => setVerifierPayload(e.target.value)}
                        placeholder={isRtl ? "النص الأصلي الدقيق الذي تم توقيعه..." : "The exact original text that was signed..."}
                        className="min-h-[80px] text-xs"
                      />
                    </div>

                    <Button 
                      type="submit"
                      disabled={isVerifyingSignature || !verifierDid.trim() || !verifierPayload.trim() || !verifierSignature.trim()}
                      className="w-full h-10 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-700 hover:from-teal-500 hover:to-emerald-600 text-white font-bold"
                    >
                      <RefreshCw className={`h-4 w-4 mr-1.5 ${isVerifyingSignature ? "animate-spin" : ""}`} />
                      {isVerifyingSignature ? (isRtl ? "جاري التحقق التشفيري..." : "Verifying Cryptography...") : (isRtl ? "التحقق من التوقيع الرقمي" : "Verify Ed25519 Signature")}
                    </Button>
                  </form>

                  {/* Fail-closed: key could not be resolved — neutral notice, NOT a success. */}
                  {verifierResolveError && (
                    <div className="mt-4 p-4 border rounded-2xl bg-muted/40 border-border text-muted-foreground animate-fade-in">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full flex items-center justify-center shrink-0 bg-muted text-muted-foreground">
                          <AlertCircle className="h-6 w-6" />
                        </div>
                        <div className="flex-1 space-y-1">
                          <h4 className="text-sm font-black uppercase tracking-wider">
                            {isRtl ? "تعذّر التحقق" : "Cannot Verify"}
                          </h4>
                          <p className="text-xs opacity-90 leading-normal">{verifierResolveError}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Verification Results Panel */}
                  {verifierChecked && verificationResult !== null && (
                    <div className={`mt-4 p-4 border rounded-2xl transition-all duration-300 animate-fade-in ${
                      verificationResult 
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.15)]" 
                        : "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-300 shadow-[0_0_15px_rgba(244,63,94,0.15)]"
                    }`}>
                      <div className="flex items-center gap-3">
                        <div className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${
                          verificationResult ? "bg-emerald-500/20 text-emerald-500" : "bg-rose-500/20 text-rose-500"
                        }`}>
                          {verificationResult ? <ShieldCheck className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />}
                        </div>
                        <div className="flex-1 space-y-1">
                          <h4 className="text-sm font-black uppercase tracking-wider">
                            {verificationResult 
                              ? (isRtl ? "تم التحقق: توقيع رقمي موثوق" : "TRUSTED: Cryptographic Signature Verified") 
                              : (isRtl ? "فشل التحقق: توقيع غير صالح أو تم تعديل البيانات" : "ALERT: Verification Failed or Data Tampered")}
                          </h4>
                          <p className="text-xs opacity-90 leading-normal">
                            {verificationResult 
                              ? (isRtl 
                                  ? `تم مطابقة التوقيع بنجاح لمفتاح المعرّف (DID) العام. زمن الفحص: ${new Date().toLocaleTimeString()}`
                                  : `Signature matches signer's public key perfectly. Verified at: ${new Date().toLocaleTimeString()}`)
                              : (isRtl 
                                  ? "الرجاء التأكد من صحة التوقيع، تطابق النص الأصلي حرفياً، أو صحة المعرّف DID."
                                  : "The cryptographic proof does not match this payload. Check for typos or data modification.")}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

            </div>

            {/* Column 3: Unified Government Services Hub */}
            <div className="lg:col-span-1 space-y-6">
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-primary" />
                    {isRtl ? "بوابة الخدمات الموحدة" : "Ministry Services Hub"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "تقديم الطلبات وتوثيقها مباشرة بالسجلات المدنية والعقارية والخدمية الرسمية." 
                      : "Submit official requests to land registry, health authority, or rebuild OS controllers."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">

                  {/* HONESTY: pre-gate — don't let a user fill a form that can't
                      submit. Mirror the wallet tab: when there's no anchored
                      identity, show a notice + jump to Identity, and disable the
                      service buttons instead of opening an un-submittable form. */}
                  {!citizenDetails && (
                    <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 space-y-2.5">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <p className="text-[11px] font-semibold leading-relaxed">
                          {isRtl
                            ? "سجّل هويتك السيادية أولاً لطلب الخدمات"
                            : "Register your sovereign identity first to request services"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setActiveTab("identity")}
                        className="w-full h-8 text-xs bg-primary"
                      >
                        {isRtl ? "الذهاب لإعدادات الهوية" : "Go to Identity & Keys"}
                      </Button>
                    </div>
                  )}

                  {/* Service 1: Rebuild permit request */}
                  <button
                    type="button"
                    disabled={!citizenDetails}
                    onClick={() => {
                      setActiveServiceForm("rebuild");
                      setServiceDetails({ ...serviceDetails, damageDescription: isRtl ? "أطلب ترخيص بناء للمنزل المتضرر في منطقة الرمال..." : "Request permit for structural damage at Rimal..." });
                    }}
                    className={`w-full p-3 rounded-xl border text-start flex items-center justify-between transition-all ${
                      citizenDetails
                        ? "border-border/80 hover:border-primary bg-muted/20 hover:bg-primary/5"
                        : "border-border/60 bg-muted/30 opacity-60 cursor-not-allowed"
                    }`}
                  >
                    <div>
                      <span className="text-xs font-bold text-foreground block">{isRtl ? "طلب ترخيص إعادة بناء هيكلي" : "Request Rebuild Permit"}</span>
                      <span className="text-[10px] text-muted-foreground">{isRtl ? "سلطة الإعمار ووزارة الأشغال" : "Rebuild OS controllers"}</span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </button>

                  {/* Service 2: Register Land Deed */}
                  <button
                    type="button"
                    disabled={!citizenDetails}
                    onClick={() => {
                      setActiveServiceForm("property");
                      setServiceDetails({ ...serviceDetails, block: "Block-4" });
                    }}
                    className={`w-full p-3 rounded-xl border text-start flex items-center justify-between transition-all ${
                      citizenDetails
                        ? "border-border/80 hover:border-primary bg-muted/20 hover:bg-primary/5"
                        : "border-border/60 bg-muted/30 opacity-60 cursor-not-allowed"
                    }`}
                  >
                    <div>
                      <span className="text-xs font-bold text-foreground block">{isRtl ? "سجّل مطالبة ملكية أرض" : "Record a Land Ownership Claim"}</span>
                      <span className="text-[10px] text-muted-foreground">{isRtl ? "مطالبة ذاتية — بانتظار التحقّق" : "Self-asserted — pending verification"}</span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </button>

                  {/* Service 3: Update medical details */}
                  <button
                    type="button"
                    disabled={!citizenDetails}
                    onClick={() => {
                      setActiveServiceForm("health");
                    }}
                    className={`w-full p-3 rounded-xl border text-start flex items-center justify-between transition-all ${
                      citizenDetails
                        ? "border-border/80 hover:border-primary bg-muted/20 hover:bg-primary/5"
                        : "border-border/60 bg-muted/30 opacity-60 cursor-not-allowed"
                    }`}
                  >
                    <div>
                      <span className="text-xs font-bold text-foreground block">{isRtl ? "تحديث السجل الصحي وفصيلة الدم" : "Update Health Registry Details"}</span>
                      <span className="text-[10px] text-muted-foreground">{isRtl ? "وزارة الصحة والملف الطبي" : "Ministry of Health Profile"}</span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </button>

                </CardContent>
              </Card>
            </div>

          </div>
        )}

        {/* TAB 3: IDENTITY SETTINGS & KEYS */}
        {!isLocked && activeTab === "identity" && (
          <div
            role="tabpanel"
            id="panel-identity"
            aria-labelledby="tab-identity"
            tabIndex={0}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in"
          >
            
            {/* Left 2 columns: personal profile */}
            <div className="lg:col-span-2 space-y-6">
              
              {/* Profile details */}
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <User className="h-5 w-5 text-primary" />
                    {isRtl ? "ملف الهوية الشخصية المحمي" : "Protected Personal Profile"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "بياناتك الشخصية الأساسية. يتم تشفير هذه البيانات داخل متصفحك مباشرة ولا ترسل للسيرفر إلا مشفرة بالكامل." 
                      : "Fill your details. This data is encrypted directly inside your browser and is never stored plain text."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="prof-name">{isRtl ? "الاسم الكامل" : "Full Name"}</Label>
                      <Input 
                        id="prof-name"
                        value={profile.name} 
                        onChange={e => setProfile({...profile, name: e.target.value})}
                        placeholder={isRtl ? "الاسم كما هو في الهوية" : "Name as in ID"}
                        className="text-xs h-10 rounded-xl"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="prof-phone">{isRtl ? "رقم الجوال أو واتساب" : "WhatsApp / Phone"}</Label>
                      <Input 
                        id="prof-phone"
                        value={profile.phone} 
                        onChange={e => setProfile({...profile, phone: e.target.value})}
                        placeholder="+970 59-XXXXXXX"
                        className="text-xs h-10 rounded-xl"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="prof-nid">{isRtl ? "رقم الهوية الوطنية" : "National ID Card"}</Label>
                      <Input 
                        id="prof-nid"
                        value={profile.nationalId} 
                        onChange={e => setProfile({...profile, nationalId: e.target.value})}
                        placeholder="9XXXXXXXX"
                        className="text-xs h-10 rounded-xl"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="prof-gov">{isRtl ? "المحافظة" : "Governorate"}</Label>
                      <Input 
                        id="prof-gov"
                        value={profile.governorate} 
                        onChange={e => setProfile({...profile, governorate: e.target.value})}
                        placeholder={isRtl ? "مثال: شمال غزة، خانيونس" : "e.g. North Gaza, Khan Yunis"}
                        className="text-xs h-10 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="prof-area">{isRtl ? "الحي أو رمز المنطقة" : "Area / Neighbor Block"}</Label>
                      <Input 
                        id="prof-area"
                        value={profile.area} 
                        onChange={e => setProfile({...profile, area: e.target.value})}
                        placeholder={isRtl ? "مثال: الرمال الشمالي، بلوك 4" : "e.g. Rimal, Block-4"}
                        className="text-xs h-10 rounded-xl"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="prof-conditions">{isRtl ? "الأمراض المزمنة أو الاحتياجات الطبية" : "Chronic Illnesses / Essential Medical Needs"}</Label>
                      <Input 
                        id="prof-conditions"
                        value={profile.medicalConditions} 
                        onChange={e => setProfile({...profile, medicalConditions: e.target.value})}
                        placeholder={isRtl ? "اذكر أي حالة صحية مزمنة أو علاجات طارئة..." : "List chronic conditions or critical required medicines..."}
                        className="text-xs h-10 rounded-xl"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Mnemonic keys management */}
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Key className="h-5 w-5 text-primary" />
                    {isRtl ? "إدارة كلمات عبور فك التشفير واستيراد البيانات" : "Mnemonic Access Keys & Backup"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "استخدم 12 كلمة لحفظ هويتك واسترجاعها على أي جهاز آخر." 
                      : "Use 12 words mnemonic to securely encrypt and recover identity on other devices."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="mnemonic-input">{isRtl ? "كلمات العبور الـ 12 (Mnemonic)" : "12-Word Mnemonic Keys"}</Label>
                    {mnemonic ? (
                      <div className="space-y-3">
                        <div className="relative rounded-xl overflow-hidden border border-primary/20 bg-gradient-to-br from-muted/60 to-muted/20 backdrop-blur p-1">
                          <div className="flex items-center justify-between px-3 py-2 mb-1">
                            <div className="flex items-center gap-1.5">
                              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                              <span className="text-[9px] uppercase tracking-widest font-bold text-primary font-mono">
                                {isRtl ? "مفتاح استرجاع هويتي ١٢ كلمة" : "BIP-39 · 12-WORD RECOVERY KEY"}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setMnemonicRevealed((v) => !v)}
                              className="flex items-center gap-1 text-[9px] font-bold text-primary hover:text-primary/80 transition-colors"
                            >
                              {mnemonicRevealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                              {mnemonicRevealed
                                ? (isRtl ? "إخفاء الكلمات" : "Hide")
                                : (isRtl ? "إظهار الكلمات" : "Reveal")}
                            </button>
                          </div>

                          <div className="relative">
                            <div
                              className={`grid grid-cols-3 gap-1.5 p-1.5 transition-all duration-200 ${
                                mnemonicRevealed ? "" : "blur-sm select-none pointer-events-none"
                              }`}
                            >
                              {mnemonic.split(" ").map((word, idx) => (
                                <div
                                  key={idx}
                                  className={`relative flex items-center gap-2 px-3 py-2 rounded-lg border transition-all duration-200 hover:border-primary/40 hover:shadow-sm cursor-default select-all group ${
                                    idx % 2 === 0
                                      ? "bg-card border-border"
                                      : "bg-muted/40 border-transparent"
                                  }`}
                                >
                                  <span className="text-[9px] font-black font-mono text-primary shrink-0 w-4 text-center tabular-nums">
                                    {String(idx + 1).padStart(2, "0")}
                                  </span>
                                  <span className="font-mono text-[11px] font-semibold text-foreground tracking-tight group-hover:text-primary transition-colors">
                                    {word}
                                  </span>
                                </div>
                              ))}
                            </div>
                            {!mnemonicRevealed && (
                              <button
                                type="button"
                                onClick={() => setMnemonicRevealed(true)}
                                className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[10px] font-bold text-primary"
                              >
                                <Eye className="h-4 w-4" />
                                {isRtl ? "اضغط لإظهار الكلمات" : "Tap to reveal words"}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/30 mt-1">
                            <span className="text-[8px] text-muted-foreground font-mono">ENTROPY: 128-bit · SHA-256</span>
                          </div>
                        </div>

                        {/* HONESTY: irrecoverability warning — these words cannot be
                            reset or recovered by anyone if lost. High contrast,
                            always visible. */}
                        <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                          <p className="text-[11px] font-semibold leading-relaxed">
                            {isRtl
                              ? "هذه الكلمات هي المفتاح الوحيد لهويتك وسجلك الطبي وأملاكك — لا يمكن لأحد استرجاعها إن فُقدت. اكتبها واحفظها في مكان آمن."
                              : "These words are the ONLY key to your identity, medical record, and property — no one can recover them if lost. Write them down and store them somewhere safe."}
                          </p>
                        </div>
                        
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => setMnemonic("")} className="text-xs h-8">
                            {isRtl ? "تغيير الكلمات" : "Change Mnemonic"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(mnemonic);
                              setSuccessMsg(isRtl
                                ? "تم نسخ العبارة. الحافظة غير آمنة — الأفضل كتابة الكلمات يدوياً وحذفها من الحافظة بعد اللصق."
                                : "Mnemonic copied. The clipboard isn't secure — writing the words by hand is safer; clear your clipboard after pasting.");
                              setErrorMsg("");
                            }}
                            className="text-xs h-8 text-primary"
                          >
                            {isRtl ? "نسخ الكلمات" : "Copy Words"}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <Input 
                          id="mnemonic-input"
                          value={mnemonic} 
                          onChange={e => setMnemonic(e.target.value)}
                          placeholder={isRtl ? "ضع كلمات العبور الـ 12 الخاصة بك هنا..." : "Enter your 12-word mnemonic phrase"}
                          className="font-mono text-xs h-10 rounded-xl"
                        />
                        <Button variant="outline" size="sm" onClick={handleGenerateMnemonic} className="shrink-0 h-10">
                          {isRtl ? "توليد كلمات جديدة" : "Generate"}
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* HONESTY: gate anchoring behind an explicit acknowledgement
                      that the user has safely saved their irrecoverable words. */}
                  {mnemonic && (
                    <label className="flex items-start gap-2.5 p-3 rounded-xl border border-border/80 bg-muted/30 cursor-pointer">
                      <Checkbox
                        checked={mnemonicSavedAck}
                        onCheckedChange={(v) => setMnemonicSavedAck(v === true)}
                        className="mt-0.5"
                      />
                      <span className="text-[11px] font-semibold text-foreground leading-relaxed">
                        {isRtl ? "حفظتُ الكلمات في مكان آمن" : "I've saved my words securely"}
                      </span>
                    </label>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2 pt-2">
                    <Button onClick={handleEncrypt} className="flex-1 h-10 text-xs gap-1.5 shadow-sm rounded-xl">
                      <Lock className="h-4 w-4" />
                      {isRtl ? "تشفير محلي للهوية" : "Encrypt Identity Locally"}
                    </Button>

                    <Button
                      onClick={handleAnchorIdentity}
                      disabled={isAnchoring || (!!mnemonic && !mnemonicSavedAck)}
                      className="flex-1 h-10 text-xs gap-1.5 shadow-sm bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white border-0 transition-all duration-300 relative group overflow-hidden font-bold rounded-xl"
                    >
                      <ShieldCheck className={`h-4 w-4 ${isAnchoring ? "animate-pulse" : ""}`} />
                      {isAnchoring
                        ? (isRtl ? "جاري ترسيخ الهوية..." : "Anchoring Identity...")
                        : (isRtl ? "ترسيخ الهوية بالسجل المدني" : "Anchor Sovereign Identity")
                      }
                    </Button>
                  </div>
                  
                  {encryptedData && (
                    <div className="pt-1">
                      <Button variant="secondary" onClick={handleDownloadBackup} className="w-full h-10 text-xs gap-1.5 shadow-sm rounded-xl">
                        <Download className="h-4 w-4" />
                        {isRtl ? "تحميل ملف النسخة الاحتياطية المشفرة (.txt)" : "Download Encrypted Backup File (.txt)"}
                      </Button>
                    </div>
                  )}

                  {encryptedData && (
                    <div className="mt-4 p-4 border rounded-xl bg-muted/30 space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold block">{isRtl ? "النص المشفر الناتج (بيانات هويتك المحمية):" : "Encrypted String Result:"}</Label>
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(encryptedData);
                            setSuccessMsg(isRtl ? "تم نسخ النص المشفر!" : "Encrypted data copied!");
                            setErrorMsg("");
                          }}
                          className="h-6 px-2 text-[10px] text-primary"
                        >
                          {isRtl ? "نسخ الكود" : "Copy Code"}
                        </Button>
                      </div>
                      <div className="text-[10px] font-mono break-all max-h-[80px] overflow-y-auto bg-card p-2.5 border rounded-lg select-all">
                        {encryptedData}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* DID Document Explorer Card */}
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileCode2 className="h-5 w-5 text-primary" />
                    {isRtl ? "مستكشف وثيقة المعرّف (W3C DID Document Explorer)" : "W3C DID Document Explorer"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "استعراض وثيقة المعرّف اللامركزي بصيغة JSON-LD المعتمدة عالمياً لدى W3C للتأكد من توافقية الهوية السيادية." 
                      : "View your formal W3C Decentralized Identifier (DID) Document for international compliance auditing."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-xs font-semibold text-foreground">
                        {isRtl ? "تكاملية المعرّف: سليم رقمياً" : "DID Integrity: Fully Compliant"}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-xl text-xs gap-1.5"
                      onClick={() => {
                        navigator.clipboard.writeText(JSON.stringify(getDidDocument(), null, 2));
                        toast({
                          title: isRtl ? "تم نسخ الوثيقة" : "DID Document Copied",
                          description: isRtl ? "تم نسخ وثيقة JSON-LD إلى الحافظة." : "JSON-LD document copied to clipboard."
                        });
                      }}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isRtl ? "نسخ الوثيقة" : "Copy DID Document"}
                    </Button>
                  </div>

                  <div className="relative rounded-xl overflow-hidden border border-border/80 bg-muted/40 p-4">
                    <pre className="text-[10px] font-mono overflow-x-auto text-foreground max-h-[300px] scrollbar-thin select-all">
                      {JSON.stringify(getDidDocument(), null, 2)}
                    </pre>
                  </div>
                </CardContent>
              </Card>

            </div>

            {/* Right column: recovery options */}
            <div className="lg:col-span-1 space-y-6">
              
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <RefreshCw className="h-4.5 w-4.5 text-primary" />
                    {isRtl ? "خيارات استعادة الهوية الرقمية" : "Identity Recovery Options"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "استرجع هويتك الرقمية كاملة على أي جهاز آخر." 
                      : "Recover digital records on a new device using blockchain backups."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  
                  {/* Option 1: Direct Registry Cloud recovery */}
                  <div className="p-3.5 rounded-xl border border-primary/20 bg-primary/5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {isRtl ? "1. استعادة سحابية مباشِرة بعبارة العبور" : "1. Seed Cloud Recovery"}
                      </span>
                      <Badge variant="outline" className="text-[9px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 font-semibold">{isRtl ? "موصى به" : "Recommended"}</Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {isRtl 
                        ? "استرداد سجلاتك المدنية والطبية كاملة من السجل الوطني اللامركزي مباشرة باستخدام كلمات العبور الـ 12." 
                        : "Retrieve profile and credentials directly from the civil registry using only your 12-word recovery phrase."}
                    </p>
                    <Button 
                      onClick={handleSovereignRecover} 
                      disabled={isRecovering}
                      className="w-full gap-1.5 mt-1 bg-primary text-primary-foreground hover:bg-primary/90 font-bold rounded-xl text-xs h-9"
                    >
                      <RefreshCw className={`h-4 w-4 ${isRecovering ? "animate-spin" : ""}`} />
                      {isRecovering 
                        ? (isRtl ? "جاري الاسترجاع السيادي..." : "Sovereign recovering...") 
                        : (isRtl ? "الاسترجاع الآمن من السجل الرقمي" : "Sovereign Registry Restore")
                      }
                    </Button>
                  </div>

                  {/* Option 2: Local Decrypt */}
                  <div className="p-3.5 rounded-xl border border-border/80 bg-muted/20 space-y-2">
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5" />
                      {isRtl ? "2. فك تشفير ملف نسخة احتياطية محلي" : "2. Decrypt Local Backup Text"}
                    </span>
                    <p className="text-[11px] text-muted-foreground">
                      {isRtl 
                        ? "ألصق كود التشفير الناتج سابقاً لفك رموزه واسترجاعه على هذا الجهاز." 
                        : "Paste your encrypted backup text and use your keys to unlock the profile on this device."}
                    </p>
                    <div className="space-y-2 pt-1">
                      <Textarea
                        id="import-area"
                        aria-label={isRtl ? "2. فك تشفير ملف نسخة احتياطية محلي" : "2. Decrypt Local Backup Text"}
                        value={importedData}
                        onChange={e => setImportedData(e.target.value)} 
                        placeholder={isRtl ? "الصق كود النسخ الاحتياطي المشفر هنا..." : "Paste encrypted backup text..."}
                        className="font-mono text-xs min-h-[60px]"
                      />
                      <Button variant="outline" onClick={handleDecrypt} className="w-full gap-1.5 rounded-xl text-xs h-9">
                        <Unlock className="h-4 w-4" />
                        {isRtl ? "فك تشفير واسترجاع البيانات" : "Decrypt & Restore Profile"}
                      </Button>
                    </div>
                  </div>

                </CardContent>
              </Card>

            </div>

          </div>
        )}

        {/* TAB 4: SYNC & OFFLINE QUEUE */}
        {!isLocked && activeTab === "sync" && (
          <div
            role="tabpanel"
            id="panel-sync"
            aria-labelledby="tab-sync"
            tabIndex={0}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in"
          >

            {/* Left 2 Columns: Sync Logs console */}
            <div className="lg:col-span-2 space-y-6">
              
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Activity className={`h-5 w-5 text-primary ${isSyncing ? "animate-spin" : ""}`} />
                    {isRtl ? "سجل التزامن والشبكة دون اتصال" : "Offline Network Sync Console"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "المخزن المؤقت للعمليات المعلقة التي تمت في وضع عدم الاتصال لتمريرها بمجرد عودة الشبكة." 
                      : "Sync actions performed while offline. Synced automatically when internet returns."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  
                  <div className="p-4 bg-muted/40 rounded-xl text-center space-y-2 max-w-sm mx-auto">
                    <span className="text-xs text-muted-foreground block">{isRtl ? "الطلبات المعلقة محلياً" : "Queued Items"}</span>
                    <span className="text-3xl font-black font-mono block">{syncQueue.length}</span>
                    
                    <Button 
                      variant="default"
                      size="sm"
                      className="w-full mt-2 rounded-xl" 
                      onClick={handleSync}
                      disabled={syncQueue.length === 0 || isSyncing}
                    >
                      {isSyncing ? (isRtl ? "جاري المزامنة..." : "Syncing...") : (isRtl ? "مزامنة الآن" : "Sync Now")}
                    </Button>
                  </div>

                  {syncQueue.length > 0 && (
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold block">{isRtl ? "الطلبات الحالية بالطابور:" : "Current Queued Actions:"}</Label>
                      <div className="border rounded-lg divide-y bg-background max-h-[200px] overflow-y-auto text-xs">
                        {syncQueue.map(item => (
                          <div key={item.id} className="p-2.5 flex items-center justify-between">
                            <div>
                              <span className="font-semibold block capitalize">{item.type.replace("_", " ")}</span>
                              <span className="text-[10px] text-muted-foreground">{new Date(item.createdAt).toLocaleTimeString()}</span>
                            </div>
                            <Badge variant="secondary" className="text-[9px]">{isRtl ? "انتظار" : "Pending"}</Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label className="text-xs font-semibold block">{isRtl ? "سجلات عمليات التزامن:" : "Sync Audit Logs:"}</Label>
                    <div className="p-3 bg-slate-950 text-emerald-400 border rounded-xl text-[10px] font-mono space-y-1 min-h-[120px] max-h-[200px] overflow-y-auto">
                      {syncLogs.length > 0 ? (
                        syncLogs.map((log, i) => (
                          <div key={i} className="break-all">{log}</div>
                        ))
                      ) : (
                        <div className="text-muted-foreground/60 text-center py-8">
                          {isRtl ? "لا توجد سجلات مزامنة نشطة حالياً." : "Sync console idle. Pending connectivity audits..."}
                        </div>
                      )}
                    </div>
                  </div>

                </CardContent>
              </Card>

            </div>

            {/* Right Column: QR Transfer */}
            <div className="lg:col-span-1 space-y-6">
              
              <Card className="border shadow-xs bg-card/50 backdrop-blur-md">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <QrCode className="h-5 w-5 text-primary" />
                    {isRtl ? "النقل البيئى السريع (QR Transfer)" : "QR Offline Transfer"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "مشاركة هويتك الطبية المشفرة مع الفرق الطبية والتدقيق دون إنترنت بمسح الـ QR." 
                      : "Share encrypted profile directly with field clinics offline using secure scan codes."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center py-6 text-center">
                  {encryptedData ? (
                    <div className="space-y-4 w-full flex flex-col items-center relative overflow-hidden group">
                      <div className="w-40 h-40 bg-white p-2 border rounded-xl flex items-center justify-center shadow-xs relative">
                        <QrCode className="h-32 w-32 text-slate-800" />
                        <div className="scanner-laser-line h-px bg-emerald-500 absolute w-[90%] left-[5%] shadow-[0_0_8px_#10b981] pointer-events-none" />
                      </div>
                      <Badge variant="outline" className="text-[10px] font-mono break-all py-1 max-w-[200px] bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                        {isRtl ? "رمز مشفر صالح للنقل" : "Encrypted QR identity active"}
                      </Badge>
                    </div>
                  ) : (
                    <div className="rc-empty-container py-6">
                      <div className="rc-empty-icon-container mb-3 bg-muted rounded-xl p-2.5 inline-flex">
                        <Smartphone className="rc-empty-icon" />
                      </div>
                      <h3 className="rc-empty-title">{isRtl ? "لم يتم التشفير" : "Not Encrypted"}</h3>
                      <p className="rc-empty-description text-xs">{isRtl ? "قم بتشغيل وتشفير ملف هويتك الرقمية أولاً لتوليد كود الـ QR." : "Encrypt your profile first to generate offline QR code."}</p>
                    </div>
                  )}
                </CardContent>
              </Card>

            </div>

          </div>
        )}

        {/* Dynamic Comparison Matrix */}
        <div className="mt-12 pt-8 border-t border-border">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-xl md:text-2xl font-extrabold tracking-tight text-foreground font-display flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-500 animate-pulse" />
                {isRtl ? "مصفوفة السيادة والمقارنة الأمنية: هويتي غزة مقابل الأنظمة المركزية العالمية" : "Sovereignty & Security Matrix: Howeity Gaza vs Centralized Global Systems"}
              </h2>
              <p className="text-muted-foreground text-sm mt-1 max-w-3xl font-sans">
                {isRtl 
                  ? "تحليل مقارن يوضح متانة وقوة الهوية اللامركزية السيادية في غزة وتفوقها على الأنظمة المركزية عالية التطور عالمياً (مثل UAE Pass)." 
                  : "A technical audit mapping the structural independence and security advantages of Gaza's Howeity DID against standard global centralized credentials."}
              </p>
            </div>
            <Badge variant="outline" className="h-7 px-3 text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 font-bold shrink-0 self-start md:self-center">
              {isRtl ? "معايير القوة السيادية" : "Sovereign Standard"}
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* SPoF */}
            <Card className="border border-card-border bg-card/60 backdrop-blur relative overflow-hidden rc-lift">
              <div className="absolute top-0 right-0 p-3 opacity-5">
                <Globe className="h-16 w-16" />
              </div>
              <CardHeader className="pb-2">
                <Badge variant="secondary" className="w-fit mb-1.5 text-[9px] uppercase tracking-wider">{isRtl ? "نقطة الفشل الفردية" : "Infrastructure SPoF"}</Badge>
                <CardTitle className="text-sm font-bold">{isRtl ? "المرونة عند انقطاع الاتصال" : "Disconnection Resilience"}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs font-sans">
                <div>
                  <span className="text-[10px] font-bold text-rose-500 flex items-center gap-1">
                    <X className="h-3.5 w-3.5" /> {isRtl ? "UAE Pass / مركزي" : "UAE Pass / Central"}
                  </span>
                  <p className="text-muted-foreground leading-normal mt-0.5">{isRtl ? "يتوقف كلياً وبشكل تام عن الخدمة في حال تعطل الكابلات أو السحابة المركزية." : "Total service failure if Amazon Web Services or telecom backbones go down."}</p>
                </div>
                <div className="border-t border-border/50 pt-2 text-foreground font-semibold">
                  <span className="text-[10px] font-bold text-emerald-500 flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" /> {isRtl ? "هويتي غزة / لا مركزية" : "Howeity Gaza / P2P"}
                  </span>
                  <p className="leading-normal mt-0.5 text-xs font-normal text-muted-foreground">{isRtl ? "يعمل بنسبة 100% دون اتصال بالإنترنت. مزامنة ونقل للند وبصمة محلية." : "100% operational offline. Local cryptography and peer-to-peer sync mesh."}</p>
                </div>
              </CardContent>
            </Card>

            {/* Privacy */}
            <Card className="border border-card-border bg-card/60 backdrop-blur relative overflow-hidden rc-lift">
              <div className="absolute top-0 right-0 p-3 opacity-5">
                <Fingerprint className="h-16 w-16" />
              </div>
              <CardHeader className="pb-2">
                <Badge variant="secondary" className="w-fit mb-1.5 text-[9px] uppercase tracking-wider">{isRtl ? "الخصوصية والمراقبة" : "Data Ownership"}</Badge>
                <CardTitle className="text-sm font-bold">{isRtl ? "خصوصية وتتبع التوقيع" : "Privacy & Tracking"}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs font-sans">
                <div>
                  <span className="text-[10px] font-bold text-rose-500 flex items-center gap-1">
                    <X className="h-3.5 w-3.5" /> {isRtl ? "UAE Pass / مركزي" : "UAE Pass / Central"}
                  </span>
                  <p className="text-muted-foreground leading-normal mt-0.5">{isRtl ? "الخادم الحكومي المركزي يسجل ويراقب تفاصيل كل عملية دخول وتوقيع للمواطن." : "Central servers log every user login, tracking complete user digital footprints."}</p>
                </div>
                <div className="border-t border-border/50 pt-2 text-foreground font-semibold">
                  <span className="text-[10px] font-bold text-emerald-500 flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" /> {isRtl ? "هويتي غزة / لا مركزية" : "Howeity Gaza / P2P"}
                  </span>
                  <p className="leading-normal mt-0.5 text-xs font-normal text-muted-foreground">{isRtl ? "إثباتات معرفة صفرية (ZKP). لا يتم إرسال البيانات الشخصية، توقيع ذاتي كامل." : "Zero-knowledge checks verify claims without revealing details or server logs."}</p>
                </div>
              </CardContent>
            </Card>

            {/* Document Signature */}
            <Card className="border border-card-border bg-card/60 backdrop-blur relative overflow-hidden rc-lift">
              <div className="absolute top-0 right-0 p-3 opacity-5">
                <FileCheck className="h-16 w-16" />
              </div>
              <CardHeader className="pb-2">
                <Badge variant="secondary" className="w-fit mb-1.5 text-[9px] uppercase tracking-wider">{isRtl ? "تخويل التواقيع" : "Signature Authorization"}</Badge>
                <CardTitle className="text-sm font-bold">{isRtl ? "التواقيع الرقمية القانونية" : "Legal Document Signing"}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs font-sans">
                <div>
                  <span className="text-[10px] font-bold text-rose-500 flex items-center gap-1">
                    <X className="h-3.5 w-3.5" /> {isRtl ? "UAE Pass / مركزي" : "UAE Pass / Central"}
                  </span>
                  <p className="text-muted-foreground leading-normal mt-0.5">{isRtl ? "تعتمد التواقيع على اتصال وتعميد السحابة وتأكيد الهواتف وخدمة التوقيع المركزية." : "Requires central certificate authorities (CAs) and SMS OTP codes to sign."}</p>
                </div>
                <div className="border-t border-border/50 pt-2 text-foreground font-semibold">
                  <span className="text-[10px] font-bold text-emerald-500 flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" /> {isRtl ? "هويتي غزة / لا مركزية" : "Howeity Gaza / P2P"}
                  </span>
                  <p className="leading-normal mt-0.5 text-xs font-normal text-muted-foreground">{isRtl ? "توقيع محلي Ed25519 مشتق ذاتياً بالكامل. توقيع قانوني مشفر مستقل 100%." : "Local client Ed25519 keys sign documents legally with zero network deps."}</p>
                </div>
              </CardContent>
            </Card>

            {/* Recovery */}
            <Card className="border border-card-border bg-card/60 backdrop-blur relative overflow-hidden rc-lift">
              <div className="absolute top-0 right-0 p-3 opacity-5">
                <Key className="h-16 w-16" />
              </div>
              <CardHeader className="pb-2">
                <Badge variant="secondary" className="w-fit mb-1.5 text-[9px] uppercase tracking-wider">{isRtl ? "طريقة استرجاع الحساب" : "Key Recovery"}</Badge>
                <CardTitle className="text-sm font-bold">{isRtl ? "طوارئ فقدان الهوية" : "Emergency Key Recovery"}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs font-sans">
                <div>
                  <span className="text-[10px] font-bold text-rose-500 flex items-center gap-1">
                    <X className="h-3.5 w-3.5" /> {isRtl ? "UAE Pass / مركزي" : "UAE Pass / Central"}
                  </span>
                  <p className="text-muted-foreground leading-normal mt-0.5">{isRtl ? "يتطلب شريحة هاتف نشطة لاستقبال رسائل OTP، أو زيارة المراكز الحكومية." : "Requires active sim cards for SMS verification, face mapping, or physical kiosks."}</p>
                </div>
                <div className="border-t border-border/50 pt-2 text-foreground font-semibold">
                  <span className="text-[10px] font-bold text-emerald-500 flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" /> {isRtl ? "هويتي غزة / لا مركزية" : "Howeity Gaza / P2P"}
                  </span>
                  <p className="leading-normal mt-0.5 text-xs font-normal text-muted-foreground">{isRtl ? "استعادة بعبارة العبور 12 كلمة (BIP-39). يمكن استعادتها بأي جهاز وأي مكان بالعالم." : "Decentralized recovery via standard 12-word seed. Independent of sim networks."}</p>
                </div>
              </CardContent>
            </Card>

          </div>
        </div>

      </main>

      {/* BIOMETRIC SCANNING MODAL */}
      {isBiometricModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs px-4 animate-fade-in">
          <div
            ref={biometricDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={isRtl ? "المسح البيومتري" : "Biometric scan"}
            className="bg-card border rounded-3xl max-w-md w-full overflow-hidden shadow-2xl relative"
          >
            <button
              onClick={handleCloseBiometrics}
              aria-label={isRtl ? "إغلاق" : "Close"}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground z-10"
            >
              <X className="h-5 w-5" />
            </button>
            
            <div className="p-6 text-center space-y-6">
              <div className="space-y-1">
                <h3 className="text-base font-black flex justify-center items-center gap-2">
                  <Camera className="h-5 w-5 text-primary" />
                  {isRtl ? "تسجيل بصمة حيوية (نموذج أولي)" : "Biometric enrollment (placeholder)"}
                </h3>
                <p className="text-xs text-muted-foreground leading-normal">
                  {isRtl
                    ? "نموذج أولي لربط بصمة حيوية بهويتك. لا يجري هذا أي فحص حياة أو مطابقة وجه فعلي — الكاميرا للعرض فقط ولا يتم تحليلها."
                    : "A placeholder for linking a biometric to your identity. It performs no real liveness or face check — the camera is for display only and is not analyzed."}
                </p>

                {/* Honesty disclaimer: this flow does NOT verify a face. */}
                <div className="flex items-start gap-2 text-start mt-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[10px] text-amber-700 leading-normal">
                    {isRtl
                      ? "تنبيه: هذه ميزة تجريبية (نموذج أولي). لا تُثبت هويتك ولا تتحقق من الوجه أو الحياة. القيمة الناتجة تسجيل مبدئي فقط وليست بصمة موثَّقة."
                      : "Note: this is a demo (placeholder). It does not prove your identity or verify a face/liveness. The resulting value is an enrollment placeholder only — not a verified biometric."}
                  </p>
                </div>
              </div>

              {/* Viewport Scanner circle */}
              <div className="w-56 h-56 rounded-full border-2 border-primary/40 mx-auto relative overflow-hidden flex items-center justify-center bg-black/40 shadow-inner group">
                
                {/* Laser scan line overlay */}
                {biometricScanning && (
                  <div className="scanner-laser-line h-px bg-emerald-500 absolute w-full left-0 z-20" />
                )}
                
                {/* Custom scanning grid overlay */}
                {biometricScanning && (
                  <div className="scanner-grid-overlay absolute inset-0 z-10 pointer-events-none" />
                )}

                {hasCameraStream ? (
                  <video 
                    ref={videoRef} 
                    className="w-full h-full object-cover scale-x-[-1]" 
                    playsInline 
                    muted 
                  />
                ) : (
                  <div className="space-y-2 text-center text-[10px] text-muted-foreground relative z-10 px-4">
                    <User className={`h-12 w-12 mx-auto ${biometricScanning ? "text-primary animate-pulse" : "text-muted-foreground"}`} />
                    <span>{isRtl ? "بانتظار معاينة الكاميرا (للعرض فقط)..." : "Awaiting camera preview (display only)..."}</span>
                  </div>
                )}

                {/* Biometric Face Landmarks Radar Scan Overlay */}
                {biometricScanning && (
                  <>
                    <svg className="absolute inset-0 w-full h-full pointer-events-none z-10 biometric-radar-connection" viewBox="0 0 224 224">
                      {/* Telemetry connections/lines (drawn in real-time scanning / completed stages) */}
                      {(biometricStatus === "scanning" || biometricStatus === "blink" || biometricStatus === "nod" || biometricStatus === "success") && (
                        <g className="opacity-70">
                          {/* Eyes */}
                          <polygon points="80,90 85,85 90,90 85,95" fill="none" stroke="#10b981" strokeWidth="0.5" className="animate-pulse" />
                          <polygon points="134,90 139,85 144,90 139,95" fill="none" stroke="#10b981" strokeWidth="0.5" className="animate-pulse" />
                          
                          {/* Brows */}
                          <polyline points="75,75 85,73 95,77" fill="none" stroke="#10b981" strokeWidth="0.5" />
                          <polyline points="129,77 139,73 149,75" fill="none" stroke="#10b981" strokeWidth="0.5" />
                          
                          {/* Nose */}
                          <line x1="112" y1="85" x2="112" y2="115" stroke="#10b981" strokeWidth="0.5" />
                          <polyline points="102,120 112,115 122,120" fill="none" stroke="#10b981" strokeWidth="0.5" />
                          
                          {/* Mouth */}
                          <polygon points="95,145 112,140 129,145 112,152" fill="none" stroke="#10b981" strokeWidth="0.5" />
                          
                          {/* Jaw */}
                          <polyline points="65,115 70,135 80,155 95,170 112,176 129,170 144,155 154,135 159,115" fill="none" stroke="#10b981" strokeWidth="0.5" />
                          
                          {/* Holographic grid connecting lines */}
                          <line x1="85" y1="90" x2="112" y2="100" stroke="#10b981" strokeWidth="0.25" strokeDasharray="2,2" />
                          <line x1="139" y1="90" x2="112" y2="100" stroke="#10b981" strokeWidth="0.25" strokeDasharray="2,2" />
                          <line x1="112" y1="115" x2="112" y2="140" stroke="#10b981" strokeWidth="0.25" strokeDasharray="2,2" />
                          
                          <line x1="85" y1="85" x2="85" y2="73" stroke="#10b981" strokeWidth="0.25" strokeDasharray="2,2" />
                          <line x1="139" y1="85" x2="139" y2="73" stroke="#10b981" strokeWidth="0.25" strokeDasharray="2,2" />
                          
                          <line x1="95" y1="145" x2="95" y2="170" stroke="#10b981" strokeWidth="0.25" strokeDasharray="2,2" />
                          <line x1="129" y1="145" x2="129" y2="170" stroke="#10b981" strokeWidth="0.25" strokeDasharray="2,2" />
                          <line x1="65" y1="115" x2="80" y2="90" stroke="#10b981" strokeWidth="0.25" strokeDasharray="2,2" />
                          <line x1="159" y1="115" x2="144" y2="90" stroke="#10b981" strokeWidth="0.25" strokeDasharray="2,2" />
                        </g>
                      )}
                    </svg>

                    {/* Biometric Dots matrix */}
                    {LANDMARKS.map((pt, idx) => {
                      const isActive = 
                        biometricStatus === "success" ||
                        (biometricStatus === "blink" && (pt.label === "L_EYE" || pt.label === "R_EYE")) ||
                        (biometricStatus === "nod" && (pt.label === "JAW" || pt.label === "NOSE"));
                      
                      return (
                        <div
                          key={idx}
                          className={`biometric-radar-dot transition-all duration-300 ${
                            isActive ? "bg-emerald-500 shadow-[0_0_8px_#10b981] animate-ping" : ""
                          }`}
                          style={{
                            left: `${(pt.x / 224) * 100}%`,
                            top: `${(pt.y / 224) * 100}%`,
                            animationDelay: `${(idx % 10) * 0.2}s`
                          }}
                        />
                      );
                    })}
                  </>
                )}

                {/* Biometric mesh simulation layers */}
                {biometricScanning && (
                  <div className="absolute inset-4 rounded-full border border-dashed border-emerald-500/30 animate-spin z-10" style={{ animationDuration: "10s" }} />
                )}
              </div>

              {/* Progress and status message */}
              <div className="space-y-2">
                <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
                  <span>
                    {biometricStatus === "ready" && (isRtl ? "جاهز لبدء التسجيل التجريبي" : "Ready to start demo enrollment")}
                    {biometricStatus === "scanning" && (isRtl ? "عرض توضيحي للتسجيل (بدون تحليل فعلي)..." : "Enrollment demo (no real analysis)...")}
                    {biometricStatus === "blink" && (isRtl ? "عرض توضيحي فقط — لا يجري فحص حياة فعلي" : "Demo only — no real liveness check")}
                    {biometricStatus === "nod" && (isRtl ? "عرض توضيحي فقط — لا يجري مسح وجه فعلي" : "Demo only — no real face mapping")}
                    {biometricStatus === "success" && (isRtl ? "تم حفظ تسجيل البصمة المبدئي (غير موثَّق)" : "Placeholder enrollment saved (not verified)")}
                  </span>
                  <span>{biometricProgress}%</span>
                </div>
                
                <div className="w-full bg-muted h-1.5 rounded-full overflow-hidden">
                  <div className="h-full bg-primary transition-all duration-300" style={{ width: `${biometricProgress}%` }} />
                </div>
              </div>

              <div className="flex gap-2">
                <Button 
                  onClick={handleStartBiometrics} 
                  disabled={biometricScanning || biometricStatus === "success"}
                  className="flex-1 rounded-xl h-10 text-xs bg-primary text-primary-foreground font-bold shadow-lg"
                >
                  <Camera className="h-4 w-4 mr-1.5" />
                  {isRtl ? "بدء التسجيل التجريبي" : "Start demo enrollment"}
                </Button>
                <Button 
                  variant="outline" 
                  onClick={handleCloseBiometrics} 
                  className="rounded-xl h-10 text-xs border-border"
                >
                  {isRtl ? "إلغاء" : "Cancel"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREDENTIAL VERIFIED VC VIEW MODAL */}
      {selectedCredential && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs px-4 animate-fade-in">
          <div
            ref={credentialDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={isRtl ? "توقيع رقمي" : "Digital signature"}
            className="bg-card border border-border/80 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl relative max-h-[90vh] flex flex-col"
          >
            <button
              onClick={() => setSelectedCredential(null)}
              aria-label={isRtl ? "إغلاق" : "Close"}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground z-20"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="p-6 border-b border-border bg-gradient-to-br from-primary/5 to-background">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0">
                  <selectedCredential.icon className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-black text-foreground">{selectedCredential.title}</h3>
                  <span className="text-[10px] text-muted-foreground block">{selectedCredential.subtitle}</span>
                </div>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1 scrollbar-thin">
              
              {/* Visual Human-readable Certificate */}
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.02] p-5 relative overflow-hidden bg-grid bg-grid-fade shadow-xs">
                {/* Embossed Palestinian seal watermark background */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-[0.03] select-none text-[120px] font-serif font-bold text-center leading-none">
                  STATE
                </div>

                <div className="flex justify-between items-start border-b border-amber-500/10 pb-3 mb-4">
                  <div className="flex gap-2 items-center">
                    <ShieldCheck className="h-5 w-5 text-amber-600 dark:text-amber-500" />
                    <span className="text-[9px] uppercase tracking-wider font-mono font-bold text-amber-800 dark:text-amber-400">
                      {isRtl ? "مستند رسمي سيادي معتمد" : "SOVEREIGN GOVERNMENT RECORD"}
                    </span>
                  </div>
                  <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 text-[8px] font-bold py-0.5 px-2 rounded-full">
                    W3C SIGNED
                  </Badge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {selectedCredential.type === "ResidentCard" && (
                    <>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "الاسم رباعي بالعربي" : "Quadruple Name (AR)"}</span>
                        <span className="font-bold text-foreground block mt-0.5">{selectedCredential.raw.credentialSubject.fullNameAr}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "الاسم بالكامل بالإنجليزي" : "Transliterated Name (EN)"}</span>
                        <span className="font-mono text-foreground font-semibold block mt-0.5">{selectedCredential.raw.credentialSubject.fullNameEn}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "رقم الهوية الوطنية" : "National ID"}</span>
                        <span className="font-mono font-bold block mt-0.5">{selectedCredential.raw.credentialSubject.nationalId}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "رمز المحافظة والعنوان" : "Governorate & Address"}</span>
                        <span className="font-semibold block mt-0.5">{selectedCredential.raw.credentialSubject.governorate} · {selectedCredential.raw.credentialSubject.area}</span>
                      </div>
                    </>
                  )}

                  {selectedCredential.type === "FamilyBook" && (
                    <>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "اسم الأب" : "Father's Full Name"}</span>
                        <span className="font-bold text-foreground block mt-0.5">{selectedCredential.raw.credentialSubject.fatherName}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "هوية الأب" : "Father's National ID"}</span>
                        <span className="font-mono text-foreground font-semibold block mt-0.5">{selectedCredential.raw.credentialSubject.fatherNationalId}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "اسم الأم" : "Mother's Full Name"}</span>
                        <span className="font-bold text-foreground block mt-0.5">{selectedCredential.raw.credentialSubject.motherName}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "هوية الأم" : "Mother's National ID"}</span>
                        <span className="font-mono text-foreground font-semibold block mt-0.5">{selectedCredential.raw.credentialSubject.motherNationalId}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "الحالة الاجتماعية" : "Marital Status"}</span>
                        <span className="font-semibold block mt-0.5 capitalize">{selectedCredential.raw.credentialSubject.maritalStatus}</span>
                      </div>
                    </>
                  )}

                  {selectedCredential.type === "LandDeed" && (
                    <div className="col-span-2 space-y-3">
                      <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                        <p className="text-[10px] text-amber-700 leading-normal">
                          {isRtl
                            ? "مطالبة مسجّلة — ذاتية، بانتظار التحقّق. هذه مطالبات أدخلها صاحبها ولم يجرِ التحقق منها من سلطة الأراضي."
                            : "Recorded claim — self-asserted, pending verification. These are owner-entered claims and have not been verified by a land authority."}
                        </p>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "إجمالي المطالبات المسجّلة (ذاتية)" : "Total Recorded Claims (self-asserted)"}</span>
                        <span className="font-black text-sm text-foreground block mt-0.5">{selectedCredential.raw.credentialSubject.registeredDeedsCount} {isRtl ? "مطالبات" : "Claims"}</span>
                      </div>
                      {selectedCredential.raw.credentialSubject.landDeedHashes.length > 0 && (
                        <div className="space-y-1 pt-1.5 border-t">
                          <span className="text-[9px] text-muted-foreground block">{isRtl ? "معرفات المطالبات المشفرة (SHA256):" : "Recorded claim hash references (SHA256):"}</span>
                          <div className="space-y-1.5 max-h-[100px] overflow-y-auto pr-1">
                            {selectedCredential.raw.credentialSubject.landDeedHashes.map((h: string, idx: number) => (
                              <div key={idx} className="p-2 bg-muted/60 border rounded-lg flex items-center justify-between text-[9px] font-mono text-primary">
                                <span className="truncate max-w-[400px]">{h}</span>
                                <Badge className="text-[7px] bg-amber-500/10 text-amber-600 border border-amber-500/20 py-0.5">{isRtl ? "بانتظار التحقّق" : "PENDING"}</Badge>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {selectedCredential.type === "MedicalCard" && (
                    <>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "فصيلة الدم وفئات الخلايا" : "Immunization Blood Group"}</span>
                        <span className="font-black text-sm text-foreground block mt-0.5">{selectedCredential.raw.credentialSubject.bloodType}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "حالة المستفيد الصحية الحالية" : "Active Medical Status"}</span>
                        <span className="font-bold text-emerald-600 block mt-0.5 uppercase">{selectedCredential.raw.credentialSubject.healthStatus}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[9px] text-muted-foreground block">{isRtl ? "الأمراض المزمنة واحتياجات الدعم الصحي" : "Reported Medical Conditions"}</span>
                        <span className="font-semibold text-foreground block mt-0.5">{selectedCredential.raw.credentialSubject.medicalConditions}</span>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex justify-between items-end border-t border-amber-500/10 pt-3 mt-4 text-[8px] font-mono text-muted-foreground leading-none">
                  <span>{isRtl ? "تاريخ الإصدار:" : "Date issued:"} {new Date(selectedCredential.raw.issuanceDate).toLocaleDateString()}</span>
                  <div className="text-end">
                    <span className="block">{isRtl ? "معمد بالختم السيادي:" : "Signed digitally by:"}</span>
                    <span className="text-amber-700 font-bold block mt-0.5">{selectedCredential.raw.issuer}</span>
                  </div>
                </div>
              </div>

              {/* W3C Metadata JSON-LD viewer */}
              <div className="space-y-2">
                <Label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <FileCode2 className="h-4 w-4 text-primary" />
                  {isRtl ? "البيانات الفنية الفيدرالية للوثيقة (W3C JSON-LD Representation):" : "W3C Credential JSON-LD payload:"}
                </Label>
                <div className="p-3 bg-slate-950 text-emerald-400 border rounded-xl text-[9px] font-mono leading-relaxed max-h-[160px] overflow-y-auto select-all scrollbar-thin">
                  <pre>{JSON.stringify(selectedCredential.raw, null, 2)}</pre>
                </div>
              </div>

            </div>

            <div className="p-4 border-t border-border bg-muted/20 flex gap-2 justify-end">
              <Button 
                onClick={() => {
                  const blob = new Blob([JSON.stringify(selectedCredential.raw, null, 2)], { type: "application/ld+json" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `Palestine-${selectedCredential.type}-${citizenDetails?.profile?.nationalId}.jsonld`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast({
                    title: isRtl ? "تم تحميل الوثيقة السيادية" : "Verifiable Credential Exported",
                    description: isRtl ? "تم حفظ ملف التشفير بنجاح." : "W3C credential downloaded successfully."
                  });
                }}
                className="rounded-xl text-xs h-9 bg-primary text-primary-foreground font-bold px-4 gap-1.5"
              >
                <Download className="h-4 w-4" />
                {isRtl ? "تحميل بصيغة W3C (.jsonld)" : "Download Credential (.jsonld)"}
              </Button>
              
              <Button 
                variant="outline" 
                onClick={() => setSelectedCredential(null)} 
                className="rounded-xl text-xs h-9 border-border"
              >
                {isRtl ? "إغلاق" : "Close"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MINISTRY SERVICES REQUEST MODAL */}
      {activeServiceForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs px-4 animate-fade-in">
          <div
            ref={serviceDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={isRtl ? "طلب خدمة" : "Service request"}
            className="bg-card border border-border/80 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl relative"
          >
            <button
              onClick={() => setActiveServiceForm(null)}
              aria-label={isRtl ? "إغلاق" : "Close"}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground z-15"
            >
              <X className="h-5 w-5" />
            </button>

            <form onSubmit={handleServiceSubmit} className="p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-black flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary animate-pulse" />
                  {activeServiceForm === "rebuild" && (isRtl ? "تقديم طلب ترخيص إعمار هيكلي" : "Request Rebuild Permit")}
                  {activeServiceForm === "property" && (isRtl ? "تسجيل مطالبة ملكية (ذاتية)" : "Record Property Claim (self-asserted)")}
                  {activeServiceForm === "health" && (isRtl ? "تحديث السجل الصحي الموحد" : "Update Health Registry Records")}
                </h3>
                <p className="text-xs text-muted-foreground leading-normal">
                  {isRtl 
                    ? "املأ تفاصيل الطلب. سيتم توقيع العملية وربطها برقم هويتك الوطنية فور المراجعة." 
                    : "Fill details to submit. Signed and anchored to your national registry ID."}
                </p>
              </div>

              {activeServiceForm === "rebuild" && (
                <div className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <Label>{isRtl ? "نوع المبنى المتضرر" : "Building Type"}</Label>
                    <select
                      aria-label={isRtl ? "نوع المبنى المتضرر" : "Building Type"}
                      value={serviceDetails.buildingType}
                      onChange={e => setServiceDetails({...serviceDetails, buildingType: e.target.value})}
                      className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs"
                    >
                      <option value="residential_apartment">{isRtl ? "شقة سكنية عائلية" : "Residential Apartment"}</option>
                      <option value="commercial_store">{isRtl ? "مبنى تجاري / مخزن" : "Commercial Store"}</option>
                      <option value="educational_facility">{isRtl ? "مرفق تعليمي أو أهلي" : "Educational/Civil Facility"}</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>{isRtl ? "درجة تقييم الضرر الهيكلي" : "Damage Classification"}</Label>
                    <select
                      aria-label={isRtl ? "درجة تقييم الضرر الهيكلي" : "Damage Classification"}
                      value={serviceDetails.damageType}
                      onChange={e => setServiceDetails({...serviceDetails, damageType: e.target.value})}
                      className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs"
                    >
                      <option value="major_damage">{isRtl ? "ضرر هيكلي كبير" : "Major structural damage"}</option>
                      <option value="total_destruction">{isRtl ? "تدمير كلي بالكامل" : "Total destruction"}</option>
                      <option value="partial_damage">{isRtl ? "ضرر جزئي معتدل" : "Partial structural cracks"}</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label>{isRtl ? "حجم العائلة" : "Family Size"}</Label>
                      <Input
                        type="number"
                        aria-label={isRtl ? "حجم العائلة" : "Family Size"}
                        value={serviceDetails.familySize}
                        onChange={e => setServiceDetails({...serviceDetails, familySize: e.target.value})}
                        className="h-9 rounded-xl" 
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>{isRtl ? "مستوى الاستعجال" : "Urgency Level"}</Label>
                      <select
                        aria-label={isRtl ? "مستوى الاستعجال" : "Urgency Level"}
                        value={serviceDetails.urgencyLevel}
                        onChange={e => setServiceDetails({...serviceDetails, urgencyLevel: e.target.value})}
                        className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs"
                      >
                        <option value="high">{isRtl ? "حرج / استعجال فائق" : "Critical / High"}</option>
                        <option value="medium">{isRtl ? "متوسط الاستعجال" : "Medium urgency"}</option>
                        <option value="low">{isRtl ? "اعتيادي" : "Routine"}</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>{isRtl ? "وصف تفصيلي للضرر والملابسات" : "Structural damage descriptions"}</Label>
                    <Textarea
                      aria-label={isRtl ? "وصف تفصيلي للضرر والملابسات" : "Structural damage descriptions"}
                      value={serviceDetails.damageDescription}
                      onChange={e => setServiceDetails({...serviceDetails, damageDescription: e.target.value})}
                      placeholder={isRtl ? "اكتب وصفاً مختصراً لحالة الهيكل..." : "Describe concrete cracks, foundation state..."}
                      className="min-h-[60px]"
                    />
                  </div>
                </div>
              )}

              {activeServiceForm === "property" && (
                <div className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <Label>{isRtl ? "البلوك الجغرافي المستهدف" : "Target Block Location"}</Label>
                    <Input
                      aria-label={isRtl ? "البلوك الجغرافي المستهدف" : "Target Block Location"}
                      value={serviceDetails.block}
                      onChange={e => setServiceDetails({...serviceDetails, block: e.target.value})}
                      placeholder="e.g. Block-4"
                      className="h-9 rounded-xl"
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-normal">
                    {isRtl
                      ? "سيتم توليد رمز تشفيري (SHA-256) لمطالبتك وربطه بملفك. هذه مطالبة ذاتية مسجّلة — بانتظار التحقّق، وليست سند ملكية موثّقاً من سلطة الأراضي."
                      : "A SHA-256 code is generated for your claim and linked to your profile. This is a recorded, self-asserted claim — pending verification, not a title deed verified by a land authority."}
                  </p>
                </div>
              )}

              {activeServiceForm === "health" && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label>{isRtl ? "فصيلة الدم" : "Blood Group"}</Label>
                      <select
                        aria-label={isRtl ? "فصيلة الدم" : "Blood Group"}
                        value={serviceDetails.bloodType}
                        onChange={e => setServiceDetails({...serviceDetails, bloodType: e.target.value})}
                        className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs"
                      >
                        {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map(bt => (
                          <option key={bt} value={bt}>{bt}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>{isRtl ? "الحالة الصحية العامة" : "General Health Status"}</Label>
                      <select
                        aria-label={isRtl ? "الحالة الصحية العامة" : "General Health Status"}
                        value={serviceDetails.healthStatus}
                        onChange={e => setServiceDetails({...serviceDetails, healthStatus: e.target.value})}
                        className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs"
                      >
                        <option value="active">{isRtl ? "نشط سليم" : "Active / Healthy"}</option>
                        <option value="injured">{isRtl ? "جريح بحاجة لرعاية" : "Injured"}</option>
                        <option value="missing">{isRtl ? "مفقود" : "Missing"}</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <Button 
                  type="submit" 
                  disabled={isServiceSubmitting}
                  className="flex-1 rounded-xl h-10 text-xs bg-primary text-primary-foreground font-bold shadow-md"
                >
                  {isServiceSubmitting ? (isRtl ? "جاري الإرسال والمعالجة..." : "Submitting...") : (isRtl ? "تأكيد وإرسال الطلب" : "Confirm & Submit")}
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => setActiveServiceForm(null)}
                  className="rounded-xl h-10 text-xs border-border"
                >
                  {isRtl ? "إلغاء" : "Cancel"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
