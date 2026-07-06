import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
} from "@workspace/db";
import { inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Task #230: integration coverage for the partner self-download endpoint
// `GET /api/users/me/verification-documents/:index/download-url`. The
// route is the partner-facing analogue of the admin/auditor download URL
// endpoint and was added without tests. We exercise:
//   * Success: an approved partner with a stored ("/objects/...") upload
//     receives a signed URL + expiresAt for their own document.
//   * 403: a non-partner account (no partnerType) is rejected.
//   * 400: a document whose URL is a hosted https:// URL (not a stored
//     upload) is rejected with "Document is not a stored upload".
//   * 404: an index past the end of the partner's document list returns
//     NotFound.
//
// The sign-URL sidecar at http://127.0.0.1:1106 is unavailable in the
// vitest sandbox, so we intercept globalThis.fetch and return a synthetic
// signed URL for that endpoint while letting all other fetches fall
// through to the real implementation.

const SIDE_CAR_SIGN_PATH = "/object-storage/signed-object-url";
const FAKE_SIGNED_URL = "https://storage.googleapis.test.local/signed/fake-object?sig=abc";

// Captured exactly once in beforeAll so afterAll always restores the
// real implementation, never a chained mock from a prior install.
let realFetch: typeof globalThis.fetch | undefined;
let originalPrivateDir: string | undefined;

function urlOf(input: Parameters<typeof globalThis.fetch>[0]): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return (input as Request).url;
}

const TEST_TAG = `partner-self-dl-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  label: string;
  role?: "super_admin" | "org_admin" | "field_officer";
  partnerType?: "ngo" | "clinic" | "shelter_provider" | "food_provider" | "volunteer" | "donor" | null;
  verificationStatus?: "pending" | "approved" | "rejected";
  verificationDocuments?: Array<{
    url: string;
    filename?: string | null;
    contentType?: string | null;
    size?: number | null;
  }>;
}

async function createUser(input: CreateUserInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${input.label}`,
    role: input.role ?? "org_admin",
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    partnerType: input.partnerType ?? null,
    verificationStatus: input.verificationStatus ?? "approved",
    organizationName: input.partnerType ? `Org ${input.label}` : null,
    verificationDocuments: input.verificationDocuments
      ? JSON.stringify(input.verificationDocuments)
      : "[]",
  });
  createdUserIds.push(id);
  return { id, email, password };
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

beforeAll(() => {
  realFetch = globalThis.fetch;
  const captured = realFetch;
  const mockFetch: typeof globalThis.fetch = async (input, init) => {
    const url = urlOf(input);
    if (url.includes(SIDE_CAR_SIGN_PATH)) {
      return new Response(JSON.stringify({ signed_url: FAKE_SIGNED_URL }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return captured(input, init);
  };
  globalThis.fetch = vi.fn(mockFetch) as typeof globalThis.fetch;
  originalPrivateDir = process.env.PRIVATE_OBJECT_DIR;
  // Required by ObjectStorageService.getObjectEntityDownloadURL; the
  // value itself is irrelevant because our fetch mock intercepts the
  // sign-URL call before the bucket name is contacted.
  process.env.PRIVATE_OBJECT_DIR = "/test-bucket/private";
});

afterAll(async () => {
  if (realFetch) {
    globalThis.fetch = realFetch;
  }
  if (originalPrivateDir === undefined) {
    delete process.env.PRIVATE_OBJECT_DIR;
  } else {
    process.env.PRIVATE_OBJECT_DIR = originalPrivateDir;
  }
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const allTestIds = Array.from(
    new Set([...createdUserIds, ...tagged.map((r) => r.id)]),
  );
  if (allTestIds.length > 0) {
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, allTestIds));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, allTestIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
});

describe("GET /api/users/me/verification-documents/:index/download-url", () => {
  it("returns a signed URL and expiresAt for an approved partner's own stored upload", async () => {
    const partner = await createUser({
      label: "stored",
      partnerType: "ngo",
      verificationStatus: "approved",
      verificationDocuments: [
        {
          url: "/objects/uploads/stored-doc-1",
          filename: "license.pdf",
          contentType: "application/pdf",
          size: 1024,
        },
      ],
    });
    const token = await loginAs(partner.email, partner.password);

    const before = Date.now();
    const res = await request(app)
      .get("/api/users/me/verification-documents/0/download-url")
      .set("Authorization", `Bearer ${token}`);
    const after = Date.now();

    expect(res.status).toBe(200);
    expect(res.body.url).toBe(FAKE_SIGNED_URL);
    expect(typeof res.body.expiresAt).toBe("string");
    const expiresAtMs = Date.parse(res.body.expiresAt);
    expect(Number.isFinite(expiresAtMs)).toBe(true);
    // The route uses a 600s TTL. Allow generous slack for test scheduling.
    expect(expiresAtMs).toBeGreaterThanOrEqual(before + 590 * 1000);
    expect(expiresAtMs).toBeLessThanOrEqual(after + 610 * 1000);
  });

  it("rejects non-partner accounts with 403", async () => {
    const admin = await createUser({
      label: "non-partner",
      role: "super_admin",
      partnerType: null,
      verificationDocuments: [
        {
          url: "/objects/uploads/should-not-be-readable",
          filename: "irrelevant.pdf",
          contentType: "application/pdf",
          size: 1,
        },
      ],
    });
    const token = await loginAs(admin.email, admin.password);

    const res = await request(app)
      .get("/api/users/me/verification-documents/0/download-url")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Forbidden");
  });

  it("returns 400 when the document is a hosted URL rather than a stored upload", async () => {
    const partner = await createUser({
      label: "hosted",
      partnerType: "ngo",
      verificationStatus: "approved",
      verificationDocuments: [
        {
          url: "https://verify-docs.test.local/license.pdf",
          filename: "license.pdf",
          contentType: "application/pdf",
          size: 2048,
        },
      ],
    });
    const token = await loginAs(partner.email, partner.password);

    const res = await request(app)
      .get("/api/users/me/verification-documents/0/download-url")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("BadRequest");
    expect(res.body.message).toMatch(/not a stored upload/i);
  });

  it("returns 404 when the index is past the end of the document list", async () => {
    const partner = await createUser({
      label: "oob",
      partnerType: "ngo",
      verificationStatus: "approved",
      verificationDocuments: [
        {
          url: "/objects/uploads/only-doc",
          filename: "only.pdf",
          contentType: "application/pdf",
          size: 64,
        },
      ],
    });
    const token = await loginAs(partner.email, partner.password);

    const res = await request(app)
      .get("/api/users/me/verification-documents/5/download-url")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBe("NotFound");
  });
});
