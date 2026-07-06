import crypto from "node:crypto";
import { db, orgWebhooksTable, orgWebhookLogsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { generateId } from "./id.js";
import { logger } from "./logger.js";
import { sendPinnedRequest, BlockedUrlError } from "./ssrf-guard.js";

/**
 * Triggers a webhook event for a given organization in a fire-and-forget background process.
 * 
 * @param orgId The database ID of the organization
 * @param event The event topic (e.g., 'case.status_updated')
 * @param payload The raw data payload to deliver
 */
export async function triggerWebhook(orgId: string, event: string, payload: any): Promise<void> {
  // Fire-and-forget background execution so we never block critical request handlers.
  triggerWebhookAsync(orgId, event, payload).catch((err) => {
    logger.error({ err, orgId, event }, "Failed in background triggerWebhook execution");
  });
}

/**
 * Internal helper to run the async dispatch flow.
 */
async function triggerWebhookAsync(orgId: string, event: string, payload: any): Promise<void> {
  try {
    // 1. Fetch active webhooks for this organization
    const hooks = await db
      .select()
      .from(orgWebhooksTable)
      .where(
        and(
          eq(orgWebhooksTable.organizationId, orgId),
          eq(orgWebhooksTable.isActive, true)
        )
      );

    for (const hook of hooks) {
      const eventsList = (hook.events as string[]) || [];
      // Support matching exact event, or wildcard '*'
      if (!eventsList.includes(event) && !eventsList.includes("*")) {
        continue;
      }

      // 2. Prepare payload wrapper
      const timestamp = Date.now().toString();
      const bodyObj = {
        event,
        timestamp,
        data: payload,
      };
      const bodyStr = JSON.stringify(bodyObj);

      // 3. Compute SHA-256 HMAC signature
      const signature = crypto
        .createHmac("sha256", hook.secret)
        .update(`${timestamp}.${bodyStr}`)
        .digest("hex");

      const startTime = Date.now();
      let status = 0;
      // We deliberately never persist the raw response body: it could contain
      // internal-service output (reflected SSRF / cloud-metadata theft) and is
      // readable by the org admin via the logs endpoint. We store only a short,
      // non-sensitive outcome marker plus the HTTP status and timing.
      let outcome = "";

      // 4. Send POST request through the SSRF-safe pinned dispatcher.
      //    sendPinnedRequest resolves the hostname ONCE, validates every
      //    record, and then connects to that exact IP — closing the
      //    DNS-rebinding TOCTOU where a plain `fetch(url)` would re-resolve the
      //    name and could land on a private / cloud-metadata address. The
      //    original hostname is preserved as the Host header + TLS SNI, so
      //    legitimate public webhook receivers behave identically. Redirects are
      //    never followed and the raw response body is read-and-discarded.
      try {
        const response = await sendPinnedRequest(hook.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-RahmaCare-Signature": `t=${timestamp},v1=${signature}`,
          },
          body: bodyStr,
          timeoutMs: 5000, // 5 second timeout limit
        });
        status = response.status;
        const bytes = response.bytes;
        if (status >= 300 && status < 400) {
          // A 3xx Location could point at a blocked internal address; we never
          // chase it. Treat any 3xx as a non-success delivery.
          outcome = "redirect_not_followed";
        } else {
          outcome = `ok status=${status} bytes=${bytes}`;
        }
      } catch (err: any) {
        // Handle blocked targets, timeouts, and network failures. Record a
        // generic marker — never the raw error/response text.
        status = 0;
        outcome = err instanceof BlockedUrlError ? "blocked_url" : "delivery_failed";
        logger.warn(
          { err, webhookId: hook.id, event, blocked: err instanceof BlockedUrlError },
          "Webhook delivery failed or blocked"
        );
      }

      const durationMs = Date.now() - startTime;

      // 5. Log the delivery attempt in database (status + marker only).
      await db.insert(orgWebhookLogsTable).values({
        id: generateId(),
        webhookId: hook.id,
        event,
        payload: bodyObj,
        responseStatus: status,
        responseBody: outcome.slice(0, 100),
        durationMs,
      });
    }
  } catch (err) {
    logger.error({ err, orgId, event }, "Error compiling or dispatching webhook list");
  }
}
