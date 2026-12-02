import { describe, expect, it } from "vitest";
import { withoutCarrierUrls } from "./carrier-url";

const EGYPT_POST = "https://egyptpost.gov.eg/ar-eg/TrackTrace/GetShipmentDetails?Barcode=EJ609907743EG";

describe("withoutCarrierUrls", () => {
  it("drops the shipment's trackingUrl and keeps the rest", () => {
    const body = { shipment: { carrier: { key: "egypt-post", name: "Egypt Post", logoUrl: "https://cdn.example/l.png", integration: "api" }, trackingNumber: "EJ1", trackingUrl: EGYPT_POST, tracking: { availability: "ok", events: [] } } };
    const out = withoutCarrierUrls(body);
    expect(out.shipment).not.toHaveProperty("trackingUrl");
    expect(out.shipment.trackingNumber).toBe("EJ1");
    expect(out.shipment.carrier.logoUrl).toBe("https://cdn.example/l.png");
    expect(JSON.stringify(out)).not.toContain("egyptpost");
  });

  it("drops an order's tracking.url but never another url (the carrier's logo, a product image)", () => {
    const body = { orderNumber: "ORD-1", tracking: { carrierName: "Egypt Post", trackingNumber: "EJ1", url: EGYPT_POST, logoUrl: "https://cdn.example/l.png" }, lines: [{ image: { url: "https://cdn.example/p.jpg" } }] };
    const out = withoutCarrierUrls(body);
    expect(out.tracking).toEqual({ carrierName: "Egypt Post", trackingNumber: "EJ1", logoUrl: "https://cdn.example/l.png" });
    expect(out.lines[0]!.image.url).toBe("https://cdn.example/p.jpg");
    expect(JSON.stringify(out)).not.toContain("egyptpost");
  });

  it("finds them inside lists, leaves other shapes untouched and does not mutate its input", () => {
    const body = [{ tracking: { url: EGYPT_POST, carrierName: "X", trackingNumber: "1" } }, null, "text", 3];
    const out = withoutCarrierUrls(body);
    expect(out).toEqual([{ tracking: { carrierName: "X", trackingNumber: "1" } }, null, "text", 3]);
    expect(body[0]).toHaveProperty("tracking.url", EGYPT_POST);
    expect(withoutCarrierUrls(undefined)).toBeUndefined();
  });
});
