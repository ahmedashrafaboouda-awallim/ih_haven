import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import {
  db,
  usersTable,
  sessionsTable,
  activityLogsTable,
  partnerDocumentReviewAcksTable,
  peerDocReviewAckMutesTable,
} from "@workspace/db";
import { eq, inArray, like } from "drizzle-orm";
import app from "../app.js";
import { hashPassword } from "../lib/auth.js";

// Task #80: when an admin acknowledges a partner's doc updates via
// POST /document-updates/:partnerId/ack, every other active admin who
// hasn't opted out of `peer_doc_review_ack` should:
//   1. Receive a live in-app `peer-doc-review-ack` SSE event with the
//      partner id/name + actor info, deep-linkable to the doc-updates
//      tab for that partner.
//   2. Receive an optional email notification (best-effort, non-blocking).
// The actor themselves must NOT receive either signal, and a pure
// reviewer-note edit (no advance of acknowledgedThrough) must NOT
// trigger any peer notification — only a real "reviewed" event does.

const TEST_TAG = `peer-doc-ack-${crypto.randomBytes(4).toString("hex")}`;
const createdUserIds: string[] = [];
const preExistingAdminPrefs = new Map<string, string>();

interface CapturedEmail {
  to: string;
  subject: string;
  text: string;
}
const captured: CapturedEmail[] = [];
let originalFetch: typeof globalThis.fetch | undefined;

function urlOf(input: Parameters<typeof globalThis.fetch>[0]): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return (input as Request).url;
}

