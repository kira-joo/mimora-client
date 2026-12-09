import { describe, expect, it } from "vitest";
import { CacheTag } from "./cache-tag";
import { revalidationProfileFor } from "./revalidation-profile";

describe("revalidationProfileFor", () => {
  it.each(["CONTENT", "PAGES", "CATEGORIES", "COLLECTIONS", "BRANDS", "SIZE_GUIDES", "OPERATING_HOURS"])("%s is stale-while-revalidate", (tag) => {
    expect(revalidationProfileFor(tag)).toBe("max");
  });

  it.each(["PRODUCTS", "PRODUCT_DETAILS", "PRODUCT:pajamas", "PRODUCT:#cb2e82db179a18b609ca57b7dfb38db9", "PROMOTIONS", "PAYMENT_SETTINGS", "DELIVERY_ZONES", "FULFILMENT_SETTINGS", "PICKUP_LOCATIONS", "STORE_PROFILE"])("%s expires at once, so no old price is ever served", (tag) => {
    expect(revalidationProfileFor(tag)).toEqual({ expire: 0 });
  });

  it("classifies every tag in the vocabulary explicitly (this list is the review point when a tag is added)", () => {
    const stale = Object.values(CacheTag).filter((tag) => revalidationProfileFor(tag) === "max").sort();
    expect(stale).toEqual(["BRANDS", "CATEGORIES", "COLLECTIONS", "CONTENT", "OPERATING_HOURS", "PAGES", "SIZE_GUIDES"]);
  });
});
