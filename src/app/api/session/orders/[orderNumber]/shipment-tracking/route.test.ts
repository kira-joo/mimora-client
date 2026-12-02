import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/session/cookies", () => ({
  readSessionCookies: async () => ({ session: "sess-token", refresh: undefined, marker: "1", cart: undefined }),
  writeSession: vi.fn(),
  clearSession: vi.fn(),
  writeCartToken: vi.fn(),
  clearCartToken: vi.fn(),
}));

const EGYPT_POST = "https://egyptpost.gov.eg/ar-eg/TrackTrace/GetShipmentDetails?Barcode=EJ609907743EG";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
let backend: unknown;
let backendStatus = 200;

beforeEach(() => {
  vi.resetModules();
  backend = {};
  backendStatus = 200;
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => (String(url).endsWith("/api/storefront/identity") ? json({ storeId: "store-a" }) : json(backend, backendStatus))));
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("STAFF_API_URL", "http://backend.test");
  vi.stubEnv("STORE_ID", "store-a");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const call = async () => {
  const { GET } = await import("./route");
  return GET(new Request("http://localhost/api/session/orders/MIM-1/shipment-tracking"), { params: Promise.resolve({ orderNumber: "MIM-1" }) });
};

describe("GET /api/session/orders/:orderNumber/shipment-tracking (BFF)", () => {
  it("relays the shipment but never the carrier's URL — the browser must not learn the carrier's API endpoint", async () => {
    backend = {
      shipment: {
        carrier: { key: "egypt-post", name: "Egypt Post", logoUrl: null, integration: "api" },
        trackingNumber: "EJ609907743EG",
        trackingUrl: EGYPT_POST,
        tracking: { availability: "ok", stale: false, fetchedAt: "2026-12-02T12:50:00.000Z", status: "in_transit", currentDescription: "x", events: [] },
      },
    };
    const response = await call();
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(text).not.toContain("egyptpost.gov.eg");
    expect(text).not.toContain("trackingUrl");
    expect(JSON.parse(text).shipment).toMatchObject({ trackingNumber: "EJ609907743EG", carrier: { name: "Egypt Post" }, tracking: { status: "in_transit" } });
  });

  it("passes an error body through unchanged", async () => {
    backendStatus = 404;
    backend = { statusCode: 404, error: "NOT_FOUND", message: "Order not found." };
    const response = await call();
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(backend);
  });
});
