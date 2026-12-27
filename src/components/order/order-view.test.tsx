import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import arMessages from "@/i18n/locales/ar/common.json";
import enMessages from "@/i18n/locales/en/common.json";
import type { OrderDetail } from "@/lib/api/types";
import { StoreProvider } from "@/components/providers/store-context";
import { formatPrice } from "@/lib/format/numerals";

vi.mock("@/i18n/navigation", () => ({ Link: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => <a href={href} className={className}>{children}</a> }));

// The carrier query has its own tests; here it fails, which is exactly the fallback the order page must survive.
vi.mock("@/lib/order/use-shipment-tracking", () => ({ useShipmentTracking: () => ({ data: undefined, isError: true }) }));

import { OrderDetailView } from "./order-view";

const base: OrderDetail = {
  orderId: "o1",
  orderNumber: "ORD-000117",
  placedAt: "2026-03-01T10:00:00.000Z",
  status: "PROCESSING",
  paymentStatus: "NOT_REQUIRED",
  lines: [{ lineNumber: 1, orderLineId: "l1", productId: "p1", variantId: "v1", sku: "SKU-1", productName: "Shirt", variantDescription: "M", quantity: 1, unitPrice: "40", lineTotal: "40" }],
  subtotal: "40",
  discount: "0",
  tax: "0",
  total: "70",
  fulfilment: { mode: "DELIVERY", fee: "30", addressSnapshot: { recipientName: "Mona", phone: "+201000000002", addressLine1: "1 Nile St", city: "Cairo", governorate: "Cairo" } },
  payment: { method: "COD", status: "NOT_REQUIRED" },
  canCancel: false,
  timeline: [],
};
/** formatPrice separates the currency with a no-break space; jest-dom normalises only the received text. */
const money = (amount: string) => formatPrice("en", amount, "EGP").replace(/\s/g, " ");
const POLICY = "TRANSFER_RECEIPT_V1";
const PICKUP = { mode: "PICKUP" as const, fee: "0", pickupLocationSnapshot: { name: "Shop", address: "5 Main St" } };

