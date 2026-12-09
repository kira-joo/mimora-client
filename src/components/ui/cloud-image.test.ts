import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const src = join(__dirname, "..", "..");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/**
 * Every file that renders through next/image (imports it as a value, or calls getImageProps). Merchant photographs are
 * remote and must use `<CloudImage>` (Cloudinary loader); next.config.ts has no `remotePatterns`, so a remote image on
 * the default optimiser would fail at runtime. Adding a file here is a deliberate decision: it must only ever receive
 * STATIC, local images.
 */
const ALLOWED = new Set([
  "components/ui/cloud-image.tsx", // the one wrapper that carries the loader
  "components/chrome/header.tsx", // static wordmark import
  "components/chrome/footer.tsx", // static wordmark import
  "components/home/hero-carousel.tsx", // static banners (Image + getImageProps)
]);

describe("remote images and the optimiser", () => {
  it("only the allow-listed files import next/image or getImageProps", () => {
    const found = sources(src)
      .filter((file) => /from\s+["']next\/image["']/.test(readFileSync(file, "utf8").replace(/import type[^\n]*\n/g, "")) || /getImageProps/.test(readFileSync(file, "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "")))
      .map((file) => relative(src, file))
      .sort();
    expect(found).toEqual([...ALLOWED].sort());
  });

  it("next.config.ts declares no remotePatterns or domains", () => {
    const config = readFileSync(join(src, "..", "next.config.ts"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(config).not.toMatch(/remotePatterns|domains/);
  });
});
