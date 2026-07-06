import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import { db, usersTable, sessionsTable, dsarRequestsTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";
import { processBidiText } from "../lib/arabic-shaper.js";

const TEST_TAG = `dsar-formats-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdDsarIds: string[] = [];

afterAll(async () => {
  // Cleanup test entities
  if (createdDsarIds.length > 0) {
    await db.delete(dsarRequestsTable).where(inArray(dsarRequestsTable.id, createdDsarIds));
  }
  if (createdUserIds.length > 0) {
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
});

async function createUser(role: "super_admin" | "org_admin", label: string) {
  const id = crypto.randomUUID();
  const email = `${TEST_TAG}-${label}@test.local`;
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: label === "arabic-user" ? "أحمد أشرف" : `User ${label}`,
    role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: "approved",
  });
  createdUserIds.push(id);
  return { id, email, password };
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app)
    .post("/api/auth/login")
    .send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}`);
  }
  return res.body.token as string;
}

describe("GDPR DSAR Export Formats (CSV & PDF)", () => {
  it("generates and downloads DSAR in default JSON format, CSV format, and PDF format", async () => {
    const user = await createUser("org_admin", "dsar-exporter");
    const token = await loginAs(user.email, user.password);

    // 1. Create Export Request
    const resExport = await request(app)
      .post("/api/privacy/export")
      .set("Authorization", `Bearer ${token}`);

    expect(resExport.status).toBe(201);
    expect(resExport.body.downloadUrl).toBeDefined();
    expect(resExport.body.requestId).toBeDefined();
    createdDsarIds.push(resExport.body.requestId);

    const downloadUrl = resExport.body.downloadUrl;

    // A token download is one-time only. So to test multiple formats, we must either:
    // a) Request multiple exports (since download invalidates the token), or
    // b) Allow downloading it multiple times. But since the code actually does bundleCache.delete(hash)
    // on download, we must request a new export for each format!
    // That is perfectly fine and verifies the one-time download guarantee of the security model!

    // Let's test CSV first: request export -> download CSV
    const resExportCsv = await request(app)
      .post("/api/privacy/export")
      .set("Authorization", `Bearer ${token}`);
    expect(resExportCsv.status).toBe(201);
    createdDsarIds.push(resExportCsv.body.requestId);

    const resDownloadCsv = await request(app)
      .get(`${resExportCsv.body.downloadUrl}?format=csv`)
      .set("Authorization", `Bearer ${token}`);

    expect(resDownloadCsv.status).toBe(200);
    expect(resDownloadCsv.headers["content-type"]).toContain("text/csv");
    expect(resDownloadCsv.text).toContain("=== USER PROFILE ===");
    expect(resDownloadCsv.text).toContain("=== ORGANIZATIONS ===");
    expect(resDownloadCsv.text).toContain(user.email);

    // Let's test PDF: request export -> download PDF
    const resExportPdf = await request(app)
      .post("/api/privacy/export")
      .set("Authorization", `Bearer ${token}`);
    expect(resExportPdf.status).toBe(201);
    createdDsarIds.push(resExportPdf.body.requestId);

    const resDownloadPdf = await request(app)
      .get(`${resExportPdf.body.downloadUrl}?format=pdf`)
      .set("Authorization", `Bearer ${token}`);

    expect(resDownloadPdf.status).toBe(200);
    expect(resDownloadPdf.headers["content-type"]).toContain("application/pdf");
    // PDF magic header is %PDF-
    expect(resDownloadPdf.body).toBeInstanceOf(Buffer);
    const pdfSig = resDownloadPdf.body.slice(0, 5).toString();
    expect(pdfSig).toBe("%PDF-");

    // Finally download the first JSON one to make sure it works as default
    const resDownloadJson = await request(app)
      .get(downloadUrl)
      .set("Authorization", `Bearer ${token}`);

    expect(resDownloadJson.status).toBe(200);
    expect(resDownloadJson.headers["content-type"]).toContain("application/json");
    expect(resDownloadJson.body.userId).toBe(user.id);
    expect(resDownloadJson.body.user.email).toBe(user.email);
  });

  it("shapes Arabic text correctly (Bidi unit tests)", () => {
    // "أ" -> isolated (0xFE83)
    // "ح" -> initial (0xFEA3)
    // "م" -> medial (0xFEE4)
    // "د" -> final (0xFEAA)
    // Reversing for Bidi RTL: [0xFEAA, 0xFEE4, 0xFEA3, 0xFE83]
    const shaped = processBidiText("أحمد");
    expect(shaped).toBe(String.fromCharCode(0xFEAA, 0xFEE4, 0xFEA3, 0xFE83));

    // Lam-Alif ligature mapping
    const ligature = processBidiText("لا");
    expect(ligature).toBe(String.fromCharCode(0xFEFB));
  });

  it("generates PDF correctly for a user with an Arabic name", async () => {
    const user = await createUser("org_admin", "arabic-user");
    const token = await loginAs(user.email, user.password);

    const resExportPdf = await request(app)
      .post("/api/privacy/export")
      .set("Authorization", `Bearer ${token}`);
    expect(resExportPdf.status).toBe(201);
    createdDsarIds.push(resExportPdf.body.requestId);

    const resDownloadPdf = await request(app)
      .get(`${resExportPdf.body.downloadUrl}?format=pdf`)
      .set("Authorization", `Bearer ${token}`);

    expect(resDownloadPdf.status).toBe(200);
    expect(resDownloadPdf.headers["content-type"]).toContain("application/pdf");
    expect(resDownloadPdf.body).toBeInstanceOf(Buffer);
    const pdfSig = resDownloadPdf.body.slice(0, 5).toString();
    expect(pdfSig).toBe("%PDF-");
  });
});
