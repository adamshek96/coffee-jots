import type { ExportShape, Roast } from "../src/types";

/** Invented numbers, chosen so every metric can be worked out by hand. */
export const roast: Roast = {
  id: "r1000",
  createdAt: 1000,
  beanId: "b1",
  beanName: "Test Bean",
  batch: 1,
  greenWeight: 100,
  roastedWeight: 87,
  axis: "watts",
  preheatSec: 60,
  durationSec: 600,
  finishedAt: 700_000,
  events: {
    preheat: { t: -60, dial: 5, watts: 1100 },
    charge: { t: 0, dial: 3, watts: 900 },
    yellowing: { t: 100, dial: 3, watts: 920 },
    fc: { t: 300, dial: 4, watts: 1000 },
    cooling: { t: 400, dial: 4, watts: 1000 },
    drop: { t: 600, dial: 1, watts: 60 },
  },
  // Out of order on purpose: the app doesn't store them sorted.
  heatMarks: [
    { t: 200, dial: 4, watts: 980 },
    { t: 50, dial: 3, watts: 960 },
    { t: 401, dial: 1, watts: 60 },
  ],
};

export const v2: ExportShape = {
  v: 2,
  exportedAt: "2026-12-30T00:00:00.000Z",
  roasts: [
    {
      ...roast,
      id: "r2000",
      createdAt: 2000,
      batch: 2,
      blendId: "x1",
      blend: [
        { beanId: "b1", beanName: "Test Bean", grams: 70 },
        { beanId: "b2", beanName: "Other Bean", grams: 30 },
      ],
      followedRoastId: "r1000",
      planId: "c1",
      tastings: [{ id: "t1", createdAt: 3000, restDays: 2, source: "typed", text: "sweet" }],
    },
    roast,
  ],
  beans: [{ id: "b1", name: "Test Bean" }, { id: "b2", name: "Other Bean" }],
  devices: [{ id: "d1", name: "Popper", metric: "watts", heatMax: 7, fan: "ohl", coolDefault: 180, coolWatts: 60 }],
  wishlist: ["Kenya"],
  blends: [
    {
      id: "x1",
      name: "Test 70 / Other 30",
      createdAt: 1500,
      parts: [
        { beanId: "b1", beanName: "Test Bean", pct: 70 },
        { beanId: "b2", beanName: "Other Bean", pct: 30 },
      ],
    },
  ],
  brews: [
    {
      id: "w2",
      createdAt: 5000,
      method: "cold-immersion",
      inputs: [{ roastId: "r1000", grams: 40 }, { roastId: "r2000", grams: 40 }],
      waterGrams: 400,
      steepTemp: "fridge",
    },
    { id: "w1", createdAt: 4000, method: "hot", inputs: [{ roastId: "r1000", grams: 15 }], waterGrams: 240 },
  ],
  coachNotes: [
    {
      id: "c1",
      createdAt: 1800,
      kind: "plan",
      beanId: "b1",
      inputRoastIds: ["r1000"],
      model: "test",
      skillsVersion: "0",
      summary: "Hold dial 4 longer",
    },
  ],
};
