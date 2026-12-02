import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import arMessages from "@/i18n/locales/ar/common.json";
import enMessages from "@/i18n/locales/en/common.json";
import type { OrderDetail, Shipment, ShipmentTrackingResponse, TrackingEvent } from "@/lib/api/types";
import { StoreProvider } from "@/components/providers/store-context";

const query = vi.fn();
vi.mock("@/lib/order/use-shipment-tracking", () => ({ useShipmentTracking: (...args: unknown[]) => query(...args) }));

import { ShipmentTracking, ShipmentTrackingView } from "./shipment-tracking";

const event = (over: Partial<TrackingEvent>): TrackingEvent => ({ description: "", date: null, time: null, occurredAt: null, country: null, city: null, location: null, stage: null, step: null, isCurrent: false, isFinished: false, ...over });

// Shaped after a real Egypt Post delivered parcel (placeholder step already dropped by the backend).
const DELIVERED_EVENTS: TrackingEvent[] = [
  event({ step: 2, stage: "تم استلام الشحنة", description: "تم استلام الشحنة من العميل", date: "29 نوفمبر 2026", time: "10:21 صباحاً", occurredAt: "2026-11-29T08:21:00.000Z", country: "مصر", city: "الجيزة", location: "خالد بن الوليد", isFinished: true }),
  event({ step: 3, stage: "في المعالجة البريدية", description: "تم وصول الشحنة الى المكتب", date: "02 ديسمبر 2026", time: "08:09 صباحاً", city: "اسيوط", location: "منطقة توزيع ديروط", isFinished: true }),
  event({ step: 4, stage: "جاري التسليم", description: "الشحنة مع مندوب التوصيل", date: "02 ديسمبر 2026", time: "08:41 صباحاً", city: "اسيوط", location: "منطقة توزيع ديروط", isFinished: true }),
  event({ step: 5, stage: "تم التسليم", description: "تم تسليم الشحنة", date: "02 ديسمبر 2026", time: "02:42 مساءً", city: "اسيوط", location: "منطقة توزيع ديروط", isCurrent: true }),
];

const shipment = (tracking: Shipment["tracking"], over: Partial<Shipment> = {}): Shipment => ({
  carrier: { key: "egypt-post", name: "Egypt Post", logoUrl: null, integration: "api" },
  trackingNumber: "EJ609907743EG",
  trackingUrl: "https://carrier.example/track?n=EJ609907743EG",
  tracking,
  ...over,
});
const ok = (events: TrackingEvent[], status: "pending" | "in_transit" | "delivered" | "unknown", over: Partial<NonNullable<Shipment["tracking"]>> = {}): Shipment["tracking"] => ({ availability: "ok", stale: false, fetchedAt: "2026-12-02T12:50:00.000Z", status, currentDescription: events.at(-1)?.description ?? null, events, ...over });

function wrap(ui: React.ReactNode, locale: "en" | "ar" = "en") {
  return render(
    <NextIntlClientProvider locale={locale} messages={{ common: locale === "ar" ? arMessages : enMessages }}>
      <StoreProvider value={{ currency: "EGP", timeZone: "Africa/Cairo", storeName: { ar: "", en: "" }, allowVisitorGround: false }}>{ui}</StoreProvider>
    </NextIntlClientProvider>
  );
}
const view = (s: Shipment, locale: "en" | "ar" = "en") => wrap(<ShipmentTrackingView shipment={s} />, locale);
const steps = () => within(screen.getByRole("list", { name: "Shipment history" })).getAllByRole("listitem");

