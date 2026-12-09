import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mayHaveCart = vi.fn();
const shopRequest = vi.fn();
vi.mock("@/lib/session/cookies", () => ({ mayHaveCart: () => mayHaveCart() }));
vi.mock("@/lib/session/shop-request", () => ({
  shopRequest: (...args: unknown[]) => shopRequest(...args),
  toResponse: (result: { status: number; data: unknown }) => Response.json(result.data, { status: result.status }),
}));

import { GET } from "./route";

const call = () => GET(new Request("http://localhost/api/session/cart"));

beforeEach(() => {
  mayHaveCart.mockReset();
  shopRequest.mockReset();
});

describe("GET /api/session/cart (BFF)", () => {
  it("answers the backend's empty guest cart WITHOUT calling the backend when the visitor has no cart cookie and no session", async () => {
    mayHaveCart.mockResolvedValue(false);
    const response = await call();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ lines: [], giftWrap: false });
    expect(shopRequest).not.toHaveBeenCalled();
  });

  it("asks the backend when a cart cookie or a session (even an expired one) exists, and relays its answer", async () => {
    mayHaveCart.mockResolvedValue(true);
    shopRequest.mockResolvedValue({ status: 200, data: { lines: [{ lineId: "l1", quantity: 2 }], giftWrap: true } });
    const response = await call();
    expect(shopRequest).toHaveBeenCalledTimes(1);
    expect(await response.json()).toEqual({ lines: [{ lineId: "l1", quantity: 2 }], giftWrap: true });
  });

  it("relays an expired-session 401 so the client refreshes first (an expired customer is not a guest)", async () => {
    mayHaveCart.mockResolvedValue(true);
    shopRequest.mockResolvedValue({ status: 401, data: { statusCode: 401, message: "Session expired." } });
    expect((await call()).status).toBe(401);
  });
});
