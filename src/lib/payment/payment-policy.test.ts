import { describe, expect, it } from "vitest";
import type { OrderDetail, PaymentStatus, PolicyPaymentFields } from "@/lib/api/types";
import { acceptedPaymentMethods, isPolicyPayment, isPositiveAmount, parseTransferAmount, paymentLabelKey, policyPanelState } from "./payment-policy";

const stamped = (overrides: Partial<PolicyPaymentFields> & { status?: PaymentStatus } = {}): OrderDetail["payment"] => ({
  method: "INSTAPAY",
  status: "AWAITING_PAYMENT",
  policy: "TRANSFER_RECEIPT_V1",
  amountReceived: "0",
  remainingBalance: "102",
  overpaid: "0",
  proofs: [],
  ...overrides,
});
const legacy = (status: PaymentStatus = "NOT_REQUIRED"): OrderDetail["payment"] => ({ method: "COD", status });

describe("acceptedPaymentMethods — COD is never offered to a new order", () => {
  const row = (method: string, requiresProof = true) => ({ method, order: 0, requiresProof });
  it("keeps only InstaPay and Vodafone Cash, in the given order", () => {
    expect(acceptedPaymentMethods([row("COD", false), row("VODAFONE_CASH"), row("WALLET"), row("INSTAPAY")]).map((m) => m.method)).toEqual(["VODAFONE_CASH", "INSTAPAY"]);
  });
  it("drops COD even when the API returned it enabled and requiring proof", () => {
    expect(acceptedPaymentMethods([row("COD", true)])).toEqual([]);
  });
  it("drops an accepted key the server marks as not requiring proof (it could not place an order)", () => {
    expect(acceptedPaymentMethods([row("INSTAPAY", false)])).toEqual([]);
  });
});

describe("amounts", () => {
  it("isPositiveAmount is string-based and strict", () => {
    expect(["55", "0.01", "102.50"].map(isPositiveAmount)).toEqual([true, true, true]);
    expect(["0", "0.00", "", "-5", "abc", "5.", undefined, null].map((v) => isPositiveAmount(v as string))).toEqual([false, false, false, false, false, false, false, false]);
  });
  it("parseTransferAmount accepts > 0 with at most two decimals", () => {
    expect(parseTransferAmount("55")).toBe("55");
    expect(parseTransferAmount(" 55.5 ")).toBe("55.5");
    expect(parseTransferAmount("0.01")).toBe("0.01");
  });
  it("rejects zero, negatives, three decimals, text and empty", () => {
    for (const bad of ["", "0", "0.00", "-1", "1.234", "1,5", "abc", "1e3", "."]) expect(parseTransferAmount(bad)).toBeNull();
  });
  it("normalises Arabic-Indic digits and the Arabic decimal separator to Western digits", () => {
    expect(parseTransferAmount("٥٥")).toBe("55");
    expect(parseTransferAmount("١٠٢٫٥٠")).toBe("102.50");
    expect(parseTransferAmount("٠٫٠٠")).toBeNull();
  });
});

describe("isPolicyPayment — the one switch between stamped and legacy", () => {
  it("is true only with a policy", () => {
    expect(isPolicyPayment(stamped())).toBe(true);
    expect(isPolicyPayment(legacy())).toBe(false);
    expect(isPolicyPayment({ policy: "" })).toBe(false);
  });
});

