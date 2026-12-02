import { ShopEndpoints } from "@/lib/api/shop.endpoints";
import { shopRequest, toResponse } from "@/lib/session/shop-request";

export const dynamic = "force-dynamic";

/**
 * BFF → backend `/api/shop/orders/{orderNumber}/shipment-tracking` (no-store; see lib/session/shop-request.ts). The
 * browser never reaches the carrier or the backend: the backend resolves the carrier's live data itself and applies the
 * order's own access rule — `shopRequest` relays the guest's `x-order-access-token` exactly as for the order.
 */
export async function GET(request: Request, { params }: { params: Promise<{ orderNumber: string }> }) {
  return toResponse(await shopRequest(request, ShopEndpoints.orderShipmentTracking, { params: await params }));
}
