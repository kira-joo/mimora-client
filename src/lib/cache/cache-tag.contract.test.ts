import { describe, expect, it } from "vitest";
import { CacheTag, isKnownCacheTag } from "./cache-tag";

/*
 * Pinned to the literal strings the backend publishes. If this fails, the two
 * vocabularies drifted — and the symptom of drift is content that never
 * updates, silently. Change both sides together.
 */
describe("cache-tag contract", () => {
  it("matches the tags mimora-staff emits, byte for byte", () => {
    expect(Object.values(CacheTag).sort()).toEqual(
      ["BRANDS", "CATEGORIES", "COLLECTIONS", "CONTENT", "DELIVERY_ZONES", "FULFILMENT_SETTINGS", "OPERATING_HOURS", "PAGES", "PAYMENT_SETTINGS", "PICKUP_LOCATIONS", "PRODUCTS", "PRODUCT_DETAILS", "PROMOTIONS", "SIZE_GUIDES", "STORE_PROFILE"].sort()
    );
  });

  it("refuses tags it does not know", () => {
    expect(isKnownCacheTag("PRODUCTS")).toBe(true);
    expect(isKnownCacheTag("products")).toBe(false);
    expect(isKnownCacheTag("THEME")).toBe(false);
  });

  it("accepts the per-product tag in both of its forms, and nothing that merely resembles it", () => {
    expect(isKnownCacheTag("PRODUCT:pajamas")).toBe(true);
    expect(isKnownCacheTag("PRODUCT:#cb2e82db179a18b609ca57b7dfb38db9")).toBe(true);
    expect(isKnownCacheTag(`PRODUCT:${"a".repeat(200)}`)).toBe(true);
    expect(isKnownCacheTag(`PRODUCT:${"a".repeat(201)}`)).toBe(false);
    expect(isKnownCacheTag("PRODUCT:")).toBe(false);
    expect(isKnownCacheTag("PRODUCT:Gift Box")).toBe(false);
    expect(isKnownCacheTag("PRODUCT:-leading")).toBe(false);
    expect(isKnownCacheTag("PRODUCT:#abc")).toBe(false);
    expect(isKnownCacheTag("PRODUCT:#CB2E82DB179A18B609CA57B7DFB38DB9")).toBe(false);
    expect(isKnownCacheTag("product:pajamas")).toBe(false);
  });
});
