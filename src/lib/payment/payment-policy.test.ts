import { describe, expect, it } from "vitest";
import type { OrderDetail, PaymentStatus, PolicyPaymentFields } from "@/lib/api/types";
import { acceptedPaymentMethods, isPolicyPayment, isPositiveAmount, parseTransferAmount, paymentLabelKey, policyPanelState } from "./payment-policy";

const stamped = (overrides: Partial<PolicyPaymentFields> & { status?: PaymentStatus } = {}): OrderDetail["payment"] => ({
  method: "INSTAPAY",
  status: "AWAITING_PAYMENT",
  policy: "DEPOSIT_50_V1",
  depositRequired: "55",
  amountReceived: "0",
  depositOutstanding: "55",
  remainingBalance: "102",
  overpaid: "0",
  depositMet: false,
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
  it("says 'paid in full' only when nothing remains", () => {
    expect(paymentLabelKey(stamped({ status: "VERIFIED", amountReceived: "102", remainingBalance: "0" }))).toBe("PAID_IN_FULL");
  });
  it("never says paid when a balance remains, even if the status claims VERIFIED", () => {
    expect(paymentLabelKey(stamped({ status: "VERIFIED", remainingBalance: "10" }))).toBe("PARTIALLY_PAID");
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

  it("awaiting payment: upload allowed, amount prefilled with the deposit outstanding, deposit not verified", () => {
    expect(policyPanelState(order(stamped()))).toMatchObject({ canUpload: true, underReview: false, defaultAmount: "55", showDepositOutstanding: true, payingBalance: false, depositNote: "notVerified", showBalanceNote: true });
  });

  it("submitted: no upload, under review", () => {
    expect(policyPanelState(order(stamped({ status: "SUBMITTED" })))).toMatchObject({ canUpload: false, underReview: true });
  });

  it("rejected: upload allowed again", () => {
    expect(policyPanelState(order(stamped({ status: "REJECTED" })))?.canUpload).toBe(true);
  });

  it("partially paid after the deposit: upload allowed, prefilled with the remaining balance, deposit verified and confirmable", () => {
    const state = policyPanelState(order(stamped({ status: "PARTIALLY_PAID", amountReceived: "55", depositOutstanding: "0", remainingBalance: "47", depositMet: true })));
    expect(state).toMatchObject({ canUpload: true, defaultAmount: "47", showDepositOutstanding: false, payingBalance: true, depositNote: "verifiedConfirmable", showBalanceNote: true });
  });

  it("deposit verified on an order already past PLACED reads 'verified', not 'can be confirmed'", () => {
    expect(policyPanelState(order(stamped({ status: "PARTIALLY_PAID", depositMet: true, depositOutstanding: "0", remainingBalance: "47" }), "PROCESSING"))?.depositNote).toBe("verified");
  });

  it("verified in full, refunded: no upload, no balance note", () => {
    const full = policyPanelState(order(stamped({ status: "VERIFIED", amountReceived: "102", depositOutstanding: "0", remainingBalance: "0", depositMet: true })));
    expect(full).toMatchObject({ canUpload: false, showBalanceNote: false, defaultAmount: "" });
    expect(policyPanelState(order(stamped({ status: "REFUNDED" })))).toMatchObject({ canUpload: false, showBalanceNote: false });
  });

  it("a cancelled order never offers an upload, a review wait, a balance reminder or a deposit note", () => {
    for (const status of ["AWAITING_PAYMENT", "REJECTED", "PARTIALLY_PAID", "SUBMITTED"] as const) {
      expect(policyPanelState(order(stamped({ status }), "CANCELLED"))).toMatchObject({ canUpload: false, underReview: false, showBalanceNote: false, depositNote: null });
    }
  });

  it("flags an overpayment", () => {
    expect(policyPanelState(order(stamped({ status: "VERIFIED", overpaid: "3", remainingBalance: "0" })))?.showOverpaid).toBe(true);
    expect(policyPanelState(order(stamped()))?.showOverpaid).toBe(false);
  });
});
