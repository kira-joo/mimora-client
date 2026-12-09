import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const request = vi.fn();
vi.mock("@/lib/api/storefront-client", () => ({ storefrontApi: () => ({ request }) }));

import { StorefrontEndpoints } from "@/lib/api/storefront.endpoints";
import { GET } from "./route";

const call = (slug = "pajamas") => GET(new Request(`http://localhost/api/catalog/availability/${slug}`), { params: Promise.resolve({ slug }) });

beforeEach(() => request.mockReset());

describe("GET /api/catalog/availability/:slug (BFF)", () => {
  it("reads the backend's lean availability endpoint, uncached, and returns only { variants }", async () => {
    request.mockResolvedValue({ variants: [{ variantId: "v1", purchasable: true }] });
    const response = await call();
    expect(request).toHaveBeenCalledWith(StorefrontEndpoints.productAvailability, { params: { slug: "pajamas" }, transport: { cache: "no-store" } });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ variants: [{ variantId: "v1", purchasable: true }] });
  });

  it("maps a backend 404 to 404 and anything else to 503", async () => {
    request.mockRejectedValueOnce({ statusCode: 404 });
    expect((await call()).status).toBe(404);
    request.mockRejectedValueOnce({ statusCode: 500 });
    expect((await call()).status).toBe(503);
  });
});
