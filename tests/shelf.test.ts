import { describe, expect, it } from "vitest";
import { beanScores, findings } from "../src/lib/findings";
import { bagOf, beanCard, counter, NO_FILTER, organise, restNeeded } from "../src/lib/shelf";
import type { Bean, Brew, Roast } from "../src/types";
import { roast } from "./sample";

const DAY = 86_400_000;
const now = 100 * DAY;
const made = (id: string, daysAgo: number, over: Partial<Roast> = {}): Roast => ({
  ...roast, id, batch: Number(id.slice(1)), createdAt: now - daysAgo * DAY, finishedAt: now - daysAgo * DAY, roastLevel: "Full City", ...over,
});
const brew = (roastId: string, grams: number): Brew => ({
  id: "w" + roastId, createdAt: now, method: "pour-over", inputs: [{ roastId, grams }], waterGrams: 300,
});

describe("bags on the counter", () => {
  it("rests a bag as long as its bean says, or by how dark it is", () => {
    expect(restNeeded(made("r1", 0, { beanDesc: "Best with 72+ hours rest" }))).toBe(3);
    expect(restNeeded(made("r1", 0, { beanDesc: "give it 5 days of rest" }))).toBe(5);
    expect(restNeeded(made("r1", 0, { roastLevel: "City" }))).toBe(4);
    expect(restNeeded(made("r1", 0, { roastLevel: "Vienna" }))).toBe(2);
  });

  it("lines them up oldest good one first, then fading, then resting", () => {
    const rs = [made("r1", 1), made("r2", 5), made("r3", 12), made("r4", 18), made("r5", 30), made("r6", 6, { gone: { at: now, how: "gifted" } })];
    expect(counter(rs, [], now).map((b) => [b.r.id, b.state])).toEqual([
      ["r3", "ready"], ["r2", "ready"], ["r4", "fading"], ["r1", "resting"],
    ]);
  });

  it("keeps a part-used bag out until it's empty", () => {
    const r = made("r1", 6);
    expect(bagOf(r, [brew("r1", 20)], now)).toMatchObject({ state: "ready", left: 67 });
    expect(bagOf(r, [brew("r1", 85)], now).state).toBe("brewed");
    expect(bagOf(made("r1", 6, { roastedWeight: null }), [brew("r1", 20)], now).state).toBe("brewed");
  });
});

describe("the bean library", () => {
  const beans: Bean[] = [
    { id: "b1", name: "Ardi", origin: "Ethiopia", flavors: { Fruity: 4, Sweet: 1 } },
    { id: "b2", name: "Mango", origin: "Costa Rica", flavors: { Sweet: 3 } },
  ];
  const roasts = [
    made("r1", 1, { beanId: "b1", rating: 3 }), made("r2", 9, { beanId: "b2", rating: 5 }), made("r3", 8, { beanId: "b2", rating: 4 }),
  ];
  const cards = beans.map((b) => beanCard(b, roasts));
  const names = (f: Partial<typeof NO_FILTER>) => organise(cards, { ...NO_FILTER, ...f }).map((c) => c.bean.name);

  it("sorts and filters", () => {
    expect(names({})).toEqual(["Ardi", "Mango"]);
    expect(names({ sort: "most" })).toEqual(["Mango", "Ardi"]);
    expect(names({ sort: "best" })).toEqual(["Mango", "Ardi"]);
    expect(names({ flavor: "Sweet" })).toEqual(["Mango"]);
    expect(names({ origin: "Ethiopia" })).toEqual(["Ardi"]);
    expect(names({ q: "costa" })).toEqual(["Mango"]);
    expect(cards[1]).toMatchObject({ best: { id: "r2" }, rating: 4.5 });
  });
});

describe("what your best roasts share", () => {
  const crack = (id: string, t: number, rating: number) =>
    made(id, 1, { rating, events: { ...roast.events, fc: { t, watts: 1000 } } });
  const good = [300, 304, 308, 312].map((t, i) => crack("r" + i, t, 4));
  const rest = [330, 334, 338, 342].map((t, i) => crack("r" + (10 + i), t, 3));

  it("leads with the clearest difference and says when there isn't one", () => {
    const f = findings([...good, ...rest]);
    const fc = f.find((x) => x.key === "fc")!;
    expect(fc).toMatchObject({ clear: true, gap: "30s sooner", good: { mean: "5:06", n: 4 }, rest: { mean: "5:36" } });
    expect(f.find((x) => x.key === "yellow")!.clear).toBe(false);
    expect(f[f.length - 1].size).toBeLessThanOrEqual(f[0].size);
  });

  it("stays quiet until both sides have four", () => {
    expect(findings([...good, ...rest.slice(1)])).toEqual([]);
  });

  it("ranks beans by rating", () => {
    expect(beanScores([made("r1", 1, { beanName: "A", rating: 3 }), made("r2", 1, { beanName: "B", rating: 5 }), made("r3", 1)]).map((b) => b.name)).toEqual(["B", "A"]);
  });
});
