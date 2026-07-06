import { describe, it, expect } from "vitest";
import {
  ABANDONED_UPLOAD_CLEANUP_RECONFIRM_THRESHOLD_MS,
  shouldConfirmRerunAbandonedUploadCleanup,
} from "../Settings";

const NOW = new Date("2026-04-27T12:00:00.000Z").getTime();

describe("shouldConfirmRerunAbandonedUploadCleanup", () => {
  it("returns false when there is no previous run", () => {
    expect(shouldConfirmRerunAbandonedUploadCleanup(null, NOW)).toBe(false);
    expect(shouldConfirmRerunAbandonedUploadCleanup(undefined, NOW)).toBe(false);
    expect(shouldConfirmRerunAbandonedUploadCleanup("", NOW)).toBe(false);
  });

  it("returns false when the previous run timestamp is unparseable", () => {
    expect(shouldConfirmRerunAbandonedUploadCleanup("not-a-date", NOW)).toBe(false);
  });

  it("returns true when the previous run is well within the threshold (1 minute ago)", () => {
    const ranAt = new Date(NOW - 60 * 1000).toISOString();
    expect(shouldConfirmRerunAbandonedUploadCleanup(ranAt, NOW)).toBe(true);
  });

  it("returns true when the previous run is just inside the threshold (4m59s ago)", () => {
    const ranAt = new Date(
      NOW - (ABANDONED_UPLOAD_CLEANUP_RECONFIRM_THRESHOLD_MS - 1000),
    ).toISOString();
    expect(shouldConfirmRerunAbandonedUploadCleanup(ranAt, NOW)).toBe(true);
  });

  it("returns false at exactly the threshold boundary", () => {
    const ranAt = new Date(
      NOW - ABANDONED_UPLOAD_CLEANUP_RECONFIRM_THRESHOLD_MS,
    ).toISOString();
    expect(shouldConfirmRerunAbandonedUploadCleanup(ranAt, NOW)).toBe(false);
  });

  it("returns false when the previous run is well outside the threshold (1 hour ago)", () => {
    const ranAt = new Date(NOW - 60 * 60 * 1000).toISOString();
    expect(shouldConfirmRerunAbandonedUploadCleanup(ranAt, NOW)).toBe(false);
  });

  it("returns false when the previous run timestamp is in the future (clock skew)", () => {
    const ranAt = new Date(NOW + 30 * 1000).toISOString();
    expect(shouldConfirmRerunAbandonedUploadCleanup(ranAt, NOW)).toBe(false);
  });

  it("respects a custom threshold override", () => {
    const ranAt = new Date(NOW - 10 * 60 * 1000).toISOString();
    expect(
      shouldConfirmRerunAbandonedUploadCleanup(ranAt, NOW, 15 * 60 * 1000),
    ).toBe(true);
    expect(
      shouldConfirmRerunAbandonedUploadCleanup(ranAt, NOW, 5 * 60 * 1000),
    ).toBe(false);
  });
});
