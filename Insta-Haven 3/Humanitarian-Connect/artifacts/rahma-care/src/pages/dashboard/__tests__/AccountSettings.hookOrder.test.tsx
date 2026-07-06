import React from "react";
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/components/layout/DashboardLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-layout">{children}</div>
  ),
}));

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    t: (k: string) => k,
    isRtl: false,
    language: "en",
    setLanguage: () => {},
  }),
}));

vi.mock("wouter", () => ({
  useLocation: () => ["/dashboard/account", () => {}] as const,
}));

vi.mock("@tanstack/react-query", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-query")>(
      "@tanstack/react-query",
    );
  return {
    ...actual,
    useQueryClient: () => ({
      invalidateQueries: () => {},
      setQueryData: () => {},
    }),
  };
});

const sessionState: {
  data: { name: string; email: string; preferredLanguage: "en" | "ar" } | undefined;
  isLoading: boolean;
} = { data: undefined, isLoading: true };

// All dependent hooks the page calls AFTER `useGetMe` — each one must
// run on every render (loading and resolved). If anyone later moves a
// hook below the `if (isLoading || !me) return ...` early-return, the
// loading→resolved transition will throw "Rendered more hooks than
// during the previous render", which this test catches.
vi.mock("@workspace/api-client-react", () => ({
  useGetMe: () => sessionState,
  useUpdateMe: () => ({ mutate: () => {}, isPending: false }),
  useGetPendingEmailChange: () => ({
    data: undefined,
    isFetched: false,
    isPending: false,
  }),
  useRequestEmailChange: () => ({ mutate: () => {}, isPending: false }),
  useResendEmailChange: () => ({ mutate: () => {}, isPending: false }),
  useCancelEmailChange: () => ({ mutate: () => {}, isPending: false }),
  getGetMeQueryKey: () => ["/me"],
  getGetPendingEmailChangeQueryKey: () => ["/me/email-change"],
}));

import AccountSettings from "../AccountSettings";

// Companion to the DashboardLayout regression test for task #259.
// AccountSettings is a representative dashboard page that gates
// rendering on the resolved session: `if (isLoading || !me) return
// <Loading/>`. All ten of its dependent hooks (useUpdateMe + the four
// email-change mutations + useGetPendingEmailChange + the local
// useStates and the email-sync useEffect) sit ABOVE that early
// return. This test re-renders the page across the loading→resolved
// transition and asserts no hook-order crash.
describe("AccountSettings — hook order across slow useGetMe", () => {
  beforeEach(() => {
    sessionState.data = undefined;
    sessionState.isLoading = true;
  });

  afterEach(() => cleanup());

  it("does not throw when useGetMe resolves after first paint", () => {
    const { rerender } = render(<AccountSettings />);

    sessionState.data = {
      name: "Test Admin",
      email: "admin@example.com",
      preferredLanguage: "en",
    };
    sessionState.isLoading = false;

    expect(() => rerender(<AccountSettings />)).not.toThrow();
  });
});
