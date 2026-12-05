import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import arMessages from "@/i18n/locales/ar/common.json";
import enMessages from "@/i18n/locales/en/common.json";
import type { Quote } from "@/lib/api/types";
import { StoreProvider } from "@/components/providers/store-context";

vi.mock("@/i18n/navigation", () => ({ Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

import { DepositNotice } from "./checkout-view";

function renderNotice(q: Partial<Quote> | undefined, locale: "en" | "ar" = "en") {
  return render(
    <NextIntlClientProvider locale={locale} messages={{ common: locale === "ar" ? arMessages : enMessages }}>
      <StoreProvider value={{ currency: "EGP", timeZone: "Africa/Cairo", storeName: { ar: "", en: "" }, allowVisitorGround: false }}>
        <DepositNotice quote={q as Quote | undefined} />
      </StoreProvider>
    </NextIntlClientProvider>
  );
}

describe("checkout deposit notice", () => {
  it("shows the server's deposit (formatted, never computed here) with the approved copy once the total is final", () => {
    renderNotice({ shippingPending: false, depositRequired: "55", total: "102" });
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("To confirm your order, transfer a deposit of at least");
    expect(note).toHaveTextContent("55");
    expect(note).toHaveTextContent("InstaPay or Vodafone Cash");
    expect(note).toHaveTextContent("confirmed after our team verifies the payment");
    expect(note).not.toHaveTextContent(/cash on delivery/i);
  });

  it("shows the hint, not an amount, while delivery is unpriced or the server sent no deposit", () => {
    for (const q of [undefined, { shippingPending: true, depositRequired: null }, { shippingPending: true, depositRequired: "55" }, { shippingPending: false, depositRequired: null }, { shippingPending: false }]) {
      const { unmount } = renderNotice(q);
      expect(screen.getByRole("note")).toHaveTextContent(enMessages.checkoutDepositPending);
      unmount();
    }
  });

  it("is the approved Arabic copy", () => {
    renderNotice({ shippingPending: false, depositRequired: "55", total: "102" }, "ar");
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("لتأكيد طلبك، يجب تحويل عربون لا يقل عن");
    expect(note).toHaveTextContent("إنستاباي أو فودافون كاش");
  });
});
