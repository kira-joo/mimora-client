/*
 * How often the browser asks this app (and, through it, the backend) for data
 * that changes without the visitor doing anything. Every value here multiplies
 * by concurrent visitors: RAISE THESE WHEN TRAFFIC GROWS. None may be lowered
 * to chase "live" — anything transactional is re-validated on the server at the
 * moment it matters (add to cart, cart update, order placement), so a stale
 * number on screen is never a wrong charge.
 *
 * Pure constants (no `"use client"`, no imports) so server code and tests may read them too.
 */

/** An open order page re-reads the order this often (tracking is polled, not pushed — MDS §14), only while the tab is visible. */
export const ORDER_REFRESH_MS = 180_000;

/** An open order page re-reads the carrier's tracking this often, until delivered. The backend caches the carrier on top of this. */
export const SHIPMENT_TRACKING_REFRESH_MS = 300_000;

/** A cart read stays fresh this long, so every page's header badge does not refetch it on mount. The cart and checkout pages ignore it (they refetch on mount), and every cart mutation replaces the cached cart itself. */
export const CART_STALE_MS = 60_000;

/** A product's live availability stays fresh this long: selector clicks, remounts and a quick return to the product reuse it. Add-to-cart re-validates on the server regardless. There is no polling and no refetch on window focus. */
export const AVAILABILITY_STALE_MS = 60_000;