describe("ShipmentTrackingView — timeline", () => {
  it("shows every scan oldest first, the delivery as the current step, and no upcoming goal once delivered", () => {
    view(shipment(ok(DELIVERED_EVENTS, "delivered")));
    const items = steps();
    expect(items).toHaveLength(4);
    expect(items[0]!.textContent).toContain("تم استلام الشحنة من العميل");
    expect(items[3]).toHaveAttribute("aria-current", "step");
    expect(items[3]!.textContent).toContain("تم تسليم الشحنة");
    expect(items.filter((item) => item.getAttribute("aria-current") === "step")).toHaveLength(1);
    expect(screen.getByText("Delivered")).toBeInTheDocument();
  });

  it("renders carrier text verbatim with dir=auto, with date, time and place, and the stage above when it differs", () => {
    view(shipment(ok(DELIVERED_EVENTS, "delivered")));
    const desc = screen.getByText("الشحنة مع مندوب التوصيل");
    expect(desc).toHaveAttribute("dir", "auto");
    const item = desc.closest("li")!;
    expect(within(item).getByText("جاري التسليم")).toHaveAttribute("dir", "auto");
    expect(item.textContent).toContain("02 ديسمبر 2026 · 08:41 صباحاً");
    expect(item.textContent).toContain("اسيوط, منطقة توزيع ديروط");
  });

  it("shows a still-moving parcel with the current step marked and a muted Delivered goal after it", () => {
    view(shipment(ok(DELIVERED_EVENTS.slice(0, 3).map((e, i) => ({ ...e, isCurrent: i === 2, isFinished: i < 2 })), "in_transit")));
    const items = steps();
    expect(items).toHaveLength(4);
    expect(items[2]).toHaveAttribute("aria-current", "step");
    expect(items[3]!.textContent).toMatch(/Delivered.*upcoming/);
    expect(screen.getByText("In transit")).toBeInTheDocument();
  });

  it("copes with null fields: no date, time or place lines, and the last scan is current when none is flagged", () => {
    view(shipment(ok([event({ description: "Scanned" }), event({ description: "Out" })], "in_transit")));
    const items = steps();
    expect(items[1]).toHaveAttribute("aria-current", "step");
    expect(items[0]!.querySelectorAll("p")).toHaveLength(1);
  });

  it("falls back to the parsed instant when the carrier's own date text is absent", () => {
    view(shipment(ok([event({ description: "Scanned", occurredAt: "2026-12-02T10:00:00.000Z" })], "in_transit")));
    expect(steps()[0]!.textContent).toMatch(/2026/);
  });

  it("does not repeat a stage equal to the description", () => {
    view(shipment(ok([event({ description: "تم التسليم", stage: "تم التسليم", isCurrent: true })], "delivered")));
    expect(screen.getAllByText("تم التسليم")).toHaveLength(1);
  });
});

