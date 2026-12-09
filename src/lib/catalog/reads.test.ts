import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("../api/storefront-client", () => ({ storefrontApi: () => ({ request }) }));

/*
 * The 404 contract every detail page relies on: the shape `createApiClient`
 * actually throws must read as "not found" (null), and anything else must
 * still throw. The toolkit's own `nullableOnNotFound` failed the first half.
 */
describe("catalog detail reads", () => {
  it("turn the client's 404 into null", async () => {
    const { getPage } = await import("./reads");
    request.mockRejectedValueOnce({ statusCode: 404, message: 'Page "x" was not found.', error: "NOT_FOUND", raw: {} });
    await expect(getPage("x")).resolves.toBeNull();
  });

  it("rethrow anything that is not a 404 — an outage is not an absent page", async () => {
    const { getPage } = await import("./reads");
    request.mockRejectedValueOnce({ statusCode: 503, message: "unavailable" });
    await expect(getPage("y")).rejects.toMatchObject({ statusCode: 503 });
  });
});

/*
 * The tag and TTL each product read carries — the contract with the backend's
 * published vocabulary (see lib/cache/cache-tag.ts) and with cache-policy.ts.
 */
describe("catalog read tags and windows", () => {
  beforeEach(() => request.mockReset().mockResolvedValue({ data: [], variants: [] }));
  const transportOf = (call = 0) => request.mock.calls[call][1].transport.next as { tags: string[]; revalidate: number };

  it("a product page is tagged PRODUCT_DETAILS plus its own slug tag — not PRODUCTS — on the live window", async () => {
    const { getProductDetail } = await import("./reads");
    await getProductDetail("pajamas-tags");
    expect(transportOf()).toEqual({ tags: ["PRODUCT_DETAILS", "PRODUCT:pajamas-tags"], revalidate: 120 });
  });

  it("an Arabic slug is tagged by hash, as the backend does", async () => {
    const { getProductDetail } = await import("./reads");
    await getProductDetail("بيجامة-شتوي");
    expect(transportOf().tags).toEqual(["PRODUCT_DETAILS", "PRODUCT:#cb2e82db179a18b609ca57b7dfb38db9"]);
  });

  it("reviews follow the product they belong to", async () => {
    const { getReviews } = await import("./reads");
    await getReviews("p1", "pajamas-reviews");
    expect(transportOf().tags).toEqual(["PRODUCT_DETAILS", "PRODUCT:pajamas-reviews"]);
  });

  it("the related rail is tagged PRODUCT_DETAILS only, so a single product edit does not regenerate every product page", async () => {
    const { listRelatedProducts } = await import("./reads");
    await listRelatedProducts("cat-1");
    expect(transportOf()).toEqual({ tags: ["PRODUCT_DETAILS"], revalidate: 120 });
    expect(request.mock.calls[0][1].query).toEqual({ categoryId: "cat-1", limit: 8 });
  });

  it("the related rail's query never equals a listing's or a home rail's, so the Data Cache never shares an entry (and its tags) with them", async () => {
    const { RELATED_PRODUCTS_LIMIT } = await import("./reads");
    const { PAGE_SIZE } = await import("./listing-query");
    const { HOME_RAIL_LIMIT } = await import("../home/rail-query");
    expect([PAGE_SIZE, HOME_RAIL_LIMIT]).not.toContain(RELATED_PRODUCTS_LIMIT);
  });

  it("the product-slug list is tagged PRODUCTS on the safety-net window and yields its rows", async () => {
    request.mockResolvedValue({ data: [{ slug: "a", updatedAt: "2026-01-01T00:00:00.000Z" }] });
    const { listProductSlugs } = await import("./reads");
    expect(await listProductSlugs()).toEqual([{ slug: "a", updatedAt: "2026-01-01T00:00:00.000Z" }]);
    expect(transportOf()).toEqual({ tags: ["PRODUCTS"], revalidate: 3600 });
  });

  it("lists and facets are live; promotions are live; content has its own scheduled window; settings are safety-net", async () => {
    const reads = await import("./reads");
    await reads.listProducts({ limit: 3, sort: "newest" });
    await reads.getFacets({ categoryId: "facets-cat" });
    await reads.getActivePromotions();
    await reads.getContent();
    await reads.getStoreProfile();
    await reads.getPaymentMethods();
    const windows = request.mock.calls.map((call) => call[1].transport.next.revalidate);
    expect(windows).toEqual([120, 120, 120, 300, 3600, 3600]);
  });
});
