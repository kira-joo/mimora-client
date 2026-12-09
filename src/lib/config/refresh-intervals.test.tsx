import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const request = vi.fn().mockResolvedValue({ lines: [], variants: [] });
vi.mock("@/lib/api/session-client", () => ({ sessionApi: () => ({ request }), catalogApi: () => ({ request }), newIdempotencyKey: () => "key" }));

import { cartKeys, useCart } from "@/lib/cart/use-cart";
import { useAvailability } from "@/lib/catalog/use-availability";
import { AVAILABILITY_STALE_MS, CART_STALE_MS, ORDER_REFRESH_MS, SHIPMENT_TRACKING_REFRESH_MS } from "./refresh-intervals";

const setup = () => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
};

describe("refresh intervals", () => {
  it("pins the documented values", () => {
    expect([ORDER_REFRESH_MS, SHIPMENT_TRACKING_REFRESH_MS, CART_STALE_MS, AVAILABILITY_STALE_MS]).toEqual([180_000, 300_000, 60_000, 60_000]);
  });

  it("the cart is fresh for CART_STALE_MS and refetches on mount by default; the cart and checkout pages ask for 'always'", () => {
    const { client, wrapper } = setup();
    renderHook(() => useCart(), { wrapper });
    expect(client.getQueryCache().find({ queryKey: cartKeys.cart })?.observers[0]?.options).toMatchObject({ staleTime: CART_STALE_MS, refetchOnMount: true });
    renderHook(() => useCart({ refetchOnMount: "always" }), { wrapper });
    expect(client.getQueryCache().find({ queryKey: cartKeys.cart })?.observers.at(-1)?.options.refetchOnMount).toBe("always");
  });

  it("availability is fresh for AVAILABILITY_STALE_MS, never refetches on focus and never polls", () => {
    const { client, wrapper } = setup();
    renderHook(() => useAvailability("pajamas"), { wrapper });
    const options = client.getQueryCache().find({ queryKey: ["availability", "pajamas"] })?.observers[0]?.options;
    expect(options).toMatchObject({ staleTime: AVAILABILITY_STALE_MS, refetchOnWindowFocus: false });
    expect(options?.refetchInterval).toBeUndefined();
  });
});