describe("ShipmentTrackingView — states", () => {
  it("pending with no events: calm message, no list", () => {
    view(shipment(ok([], "pending")));
    expect(screen.getByText("Awaiting carrier scan")).toBeInTheDocument();
    expect(screen.getByText(/No scans yet/)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Shipment history" })).not.toBeInTheDocument();
  });

  it("unavailable: a calm message and the carrier link, never an error", () => {
    view(shipment({ availability: "unavailable", stale: false, fetchedAt: null, status: "unknown", currentDescription: null, events: [] }));
    expect(screen.getByText(/Live tracking isn't available/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Track your shipment/ })).toHaveAttribute("href", "https://carrier.example/track?n=EJ609907743EG");
    expect(screen.queryByText("Status unavailable")).not.toBeInTheDocument();
  });

  it("not found: explains and keeps the number and link", () => {
    view(shipment({ availability: "not_found", stale: false, fetchedAt: "2026-12-02T12:50:00.000Z", status: "unknown", currentDescription: null, events: [] }));
    expect(screen.getByText(/doesn't recognise this tracking number/)).toBeInTheDocument();
    expect(screen.getByText("EJ609907743EG")).toBeInTheDocument();
    expect(screen.queryByText(/Last updated/)).not.toBeInTheDocument();
  });

  it("stale: keeps the last known scans, says so, and shows when it was last updated", () => {
    view(shipment(ok(DELIVERED_EVENTS.slice(0, 2), "in_transit", { stale: true })));
    expect(screen.getByText(/Showing the last known update/)).toBeInTheDocument();
    expect(screen.getByText(/Last updated/)).toBeInTheDocument();
    expect(steps()).toHaveLength(3);
  });

  it("link-only carrier: carrier, number and link, no status or history", () => {
    view(shipment(null, { carrier: { key: "dhl", name: "DHL", logoUrl: null, integration: "link" } }));
    expect(screen.getByText("DHL")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Track your shipment/ });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.queryByText("Shipment status:")).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Shipment history" })).not.toBeInTheDocument();
  });

  it("never links a non-https url", () => {
    view(shipment(null, { trackingUrl: "javascript:alert(1)" }));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows the carrier's logo when given (decorative) and a truck mark otherwise", () => {
    const { container, unmount } = view(shipment(null, { carrier: { key: "x", name: "X", logoUrl: "https://cdn.example/x.png", integration: "link" } }));
    const img = container.querySelector("img")!;
    expect(img).toHaveAttribute("src", "https://cdn.example/x.png");
    expect(img).toHaveAttribute("alt", "");
    unmount();
    const second = view(shipment(null));
    expect(second.container.querySelector("img")).toBeNull();
  });

  it("copies the tracking number and announces it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    view(shipment(null));
    fireEvent.click(screen.getByRole("button", { name: "Copy tracking number" }));
    await waitFor(() => expect(screen.getAllByText("Tracking number copied").length).toBeGreaterThan(0));
    expect(writeText).toHaveBeenCalledWith("EJ609907743EG");
    expect(screen.getByRole("status", { name: "" })).toBeDefined();
  });
});

describe("ShipmentTrackingView — Arabic", () => {
  it("renders chrome in Arabic with the carrier's text untouched", () => {
    view(shipment(ok(DELIVERED_EVENTS, "delivered")), "ar");
    expect(screen.getByText("نسخ رقم التتبع")).toBeInTheDocument();
    expect(screen.getByText("تتبّع شحنتك")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "سجل الشحنة" })).toBeInTheDocument();
    expect(screen.getByText("تم تسليم الشحنة")).toHaveAttribute("dir", "auto");
    expect(screen.getByText(/آخر تحديث/)).toBeInTheDocument();
  });

  it("uses the Arabic status vocabulary", () => {
    view(shipment(ok([], "pending")), "ar");
    expect(screen.getByText("بانتظار استلام شركة الشحن")).toBeInTheDocument();
  });
});

describe("ShipmentTracking — section", () => {
  const order = (tracking?: OrderDetail["tracking"]) => ({ orderNumber: "ORD-1", tracking }) as OrderDetail;
  const carrier = { carrierName: "Aramex", trackingNumber: "AB1", url: "https://a.example/AB1" };

  it("renders nothing, and does not fetch, when the order has no tracking", () => {
    query.mockReturnValue({ data: undefined });
    const { container } = wrap(<ShipmentTracking order={order()} />);
    expect(container).toBeEmptyDOMElement();
    expect(query).toHaveBeenLastCalledWith("ORD-1", undefined, false);
  });

  it("renders nothing when the backend reports no shipment", () => {
    query.mockReturnValue({ data: { shipment: null } satisfies ShipmentTrackingResponse });
    const { container } = wrap(<ShipmentTracking order={order(carrier)} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("falls back to the order's own carrier, number and link while loading or when the query fails", () => {
    query.mockReturnValue({ data: undefined, isError: true });
    wrap(<ShipmentTracking order={order(carrier)} token="tok" />);
    expect(screen.getByText("Aramex")).toBeInTheDocument();
    expect(screen.getByText("AB1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Track your shipment/ })).toHaveAttribute("href", carrier.url);
    expect(query).toHaveBeenLastCalledWith("ORD-1", "tok", true);
  });

  it("shows the live timeline once the query answers", () => {
    query.mockReturnValue({ data: { shipment: shipment(ok(DELIVERED_EVENTS, "delivered")) } });
    wrap(<ShipmentTracking order={order(carrier)} />);
    expect(steps()).toHaveLength(4);
  });
});
