import { describe, expect, it } from "vitest";
import type { TrackingEvent } from "@/lib/api/types";
import { buildJourney, milestoneOf, placeOf } from "./tracking-journey";

const event = (over: Partial<TrackingEvent>): TrackingEvent => ({ description: "", date: null, time: null, occurredAt: null, country: null, city: null, location: null, stage: null, step: null, isCurrent: false, isFinished: false, ...over });

describe("milestoneOf", () => {
  it.each([
    ["تم استلام الشحنة", "pickedUp"],
    ["في المعالجة البريدية", "processing"],
    ["جاري التسليم", "outForDelivery"],
    ["تم التسليم", "delivered"],
  ])("maps the stage %s to %s", (stage, key) => {
    expect(milestoneOf(event({ stage, description: "anything" }))).toBe(key);
  });

  it("matches on the trimmed stage — the carrier's own trailing spaces, extra spaces and tatweel do not matter", () => {
    expect(milestoneOf(event({ stage: "تم استلام الشحنة " }))).toBe("pickedUp");
    expect(milestoneOf(event({ stage: " في  المعالجة البريدية " }))).toBe("processing");
    expect(milestoneOf(event({ stage: "جاري التسليـم" }))).toBe("outForDelivery");
  });

  it("falls back to the description only when the carrier sent no stage", () => {
    expect(milestoneOf(event({ stage: null, description: "تم التسليم" }))).toBe("delivered");
    expect(milestoneOf(event({ stage: "  ", description: "جاري التسليم" }))).toBe("outForDelivery");
    // A stage the module does not know is never second-guessed from the description.
    expect(milestoneOf(event({ stage: "مرحلة جديدة", description: "تم التسليم" }))).toBeNull();
  });

  it("never guesses: an unknown stage or an empty scan has no milestone", () => {
    expect(milestoneOf(event({ stage: "تم الحجز في الجمارك" }))).toBeNull();
    expect(milestoneOf(event({}))).toBeNull();
  });
});

describe("buildJourney", () => {
  const scans = [
    event({ stage: "تم استلام الشحنة ", description: "تم استلام الشحنة من العميل ", isFinished: true }),
    event({ stage: "في المعالجة البريدية ", description: "تم وصول الشحنة الى المكتب", isFinished: true }),
    event({ stage: "جاري التسليم", description: "الشحنة مع مندوب التوصيل", isCurrent: true }),
  ];

  it("marks earlier scans done, the flagged one current and later ones muted — and adds no step of its own", () => {
    const withLater = [...scans, event({ stage: "تم التسليم", description: "تم تسليم الشحنة" })];
    const journey = buildJourney(withLater);
    expect(journey.steps.map((step) => step.state)).toEqual(["done", "done", "current", "later"]);
    expect(journey.steps).toHaveLength(4);
    expect(journey.currentIndex).toBe(2);
    expect(journey.delivered).toBe(false);
  });

  it("takes the last scan as current when none is flagged", () => {
    const journey = buildJourney(scans.map((scan) => ({ ...scan, isCurrent: false })));
    expect(journey.currentIndex).toBe(2);
    expect(journey.steps[2]!.state).toBe("current");
  });

  it("is delivered only when the current scan is the delivery", () => {
    const delivered = [...scans.map((scan) => ({ ...scan, isCurrent: false })), event({ stage: "تم التسليم", description: "تم تسليم الشحنة", isCurrent: true })];
    expect(buildJourney(delivered).delivered).toBe(true);
    expect(buildJourney(scans).delivered).toBe(false);
  });

  it("has no steps and no current index for no events", () => {
    expect(buildJourney([])).toEqual({ steps: [], currentIndex: -1, delivered: false });
  });

  it("shows the description as supporting text only when it adds information", () => {
    const [pickedUp, processing, , ] = buildJourney(scans).steps;
    expect(pickedUp!.support).toBe("تم استلام الشحنة من العميل");
    expect(processing!.support).toBe("تم وصول الشحنة الى المكتب");
    const delivered = buildJourney([event({ stage: "تم التسليم", description: "تم تسليم الشحنة", isCurrent: true })]).steps[0]!;
    expect(delivered.support).toBeNull();
    const same = buildJourney([event({ stage: "X", description: "X " })]).steps[0]!;
    expect(same.support).toBeNull();
  });

  it("keeps an unknown stage's own words as the title, with its description as support", () => {
    const step = buildJourney([event({ stage: "  وصلت إلى الجمارك ", description: "قيد الفحص", isCurrent: true })]).steps[0]!;
    expect(step.milestone).toBeNull();
    expect(step.carrierTitle).toBe("وصلت إلى الجمارك");
    expect(step.support).toBe("قيد الفحص");
  });

  it("uses the description as the title when there is no stage", () => {
    const step = buildJourney([event({ description: " Scanned ", isCurrent: true })]).steps[0]!;
    expect(step.carrierTitle).toBe("Scanned");
    expect(step.support).toBeNull();
  });
});

describe("placeOf", () => {
  it("joins city and location, once when they are equal, and copes with nulls", () => {
    expect(placeOf(event({ city: "اسيوط", location: "منطقة توزيع ديروط" }))).toBe("اسيوط، منطقة توزيع ديروط");
    expect(placeOf(event({ city: "Cairo", location: "Hub 2" }))).toBe("Cairo, Hub 2");
    expect(placeOf(event({ city: "Cairo", location: "Cairo" }))).toBe("Cairo");
    expect(placeOf(event({ city: null, location: " Giza " }))).toBe("Giza");
    expect(placeOf(event({}))).toBe("");
  });
});
