import { describe, it, expect } from "vitest";
import {
  AUDIENCES,
  PARTNER_OFFERINGS,
  STATUS_LABELS,
  offeringCountByAudience,
  offeringsFor,
  type Audience,
} from "../partner-offerings";

const ALLOWED_AUDIENCES: ReadonlyArray<Audience> = [
  "field_responders",
  "local_ngos",
  "international_orgs",
  "donors_diaspora",
  "general_public",
];

describe("partner-offerings catalog", () => {
  it("declares the five canonical audiences exactly once each", () => {
    const values = AUDIENCES.map((a) => a.value).sort();
    const expected = [...ALLOWED_AUDIENCES].sort();
    expect(values).toEqual(expected);
    for (const a of AUDIENCES) {
      expect(a.ar.length).toBeGreaterThan(0);
      expect(a.en.length).toBeGreaterThan(0);
      expect(a.shortAr.length).toBeGreaterThan(0);
      expect(a.shortEn.length).toBeGreaterThan(0);
      expect(a.descAr.length).toBeGreaterThan(0);
      expect(a.descEn.length).toBeGreaterThan(0);
    }
  });

  it("contains a non-trivial number of capabilities", () => {
    expect(PARTNER_OFFERINGS.length).toBeGreaterThanOrEqual(20);
  });

  it("has unique ids", () => {
    const ids = PARTNER_OFFERINGS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("each offering is structurally valid", () => {
    for (const o of PARTNER_OFFERINGS) {
      expect(o.id).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      expect(o.titleAr.length).toBeGreaterThan(0);
      expect(o.titleEn.length).toBeGreaterThan(0);
      expect(o.descriptionAr.length).toBeGreaterThan(0);
      expect(o.descriptionEn.length).toBeGreaterThan(0);
      expect(o.audiences.length).toBeGreaterThan(0);
      for (const a of o.audiences) {
        expect(ALLOWED_AUDIENCES).toContain(a);
      }
      expect(o.features.length).toBeGreaterThan(0);
      for (const f of o.features) {
        expect(f.ar.length).toBeGreaterThan(0);
        expect(f.en.length).toBeGreaterThan(0);
      }
      expect(o.routes.length).toBeGreaterThan(0);
      for (const r of o.routes) {
        expect(r.path.startsWith("/")).toBe(true);
        expect(r.labelAr.length).toBeGreaterThan(0);
        expect(r.labelEn.length).toBeGreaterThan(0);
      }
      expect(["live", "beta", "planned"]).toContain(o.status);
      expect(STATUS_LABELS[o.status]).toBeDefined();
    }
  });

  it("every audience has at least one offering", () => {
    for (const a of ALLOWED_AUDIENCES) {
      const list = offeringsFor(a);
      expect(list.length).toBeGreaterThan(0);
    }
  });

  it("offeringsFor('all') returns the full list", () => {
    expect(offeringsFor("all").length).toBe(PARTNER_OFFERINGS.length);
  });

  it("offeringCountByAudience matches manual counts", () => {
    const counts = offeringCountByAudience();
    expect(counts.all).toBe(PARTNER_OFFERINGS.length);
    for (const a of ALLOWED_AUDIENCES) {
      const manual = PARTNER_OFFERINGS.filter((o) => o.audiences.includes(a)).length;
      expect(counts[a]).toBe(manual);
    }
  });

  it("disallows PII-shaped fields on offerings", () => {
    const forbidden = new Set([
      "phone",
      "email",
      "contact",
      "personalEmail",
      "whatsapp",
      "telephone",
      "address",
      "ssn",
      "nationalId",
    ]);
    for (const o of PARTNER_OFFERINGS) {
      for (const k of Object.keys(o)) {
        expect(forbidden.has(k)).toBe(false);
      }
    }
  });

  it("includes flagship audiences-of-record offerings", () => {
    const ids = new Set(PARTNER_OFFERINGS.map((o) => o.id));
    for (const required of [
      "case-intake",
      "medical-evac",
      "orgs-atlas",
      "partner-onboarding",
      "governance",
      "ai-assistant",
    ]) {
      expect(ids.has(required)).toBe(true);
    }
  });

  it("every route is a valid in-app path (no external URLs)", () => {
    for (const o of PARTNER_OFFERINGS) {
      for (const r of o.routes) {
        expect(r.path).not.toMatch(/^https?:/);
        expect(r.path.startsWith("/")).toBe(true);
      }
    }
  });

  it("every offering route resolves against an App.tsx-mounted route pattern", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const appPath = path.resolve(__dirname, "../../App.tsx");
    const src = fs.readFileSync(appPath, "utf8");
    const patterns: string[] = [];
    const re = /<Route\s+path=\{?["'`]([^"'`]+)["'`]\}?/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src)) !== null) patterns.push(m[1]);
    expect(patterns.length).toBeGreaterThan(0);
    function matches(routePattern: string, candidate: string): boolean {
      const routeParts = routePattern.split("/").filter(Boolean);
      const candParts = candidate.split("/").filter(Boolean);
      if (routeParts.length !== candParts.length) return false;
      return routeParts.every(
        (p, i) => p.startsWith(":") || p === candParts[i],
      );
    }
    for (const o of PARTNER_OFFERINGS) {
      for (const r of o.routes) {
        const ok = patterns.some((p) => matches(p, r.path));
        if (!ok) {
          throw new Error(
            `Offering ${o.id} declares route ${r.path} but no App.tsx <Route> matches it.`,
          );
        }
      }
    }
  });
});
