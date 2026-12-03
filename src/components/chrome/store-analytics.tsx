"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

export function withoutPrivateOrderEvents(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = new URL(event.url, "https://analytics.invalid");
  if (/^\/(?:ar\/|en\/)?orders\//.test(url.pathname)
    && (url.searchParams.has("t") || new URLSearchParams(url.hash.slice(1)).has("t"))) return null;
  return event;
}

export function StoreAnalytics() {
  return <Analytics beforeSend={withoutPrivateOrderEvents} />;
}
