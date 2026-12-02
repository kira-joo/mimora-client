import type { TrackingEvent } from "@/lib/api/types";

/*
 * The carrier's scans, read as a journey. The carrier's events are the ONLY source: nothing here invents a milestone,
 * a goal step or a "next" stage. A scan whose stage this module does not recognise keeps the carrier's own words as
 * its title — meaning is mapped only where it is certain.
 */

/** The milestones whose meaning is unambiguous in Egypt Post's vocabulary. Each has a title in the message files. */
export type MilestoneKey = "pickedUp" | "processing" | "outForDelivery" | "delivered";

/** Display-only comparison form: Unicode-normalised, harakat and tatweel dropped, whitespace collapsed and trimmed. */
const norm = (value: string | null | undefined): string =>
  (value ?? "")
    .normalize("NFC")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Egypt Post's `mainStatus` (the event's `stage`), keyed on its normalised text. */
const BY_STAGE: Record<string, MilestoneKey> = {
  "تم استلام الشحنة": "pickedUp",
  "في المعالجة البريدية": "processing",
  "جاري التسليم": "outForDelivery",
  "تم التسليم": "delivered",
};

/** Carrier descriptions that merely restate their milestone's title: shown as supporting text they would add nothing. */
const ECHOES: Record<MilestoneKey, readonly string[]> = {
  pickedUp: ["تم استلام الشحنة"],
  processing: [],
  outForDelivery: ["جاري التسليم"],
  delivered: ["تم التسليم", "تم تسليم الشحنة"],
};

/** The milestone a scan stands for: keyed on its stage, or on its description when the carrier sent no stage. Null when unknown. */
export function milestoneOf(event: Pick<TrackingEvent, "stage" | "description">): MilestoneKey | null {
  const stage = norm(event.stage);
  return BY_STAGE[stage || norm(event.description)] ?? null;
}

export type StepState = "done" | "current" | "later";

export interface JourneyStep {
  event: TrackingEvent;
  index: number;
  state: StepState;
  /** Set when the stage is a known milestone — the title then comes from the message files. */
  milestone: MilestoneKey | null;
  /** The carrier's own wording, trimmed: the title of an unknown stage, and the fallback everywhere. */
  carrierTitle: string;
  /** The carrier's description, only when it says something the title does not. */
  support: string | null;
}

export interface Journey {
  steps: JourneyStep[];
  currentIndex: number;
  /** The current scan is the delivery. */
  delivered: boolean;
}

/**
 * Events arrive oldest first. The step the carrier flags `isCurrent` is current; with none flagged, the last one is.
 * Earlier scans are done, later ones (rare — the backend drops empty placeholder steps) are muted.
 */
export function buildJourney(events: readonly TrackingEvent[]): Journey {
  const flagged = events.findIndex((event) => event.isCurrent);
  const currentIndex = events.length === 0 ? -1 : flagged >= 0 ? flagged : events.length - 1;
  const steps = events.map<JourneyStep>((event, index) => {
    const milestone = milestoneOf(event);
    const stage = norm(event.stage);
    const description = norm(event.description);
    const carrierTitle = stage || description;
    const echoed = milestone !== null && ECHOES[milestone].includes(description);
    return {
      event,
      index,
      state: index < currentIndex ? "done" : index === currentIndex ? "current" : "later",
      milestone,
      carrierTitle,
      support: description && description !== carrierTitle && !echoed ? description : null,
    };
  });
  return { steps, currentIndex, delivered: currentIndex >= 0 && steps[currentIndex]!.milestone === "delivered" };
}

/** The place, in the carrier's order of precision; a city equal to its location is shown once. Arabic parts are joined with the Arabic comma, whatever the page's language. */
export function placeOf(event: Pick<TrackingEvent, "city" | "location">): string {
  const parts = [event.city, event.location].map((part) => part?.trim()).filter((part): part is string => Boolean(part));
  const unique = [...new Set(parts)];
  return unique.join(unique.some((part) => /\p{Script=Arabic}/u.test(part)) ? "، " : ", ");
}
