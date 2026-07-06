import React from "react";
import { Badge } from "@/components/ui/badge";
import {
  Shield,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  MapPin,
  Calendar,
  Lock,
  Eye,
} from "lucide-react";
import EvidenceBadge from "@/components/EvidenceBadge";

// Phoenix P3 — Case Passport spine.
//
// A read-only, citable, dignified surface for a single case. It is
// intentionally MINIMAL: it shows what the public is allowed to see and
// names what is hidden. It never claims more than it knows.

export interface PassportEvent {
  id: string;
  kind: string;
  titleAr: string;
  titleEn: string;
  // Body fields are forwarded only when the server-side allowlist marks the
  // event kind as a static bilingual structural string (no PII / no free
  // text). Otherwise the server sends `null` plus `bodyIsPublic = false`
  // and the UI renders an honest "private detail" placeholder.
  bodyAr: string | null;
  bodyEn: string | null;
  bodyIsPublic: boolean;
  occurredAt: string;
}

export interface CasePassport {
  trackingCode: string;
  status: string;
  priorityLevel: string;
  governorate: string;
  createdAt: string;
  updatedAt: string;
  timeline: PassportEvent[];
  visibility: {
    includes: string[];
    excludes: string[];
    note?: string;
  };
}

const STATUS_CONFIG: Record<
  string,
  { tone: string; Icon: typeof CheckCircle2; ar: string; en: string }
> = {
  new: {
    tone: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30",
    Icon: FileText,
    ar: "جَديد",
    en: "New",
  },
  under_review: {
    tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
    Icon: Clock,
    ar: "قَيد المُراجَعة",
    en: "Under review",
  },
  verified: {
    tone: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/30",
    Icon: Shield,
    // Honest copy: this is a workflow state inside the system, not a legal
    // attestation. The clarifier is rendered next to the badge.
    ar: "مُتَحَقَّق إِدارِيًّا",
    en: "Administratively verified",
  },
  assigned: {
    tone: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
    Icon: CheckCircle2,
    ar: "مُسنَد",
    en: "Assigned",
  },
  resolved: {
    tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    Icon: CheckCircle2,
    ar: "مُغلَق",
    en: "Resolved",
  },
  rejected: {
    tone: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30",
    Icon: XCircle,
    ar: "مَرفوض",
    en: "Rejected",
  },
  escalated: {
    tone: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/30",
    Icon: Shield,
    ar: "مُصَعَّد",
    en: "Escalated",
  },
};

const PRIORITY_TONE: Record<string, string> = {
  critical: "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30",
  high: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/30",
  medium: "bg-yellow-500/10 text-yellow-700 dark:text-yellow-300 border-yellow-500/30",
  low: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
};

const PRIORITY_LABELS: Record<string, { ar: string; en: string }> = {
  critical: { ar: "حَرِجة", en: "Critical" },
  high: { ar: "مُرتَفِعة", en: "High" },
  medium: { ar: "مُتَوَسِّطة", en: "Medium" },
  low: { ar: "مُنخَفِضة", en: "Low" },
};

const VISIBILITY_LABELS_AR: Record<string, string> = {
  tracking_code: "رَمز التَّتَبُّع",
  status: "الحالة",
  priority_level: "مُستَوى الأَولَوِيّة",
  governorate: "المُحافَظة",
  created_at: "تاريخ الإِنشاء",
  updated_at: "آخِر تَحديث",
  public_timeline_events: "أَحداث الجَدول الزَّمَنيّ العامّة",
  "public_timeline_events (titles always; bodies only when bodyIsPublic)":
    "أَحداث الجَدول الزَّمَنيّ — العَناوين دائِمًا، والمُحتَوى فَقَط عِندَ السَّماح",
  full_name: "الاسم الكامِل",
  phone: "رَقم الهاتِف",
  exact_address: "العُنوان التَّفصيليّ",
  free_text_description: "الوَصف التَّفصيليّ الحُرّ",
  ai_auditor_summary: "مُلَخَّص المُراجِع المُؤَتمَت",
  internal_notes: "المُلاحَظات الداخِلِيّة",
  claimer_name: "اسم الجِهة المُتَكَفِّلة",
  decline_reason: "سَبَب الرَّفض",
  staff_notes: "مُلاحَظات الفَريق",
};

