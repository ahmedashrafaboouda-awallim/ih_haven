import { describe, it, expect } from "vitest";
import { escapeCell, rowsToCsv, isoDateStamp } from "../csv";

describe("csv.escapeCell", () => {
  it("returns plain string when no escape needed", () => {
    expect(escapeCell("hello")).toBe("hello");
    expect(escapeCell(42)).toBe("42");
    expect(escapeCell(true)).toBe("true");
  });

  it("returns empty string for null / undefined", () => {
    expect(escapeCell(null)).toBe("");
    expect(escapeCell(undefined)).toBe("");
  });

  it("quotes cells that contain commas", () => {
    expect(escapeCell("Gaza City, North")).toBe('"Gaza City, North"');
  });

  it("doubles inner quotes per RFC4180", () => {
    expect(escapeCell('he said "hi"')).toBe('"he said ""hi"""');
  });

  it("quotes cells with newlines (defends spreadsheet row split)", () => {
    expect(escapeCell("line1\nline2")).toBe('"line1\nline2"');
    expect(escapeCell("line1\r\nline2")).toBe('"line1\r\nline2"');
  });

  it("defangs spreadsheet formula triggers (=, +, -, @, tab, CR)", () => {
    // Each of these would auto-execute on open in Excel / Google Sheets
    // without the leading-apostrophe prefix. RFC4180 quoting is then
    // applied only when the defanged value also contains a quote / comma
    // / newline — the apostrophe by itself does not require quoting.
    expect(escapeCell("=cmd|'/c calc'!A0")).toBe("'=cmd|'/c calc'!A0"); // no commas/quotes/CRLF → no RFC4180 quoting
    expect(escapeCell("=ABS(1)")).toBe("'=ABS(1)");
    expect(escapeCell("+1+1")).toBe("'+1+1");
    expect(escapeCell("-2+3")).toBe("'-2+3");
    expect(escapeCell("@SUM(1,1)")).toBe(`"'@SUM(1,1)"`); // contains a comma → RFC4180 quoted
    expect(escapeCell("@CMD")).toBe("'@CMD");
    expect(escapeCell("\t=BAD()")).toBe("'\t=BAD()"); // tab does not require RFC4180 quoting
    expect(escapeCell("\rfoo")).toBe(`"'\rfoo"`); // CR does require RFC4180 quoting
  });

  it("does NOT defang non-leading formula chars (only the first character matters)", () => {
    expect(escapeCell("Gaza City")).toBe("Gaza City");
    expect(escapeCell("price=100")).toBe("price=100");
    expect(escapeCell("user@example")).toBe("user@example");
  });

  it("preserves Arabic characters (no mangling)", () => {
    // No quote / comma / newline in this Arabic name → no quoting needed.
    expect(escapeCell("غَزَّة")).toBe("غَزَّة");
    // With a comma the cell is quoted but the Arabic is byte-preserved.
    expect(escapeCell("غَزَّة, شَمال")).toBe('"غَزَّة, شَمال"');
  });
});

describe("csv.rowsToCsv", () => {
  it("produces a CRLF-terminated header + rows", () => {
    const rows = [
      { id: "C-1", area: "Rimal" },
      { id: "C-2", area: "Shujaiya" },
    ];
    const csv = rowsToCsv(rows, [
      { header: "Case", get: (r) => r.id },
      { header: "Area", get: (r) => r.area },
    ]);
    expect(csv).toBe("Case,Area\r\nC-1,Rimal\r\nC-2,Shujaiya\r\n");
  });

  it("respects the column allow-list (no field leaks)", () => {
    const rows = [{ caseId: "C-1", phone: "+970-59-XXX", area: "Rimal" }];
    const csv = rowsToCsv(rows, [
      { header: "Case", get: (r: any) => r.caseId },
      { header: "Area", get: (r: any) => r.area },
    ]);
    // Phone is intentionally not in the allow-list and must NOT appear.
    expect(csv).not.toContain("970");
    expect(csv).not.toContain("phone");
    expect(csv).toContain("C-1,Rimal");
  });

  it("handles empty row sets by emitting only the header line", () => {
    const csv = rowsToCsv([], [
      { header: "Case", get: (r: any) => r.caseId },
    ]);
    expect(csv).toBe("Case\r\n");
  });
});

describe("csv.isoDateStamp", () => {
  it("formats YYYY-MM-DD with zero padding", () => {
    expect(isoDateStamp(new Date(2026, 0, 4))).toBe("2026-01-04");
    expect(isoDateStamp(new Date(2026, 11, 31))).toBe("2026-12-31");
  });
});
