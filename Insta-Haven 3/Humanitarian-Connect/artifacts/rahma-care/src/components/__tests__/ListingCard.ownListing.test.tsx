import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    isRtl: false,
    t: (k: string) => {
      const dict: Record<string, string> = {
        "listing_card.your_listing": "Your listing",
        "listing_card.your_listing_aria": "Your organization's listing",
        "listing_card.untitled": "(no name)",
        "listing_card.phone_hidden": "phone hidden",
        "listing_card.email_hidden": "email hidden",
        "services.coverage": "Coverage",
        "services.support": "Support",
        "services.call": "Call",
        "services.type.ngo": "NGO",
        "gov.gaza_city": "Gaza City",
        "services.support.medical": "Medical",
      };
      return dict[k] ?? k;
    },
  }),
}));

import ListingCard, { type ListingCardData } from "../ListingCard";

const BASE: ListingCardData = {
  id: "r-1",
  name: "Test Org",
  type: "ngo",
  coverageAreas: ["Gaza City"],
  supportTypes: ["medical"],
  contactEmail: "x@example.com",
  contactPhone: "+970-555-1234",
};

describe("ListingCard — own-listing badge", () => {
  afterEach(() => cleanup());

  it("renders the 'Your listing' badge and data-own-listing='true' when isOwn=true", () => {
    const { getByTestId, getByLabelText } = render(
      <ListingCard responder={BASE} testId="card-r-1" isOwn />,
    );

    const card = getByTestId("card-r-1");
    expect(card.getAttribute("data-own-listing")).toBe("true");
    expect(card.getAttribute("aria-label")).toBe("Your organization's listing");

    const badge = getByTestId("listing-card-own-badge");
    expect(badge).toBeTruthy();
    expect(badge.textContent).toContain("Your listing");

    // Sanity: the aria-labelled article is the same node as the testid card,
    // so screen readers and tests both find the same element.
    expect(getByLabelText("Your organization's listing")).toBe(card);
  });

  it("does not render the badge or data-own-listing attribute by default (isOwn omitted)", () => {
    const { getByTestId, queryByTestId } = render(
      <ListingCard responder={BASE} testId="card-r-1" />,
    );

    const card = getByTestId("card-r-1");
    // The attribute is intentionally undefined (not "false") when isOwn is
    // false, so partner-owned cards are the only ones with the marker in
    // the DOM. Asserting absence of the attribute (not its value) catches
    // a regression where the prop-to-attribute mapping flips.
    expect(card.hasAttribute("data-own-listing")).toBe(false);
    expect(card.getAttribute("aria-label")).toBeNull();

    expect(queryByTestId("listing-card-own-badge")).toBeNull();
  });

  it("does not render the badge when isOwn=false is passed explicitly", () => {
    const { getByTestId, queryByTestId } = render(
      <ListingCard responder={BASE} testId="card-r-1" isOwn={false} />,
    );

    const card = getByTestId("card-r-1");
    expect(card.hasAttribute("data-own-listing")).toBe(false);
    expect(queryByTestId("listing-card-own-badge")).toBeNull();
  });
});
