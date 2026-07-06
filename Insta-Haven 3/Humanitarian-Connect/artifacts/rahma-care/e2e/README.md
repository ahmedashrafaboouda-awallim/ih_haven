# rahma-care end-to-end tests

Playwright specs that drive the fully-booted React UI against a live API
and database. Run them with `pnpm --filter @workspace/rahma-care test:e2e`.

## Convention: import `test` and `expect` from the shared fixture

```ts
// DO this
import { test, expect } from "./fixtures/console-errors";

// NOT this
import { test, expect } from "@playwright/test";
```

`fixtures/console-errors.ts` re-exports `test` and `expect` with an
auto-applied fixture that attaches `page.on("pageerror")` and
`page.on("console")` listeners to every test and **fails the test if the
browser surfaces an uncaught JS exception or a `console.error`**.

### Why

A React render crash (e.g. _"Rendered more hooks than during the previous
render"_) is otherwise swallowed by the surrounding error boundary: the
dashboard renders an Arabic error card, the page keeps responding to
clicks, and the spec only fails much later — far from the real cause. The
fixture surfaces those crashes immediately, with the original stack trace
attached to the failing test instead of buried inside a generic timeout.

This was added after a "Rendered more hooks" crash broke every dashboard
page and was only caught because we manually attached the same listeners
to debug an unrelated assertion. New specs pick the convention up
automatically as long as they import from the fixture.

### Default ignores

The fixture filters one class of noise out of the box: Chromium's
auto-emitted `Failed to load resource: ...` lines that fire on every
non-2xx HTTP response. Those don't represent a JS error — the app may
handle the 4xx perfectly well — and a permission-scoped UI would
otherwise fail every test that hits a 403 from a sub-resource. Anything
the app code itself logs to `console.error` (including React render
errors and error-boundary trips) still fails the test.

### Allowing additional console noise

When a spec legitimately produces an app-side `console.error` (for
example, a test that exercises an error toast and asserts the rendered
message), opt out per-spec with `test.use`:

```ts
test.use({
  ignoreConsoleErrors: [
    "Submit failed: validation",
    /AbortError: The user aborted a request\./,
  ],
});
```

Patterns are matched as substrings (string) or regex (RegExp) against
the formatted error text, including the source location for console
messages and the stack trace for page errors.

### Inspecting captured errors from a test

If you need to assert on the captured errors (e.g. _"this flow MUST log
exactly one validation error"_) request the `consoleErrors` fixture
directly and assert before the auto-teardown step runs:

```ts
test("logs a validation error once", async ({ page, consoleErrors }) => {
  // ... drive the UI ...
  expect(
    consoleErrors.filter((e) => e.text.includes("invalid")),
  ).toHaveLength(1);
  // Reset the array so the auto-teardown doesn't re-fail on the same
  // error you just asserted on.
  consoleErrors.length = 0;
});
```
