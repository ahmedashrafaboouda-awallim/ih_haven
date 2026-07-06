import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  casesTable,
  caseNotesTable,
  caseTranslationsTable,
  activityLogsTable,
} from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import { hashPassword } from "../lib/auth.js";

// We mock the underlying AI client BEFORE the route imports it. This keeps
// the test deterministic (no live model calls), lets us assert how many
// times the model was actually invoked, and lets us simulate the
// "unavailable" failure mode without disturbing the real environment.
const generateAiTranslationMock = vi.fn();
vi.mock("../lib/ai-translate.js", async () => {
  const actual = await vi.importActual<typeof import("../lib/ai-translate.js")>(
    "../lib/ai-translate.js",
  );
  return {
    ...actual,
    generateAiTranslation: generateAiTranslationMock,
  };
});

// Import the app AFTER vi.mock is registered.
const { default: app } = await import("../app.js");

const TEST_TAG = `ai-translate-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdCaseIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

async function createUser(role: "org_admin" | "donor_viewer", label: string) {
  const id = crypto.randomUUID();
  const email = makeEmail(label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${label}`,
    role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify({}),
    verificationStatus: "approved",
    partnerType: null,
  });
  createdUserIds.push(id);
  return { id, email, password };
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

async function createCase(description: string): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(casesTable).values({
    id,
    caseId: `${TEST_TAG.slice(0, 8).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`,
    fullName: "Test Beneficiary",
    phone: "+970599000000",
    governorate: "Gaza",
    area: "Test Area",
    familySize: 4,
    childrenCount: 2,
    elderlyCount: 0,
    disabilityCount: 0,
    urgencyLevel: "high",
    needTypes: JSON.stringify(["food"]),
    description,
    contactMethod: "phone",
    hasPregnancy: false,
    hasChronicIllness: false,
    consentGiven: true,
    status: "new",
    priorityScore: 50,
    priorityLevel: "medium",
    priorityReasons: JSON.stringify([]),
  });
  createdCaseIds.push(id);
  return id;
}

let token = "";
let caseRowId = "";
let noteRowId = "";

beforeAll(async () => {
  const oa = await createUser("org_admin", "oa");
  token = await loginAs(oa.email, oa.password);
  caseRowId = await createCase("عائلة بحاجة إلى مياه نظيفة وغذاء بشكل عاجل");

  noteRowId = crypto.randomUUID();
  await db.insert(caseNotesTable).values({
    id: noteRowId,
    caseId: caseRowId,
    content: "تم التواصل مع الأسرة وتم التحقق من الموقع.",
    authorId: createdUserIds[0]!,
    authorName: "Test oa",
  });
});

afterAll(async () => {
  if (createdCaseIds.length) {
    await db
      .delete(caseTranslationsTable)
      .where(inArray(caseTranslationsTable.caseId, createdCaseIds));
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.caseId, createdCaseIds));
    await db
      .delete(caseNotesTable)
      .where(inArray(caseNotesTable.caseId, createdCaseIds));
    await db.delete(casesTable).where(inArray(casesTable.id, createdCaseIds));
  }
  if (createdUserIds.length) {
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
  // Belt and suspenders: clean up any stragglers tagged by this run.
  await db.delete(usersTable).where(like(usersTable.email, `${TEST_TAG}-%`));
});

