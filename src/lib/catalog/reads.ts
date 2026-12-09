import "server-only";
import { cache } from "react";
import { classifyApiError } from "@kira-joo/frontend-toolkit-core/server";
import { storefrontApi } from "../api/storefront-client";
import { StorefrontEndpoints as E, type ProductListQuery } from "../api/storefront.endpoints";
import { CacheTag } from "../cache/cache-tag";
import { CATALOG_LIVE_SECONDS, CONTENT_SAFETY_NET_SECONDS, SCHEDULED_CONTENT_SECONDS } from "../cache/cache-policy";
import { productTag } from "../cache/product-tag";

/*
 * Every catalog read, with the tags the backend actually publishes for it.
 * ISR + tags for content and price; NOTHING transactional is read here —
 * stock, cart, quote and orders are `no-store` and go through /api/session
 * (MDS §5). A product's purchasability in the cached matrix is provisional:
 * the product page refreshes it live, and add-to-cart re-validates on the
 * server regardless.
 *
 * `cache()` dedupes within one render (layout + page + metadata share a call).
 */
/**
 * 404 → `null`; anything else rethrows. Not the toolkit's `nullableOnNotFound`:
 * that recognises only its `AppError` (`__isAppError` + category), while
 * `createApiClient` throws the normalised `ApiError` shape — so it rethrew every
 * 404 (measured 2026-10-20: an unpublished legal page failed `next build`, and an
 * unknown product slug rendered the error page instead of not-found). This uses
 * the toolkit's own `classifyApiError`, which reads both shapes. Package fix
 * proposed in the Phase 6 report; replace this with the toolkit helper once released.
 */
async function nullableOnNotFound<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (classifyApiError(error) === "notFound") return null;
    throw error;
  }
}

/**
 * `revalidate` is mandatory: every read picks its class from cache/cache-policy.ts
 * (live catalog 120 s / scheduled content 300 s / safety-net 3600 s) instead of inheriting one.
 */
function tagged(tags: string[], revalidate: number) {
  return { transport: { next: { tags, revalidate } } };
}

export const getStoreProfile = cache(() => nullableOnNotFound(() => storefrontApi().request(E.storeProfile, tagged([CacheTag.STORE_PROFILE], CONTENT_SAFETY_NET_SECONDS))));
/** The theme-save route publishes STORE_PROFILE — there is no THEME tag on the wire. */
export const getTheme = cache(() => nullableOnNotFound(() => storefrontApi().request(E.theme, tagged([CacheTag.STORE_PROFILE], CONTENT_SAFETY_NET_SECONDS))));

export const getContent = cache(() =>
  storefrontApi().request(E.content, tagged([CacheTag.CONTENT, CacheTag.CATEGORIES, CacheTag.COLLECTIONS, CacheTag.PAGES, CacheTag.STORE_PROFILE], SCHEDULED_CONTENT_SECONDS))
);

export const getCategories = cache(() => storefrontApi().request(E.categories, tagged([CacheTag.CATEGORIES], CONTENT_SAFETY_NET_SECONDS)));
export const getCollections = cache(() => storefrontApi().request(E.collections, tagged([CacheTag.COLLECTIONS], CONTENT_SAFETY_NET_SECONDS)));
export const getBrands = cache(() => storefrontApi().request(E.brands, tagged([CacheTag.BRANDS], CONTENT_SAFETY_NET_SECONDS)));

export const listProducts = cache((query: ProductListQuery) => storefrontApi().request(E.products, { query, ...tagged([CacheTag.PRODUCTS, CacheTag.CATEGORIES, CacheTag.COLLECTIONS], CATALOG_LIVE_SECONDS) }));

/**
 * The product page's "related" rail: the same endpoint and query shape as a category listing, but tagged
 * PRODUCT_DETAILS only — NOT PRODUCTS — so editing ONE product (which publishes PRODUCTS + that product's tag) does not
 * regenerate every product page, only the lists. The cost is that a rail can show a sibling's old name or price until the next
 * catalog-wide change or the live window (120 s) passes.
 *
 * Its URL must stay distinct from every `listProducts` call elsewhere (home rails use limit 10, listings 24): the
 * Data Cache keys on URL, and two reads sharing one key would also share one tag set.
 */
