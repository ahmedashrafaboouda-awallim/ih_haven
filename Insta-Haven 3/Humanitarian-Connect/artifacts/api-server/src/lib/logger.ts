import pino from "pino";

const isProduction = process.env.NODE_ENV === "production";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
    // Postgres (`pg`) errors carry the offending SQL and row values. On a
    // donations insert unique-violation these fields can echo donor email /
    // raw column values straight into the logs, so strip them. Covered for the
    // direct `{ err }` form and the nested `*.err` shapes pino-http emits.
    "err.detail",
    "err.where",
    "err.query",
    "err.parameters",
    "err.internalQuery",
    "*.err.detail",
    "*.err.where",
    "*.err.query",
    "*.err.parameters",
    "*.err.internalQuery",
  ],
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});
