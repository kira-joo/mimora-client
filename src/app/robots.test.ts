import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/config/site-origin", () => ({ siteOrigin: () => "https://shop.test" }));

import robots from "./robots";

const rules = () => {
  const rule = robots().rules;
  return (Array.isArray(rule) ? rule[0] : rule) as { disallow: string[] };
};

/** Robots patterns: `*` is a wildcard, a trailing `$` anchors; otherwise a prefix match. */
const blocked = (path: string) => rules().disallow.some((pattern) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, (c) => (c === "?" ? "\\?" : `\\${c}`)).replace(/\*/g, ".*")}`).test(path));

beforeEach(() => vi.clearAllMocks());

describe("robots", () => {
  it("keeps filtered, sorted and paginated listing URLs out of the crawl", () => {
    expect(blocked("/ar/products?sort=newest")).toBe(true);
    expect(blocked("/en/products?page=2")).toBe(true);
  });

  it("keeps the unfiltered listings and every product page crawlable", () => {
    expect(blocked("/ar/products")).toBe(false);
    expect(blocked("/en/products")).toBe(false);
    expect(blocked("/ar/products/pajamas")).toBe(false);
    expect(blocked("/en/categories/gifts?page=2")).toBe(false);
  });

  it("still blocks the transactional and API routes", () => {
    for (const path of ["/api/revalidate", "/ar/cart", "/en/checkout", "/ar/account"]) expect(blocked(path)).toBe(true);
  });
});
