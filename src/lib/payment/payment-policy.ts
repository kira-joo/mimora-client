import type { OrderDetail, OrderStatus, PaymentStatus, PolicyPaymentFields } from "@/lib/api/types";

/*
 * The storefront's reading of the deposit payment policy. The server owns the
 * policy — it decides the deposit, counts verified money and enforces every gate
 * (this app never computes a price or a deposit, CLAUDE.md non-negotiable 3).
 * What lives here is presentation only: which methods are offered, which labels
 * are honest, and which controls a given state shows. Pure, so it is tested
 * without a browser, and legacy (unstamped) orders are one explicit branch.
 */

/** The only methods a new order can be placed with. The server enforces it; this is defence in depth, so COD is never offered. */
export const CHECKOUT_PAYMENT_METHODS = ["INSTAPAY", "VODAFONE_CASH"] as const;

/** Methods a shopper may choose today: the two accepted keys, and only if the server says they take proof (a method without proof cannot place an order). */
export function acceptedPaymentMethods<T extends { method: string; requiresProof?: boolean }>(methods: T[]): T[] {
  return methods.filter((candidate) => (CHECKOUT_PAYMENT_METHODS as readonly string[]).includes(candidate.method) && candidate.requiresProof !== false);
}

/** A stamped order carries `payment.policy`; a legacy one never does and keeps its legacy rendering. */
export function isPolicyPayment(payment: { policy?: string }): boolean {
  return typeof payment.policy === "string" && payment.policy.length > 0;
}

/** The payment with its stamped fields typed in, or null for a legacy order. */
export function policyPayment<P extends { policy?: string }>(payment: P): (P & PolicyPaymentFields) | null {
  return isPolicyPayment(payment) ? (payment as P & PolicyPaymentFields) : null;
}

/** Whether a decimal string is strictly greater than zero. String-based — money is never a float. */
export function isPositiveAmount(value: string | undefined | null): boolean {
  return typeof value === "string" && /^\d+(\.\d+)?$/.test(value.trim()) && /[1-9]/.test(value);
}

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/**
 * What the customer typed as the transferred amount, as the decimal string the server wants — or null when it is not
 * a positive amount with at most two decimal places. Arabic-Indic digits and the Arabic decimal separator are accepted
 * (an Arabic keyboard types them); the value sent is always Western digits.
 */
export function parseTransferAmount(raw: string): string | null {
  const normalised = raw
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٫]/g, ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalised)) return null;
  return isPositiveAmount(normalised) ? normalised : null;
}

/** The translation key suffix (`payment_<key>`) for where an order's payment stands. */
export type PaymentLabelKey = PaymentStatus | "PAID_IN_FULL";

/**
 * The honest label. Legacy orders keep their status word ("Paid" for VERIFIED). A stamped order is only ever "Paid in
 * full" when nothing remains; money received short of the total reads "Partially paid" whatever the status says.
 */
export function paymentLabelKey(payment: { status: PaymentStatus; policy?: string; remainingBalance?: string }): PaymentLabelKey {
  if (!isPolicyPayment(payment)) return payment.status;
  if (payment.status === "VERIFIED") return isPositiveAmount(payment.remainingBalance) ? "PARTIALLY_PAID" : "PAID_IN_FULL";
  return payment.status;
}

/** Statuses a customer may upload a (further) receipt in. SUBMITTED waits for review; VERIFIED, REFUNDED are closed. */
const UPLOADABLE: ReadonlySet<PaymentStatus> = new Set<PaymentStatus>(["AWAITING_PAYMENT", "REJECTED", "PARTIALLY_PAID"]);

export type DepositNote = "verifiedConfirmable" | "verified" | "notVerified";

export interface PolicyPanelState {
  /** A receipt may be uploaded now. */
  canUpload: boolean;
  /** A receipt is waiting for staff review (upload alone confirms nothing). */
  underReview: boolean;
  /** What the amount input starts with: the deposit still outstanding, else the remaining balance. */
  defaultAmount: string;
  showDepositOutstanding: boolean;
  showOverpaid: boolean;
  /** Remind the customer the balance is due before shipping. */
  showBalanceNote: boolean;
  /** The deposit is verified and a balance remains — the next payment is the balance, not the deposit. */
  payingBalance: boolean;
  /** Honest deposit state; null once it is moot (cancelled order). */
  depositNote: DepositNote | null;
}

type PanelOrder = { status: OrderStatus; payment: OrderDetail["payment"] };

/** The stamped-order payment state, or null for a legacy order (which renders exactly as before). */
export function policyPanelState(order: PanelOrder): PolicyPanelState | null {
  const policy = policyPayment(order.payment);
  if (!policy) return null;
  const cancelled = order.status === "CANCELLED";
  const hasBalance = isPositiveAmount(policy.remainingBalance);
  const hasOutstanding = isPositiveAmount(policy.depositOutstanding);
  return {
    canUpload: !cancelled && UPLOADABLE.has(policy.status),
    underReview: !cancelled && policy.status === "SUBMITTED",
    defaultAmount: hasOutstanding ? policy.depositOutstanding : hasBalance ? policy.remainingBalance : "",
    showDepositOutstanding: hasOutstanding,
    showOverpaid: isPositiveAmount(policy.overpaid),
    showBalanceNote: !cancelled && hasBalance && policy.status !== "REFUNDED",
    payingBalance: policy.depositMet && hasBalance,
    depositNote: cancelled ? null : policy.depositMet ? (order.status === "PLACED" ? "verifiedConfirmable" : "verified") : "notVerified",
  };
}
