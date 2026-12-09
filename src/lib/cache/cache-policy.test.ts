import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOG_LIVE_SECONDS, CONTENT_SAFETY_NET_SECONDS, SCHEDULED_CONTENT_SECONDS } from "./cache-policy";

const root = join(__dirname, "..", "..", "app");

/** Next reads a segment's `revalidate` statically, so it cannot import the constant: it is repeated as a literal and pinned here. */
const segments: Array<[string, number, string]> = [
  ["[locale]/page.tsx", CATALOG_LIVE_SECONDS, "CATALOG_LIVE_SECONDS"],
  ["[locale]/products/[slug]/page.tsx", CATALOG_LIVE_SECONDS, "CATALOG_LIVE_SECONDS"],
  ["[locale]/categories/[slug]/page.tsx", CATALOG_LIVE_SECONDS, "CATALOG_LIVE_SECONDS"],
  ["[locale]/collections/[slug]/page.tsx", CATALOG_LIVE_SECONDS, "CATALOG_LIVE_SECONDS"],
  ["[locale]/brands/[slug]/page.tsx", CATALOG_LIVE_SECONDS, "CATALOG_LIVE_SECONDS"],
  ["[locale]/pages/[slug]/page.tsx", SCHEDULED_CONTENT_SECONDS, "SCHEDULED_CONTENT_SECONDS"],
  ["sitemap.ts", CONTENT_SAFETY_NET_SECONDS, "CONTENT_SAFETY_NET_SECONDS"],
];

describe("cache policy", () => {
  it("keeps the three classes ordered live < scheduled < safety net", () => {
    expect(CATALOG_LIVE_SECONDS).toBeLessThan(SCHEDULED_CONTENT_SECONDS);
    expect(SCHEDULED_CONTENT_SECONDS).toBeLessThan(CONTENT_SAFETY_NET_SECONDS);
  });

  it.each(segments)("%s exports a revalidate literal equal to %s", (file, expected, name) => {
    const source = readFileSync(join(root, file), "utf8");
    const match = source.match(/^export const revalidate = (\d+);/m);
    expect(match, `${file} must export a literal revalidate`).not.toBeNull();
    expect(Number(match![1]), `${file} must equal ${name}`).toBe(expected);
  });
});
