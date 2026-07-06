# Stale-schema deploy alert

## What this alert means

The api-server refused to start during a deploy because the bundled
migration journal does not match the database ledger. The process logged
a fatal error, dispatched this alert, and exited with code `1` so the
deploy is marked as failed.

Three reasons can trigger it:

| Reason (in alert email)                                   | What happened                                                                                                                                |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Applied migration count does not match the bundled journal | The deploy skipped `pnpm --filter @workspace/db migrate`, devDependencies were pruned, or rows were inserted/deleted in `__drizzle_migrations` by hand. The startup probe sees `applied !== expected` and refuses to boot. |
| A migration's hash does not match the bundled SQL file     | A migration file was regenerated in place after it had already been applied, or the ledger was hand-edited. The schema and the bundled SQL no longer agree on what was run. |
| A pending migration failed to apply                        | `runMigrations()` itself threw — typically a SQL syntax error or a constraint violation in a new migration. The atomic runner rolled the file back, so the schema is consistent but incomplete. See `__rahma_migration_failures` for the failing tag and statement. |

## Recovery

1. Pull the failing artifact's deploy logs and look for
   `Database schema verification failed` or `Database migrations failed`.
   The fatal log line includes the underlying error and the expected vs.
   applied counts.
2. Connect to the deploy's database (read-only first) and inspect the
   ledger:
   ```sql
   SELECT id, hash, created_at
   FROM "drizzle"."__drizzle_migrations"
   ORDER BY id;
   ```
   Cross-check against `lib/db/migrations/meta/_journal.json` to identify
   the missing/extra/hand-edited rows.
3. Pick the matching recovery path:
   - **Skipped migrate step** — re-run `pnpm --filter @workspace/db migrate`
     against the production `DATABASE_URL`, then redeploy.
   - **Hand-edited ledger / regenerated migration file** — restore the
     correct hash row from a backup, or roll the schema back to the last
     known-good migration and re-apply forward. Do NOT just patch the
     hash; the underlying SQL has actually drifted.
   - **Migration apply failure** — open the Diagnostics page (admin
     dashboard → Diagnostics → Migration failures) for the captured
     statement snippet and file line. Fix the migration, redeploy.
4. Once the deploy boots cleanly, confirm the alert path closed by
   watching for a new "Server listening" log line.

## Confirming the alert path still works

This alert fires from `artifacts/api-server/src/index.ts` via
`notifyAdminsOfStaleSchemaDeploy` in
`artifacts/api-server/src/lib/notifications.ts`. There are two ways to
verify the dispatch end-to-end:

### Automated test (preferred for CI)

`artifacts/api-server/src/__tests__/stale-schema-alert.test.ts` mocks
the Resend `fetch` and asserts that:

- `notifyAdminsOfStaleSchemaDeploy` resolves opted-in admin recipients
  via `usersTable.notificationPreferences`,
- the email subject names the failing artifact,
- the body includes the expected vs. applied migration counts and a
  link to this runbook,
- admins who set `stale_schema_alert: false` are excluded.

Run it with:

```bash
pnpm --filter @workspace/api-server test stale-schema-alert
```

### Manual smoke test against a staging DB

1. Point a staging api-server at a database that has at least one extra
   row in `drizzle.__drizzle_migrations` (or one fewer).
2. Set `RESEND_API_KEY` and seed a test admin user with
   `notification_preferences = '{"stale_schema_alert": true}'`.
3. Boot the api-server. The startup probe should fail, the fatal log
   should appear, and the test admin should receive the email within
   ~15 seconds (the alert dispatch timeout in `index.ts`).
4. Inspect the email — subject must be
   `Deploy alert: stale database schema on api-server`, the body must
   list the expected vs. applied counts and link back to this runbook.
