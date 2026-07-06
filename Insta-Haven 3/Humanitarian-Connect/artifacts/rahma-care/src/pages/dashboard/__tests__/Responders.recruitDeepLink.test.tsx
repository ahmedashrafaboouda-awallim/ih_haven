import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

// Stub i18n with stable, recognizable labels for the support keys we care
// about (especially the canonical "psychosocial" key which previously had
// no checkbox in the admin form — that gap is the whole point of this test).
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({
    isRtl: false,
    t: (k: string, vars?: Record<string, string | number>) => {
      const dict: Record<string, string> = {
        "responders.title": "Partners",
        "responders.create": "Create",
        "responders.edit": "Edit",
        "responders.save": "Save",
        "responders.cancel": "Cancel",
        "responders.saving": "Saving",
        "responders.creating": "Creating",
        "responders.name": "Name",
        "responders.type": "Type",
        "responders.contact": "Contact",
        "responders.phone": "Phone",
        "responders.coverage": "Coverage",
        "responders.support": "Support",
        "responders.public_visibility": "Public visibility",
        "responders.public_visibility_desc": "desc",
        "responders.show_phone_public": "Show phone",
        "responders.show_email_public": "Show email",
        "responders.active": "Active",
        "responders.empty": "Empty",
        "responders.empty_desc": "Empty desc",
        "responders.recruit_banner.title": "Recruit",
        "responders.recruit_banner.body": "Pre-filled for {support} in {gov}",
        "responders.recruit_banner.body_no_create": "Ask super_admin for {support} in {gov}",
        "responders.recruit_banner.dismiss": "Dismiss",
        "responders.filter_all": "All",
        "responders.filter_active": "Active",
        "responders.filter_inactive": "Inactive",
        "responders.filter_self_inactive": "Self inactive",
        "common.loading": "Loading…",
        "responder.ngo": "NGO",
        "responder.volunteer": "Volunteer",
        "responder.clinic": "Clinic",
        "responder.food_provider": "Food provider",
        "responder.shelter_provider": "Shelter provider",
        "responder.donor": "Donor",
        "responder.other": "Other",
        "gov.gaza_city": "Gaza City",
        "gov.north_gaza": "North Gaza",
        "gov.rafah": "Rafah",
        "gov.khan_yunis": "Khan Yunis",
        "gov.central_gaza": "Central Gaza",
        "services.support.medical": "Medical",
        "services.support.food": "Food",
        "services.support.water": "Water",
        "services.support.shelter": "Shelter",
        "services.support.clothing": "Clothing",
        "services.support.psychosocial": "Psychosocial",
        "services.support.financial": "Financial",
        "services.support.transport": "Transport",
      };
      let val = dict[k] ?? k;
      if (vars) for (const [vk, vv] of Object.entries(vars)) val = val.replace(`{${vk}}`, String(vv));
      return val;
    },
  }),
}));

let MOCK_SEARCH = "";
vi.mock("wouter", () => ({
  useSearch: () => MOCK_SEARCH,
}));

vi.mock("@workspace/api-client-react", () => ({
  useGetMe: () => ({ data: { id: "u1", role: "super_admin" }, isLoading: false }),
  useListResponders: () => ({ data: [], isLoading: false, refetch: () => {} }),
  useCreateResponder: () => ({ mutateAsync: vi.fn(async () => ({})), isPending: false }),
  useUpdateResponder: () => ({ mutateAsync: vi.fn(async () => ({})), isPending: false }),
}));

// DashboardLayout pulls in DB / auth wiring we don't want in this unit test.
vi.mock("@/components/layout/DashboardLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import Responders from "../Responders";

describe("Responders — recruit deep-link prefill", () => {
  afterEach(() => {
    cleanup();
    MOCK_SEARCH = "";
  });

  it("auto-opens the create form with the canonical support type checkbox checked (psychosocial)", () => {
    MOCK_SEARCH = "recruit=1&gov=Gaza City&support=psychosocial";
    const { getByText, getByTestId, container } = render(<Responders />);

    // Recruit banner is visible and references the deep-linked combo.
    const banner = getByTestId("responders-recruit-banner");
    expect(banner.textContent).toContain("Pre-filled for Psychosocial in Gaza City");

    // The create form is auto-opened — the form's heading + Cancel button
    // are only mounted while showForm is true.
    const formHeading = container.querySelector("h2");
    expect(formHeading?.textContent).toBe("Create");
    expect(getByText("Cancel")).toBeTruthy();

    // The "Psychosocial" support checkbox MUST exist as a visible label in
    // the form — this is the regression the unification was meant to fix.
    const supportLabel = Array.from(container.querySelectorAll("label")).find(
      (el) => el.textContent?.trim() === "Psychosocial",
    );
    expect(supportLabel).toBeTruthy();
    const supportCheckbox = supportLabel!.querySelector('button[role="checkbox"]') as HTMLElement | null;
    expect(supportCheckbox).toBeTruthy();
    expect(supportCheckbox!.getAttribute("data-state")).toBe("checked");

    // The "Gaza City" governorate checkbox is also pre-checked.
    const govLabel = Array.from(container.querySelectorAll("label")).find(
      (el) => el.textContent?.trim() === "Gaza City",
    );
    expect(govLabel).toBeTruthy();
    const govCheckbox = govLabel!.querySelector('button[role="checkbox"]') as HTMLElement | null;
    expect(govCheckbox!.getAttribute("data-state")).toBe("checked");
  });

  it("does nothing when query params are absent", () => {
    MOCK_SEARCH = "";
    const { queryByTestId, queryByText } = render(<Responders />);
    expect(queryByTestId("responders-recruit-banner")).toBeNull();
    // The "Create" toggle button (in the page header) should be present, but
    // the inline form shouldn't be auto-opened — there should be no Cancel
    // button on screen at this point.
    expect(queryByText("Cancel")).toBeNull();
  });

  it("dismisses the banner when the dismiss button is clicked", () => {
    MOCK_SEARCH = "recruit=1&gov=Rafah&support=clothing";
    const { getByTestId, queryByTestId } = render(<Responders />);
    expect(getByTestId("responders-recruit-banner")).toBeTruthy();
    fireEvent.click(getByTestId("responders-recruit-banner-dismiss"));
    expect(queryByTestId("responders-recruit-banner")).toBeNull();
  });

  it("ignores unknown support keys in the URL", () => {
    MOCK_SEARCH = "recruit=1&gov=Rafah&support=unicorn";
    const { queryByTestId } = render(<Responders />);
    expect(queryByTestId("responders-recruit-banner")).toBeNull();
  });
});
