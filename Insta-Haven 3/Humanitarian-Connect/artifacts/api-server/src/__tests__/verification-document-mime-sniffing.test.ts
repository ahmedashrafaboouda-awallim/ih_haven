import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
} from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import { ObjectStorageService } from "../lib/objectStorage.js";

// Task #232: cover the MIME-sniffing branch on
// POST /api/users/me/verification-documents.
//
// The route reads the first 4 KiB of the uploaded object, sniffs the
// magic bytes via sniffDocumentMimeType, and rejects + deletes the
// upload when the bytes do not match an allowed PDF/image type or do
// not match the declared contentType. These tests exercise both the
// happy path for every accepted format and the rejection paths, with
// ObjectStorageService.readObjectEntityBytes / deleteObjectEntity
// stubbed so the suite never needs a live object-storage bucket.

function pdfBytes(): Buffer {
  return Buffer.concat([
    Buffer.from("%PDF-1.4\n%trailer\n"),
    Buffer.alloc(32, 0),
  ]);
}

function jpegBytes(): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
    Buffer.from("JFIF\0"),
    Buffer.alloc(32, 0),
  ]);
}

function pngBytes(): Buffer {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(32, 0),
  ]);
}

function gifBytes(): Buffer {
  return Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(32, 0)]);
}

function webpBytes(): Buffer {
  // RIFF<4-byte little-endian length>WEBPVP8 <padding>
  return Buffer.concat([
    Buffer.from("RIFF"),
    Buffer.from([0x20, 0x00, 0x00, 0x00]),
    Buffer.from("WEBP"),
    Buffer.from("VP8 "),
    Buffer.alloc(32, 0),
  ]);
}

function heicBytes(): Buffer {
  // ISO BMFF: 4-byte box size, "ftyp", brand "heic", padding.
  return Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x20]),
    Buffer.from("ftyp"),
    Buffer.from("heic"),
    Buffer.alloc(32, 0),
  ]);
}

function garbageBytes(): Buffer {
  return Buffer.from(
    "This is just some text bytes pretending to be a PDF upload.\n",
  );
}

const TEST_TAG = `verif-doc-sniff-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];

const objectBytesByPath = new Map<string, Buffer>();
const deletedPaths: string[] = [];
let readSpy: ReturnType<typeof vi.spyOn> | null = null;
let deleteSpy: ReturnType<typeof vi.spyOn> | null = null;

function fakeObjectPath(): string {
  return `/objects/uploads/${crypto.randomUUID()}`;
}

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createPartner(label: string) {
  const id = crypto.randomUUID();
  const email = makeEmail(label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test Partner ${label}`,
    role: "org_admin",
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    partnerType: "ngo",
    verificationStatus: "approved",
    organizationName: `Org ${label}`,
    verificationDocuments: "[]",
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
  readSpy = vi
    .spyOn(ObjectStorageService.prototype, "readObjectEntityBytes")
    .mockImplementation(async (objectPath: string, maxBytes: number) => {
      const buf = objectBytesByPath.get(objectPath);
      if (!buf) {
        throw new Error(`No fixture bytes registered for ${objectPath}`);
      }
      return buf.subarray(0, Math.min(buf.length, maxBytes));
    });
  deleteSpy = vi
    .spyOn(ObjectStorageService.prototype, "deleteObjectEntity")
    .mockImplementation(async (objectPath: string) => {
      deletedPaths.push(objectPath);
      objectBytesByPath.delete(objectPath);
    });
});

afterAll(async () => {
  readSpy?.mockRestore();
  deleteSpy?.mockRestore();
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const ids = Array.from(
    new Set([...createdUserIds, ...tagged.map((r) => r.id)]),
  );
  if (ids.length > 0) {
    await db.delete(activityLogsTable).where(inArray(activityLogsTable.actorId, ids));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, ids));
    await db.delete(usersTable).where(inArray(usersTable.id, ids));
  }
});

beforeEach(() => {
  objectBytesByPath.clear();
  deletedPaths.length = 0;
});

