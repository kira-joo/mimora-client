/*
 * The cache-tag vocabulary — the exact strings mimora-staff PUBLISHES
 * from its admin routes' `revalidateTags` (measured from source, 2026-10-13).
 *
 * Duplicated rather than shared, deliberately: packages carry zero domain
 * knowledge (workspace CLAUDE.md), so the backend and this app each own a copy
 * and the contract test pins this one to the literal strings.
 *
 * Besides these, the backend publishes one tag per product (`PRODUCT:<x>`, see `productTag`).
 *
 * NOTE — these are the tags that are actually EMITTED, not the backend's own
 * `CacheTag` const, which also lists THEME, REVIEWS, VARIANTS and FULFILMENT
 * and lacks seven that are emitted. A read tagged THEME would never be
 * invalidated: the theme-save route publishes STORE_PROFILE. Subscribe to what
 * is sent, not to what is declared.
 */
export const CacheTag = {
  STORE_PROFILE: "STORE_PROFILE",
  CONTENT: "CONTENT",
  PAGES: "PAGES",
  CATEGORIES: "CATEGORIES",
  COLLECTIONS: "COLLECTIONS",
  BRANDS: "BRANDS",
  /** Product lists, facets and the product-slug list. */
  PRODUCTS: "PRODUCTS",
  /** Every product page's data (detail, reviews, related rail) — published on catalog-wide changes. */
  PRODUCT_DETAILS: "PRODUCT_DETAILS",
  SIZE_GUIDES: "SIZE_GUIDES",
  PROMOTIONS: "PROMOTIONS",
  FULFILMENT_SETTINGS: "FULFILMENT_SETTINGS",
  DELIVERY_ZONES: "DELIVERY_ZONES",
  PICKUP_LOCATIONS: "PICKUP_LOCATIONS",
  OPERATING_HOURS: "OPERATING_HOURS",
  PAYMENT_SETTINGS: "PAYMENT_SETTINGS",
} as const;

export type CacheTag = (typeof CacheTag)[keyof typeof CacheTag];

const KNOWN = new Set<string>(Object.values(CacheTag));

/** `PRODUCT:<slug>` for a plain slug, `PRODUCT:#<32 hex of sha256>` for any other — the backend's `productTag` (tags are capped at 256 chars and must be plain). */
const PRODUCT_TAG = /^PRODUCT:(#[0-9a-f]{32}|[a-z0-9][a-z0-9-]{0,199})$/;

/** The fixed vocabulary, or one per-product tag. */
export function isKnownCacheTag(tag: string): boolean {
  return KNOWN.has(tag) || PRODUCT_TAG.test(tag);
}
