import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { isKnownCacheTag } from "./cache-tag";
import { productTag } from "./product-tag";

/* Vectors shared with mimora-staff — change both sides together. */
describe("productTag", () => {
  it("uses a plain slug as is", () => {
    expect(productTag("pajamas")).toBe("PRODUCT:pajamas");
  });

  it("hashes an Arabic slug", () => {
    expect(productTag("بيجامة-شتوي")).toBe("PRODUCT:#cb2e82db179a18b609ca57b7dfb38db9");
  });

  it("hashes a slug with a space or capital", () => {
    expect(productTag("Gift Box")).toBe("PRODUCT:#add09629e18f77172f56917562543b1f");
  });

  it("hashes a plain slug that is longer than 200 characters, and stays under the 256-char tag limit", () => {
    const tag = productTag("a".repeat(201));
    expect(tag).toMatch(/^PRODUCT:#[0-9a-f]{32}$/);
    expect(tag.length).toBeLessThan(256);
  });

  it("always yields a tag the revalidation receiver accepts", () => {
    for (const slug of ["pajamas", "بيجامة-شتوي", "Gift Box", "a".repeat(201), "-leading"]) expect(isKnownCacheTag(productTag(slug))).toBe(true);
  });
});
