import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { HealthCheckResponse } from "@workspace/api-zod";
import { logger } from "../lib/logger.js";

const router: IRouter = Router();

// Liveness: is the process up? No external dependencies — must stay cheap so
// orchestrators don't restart a healthy process just because the DB is slow.
router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

// Readiness: should this instance receive traffic? Verify the DB is reachable
// with a bounded `SELECT 1`. We race the query against a timeout so a hung or
// exhausted connection pool can't make the probe itself hang.
const READINESS_DB_TIMEOUT_MS = 1500;

router.get("/readyz", async (_req, res) => {
  let timer: NodeJS.Timeout | undefined;
  try {
    const dbProbe = pool.query("SELECT 1");
    // If the timeout wins the race, the probe may still reject later; swallow
    // that late rejection so it can't surface as an unhandledRejection.
    dbProbe.catch(() => {});
    await Promise.race([
      dbProbe,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error("readiness db check timed out")),
          READINESS_DB_TIMEOUT_MS,
        );
      }),
    ]);
    res.json({ status: "ready" });
  } catch (err) {
    logger.warn({ err }, "readiness_check_failed");
    res.status(503).json({ status: "unavailable" });
  } finally {
    if (timer) clearTimeout(timer);
  }
});

export default router;
