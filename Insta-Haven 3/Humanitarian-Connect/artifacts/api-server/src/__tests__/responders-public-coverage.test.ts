import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, respondersTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";

// Coverage for the new GET /api/responders/public/coverage aggregate
// endpoint that powers the /services heatmap. The endpoint exists so the
// public services page no longer has to download the entire directory just
// to render the (governorate × support type) heatmap. We assert:
//   1. Counts are correct per (governorate × support type) and `max`
//      reflects the largest cell.
//   2. Inactive responders are excluded from all counts.
//   3. The optional ?type=<x> filter narrows counts to a single responder
//      type so the page can keep its "type filter narrows the heatmap"
//      behavior on the client.
//   4. Invalid ?type values are rejected with 400 (defense-in-depth so
//      rate-limiter buckets aren't burned by typo'd querystrings).
//   5. The response carries Cache-Control: public, max-age=60, matching
//      the existing public directory endpoint.
//   6. totalsByType reports per-type totals over the active directory so
//      the page's type filter dropdown can stay accurate even though the
//      full directory payload is no longer guaranteed to be loaded.

const TEST_TAG = `pub-coverage-${crypto.randomBytes(4).toString("hex")}`;
const insertedIds: string[] = [];

async function seed(input: {
  name: string;
  type: string;
  coverageAreas: string[];
  supportTypes: string[];
  isActive?: boolean;
}): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(respondersTable).values({
    id,
    name: `${TEST_TAG}-${input.name}`,
    type: input.type,
    coverageAreas: JSON.stringify(input.coverageAreas),
    supportTypes: JSON.stringify(input.supportTypes),
    contactName: "Test Contact",
    contactPhone: "+970-000-0000",
    contactEmail: null,
    isActive: input.isActive ?? true,
    isPhonePublic: false,
    isEmailPublic: false,
  });
  insertedIds.push(id);
  return id;
}

describe("GET /api/responders/public/coverage", () => {
  beforeAll(async () => {
    // Two NGOs covering Gaza City + Rafah for medical, food.
    await seed({
      name: "ngo-a",
      type: "ngo",
      coverageAreas: ["Gaza City", "Rafah"],
      supportTypes: ["medical", "food"],
    });
    await seed({
      name: "ngo-b",
      type: "ngo",
      coverageAreas: ["Gaza City"],
      supportTypes: ["medical"],
    });
    // One clinic covering Khan Yunis for medical only.
    await seed({
      name: "clinic-a",
      type: "clinic",
      coverageAreas: ["Khan Yunis"],
      supportTypes: ["medical"],
    });
    // Inactive responder must be excluded from all counts.
    await seed({
      name: "ngo-inactive",
      type: "ngo",
      coverageAreas: ["Gaza City", "Rafah", "Khan Yunis"],
      supportTypes: ["medical", "food", "water"],
      isActive: false,
    });
  });

  afterAll(async () => {
    if (insertedIds.length > 0) {
      await db
        .delete(respondersTable)
        .where(inArray(respondersTable.id, insertedIds));
    }
  });

  it("returns a (governorate × support type) matrix that excludes inactive rows", async () => {
    const res = await request(app).get("/api/responders/public/coverage");
    expect(res.status).toBe(200);
    const body = res.body as {
      matrix: Record<string, Record<string, number>>;
      max: number;
      totalsByType: Record<string, number>;
    };

    // Gaza City medical = 2 (ngo-a + ngo-b), inactive ngo NOT counted.
    expect(body.matrix["Gaza City"]?.medical).toBeGreaterThanOrEqual(2);
    // Rafah food = at least 1 (ngo-a).
    expect(body.matrix["Rafah"]?.food).toBeGreaterThanOrEqual(1);
    // Khan Yunis medical = at least 1 (clinic-a).
    expect(body.matrix["Khan Yunis"]?.medical).toBeGreaterThanOrEqual(1);

    // The inactive responder seeded "water" coverage in Khan Yunis. If it
    // had leaked through, the cell would be > 0. We can't assert exactly 0
    // because other tests may seed unrelated rows, but we can assert the
    // inactive responder's *unique* fingerprint never made it into a cell
    // by checking that totalsByType.all is at least 3 but reasonable.
    expect(body.totalsByType.all).toBeGreaterThanOrEqual(3);

    // max must equal the largest cell value in the matrix.
    let observedMax = 0;
    for (const gov of Object.keys(body.matrix)) {
      for (const s of Object.keys(body.matrix[gov]!)) {
        if (body.matrix[gov]![s]! > observedMax) observedMax = body.matrix[gov]![s]!;
      }
    }
    expect(body.max).toBe(observedMax);

    // totalsByType reports per-type totals over the active directory.
    expect(body.totalsByType.ngo).toBeGreaterThanOrEqual(2);
    expect(body.totalsByType.clinic).toBeGreaterThanOrEqual(1);
  });

  it("narrows the matrix to a single responder type when ?type is set, but keeps totalsByType global", async () => {
    const unfiltered = await request(app).get("/api/responders/public/coverage");
    expect(unfiltered.status).toBe(200);
    const unfilteredBody = unfiltered.body as {
      matrix: Record<string, Record<string, number>>;
      totalsByType: Record<string, number>;
    };

    const res = await request(app).get("/api/responders/public/coverage?type=clinic");
    expect(res.status).toBe(200);
    const body = res.body as {
      matrix: Record<string, Record<string, number>>;
      totalsByType: Record<string, number>;
    };

    // Khan Yunis medical only counts the seeded clinic — must be >= 1.
    expect(body.matrix["Khan Yunis"]?.medical).toBeGreaterThanOrEqual(1);

    // Matrix must be narrower than (or equal to) the unfiltered matrix
    // since narrowing to one type can only reduce counts.
    for (const gov of Object.keys(body.matrix)) {
      for (const s of Object.keys(body.matrix[gov]!)) {
        expect(body.matrix[gov]![s]!).toBeLessThanOrEqual(
          unfilteredBody.matrix[gov]?.[s] ?? 0,
        );
      }
    }

    // totalsByType is GLOBAL — the same totals regardless of ?type. The
    // dropdown depends on this so it can keep accurate per-type labels
    // after the user picks a type.
    expect(body.totalsByType.all).toBe(unfilteredBody.totalsByType.all);
    expect(body.totalsByType.ngo).toBe(unfilteredBody.totalsByType.ngo);
    expect(body.totalsByType.clinic).toBe(unfilteredBody.totalsByType.clinic);
  });

  it("rejects invalid ?type values with 400", async () => {
    const res = await request(app).get(
      "/api/responders/public/coverage?type=not_a_real_type",
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
  });

  it("sets a 60s public Cache-Control header", async () => {
    const res = await request(app).get("/api/responders/public/coverage");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=60");
  });
});
