"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, CircleAlert, CircleHelp, Clock, Copy, ExternalLink, PackageCheck, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@kira-joo/frontend-toolkit-tailwind/server";
import { useStore } from "@/components/providers/store-context";
import type { Locale } from "@/i18n/routing";
import type { OrderDetail, Shipment, ShipmentStatus, TrackingEvent } from "@/lib/api/types";
import { formatDate, formatTracking } from "@/lib/format/numerals";
import { useShipmentTracking } from "@/lib/order/use-shipment-tracking";

const STATUS_ICON = { pending: Clock, in_transit: Truck, delivered: PackageCheck, unknown: CircleHelp } as const;
const STATUS_TONE: Record<ShipmentStatus, string> = { pending: "text-ink", in_transit: "text-ink", delivered: "text-positive", unknown: "text-ink-secondary" };

/**
 * The order's shipment, upgraded with the carrier's live scans. It owns its own query: while that loads, or if it fails
 * for any reason, the card still shows what the order already holds (carrier, number, link) — a carrier outage never
 * touches the order page. Renders nothing when the order has no tracking.
 */
export function ShipmentTracking({ order, token }: { order: OrderDetail; token?: string }) {
  const tracking = order.tracking;
  const query = useShipmentTracking(order.orderNumber, token, Boolean(tracking));
  if (!tracking) return null;
  if (query.data) return query.data.shipment ? <ShipmentTrackingView shipment={query.data.shipment} /> : null;
  return (
    <ShipmentTrackingView
      shipment={{ carrier: { key: "", name: tracking.carrierName, logoUrl: tracking.logoUrl ?? null, integration: tracking.integration ?? "link" }, trackingNumber: tracking.trackingNumber, trackingUrl: tracking.url, tracking: null }}
    />
  );
}

export function ShipmentTrackingView({ shipment }: { shipment: Shipment }) {
  const td = useTranslations("common.orderDocs");
  const locale = useLocale() as Locale;
  const { timeZone } = useStore();
  const headingId = useId();
  const { carrier, trackingNumber, trackingUrl, tracking } = shipment;
  const linkable = Boolean(trackingUrl?.startsWith("https://"));
  const events = tracking?.events ?? [];
  const notice = tracking ? (tracking.availability === "not_found" ? td("trackingNotFound") : tracking.availability === "unavailable" ? td("trackingUnavailable") : null) : null;
  const updated = tracking?.fetchedAt ? formatDate(locale, tracking.fetchedAt, timeZone, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : null;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 border border-line-strong bg-surface p-4 lg:p-5">
      <h2 id={headingId} className="t-heading">
        {td("trackingTitle")}
      </h2>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          <CarrierMark name={carrier.name} logoUrl={carrier.logoUrl} />
          <dl className="flex min-w-0 flex-col gap-0.5 text-[0.9375rem]">
            <dt className="sr-only">{td("trackingCarrier")}</dt>
            <dd dir="auto" className="font-medium">
              {carrier.name}
            </dd>
            <dt className="sr-only">{td("trackingNumber")}</dt>
            <dd>
              <bdi dir="ltr" className="code text-ink-secondary">
                {formatTracking(trackingNumber)}
              </bdi>
            </dd>
          </dl>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CopyNumber value={trackingNumber} />
          {linkable ? (
            <a href={trackingUrl!} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
              <ExternalLink className="size-4" aria-hidden="true" />
              {td("trackShipment")}
              <span className="sr-only"> {td("opensNewTab")}</span>
            </a>
          ) : null}
        </div>
      </div>

      {tracking && tracking.availability === "ok" ? <StatusLine status={tracking.status} /> : null}

      {notice ? (
        <p className="flex items-start gap-2 text-[0.9375rem] text-ink-secondary" role="status">
          <CircleAlert className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          {notice}
        </p>
      ) : null}
      {tracking && tracking.availability === "ok" && events.length === 0 ? <p className="text-[0.9375rem] text-ink-secondary">{td("trackingNoEvents")}</p> : null}
      {tracking?.stale && events.length > 0 ? (
        <p className="flex items-start gap-2 text-[0.875rem] text-caution" role="status">
          <Clock className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          {td("trackingStale")}
        </p>
      ) : null}

      {events.length > 0 ? <Timeline events={events} status={tracking!.status} /> : null}

      {updated && tracking && tracking.availability !== "not_found" ? <p className="text-[0.8125rem] text-ink-muted">{td("trackingUpdated", { time: updated })}</p> : null}
    </section>
  );
}