describe("paymentLabelKey", () => {
  it("leaves legacy orders exactly as stored (VERIFIED stays 'Paid', NOT_REQUIRED stays 'Pay on delivery')", () => {
    for (const status of ["NOT_REQUIRED", "AWAITING_PAYMENT", "SUBMITTED", "VERIFIED", "REJECTED", "REFUNDED"] as const) expect(paymentLabelKey(legacy(status))).toBe(status);
  });
  it("labels a stamped partial payment 'partially paid', never 'paid'", () => {
    expect(paymentLabelKey(stamped({ status: "PARTIALLY_PAID", amountReceived: "55", remainingBalance: "47" }))).toBe("PARTIALLY_PAID");
  });
  it("says 'paid in full' only for VERIFIED with nothing remaining", () => {
    expect(paymentLabelKey(stamped({ status: "VERIFIED", amountReceived: "102", remainingBalance: "0" }))).toBe("PAID_IN_FULL");
  });
  it("never says paid when a balance remains, even if the status claims VERIFIED", () => {
    expect(paymentLabelKey(stamped({ status: "VERIFIED", remainingBalance: "10" }))).toBe("PARTIALLY_PAID");
  });
  it("does not say 'paid in full' for a non-VERIFIED status with nothing remaining", () => {
    expect(paymentLabelKey(stamped({ status: "PARTIALLY_PAID", amountReceived: "102", remainingBalance: "0" }))).toBe("PARTIALLY_PAID");
  });
  it("passes the other stamped statuses through", () => {
    expect(paymentLabelKey(stamped({ status: "SUBMITTED" }))).toBe("SUBMITTED");
    expect(paymentLabelKey(stamped({ status: "REJECTED" }))).toBe("REJECTED");
    expect(paymentLabelKey(stamped({ status: "REFUNDED" }))).toBe("REFUNDED");
  });
});

describe("policyPanelState", () => {
  const order = (payment: OrderDetail["payment"], status: OrderDetail["status"] = "PLACED") => ({ status, payment });

  it("is null for a legacy order — it renders as it always did", () => {
    expect(policyPanelState(order(legacy()))).toBeNull();
    expect(policyPanelState(order(legacy("AWAITING_PAYMENT")))).toBeNull();
  });

  it("awaiting payment: upload allowed, amount prefilled with the remaining balance, nothing received", () => {
    expect(policyPanelState(order(stamped()))).toEqual({ canUpload: true, underReview: false, defaultAmount: "102", showOverpaid: false, hasReceived: false });
  });

  it("submitted: no upload, under review", () => {
    expect(policyPanelState(order(stamped({ status: "SUBMITTED" })))).toMatchObject({ canUpload: false, underReview: true });
  });

  it("a pending receipt beside a partial payment is under review, while a further upload stays open", () => {
    const pending = [{ submittedAt: "2026-03-02T11:00:00.000Z", status: "SUBMITTED" as const, amountClaimed: "47" }];
    expect(policyPanelState(order(stamped({ status: "PARTIALLY_PAID", amountReceived: "55", remainingBalance: "47", proofs: pending })))).toMatchObject({ canUpload: true, underReview: true, hasReceived: true });
  });

  it("rejected: upload allowed again", () => {
    expect(policyPanelState(order(stamped({ status: "REJECTED" })))?.canUpload).toBe(true);
  });

  it("partially paid: another upload allowed, prefilled with the remaining balance", () => {
    expect(policyPanelState(order(stamped({ status: "PARTIALLY_PAID", amountReceived: "55", remainingBalance: "47" })))).toMatchObject({ canUpload: true, defaultAmount: "47", hasReceived: true, underReview: false });
  });

  it("verified in full, refunded: no upload and no prefill", () => {
    expect(policyPanelState(order(stamped({ status: "VERIFIED", amountReceived: "102", remainingBalance: "0" })))).toMatchObject({ canUpload: false, defaultAmount: "" });
    expect(policyPanelState(order(stamped({ status: "REFUNDED" })))?.canUpload).toBe(false);
  });

  it("a cancelled order never offers an upload or a review wait", () => {
    for (const status of ["AWAITING_PAYMENT", "REJECTED", "PARTIALLY_PAID", "SUBMITTED"] as const) {
      expect(policyPanelState(order(stamped({ status }), "CANCELLED"))).toMatchObject({ canUpload: false, underReview: false });
    }
  });

  it("flags an overpayment", () => {
    expect(policyPanelState(order(stamped({ status: "VERIFIED", overpaid: "3", remainingBalance: "0" })))?.showOverpaid).toBe(true);
    expect(policyPanelState(order(stamped()))?.showOverpaid).toBe(false);
  });
});