function renderOrder(order: OrderDetail, locale: "en" | "ar" = "en", token?: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale={locale} messages={{ common: locale === "ar" ? arMessages : enMessages }}>
        <StoreProvider value={{ currency: "EGP", timeZone: "Africa/Cairo", storeName: { ar: "", en: "" }, allowVisitorGround: false }}>
          <OrderDetailView order={order} token={token} justPlaced={false} taxMode={null} />
        </StoreProvider>
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

const progress = (name = "Order progress") => within(screen.getByRole("list", { name })).getAllByRole("listitem");

describe("OrderView — progress", () => {
  it("shows the delivery journey with the current step marked", () => {
    renderOrder(base);
    const items = progress();
    expect(items).toHaveLength(6);
    expect(items[2]).toHaveAttribute("aria-current", "step");
    expect(items[2]!.textContent).toMatch(/current step/);
    expect(items[0]!.textContent).toMatch(/done/);
    expect(items[5]!.textContent).toMatch(/upcoming/);
  });

  it("shows in transit, in words, as the current step of a delivery", () => {
    renderOrder({ ...base, status: "IN_TRANSIT" });
    const current = progress().find((item) => item.getAttribute("aria-current") === "step")!;
    expect(current.textContent).toMatch(/^In transit/);
  });

  it("walks a pickup to Collected, every step done", () => {
    renderOrder({ ...base, status: "COLLECTED", fulfilment: PICKUP });
    const items = progress();
    expect(items).toHaveLength(5);
    expect(items.at(-1)!.textContent).toMatch(/^Collected/);
    expect(items.every((item) => /done/.test(item.textContent ?? ""))).toBe(true);
  });

  it("treats a pickup completed as DELIVERED before COLLECTED existed as finished", () => {
    renderOrder({ ...base, status: "DELIVERED", fulfilment: PICKUP });
    expect(progress().every((item) => /done/.test(item.textContent ?? ""))).toBe(true);
  });

  it("draws no progress for a cancelled order", () => {
    renderOrder({ ...base, status: "CANCELLED" });
    expect(screen.queryByRole("list", { name: "Order progress" })).not.toBeInTheDocument();
  });

  it("is worded in Arabic too, with no missing key", () => {
    renderOrder({ ...base, status: "IN_TRANSIT" }, "ar");
    const list = screen.getByRole("list", { name: "تقدّم الطلب" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(6);
    expect(document.body.textContent).not.toMatch(/\[missing/);
    expect(list.textContent).toContain("قيد النقل");
  });

  it("stops promising a window once the order is collected", () => {
    const window_ = { from: "2026-03-02T00:00:00.000Z", to: "2026-03-04T00:00:00.000Z" };
    const ready = renderOrder({ ...base, status: "READY_FOR_PICKUP", fulfilment: { ...PICKUP, promisedWindow: window_ } });
    expect(screen.getByText(enMessages.readyBetween)).toBeInTheDocument();
    ready.unmount();
    renderOrder({ ...base, status: "COLLECTED", fulfilment: { ...PICKUP, promisedWindow: window_ } });
    expect(screen.queryByText(enMessages.readyBetween)).not.toBeInTheDocument();
  });
});

describe("OrderView — tracking", () => {
  const tracking = { carrierName: "Aramex", trackingNumber: "AB123456" };

  it("shows the carrier and the number in an LTR chip — and no link out to the carrier", () => {
    const { container } = renderOrder({ ...base, status: "SHIPPED", tracking });
    expect(screen.getByText("Track with your carrier")).toBeInTheDocument();
    expect(screen.getByText("Aramex")).toBeInTheDocument();
    expect(screen.getByText("AB123456").closest("bdi")).toHaveAttribute("dir", "ltr");
    expect(screen.queryByRole("link", { name: /track/i })).not.toBeInTheDocument();
    expect(container.querySelector("a[href^='http']")).toBeNull();
  });

  it("never renders a carrier URL, even if one slipped into the payload", () => {
    const hostile = { ...tracking, url: "https://egyptpost.gov.eg/ar-eg/TrackTrace/GetShipmentDetails?Barcode=AB123456" } as OrderDetail["tracking"];
    const { container } = renderOrder({ ...base, status: "SHIPPED", tracking: hostile });
    expect(container.innerHTML).not.toContain("egyptpost");
    expect(container.querySelector("a[href*='TrackTrace']")).toBeNull();
  });

  it("shows nothing when no tracking was entered", () => {
    renderOrder({ ...base, status: "SHIPPED" });
    expect(screen.queryByText("Track with your carrier")).not.toBeInTheDocument();
  });
});

describe("OrderView — customer note and invoice", () => {
  it("shows the customer's own note as plain text, direction following what they wrote", () => {
    renderOrder({ ...base, notes: "<b>اتركه</b> عند الجار" });
    const note = screen.getByText("<b>اتركه</b> عند الجار");
    expect(note).toHaveAttribute("dir", "auto");
    expect(note.querySelector("b")).toBeNull();
  });

  it("omits the note section when there is none", () => {
    renderOrder(base);
    expect(screen.queryByText("Your note")).not.toBeInTheDocument();
  });

  it("links to the invoice when the order has one, carrying the guest's token", () => {
    renderOrder({ ...base, invoiceNumber: "INV-000042" }, "en", "tokentokentokentoken");
    expect(screen.getByRole("link", { name: "View invoice" })).toHaveAttribute("href", "/orders/ORD-000117/invoice#t=tokentokentokentoken");
  });

  it("links to the invoice without a token for a signed-in customer", () => {
    renderOrder({ ...base, invoiceNumber: "INV-000042" });
    expect(screen.getByRole("link", { name: "View invoice" })).toHaveAttribute("href", "/orders/ORD-000117/invoice");
  });

  it("offers no invoice link for an order that has none", () => {
    renderOrder(base);
    expect(screen.queryByRole("link", { name: "View invoice" })).not.toBeInTheDocument();
  });
});

it.each(["en", "ar"] as const)("shows two gift boxes and the unit fee in %s", (locale) => {
  renderOrder({ ...base, giftWrap: { fee: "100", quantity: 2, unitFee: "50" }, total: "1005" }, locale);
  expect(screen.getByText(/2 × .*50/)).toBeInTheDocument();
});

describe("OrderView — transfer policy (stamped) vs legacy", () => {
  const stampedPayment = (overrides: Record<string, unknown> = {}): OrderDetail["payment"] =>
    ({
      method: "INSTAPAY",
      status: "AWAITING_PAYMENT",
      destination: { accountName: "Mimora", handle: "mimora@instapay" },
      policy: POLICY,
      amountReceived: "0",
      remainingBalance: "1470",
      overpaid: "0",
      proofs: [],
      ...overrides,
    }) as OrderDetail["payment"];
  const stamped = (payment: OrderDetail["payment"], status: OrderDetail["status"] = "PLACED"): OrderDetail => ({ ...base, status, total: "1470", paymentStatus: payment.status, payment });
  const partial = (overrides: Record<string, unknown> = {}) => stampedPayment({ status: "PARTIALLY_PAID", amountReceived: "500", remainingBalance: "970", proofs: [{ submittedAt: "2026-03-01T11:00:00.000Z", status: "VERIFIED", amountClaimed: "500", amountVerified: "500" }], ...overrides });
  /** Anything that talks about a deposit, a minimum, or the payment being short of / blocking confirmation. */
  const FORBIDDEN = /deposit|العربون|minimum|at least|insufficient|must be (verified|transferred)|before your order ships|لا يقل|لا يكفي|قبل شحن/i;
  const summary = () => within(screen.getByRole("heading", { name: enMessages.payment }).closest("section")!);

  it("leaves a legacy COD order exactly as before: pay on delivery, no policy rows, no amount field", () => {
    renderOrder(base);
    expect(screen.getByText("Cash on delivery")).toBeInTheDocument();
    expect(screen.queryByText(enMessages.amountReceivedLabel)).not.toBeInTheDocument();
    expect(screen.queryByText(enMessages.remainingBalanceLabel)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
  });

  it("leaves a legacy transfer order's upload as before: 'Amount to pay' is the total and there is no amount input", () => {
    renderOrder({ ...base, paymentStatus: "AWAITING_PAYMENT", payment: { method: "INSTAPAY", status: "AWAITING_PAYMENT", destination: { handle: "mimora@instapay" } } });
    expect(screen.getByText(enMessages.amountToPay)).toBeInTheDocument();
    expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
    expect(screen.getByText(enMessages.payment_AWAITING_PAYMENT, { exact: false })).toBeInTheDocument();
  });

  it("shows total 1470, received 500, remaining 970 and 'Partially paid' — and no deposit or threshold wording", () => {
    renderOrder(stamped(partial()));
    const rows = summary();
    for (const [label, value] of [[enMessages.orderTotalLabel, 1470], [enMessages.amountReceivedLabel, 500], [enMessages.remainingBalanceLabel, 970]] as const) {
      expect(rows.getByText(label).nextElementSibling).toHaveTextContent(money(String(value)));
    }
    expect(rows.getByText(enMessages.paymentStatusRowLabel).nextElementSibling).toHaveTextContent("Partially paid");
    expect(document.body.textContent).not.toMatch(FORBIDDEN);
    expect(document.body.textContent).not.toMatch(/cash on delivery|pay on delivery/i);
  });

  it("says the same in Arabic with Arabic labels and no missing key", () => {
    renderOrder(stamped(partial()), "ar");
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/\[missing/);
    for (const term of ["إجمالي الطلب", "المبلغ المستلم", "المبلغ المتبقي", "حالة الدفع", "تم استلام دفعة جزئية", "إنستاباي", formatPrice("ar", "1470", "EGP"), formatPrice("ar", "500", "EGP"), formatPrice("ar", "970", "EGP")]) expect(text).toContain(term);
    expect(text).not.toMatch(FORBIDDEN);
    expect(text).not.toContain("الدفع عند الاستلام");
  });

  it("prefills the amount with the remaining balance, LTR, decimal keyboard", () => {
    renderOrder(stamped(stampedPayment()));
    const input = screen.getByLabelText(enMessages.transferAmountLabel);
    expect(input).toHaveValue("1470");
    expect(input).toHaveAttribute("inputmode", "decimal");
    expect(input).toHaveAttribute("dir", "ltr");
  });

  it("after a partial payment, still offers another receipt, prefilled with what remains", () => {
    renderOrder(stamped(partial()));
    expect(screen.getByLabelText(enMessages.transferAmountLabel)).toHaveValue("970");
    expect(screen.getByRole("heading", { name: enMessages.uploadAnotherTitle })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: enMessages.uploadReceipt })).toBeInTheDocument();
    expect(screen.getByText(enMessages.proofStatus_VERIFIED)).toBeInTheDocument();
    expect(screen.queryByText(enMessages.payment_VERIFIED)).not.toBeInTheDocument();
  });

  it("blocks an invalid amount before any request and tells the customer", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    renderOrder(stamped(stampedPayment()));
    const input = screen.getByLabelText(enMessages.transferAmountLabel);
    await userEvent.clear(input);
    await userEvent.type(input, "10.555");
    await userEvent.click(screen.getByRole("button", { name: enMessages.uploadReceipt }));
    expect(screen.getByRole("alert")).toHaveTextContent(enMessages.transferAmountInvalid);
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("a pending receipt is under review and not counted as received", () => {
    renderOrder(stamped(stampedPayment({ status: "SUBMITTED", remainingBalance: "1470", proofs: [{ submittedAt: "2026-03-01T11:00:00.000Z", status: "SUBMITTED", amountClaimed: "500" }] })));
    expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
    expect(screen.getByText(enMessages.proofReceivedPolicyBody)).toBeInTheDocument();
    const rows = summary();
    expect(rows.getByText(enMessages.amountReceivedLabel).nextElementSibling).toHaveTextContent(money("0"));
    expect(rows.getByText(enMessages.paymentStatusRowLabel).nextElementSibling).toHaveTextContent(enMessages.payment_SUBMITTED);
    expect(rows.getByText(enMessages.remainingBalanceLabel).nextElementSibling).toHaveTextContent(money("1470"));
    expect(screen.getByText(enMessages.proofStatus_SUBMITTED)).toBeInTheDocument();
  });

  it("a second receipt waiting while the order is partially paid is under review too, and 500 stays the only counted amount", () => {
    renderOrder(stamped(partial({ proofs: [{ submittedAt: "2026-03-01T11:00:00.000Z", status: "VERIFIED", amountVerified: "500" }, { submittedAt: "2026-03-02T11:00:00.000Z", status: "SUBMITTED", amountClaimed: "970" }] })));
    expect(screen.getByText(enMessages.proofReceivedPolicyBody)).toBeInTheDocument();
    expect(summary().getByText(enMessages.amountReceivedLabel).nextElementSibling).toHaveTextContent(money("500"));
  });

  it("shows a rejected receipt's reason in the history and reopens the upload", () => {
    renderOrder(stamped(stampedPayment({ status: "REJECTED", rejectionReason: "Blurry", proofs: [{ submittedAt: "2026-03-01T11:00:00.000Z", status: "REJECTED", amountClaimed: "35", rejectionReason: "Blurry" }] })));
    expect(screen.getAllByText(/Blurry/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(enMessages.transferAmountLabel)).toBeInTheDocument();
  });

  it("is fully paid only when VERIFIED with nothing remaining, and offers no upload then", () => {
    renderOrder(stamped(stampedPayment({ status: "VERIFIED", amountReceived: "1470", remainingBalance: "0" }), "CONFIRMED"));
    expect(summary().getByText(enMessages.paymentStatusRowLabel).nextElementSibling).toHaveTextContent(enMessages.payment_PAID_IN_FULL);
    expect(summary().getByText(enMessages.remainingBalanceLabel).nextElementSibling).toHaveTextContent(money("0"));
    expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(FORBIDDEN);
  });

  it("never says fully paid for a status other than VERIFIED, even with nothing remaining", () => {
    renderOrder(stamped(stampedPayment({ status: "PARTIALLY_PAID", amountReceived: "1470", remainingBalance: "0" })));
    expect(screen.queryByText(enMessages.payment_PAID_IN_FULL, { exact: false })).not.toBeInTheDocument();
  });

  it("tolerates a backend that still sends the retired deposit fields: none is shown", () => {
    renderOrder(stamped(partial({ depositRequired: "735", depositOutstanding: "0", depositMet: true })));
    expect(document.body.textContent).not.toContain("735");
    expect(document.body.textContent).not.toMatch(FORBIDDEN);
  });

  it("offers no upload on a cancelled stamped order", () => {
    renderOrder(stamped(stampedPayment(), "CANCELLED"));
    expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
  });

  it("notes an overpayment", () => {
    renderOrder(stamped(stampedPayment({ status: "VERIFIED", amountReceived: "1500", remainingBalance: "0", overpaid: "30" })));
    expect(screen.getByText(/more than your order total/)).toBeInTheDocument();
  });
});

describe("OrderView — an order edited by staff", () => {
  const LONG_AR = "اكتبوا على البطاقة: كل سنة وأنتِ طيبة يا ماما — with love from Youssef & Mona، ".repeat(6).trim();
  const edited: OrderDetail = {
    ...base,
    lines: [
      base.lines[0]!,
      { lineNumber: 2, orderLineId: "l2", productId: "p2", variantId: "v2", sku: "BOX-2", productName: "صندوق ورد", variantDescription: "أحمر", quantity: 2, unitPrice: "300", lineTotal: "600", note: "بدون شريطة — no ribbon please", imageUrl: "https://img.example/box.png" },
    ],
    subtotal: "640",
    discount: "0",
    giftWrap: { fee: "100", quantity: 2, unitFee: "50" },
    total: "770",
    giftMessage: LONG_AR,
    fulfilment: { ...base.fulfilment, deliveryInstructions: "الدور الثالث، اتصل قبل الوصول (call first) " + "x".repeat(60) },
    timeline: [
      { type: "ORDER_PLACED", at: "2026-03-01T10:00:00.000Z" },
      { type: "ORDER_EDITED", at: "2026-03-01T12:00:00.000Z" },
    ],
  };
  const lineItem = (name: string) => screen.getByText(name).closest("li")!;

  it.each(["en", "ar"] as const)("renders the edited lines, image, note, gift message, instructions, totals and timeline in %s", (locale) => {
    const messages = locale === "ar" ? arMessages : enMessages;
    renderOrder(edited, locale);
    const added = within(lineItem("صندوق ورد"));
    expect(added.getByTestId("order-line-thumb").querySelector("img")).toHaveAttribute("src", "https://img.example/box.png");
    expect(added.getByTestId("order-line-note")).toHaveTextContent("بدون شريطة — no ribbon please");
    expect(added.getByTestId("order-line-note")).toHaveAttribute("dir", "auto");
    // A line without a picture keeps the same box, with a placeholder.
    expect(within(lineItem("Shirt")).getByTestId("order-line-thumb-placeholder")).toBeInTheDocument();
    expect(within(lineItem("Shirt")).queryByTestId("order-line-note")).not.toBeInTheDocument();

    const gift = screen.getByRole("heading", { name: messages.orderDocs.giftMessage }).parentElement!;
    expect(within(gift).getByText(LONG_AR)).toHaveAttribute("dir", "auto");
    expect(within(gift).getByText(LONG_AR).className).toMatch(/break-words/);
    const instructions = screen.getByRole("heading", { name: messages.orderDocs.deliveryInstructions }).parentElement!;
    expect(instructions).toHaveTextContent("call first");
    expect(within(instructions).getByText(/call first/)).toHaveAttribute("dir", "auto");

    // The totals are exactly what the server returned: no discount row, a gift wrap row, the delivery fee, the total.
    expect(screen.queryByText(messages.discount)).not.toBeInTheDocument();
    expect(screen.getByText(messages.giftWrapRow, { exact: false })).toBeInTheDocument();
    const total = screen.getByText(messages.total).nextElementSibling!;
    expect(total.textContent?.replace(/\s/g, " ")).toBe(formatPrice(locale, "770", "EGP").replace(/\s/g, " "));

    expect(screen.getByText(messages.timeline_ORDER_EDITED)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\[missing/);
  });

  it("words the ORDER_EDITED timeline event for the customer in both languages", () => {
    const en = renderOrder(edited, "en");
    expect(screen.getByText("Order updated by the store")).toBeInTheDocument();
    en.unmount();
    renderOrder(edited, "ar");
    expect(screen.getByText("تم تحديث الطلب من المتجر")).toBeInTheDocument();
  });

  it("shows a discount that appears, and drops it when it disappears", () => {
    const withDiscount = renderOrder({ ...base, discount: "10", total: "60" });
    expect(screen.getByText(enMessages.discount).nextElementSibling).toHaveTextContent(money("10"));
    withDiscount.unmount();
    renderOrder({ ...base, discount: "0.00" });
    expect(screen.queryByText(enMessages.discount)).not.toBeInTheDocument();
  });

  it("shows the delivery as free for a fee of 0 (also written 0.00), and the fee when there is one", () => {
    const free = renderOrder({ ...base, fulfilment: { ...base.fulfilment, fee: "0.00" }, total: "40" });
    expect(screen.getByText(enMessages.delivery).nextElementSibling).toHaveTextContent(enMessages.free);
    free.unmount();
    renderOrder(base);
    expect(screen.getByText(enMessages.delivery).nextElementSibling).toHaveTextContent(money("30"));
  });

  it("shows no gift wrap row when the edit removed it", () => {
    renderOrder(base);
    expect(screen.queryByText(enMessages.giftWrapRow, { exact: false })).not.toBeInTheDocument();
  });

  it("renders nothing for the new fields when they are absent", () => {
    const { container } = renderOrder(base);
    expect(screen.queryByText(enMessages.orderDocs.giftMessage)).not.toBeInTheDocument();
    expect(screen.queryByText(enMessages.orderDocs.deliveryInstructions)).not.toBeInTheDocument();
    expect(screen.queryByTestId("order-line-note")).not.toBeInTheDocument();
    expect(container.querySelector("[data-testid='order-line-thumb'] img")).toBeNull();
    expect(screen.getByTestId("order-line-thumb-placeholder")).toBeInTheDocument();
  });

  describe("payment after an edit", () => {
    const stamped = (total: string, payment: Record<string, unknown>): OrderDetail => ({
      ...base,
      status: "CONFIRMED",
      total,
      paymentStatus: payment.status as OrderDetail["paymentStatus"],
      payment: { method: "INSTAPAY", destination: { accountName: "Mimora", handle: "mimora@instapay" }, policy: POLICY, proofs: [], overpaid: "0", ...payment } as unknown as OrderDetail["payment"],
    });
    const rows = () => within(screen.getByRole("heading", { name: enMessages.payment }).closest("section")!);

    it("grows the order to 1200 with 500 received: 700 remains, no deposit wording, and another receipt can be uploaded", () => {
      renderOrder(stamped("1200", { status: "PARTIALLY_PAID", amountReceived: "500", remainingBalance: "700", proofs: [{ submittedAt: "2026-03-01T11:00:00.000Z", status: "VERIFIED", amountVerified: "500" }] }));
      expect(rows().getByText(enMessages.orderTotalLabel).nextElementSibling).toHaveTextContent(money("1200"));
      expect(rows().getByText(enMessages.amountReceivedLabel).nextElementSibling).toHaveTextContent(money("500"));
      expect(rows().getByText(enMessages.remainingBalanceLabel).nextElementSibling).toHaveTextContent(money("700"));
      expect(rows().getByText(enMessages.paymentStatusRowLabel).nextElementSibling).toHaveTextContent("Partially paid");
      expect(screen.getByLabelText(enMessages.transferAmountLabel)).toHaveValue("700");
      expect(screen.getByRole("button", { name: enMessages.uploadReceipt })).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/deposit|العربون/i);
    });

    it("an edit that shrinks the order below what was received shows the overpayment", () => {
      renderOrder(stamped("400", { status: "VERIFIED", amountReceived: "500", remainingBalance: "0", overpaid: "100" }));
      expect(rows().getByText(enMessages.remainingBalanceLabel).nextElementSibling).toHaveTextContent(money("0"));
      expect(screen.getByText(/more than your order total/)).toBeInTheDocument();
      expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
    });

    it("an edit that lands exactly on what was received is paid in full, with no upload", () => {
      renderOrder(stamped("500", { status: "VERIFIED", amountReceived: "500", remainingBalance: "0" }));
      expect(rows().getByText(enMessages.paymentStatusRowLabel).nextElementSibling).toHaveTextContent(enMessages.payment_PAID_IN_FULL);
      expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
    });
  });
});

describe("OrderView — what happens next", () => {
  it("tells a stamped order to upload a receipt; a legacy order keeps its message", () => {
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <NextIntlClientProvider locale="en" messages={{ common: enMessages }}>
          <StoreProvider value={{ currency: "EGP", timeZone: "Africa/Cairo", storeName: { ar: "", en: "" }, allowVisitorGround: false }}>
            <OrderDetailView order={{ ...base, payment: { method: "INSTAPAY", status: "AWAITING_PAYMENT", policy: POLICY, amountReceived: "0", remainingBalance: "70", overpaid: "0", proofs: [] } }} justPlaced taxMode={null} />
          </StoreProvider>
        </NextIntlClientProvider>
      </QueryClientProvider>
    );
    expect(screen.getByText(enMessages.whatNextPolicyBody)).toBeInTheDocument();
    unmount();
    renderOrder(base);
    expect(screen.queryByText(enMessages.whatNextPolicyBody)).not.toBeInTheDocument();
  });
});

describe("OrderView — custom lines", () => {
  const custom = (over: Partial<OrderDetail["lines"][number]> = {}): OrderDetail["lines"][number] => ({
    lineNumber: 2,
    orderLineId: "l2",
    kind: "CUSTOM",
    customName: { ar: "بطاقة هدية", en: "Gift card" },
    productName: "Gift card",
    variantDescription: "For Mona",
    quantity: 2,
    unitPrice: "100",
    lineTotal: "200",
    note: "Wrap please",
    ...over,
  });
  const withCustom = (line = custom()): OrderDetail => ({ ...base, lines: [...base.lines, line] });

  it("shows the English name, description, note, price, badge and no image, SKU or link", () => {
    const { container } = renderOrder(withCustom(), "en");
    const row = screen.getByText("Gift card").closest("li")!;
    expect(within(row).getByTestId("custom-line-badge")).toHaveTextContent("Custom item");
    expect(within(row).getByText("For Mona")).toBeInTheDocument();
    expect(within(row).getByTestId("order-line-note")).toHaveTextContent("Wrap please");
    expect(row).toHaveTextContent(money("100"));
    expect(row).toHaveTextContent(money("200"));
    expect(row.querySelector("img")).toBeNull();
    expect(row.querySelector("a")).toBeNull();
    expect(within(row).getByTestId("order-line-thumb-placeholder")).toBeInTheDocument();
    expect(container.textContent).not.toContain("undefined");
  });

  it("shows the picture the store gave it, even a link on any host, and falls back to the placeholder when it fails", () => {
    renderOrder(withCustom(custom({ imageUrl: "https://shop.example.org/gift-card.png" })), "ar");
    const row = screen.getByText("بطاقة هدية").closest("li")!;
    const img = row.querySelector("img")!;
    expect(img).toHaveAttribute("src", "https://shop.example.org/gift-card.png");
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    fireEvent.error(img);
    expect(row.querySelector("img")).toBeNull();
    expect(within(row).getByTestId("order-line-thumb-placeholder")).toBeInTheDocument();
  });

  it("uses the Arabic name and badge in the Arabic page", () => {
    renderOrder(withCustom(), "ar");
    const row = screen.getByText("بطاقة هدية").closest("li")!;
    expect(within(row).getByTestId("custom-line-badge")).toHaveTextContent("منتج مخصص");
  });

  it("falls back to the other language, then to productName", () => {
    renderOrder(withCustom(custom({ customName: { en: "Only English" }, productName: "PN" })), "ar");
    expect(screen.getByText("Only English")).toBeInTheDocument();
    renderOrder(withCustom(custom({ lineNumber: 3, customName: undefined, productName: "Fallback name" })), "en");
    expect(screen.getByText("Fallback name")).toBeInTheDocument();
  });

  it("keeps a long mixed Arabic and Latin name wrapping with automatic direction", () => {
    const name = "بطاقة هدية مخصصة جداً Premium-Gift-Card-With-An-Extremely-Long-Unbroken-Name-0123456789 للعميل";
    renderOrder(withCustom(custom({ customName: { ar: name }, productName: name })), "ar");
    const el = screen.getByText(name);
    expect(el).toHaveAttribute("dir", "auto");
    expect(el.className).toContain("break-words");
  });

  it("leaves a catalog line without a badge", () => {
    renderOrder(base, "en");
    expect(screen.queryByTestId("custom-line-badge")).toBeNull();
  });
});
