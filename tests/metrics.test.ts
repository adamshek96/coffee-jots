import { describe, expect, it } from "vitest";
import { groupIdOf, roastMetrics } from "../src/lib/metrics";
import type { Roast } from "../src/types";
import { roast, v2 } from "./sample";

const load = (g: Record<string, unknown>) => Object.values(g).map((t) => JSON.parse(t as string));
const files = load(
  import.meta.glob("../fixtures/coffee-jots-*.json", { eager: true, query: "?raw", import: "default" }),
);
/** Batch -> the numbers jots_analyze.py printed for it. */
const reference = load(
  import.meta.glob("../fixtures/reference.json", { eager: true, query: "?raw", import: "default" }),
)[0] as Record<string, unknown> | undefined;

describe("roastMetrics", () => {
  it("measures phases to heat off, not drop", () => {
    expect(roastMetrics(roast)).toMatchObject({
      yellowingT: 100,
      fcT: 300,
      endT: 400,
      dryingPct: 25,
      maillardSec: 200,
      devSec: 100,
      dtrPct: 25,
      lossPct: 13,
    });
  });

  it("weights watts by time, with the marks sorted first", () => {
    // Drying: 900 for 50 s then 960 for 50 s. Maillard: 920 for 100 s then 980 for 100 s.
    expect(roastMetrics(roast).watts).toEqual({ drying: 930, maillard: 950, development: 1000 });
  });

  it("takes sag from one unchanged dial, after it settles", () => {
    // Dial 3 after its first seconds: 960 and 920. Dial 4: both 1000, the 980 is still settling.
    expect(roastMetrics(roast).wattSag).toBe(40);
  });

  it("counts a legacy extend event as a heat mark", () => {
    const old: Roast = { ...roast, events: { ...roast.events, extend: { t: 350, dial: 4, watts: 900 } } };
    expect(roastMetrics(old).watts.development).toBe(950);
  });

  it("gives null, not zero, for what wasn't logged", () => {
    const m = roastMetrics({ ...roast, roastedWeight: null, heatMarks: undefined, events: {}, durationSec: 0 });
    expect(m).toMatchObject({ endT: null, devSec: null, dtrPct: null, lossPct: null, wattSag: null });
    expect(m.watts).toEqual({ drying: null, maillard: null, development: null });
  });

  it("doesn't report degrees as watts", () => {
    const m = roastMetrics({ ...roast, axis: "temperature" });
    expect(m.watts.drying).toBeNull();
    expect(m.wattSag).toBeNull();
    expect(m.devSec).toBe(100);
  });

  it("groups a blend apart from its main bean", () => {
    expect(v2.roasts.map(groupIdOf)).toEqual(["x1", "b1"]);
  });
});

describe.skipIf(!reference)("against jots_analyze.py", () => {
  const clock = (s: number) => Math.floor(Math.round(s) / 60) + ":" + String(Math.round(s) % 60).padStart(2, "0");
  const all: Roast[] = files.flatMap((f) => f.roasts);
  for (const [batch, want] of Object.entries(reference || {})) {
    const r = all.find((x) => x.batch === Number(batch));
    it.skipIf(!r)("batch " + batch, () => {
      const m = roastMetrics(r!);
      expect({
        yellow: clock(m.yellowingT!),
        fc: clock(m.fcT!),
        end: clock(m.endT!),
        dev: clock(m.devSec!),
        dtr: Math.round(m.dtrPct!),
        loss: Math.round(m.lossPct! * 10) / 10,
        watts: [m.watts.drying, m.watts.maillard, m.watts.development].map((w) => Math.round(w!)),
      }).toEqual(want);
    });
  }
});
