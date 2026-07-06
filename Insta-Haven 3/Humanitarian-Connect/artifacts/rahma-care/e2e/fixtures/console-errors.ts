import {
  test as base,
  expect,
  type ConsoleMessage,
  type Page,
} from "@playwright/test";

// Shared Playwright fixture that fails any test whose page surfaces an
// uncaught JS exception (page.on("pageerror")) or a `console.error` call.
//
// This exists because React render crashes (e.g. "Rendered more hooks than
// during the previous render") tend to be swallowed by the surrounding
// error boundary in production-style builds. Without listeners attached the
// dashboard silently renders an error card and the spec only fails deep
// into its assertions, far from the real cause. By failing fast on browser-
// side errors we surface those crashes in CI immediately, with the original
// stack trace attached to the failing test.
//
// Per-spec opt-outs: tests that legitimately log to `console.error` (e.g. a
// spec that asserts a specific error toast) can either:
//
//   1. Pass `ignoreConsoleErrors: ["substring or regex", /pattern/]` as a
//      `test.use({...})` option to silence specific noise, or
//   2. Read the captured `consoleErrors` array directly via the fixture
//      and assert on it before the auto-teardown check fires.
//
// Conventions for new specs: import `test` and `expect` from this fixture
// instead of `@playwright/test`. The fixture is auto-applied — there is no
// need to reference it in the test signature unless you want to override
// the ignore list or inspect the captured errors.

export type IgnorePattern = string | RegExp;

export interface BrowserConsoleError {
  source: "pageerror" | "console.error";
  text: string;
  url: string;
}

interface ConsoleErrorFixtures {
  ignoreConsoleErrors: IgnorePattern[];
  consoleErrors: BrowserConsoleError[];
  _failOnBrowserConsoleErrors: void;
}

// Patterns the browser emits as `console.error` even though they don't
// correspond to a JS error in the app. We filter these by default so the
// fixture fails on the React/JS error class it's actually trying to catch
// (render crashes, thrown exceptions, error-boundary trips) and not on
// every page that legitimately gets a 4xx from a permission-scoped API.
//
// "Failed to load resource: ..." is auto-emitted by Chromium for any
// non-2xx HTTP response. The app may handle that 4xx perfectly well; the
// console line is browser noise, not a render bug.
const DEFAULT_IGNORE_PATTERNS: IgnorePattern[] = [
  /^Failed to load resource: /,
];

function matchesAny(text: string, patterns: IgnorePattern[]): boolean {
  return patterns.some((pattern) =>
    typeof pattern === "string" ? text.includes(pattern) : pattern.test(text),
  );
}

function formatConsoleMessage(msg: ConsoleMessage): string {
  // ConsoleMessage.text() already concatenates the formatted args for us.
  // Args that are JSHandles (e.g. an Error instance) round-trip through
  // text() as "[object Object]"; that's fine for the failure summary
  // because the test author can re-run with a debug listener if they need
  // the structured object.
  const location = msg.location();
  const where = location.url
    ? ` (${location.url}:${location.lineNumber}:${location.columnNumber})`
    : "";
  return `${msg.text()}${where}`;
}

function attachListeners(
  page: Page,
  errors: BrowserConsoleError[],
  ignore: IgnorePattern[],
) {
  const onConsole = (msg: ConsoleMessage) => {
    if (msg.type() !== "error") return;
    const text = formatConsoleMessage(msg);
    if (matchesAny(text, ignore)) return;
    errors.push({ source: "console.error", text, url: page.url() });
  };

  const onPageError = (err: Error) => {
    const text = `${err.name}: ${err.message}${
      err.stack ? `\n${err.stack}` : ""
    }`;
    if (matchesAny(text, ignore)) return;
    errors.push({ source: "pageerror", text, url: page.url() });
  };

  page.on("console", onConsole);
  page.on("pageerror", onPageError);

  return () => {
    page.off("console", onConsole);
    page.off("pageerror", onPageError);
  };
}

export const test = base.extend<ConsoleErrorFixtures>({
  // Test-overridable ignore list. The defaults filter browser-emitted
  // network noise (see DEFAULT_IGNORE_PATTERNS); per-spec entries are
  // appended via `test.use({ ignoreConsoleErrors: [...] })` when a test
  // legitimately produces specific app-side console noise.
  ignoreConsoleErrors: [[] as IgnorePattern[], { option: true }],

  // Captured errors, exposed so a spec can inspect or assert on them
  // before the auto-teardown step runs. The same array is shared with
  // the auto fixture below.
  consoleErrors: async ({ page, ignoreConsoleErrors }, use) => {
    const errors: BrowserConsoleError[] = [];
    const detach = attachListeners(page, errors, [
      ...DEFAULT_IGNORE_PATTERNS,
      ...ignoreConsoleErrors,
    ]);
    try {
      await use(errors);
    } finally {
      detach();
    }
  },

  // Auto fixture that fails the test if any browser-side errors slipped
  // through during the run. We only raise when the test would otherwise
  // pass — masking an existing failure would make debugging harder.
  _failOnBrowserConsoleErrors: [
    async ({ consoleErrors }, use, testInfo) => {
      await use();

      if (consoleErrors.length === 0) return;

      // Don't mask an existing failure — the test author already has a
      // signal to investigate, and the captured errors will still show
      // up in the trace's network/console tab for context.
      if (testInfo.status && testInfo.status !== testInfo.expectedStatus) {
        return;
      }

      const summary = consoleErrors
        .map(
          (e, i) =>
            `(${i + 1}) [${e.source}] at ${e.url}\n${e.text}`,
        )
        .join("\n\n");

      throw new Error(
        `Browser surfaced ${consoleErrors.length} unexpected ${
          consoleErrors.length === 1 ? "error" : "errors"
        } during the test. ` +
          `If any of these are expected, allow them via ` +
          `\`test.use({ ignoreConsoleErrors: [/pattern/] })\`.\n\n${summary}`,
      );
    },
    { auto: true },
  ],
});

export { expect };
