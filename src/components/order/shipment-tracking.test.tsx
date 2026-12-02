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

// Shaped after a real Egypt Post delivered parcel (placeholder step already dropped, text trimmed, stage = mainStatus, description = itemStatus).
const DELIVERED_EVENTS: TrackingEvent[] = [
  event({ step: 2, stage: "تم استلام الشحنة", description: "تم استلام الشحنة من العميل", date: "29 نوفمبر 2026", time: "10:21 صباحاً", occurredAt: "2026-11-29T08:21:00.000Z", country: "مصر", city: "الجيزة", location: "خالد بن الوليد", isFinished: true }),
  event({ step: 3, stage: "في المعالجة البريدية", description: "تم وصول الشحنة الى المكتب", date: "02 ديسمبر 2026", time: "08:09 صباحاً", occurredAt: "2026-12-02T06:09:00.000Z", city: "اسيوط", location: "منطقة توزيع ديروط", isFinished: true }),
  event({ step: 4, stage: "جاري التسليم", description: "الشحنة مع مندوب التوصيل", date: "02 ديسمبر 2026", time: "08:41 صباحاً", occurredAt: "2026-12-02T06:41:00.000Z", city: "اسيوط", location: "منطقة توزيع ديروط", isFinished: true }),
  event({ step: 5, stage: "تم التسليم", description: "تم تسليم الشحنة", date: "02 ديسمبر 2026", time: "02:42 مساءً", occurredAt: "2026-12-02T12:42:00.000Z", city: "اسيوط", location: "منطقة توزيع ديروط", isCurrent: true }),
];
const IN_TRANSIT_EVENTS = DELIVERED_EVENTS.slice(0, 3).map((e, i) => ({ ...e, isCurrent: i === 2, isFinished: i < 2 }));

const EGYPT_POST_URL = "https://egyptpost.gov.eg/ar-eg/TrackTrace/GetShipmentDetails?Barcode=EJ609907743EG";

const shipment = (tracking: Shipment["tracking"], over: Partial<Shipment> = {}): Shipment => ({
  carrier: { key: "egypt-post", name: "Egypt Post", logoUrl: null, integration: "api" },
  trackingNumber: "EJ609907743EG",
  tracking,
  ...over,
});
const ok = (events: TrackingEvent[], status: "pending" | "in_transit" | "delivered" | "unknown", over: Partial<NonNullable<Shipment["tracking"]>> = {}): Shipment["tracking"] => ({ availability: "ok", stale: false, fetchedAt: "2026-12-02T12:50:00.000Z", status, currentDescription: events.at(-1)?.description ?? null, events, ...over });
const none = (availability: "unavailable" | "not_found"): Shipment["tracking"] => ({ availability, stale: false, fetchedAt: null, status: "unknown", currentDescription: null, events: [] });

function wrap(ui: React.ReactNode, locale: "en" | "ar" = "en") {
  return render(
    <NextIntlClientProvider locale={locale} messages={{ common: locale === "ar" ? arMessages : enMessages }}>
      <StoreProvider value={{ currency: "EGP", timeZone: "Africa/Cairo", storeName: { ar: "", en: "" }, allowVisitorGround: false }}>{ui}</StoreProvider>
    </NextIntlClientProvider>
  );
}
const view = (s: Shipment, locale: "en" | "ar" = "en") => wrap(<ShipmentTrackingView shipment={s} />, locale);
const journey = (name = "Journey so far") => screen.getByRole("list", { name });
const steps = (name?: string) => within(journey(name)).getAllByRole("listitem");