const VISIBILITY_LABELS_EN: Record<string, string> = {
  tracking_code: "Tracking code",
  status: "Status",
  priority_level: "Priority level",
  governorate: "Governorate",
  created_at: "Created at",
  updated_at: "Last updated",
  public_timeline_events: "Public timeline events",
  "public_timeline_events (titles always; bodies only when bodyIsPublic)":
    "Public timeline — titles always, bodies only when explicitly public",
  full_name: "Full name",
  phone: "Phone number",
  exact_address: "Exact address",
  free_text_description: "Free-text description",
  ai_auditor_summary: "AI auditor summary",
  internal_notes: "Internal notes",
  claimer_name: "Claimer name",
  decline_reason: "Decline reason",
  staff_notes: "Staff notes",
};

function fmtDate(iso: string, isRtl: boolean) {
  try {
    return new Date(iso).toLocaleDateString(isRtl ? "ar-EG" : "en-GB", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

function fmtDateTime(iso: string, isRtl: boolean) {
  try {
    return new Date(iso).toLocaleString(isRtl ? "ar-EG" : "en-GB", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export interface CasePassportCardProps {
  passport: CasePassport;
  isRtl: boolean;
}

export default function CasePassportCard({ passport, isRtl }: CasePassportCardProps) {
  const status = STATUS_CONFIG[passport.status] ?? STATUS_CONFIG["new"]!;
  const StatusIcon = status.Icon;
  const priorityTone = PRIORITY_TONE[passport.priorityLevel] ?? PRIORITY_TONE["medium"]!;
  const priorityLabel =
    PRIORITY_LABELS[passport.priorityLevel] ?? { ar: passport.priorityLevel, en: passport.priorityLevel };

  return (
    <article
      className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden"
      data-testid="case-passport-card"
      aria-label={isRtl ? "جَواز الحالة" : "Case passport"}
    >
      {/* Header */}
      <header className="border-b border-border bg-muted/30 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground mb-1.5">
              {isRtl ? "جَواز الحالة" : "Case passport"}
            </div>
            <div
              className="font-mono text-2xl sm:text-3xl font-bold text-primary tracking-wide"
              data-testid="passport-tracking-code"
            >
              {passport.trackingCode}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Badge className={`border ${status.tone} font-medium text-sm px-3 py-1 inline-flex items-center gap-1.5`}>
              <StatusIcon className="h-3.5 w-3.5" aria-hidden />
              {isRtl ? status.ar : status.en}
            </Badge>
            {passport.status === "verified" && (
              <p className="text-[11px] leading-snug text-muted-foreground max-w-[16rem] text-end">
                {isRtl
                  ? "حالة سَير عَمَل داخِل النِظام، وليست مُصادَقة قانونيّة."
                  : "An internal workflow state, not a legal attestation."}
              </p>
            )}
            <EvidenceBadge
              status="published"
              sourceCount={1}
              lastUpdated={passport.updatedAt}
              isRtl={isRtl}
            />
          </div>
        </div>
      </header>

      {/* Facts grid */}
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 p-6 sm:p-8 border-b border-border">
        <div>
          <dt className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground mb-1.5">
            <MapPin className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "المُحافَظة" : "Governorate"}
          </dt>
          <dd className="text-base font-medium text-foreground">{passport.governorate}</dd>
        </div>
        <div>
          <dt className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground mb-1.5">
            <Shield className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "مُستَوى الأَولَوِيّة" : "Priority level"}
          </dt>
          <dd>
            <Badge className={`border ${priorityTone} font-medium text-sm px-3 py-1`}>
              {isRtl ? priorityLabel.ar : priorityLabel.en}
            </Badge>
          </dd>
        </div>
        <div>
          <dt className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground mb-1.5">
            <Calendar className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "تاريخ الإِنشاء" : "Created at"}
          </dt>
          <dd className="text-base text-foreground">{fmtDate(passport.createdAt, isRtl)}</dd>
        </div>
        <div>
          <dt className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground mb-1.5">
            <Clock className="h-3.5 w-3.5" aria-hidden />
            {isRtl ? "آخِر تَحديث" : "Last updated"}
          </dt>
          <dd className="text-base text-foreground">{fmtDate(passport.updatedAt, isRtl)}</dd>
        </div>
      </dl>

      {/* Timeline */}
      <section className="p-6 sm:p-8 border-b border-border" aria-labelledby="passport-timeline-heading">
        <h2
          id="passport-timeline-heading"
          className="text-lg font-semibold text-foreground mb-5 inline-flex items-center gap-2"
        >
          <Clock className="h-4 w-4 text-muted-foreground" aria-hidden />
          {isRtl ? "الجَدول الزَّمَنيّ العامّ" : "Public timeline"}
          <span className="text-xs font-normal text-muted-foreground ms-1">
            ({passport.timeline.length})
          </span>
        </h2>

        {passport.timeline.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">
            {isRtl
              ? "لا أَحداث عامّة بَعد. تَظهَر هُنا حالَما يُسَجِّلها الفَريق."
              : "No public events yet. They appear here as the team logs them."}
          </p>
        ) : (
          <ol className="relative ms-3 border-s-2 border-border space-y-6">
            {passport.timeline.map((event) => {
              const title = isRtl ? event.titleAr : event.titleEn;
              const body = isRtl ? event.bodyAr : event.bodyEn;
              return (
                <li key={event.id} className="relative ps-6" data-testid="passport-timeline-event">
                  <span
                    className="absolute -start-[7px] top-1.5 h-3 w-3 rounded-full bg-primary ring-2 ring-background"
                    aria-hidden
                  />
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                      {event.kind.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs text-muted-foreground">·</span>
                    <time className="text-xs text-muted-foreground" dateTime={event.occurredAt}>
                      {fmtDateTime(event.occurredAt, isRtl)}
                    </time>
                  </div>
                  {title && (
                    <p className="text-sm sm:text-base font-medium text-foreground leading-snug">
                      {title}
                    </p>
                  )}
                  {event.bodyIsPublic && body ? (
                    <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{body}</p>
                  ) : !event.bodyIsPublic ? (
                    <p className="mt-1 text-xs text-muted-foreground italic inline-flex items-center gap-1.5">
                      <Lock className="h-3 w-3" aria-hidden />
                      {isRtl
                        ? "تَفصيل خاصّ — مَحجوب عَن العَرض العامّ"
                        : "Private detail — withheld from public view"}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Visibility honesty panel */}
      <section className="p-6 sm:p-8 bg-muted/20" aria-labelledby="passport-visibility-heading">
        <h2
          id="passport-visibility-heading"
          className="text-lg font-semibold text-foreground mb-5 inline-flex items-center gap-2"
        >
          <Eye className="h-4 w-4 text-muted-foreground" aria-hidden />
          {isRtl ? "ما يَظهَر هُنا — وما يَبقى مَحجوبًا" : "What appears here — and what stays hidden"}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <div className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300 mb-3">
              <Eye className="h-4 w-4" aria-hidden />
              {isRtl ? "ما يَظهَر لِلعُموم" : "Visible to anyone"}
            </div>
            <ul className="space-y-1.5 text-sm text-foreground">
              {passport.visibility.includes.map((key) => (
                <li key={key} className="inline-flex items-center gap-2 me-3">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                  {(isRtl ? VISIBILITY_LABELS_AR : VISIBILITY_LABELS_EN)[key] ?? key}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4">
            <div className="inline-flex items-center gap-2 text-sm font-medium text-rose-700 dark:text-rose-300 mb-3">
              <Lock className="h-4 w-4" aria-hidden />
              {isRtl ? "ما يَبقى مَحجوبًا" : "Kept private"}
            </div>
            <ul className="space-y-1.5 text-sm text-foreground">
              {passport.visibility.excludes.map((key) => (
                <li key={key} className="inline-flex items-center gap-2 me-3">
                  <Lock className="h-3.5 w-3.5 text-rose-600" aria-hidden />
                  {(isRtl ? VISIBILITY_LABELS_AR : VISIBILITY_LABELS_EN)[key] ?? key}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-5 text-xs text-muted-foreground leading-relaxed">
          {isRtl
            ? "القائِمَتان أَعلاه أَمثِلة على العَقد، وليستا حَصرِيَّتَين. الخادِم هو المَرجَع، وقَد يُضيف حُقولًا مَحجوبة جَديدة دونَ إِشعار."
            : "The two lists above are examples of the contract — not exhaustive. The server is the source of truth and may add newly-hidden fields without notice."}
        </p>
        <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
          {isRtl
            ? "هَذِه الصَّفحة عامّة وقابِلة لِلاقتِباس. لا تَكشِف هُوِيّة مُقَدِّم الطَّلَب، ولا تَفاصيل الاتِّصال، ولا أَيّ مُعطًى يَسمَح بِالتَّعَرُّف. لِلوُصول إلى التَّفاصيل التَّشغيليّة، يَجِب تَسجيل الدُّخول بِصَلاحيّات الفَريق."
            : "This page is public and citable. It does not reveal the requester's identity, contact details, or any data that would enable identification. Operational details require signing in with team permissions."}
        </p>
      </section>
    </article>
  );
}
