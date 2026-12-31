import { describe, expect, it } from "vitest";
import { nextPage, pageAt, PAGES } from "../src/lib/book";
import { linesOf, twinOf, typical } from "../src/lib/curves";
import { deal, findings, milestones, months, trails } from "../src/lib/progress";
import type { Roast } from "../src/types";
import { roast } from "./sample";

const DAY = 86_400_000;
const START = new Date(2026, 0, 10, 12).getTime();
const made = (n: number, over: Partial<Roast> = {}): Roast => ({ ...roast, id: "r" + n, batch: n, createdAt: START + n * DAY, finishedAt: START + n * DAY, rating: 3, ...over });
const hotter = (n: number, by: number, over: Partial<Roast> = {}) =>
  made(n, {
    events: Object.fromEntries(Object.entries(roast.events).map(([k, e]) => [k, { ...e!, watts: (e!.watts || 0) + by }])) as Roast["events"],
    heatMarks: roast.heatMarks!.map((h) => ({ ...h, watts: (h.watts || 0) + by })),
    ...over,
  });

describe("curves", () => {
  it("needs three runs for a typical one, and lands on the middle", () => {
    expect(typical(linesOf([made(1), made(2)]))).toBeNull();
    const mid = typical(linesOf([hotter(1, -50), made(2), hotter(3, 80)]))!;
    const own = typical(linesOf([made(1), made(2), made(3)]))!;
    expect(mid.fc).toBe(300);
    expect(mid.med.map((p) => Math.round(p.w))).toEqual(own.med.map((p) => Math.round(p.w)));
  });

  it("finds the earlier roast that ran closest", () => {
    const now = hotter(9, 12);
    expect(twinOf(now, [hotter(1, -90), hotter(2, 15), hotter(3, 100), now])?.r.id).toBe("r2");
  });
});

describe("progress", () => {
  it("counts roasts in the month they happened, empty months included", () => {
    const m = months([made(1), made(2), made(40)], new Date(2026, 2, 20).getTime(), 3);
    expect(m.map((x) => x.roasts.length)).toEqual([2, 1, 0]);
  });

  it("follows each number batch by batch", () => {
    const t = trails(Array.from({ length: 12 }, (_, i) => made(i + 1))).find((x) => x.key === "fc")!;
    expect(t.pts).toHaveLength(12);
    expect(t.run[11]).toBe(300);
  });

  it("keeps what's reached apart from what's ahead", () => {
    const { reached, ahead } = milestones(Array.from({ length: 12 }, (_, i) => made(i + 1)));
    expect(reached.length).toBeGreaterThan(0);
    expect(ahead.every((a) => a.have < a.need)).toBe(true);
  });

  it("copes with an empty journal, and deals differently after another roast", () => {
    expect(deal(findings([], START), 0)).toEqual([]);
    const pool = ["a", "b", "c"].map((key) => ({ key, title: key, why: "" }));
    const first = (n: number) => deal({ latest: [], pool }, n)[0].key;
    expect(first(5)).not.toBe(first(6));
  });
});

describe("the passport's pages", () => {
  it("turns forward and comes back round to the front", () => {
    expect(pageAt("Now")).toBe(0);
    expect(nextPage("Now")).toBe("Curves");
    expect(nextPage(PAGES[PAGES.length - 1].name)).toBe("Now");
  });
});
