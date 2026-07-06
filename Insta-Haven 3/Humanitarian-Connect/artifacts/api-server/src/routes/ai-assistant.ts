import { Router, type IRouter } from "express";
import { z } from "zod";
import crypto from "node:crypto";
import rateLimit from "express-rate-limit";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { db, aiAssistantFeedbackTable } from "@workspace/db";
import {
  isAiAssistantConfigured,
  streamAssistantChat,
  ASSISTANT_MODEL,
} from "../lib/ai-assistant.js";
import { ASSISTANT_MODES, type AssistantMode } from "../lib/ai-grounding.js";

const router: IRouter = Router();

const STAFF_ROLES = [
  "super_admin",
  "org_admin",
  "field_officer",
  "verifier",
  "volunteer_coordinator",
  "auditor",
] as const;

// Dedicated tight limiter for the expensive streaming chat route. POST /chat
// holds an open SSE connection and fans out to an upstream LLM for the full
// turn, so it is far costlier than an ordinary request and warrants its own
// ceiling on top of requireAuth/requireRole. Mirrors the og.ts limiter shape +
// DISABLE_RATE_LIMIT dev/test escape hatch, attached locally so app.ts stays
// untouched. (status/feedback are cheap and intentionally left on the global
// limiters only.)
const aiChatLimiter = rateLimit({
  windowMs: 60_000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999_999 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too Many Requests",
    messageEn: "Too many AI requests. Please wait a moment and try again.",
    messageAr: "طَلَبات ذَكاء اِصطِناعي كَثيرة جِدًّا. اِنتَظِر لَحظة ثُمَّ حاوِل مُجَدَّدًا.",
  },
});

const ASSISTANT_MODE_IDS = ASSISTANT_MODES.map((m) => m.id) as [AssistantMode, ...AssistantMode[]];

const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(8000),
      }),
    )
    .min(1)
    .max(40),
  showThinking: z.boolean().optional(),
  mode: z.enum(ASSISTANT_MODE_IDS).optional(),
});

const FEEDBACK_RATINGS = ["helpful", "not_grounded", "unsafe", "escalate"] as const;

const feedbackRequestSchema = z.object({
  mode: z.enum(ASSISTANT_MODE_IDS),
  rating: z.enum(FEEDBACK_RATINGS),
  promptText: z.string().min(1).max(8000),
  responseText: z.string().min(1).max(20000),
  comment: z.string().max(500).optional().nullable(),
});

router.get("/status", requireAuth, requireRole(...STAFF_ROLES), (_req, res) => {
  res.json({
    configured: isAiAssistantConfigured(),
    model: ASSISTANT_MODEL,
    modes: ASSISTANT_MODES.map((m) => m.id),
  });
});

router.post("/chat", aiChatLimiter, requireAuth, requireRole(...STAFF_ROLES), async (req, res) => {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Bad Request",
      message: "Invalid chat payload",
      issues: parsed.error.issues.slice(0, 5),
    });
    return;
  }

  if (!isAiAssistantConfigured()) {
    res.status(503).json({
      error: "Service Unavailable",
      message: "AI assistant is not configured on this server. Set NVIDIA_API_KEY in secrets.",
      code: "ai_assistant_unconfigured",
    });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const sendEvent = (data: unknown) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const heartbeat = setInterval(() => {
    res.write(": ping\n\n");
  }, 15000);

  let aborted = false;
  const upstreamAbort = new AbortController();
  req.on("close", () => {
    aborted = true;
    upstreamAbort.abort();
    clearInterval(heartbeat);
  });

  const startedAt = Date.now();
  let contentChars = 0;
  let reasoningChars = 0;

  try {
    for await (const event of streamAssistantChat(parsed.data.messages, {
      showThinking: parsed.data.showThinking,
      signal: upstreamAbort.signal,
      mode: parsed.data.mode,
    })) {
      if (aborted) break;
      sendEvent(event);
      if (event.type === "content") contentChars += event.text.length;
      if (event.type === "reasoning") reasoningChars += event.text.length;
      if (event.type === "done" || event.type === "error") break;
    }
  } catch (err) {
    if (!aborted) {
      // Never spread raw err — the upstream SDK may attach request data.
      const safe =
        err instanceof Error
          ? { name: err.name, message: err.message }
          : { message: String(err) };
      logger.error({ err: safe }, "ai-assistant stream failed");
      sendEvent({ type: "error", message: "Stream interrupted." });
    }
  } finally {
    clearInterval(heartbeat);
    if (!aborted) res.end();
    logger.info(
      {
        durationMs: Date.now() - startedAt,
        contentChars,
        reasoningChars,
        msgCount: parsed.data.messages.length,
        mode: parsed.data.mode ?? "general",
      },
      "ai-assistant stream complete",
    );
  }
});

/**
 * POST /ai-assistant/feedback
 *
 * Privacy: stores SHA-256 hashes of prompt+response, NOT the content.
 * The optional `comment` is the only free-text field that hits the DB,
 * capped at 500 chars and labeled in the UI as "do not paste case data".
 */
router.post("/feedback", requireAuth, requireRole(...STAFF_ROLES), async (req, res) => {
  const parsed = feedbackRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Bad Request",
      message: "Invalid feedback payload",
      issues: parsed.error.issues.slice(0, 5),
    });
    return;
  }
  const user = (req as unknown as { user?: { id: string; role: string } }).user;
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { mode, rating, promptText, responseText, comment } = parsed.data;
  const promptHash = crypto.createHash("sha256").update(promptText).digest("hex");
  const responseHash = crypto.createHash("sha256").update(responseText).digest("hex");
  const id = crypto.randomUUID();

  try {
    await db.insert(aiAssistantFeedbackTable).values({
      id,
      userId: user.id,
      userRole: user.role,
      mode,
      rating,
      comment: comment?.trim() || null,
      promptHash,
      responseHash,
      promptChars: promptText.length,
      responseChars: responseText.length,
      model: ASSISTANT_MODEL,
    });
    logger.info(
      { rating, mode, userRole: user.role, promptChars: promptText.length },
      "ai-assistant feedback recorded",
    );
    res.status(201).json({ ok: true, id });
  } catch (err) {
    // Never spread raw err — drizzle/pg errors can include parameter values.
    // We only ever pass hashes + char counts + ids, but defensive redaction
    // guarantees no raw prompt/response text reaches the log stream.
    const safe =
      err instanceof Error
        ? { name: err.name, message: err.message }
        : { message: String(err) };
    logger.error({ err: safe, userId: user.id, mode, rating }, "ai-assistant feedback insert failed");
    res.status(500).json({ error: "Internal Server Error" });
  }
});

export default router;
