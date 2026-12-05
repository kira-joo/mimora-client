import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import arMessages from "@/i18n/locales/ar/common.json";
import enMessages from "@/i18n/locales/en/common.json";
import type { OrderDetail } from "@/lib/api/types";
import { StoreProvider } from "@/components/providers/store-context";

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

describe("OrderView — deposit policy (stamped) vs legacy", () => {
  const stampedPayment = (overrides: Record<string, unknown> = {}): OrderDetail["payment"] =>
    ({
      method: "INSTAPAY",
      status: "AWAITING_PAYMENT",
      destination: { accountName: "Mimora", handle: "mimora@instapay" },
      policy: "DEPOSIT_50_V1",
      depositRequired: "35",
      amountReceived: "0",
      depositOutstanding: "35",
      remainingBalance: "70",
      overpaid: "0",
      depositMet: false,
      proofs: [],
      ...overrides,
    }) as OrderDetail["payment"];
  const stamped = (payment: OrderDetail["payment"], status: OrderDetail["status"] = "PLACED"): OrderDetail => ({ ...base, status, paymentStatus: payment.status, payment });

  it("leaves a legacy COD order exactly as before: pay on delivery, no deposit rows, no amount field", () => {
    renderOrder(base);
    expect(screen.getByText("Cash on delivery")).toBeInTheDocument();
    expect(screen.queryByText(enMessages.depositRequiredLabel)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
  });

  it("leaves a legacy transfer order's upload as before: 'Amount to pay' is the total and there is no amount input", () => {
    renderOrder({ ...base, paymentStatus: "AWAITING_PAYMENT", payment: { method: "INSTAPAY", status: "AWAITING_PAYMENT", destination: { handle: "mimora@instapay" } } });
    expect(screen.getByText(enMessages.amountToPay)).toBeInTheDocument();
    expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
    expect(screen.getByText(enMessages.payment_AWAITING_PAYMENT, { exact: false })).toBeInTheDocument();
  });

  it("shows total, deposit, received and remaining for a stamped order, with the balance note and no cash wording", () => {
    renderOrder(stamped(stampedPayment()));
    for (const label of [enMessages.orderTotalLabel, enMessages.depositRequiredLabel, enMessages.amountReceivedLabel, enMessages.remainingBalanceLabel, enMessages.depositOutstandingLabel]) expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText(enMessages.remainingBalanceNote)).toBeInTheDocument();
    expect(screen.getByText(enMessages.depositNotVerified.replace("{deposit}", "EGP 35"), { exact: false })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/cash on delivery|pay on delivery/i);
  });

  it("prefills the amount with the deposit outstanding, LTR, decimal keyboard", () => {
    renderOrder(stamped(stampedPayment()));
    const input = screen.getByLabelText(enMessages.transferAmountLabel);
    expect(input).toHaveValue("35");
    expect(input).toHaveAttribute("inputmode", "decimal");
    expect(input).toHaveAttribute("dir", "ltr");
  });

  it("prefills the remaining balance once the deposit is verified, and says the deposit is verified and the order can be confirmed", () => {
    renderOrder(stamped(stampedPayment({ status: "PARTIALLY_PAID", amountReceived: "35", depositOutstanding: "0", remainingBalance: "35", depositMet: true, proofs: [{ submittedAt: "2026-03-01T11:00:00.000Z", status: "VERIFIED", amountClaimed: "35", amountVerified: "35" }] })));
    expect(screen.getByLabelText(enMessages.transferAmountLabel)).toHaveValue("35");
    expect(screen.getByText(enMessages.depositVerifiedConfirmable)).toBeInTheDocument();
    expect(screen.getByText(enMessages.payment_PARTIALLY_PAID, { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(enMessages.payment_VERIFIED)).not.toBeInTheDocument();
    expect(screen.getByText(enMessages.proofStatus_VERIFIED)).toBeInTheDocument();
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

  it("offers no upload while a receipt is under review, and says upload alone does not confirm the order", () => {
    renderOrder(stamped(stampedPayment({ status: "SUBMITTED", proofs: [{ submittedAt: "2026-03-01T11:00:00.000Z", status: "SUBMITTED", amountClaimed: "35" }] })));
    expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
    expect(screen.getByText(enMessages.proofReceivedPolicyBody)).toBeInTheDocument();
  });

  it("shows a rejected receipt's reason in the history and reopens the upload", () => {
    renderOrder(stamped(stampedPayment({ status: "REJECTED", rejectionReason: "Blurry", proofs: [{ submittedAt: "2026-03-01T11:00:00.000Z", status: "REJECTED", amountClaimed: "35", rejectionReason: "Blurry" }] })));
    expect(screen.getAllByText(/Blurry/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(enMessages.transferAmountLabel)).toBeInTheDocument();
  });

  it("says 'paid in full' only when nothing remains, and offers no upload then", () => {
    renderOrder(stamped(stampedPayment({ status: "VERIFIED", amountReceived: "105", depositOutstanding: "0", remainingBalance: "0", depositMet: true }), "CONFIRMED"));
    expect(screen.getByText(enMessages.payment_PAID_IN_FULL, { exact: false })).toBeInTheDocument();
    expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
    expect(screen.queryByText(enMessages.remainingBalanceNote)).not.toBeInTheDocument();
  });

  it("offers no upload on a cancelled stamped order", () => {
    renderOrder(stamped(stampedPayment(), "CANCELLED"));
    expect(screen.queryByLabelText(enMessages.transferAmountLabel)).not.toBeInTheDocument();
  });

  it("notes an overpayment", () => {
    renderOrder(stamped(stampedPayment({ status: "VERIFIED", amountReceived: "110", depositOutstanding: "0", remainingBalance: "0", overpaid: "5", depositMet: true })));
    expect(screen.getByText(/more than your order total/)).toBeInTheDocument();
  });

  it("renders in Arabic with every term and no missing key", () => {
    renderOrder(stamped(stampedPayment({ status: "PARTIALLY_PAID", amountReceived: "35", depositOutstanding: "0", remainingBalance: "35", depositMet: true })), "ar");
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/\[missing/);
    for (const term of ["العربون المطلوب", "المبلغ المستلم", "المبلغ المتبقي", "مدفوع جزئيًا", "إنستاباي"]) expect(text).toContain(term);
    expect(text).not.toContain("الدفع عند الاستلام");
  });
});

describe("OrderView — what happens next", () => {
  it("tells a stamped order to pay the deposit and upload a receipt; a legacy order keeps its message", () => {
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <NextIntlClientProvider locale="en" messages={{ common: enMessages }}>
          <StoreProvider value={{ currency: "EGP", timeZone: "Africa/Cairo", storeName: { ar: "", en: "" }, allowVisitorGround: false }}>
            <OrderDetailView order={{ ...base, payment: { method: "INSTAPAY", status: "AWAITING_PAYMENT", policy: "DEPOSIT_50_V1", depositRequired: "35", amountReceived: "0", depositOutstanding: "35", remainingBalance: "70", overpaid: "0", depositMet: false, proofs: [] } }} justPlaced taxMode={null} />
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
