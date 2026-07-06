import { describe, it, expect } from "vitest";
import {
  HUMANITARIAN_ORGS,
  ORG_CATEGORIES,
  ORG_SCOPES,
  faviconUrlFor,
  getOrgById,
  relatedOrgs,
  type HumanitarianOrg,
} from "../humanitarian-orgs";

describe("humanitarian-orgs directory", () => {
  it("has at least 25 verified organizations", () => {
    expect(HUMANITARIAN_ORGS.length).toBeGreaterThanOrEqual(25);
  });

  it("every org has a unique id", () => {
    const ids = HUMANITARIAN_ORGS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every org has bilingual name and mission (non-empty)", () => {
    for (const o of HUMANITARIAN_ORGS) {
      expect(o.nameAr.trim().length).toBeGreaterThan(0);
      expect(o.nameEn.trim().length).toBeGreaterThan(0);
      expect(o.missionAr.trim().length).toBeGreaterThan(0);
      expect(o.missionEn.trim().length).toBeGreaterThan(0);
      expect(o.acronym.trim().length).toBeGreaterThan(0);
    }
  });

  it("every website + sourceUrl is a valid https URL", () => {
    for (const o of HUMANITARIAN_ORGS) {
      expect(() => new URL(o.website)).not.toThrow();
      expect(new URL(o.website).protocol).toBe("https:");
      expect(() => new URL(o.sourceUrl)).not.toThrow();
      expect(new URL(o.sourceUrl).protocol).toBe("https:");
      if (o.donateUrl) {
        expect(() => new URL(o.donateUrl as string)).not.toThrow();
        expect(new URL(o.donateUrl).protocol).toBe("https:");
      }
    }
  });

  it("every asOf is an ISO YYYY-MM-DD date", () => {
    const re = /^\d{4}-\d{2}-\d{2}$/;
    for (const o of HUMANITARIAN_ORGS) {
      expect(o.asOf).toMatch(re);
      expect(Number.isFinite(Date.parse(o.asOf))).toBe(true);
    }
  });

  it("every category is in the canonical category list", () => {
    const known = new Set(ORG_CATEGORIES.map((c) => c.value));
    for (const o of HUMANITARIAN_ORGS) {
      expect(known.has(o.category)).toBe(true);
    }
  });

  it("every scope is in the canonical scope list", () => {
    const known = new Set(ORG_SCOPES.map((s) => s.value));
    for (const o of HUMANITARIAN_ORGS) {
      expect(known.has(o.scope)).toBe(true);
    }
  });

  it("no PII shape: never any phone, email, or contact field", () => {
    const allow = new Set([
      "id",
      "acronym",
      "nameAr",
      "nameEn",
      "category",
      "scope",
      "missionAr",
      "missionEn",
      "website",
      "donateUrl",
      "sourceUrl",
      "asOf",
      "founded",
      "hq",
    ]);
    for (const o of HUMANITARIAN_ORGS) {
      for (const k of Object.keys(o)) {
        expect(allow.has(k)).toBe(true);
      }
    }
  });

  it("contains the major UN agencies and ICRC/PRCS", () => {
    const ids = new Set(HUMANITARIAN_ORGS.map((o) => o.id));
    for (const required of [
      "unrwa",
      "ocha-opt",
      "who-opt",
      "unicef-sop",
      "wfp-palestine",
      "icrc",
      "prcs",
      "msf",
    ]) {
      expect(ids.has(required)).toBe(true);
    }
  });

  it("UN-charter agencies are all categorized as 'un'", () => {
    const byId = new Map(HUMANITARIAN_ORGS.map((o) => [o.id, o]));
    for (const id of [
      "unrwa",
      "ocha-opt",
      "who-opt",
      "unicef-sop",
      "wfp-palestine",
      "unfpa-palestine",
      "ohchr-opt",
    ]) {
      const org = byId.get(id);
      expect(org).toBeDefined();
      expect(org?.category).toBe("un");
    }
  });

  it("faviconUrlFor returns a google s2 url for a valid org", () => {
    const o = HUMANITARIAN_ORGS[0] as HumanitarianOrg;
    const url = faviconUrlFor(o, 64);
    expect(url).toMatch(/google\.com\/s2\/favicons/);
    expect(url).toMatch(/sz=64/);
  });

  it("getOrgById resolves known IDs and returns undefined for unknown", () => {
    const found = getOrgById("unrwa");
    expect(found).toBeDefined();
    expect(found?.acronym).toBe("UNRWA");
    expect(getOrgById("does-not-exist")).toBeUndefined();
    expect(getOrgById("")).toBeUndefined();
  });

  it("relatedOrgs returns same-category siblings and excludes the org itself", () => {
    const unrwa = getOrgById("unrwa")!;
    const related = relatedOrgs(unrwa, 4);
    expect(related.length).toBeGreaterThan(0);
    expect(related.length).toBeLessThanOrEqual(4);
    for (const r of related) {
      expect(r.id).not.toBe(unrwa.id);
      expect(r.category).toBe(unrwa.category);
    }
  });
});