export const RELATED_PRODUCTS_LIMIT = 8;
export const listRelatedProducts = cache((categoryId: string) =>
  storefrontApi().request(E.products, { query: { categoryId, limit: RELATED_PRODUCTS_LIMIT }, ...tagged([CacheTag.PRODUCT_DETAILS], CATALOG_LIVE_SECONDS) })
);

/**
 * Every published product's slug and update time — a single lean read for the sitemap, `generateStaticParams`, and the product
 * page's unknown-slug short-circuit. Rejects on failure; callers wrap it in `orNull` (D-15) so an unreachable backend means
 * "no list", never a failed build.
 */
export const listProductSlugs = cache(async () => (await storefrontApi().request(E.productSlugs, tagged([CacheTag.PRODUCTS], CONTENT_SAFETY_NET_SECONDS))).data);

export const getProductDetail = cache((slug: string) => nullableOnNotFound(() => storefrontApi().request(E.productDetail, { params: { slug }, ...tagged([CacheTag.PRODUCT_DETAILS, productTag(slug)], CATALOG_LIVE_SECONDS) })));
export const getFacets = cache((scope: { categoryId?: string; collectionId?: string; search?: string } = {}) =>
  storefrontApi().request(E.facets, { query: Object.fromEntries(Object.entries(scope).filter(([, value]) => value)), ...tagged([CacheTag.PRODUCTS, CacheTag.CATEGORIES], CATALOG_LIVE_SECONDS) })
);
export const getSizeGuide = cache((id: string) => nullableOnNotFound(() => storefrontApi().request(E.sizeGuide, { params: { id }, ...tagged([CacheTag.SIZE_GUIDES], CONTENT_SAFETY_NET_SECONDS) })));
/** Review moderation recomputes the product's rating rollup, so reviews carry the same tags as the product page that shows them — hence the slug. */
export const getReviews = cache((productId: string, slug: string, page = 1) => storefrontApi().request(E.reviews, { params: { productId }, query: { page, limit: 10 }, ...tagged([CacheTag.PRODUCT_DETAILS, productTag(slug)], CONTENT_SAFETY_NET_SECONDS) }));
export const getPage = cache((slug: string) => nullableOnNotFound(() => storefrontApi().request(E.page, { params: { slug }, ...tagged([CacheTag.PAGES], CONTENT_SAFETY_NET_SECONDS) })));

/** Automatic promotions only — a coded one is never listed by the backend. `PROMOTIONS` is what the admin routes publish. */
export const getActivePromotions = cache(() => storefrontApi().request(E.activePromotions, tagged([CacheTag.PROMOTIONS], CATALOG_LIVE_SECONDS)));

export const getFulfilmentSettings = cache(() => nullableOnNotFound(() => storefrontApi().request(E.fulfilmentSettings, tagged([CacheTag.FULFILMENT_SETTINGS], CONTENT_SAFETY_NET_SECONDS))));
export const getPaymentMethods = cache(() => storefrontApi().request(E.paymentMethods, tagged([CacheTag.PAYMENT_SETTINGS], CONTENT_SAFETY_NET_SECONDS)));
export const getDeliveryZones = cache(() => storefrontApi().request(E.deliveryZones, tagged([CacheTag.DELIVERY_ZONES], CONTENT_SAFETY_NET_SECONDS)));
export const getPickupLocations = cache(() => storefrontApi().request(E.pickupLocations, tagged([CacheTag.PICKUP_LOCATIONS], CONTENT_SAFETY_NET_SECONDS)));
export const getOperatingHours = cache(() => storefrontApi().request(E.operatingHours, tagged([CacheTag.OPERATING_HOURS], CONTENT_SAFETY_NET_SECONDS)));

/**
 * D-15 — a catalog read that fails must not fail the build or the page. Used
 * for everything that has a designed absent state; the caller decides what
 * that state is. Logged, because a swallowed failure is indistinguishable from
 * an empty store.
 */
export async function orNull<T>(read: () => Promise<T>, label: string): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    const { statusCode, message } = (error ?? {}) as { statusCode?: number; message?: string };
    console.error(`[catalog] ${label} failed (${statusCode ?? "no response"}: ${message ?? String(error)}) — rendering its absent state.`);
    return null;
  }
}
