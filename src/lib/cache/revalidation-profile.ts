import { CacheTag } from "./cache-tag";

/** What `revalidateTag` takes as its second argument: stale-while-revalidate for a year, or an immediate expiry. */
export type RevalidationProfile = "max" | { expire: 0 };

/**
 * Non-price content: serve the old copy while the fresh one is fetched in the
 * background, so an edit never makes a visitor wait on the backend and a burst of
 * edits cannot stampede it. The first visitor after the edit may still see the old copy.
 */
const STALE_WHILE_REVALIDATE: ReadonlySet<string> = new Set([
  CacheTag.CONTENT,
  CacheTag.PAGES,
  CacheTag.CATEGORIES,
  CacheTag.COLLECTIONS,
  CacheTag.BRANDS,
  CacheTag.SIZE_GUIDES,
  CacheTag.OPERATING_HOURS,
]);

/**
 * How one published tag is invalidated. Everything NOT listed above is price-,
 * stock- or purchase-bearing (products, promotions, payment, delivery, fulfilment,
 * pickup, store profile/currency): there `{ expire: 0 }` is required, because with
 * stale-while-revalidate the first request after a price change would still be
 * served the OLD price. A tag nobody classified therefore defaults to the safe side.
 */
export function revalidationProfileFor(tag: string): RevalidationProfile {
  return STALE_WHILE_REVALIDATE.has(tag) ? "max" : { expire: 0 };
}
