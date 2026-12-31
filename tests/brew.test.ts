import { describe, expect, it } from "vitest";
import {
  brewAgain, brewTitle, clockLabel, cupByRatio, cupByRest, cupBySteep, hm, isSteeping, newBrew, ratioLabel,
  restDays, steepHoursOf, steepStatus, withTastings,
} from "../src/lib/brew";
import type { Brew, TastingNote } from "../src/types";
import { roast } from "./sample";

const H = 3_600_000;
const other = { ...roast, id: "r2", batch: 2, beanName: "Other", finishedAt: roast.finishedAt! + 24 * H * 5 };
const roasts = [other, roast];
const start = new Date(2026, 11, 30, 14, 10).getTime();
const brew: Brew = {
  id: "w1", createdAt: start, method: "cold-immersion", waterGrams: 400,
  inputs: [{ roastId: roast.id, grams: 60 }, { roastId: "r2", grams: 20 }],
  steepStartAt: start, steepHours: 18, grinder: "Ode", grind: "coarse",
};
const taste = (id: string, at: number, p: Partial<TastingNote> = {}): TastingNote => ({
  id, createdAt: at, source: "typed", text: "", ...p,
});

describe("brew numbers", () => {
  it("adds up the coffee for the ratio", () => {
    expect(ratioLabel(brew)).toBe("1:5");
    expect(ratioLabel({ ...brew, waterGrams: 0 })).toBe("—");
  });

  it("counts down to ready, then up past it", () => {
    expect(steepStatus(brew, start + H)).toEqual({ title: "Ready " + clockLabel(start + 18 * H, start), sub: "17h 0m to go", ready: false });
    expect(clockLabel(start + 18 * H, start)).toMatch(/^tomorrow 8:10/);
    expect(steepStatus(brew, start + 19 * H)).toMatchObject({ sub: "1h 0m past the plan", ready: true });
    expect(steepStatus(brew, start + 17 * H).title).toMatch(/^Ready at 8:10/);
    expect(steepStatus({ ...brew, steepHours: undefined }, start + H).sub).toBe("1h 0m so far");
    expect(hm(59.5 * 60_000)).toBe("1h 0m");
  });

  it("uses the real steep once finished", () => {
    const done = { ...brew, steepEndAt: start + 20 * H };
    expect(isSteeping(done)).toBe(false);
    expect(steepHoursOf(done)).toBe(20);
  });

  it("counts rest days from the largest part, and not at all once it's deleted", () => {
    expect(restDays(brew, roasts, roast.finishedAt! + 49 * H)).toBe(2);
    expect(restDays(brew, [other], roast.finishedAt! + 49 * H)).toBeUndefined();
    expect(brewTitle(brew, [other])).toBe("Roast deleted + B2 Other");
  });

  it("scores the cup by its latest rated tasting", () => {
    const b = withTastings(brew, [taste("t2", 200, { rating: 4 }), taste("t1", 100, { rating: 2, flavors: { Sweet: 3 } }), taste("t3", 300)]);
    expect(b.rating).toBe(4);
    expect(b.flavors).toEqual({ Sweet: 3 });
    expect(withTastings(b, []).rating).toBeUndefined();
  });

  it("brews the recipe again without the last one's results", () => {
    const again = brewAgain({ ...brew, rating: 5, steepEndAt: 1, yieldGrams: 300, tags: ["Sweet"] }, [other]);
    expect(again).toMatchObject({ id: "", grind: "coarse", waterGrams: 400, inputs: [{ roastId: "r2", grams: 20 }] });
    for (const k of ["rating", "steepStartAt", "steepEndAt", "yieldGrams", "tags"] as const) expect(again[k]).toBeUndefined();
    expect(newBrew(roasts, [brew])).toMatchObject({ grinder: "Ode", inputs: [{ roastId: "r2", grams: 0 }] });
  });

  it("groups cup ratings, leaving out brews still steeping or unrated", () => {
    const done = (h: number, rating?: number, waterGrams = 400): Brew => ({ ...brew, steepEndAt: start + h * H, rating, waterGrams });
    const brews = [done(18, 4), done(17, 2), done(24, 5, 640), done(13), { ...brew, rating: 1 }];
    expect(cupBySteep(brews)).toEqual([{ label: "16–20h", n: 2, rating: 3 }, { label: "24h+", n: 1, rating: 5 }]);
    expect(cupByRatio(brews.slice(0, 3))).toEqual([{ label: "1:5", n: 2, rating: 3 }, { label: "1:8", n: 1, rating: 5 }]);
    const tasted = { ...brew, tastings: [taste("a", 1, { rating: 3, restDays: 2 }), taste("b", 2, { rating: 5, restDays: 3 }), taste("c", 3, { rating: 5 })] };
    expect(cupByRest([tasted])).toEqual([{ label: "Day 0–2", n: 1, rating: 3 }, { label: "Day 3–6", n: 1, rating: 5 }]);
  });
});
