import { afterEach, describe, expect, it } from "vitest";
import crypto from "crypto";
import {
  db,
  missingPersonsTable,
  reunificationMatchesTable,
} from "@workspace/db";
import { inArray, eq } from "drizzle-orm";
import { runMatchPass, scorePair } from "../lib/matchEngine.js";

// Wave 3.2 — match-engine bounding parity.
// The scale path (pg_trgm name prefilter) must find the SAME matches as the
// exact full scan, INCLUDING a cross-governorate, name-driven match (which a
// naive governorate-block would wrongly drop). We seed a tagged dataset, run
// both strategies, and assert the match set over our entries is identical.

const tag = crypto.randomBytes(5).toString("hex");
const lfIds: string[] = [];

async function seed(row: {
  entryType: "looking_for" | "i_am_here";
  subjectName: string;
  lastKnownGov: string;
  subjectAgeRange: string;
  lastKnownArea?: string;
}): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(missingPersonsTable).values({
    id,
    entryType: row.entryType,
    subjectName: row.subjectName,
    lastKnownGov: row.lastKnownGov,
    subjectAgeRange: row.subjectAgeRange,
    lastKnownArea: row.lastKnownArea ?? "",
    status: "open",
  });
  if (row.entryType === "looking_for") lfIds.push(id);
  return id;
}

async function matchesForOurLooking(): Promise<Set<string>> {
  if (lfIds.length === 0) return new Set();
  const rows = await db
    .select({
      lookingForId: reunificationMatchesTable.lookingForId,
      iAmHereId: reunificationMatchesTable.iAmHereId,
    })
    .from(reunificationMatchesTable)
    .where(inArray(reunificationMatchesTable.lookingForId, lfIds));
  return new Set(rows.map((r) => `${r.lookingForId}|${r.iAmHereId}`));
}

async function clearOurMatches(): Promise<void> {
  if (lfIds.length > 0) {
    await db.delete(reunificationMatchesTable).where(inArray(reunificationMatchesTable.lookingForId, lfIds));
  }
}

afterEach(async () => {
  await clearOurMatches();
  await db.delete(missingPersonsTable).where(eq(missingPersonsTable.lastKnownArea, tag));
});

describe("match engine — trgm prefilter parity with full scan", () => {
  it("both strategies find the same matches, incl. a cross-governorate name match", async () => {
    // Unique area tag so cleanup only touches our rows (area doesn't affect the
    // gov/age/name matches we assert).
    const lf = await seed({ entryType: "looking_for", subjectName: `Ahmad Yusuf ${tag}`, lastKnownGov: "gaza", subjectAgeRange: "6-12", lastKnownArea: tag });
    const exact = await seed({ entryType: "i_am_here", subjectName: `Ahmad Yusuf ${tag}`, lastKnownGov: "gaza", subjectAgeRange: "6-12", lastKnownArea: tag });
    // Cross-governorate: same name, different gov → name(0.5)+age(0.2) = 0.7 ≥ 0.55.
    const crossGov = await seed({ entryType: "i_am_here", subjectName: `Ahmad Yusuf ${tag}`, lastKnownGov: "khan_younis", subjectAgeRange: "6-12", lastKnownArea: tag });
    // Clear non-match: unrelated name + gov + age.
    await seed({ entryType: "i_am_here", subjectName: `Bilal Khaled ${tag}`, lastKnownGov: "rafah", subjectAgeRange: "51+", lastKnownArea: tag });

    // Sanity: our scorer agrees these are/aren't matches.
    expect(scorePair(
      { subjectName: `Ahmad Yusuf ${tag}`, subjectAgeRange: "6-12", lastKnownGov: "gaza", lastKnownArea: tag } as never,
      { subjectName: `Ahmad Yusuf ${tag}`, subjectAgeRange: "6-12", lastKnownGov: "khan_younis", lastKnownArea: tag } as never,
    ).score).toBeGreaterThanOrEqual(0.55);

    await runMatchPass({ forceStrategy: "full" });
    const fullSet = await matchesForOurLooking();
    await clearOurMatches();

    await runMatchPass({ forceStrategy: "trgm" });
    const trgmSet = await matchesForOurLooking();

    // Parity: identical match sets.
    expect([...trgmSet].sort()).toEqual([...fullSet].sort());
    // And the expected matches are present (exact + cross-gov), non-match absent.
    expect(fullSet.has(`${lf}|${exact}`)).toBe(true);
    expect(fullSet.has(`${lf}|${crossGov}`)).toBe(true);
    expect(fullSet.size).toBe(2);
  });
});
