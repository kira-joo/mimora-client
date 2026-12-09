import { NextResponse } from "next/server";
import { ShopEndpoints } from "@/lib/api/shop.endpoints";
import { mayHaveCart } from "@/lib/session/cookies";
import { shopRequest, toResponse } from "@/lib/session/shop-request";

export const dynamic = "force-dynamic";

/** The backend's exact answer for a guest with no cart — what a visitor without a cart cookie or session is certain to get. */
const EMPTY_GUEST_CART = { lines: [], giftWrap: false };

/**
 * BFF → backend `/api/shop/cart` (no-store; see lib/session/shop-request.ts).
 *
 * A visitor with no guest-cart cookie and no session (not even an expired one) cannot have a cart, so the answer is
 * known without asking: most storefront visitors are browsers who never added anything, and every page load of theirs
 * would otherwise cost a backend round trip (and a database read) to learn "empty". An expired session is NOT this
 * case — its marker makes `mayHaveCart()` true and the request goes on to the 401 → refresh path.
 */
export async function GET(request: Request) {
  if (!(await mayHaveCart())) return NextResponse.json(EMPTY_GUEST_CART, { status: 200, headers: { "Cache-Control": "no-store" } });
  return toResponse(await shopRequest(request, ShopEndpoints.cart));
}
