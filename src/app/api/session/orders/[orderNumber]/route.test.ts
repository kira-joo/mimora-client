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
  return GET(new Request("http://localhost/api/session/orders/MIM-1"), { params: Promise.resolve({ orderNumber: "MIM-1" }) });
};

describe("GET /api/session/orders/:orderNumber (BFF)", () => {
  it("drops tracking.url from the order the browser receives, keeping the carrier and the number", async () => {
    backend = { orderNumber: "MIM-1", total: "100", tracking: { carrierName: "Egypt Post", trackingNumber: "EJ609907743EG", url: EGYPT_POST, integration: "api" } };
    const response = await call();
    const text = await response.text();
    expect(text).not.toContain("egyptpost.gov.eg");
    expect(JSON.parse(text)).toEqual({ orderNumber: "MIM-1", total: "100", tracking: { carrierName: "Egypt Post", trackingNumber: "EJ609907743EG", integration: "api" } });
  });
});