function installFetchMock() {
  originalFetch = globalThis.fetch;
  const mockFetch: typeof globalThis.fetch = async (input, init) => {
    const url = urlOf(input);
    if (url.startsWith("https://api.resend.com")) {
      try {
        const body =
          typeof init?.body === "string" ? JSON.parse(init.body as string) : {};
        captured.push({
          to: String(body.to ?? ""),
          subject: String(body.subject ?? ""),
          text: String(body.text ?? ""),
        });
      } catch {
        // ignore
      }
      return new Response(JSON.stringify({ id: "test-msg-id" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (originalFetch) return originalFetch(input, init);
    throw new Error(`Unexpected fetch in test: ${url}`);
  };
  globalThis.fetch = vi.fn(mockFetch) as typeof globalThis.fetch;
}

async function snapshotPreExistingAdmins() {
  const rows = await db
    .select({ id: usersTable.id, prefs: usersTable.notificationPreferences })
    .from(usersTable)
    .where(inArray(usersTable.role, ["super_admin", "org_admin"]));
  preExistingAdminPrefs.clear();
  for (const row of rows) {
    preExistingAdminPrefs.set(row.id, row.prefs);
  }
}

async function silenceOtherAdmins(allowedIds: string[]) {
  const rows = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(inArray(usersTable.role, ["super_admin", "org_admin"]));
  const targets = rows.map((r) => r.id).filter((id) => !allowedIds.includes(id));
  if (targets.length === 0) return;
  await db
    .update(usersTable)
    .set({
      notificationPreferences: JSON.stringify({ peer_doc_review_ack: false }),
      updatedAt: new Date(),
    })
    .where(inArray(usersTable.id, targets));
}

async function restorePreExistingAdmins() {
  for (const [id, prefs] of preExistingAdminPrefs) {
    await db
      .update(usersTable)
      .set({ notificationPreferences: prefs, updatedAt: new Date() })
      .where(eq(usersTable.id, id));
  }
}

function makeEmail(label: string): string {
  return `${TEST_TAG}-${label}-${crypto.randomBytes(3).toString("hex")}@test.local`;
}

interface CreateUserInput {
  role: "super_admin" | "org_admin" | "field_officer" | "applicant";
  label: string;
  partnerType?: string;
  organizationName?: string;
  notificationPreferences?: Record<string, boolean>;
  verificationStatus?: "pending" | "approved" | "rejected";
}

async function createUser(input: CreateUserInput) {
  const id = crypto.randomUUID();
  const email = makeEmail(input.label);
  const password = "Password123!";
  await db.insert(usersTable).values({
    id,
    email,
    name: `Test ${input.label}`,
    role: input.role,
    isActive: true,
    mustChangePassword: false,
    passwordHash: hashPassword(password),
    preferredLanguage: "en",
    notificationPreferences: JSON.stringify(input.notificationPreferences ?? {}),
    verificationStatus: input.verificationStatus ?? "approved",
    partnerType: input.partnerType ?? null,
    organizationName: input.organizationName ?? null,
  });
  createdUserIds.push(id);
  return { id, email, password, name: `Test ${input.label}` };
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${res.text}`);
  }
  return res.body.token as string;
}

async function seedDocAddedEvent(partnerId: string) {
  await db.insert(activityLogsTable).values({
    id: crypto.randomUUID(),
    action: "verification_document_added",
    description: `${TEST_TAG} seed doc-add event`,
    actorId: partnerId,
    actorName: null,
    metadata: JSON.stringify({ filename: `${TEST_TAG}.pdf` }),
  });
}

interface SseEvent {
  event: string;
  data: unknown;
}

async function collectSseEvents(
  url: string,
  predicate: (events: SseEvent[]) => boolean,
  timeoutMs = 4000,
): Promise<{ events: SseEvent[]; status: number }> {
  const controller = new AbortController();
  const events: SseEvent[] = [];

  const res = await fetch(url, {
    headers: { Accept: "text/event-stream" },
    signal: controller.signal,
  });
  if (!res.ok || !res.body) {
    return { events, status: res.status };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !predicate(events)) {
    const remaining = deadline - Date.now();
    const readTimeout = new Promise<{ value?: Uint8Array; done: boolean }>(
      (_, reject) => {
        setTimeout(() => reject(new Error("read-timeout")), remaining).unref?.();
      },
    );
    let chunk: { value?: Uint8Array; done: boolean };
    try {
      chunk = await Promise.race([reader.read(), readTimeout]);
    } catch {
      break;
    }
    if (chunk.done) break;
    if (!chunk.value) continue;
    buffer += decoder.decode(chunk.value, { stream: true });
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      let evName: string | null = null;
      let dataStr = "";
      for (const line of frame.split("\n")) {
        if (!line || line.startsWith(":")) continue;
        if (line.startsWith("event:")) evName = line.slice(6).trim();
        else if (line.startsWith("data:")) {
          dataStr += (dataStr ? "\n" : "") + line.slice(5).trim();
        }
      }
      if (evName) {
        let parsed: unknown = dataStr;
        try {
          parsed = JSON.parse(dataStr);
        } catch {
          // keep raw string
        }
        events.push({ event: evName, data: parsed });
      }
    }
  }

  controller.abort();
  return { events, status: res.status };
}

let server: http.Server;
let baseUrl = "";

beforeAll(async () => {
  installFetchMock();
  await snapshotPreExistingAdmins();
  await new Promise<void>((resolve) => {
    server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  if (originalFetch) globalThis.fetch = originalFetch;
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
  const tagged = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(like(usersTable.email, `${TEST_TAG}-%`));
  const allTestIds = Array.from(
    new Set([...createdUserIds, ...tagged.map((r) => r.id)]),
  );
  if (allTestIds.length > 0) {
    await db
      .delete(partnerDocumentReviewAcksTable)
      .where(inArray(partnerDocumentReviewAcksTable.adminId, allTestIds));
    await db
      .delete(partnerDocumentReviewAcksTable)
      .where(inArray(partnerDocumentReviewAcksTable.partnerId, allTestIds));
    // Per-partner mutes are FK-cascaded on user delete, but we clear
    // them up-front to keep the cascade trace short and to avoid
    // surprising the next test run if a partial cleanup left orphans.
    await db
      .delete(peerDocReviewAckMutesTable)
      .where(inArray(peerDocReviewAckMutesTable.adminId, allTestIds));
    await db
      .delete(peerDocReviewAckMutesTable)
      .where(inArray(peerDocReviewAckMutesTable.partnerId, allTestIds));
    await db
      .delete(activityLogsTable)
      .where(inArray(activityLogsTable.actorId, allTestIds));
    await db.delete(sessionsTable).where(inArray(sessionsTable.userId, allTestIds));
    await db.delete(usersTable).where(inArray(usersTable.id, allTestIds));
  }
  await restorePreExistingAdmins();
});

beforeEach(() => {
  captured.length = 0;
});

describe("peer-doc-review-ack notifications (SSE + email)", () => {
  it("delivers an SSE peer-doc-review-ack to other admins, skips the actor and opt-outs, and sends matching emails", async () => {
    // All three peers are super_admin — the only role with `users:read`,
    // which is what gates both the doc-updates UI and the SSE stream.
    // Sending peer-ack signals to org_admins would be misleading because
    // they can't open the deep-linked tab, so the production code only
    // notifies super_admins.
    const peerEnabled = await createUser({
      role: "super_admin",
      label: "peer-on",
    });
    const peerOptedOut = await createUser({
      role: "super_admin",
      label: "peer-off",
      notificationPreferences: { peer_doc_review_ack: false },
    });
    const actor = await createUser({ role: "super_admin", label: "actor" });
    const partner = await createUser({
      role: "field_officer",
      label: "partner",
      partnerType: "shelter_provider",
      organizationName: `${TEST_TAG} Org`,
      verificationStatus: "approved",
    });
    await silenceOtherAdmins([peerEnabled.id, peerOptedOut.id, actor.id]);
    await seedDocAddedEvent(partner.id);

    const tokenPeerEnabled = await loginAs(peerEnabled.email, peerEnabled.password);
    const tokenPeerOptedOut = await loginAs(
      peerOptedOut.email,
      peerOptedOut.password,
    );
    const tokenActor = await loginAs(actor.email, actor.password);

    // Three concurrent SSE subscribers: enabled peer, opted-out peer, actor.
    // Only the enabled peer should see the peer-doc-review-ack event.
    const subEnabled = collectSseEvents(
      `${baseUrl}/api/users/registration-stream?token=${encodeURIComponent(tokenPeerEnabled)}`,
      (events) => events.some((e) => e.event === "peer-doc-review-ack"),
      4000,
    );
    const subOptedOut = collectSseEvents(
      `${baseUrl}/api/users/registration-stream?token=${encodeURIComponent(tokenPeerOptedOut)}`,
      // The opted-out peer should never see the event; just wait the full
      // timeout collecting whatever arrives (mostly the `ready` frame).
      () => false,
      2500,
    );
    const subActor = collectSseEvents(
      `${baseUrl}/api/users/registration-stream?token=${encodeURIComponent(tokenActor)}`,
      () => false,
      2500,
    );

    // Give the server a moment to register all three subscribers before
    // the actor issues the ack request.
    await new Promise((r) => setTimeout(r, 200));

    const ackRes = await request(app)
      .post(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenActor}`)
      .send({ reviewerNote: "Reviewed by peer-ack test" });
    expect(ackRes.status).toBe(200);

    const [
      { events: enabledEvents, status: enabledStatus },
      { events: optedOutEvents, status: optedOutStatus },
      { events: actorEvents, status: actorStatus },
    ] = await Promise.all([subEnabled, subOptedOut, subActor]);

    // All three subscriptions must have been accepted (200 OK). A 401/403
    // here would silently satisfy the "no event delivered" assertions for
    // the opt-out and actor subscribers, so we assert the auth surface
    // explicitly to keep that test honest.
    expect(enabledStatus).toBe(200);
    expect(optedOutStatus).toBe(200);
    expect(actorStatus).toBe(200);

    const peerEvent = enabledEvents.find((e) => e.event === "peer-doc-review-ack");
    expect(
      peerEvent,
      `expected peer-doc-review-ack in ${JSON.stringify(enabledEvents)}`,
    ).toBeDefined();
    expect(peerEvent!.data).toMatchObject({
      type: "peer-doc-review-ack",
      partnerId: partner.id,
      partnerName: `${TEST_TAG} Org`,
      actorId: actor.id,
      actorName: actor.name,
    });

    expect(optedOutEvents.find((e) => e.event === "peer-doc-review-ack")).toBeUndefined();
    expect(actorEvents.find((e) => e.event === "peer-doc-review-ack")).toBeUndefined();

    // Email side: best-effort, fired-and-forgotten — give it a moment to flush.
    await new Promise((r) => setTimeout(r, 250));
    const peerAckEmails = captured.filter((e) =>
      e.subject.includes("Teammate reviewed document updates"),
    );
    const recipients = peerAckEmails.map((e) => e.to).sort();
    expect(recipients).toEqual([peerEnabled.email]);
    expect(recipients).not.toContain(actor.email);
    expect(recipients).not.toContain(peerOptedOut.email);

    // Email body should deep-link to the doc-updates tab for this partner.
    expect(peerAckEmails[0].text).toContain(
      `/dashboard/users?tab=doc-updates&partner=${partner.id}`,
    );
  }, 15_000);

  it("does not emit a peer-doc-review-ack on a pure reviewer-note edit (no advance of acknowledgedThrough)", async () => {
    const peer = await createUser({ role: "super_admin", label: "edit-peer" });
    const actor = await createUser({ role: "super_admin", label: "edit-actor" });
    const partner = await createUser({
      role: "field_officer",
      label: "edit-partner",
      partnerType: "shelter_provider",
      organizationName: `${TEST_TAG} Edit Org`,
      verificationStatus: "approved",
    });
    await silenceOtherAdmins([peer.id, actor.id]);
    await seedDocAddedEvent(partner.id);

    const tokenActor = await loginAs(actor.email, actor.password);
    const tokenPeer = await loginAs(peer.email, peer.password);

    // Establish the initial ack — this WILL emit a peer event, which we
    // simply don't subscribe to here. Only the second (note-only edit)
    // call is what the test cares about.
    const initialAck = await request(app)
      .post(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenActor}`)
      .send({ reviewerNote: "first pass" });
    expect(initialAck.status).toBe(200);
    // The peer-ack email path is fire-and-forget (`void notify…`), so
    // the response can return before the email send completes. Give it
    // a moment to drain before clearing the captured buffer; otherwise
    // a late email from the initial ack leaks into the post-edit
    // assertion below and falsely fails the "no email on note edit"
    // contract this test exists to defend.
    await new Promise((r) => setTimeout(r, 300));
    captured.length = 0;

    // Now the peer subscribes, then the actor edits the reviewer note. A
    // pure note edit must not advance the ack and so must not emit any
    // peer event or send any email.
    const sub = collectSseEvents(
      `${baseUrl}/api/users/registration-stream?token=${encodeURIComponent(tokenPeer)}`,
      () => false,
      2500,
    );
    await new Promise((r) => setTimeout(r, 200));

    const editRes = await request(app)
      .patch(`/api/users/document-updates/${partner.id}/ack`)
      .set("Authorization", `Bearer ${tokenActor}`)
      .send({ reviewerNote: "edited note only" });
    expect(editRes.status).toBe(200);

    const { events, status } = await sub;
    expect(status).toBe(200);
    expect(events.find((e) => e.event === "peer-doc-review-ack")).toBeUndefined();

    await new Promise((r) => setTimeout(r, 250));
    const peerAckEmails = captured.filter((e) =>
      e.subject.includes("Teammate reviewed document updates"),
    );
    expect(peerAckEmails).toHaveLength(0);
  }, 15_000);

  // Task #251: per-partner mute. Once an admin POSTs to
  // /auth/me/peer-doc-review-ack-mutes for a specific partner, all
  // future peer-ack events for that partner must be suppressed for
  // that admin in BOTH delivery channels (SSE in-app toast + email),
  // while the global `peer_doc_review_ack` toggle and other partners'
  // events are untouched. DELETE on the same path resumes delivery.
  it(
    "suppresses peer-doc-review-ack on both SSE and email for muted partners only, leaving the global toggle and other partners alone",
    async () => {
      const peer = await createUser({ role: "super_admin", label: "mute-peer" });
      const actor = await createUser({ role: "super_admin", label: "mute-actor" });
      const mutedPartner = await createUser({
        role: "field_officer",
        label: "mute-partner",
        partnerType: "shelter_provider",
        organizationName: `${TEST_TAG} Muted Org`,
        verificationStatus: "approved",
      });
      const otherPartner = await createUser({
        role: "field_officer",
        label: "mute-other-partner",
        partnerType: "shelter_provider",
        organizationName: `${TEST_TAG} Other Org`,
        verificationStatus: "approved",
      });
      await silenceOtherAdmins([peer.id, actor.id]);
      await seedDocAddedEvent(mutedPartner.id);
      await seedDocAddedEvent(otherPartner.id);

      const tokenPeer = await loginAs(peer.email, peer.password);
      const tokenActor = await loginAs(actor.email, actor.password);

      // Mute one partner, leave the other alone. The list endpoint
      // must reflect the new entry and the user's global preference
      // must remain unchanged so we can prove the mute is partner-
      // scoped, not global.
      const muteRes = await request(app)
        .post("/api/auth/me/peer-doc-review-ack-mutes")
        .set("Authorization", `Bearer ${tokenPeer}`)
        .send({ partnerId: mutedPartner.id });
      expect(muteRes.status).toBe(200);
      expect(muteRes.body.mutes.map((m: { partnerId: string }) => m.partnerId)).toEqual([
        mutedPartner.id,
      ]);
      // Idempotency: muting again is a no-op (no duplicate row).
      const muteAgain = await request(app)
        .post("/api/auth/me/peer-doc-review-ack-mutes")
        .set("Authorization", `Bearer ${tokenPeer}`)
        .send({ partnerId: mutedPartner.id });
      expect(muteAgain.status).toBe(200);
      expect(muteAgain.body.mutes).toHaveLength(1);

      // SSE: subscribe AFTER the mute so the subscriber snapshots the
      // muted set. The other-partner ack must still arrive; the
      // muted-partner ack must not.
      const sub = collectSseEvents(
        `${baseUrl}/api/users/registration-stream?token=${encodeURIComponent(tokenPeer)}`,
        (events) =>
          events.some(
            (e) =>
              e.event === "peer-doc-review-ack" &&
              (e.data as { partnerId?: string }).partnerId === otherPartner.id,
          ),
        4000,
      );
      await new Promise((r) => setTimeout(r, 200));

      // Ack the muted partner first (should be silent), then the other
      // partner (should be delivered).
      const ack1 = await request(app)
        .post(`/api/users/document-updates/${mutedPartner.id}/ack`)
        .set("Authorization", `Bearer ${tokenActor}`)
        .send({ reviewerNote: "muted partner ack" });
      expect(ack1.status).toBe(200);
      const ack2 = await request(app)
        .post(`/api/users/document-updates/${otherPartner.id}/ack`)
        .set("Authorization", `Bearer ${tokenActor}`)
        .send({ reviewerNote: "other partner ack" });
      expect(ack2.status).toBe(200);

      const { events, status } = await sub;
      expect(status).toBe(200);
      const peerAckEvents = events.filter((e) => e.event === "peer-doc-review-ack");
      const partnerIds = peerAckEvents.map(
        (e) => (e.data as { partnerId?: string }).partnerId,
      );
      expect(partnerIds).toContain(otherPartner.id);
      expect(partnerIds).not.toContain(mutedPartner.id);

      await new Promise((r) => setTimeout(r, 250));
      const mutedSubject = `Teammate reviewed document updates for ${TEST_TAG} Muted Org`;
      const otherSubject = `Teammate reviewed document updates for ${TEST_TAG} Other Org`;
      const mutedEmails = captured.filter(
        (e) => e.subject === mutedSubject && e.to === peer.email,
      );
      const otherEmails = captured.filter(
        (e) => e.subject === otherSubject && e.to === peer.email,
      );
      expect(
        mutedEmails,
        "muted partner must NOT trigger an email to the muting peer",
      ).toHaveLength(0);
      expect(
        otherEmails,
        "non-muted partner must still trigger an email to the same peer",
      ).toHaveLength(1);
      // The email body must include the deep link the admin can use to
      // mute the partner directly from their inbox without disabling
      // the global teammate-review setting.
      expect(otherEmails[0].text).toContain(
        `/dashboard/settings?mutePartner=${otherPartner.id}`,
      );

      // DELETE removes the mute and resumes delivery for that partner.
      const unmute = await request(app)
        .delete(
          `/api/auth/me/peer-doc-review-ack-mutes/${encodeURIComponent(mutedPartner.id)}`,
        )
        .set("Authorization", `Bearer ${tokenPeer}`);
      expect(unmute.status).toBe(200);
      expect(unmute.body.mutes).toHaveLength(0);

      // Drain any in-flight emails from the prior acks before clearing
      // the buffer; the email send is fire-and-forget and can outlive
      // the HTTP response, so a late email leaking into the next phase
      // would falsely fail the resume-delivery email assertion below.
      await new Promise((r) => setTimeout(r, 300));
      captured.length = 0;

      // The ack route only emits a peer-doc-review-ack when
      // `acknowledgedThrough` actually advances. The earlier `ack1`
      // already covered all existing doc-added events for this partner,
      // so without a fresh doc-added event a new ack would be a no-op.
      // Seed one so the post-unmute ack genuinely advances and fires
      // the peer notification we're trying to assert resumes.
      await seedDocAddedEvent(mutedPartner.id);

      const sub2 = collectSseEvents(
        `${baseUrl}/api/users/registration-stream?token=${encodeURIComponent(tokenPeer)}`,
        (events) =>
          events.some(
            (e) =>
              e.event === "peer-doc-review-ack" &&
              (e.data as { partnerId?: string }).partnerId === mutedPartner.id,
          ),
        4000,
      );
      await new Promise((r) => setTimeout(r, 200));
      const ack3 = await request(app)
        .post(`/api/users/document-updates/${mutedPartner.id}/ack`)
        .set("Authorization", `Bearer ${tokenActor}`)
        .send({ reviewerNote: "post-unmute" });
      expect(ack3.status).toBe(200);
      const sub2Result = await sub2;
      expect(sub2Result.status).toBe(200);
      const sub2Ids = sub2Result.events
        .filter((e) => e.event === "peer-doc-review-ack")
        .map((e) => (e.data as { partnerId?: string }).partnerId);
      expect(sub2Ids).toContain(mutedPartner.id);
      await new Promise((r) => setTimeout(r, 250));
      const postUnmuteEmails = captured.filter(
        (e) => e.subject === mutedSubject && e.to === peer.email,
      );
      expect(postUnmuteEmails).toHaveLength(1);
    },
    20_000,
  );
});