describe("ShipmentTrackingView — journey", () => {
  it("draws one step per carrier scan, oldest first, with the current step marked and no invented goal", () => {
    view(shipment(ok(IN_TRANSIT_EVENTS, "in_transit")));
    const items = steps();
    expect(items).toHaveLength(3);
    expect(items.map((item) => item.getAttribute("data-state"))).toEqual(["done", "done", "current"]);
    expect(items[2]).toHaveAttribute("aria-current", "step");
    expect(items.filter((item) => item.hasAttribute("aria-current"))).toHaveLength(1);
    // The carrier never returned a delivery, so none is drawn — not even a muted goal.
    expect(within(journey()).queryByText("Delivered")).not.toBeInTheDocument();
    expect(journey().textContent).not.toMatch(/upcoming/i);
  });

  it("titles known stages in the visitor's language and keeps the carrier's own description as supporting text", () => {
    view(shipment(ok(IN_TRANSIT_EVENTS, "in_transit")));
    const [pickedUp, processing, out] = steps();
    expect(within(pickedUp!).getByText("Picked up by carrier")).toBeInTheDocument();
    expect(within(processing!).getByText("Processing at a postal facility")).toBeInTheDocument();
    expect(within(out!).getByText("Out for delivery")).toBeInTheDocument();
    const support = within(pickedUp!).getByText("تم استلام الشحنة من العميل");
    expect(support).toHaveAttribute("dir", "auto");
  });

  it("gives each step its date, time and place, and falls back to the carrier's words when the date did not parse", () => {
    view(shipment(ok([...IN_TRANSIT_EVENTS.slice(0, 2), { ...IN_TRANSIT_EVENTS[2]!, occurredAt: null }], "in_transit")));
    const [pickedUp, , out] = steps();
    expect(pickedUp!.textContent).toContain("Nov 29, 2026");
    expect(pickedUp!.textContent).toContain("10:21 AM");
    expect(pickedUp!.textContent).toContain("الجيزة، خالد بن الوليد");
    expect(within(pickedUp!).getByText("الجيزة، خالد بن الوليد").closest("span")).toHaveAttribute("dir", "auto");
    expect(out!.textContent).toContain("02 ديسمبر 2026");
    expect(out!.textContent).toContain("08:41 صباحاً");
  });

  it("summarises the current status at the top, with when and where", () => {
    view(shipment(ok(IN_TRANSIT_EVENTS, "in_transit")));
    expect(screen.getByText("Current status")).toBeInTheDocument();
    const hero = screen.getByText("Current status").parentElement!;
    expect(within(hero).getByText("Out for delivery")).toBeInTheDocument();
    expect(hero.textContent).toContain("Dec 2, 2026");
    expect(hero.textContent).toContain("اسيوط، منطقة توزيع ديروط");
  });

  it("delivered: a conclusive state — arrived headline, the delivery as the current step, nothing after it, no tail", () => {
    const { container } = view(shipment(ok(DELIVERED_EVENTS, "delivered")));
    expect(screen.getByText("Your parcel has arrived")).toBeInTheDocument();
    const items = steps();
    expect(items).toHaveLength(4);
    expect(items[3]).toHaveAttribute("aria-current", "step");
    expect(items[3]).toHaveAttribute("data-delivered");
    expect(within(items[3]!).getByText("Delivered")).toBeInTheDocument();
    // "تم تسليم الشحنة" only restates the title, so it is not repeated as supporting text.
    expect(within(items[3]!).queryByText("تم تسليم الشحنة")).not.toBeInTheDocument();
    expect(container.querySelector(".sf-seg[data-kind='tail']")).toBeNull();
    expect(container.querySelector(".sf-hero[data-delivered]")).not.toBeNull();
  });

  it("in transit: the line ends in an open tail after the current step, and no hero celebration", () => {
    const { container } = view(shipment(ok(IN_TRANSIT_EVENTS, "in_transit")));
    expect(container.querySelectorAll(".sf-seg[data-kind='tail']")).toHaveLength(1);
    expect(container.querySelectorAll(".sf-seg[data-kind='filled']")).toHaveLength(2);
    expect(container.querySelector(".sf-hero[data-delivered]")).toBeNull();
  });

  it("mutes anything the carrier lists after the current step and draws no tail after it", () => {
    const events = [...IN_TRANSIT_EVENTS.slice(0, 2).map((e) => ({ ...e, isCurrent: false })), { ...IN_TRANSIT_EVENTS[2]!, isCurrent: true }, { ...DELIVERED_EVENTS[3]!, isCurrent: false }];
    const { container } = view(shipment(ok(events, "in_transit")));
    const items = steps();
    expect(items.map((item) => item.getAttribute("data-state"))).toEqual(["done", "done", "current", "later"]);
    expect(within(items[3]!).getByText(/later step/)).toBeInTheDocument();
    expect(container.querySelector(".sf-seg[data-kind='tail']")).toBeNull();
    expect(container.querySelectorAll(".sf-seg[data-kind='dashed']")).toHaveLength(1);
  });

  it("with none flagged current, the newest scan is the current one", () => {
    view(shipment(ok(IN_TRANSIT_EVENTS.map((e) => ({ ...e, isCurrent: false })), "in_transit")));
    expect(steps()[2]).toHaveAttribute("aria-current", "step");
  });

  it("an unknown stage keeps the carrier's own words as its title — never a guessed meaning", () => {
    const unknown = event({ stage: "وصلت إلى الجمارك للفحص", description: "قيد الفحص الجمركي", isCurrent: true, occurredAt: "2026-12-03T07:00:00.000Z" });
    view(shipment(ok([IN_TRANSIT_EVENTS[0]!, unknown], "in_transit")));
    const current = steps()[1]!;
    const title = within(current).getByText("وصلت إلى الجمارك للفحص");
    expect(title).toHaveAttribute("dir", "auto");
    expect(within(current).getByText("قيد الفحص الجمركي")).toBeInTheDocument();
    expect(current.textContent).not.toMatch(/Picked up|Processing|Out for delivery|Delivered/);
  });

  it("copes with null fields — no date, time or place lines", () => {
    view(shipment(ok([event({ description: "Scanned" }), event({ description: "Out" })], "in_transit")));
    const items = steps();
    expect(items[1]).toHaveAttribute("aria-current", "step");
    expect(items[0]!.querySelector(".sf-step-meta")).toBeNull();
    expect(items[0]!.querySelectorAll("p")).toHaveLength(1);
  });

  it("is announced to screen readers: each step says completed, current or later", () => {
    view(shipment(ok(IN_TRANSIT_EVENTS, "in_transit")));
    const [first, , last] = steps();
    expect(first!.textContent).toContain("completed:");
    expect(last!.textContent).toContain("current step:");
  });
});

