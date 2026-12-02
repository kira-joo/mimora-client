"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, CircleCheck, CircleDot, Clock, Copy, Hourglass, MapPin, PackageCheck, PackageOpen, Truck, Warehouse, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@kira-joo/frontend-toolkit-tailwind/server";
import { useStore } from "@/components/providers/store-context";
import type { Locale } from "@/i18n/routing";
import type { OrderDetail, Shipment, TrackingEvent } from "@/lib/api/types";
import { formatDate, formatTracking } from "@/lib/format/numerals";
import { buildJourney, placeOf, type Journey, type JourneyStep } from "@/lib/order/tracking-journey";
import { useShipmentTracking } from "@/lib/order/use-shipment-tracking";

/** A scan with no known milestone gets a neutral dot — never a guessed meaning. The truck (and only the truck) faces the way the journey flows. */
/** A step's icon. A static element per milestone (not a component picked at render time), so each one is a plain, stable component. */
function StepIcon({ step, className }: { step: JourneyStep; className?: string }) {
  switch (step.milestone) {
    case "pickedUp":
      return <PackageCheck className={className} />;
    case "processing":
      return <Warehouse className={className} />;
    case "outForDelivery":
      return <Truck className={cn(className, "rtl:-scale-x-100")} />;
    case "delivered":
      return <CircleCheck className={className} />;
    default:
      return <CircleDot className={className} />;
  }
}
/** The truck (and only the truck) faces the way the journey flows. */
const directional = (Icon: LucideIcon) => (Icon === Truck ? "rtl:-scale-x-100" : undefined);

/** Isolates a Latin name inside Arabic (or an Arabic name inside English) so the sentence around it keeps its order. */
const isolate = (text: string) => `⁨${text}⁩`;

/**
 * The order's shipment, upgraded with the carrier's live scans. It owns its own query: while that loads, or if it fails
 * for any reason, the card still shows what the order already holds (carrier and number) — a carrier outage never
 * touches the order page. Renders nothing when the order has no tracking. There is no link out to the carrier: the
 * storefront follows the parcel itself, and the carrier's URL never reaches the browser.
 */
export function ShipmentTracking({ order, token }: { order: OrderDetail; token?: string }) {
  const tracking = order.tracking;
  const query = useShipmentTracking(order.orderNumber, token, Boolean(tracking));
  if (!tracking) return null;
  if (query.data) return query.data.shipment ? <ShipmentTrackingView shipment={query.data.shipment} /> : null;
  return (
    <ShipmentTrackingView
      loading={Boolean(query.isLoading) && tracking.integration !== "link"}
      shipment={{ carrier: { key: "", name: tracking.carrierName, logoUrl: tracking.logoUrl ?? null, integration: tracking.integration ?? "link" }, trackingNumber: tracking.trackingNumber, tracking: null }}
    />
  );
}

export function ShipmentTrackingView({ shipment, loading = false }: { shipment: Shipment; loading?: boolean }) {
  const td = useTranslations("common.orderDocs");
  const locale = useLocale() as Locale;
  const { timeZone } = useStore();
  const headingId = useId();
  const { carrier, trackingNumber, tracking } = shipment;
  const events = tracking?.events ?? [];
  const journey = events.length > 0 ? buildJourney(events) : null;
  const updated = tracking?.fetchedAt ? formatDate(locale, tracking.fetchedAt, timeZone, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : null;
  const name = isolate(carrier.name);

  return (
    <section aria-labelledby={headingId} className="sf-track">
      <div className="gingham h-2" aria-hidden="true" />
      <div className="flex flex-col gap-5 p-4 sm:p-6">
        <h2 id={headingId} className="t-heading text-heading">
          {td("trackingTitle")}
        </h2>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <CarrierMark name={carrier.name} logoUrl={carrier.logoUrl} />
            <div className="flex min-w-0 flex-col">
              <span className="t-label text-ink-muted">{td("trackingCarrier")}</span>
              <span dir="auto" className="text-[1.0625rem] font-semibold leading-snug">
                {carrier.name}
              </span>
            </div>
          </div>
          <NumberChip value={trackingNumber} />
        </div>

        {journey ? (
          <>
            <StatusHero journey={journey} />
            <Journey journey={journey} />
            {tracking?.stale ? (
              <p className="flex items-start gap-2 text-[0.875rem] text-ink-secondary" role="status">
                <Clock className="mt-[0.2rem] size-4 flex-none" aria-hidden="true" />
                {td("trackingStale", { time: updated ?? "—" })}
              </p>
            ) : updated ? (
              <p className="flex items-center gap-2 text-[0.8125rem] text-ink-muted">
                <Clock className="size-3.5 flex-none" aria-hidden="true" />
                {td("trackingUpdated", { time: updated })}
              </p>
            ) : null}
          </>
        ) : loading ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <span className="sr-only" role="status">
              {td("trackingLoading")}
            </span>
            <div className="h-24 animate-pulse rounded-card bg-surface-muted motion-reduce:animate-none" aria-hidden="true" />
          </div>
        ) : (
          <Notice icon={noticeIcon(tracking)} message={noticeMessage(tracking, td, name)} />
        )}
      </div>
    </section>
  );
}

