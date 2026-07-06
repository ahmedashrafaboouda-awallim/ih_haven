import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, caseEventsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import app from "../app.js";

// Server-contract test for the PublicActivityLog body-reveal allowlist on
// GET /api/case-events/:trackingCode. The /track surface is unauthenticated,
// so the server — not the client — must be the source of truth on which
// event kinds may carry their freeform bilingual body to a beneficiary's
// screen. We seed two events under the same tracking code, one with an
// allowlisted kind ("need_posted") and one with an UN-allowlisted kind
// ("status_change", which historically carries free-text staff notes), and
// assert that the response redacts only the unsafe row.

const TRACKING = `TST-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
const insertedIds: string[] = [];

async function seed(
  kind: string,
  titleEn: string,
  bodyEn: string,
): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(caseEventsTable).values({
    id,
    trackingCode: TRACKING,
    kind,
    titleAr: titleEn, // titles are intentionally always public; we don't test
    titleEn,
    bodyAr: bodyEn, // their content here, only that body redaction works.
    bodyEn,
  });
  insertedIds.push(id);
  return id;
}

describe("GET /api/case-events/:trackingCode — body redaction allowlist", () => {
  beforeAll(async () => {
    await seed(
      "need_posted",
      "A new need was posted",
      "An urgent food need was posted for this case in North Gaza.",
    );
    await seed(
      "status_change",
      "Status updated",
      "Internal staff note: spoke with witness Mr. Ahmad on 050-555-0123, will follow up Monday.",
    );
    await seed(
      "need_claimed",
      "A donor offered to help",
      "Donor Sarah K. claimed the food need (donor PII, must NEVER reach /track).",
    );
  });

  afterAll(async () => {
    if (insertedIds.length > 0) {
      for (const id of insertedIds) {
        await db.delete(caseEventsTable).where(eq(caseEventsTable.id, id));
      }
    }
  });

  it("forwards body for allowlisted kinds and redacts everything else", async () => {
    const res = await request(app).get(`/api/case-events/${TRACKING}`);
    expect(res.status).toBe(200);
    const events = res.body.events as Array<{
      kind: string;
      titleEn: string;
      bodyAr: string | null;
      bodyEn: string | null;
      bodyIsPublic: boolean;
    }>;
    expect(Array.isArray(events)).toBe(true);
    expect(events).toHaveLength(3);

    const safe = events.find((e) => e.kind === "need_posted");
    const unsafeStatus = events.find((e) => e.kind === "status_change");
    const unsafeClaim = events.find((e) => e.kind === "need_claimed");

    // Allowlisted kind: body is preserved, flag is true.
    expect(safe).toBeDefined();
    expect(safe!.bodyIsPublic).toBe(true);
    expect(safe!.bodyEn).toContain("urgent food need");
    expect(safe!.bodyAr).toContain("urgent food need");

    // Unsafe staff-note kind: body is REDACTED, flag is false. Free text
    // (witness phone, "spoke with") must NOT appear in the wire payload at
    // all — not in body fields, not anywhere on this row.
    expect(unsafeStatus).toBeDefined();
    expect(unsafeStatus!.bodyIsPublic).toBe(false);
    expect(unsafeStatus!.bodyAr).toBeNull();
    expect(unsafeStatus!.bodyEn).toBeNull();
    const unsafeStatusJson = JSON.stringify(unsafeStatus);
    expect(unsafeStatusJson).not.toContain("050-555-0123");
    expect(unsafeStatusJson).not.toContain("Ahmad");

    // Donor PII kind: body is REDACTED, flag is false, donor name absent.
    expect(unsafeClaim).toBeDefined();
    expect(unsafeClaim!.bodyIsPublic).toBe(false);
    expect(unsafeClaim!.bodyAr).toBeNull();
    expect(unsafeClaim!.bodyEn).toBeNull();
    expect(JSON.stringify(unsafeClaim)).not.toContain("Sarah K.");

    // Titles are always sent (this is by design — they are static structural
    // strings, not free-text — and the test exists partly to make any future
    // change to that contract loud).
    expect(safe!.titleEn).toBe("A new need was posted");
    expect(unsafeStatus!.titleEn).toBe("Status updated");
    expect(unsafeClaim!.titleEn).toBe("A donor offered to help");
  });

  it("returns an empty list and never 500s for an invalid tracking code shape", async () => {
    const res = await request(app).get(`/api/case-events/not-a-real-code`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ events: [] });
  });
});
