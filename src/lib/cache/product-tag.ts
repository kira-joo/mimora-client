import "server-only";
import { createHash } from "node:crypto";

const PLAIN_SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/;

/**
 * The per-product cache tag — must equal the backend's `productTag` byte for
 * byte (pinned by product-tag.test.ts). A plain slug is used as is; anything
 * else (Arabic, spaces, capitals, too long) is hashed, so the tag is always
 * short and plain: Next ignores a tag over 256 characters.
 */
export function productTag(slug: string): string {
  if (PLAIN_SLUG.test(slug)) return `PRODUCT:${slug}`;
  return `PRODUCT:#${createHash("sha256").update(slug, "utf8").digest("hex").slice(0, 32)}`;
}
