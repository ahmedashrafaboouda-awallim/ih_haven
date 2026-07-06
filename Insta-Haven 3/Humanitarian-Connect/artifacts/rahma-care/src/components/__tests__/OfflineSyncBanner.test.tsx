import React from "react";
import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, cleanup, screen, act } from "@testing-library/react";

// Mock the language hook so we can flip RTL on demand.
const langState = { isRtl: false };
vi.mock("@/lib/i18n", () => ({
  useLanguage: () => ({ isRtl: langState.isRtl, t: (k: string) => k }),
}));

// Mock the toast hook the drain logic depends on.
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: () => undefined }),
}));

// Mock the API client so the drain path never hits the network. Each test
// can reconfigure `mutateAsync` to control success/failure.
const mutateAsync = vi.fn(async () => ({ caseId: "RC-TEST" }));
vi.mock("@workspace/api-client-react", () => ({
  useCreateCase: () => ({ mutateAsync }),
}));

import OfflineSyncBanner from "../OfflineSyncBanner";
import { caseSubmissionQueue } from "@/lib/offline-queue";

afterEach(async () => {
  cleanup();
  await caseSubmissionQueue.clear();
  langState.isRtl = false;
  mutateAsync.mockReset();
  mutateAsync.mockImplementation(async () => ({ caseId: "RC-TEST" }));
});

beforeEach(async () => {
  // Default to "online" for each test so the auto-drain on mount is harmless
  // when the queue is empty.
  Object.defineProperty(globalThis.navigator, "onLine", {
    configurable: true,
    get: () => true,
  });
});

describe("<OfflineSyncBanner>", () => {
  it("renders nothing when the queue is empty", async () => {
    const { container } = render(<OfflineSyncBanner />);
    // Allow the mount-time refresh to settle.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(container.firstChild).toBeNull();
  });

  it("shows the offline copy and the count when offline with queued items", async () => {
    Object.defineProperty(globalThis.navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    await caseSubmissionQueue.enqueue(
      {
        fullName: "X",
        phone: "+970-555-0001",
        contactMethod: "phone",
        governorate: "Gaza City",
        area: "Rimal",
        familySize: 3,
        childrenCount: 1,
        elderlyCount: 0,
        disabilityCount: 0,
        hasPregnancy: false,
        hasChronicIllness: false,
        urgencyLevel: "high",
        needTypes: ["food"],
        description: "Need urgent food supplies for family.",
        consentGiven: true,
      },
      "form",
    );

    render(<OfflineSyncBanner />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    const title = await screen.findByTestId("offline-sync-banner-title");
    expect(title.textContent).toMatch(/saved on this device/i);
    expect(title.textContent).toContain("1");
    // Retry button is hidden when offline (no point trying).
    expect(screen.queryByTestId("offline-sync-banner-retry")).toBeNull();
  });

  it("renders Arabic copy with تَشكيل when isRtl=true", async () => {
    langState.isRtl = true;
    Object.defineProperty(globalThis.navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    await caseSubmissionQueue.enqueue(
      {
        fullName: "X",
        phone: "+970-555-0002",
        contactMethod: "phone",
        governorate: "Khan Yunis",
        area: "Khuzaa",
        familySize: 4,
        childrenCount: 2,
        elderlyCount: 0,
        disabilityCount: 0,
        hasPregnancy: false,
        hasChronicIllness: false,
        urgencyLevel: "medium",
        needTypes: ["water"],
        description: "بِحاجة إِلى ماء نَظيف لِلعائِلة.",
        consentGiven: true,
      },
      "form",
    );

    render(<OfflineSyncBanner />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    const title = await screen.findByTestId("offline-sync-banner-title");
    // Must contain the Arabic word "مَحفوظ" (saved) so we know we're not
    // accidentally rendering the English string in RTL mode.
    expect(title.textContent).toContain("مَحفوظ");
    expect(title.textContent).toContain("1");
  });

  it("offers a Retry button when online and the queue has items", async () => {
    // Block auto-drain by making mutateAsync throw — we want the item to
    // still be present after mount so the Retry button renders.
    mutateAsync.mockRejectedValue(new Error("Network request failed"));
    await caseSubmissionQueue.enqueue(
      {
        fullName: "Y",
        phone: "+970-555-0003",
        contactMethod: "phone",
        governorate: "Rafah",
        area: "Tel al-Sultan",
        familySize: 6,
        childrenCount: 3,
        elderlyCount: 1,
        disabilityCount: 0,
        hasPregnancy: false,
        hasChronicIllness: true,
        urgencyLevel: "critical",
        needTypes: ["medical", "food"],
        description: "Critical medical needs for chronic illness patient.",
        consentGiven: true,
      },
      "form",
    );

    render(<OfflineSyncBanner />);
    // Let mount-time auto-drain attempt + fail + markFailed settle.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });

    const retry = await screen.findByTestId("offline-sync-banner-retry");
    expect(retry.textContent).toMatch(/retry/i);
    // The last-error chip should surface the network error message.
    const err = await screen.findByTestId("offline-sync-banner-last-error");
    expect(err.textContent?.toLowerCase()).toContain("network");
  });
});
