import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  respondersTable,
} from "@workspace/db";
import { inArray } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// ---------------------------------------------------------------------------
// Tests for GET /api/responders/coverage-gaps. The endpoint mirrors the
// public /services heatmap axes (5 governorates × 8 support types = 40 cells)
// and returns the lowest-coverage cells first so admins can prioritize
// outreach. We seed a known responder fixture and assert the math + ordering.
// ---------------------------------------------------------------------------

const TEST_TAG = `cov-gaps-test-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const createdResponderIds: string[] = [];

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  role: "super_admin" | "org_admin" | "field_officer" | "applicant" | "auditor";
  email?: string;
  password?: string;
}

async function createUser(input: CreateUserInput) {
  const id = crypto.randomUUID();
  const email = input.email ?? makeEmail(input.role);
  const password = input.password ?? "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${input.role}`,
    role: input.role,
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
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

async function insertResponder(opts: {
  name: string;
  type?: string;
  coverageAreas: string[];
  supportTypes: string[];
  isActive?: boolean;
}) {
  const id = crypto.randomUUID();
  await db.insert(respondersTable).values({
    id,
    name: opts.name,
    type: opts.type ?? "ngo",
    coverageAreas: JSON.stringify(opts.coverageAreas),
    supportTypes: JSON.stringify(opts.supportTypes),
    contactName: "Test Contact",
    contactEmail: makeEmail("resp"),
    contactPhone: "+1234567890",
    isActive: opts.isActive ?? true,
  });
  createdResponderIds.push(id);
  return id;
}

async function clearAllResponders() {
  // Each test owns the matrix shape, so clear everything (the test DB is
  // throwaway per global-setup) before seeding.
  await db.delete(respondersTable);
  createdResponderIds.length = 0;
}

beforeAll(async () => {
  await clearAllResponders();
});

afterAll(async () => {
  if (createdResponderIds.length > 0) {
    await db.delete(respondersTable).where(inArray(respondersTable.id, createdResponderIds));
  }
  if (createdUserIds.length > 0) {
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, createdUserIds));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
  }
});

beforeEach(async () => {
  await clearAllResponders();
});

