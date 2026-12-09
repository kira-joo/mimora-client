"use client";

import { useQuery } from "@tanstack/react-query";
import { sessionApi } from "@/lib/api/session-client";
import { SessionEndpoints } from "@/lib/api/session.endpoints";
import { SHIPMENT_TRACKING_REFRESH_MS } from "@/lib/config/refresh-intervals";

/*
 * A shipment's carrier tracking — its own query, apart from the order's, so a carrier outage can never break the order
 * page (the view falls back to the carrier, the number and the link the order already holds). Same access rule as the
 * order: the owner's session, or the guest's token relayed as a header. The backend caches the carrier; this polls
 * gently, and stops once the parcel is delivered.
 */
export function useShipmentTracking(orderNumber: string, token: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["order", orderNumber, "shipment-tracking"] as const,
    queryFn: () => sessionApi().request(SessionEndpoints.orderShipmentTracking, { params: { orderNumber }, headers: token ? { "x-order-access-token": token } : undefined }),
    enabled,
    retry: false,
    staleTime: 60_000,
    refetchInterval: (query) => (query.state.data?.shipment?.tracking?.status === "delivered" ? false : SHIPMENT_TRACKING_REFRESH_MS),
    refetchIntervalInBackground: false,
  });
}
