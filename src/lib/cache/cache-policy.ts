/*
 * How long a cached read may be served before the next visitor re-fetches it.
 * Tag invalidation (mimora-staff → POST /api/revalidate) is the primary
 * freshness mechanism; these windows are the safety net under it, and — for
 * the first two classes — the only thing that moves time-driven data.
 *
 * THESE ARE THE KNOBS TO CHANGE WHEN TRAFFIC GROWS: a longer window means
 * fewer backend and database reads per visitor, at the cost of staler
 * stock badges and promotion windows. Segment `revalidate` exports must be
 * literals (Next reads them statically), so each mirrors one of these and
 * cache-policy.test.ts fails if they drift.
 */

/** Anything carrying stock, purchasability or promotion windows: product lists, facets, product detail, related rail, active promotions. Orders and stock adjustments publish no tag, so this window is how a stock badge catches up (purchasability is re-validated server-side by the cart quote and, atomically, at order placement regardless). */
export const CATALOG_LIVE_SECONDS = 120;

/** Content with scheduled changes that happen without any write (announcement start/end times). */
export const SCHEDULED_CONTENT_SECONDS = 300;

/** Content changed only by tagged admin writes (profile, theme, categories, collections, brands, size guide, reviews, pages, fulfilment/payment/zone/pickup/hours settings, the product-slug list): a missed invalidation heals within this window, and a page degraded at build time (D-15) re-renders from real data within it. */
export const CONTENT_SAFETY_NET_SECONDS = 3600;