describe("GET /api/responders/coverage-gaps", () => {
  it("requires authentication", async () => {
    const res = await request(app).get("/api/responders/coverage-gaps");
    expect(res.status).toBe(401);
  });

  it("forbids users without responders:read (e.g. applicant)", async () => {
    const u = await createUser({ role: "applicant" });
    const token = await loginAs(u.email, u.password);
    const res = await request(app)
      .get("/api/responders/coverage-gaps")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it("returns 5x8=40 total cells and all-zero gaps when no responders exist", async () => {
    const u = await createUser({ role: "super_admin" });
    const token = await loginAs(u.email, u.password);
    const res = await request(app)
      .get("/api/responders/coverage-gaps")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.totalCells).toBe(40);
    expect(res.body.zeroCoverageCells).toBe(40);
    expect(res.body.totalActiveResponders).toBe(0);
    expect(Array.isArray(res.body.gaps)).toBe(true);
    expect(res.body.gaps).toHaveLength(5);
    for (const gap of res.body.gaps) {
      expect(gap.count).toBe(0);
      expect(gap.isZero).toBe(true);
      expect(typeof gap.governorate).toBe("string");
      expect(typeof gap.support).toBe("string");
    }
  });

  it("counts only active responders and surfaces zero-coverage cells first", async () => {
    // One active responder covering Rafah × food only — every other cell stays zero.
    await insertResponder({
      name: "Active Provider",
      coverageAreas: ["Rafah"],
      supportTypes: ["food"],
      isActive: true,
    });
    // An inactive responder covering everything must NOT contribute.
    await insertResponder({
      name: "Inactive Provider",
      coverageAreas: ["North Gaza", "Gaza City", "Central Gaza", "Khan Yunis", "Rafah"],
      supportTypes: ["medical", "food", "water", "shelter", "clothing", "psychosocial", "financial", "transport"],
      isActive: false,
    });

    const u = await createUser({ role: "super_admin" });
    const token = await loginAs(u.email, u.password);
    const res = await request(app)
      .get("/api/responders/coverage-gaps?limit=50")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.totalActiveResponders).toBe(1);
    expect(res.body.zeroCoverageCells).toBe(39);
    expect(res.body.gaps).toHaveLength(40);
    // First 39 entries should be the zero cells; the 40th should be Rafah×food (count=1).
    const tail = res.body.gaps[res.body.gaps.length - 1];
    expect(tail).toMatchObject({ governorate: "Rafah", support: "food", count: 1, isZero: false });
    for (let i = 0; i < 39; i += 1) {
      expect(res.body.gaps[i].count).toBe(0);
      expect(res.body.gaps[i].isZero).toBe(true);
    }
  });

  it("orders by ascending count with stable governorate/support tiebreaks", async () => {
    // Build a deliberately uneven matrix:
    //   - Khan Yunis × medical: 2 active providers
    //   - Gaza City × food:     1 active provider
    //   - everything else:      0
    await insertResponder({
      name: "KY Medical 1",
      coverageAreas: ["Khan Yunis"],
      supportTypes: ["medical"],
    });
    await insertResponder({
      name: "KY Medical 2",
      coverageAreas: ["Khan Yunis"],
      supportTypes: ["medical"],
    });
    await insertResponder({
      name: "Gaza City Food",
      coverageAreas: ["Gaza City"],
      supportTypes: ["food"],
    });

    const u = await createUser({ role: "super_admin" });
    const token = await loginAs(u.email, u.password);
    const res = await request(app)
      .get("/api/responders/coverage-gaps?limit=50")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.gaps).toHaveLength(40);
    // Stable tiebreak: zero cells should be sorted by gov asc, then support asc.
    const zeroCells = res.body.gaps.filter((g: any) => g.count === 0);
    expect(zeroCells.length).toBe(38);
    for (let i = 1; i < zeroCells.length; i += 1) {
      const prev = zeroCells[i - 1];
      const cur = zeroCells[i];
      const cmp = prev.governorate < cur.governorate
        ? -1
        : prev.governorate > cur.governorate
          ? 1
          : prev.support.localeCompare(cur.support);
      expect(cmp).toBeLessThanOrEqual(0);
    }
    // Non-zero cells must be at the very end and ordered by ascending count.
    const last = res.body.gaps[res.body.gaps.length - 1];
    const secondLast = res.body.gaps[res.body.gaps.length - 2];
    expect(last).toMatchObject({ governorate: "Khan Yunis", support: "medical", count: 2 });
    expect(secondLast).toMatchObject({ governorate: "Gaza City", support: "food", count: 1 });
  });

  it("respects ?limit and rejects out-of-range values", async () => {
    const u = await createUser({ role: "super_admin" });
    const token = await loginAs(u.email, u.password);
    const ok = await request(app)
      .get("/api/responders/coverage-gaps?limit=3")
      .set("Authorization", `Bearer ${token}`);
    expect(ok.status).toBe(200);
    expect(ok.body.gaps).toHaveLength(3);

    const bad1 = await request(app)
      .get("/api/responders/coverage-gaps?limit=0")
      .set("Authorization", `Bearer ${token}`);
    expect(bad1.status).toBe(400);

    const bad2 = await request(app)
      .get("/api/responders/coverage-gaps?limit=51")
      .set("Authorization", `Bearer ${token}`);
    expect(bad2.status).toBe(400);

    const bad3 = await request(app)
      .get("/api/responders/coverage-gaps?limit=abc")
      .set("Authorization", `Bearer ${token}`);
    expect(bad3.status).toBe(400);

    // Stricter integer parsing: trailing junk and decimals are rejected
    // outright, not silently truncated by parseInt.
    const bad4 = await request(app)
      .get("/api/responders/coverage-gaps?limit=5abc")
      .set("Authorization", `Bearer ${token}`);
    expect(bad4.status).toBe(400);

    const bad5 = await request(app)
      .get("/api/responders/coverage-gaps?limit=1.5")
      .set("Authorization", `Bearer ${token}`);
    expect(bad5.status).toBe(400);

    const bad6 = await request(app)
      .get("/api/responders/coverage-gaps?limit=-3")
      .set("Authorization", `Bearer ${token}`);
    expect(bad6.status).toBe(400);
  });

  it("ignores responder coverage entries that are not in the public allowlist", async () => {
    // Coverage areas / support keys outside the canonical sets should be
    // skipped silently — the public /services heatmap doesn't show them.
    await insertResponder({
      name: "Out-of-allowlist Provider",
      coverageAreas: ["Aleppo", "North Gaza"],
      supportTypes: ["food", "cash" /* not in ALLOWED_SUPPORT */],
    });
    const u = await createUser({ role: "super_admin" });
    const token = await loginAs(u.email, u.password);
    const res = await request(app)
      .get("/api/responders/coverage-gaps?limit=50")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    // Only North Gaza × food should count.
    const nonZero = res.body.gaps.filter((g: any) => g.count > 0);
    expect(nonZero).toHaveLength(1);
    expect(nonZero[0]).toMatchObject({ governorate: "North Gaza", support: "food", count: 1 });
  });
});
