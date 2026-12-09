"use client";

import { useQuery } from "@tanstack/react-query";
import { catalogApi } from "@/lib/api/session-client";
import { CatalogEndpoints } from "@/lib/api/session.endpoints";
import type { MatrixVariant } from "@/lib/api/types";
import { AVAILABILITY_STALE_MS } from "@/lib/config/refresh-intervals";

/**
 * The live variant matrix for one product — never served from the Data Cache (MDS §5): the BFF reads the backend's lean
 * availability endpoint `no-store`. `initial` is the page's cached matrix: shown while the live one loads so a selector
 * click never waits, then replaced. Low-stock text is shown only from LIVE data (`isLive`), never from the cache.
 *
 * Fresh for `AVAILABILITY_STALE_MS` in the browser, with no polling and no refetch on window focus: a returning visitor
 * does not re-read it on every tab switch. What it shows is advisory — the cart quote and order placement re-validate
 * purchasability on the server (placement atomically), so a stale "in stock" is refused before payment, never oversold.
 */
export function useAvailability(slug: string, options: { enabled?: boolean; initial?: MatrixVariant[] } = {}) {
  const query = useQuery({
    queryKey: ["availability", slug],
    queryFn: ({ signal }) => catalogApi().request(CatalogEndpoints.availability, { params: { slug }, signal }).then((response) => response.variants),
    enabled: options.enabled ?? true,
    staleTime: AVAILABILITY_STALE_MS,
    refetchOnWindowFocus: false,
    refetchIntervalInBackground: false,
  });
  return { variants: query.data ?? options.initial, isLive: query.data !== undefined, isLoading: query.isLoading, error: query.error };
}
