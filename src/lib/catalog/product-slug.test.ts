import { describe, expect, it } from "vitest";
import { catalogSlug } from "./product-slug";

describe("catalogSlug", () => {
  it("leaves a plain slug alone", () => expect(catalogSlug("pajamas-set")).toBe("pajamas-set"));
  it("decodes a percent-encoded Arabic slug", () => expect(catalogSlug(encodeURIComponent("بيجامة-شتوي"))).toBe("بيجامة-شتوي"));
  it("is idempotent on an already-decoded Arabic slug", () => expect(catalogSlug("بيجامة-شتوي")).toBe("بيجامة-شتوي"));
  it("returns a malformed escape unchanged instead of throwing", () => expect(catalogSlug("100%")).toBe("100%"));
});
