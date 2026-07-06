import { defineConfig } from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";

// Deterministic, cache-independent file ordering. Vitest's DEFAULT sequencer
// sorts files by a persisted duration/stats cache (node_modules/.vite/vitest)
// that is rewritten every run, so the FILE ORDER drifts run-to-run. Most of this
// suite's heavy integration files share the live `drizzle.*` tables and reset
// state with unscoped global deletes in their teardown, so a drifting order
// changes which file's teardown runs before which — surfacing latent cross-file
// pollution as a ROTATING set of flaky failures. Sorting strictly by module path
// pins the order, making the suite deterministic run-to-run (combined with the
// single-worker serial pin below). NOTE: this also gives drizzle-kit/migration
// files a stable position relative to the ledger-mutating files they share rows
// with — the same invariant the (Vitest-4-removed) singleFork pin used to hold.
class AlphabeticalSequencer extends BaseSequencer {
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return [...files].sort((a, b) =>
      a.moduleId === b.moduleId ? 0 : a.moduleId < b.moduleId ? -1 : 1,
    );
  }
}

export default defineConfig({
  test: {
    sequence: {
      sequencer: AlphabeticalSequencer,
      shuffle: false,
    },
    environment: "node",
    include: ["src/**/*.test.ts"],
    testTimeout: 30000,
    hookTimeout: 60000,
    pool: "forks",
    // Serialize ALL test files into a single worker. Most files share the live
    // `drizzle.*` tables (and many do unscoped global `delete from users` and
    // ledger mutations in teardown), so running files concurrently lets them
    // observe each other's half-applied state and race on those global deletes
    // — producing non-deterministic FK violations. This is a REQUIRED invariant
    // for the suite, not a perf knob.
    //
    // Vitest 4 NOTE: the old `poolOptions.forks.singleFork/minForks/maxForks`
    // pin was REMOVED in v4 (it now only warns and is silently ignored, which
    // let files run concurrently again). The supported equivalents are
    // top-level: `fileParallelism: false` (run files one at a time — this alone
    // forces `maxWorkers` to 1) plus an explicit `maxWorkers: 1` so the
    // single-worker intent stays visible and survives a future default change.
    fileParallelism: false,
    maxWorkers: 1,
    // Provision an isolated, throwaway Postgres database before any test
    // file runs and tear it down afterwards. Setting DATABASE_URL inside
    // globalSetup propagates to the worker fork via inherited env vars,
    // and the same value is also surfaced via `inject("testDatabaseUrl")`.
    globalSetup: ["src/__tests__/global-setup.ts"],
    setupFiles: ["src/__tests__/setup.ts"],
  },
  resolve: {
    conditions: ["workspace"],
  },
});
