import { afterAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, missingPersonsTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";

// Hardening — reunification list match-suggestion batching.
// The list endpoint used to run one findMatchSuggestions() query per
// looking_for row (an up-to-pageSize N+1). It now does ONE batched candidate
// query and distributes in memory. This test pins the parity: the batched
// suggestions must still contain matches by name-substring OR by (gov, ageRange),
// exclude non-matches, and preserve the per-source count the badge relies on.

const tag = crypto.randomBytes(4).toString("hex");
const ids: string[] = [];

async function insert(row: {
  entryType: "looking_for" | "i_am_here";
  subjectName: string;
  lastKnownGov?: string;
  subjectAgeRange?: string;
}): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(missingPersonsTable).values({
    id,
    entryType: row.entryType,
    subjectName: row.subjectName,
    lastKnownGov: row.lastKnownGov ?? "",
    subjectAgeRange: row.subjectAgeRange ?? "unknown",
    status: "open",
  });
  ids.push(id);
  return id;
}

afterAll(async () => {
  if (ids.length > 0) {
    await db.delete(missingPersonsTable).where(inArray(missingPersonsTable.id, ids));
  }
});

describe("reunification list — batched match suggestions", () => {
  it("returns name-substring and (gov,age) matches, excludes non-matches, with the right count", async () => {
    const token = `Person${tag}`;
    // Source: a looking_for entry in gaza, age 6-12.
    const sourceId = await insert({
      entryType: "looking_for",
      subjectName: token,
      lastKnownGov: "gaza",
      subjectAgeRange: "6-12",
    });
    // Match by NAME (candidate contains the source's full name term).
    const nameMatchId = await insert({
      entryType: "i_am_here",
      subjectName: `${token} Found`,
      lastKnownGov: "rafah",
      subjectAgeRange: "19-30",
    });
    // Match by (gov, ageRange) even though the name is unrelated.
    const govAgeMatchId = await insert({
      entryType: "i_am_here",
      subjectName: `Other${tag}`,
      lastKnownGov: "gaza",
      subjectAgeRange: "6-12",
    });
    // Non-match: different name, different gov + age.
    const nonMatchId = await insert({
      entryType: "i_am_here",
      subjectName: `Nobody${tag}`,
      lastKnownGov: "khan_younis",
      subjectAgeRange: "51+",
    });

    const res = await request(app)
      .get(`/api/reunification/entries?entryType=looking_for&q=${encodeURIComponent(token)}`);
    expect(res.status).toBe(200);

    const source = res.body.entries.find((e: { id: string }) => e.id === sourceId);
    expect(source).toBeTruthy();
    const suggestionIds: string[] = source.matchSuggestions.map((m: { id: string }) => m.id);

    expect(suggestionIds).toContain(nameMatchId);
    expect(suggestionIds).toContain(govAgeMatchId);
    expect(suggestionIds).not.toContain(nonMatchId);
    expect(source.matchSuggestions.length).toBe(2);
  });
});
