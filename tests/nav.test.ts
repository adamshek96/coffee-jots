import { describe, expect, it } from "vitest";
import { between, passes, spotOf } from "../src/lib/feel";
import { aimAt, nearest, stopAngles, turnBetween } from "../src/lib/knob";
import { placeOf, popped, pushed, waiting } from "../src/lib/nav";
import type { NavState } from "../src/lib/nav";
import type { Brew } from "../src/types";
import { roast } from "./sample";

const DAY = 86_400_000;
const at = (screen: NavState["screen"], over: Partial<NavState> = {}): NavState => ({
  screen,
  trail: [],
  openAt: 0,
  detailId: null,
  compareId: null,
  brewId: null,
  shareKind: null,
  shareId: null,
  ...over,
});

describe("the way back", () => {
  it("returns to the screen you came from, where you left it", () => {
    const bags = at("bags");
    const detail = { ...bags, ...pushed(bags, "detail", 640), screen: "detail" as const, detailId: "r1" };
    const brew = { ...detail, ...pushed(detail, "brew", 90), screen: "brew" as const, brewId: "w1" };
    const back = { ...brew, ...popped(brew) };
    expect(back).toMatchObject({ screen: "detail", detailId: "r1", openAt: 90 });
    expect({ ...back, ...popped(back) }).toMatchObject({ screen: "bags", openAt: 640, trail: [] });
    expect(popped(brew, 2)).toMatchObject({ screen: "bags", trail: [] });
  });

  it("starts over at a place, and never leads back into first-run setup", () => {
    const deep = at("detail", { trail: [{ ...at("bags"), y: 0 }] });
    expect(pushed(deep, "learn", 10)).toEqual({ trail: [], openAt: 0 });
    expect(pushed(at("onboard"), "device", 0).trail).toEqual([]);
  });

  it("opens a place on top of a half-filled form", () => {
    expect(pushed(at("setup"), "bags", 0).trail.map((c) => c.screen)).toEqual(["setup"]);
  });

  it("stays put on a place and falls back to Roast anywhere else", () => {
    expect(popped(at("learn"))).toEqual({});
    expect(popped(at("detail"))).toMatchObject({ screen: "home" });
  });

  it("keeps the dial off forms", () => {
    expect(placeOf("detail")).toBe("bags");
    expect(placeOf("beans")).toBe("bags");
    expect(placeOf("setup")).toBeNull();
    expect(placeOf("live")).toBeNull();
  });
});

describe("what's waiting", () => {
  const off = roast.finishedAt!;
  const steep: Brew = {
    id: "w1",
    createdAt: off,
    method: "cold-immersion",
    inputs: [{ roastId: roast.id, grams: 80 }],
    waterGrams: 400,
    steepStartAt: off,
    steepHours: 18,
  };

  it("points at a rested bag until it's brewed or gone stale", () => {
    expect(waiting([roast], [], off + DAY)).toEqual([]);
    expect(waiting([{ ...roast, gone: { at: off, how: "gifted" } }], [], off + 5 * DAY)).toEqual([]);
    expect(waiting([roast], [], off + 5 * DAY)[0]).toMatchObject({ place: "bags", roastId: roast.id });
    expect(waiting([roast], [steep], off + 5 * DAY).some((w) => w.place === "bags")).toBe(false);
    expect(waiting([roast], [], off + 15 * DAY)).toEqual([]);
  });

  it("names a brew only once it's ready", () => {
    expect(waiting([roast], [steep], off + 17 * 3_600_000)).toEqual([]);
    expect(waiting([roast], [steep], off + 19 * 3_600_000)[0]).toMatchObject({ place: "brews", brewId: "w1" });
  });
});

describe("the knob", () => {
  it("points at the stop it rests on, for every dial a device can have", () => {
    for (const n of [3, 4, 5, 7, 10]) {
      const aims = stopAngles(n).map(aimAt);
      expect(aims).toHaveLength(n);
      aims.forEach((a, i) => expect(nearest(aims, a)).toBe(i));
    }
    expect(stopAngles(0)).toEqual([]);
  });

  it("takes the short way past the bottom", () => {
    expect(turnBetween(170, -170)).toBe(20);
    expect(turnBetween(-170, 170)).toBe(-20);
  });
});

describe("how a turn feels", () => {
  /** Taps between stops while sliding from one spot to another, in small moves. */
  const count = (feel: "crack" | "ratchet" | "click", from: number, to: number) => {
    let n = 0;
    for (let i = 0; i < 200; i++) n += passes(feel, from + ((to - from) * i) / 200, from + ((to - from) * (i + 1)) / 200) ? 1 : 0;
    return n;
  };

  it("builds up on the way to a stop, and says nothing on the way out", () => {
    expect(count("crack", 1, 1.499)).toBe(4);
    expect(count("crack", 1.501, 2)).toBe(0);
    expect(count("crack", 2, 1.501)).toBe(4);
  });

  it("has even teeth on the ratchet and none on the click", () => {
    expect(count("ratchet", 1.01, 1.99)).toBe(6);
    expect(count("click", 0, 3)).toBe(0);
  });

  it("reads a spot from an angle and back", () => {
    const aims = [-70, -30, 30, 70];
    for (const p of [-0.2, 0, 0.5, 1.7, 3, 3.2]) expect(spotOf(aims, between(aims, p))).toBeCloseTo(p);
  });
});