describe("ShipmentTrackingView — states", () => {
  it("heads the card 'Track with your carrier' and shows the carrier and number in an LTR chip", () => {
    view(shipment(ok(IN_TRANSIT_EVENTS, "in_transit")));
    expect(screen.getByRole("heading", { level: 2, name: "Track with your carrier" })).toBeInTheDocument();
    expect(screen.getByText("Egypt Post")).toBeInTheDocument();
    expect(screen.getByText("EJ609907743EG").closest("bdi")).toHaveAttribute("dir", "ltr");
  });

  it("pending with no events: a calm message that names the carrier, and no line", () => {
    view(shipment(ok([], "pending")));
    expect(screen.getByText(/handed to .*Egypt Post.* the first scan will appear here soon/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByText("EJ609907743EG")).toBeInTheDocument();
  });

  it("unavailable: reassuring, no technical words or codes, no line — carrier and number stay", () => {
    const { container } = view(shipment(none("unavailable")));
    const message = screen.getByText(/taking a short break/);
    expect(message.textContent).toMatch(/still on its way/);
    expect(message.textContent).not.toMatch(/error|unavailable|failed|http|\b[45]\d\d\b/i);
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(container.querySelector(".sf-journey")).toBeNull();
    expect(screen.getByText("Egypt Post")).toBeInTheDocument();
    expect(screen.getByText("EJ609907743EG")).toBeInTheDocument();
  });

  it("not found: explains gently and keeps the number; no 'last updated'", () => {
    view(shipment(none("not_found")));
    expect(screen.getByText(/hasn't registered your parcel yet/)).toBeInTheDocument();
    expect(screen.getByText("EJ609907743EG")).toBeInTheDocument();
    expect(screen.queryByText(/Last updated/)).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("stale: keeps the last known journey and says, softly, when it was last updated", () => {
    view(shipment(ok(IN_TRANSIT_EVENTS.slice(0, 2), "in_transit", { stale: true })));
    expect(screen.getByText(/Last updated .*New details will appear here/)).toBeInTheDocument();
    expect(steps()).toHaveLength(2);
  });

  it("fresh data shows a plain 'Last updated' line", () => {
    view(shipment(ok(IN_TRANSIT_EVENTS, "in_transit")));
    expect(screen.getByText(/^Last updated /)).toBeInTheDocument();
    expect(screen.queryByText(/New details will appear/)).not.toBeInTheDocument();
  });

  it("a carrier with no live tracking: carrier, number and a calm note — no link, no line", () => {
    view(shipment(null, { carrier: { key: "dhl", name: "DHL", logoUrl: null, integration: "link" } }));
    expect(screen.getByText("DHL")).toBeInTheDocument();
    expect(screen.getByText(/on its way with .*DHL/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("while the carrier is being asked: a busy placeholder, not the link-only note", () => {
    wrap(<ShipmentTrackingView shipment={shipment(null)} loading />);
    expect(screen.getByText("Checking for the latest update…")).toBeInTheDocument();
    expect(screen.queryByText(/on its way with/)).not.toBeInTheDocument();
  });
});

describe("ShipmentTrackingView — carrier identity", () => {
  it("shows the carrier's logo when given (decorative) and falls back to a monogram if it fails to load", () => {
    const { container } = view(shipment(null, { carrier: { key: "x", name: "Egypt Post", logoUrl: "https://cdn.example/x.png", integration: "link" } }));
    const img = container.querySelector("img")!;
    expect(img).toHaveAttribute("src", "https://cdn.example/x.png");
    expect(img).toHaveAttribute("alt", "");
    fireEvent.error(img);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".sf-carrier-monogram")!.textContent).toBe("EP");
  });

  it("uses the monogram when there is no logo, and a truck for a name that is not Latin", () => {
    const first = view(shipment(null));
    expect(first.container.querySelector(".sf-carrier-monogram")!.textContent).toBe("EP");
    first.unmount();
    const second = view(shipment(null, { carrier: { key: "x", name: "البريد المصري", logoUrl: null, integration: "link" } }));
    expect(second.container.querySelector(".sf-carrier-monogram")!.textContent).toBe("");
    expect(second.container.querySelector(".sf-carrier-monogram svg")).not.toBeNull();
  });

  it("never loads a non-https logo", () => {
    const { container } = view(shipment(null, { carrier: { key: "x", name: "X", logoUrl: "javascript:alert(1)", integration: "link" } }));
    expect(container.querySelector("img")).toBeNull();
  });

  it("copies the tracking number and announces it in a live region", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    view(shipment(null));
    fireEvent.click(screen.getByRole("button", { name: "Copy tracking number" }));
    await waitFor(() => expect(screen.getAllByText("Tracking number copied").length).toBeGreaterThan(0));
    expect(writeText).toHaveBeenCalledWith("EJ609907743EG");
    expect(screen.getByRole("button", { name: "Copy tracking number" })).toHaveTextContent("Copied");
  });
});

describe("ShipmentTrackingView — no external link", () => {
  const sneaky = (tracking: Shipment["tracking"]) => ({ ...shipment(tracking), trackingUrl: EGYPT_POST_URL }) as Shipment;

  it.each([
    ["in transit", ok(IN_TRANSIT_EVENTS, "in_transit")],
    ["delivered", ok(DELIVERED_EVENTS, "delivered")],
    ["no events", ok([], "pending")],
    ["unavailable", none("unavailable")],
    ["link-only", null],
  ])("%s: no link and no carrier URL anywhere in the rendered output, even if the payload carried one", (_name, tracking) => {
    const { container } = view(sneaky(tracking));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(container.querySelector("a")).toBeNull();
    expect(container.innerHTML).not.toMatch(/egyptpost|GetShipmentDetails|TrackTrace|trackingUrl/i);
    expect(screen.queryByText(/Track your shipment/)).not.toBeInTheDocument();
  });
});

describe("ShipmentTrackingView — Arabic", () => {
  it("renders the chrome in Arabic with the carrier's text untouched, and the page's direction handling in place", () => {
    view(shipment(ok(DELIVERED_EVENTS, "delivered")), "ar");
    expect(screen.getByRole("heading", { level: 2, name: "تتبّع مع شركة الشحن" })).toBeInTheDocument();
    expect(screen.getByText("نسخ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "نسخ رقم التتبع" })).toBeInTheDocument();
    expect(screen.getByText("وصل طردك")).toBeInTheDocument();
    const items = steps("مسار الشحنة حتى الآن");
    expect(items).toHaveLength(4);
    expect(within(items[0]!).getByText("استلمت شركة الشحن طردك")).toHaveAttribute("dir", "auto");
    expect(within(items[0]!).getByText("تم استلام الشحنة من العميل")).toHaveAttribute("dir", "auto");
    expect(within(items[1]!).getByText("قيد المعالجة في مركز البريد")).toBeInTheDocument();
    expect(within(items[2]!).getByText("في الطريق إليك")).toBeInTheDocument();
    expect(items[0]!.textContent).toContain("مكتملة:");
    expect(items[3]!.textContent).toContain("الخطوة الحالية:");
    expect(screen.getByText(/آخر تحديث/)).toBeInTheDocument();
  });

  it("keeps the tracking number LTR inside the Arabic page", () => {
    view(shipment(ok(IN_TRANSIT_EVENTS, "in_transit")), "ar");
    expect(screen.getByText("EJ609907743EG").closest("bdi")).toHaveAttribute("dir", "ltr");
  });

  it("mirrors the direction-implying truck icon in RTL (the class is a Tailwind rtl: variant)", () => {
    const { container } = view(shipment(ok(IN_TRANSIT_EVENTS, "in_transit")), "ar");
    const trucks = container.querySelectorAll("svg.lucide-truck");
    expect(trucks.length).toBeGreaterThan(0);
    trucks.forEach((truck) => expect(truck.getAttribute("class")).toContain("rtl:-scale-x-100"));
  });

  it("states: calm Arabic copy for pending, unavailable and not found", () => {
    const pending = view(shipment(ok([], "pending")), "ar");
    expect(screen.getByText(/سُلّم طردك إلى .*Egypt Post/)).toBeInTheDocument();
    pending.unmount();
    const unavailable = view(shipment(none("unavailable")), "ar");
    expect(screen.getByText(/متوقفة مؤقتًا/)).toBeInTheDocument();
    unavailable.unmount();
    view(shipment(none("not_found")), "ar");
    expect(screen.getByText(/لم تسجّل .*Egypt Post.* شحنتك بعد/)).toBeInTheDocument();
  });
});

describe("ShipmentTracking — section", () => {
  const order = (tracking?: OrderDetail["tracking"]) => ({ orderNumber: "ORD-1", tracking }) as OrderDetail;
  const carrier = { carrierName: "Aramex", trackingNumber: "AB1" };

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

  it("falls back to the order's own carrier and number when the query fails — still no link", () => {
    query.mockReturnValue({ data: undefined, isError: true });
    const { container } = wrap(<ShipmentTracking order={order(carrier)} token="tok" />);
    expect(screen.getByText("Aramex")).toBeInTheDocument();
    expect(screen.getByText("AB1")).toBeInTheDocument();
    expect(container.querySelector("a")).toBeNull();
    expect(query).toHaveBeenLastCalledWith("ORD-1", "tok", true);
  });

  it("shows a busy placeholder while an API carrier's tracking loads, but not for a link-only carrier", () => {
    query.mockReturnValue({ data: undefined, isLoading: true });
    const loading = wrap(<ShipmentTracking order={order({ ...carrier, integration: "api" })} />);
    expect(screen.getByText("Checking for the latest update…")).toBeInTheDocument();
    loading.unmount();
    wrap(<ShipmentTracking order={order({ ...carrier, integration: "link" })} />);
    expect(screen.queryByText("Checking for the latest update…")).not.toBeInTheDocument();
  });

  it("shows the live journey once the query answers", () => {
    query.mockReturnValue({ data: { shipment: shipment(ok(DELIVERED_EVENTS, "delivered")) } });
    wrap(<ShipmentTracking order={order(carrier)} />);
    expect(steps()).toHaveLength(4);
  });
});