/** Without scans there is no line to draw — only calm words. Never a code, never an error. */
function noticeIcon(tracking: Shipment["tracking"]): LucideIcon {
  if (!tracking) return Truck;
  return tracking.availability === "ok" ? PackageOpen : Hourglass;
}

function noticeMessage(tracking: Shipment["tracking"], td: ReturnType<typeof useTranslations>, carrier: string): string {
  if (!tracking) return td("trackingLinkOnly", { carrier });
  if (tracking.availability === "unavailable") return td("trackingUnavailable");
  if (tracking.availability === "not_found") return td("trackingNotFound", { carrier });
  return td("trackingPending", { carrier });
}

function Notice({ icon: Icon, message }: { icon: LucideIcon; message: string }) {
  return (
    <div className="sf-notice" role="status">
      <span className="sf-notice-icon" aria-hidden="true">
        <Icon className={cn("size-5", directional(Icon))} />
      </span>
      <p className="text-[0.9375rem] leading-relaxed text-ink-secondary">{message}</p>
    </div>
  );
}

function CarrierMark({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const [broken, setBroken] = useState(false);
  if (logoUrl?.startsWith("https://") && !broken) {
    return (
      <span className="sf-carrier-mark bg-surface">
        {/* The carrier's logo is an arbitrary https host the merchant chose, so next/image's allow-list cannot apply; the name beside it carries the meaning. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="" width={56} height={56} loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain p-1.5" onError={() => setBroken(true)} />
      </span>
    );
  }
  // No logo (or it failed): a monogram in the brand's display face — initials for a Latin name, a truck for any other script.
  const initials = /^\p{Script=Latin}/u.test(name.trim())
    ? name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0).toUpperCase())
        .join("")
    : "";
  return (
    <span className="sf-carrier-mark sf-carrier-monogram" aria-hidden="true" title={name}>
      {initials ? <span className="font-display text-[1.25rem] font-semibold leading-none">{initials}</span> : <Truck className="size-6 rtl:-scale-x-100" />}
    </span>
  );
}

/** The number in a clear LTR chip, with the copy action inside it. Copy keeps announcing itself through a live region. */
function NumberChip({ value }: { value: string }) {
  const td = useTranslations("common.orderDocs");
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <div className="sf-number-chip">
      <div className="flex min-w-0 flex-col">
        <span className="t-label text-ink-muted">{td("trackingNumber")}</span>
        <bdi dir="ltr" className="code select-all text-[1rem] font-medium tracking-wide text-ink">
          {formatTracking(value)}
        </bdi>
      </div>
      <button
        type="button"
        aria-label={td("trackingCopy")}
        className="sf-copy"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setCopied(false), 2000);
          } catch {
            /* clipboard blocked — the number is on screen to copy by hand */
          }
        }}
      >
        {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
        <span aria-hidden="true">{copied ? td("trackingCopiedShort") : td("trackingCopyShort")}</span>
      </button>
      <span className="sr-only" role="status">
        {copied ? td("trackingCopied") : ""}
      </span>
    </div>
  );
}

/** The scan's own date and time in the visitor's locale when the carrier's text parsed; the carrier's words otherwise. */
function useWhen() {
  const locale = useLocale() as Locale;
  const { timeZone } = useStore();
  // Arabic reads "date، time"; a middle dot would sit between Arabic-Indic digits and be mistaken for a zero.
  const joiner = locale === "ar" ? "، " : " · ";
  return (event: TrackingEvent): { parts: string[]; joiner: string; text: string; iso: string | null } => {
    const parts = event.occurredAt
      ? [formatDate(locale, event.occurredAt, timeZone, { day: "numeric", month: "short", year: "numeric" }), formatDate(locale, event.occurredAt, timeZone, { hour: "numeric", minute: "2-digit" })]
      : [event.date, event.time].map((part) => part?.trim()).filter((part): part is string => Boolean(part));
    return { parts, joiner, text: parts.join(joiner), iso: event.occurredAt };
  };
}

function usePlace() {
  return (event: TrackingEvent) => placeOf(event);
}

function useStepTitle() {
  const td = useTranslations("common.orderDocs");
  return (step: JourneyStep) => (step.milestone ? td(`trackingMilestone_${step.milestone}`) : step.carrierTitle);
}

/** What the parcel is doing now, large and immediate — with when and where of the latest scan. */
function StatusHero({ journey }: { journey: Journey }) {
  const td = useTranslations("common.orderDocs");
  const when = useWhen();
  const place = usePlace();
  const titleOf = useStepTitle();
  const step = journey.steps[journey.currentIndex]!;
  const at = when(step.event);
  const where = place(step.event);

  return (
    <div className="sf-hero" data-delivered={journey.delivered ? "" : undefined}>
      <span className="sf-hero-badge" aria-hidden="true">
        <StepIcon step={step} className="size-7" />
        {journey.delivered ? (
          <span className="sf-confetti">
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} style={{ "--k": i } as React.CSSProperties} />
            ))}
          </span>
        ) : null}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="sf-hero-eyebrow">{journey.delivered ? td("trackingArrived") : td("trackingNow")}</p>
        <p dir="auto" className="sf-hero-title sf-ui-align">
          {titleOf(step)}
        </p>
        {at.text || where ? (
          <p className="mt-1 flex flex-col gap-x-4 gap-y-0.5 text-[0.9375rem] text-ink-secondary sm:flex-row sm:flex-wrap">
            {at.text ? (
              <span className="flex items-start gap-1.5">
                <Clock className="mt-[0.3rem] size-3.5 flex-none text-ink-muted" aria-hidden="true" />
                <time dateTime={at.iso ?? undefined}>{at.text}</time>
              </span>
            ) : null}
            {where ? (
              <span className="flex items-start gap-1.5">
                <MapPin className="mt-[0.3rem] size-3.5 flex-none text-ink-muted" aria-hidden="true" />
                <span dir="auto" className="sf-ui-align min-w-0">
                  {where}
                </span>
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The carrier's scans, oldest first, on one line: markers joined by a ribbon that fills as far as the parcel has got.
 * Only what the carrier returned is drawn — the line simply ends, open, at the leading edge. Vertical on a phone;
 * horizontal when the card is wide enough for its steps (a container query in globals.css, keyed on the step count).
 */
function Journey({ journey }: { journey: Journey }) {
  const td = useTranslations("common.orderDocs");
  const when = useWhen();
  const place = usePlace();
  const titleOf = useStepTitle();
  const labelId = useId();
  const last = journey.steps.length - 1;
  const stateLabel = { done: td("trackingStepDone"), current: td("trackingStepCurrent"), later: td("trackingStepLater") };

  return (
    <div className="flex flex-col gap-4">
      <h3 id={labelId} className="t-label text-ink-muted">
        {td("trackingJourney")}
      </h3>
      <ol aria-labelledby={labelId} className="sf-journey" data-count={journey.steps.length}>
        {journey.steps.map((step) => {
          const at = when(step.event);
          const where = place(step.event);
          const isDelivery = step.state === "current" && journey.delivered;
          // The connector after a step: filled once the parcel has moved past it; dashed when it leads to a later scan; an open, fading tail after the newest scan.
          const connector = step.index === last ? (step.state === "current" && !journey.delivered ? "tail" : null) : step.state === "done" ? "filled" : "dashed";
          return (
            <li key={step.index} className="sf-step" data-state={step.state} data-delivered={isDelivery ? "" : undefined} data-tail={connector === "tail" ? "" : undefined} aria-current={step.state === "current" ? "step" : undefined} style={{ "--i": step.index } as React.CSSProperties}>
              <div className="sf-rail" aria-hidden="true">
                <span className="sf-marker">
                  <StepIcon step={step} className="size-[1.125rem]" />
                </span>
                {connector ? <span className="sf-seg" data-kind={connector} /> : null}
              </div>
              <div className="sf-body">
                <span className="sr-only">{stateLabel[step.state]}: </span>
                <p dir="auto" className="sf-step-title sf-ui-align">
                  {titleOf(step)}
                </p>
                {step.support ? (
                  <p dir="auto" className="sf-step-support sf-ui-align">
                    {step.support}
                  </p>
                ) : null}
                {at.text ? (
                  <p className="sf-step-meta">
                    <time dateTime={at.iso ?? undefined} dir="auto">
                      {at.parts.map((part, i) => (
                        <span key={i}>
                          {i > 0 ? at.joiner : null}
                          {part}
                        </span>
                      ))}
                    </time>
                  </p>
                ) : null}
                {where ? (
                  <p className="sf-step-meta flex items-start gap-1">
                    <MapPin className="mt-[0.3rem] size-3 flex-none" aria-hidden="true" />
                    <span dir="auto" className="sf-ui-align min-w-0">
                      {where}
                    </span>
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
