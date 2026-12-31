import type { Roast } from "../types";
import { avg, fmt } from "./calc";
import { roastMetrics } from "./metrics";
import type { RoastMetrics } from "./metrics";

/** What your best roasts did that the others didn't. */

const GOOD = 4;
/** Fewer than this on either side and an average is only a couple of roasts. */
const MIN_SIDE = 4;
/** Gap between the two averages, in standard deviations, before it counts as one. */
const CLEAR = 0.5;

interface Measure {
  key: string;
  label: string;
  of: (m: RoastMetrics) => number | null;
  show: (n: number) => string;
  /** The gap, in words: "22s sooner". */
  gap: (by: number) => string;
}

const secs = (n: number) => (n >= 60 ? fmt(Math.round(n)) : Math.round(n) + "s");
const clock = (more: string, less: string) => (by: number) => secs(Math.abs(by)) + " " + (by > 0 ? more : less);

const MEASURES: Measure[] = [
  { key: "fc", label: "First crack", of: (m) => m.fcT, show: (n) => fmt(Math.round(n)), gap: clock("later", "sooner") },
  { key: "dev", label: "Development", of: (m) => m.devSec, show: (n) => fmt(Math.round(n)), gap: clock("longer", "shorter") },
  { key: "yellow", label: "Yellowing", of: (m) => m.yellowingT, show: (n) => fmt(Math.round(n)), gap: clock("later", "sooner") },
  {
    key: "watts",
    label: "Browning heat",
    of: (m) => m.watts.maillard,
    show: (n) => Math.round(n) + "W",
    gap: (by) => Math.abs(Math.round(by)) + "W " + (by > 0 ? "hotter" : "cooler"),
  },
  {
    key: "loss",
    label: "Weight loss",
    of: (m) => m.lossPct,
    show: (n) => n.toFixed(1) + "%",
    gap: (by) => Math.abs(by).toFixed(1) + " points " + (by > 0 ? "more" : "less"),
  },
];

export interface Finding {
  key: string;
  label: string;
  /** Every rated roast, placed 0-1 along the line. */
  dots: { id: string; batch: number; x: number; good: boolean; at: string }[];
  good: { mean: string; x: number; n: number };
  rest: { mean: string; x: number; n: number };
  clear: boolean;
  /** Size of the gap in standard deviations. */
  size: number;
  gap: string;
  lo: string;
  hi: string;
}

const spread = (v: number[]): number => {
  const m = avg(v)!;
  return v.length > 1 ? v.reduce((x, n) => x + (n - m) ** 2, 0) / (v.length - 1) : 0;
};

/** Biggest difference first. Empty until both sides have enough roasts to average. */
export function findings(roasts: Roast[]): Finding[] {
  const rated = roasts.filter((r) => r.rating).map((r) => ({ r, m: roastMetrics(r) }));
  return MEASURES.flatMap((M) => {
    const pts = rated.flatMap(({ r, m }) => {
      const v = M.of(m);
      return v == null ? [] : [{ r, v, good: r.rating! >= GOOD }];
    });
    const good = pts.filter((p) => p.good).map((p) => p.v);
    const rest = pts.filter((p) => !p.good).map((p) => p.v);
    if (good.length < MIN_SIDE || rest.length < MIN_SIDE) return [];
    const a = avg(good)!;
    const b = avg(rest)!;
    const sd = Math.sqrt(
      ((good.length - 1) * spread(good) + (rest.length - 1) * spread(rest)) / (good.length + rest.length - 2),
    );
    const lo = Math.min(...good, ...rest);
    const hi = Math.max(...good, ...rest);
    const x = (v: number) => (hi > lo ? (v - lo) / (hi - lo) : 0.5);
    const size = sd ? Math.abs(a - b) / sd : 0;
    return [
      {
        key: M.key,
        label: M.label,
        dots: pts.map((p) => ({ id: p.r.id, batch: p.r.batch || 1, x: x(p.v), good: p.good, at: M.show(p.v) })),
        good: { mean: M.show(a), x: x(a), n: good.length },
        rest: { mean: M.show(b), x: x(b), n: rest.length },
        clear: size >= CLEAR,
        size,
        gap: M.gap(a - b),
        lo: M.show(lo),
        hi: M.show(hi),
      },
    ];
  }).sort((p, q) => q.size - p.size);
}

export interface BeanScore {
  name: string;
  n: number;
  rating: number;
}

/** Your beans by how their roasts scored, best first. */
export function beanScores(roasts: Roast[]): BeanScore[] {
  const by: Record<string, number[]> = {};
  roasts.forEach((r) => r.rating && (by[r.beanName] ||= []).push(r.rating));
  return Object.entries(by)
    .map(([name, v]) => ({ name, n: v.length, rating: avg(v)! }))
    .sort((a, b) => b.rating - a.rating || b.n - a.n);
}