function CarrierMark({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const [broken, setBroken] = useState(false);
  const box = "flex size-11 flex-none items-center justify-center overflow-hidden rounded-control border border-line bg-canvas";
  if (logoUrl?.startsWith("https://") && !broken) {
    return (
      <span className={box}>
        {/* The carrier's logo is an arbitrary https host the merchant chose, so next/image's allow-list cannot apply; the name beside it carries the meaning. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="" width={44} height={44} loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain p-1" onError={() => setBroken(true)} />
      </span>
    );
  }
  return (
    <span className={box} aria-hidden="true" title={name}>
      <Truck className="size-5 text-ink-secondary" />
    </span>
  );
}

function CopyNumber({ value }: { value: string }) {
  const td = useTranslations("common.orderDocs");
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <>
      <button
        type="button"
        className="btn btn-secondary"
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
        {copied ? td("trackingCopied") : td("trackingCopy")}
      </button>
      <span className="sr-only" role="status">
        {copied ? td("trackingCopied") : ""}
      </span>
    </>
  );
}

function StatusLine({ status }: { status: ShipmentStatus }) {
  const td = useTranslations("common.orderDocs");
  const Icon = STATUS_ICON[status];
  return (
    <p className={cn("flex items-center gap-2 font-semibold", STATUS_TONE[status])}>
      <Icon className="size-5 flex-none" aria-hidden="true" />
      <span className="sr-only">{td("trackingStatusLabel")}: </span>
      {td(`trackingStatus_${status}`)}
    </p>
  );
}

type EventState = "done" | "current" | "upcoming";

/** The place, in the carrier's order of precision; repeated parts (city equal to location) are shown once. */
function placeOf(event: TrackingEvent, locale: Locale): string {
  const parts = [event.city, event.location].filter((part): part is string => Boolean(part));
  return [...new Set(parts)].join(locale === "ar" ? "، " : ", ");
}

function Timeline({ events, status }: { events: TrackingEvent[]; status: ShipmentStatus }) {
  const td = useTranslations("common.orderDocs");
  const locale = useLocale() as Locale;
  const { timeZone } = useStore();
  // Oldest first, like the order's own timeline. The carrier's current step is highlighted; with none flagged, the last one is.
  const flagged = events.findIndex((event) => event.isCurrent);
  const current = flagged >= 0 ? flagged : events.length - 1;
  const delivered = status === "delivered";
  // Until the parcel is delivered, a muted "Delivered" step shows where the journey ends.
  const showGoal = !delivered;

  return (
    <div className="flex flex-col gap-3">
      <h3 className="t-label text-ink-muted">{td("trackingHistory")}</h3>
      <ol aria-label={td("trackingHistory")} className="flex flex-col">
        {events.map((event, index) => {
          const state: EventState = index < current ? "done" : index === current ? "current" : "upcoming";
          const isLast = index === events.length - 1 && !showGoal;
          const place = placeOf(event, locale);
          const when = [event.date, event.time].filter(Boolean).join(" · ") || (event.occurredAt ? formatDate(locale, event.occurredAt, timeZone, { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }) : "");
          const stage = event.stage && event.stage !== event.description ? event.stage : null;
          return (
            <li key={index} aria-current={state === "current" ? "step" : undefined} className={cn("grid grid-cols-[1.5rem_1fr] gap-x-3", isLast ? "pb-0" : "pb-5")}>
              <Rail state={state} last={isLast} index={index} delivered={delivered && state === "current"} nextUpcoming={index + 1 <= current ? false : true} />
              <div className={cn("flex min-w-0 flex-col gap-0.5", state === "upcoming" && "text-ink-muted")}>
                {stage ? (
                  <p dir="auto" className="t-label text-ink-muted">
                    {stage}
                  </p>
                ) : null}
                <p dir="auto" className={cn("leading-snug", state === "current" ? "font-semibold text-ink" : state === "done" ? "text-ink" : "")}>
                  {event.description}
                  {state === "current" ? <span className="sr-only"> — {td("trackingLatest")}</span> : null}
                </p>
                {when ? (
                  <p dir="auto" className="text-[0.875rem] text-ink-muted">
                    {when}
                  </p>
                ) : null}
                {place ? (
                  <p dir="auto" className="text-[0.875rem] text-ink-secondary">
                    {place}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
        {showGoal ? (
          <li className="grid grid-cols-[1.5rem_1fr] gap-x-3">
            <Rail state="upcoming" last index={events.length} delivered={false} nextUpcoming />
            <p className="text-ink-muted">
              {td("trackingStatus_delivered")}
              <span className="sr-only"> — {td("stepUpcoming")}</span>
            </p>
          </li>
        ) : null}
      </ol>
    </div>
  );
}

/** The dot and the connector beneath it. Completed connectors are filled (and grow in once); the way to what is still ahead is dashed. */
function Rail({ state, last, index, delivered, nextUpcoming }: { state: EventState; last: boolean; index: number; delivered: boolean; nextUpcoming: boolean }) {
  return (
    <div className="relative flex justify-center" aria-hidden="true">
      <span
        className={cn(
          "relative z-10 mt-0.5 flex size-5 items-center justify-center rounded-full",
          state === "done" && "bg-ink text-canvas",
          state === "current" && (delivered ? "bg-positive text-canvas" : "sf-track-pulse bg-action-ink text-on-action"),
          state === "upcoming" && "border-2 border-dashed border-line-strong bg-surface",
        )}
      >
        {state === "done" || delivered ? <Check className="size-3" strokeWidth={3} /> : null}
      </span>
      {last ? null : nextUpcoming ? (
        <span className="absolute inset-y-6 start-[calc(50%-1px)] border-s-2 border-dashed border-line-strong" />
      ) : (
        <span className="sf-track-fill absolute inset-y-6 start-[calc(50%-1px)] w-0.5 bg-ink" style={{ "--i": index } as React.CSSProperties} />
      )}
    </div>
  );
}