describe("POST /api/cases/:id/ai-translate", () => {
  it("rejects unauthenticated requests with 401", async () => {
    const res = await request(app)
      .post(`/api/cases/${caseRowId}/ai-translate`)
      .send({ field: "case.description", sourceLang: "ar", targetLang: "en" });
    expect(res.status).toBe(401);
  });

  it("rejects identical source/target languages with 400", async () => {
    const res = await request(app)
      .post(`/api/cases/${caseRowId}/ai-translate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ field: "case.description", sourceLang: "ar", targetLang: "ar" });
    expect(res.status).toBe(400);
    expect(generateAiTranslationMock).not.toHaveBeenCalled();
  });

  it("rejects unknown field identifiers with 400", async () => {
    const res = await request(app)
      .post(`/api/cases/${caseRowId}/ai-translate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ field: "users.password_hash", sourceLang: "ar", targetLang: "en" });
    expect(res.status).toBe(400);
    expect(generateAiTranslationMock).not.toHaveBeenCalled();
  });

  it("returns 404 for a note id that doesn't belong to this case", async () => {
    const res = await request(app)
      .post(`/api/cases/${caseRowId}/ai-translate`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        field: `case.note:${crypto.randomUUID()}`,
        sourceLang: "ar",
        targetLang: "en",
      });
    expect(res.status).toBe(404);
    expect(generateAiTranslationMock).not.toHaveBeenCalled();
  });

  it("translates the description on first call and caches on the second", async () => {
    generateAiTranslationMock.mockReset();
    generateAiTranslationMock.mockResolvedValueOnce({
      translation: {
        translatedText: "A family in urgent need of clean water and food.",
        detectedSourceLang: "ar",
      },
      model: "claude-sonnet-4-6-test",
    });

    const fresh = await request(app)
      .post(`/api/cases/${caseRowId}/ai-translate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ field: "case.description", sourceLang: "ar", targetLang: "en" });
    expect(fresh.status).toBe(200);
    expect(fresh.body.cached).toBe(false);
    expect(fresh.body.translatedText).toMatch(/clean water/i);
    expect(fresh.body.field).toBe("case.description");
    expect(fresh.body.sourceLang).toBe("ar");
    expect(fresh.body.targetLang).toBe("en");
    expect(generateAiTranslationMock).toHaveBeenCalledTimes(1);

    // A fresh call writes one audit log row (the cache miss).
    const logsAfterFresh = await db
      .select()
      .from(activityLogsTable)
      .where(eq(activityLogsTable.caseId, caseRowId));
    const translateLogs = logsAfterFresh.filter(
      (l) => l.action === "ai_translation_generated",
    );
    expect(translateLogs.length).toBe(1);

    const cached = await request(app)
      .post(`/api/cases/${caseRowId}/ai-translate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ field: "case.description", sourceLang: "ar", targetLang: "en" });
    expect(cached.status).toBe(200);
    expect(cached.body.cached).toBe(true);
    expect(cached.body.translatedText).toBe(fresh.body.translatedText);
    // Crucially, the model was NOT called a second time.
    expect(generateAiTranslationMock).toHaveBeenCalledTimes(1);

    // And no NEW audit log was written for the cache hit.
    const logsAfterCached = await db
      .select()
      .from(activityLogsTable)
      .where(eq(activityLogsTable.caseId, caseRowId));
    const translateLogsAfter = logsAfterCached.filter(
      (l) => l.action === "ai_translation_generated",
    );
    expect(translateLogsAfter.length).toBe(1);
  });

  it("misses the cache and re-calls the model after the source field changes", async () => {
    // Update the description so the source-hash flips.
    await db
      .update(casesTable)
      .set({ description: "نص جديد بحاجة إلى ترجمة جديدة." })
      .where(eq(casesTable.id, caseRowId));

    generateAiTranslationMock.mockReset();
    generateAiTranslationMock.mockResolvedValueOnce({
      translation: {
        translatedText: "New text needing a fresh translation.",
        detectedSourceLang: "ar",
      },
      model: "claude-sonnet-4-6-test",
    });

    const res = await request(app)
      .post(`/api/cases/${caseRowId}/ai-translate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ field: "case.description", sourceLang: "ar", targetLang: "en" });
    expect(res.status).toBe(200);
    expect(res.body.cached).toBe(false);
    expect(res.body.translatedText).toMatch(/fresh translation/i);
    expect(generateAiTranslationMock).toHaveBeenCalledTimes(1);

    // The original cached row is preserved (different hash) and a new row
    // exists for the new content.
    const cacheRows = await db
      .select()
      .from(caseTranslationsTable)
      .where(eq(caseTranslationsTable.caseId, caseRowId));
    expect(cacheRows.length).toBeGreaterThanOrEqual(2);
  });

  it("translates a specific note and caches per-note", async () => {
    generateAiTranslationMock.mockReset();
    generateAiTranslationMock.mockResolvedValueOnce({
      translation: {
        translatedText: "Family contacted, location verified.",
        detectedSourceLang: "ar",
      },
      model: "claude-sonnet-4-6-test",
    });

    const res = await request(app)
      .post(`/api/cases/${caseRowId}/ai-translate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ field: `case.note:${noteRowId}`, sourceLang: "ar", targetLang: "en" });
    expect(res.status).toBe(200);
    expect(res.body.cached).toBe(false);
    expect(res.body.field).toBe(`case.note:${noteRowId}`);
    expect(generateAiTranslationMock).toHaveBeenCalledTimes(1);

    // Second call hits cache.
    const cached = await request(app)
      .post(`/api/cases/${caseRowId}/ai-translate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ field: `case.note:${noteRowId}`, sourceLang: "ar", targetLang: "en" });
    expect(cached.status).toBe(200);
    expect(cached.body.cached).toBe(true);
    expect(generateAiTranslationMock).toHaveBeenCalledTimes(1);
  });

  it("returns 503 when the AI integration is unavailable", async () => {
    const { AiTranslateUnavailableError } = await import("../lib/ai-translate.js");
    generateAiTranslationMock.mockReset();
    generateAiTranslationMock.mockRejectedValueOnce(
      new AiTranslateUnavailableError(),
    );

    // Pick a brand-new sourceLang/targetLang combo so we miss the cache.
    const res = await request(app)
      .post(`/api/cases/${caseRowId}/ai-translate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ field: "case.description", sourceLang: "en", targetLang: "ar" });
    expect(res.status).toBe(503);
  });
});