describe("POST /api/users/me/verification-documents — MIME sniffing", () => {
  const validFormats: Array<{
    label: string;
    bytes: () => Buffer;
    declared: string;
    detected: string;
    ext: string;
  }> = [
    { label: "PDF", bytes: pdfBytes, declared: "application/pdf", detected: "application/pdf", ext: "pdf" },
    { label: "JPEG", bytes: jpegBytes, declared: "image/jpeg", detected: "image/jpeg", ext: "jpg" },
    { label: "PNG", bytes: pngBytes, declared: "image/png", detected: "image/png", ext: "png" },
    { label: "WebP", bytes: webpBytes, declared: "image/webp", detected: "image/webp", ext: "webp" },
    { label: "HEIC", bytes: heicBytes, declared: "image/heic", detected: "image/heic", ext: "heic" },
    { label: "GIF", bytes: gifBytes, declared: "image/gif", detected: "image/gif", ext: "gif" },
  ];

  for (const tc of validFormats) {
    it(`accepts a valid ${tc.label} upload and stores it with the detected content type`, async () => {
      const partner = await createPartner(`ok-${tc.label.toLowerCase()}`);
      const token = await loginAs(partner.email, partner.password);
      const objectPath = fakeObjectPath();
      objectBytesByPath.set(objectPath, tc.bytes());
      const filename = `proof.${tc.ext}`;

      const res = await request(app)
        .post("/api/users/me/verification-documents")
        .set("Authorization", `Bearer ${token}`)
        .send({ objectPath, filename, contentType: tc.declared });

      expect(res.status).toBe(200);
      expect(res.body.verificationDocuments).toHaveLength(1);
      expect(res.body.verificationDocuments[0]).toMatchObject({
        url: objectPath,
        filename,
        contentType: tc.detected,
      });
      // The object must NOT have been deleted from storage on success.
      expect(deletedPaths).not.toContain(objectPath);

      // Persisted with the detected content type.
      const [row] = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, partner.id));
      const stored = JSON.parse(row!.verificationDocuments || "[]") as Array<{
        url: string;
        contentType: string;
      }>;
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({
        url: objectPath,
        contentType: tc.detected,
      });
    });
  }

  it("rejects an upload whose bytes do not match any allowed file type and deletes it from storage", async () => {
    const partner = await createPartner("garbage");
    const token = await loginAs(partner.email, partner.password);
    const objectPath = fakeObjectPath();
    objectBytesByPath.set(objectPath, garbageBytes());

    const res = await request(app)
      .post("/api/users/me/verification-documents")
      .set("Authorization", `Bearer ${token}`)
      .send({
        objectPath,
        filename: "fake.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "BadRequest" });
    expect(res.body.message).toMatch(/does not appear to be a PDF or image/i);

    // The unreadable / non-allowed upload must be removed from storage.
    expect(deletedPaths).toContain(objectPath);

    // Nothing was persisted on the partner record.
    const [row] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, partner.id));
    expect(JSON.parse(row!.verificationDocuments || "[]")).toEqual([]);
  });

  it("rejects an upload whose detected type does not match the declared contentType and deletes it", async () => {
    const partner = await createPartner("mismatch");
    const token = await loginAs(partner.email, partner.password);
    const objectPath = fakeObjectPath();
    // Bytes are a real PNG, but the caller claims it is a PDF.
    objectBytesByPath.set(objectPath, pngBytes());

    const res = await request(app)
      .post("/api/users/me/verification-documents")
      .set("Authorization", `Bearer ${token}`)
      .send({
        objectPath,
        filename: "fake.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "BadRequest" });
    expect(res.body.message).toMatch(/do not match the declared file type/i);
    expect(deletedPaths).toContain(objectPath);

    const [row] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, partner.id));
    expect(JSON.parse(row!.verificationDocuments || "[]")).toEqual([]);
  });

  it("rejects an upload when the stored object cannot be read and deletes it from storage", async () => {
    const partner = await createPartner("unreadable");
    const token = await loginAs(partner.email, partner.password);
    const objectPath = fakeObjectPath();
    // Intentionally do NOT register fixture bytes — the spy throws,
    // exercising the "could not read the uploaded file" branch.

    const res = await request(app)
      .post("/api/users/me/verification-documents")
      .set("Authorization", `Bearer ${token}`)
      .send({
        objectPath,
        filename: "missing.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "BadRequest" });
    expect(res.body.message).toMatch(/could not read the uploaded file/i);
    expect(deletedPaths).toContain(objectPath);

    const [row] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, partner.id));
    expect(JSON.parse(row!.verificationDocuments || "[]")).toEqual([]);
  });
});
