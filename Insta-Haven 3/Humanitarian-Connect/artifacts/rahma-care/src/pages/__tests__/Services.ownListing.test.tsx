import React from "react";
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";

// Stub i18n. The Services page calls `t(...)` for many keys; returning the
// key itself for unknown ones keeps this test focused on ownership marking.
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    isRtl: false,
    t: (k: string) => {
      const dict: Record<string, string> = {
        "listing_card.your_listing": "Your listing",
        "listing_card.your_listing_aria": "Your organization's listing",
      };
      return dict[k] ?? k;
    },
  }),
}));

// Wouter <Link> renders an anchor; mocked so we don't need a Router.
vi.mock("wouter", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRoute: () => [false, null],
}));

// Navbar pulls in theme + i18n + accessibility-center wiring we don't care
// about for this test. Stub it out so the Services page can mount cleanly.
vi.mock("@/components/layout/Navbar", () => ({
  __esModule: true,
  default: () => <nav data-testid="stub-navbar" />,
}));

// useGetMyResponder is the source of truth for "who am I, and what's my
// responder id". The whole point of the Services integration test is to
// prove the page passes that id through to ListingCard's isOwn correctly.
let MOCK_MY_RESPONDER: { id: string } | null = null;
vi.mock("@workspace/api-client-react", () => ({
  useGetMyResponder: () => ({ data: MOCK_MY_RESPONDER, isLoading: false }),
  getGetMyResponderQueryKey: () => ["my-responder"],
}));

import Services from "../Services";

const PUBLIC_RESPONDERS = [
  {
    id: "r-mine",
    name: "My Org",
    type: "ngo",
    coverageAreas: ["Gaza City"],
    supportTypes: ["medical"],
    contactEmail: "me@example.com",
    contactPhone: "+970-1",
  },
  {
    id: "r-other-1",
    name: "Other Org A",
    type: "clinic",
    coverageAreas: ["Rafah"],
    supportTypes: ["food"],
    contactEmail: "a@example.com",
    contactPhone: "+970-2",
  },
  {
    id: "r-other-2",
    name: "Other Org B",
    type: "shelter_provider",
    coverageAreas: ["Khan Yunis"],
    supportTypes: ["shelter"],
    contactEmail: "b@example.com",
    contactPhone: "+970-3",
  },
];

const COVERAGE_PAYLOAD = {
  matrix: {},
  max: 0,
  totalsByType: { all: PUBLIC_RESPONDERS.length },
};

function installFetchMock() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.includes("/api/responders/public/coverage")) {
      return new Response(JSON.stringify(COVERAGE_PAYLOAD), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.includes("/api/responders/public")) {
      return new Response(JSON.stringify(PUBLIC_RESPONDERS), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw new Error(`unexpected fetch in test: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("Services — own-listing highlight", () => {
  beforeEach(() => {
    installFetchMock();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    MOCK_MY_RESPONDER = null;
  });

  it("marks exactly the card whose id matches the current partner's responder", async () => {
    MOCK_MY_RESPONDER = { id: "r-mine" };

    const { container, findByTestId } = render(<Services />);

    // Wait for the public directory fetch to resolve and cards to render.
    await findByTestId("service-card-r-mine");

    const owned = container.querySelectorAll('[data-own-listing="true"]');
    expect(owned.length).toBe(1);
    expect(owned[0].getAttribute("data-testid")).toBe("service-card-r-mine");

    // The "Your listing" badge belongs only to the owned card. Assert via
    // the wider container so we catch a regression where the badge would
    // accidentally render on every card.
    const badges = container.querySelectorAll(
      '[data-testid="listing-card-own-badge"]',
    );
    expect(badges.length).toBe(1);
    const ownedCard = await findByTestId("service-card-r-mine");
    expect(ownedCard.contains(badges[0])).toBe(true);

    // Sanity: the other cards are present and explicitly NOT marked.
    for (const id of ["r-other-1", "r-other-2"]) {
      const other = await findByTestId(`service-card-${id}`);
      expect(other.hasAttribute("data-own-listing")).toBe(false);
    }
  });

  it("marks no card when the viewer has no responder of their own", async () => {
    MOCK_MY_RESPONDER = null;

    const { container, findByTestId } = render(<Services />);

    // Wait for at least one card to render before sampling the DOM.
    await findByTestId("service-card-r-mine");
    await waitFor(() => {
      expect(
        container.querySelectorAll('[data-testid^="service-card-"]').length,
      ).toBe(PUBLIC_RESPONDERS.length);
    });

    expect(container.querySelectorAll('[data-own-listing="true"]').length).toBe(0);
    expect(
      container.querySelectorAll('[data-testid="listing-card-own-badge"]').length,
    ).toBe(0);
  });

  it("marks no card when the viewer's responder id is not in the public directory", async () => {
    MOCK_MY_RESPONDER = { id: "r-not-public" };

    const { container, findByTestId } = render(<Services />);

    await findByTestId("service-card-r-mine");
    await waitFor(() => {
      expect(
        container.querySelectorAll('[data-testid^="service-card-"]').length,
      ).toBe(PUBLIC_RESPONDERS.length);
    });

    // Even though the user has a responder, none of the public cards match
    // its id (e.g. the partner's listing is hidden from the public view),
    // so no card should be highlighted.
    expect(container.querySelectorAll('[data-own-listing="true"]').length).toBe(0);
  });
});
