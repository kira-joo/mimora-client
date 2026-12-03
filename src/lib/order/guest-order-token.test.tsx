import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useGuestOrderToken } from "./guest-order-token";
import { withoutPrivateOrderEvents } from "@/components/chrome/store-analytics";

const token = "example-guest-token-with-valid-length";
afterEach(() => window.history.replaceState(null, "", "/"));

describe("private guest order URLs", () => {
  it("reads the copied fragment without putting the credential in the request URL", () => {
    window.history.replaceState(null, "", `/en/orders/ORD-000004#t=${token}`);
    expect(renderHook(() => useGuestOrderToken()).result.current).toBe(token);
    expect(window.location.search).toBe("");
  });

  it("still accepts the original checkout token and rejects invalid fragments", () => {
    window.history.replaceState(null, "", "/ar/orders/ORD-000004#t=short");
    expect(renderHook(() => useGuestOrderToken()).result.current).toBeUndefined();
    expect(renderHook(() => useGuestOrderToken(token)).result.current).toBe(token);
  });

  it.each(["?t=", "#t="])("omits credential-bearing order URLs from analytics (%s)", (separator) => {
    const event = { type: "pageview" as const, url: `https://shop.example/en/orders/ORD-000004/invoice${separator}${token}` };
    expect(withoutPrivateOrderEvents(event)).toBeNull();
    const product = { ...event, url: "https://shop.example/ar/products/shirt" };
    expect(withoutPrivateOrderEvents(product)).toBe(product);
  });
});
