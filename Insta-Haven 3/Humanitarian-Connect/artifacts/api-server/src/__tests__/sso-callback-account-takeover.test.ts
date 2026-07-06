import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import request from "supertest";
import {
  db,
  organizationsTable,
  orgSsoSettingsTable,
  usersTable,
  organizationMembersTable,
} from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import app from "../app.js";

// ---------------------------------------------------------------------------
// Regression coverage for the SSO callback account-takeover (P0). The OIDC
// callback resolves the SSO connection by domainHint, but used to look the user
// up by the userinfo email GLOBALLY — so an org that controls its own IdP could
// return a victim's email at a DIFFERENT domain and be logged in AS the victim.
// The fix requires the userinfo email's domain to match the connection's
// domainHint (and honors an explicit email_verified=false). NODE_ENV=test skips
// the CSRF state check, so we can drive the callback directly; the IdP token +
// userinfo HTTP calls are mocked.
// ---------------------------------------------------------------------------

const TAG = `sso-cb-${crypto.randomBytes(3).toString("hex")}`;
const DOMAIN = `${TAG}.example`;
const orgId = crypto.randomUUID();
const TOKEN_EP = "https://idp.invalid/token";
const USERINFO_EP = "https://idp.invalid/userinfo";

const createdEmails: string[] = [];
let realFetch: typeof globalThis.fetch;
let mockUserinfo: Record<string, unknown> = {};

beforeAll(async () => {
  await db.insert(organizationsTable).values({
    id: orgId,
    slug: TAG,
    nameEn: "SSO Test Org",
    nameAr: "منظمة اختبار",
  });
  await db.insert(orgSsoSettingsTable).values({
    id: crypto.randomUUID(),
    organizationId: orgId,
    domainHint: DOMAIN,
    issuer: "https://idp.invalid",
    clientId: "cid",
    clientSecret: "csecret",
    authorizationEndpoint: "https://idp.invalid/auth",
    tokenEndpoint: TOKEN_EP,
    userinfoEndpoint: USERINFO_EP,
    isActive: true,
  });
  realFetch = globalThis.fetch;
  globalThis.fetch = vi.fn(async (url: unknown) => {
    const u = String(url);
    if (u === TOKEN_EP) {
      return { ok: true, json: async () => ({ access_token: "access-tok" }) } as unknown as Response;
    }
    if (u === USERINFO_EP) {
      return { ok: true, json: async () => mockUserinfo } as unknown as Response;
    }
    return { ok: false, status: 404, text: async () => "unexpected" } as unknown as Response;
  }) as unknown as typeof globalThis.fetch;
});

afterAll(async () => {
  globalThis.fetch = realFetch;
  await db.delete(organizationMembersTable).where(eq(organizationMembersTable.organizationId, orgId));
  if (createdEmails.length) {
    await db.delete(usersTable).where(inArray(usersTable.email, createdEmails));
  }
  await db.delete(orgSsoSettingsTable).where(eq(orgSsoSettingsTable.organizationId, orgId));
  await db.delete(organizationsTable).where(eq(organizationsTable.id, orgId));
});

function callback() {
  return request(app).get(`/api/auth/sso/callback?code=abc&state=csrf:${DOMAIN}`);
}

describe("SSO callback — account-takeover prevention", () => {
  it("rejects a userinfo email outside the connection's domain (P0 takeover blocked)", async () => {
    mockUserinfo = { email: "victim@othercorp.example", email_verified: true, name: "Victim" };
    const res = await callback();
    expect(res.status).toBe(403);
    // No account for the victim's email is created/affected.
    const rows = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, "victim@othercorp.example"));
    expect(rows.length).toBe(0);
  });

  it("rejects an explicitly unverified email even on the right domain", async () => {
    mockUserinfo = { email: `bob@${DOMAIN}`, email_verified: false, name: "Bob" };
    const res = await callback();
    expect(res.status).toBe(403);
  });

  it("logs in a verified, same-domain user", async () => {
    const email = `alice@${DOMAIN}`;
    createdEmails.push(email);
    mockUserinfo = { email, email_verified: true, name: "Alice" };
    const res = await callback();
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain("/auth/sso-success");
  });
});
