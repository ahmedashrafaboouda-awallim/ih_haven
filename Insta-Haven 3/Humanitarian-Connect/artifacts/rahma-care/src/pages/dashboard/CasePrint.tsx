import React, { useEffect, useRef } from "react";
import { Link, useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { useGetCase, useGetMe } from "@workspace/api-client-react";
import CaseReportAuditorSummarySection from "@/components/CaseReportAuditorSummarySection";

const STATUS_LABELS: Record<string, string> = {
  new: "New",
  under_review: "Under review",
  verified: "Verified",
  assigned: "Assigned",
  resolved: "Resolved",
  rejected: "Rejected",
  escalated: "Escalated",
};

function priorityLabel(score: number): string {
  if (score >= 70) return "Critical";
  if (score >= 50) return "High";
  if (score >= 30) return "Medium";
  return "Low";
}

function safeArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export default function CasePrint() {
  const params = useParams<{ id: string }>();
  const id = params.id || "";
  const { data: caseData, isLoading, isError } = useGetCase(id);
  const { data: me, isLoading: isMeLoading } = useGetMe();

  const myRole = (me as { role?: string } | undefined)?.role;
  const canSeeAuditorSummary =
    myRole === "super_admin" || myRole === "org_admin" || myRole === "auditor";

  const printedRef = useRef(false);
  useEffect(() => {
    if (printedRef.current) return;
    if (isLoading || !caseData) return;
    if (isMeLoading || !me) return;
    printedRef.current = true;
    const t = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        // Ignore print failures (headless environments, popup blockers, etc.).
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [isLoading, caseData, isMeLoading, me]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl p-8 text-sm text-muted-foreground">
        Loading case report…
      </div>
    );
  }

  if (isError || !caseData) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <p className="text-sm text-destructive">Failed to load case report.</p>
        <Link
          href={`/dashboard/cases/${id}`}
          className="mt-3 inline-block text-sm text-primary hover:underline"
        >
          Back to case
        </Link>
      </div>
    );
  }

  const c = caseData as unknown as {
    caseId: string;
    fullName: string;
    phone: string;
    governorate: string;
    area: string;
    description: string;
    contactMethod: string;
    shelterCondition?: string | null;
    status: string;
    priorityScore: number;
    familySize: number;
    childrenCount: number;
    elderlyCount: number;
    disabilityCount: number;
    hasPregnancy: boolean;
    hasChronicIllness: boolean;
    createdAt: string;
    updatedAt?: string;
    needTypes?: unknown;
    priorityReasons?: unknown;
    aiAuditorSummary?: {
      summaryAr: string;
      summaryEn: string;
      keyEvents: string[];
      openQuestions: string[];
    } | null;
    aiAuditorSummaryGeneratedAt?: string | null;
    aiAuditorSummaryModel?: string | null;
  };

  const needTypes = safeArray(c.needTypes);
  const priorityReasons = safeArray(c.priorityReasons);
  const pl = priorityLabel(c.priorityScore);

  return (
    <div
      className="mx-auto max-w-4xl bg-white p-6 text-foreground print:p-0"
      data-testid="case-print-root"
    >
      <div className="mb-6 flex items-center justify-between gap-4 print:hidden">
        <Link
          href={`/dashboard/cases/${id}`}
          className="text-sm font-medium text-primary hover:underline"
        >
          ← Back to case
        </Link>
        <Button
          size="sm"
          onClick={() => window.print()}
          data-testid="case-print-button"
        >
          Print / Save as PDF
        </Button>
      </div>

      <header className="mb-6 border-b-2 border-foreground pb-4 print:border-black">
        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground print:text-black">
          Rahma Care · Case report
        </p>
        <h1 className="mt-1 font-mono text-2xl font-bold text-foreground print:text-black">
          {c.caseId}
        </h1>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground print:text-black">
          <span>
            <strong>Status:</strong> {STATUS_LABELS[c.status] ?? c.status}
          </span>
          <span>
            <strong>Priority:</strong> {pl} ({c.priorityScore})
          </span>
          <span>
            <strong>Filed:</strong> {new Date(c.createdAt).toLocaleString()}
          </span>
        </div>
      </header>

      <div className="space-y-6">
        {canSeeAuditorSummary && (
          <CaseReportAuditorSummarySection
            summary={c.aiAuditorSummary ?? null}
            generatedAt={c.aiAuditorSummaryGeneratedAt ?? null}
            model={c.aiAuditorSummaryModel ?? null}
          />
        )}

        <Section title="Beneficiary">
          <DlGrid>
            <Dl label="Full name" value={c.fullName} />
            <Dl label="Phone" value={c.phone} dir="ltr" />
            <Dl label="Contact method" value={c.contactMethod} />
          </DlGrid>
        </Section>

        <Section title="Location">
          <DlGrid>
            <Dl label="Governorate" value={c.governorate} />
            <Dl label="Area" value={c.area} />
          </DlGrid>
        </Section>

        <Section title="Family">
          <DlGrid cols={4}>
            <Dl label="Family size" value={String(c.familySize)} />
            <Dl label="Children" value={String(c.childrenCount)} />
            <Dl label="Elderly" value={String(c.elderlyCount)} />
            <Dl label="Disability" value={String(c.disabilityCount)} />
          </DlGrid>
          <p className="mt-2 text-sm">
            <strong>Pregnancy:</strong> {c.hasPregnancy ? "Yes" : "No"}
            {"  ·  "}
            <strong>Chronic illness:</strong> {c.hasChronicIllness ? "Yes" : "No"}
          </p>
        </Section>

        {needTypes.length > 0 && (
          <Section title="Needs">
            <p className="text-sm">{needTypes.join(", ")}</p>
            {c.shelterCondition && (
              <p className="mt-2 text-sm">
                <strong>Shelter condition:</strong> {c.shelterCondition}
              </p>
            )}
          </Section>
        )}

        {priorityReasons.length > 0 && (
          <Section title="Priority reasons">
            <ul className="list-inside list-disc text-sm">
              {priorityReasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </Section>
        )}

        {c.description && (
          <Section title="Description">
            <p className="whitespace-pre-wrap text-sm leading-relaxed">
              {c.description}
            </p>
          </Section>
        )}
      </div>

      <footer className="mt-8 border-t pt-4 text-[11px] text-muted-foreground print:text-black">
        Generated {new Date().toLocaleString()} · Rahma Care confidential
      </footer>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h2 className="mb-2 border-b text-sm font-semibold uppercase tracking-wider text-foreground print:text-black">
        {title}
      </h2>
      {children}
    </section>
  );
}

function DlGrid({ children, cols = 2 }: { children: React.ReactNode; cols?: 2 | 4 }) {
  const klass = cols === 4
    ? "grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4"
    : "grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2";
  return <dl className={klass}>{children}</dl>;
}

function Dl({ label, value, dir }: { label: string; value: string; dir?: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-muted-foreground print:text-black">
        {label}
      </dt>
      <dd className="text-sm font-medium" dir={dir}>
        {value || "—"}
      </dd>
    </div>
  );
}
