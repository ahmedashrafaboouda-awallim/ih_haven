import { describe, it, expect } from "vitest";
import { rowsToCsv } from "@/lib/csv";
import {
  EMAIL_HISTORY_CSV_COLUMNS,
  emailHistoryCsvSlug,
  type EmailHistoryCsvRow,
} from "@/pages/dashboard/Dashboard";

describe("email-history CSV export", () => {
  it("exposes the columns required by the task spec, in order", () => {
    expect(EMAIL_HISTORY_CSV_COLUMNS.map((c) => c.header)).toEqual([
      "timestamp",
      "status",
      "attempts",
      "HTTP status",
      "error message",
      "recipient email",
    ]);
  });

  it("renders sent and failed rows with HTTP status and error message", () => {
    const rows: EmailHistoryCsvRow[] = [
      {
        status: "sent",
        attempts: 1,
        lastError: null,
        lastErrorStatus: null,
        lastAttemptAt: "2026-04-20T10:15:00.000Z",
        recipientEmail: "ops@example.com",
      },
      {
        status: "failed",
        attempts: 3,
        lastError: "SMTP refused",
        lastErrorStatus: 550,
        lastAttemptAt: "2026-04-21T11:30:00.000Z",
        recipientEmail: "ops@example.com",
      },
    ];

    const csv = rowsToCsv(rows, EMAIL_HISTORY_CSV_COLUMNS);

    expect(csv).toBe(
      [
        "timestamp,status,attempts,HTTP status,error message,recipient email",
        "2026-04-20T10:15:00.000Z,sent,1,,,ops@example.com",
        "2026-04-21T11:30:00.000Z,failed,3,550,SMTP refused,ops@example.com",
        "",
      ].join("\r\n"),
    );
  });

  it("normalizes the timestamp to ISO regardless of input shape", () => {
    const rows: EmailHistoryCsvRow[] = [
      {
        status: "sent",
        attempts: 1,
        lastAttemptAt: "2026-04-20T10:15:00+00:00",
        recipientEmail: "a@b.com",
      },
    ];
    const csv = rowsToCsv(rows, EMAIL_HISTORY_CSV_COLUMNS);
    expect(csv).toContain("2026-04-20T10:15:00.000Z");
  });

  it("escapes commas, quotes, and newlines per RFC4180", () => {
    const rows: EmailHistoryCsvRow[] = [
      {
        status: "failed",
        attempts: 2,
        lastError: 'Bad "host", retry\nlater',
        lastErrorStatus: 421,
        lastAttemptAt: "2026-04-22T09:00:00.000Z",
        recipientEmail: "a@b.com",
      },
    ];
    const csv = rowsToCsv(rows, EMAIL_HISTORY_CSV_COLUMNS);
    expect(csv).toContain('"Bad ""host"", retry\nlater"');
  });

  it("defangs leading formula triggers in error messages", () => {
    // CWE-1236: a malicious bounce body like `=cmd|...` would otherwise be
    // executed by Excel the moment staff opened the export.
    const rows: EmailHistoryCsvRow[] = [
      {
        status: "failed",
        attempts: 1,
        lastError: "=HYPERLINK(\"http://evil\",\"click\")",
        lastErrorStatus: 500,
        lastAttemptAt: "2026-04-22T09:00:00.000Z",
        recipientEmail: "+evil@x.com",
      },
    ];
    const csv = rowsToCsv(rows, EMAIL_HISTORY_CSV_COLUMNS);
    // Both the leading `=` and the leading `+` get apostrophe-prefixed.
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("'+evil@x.com");
  });
});

describe("emailHistoryCsvSlug", () => {
  it("prefers the organization name when present", () => {
    expect(
      emailHistoryCsvSlug("Acme Health, Inc.", "Jane Doe", "jane@acme.org"),
    ).toBe("acme-health-inc");
  });

  it("falls back to the contact name, then the email", () => {
    expect(emailHistoryCsvSlug(null, "Jane Doe", "jane@acme.org")).toBe(
      "jane-doe",
    );
    expect(emailHistoryCsvSlug(null, null, "jane@acme.org")).toBe(
      "jane-acme-org",
    );
  });

  it("returns 'partner' when nothing usable is provided", () => {
    expect(emailHistoryCsvSlug(null, null, null)).toBe("partner");
    expect(emailHistoryCsvSlug("", "", "")).toBe("partner");
    expect(emailHistoryCsvSlug("???", "", "")).toBe("partner");
  });

  it("caps the slug at 60 characters", () => {
    const long = "a".repeat(120);
    expect(emailHistoryCsvSlug(long, null, null).length).toBe(60);
  });
});
