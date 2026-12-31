import type { Brew, BrewMethod, Roast, TastingNote } from "../types";
import { avg } from "./calc";

/** Everything worked out from a brew, kept apart from the screens that show it. */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** `ratio` is grams of water per gram of coffee, used to fill water in for you. */
export const BREW_METHODS: { key: BrewMethod; label: string; ratio: number }[] = [
  { key: "cold-immersion", label: "Cold immersion", ratio: 5 },
  { key: "cold-drip", label: "Cold drip", ratio: 8 },
  { key: "hot", label: "Hot", ratio: 16 },
  { key: "other", label: "Other", ratio: 16 },
];

export const methodOf = (key: BrewMethod) => BREW_METHODS.find((m) => m.key === key) || BREW_METHODS[3];

export const BREW_TAGS = ["Sweet", "Smooth", "Bitter", "Sour", "Thin", "Heavy", "Earthy", "Flat"];

const DEFAULT_STEEP_HOURS = 18;

/** 5 -> "5", 4.75 -> "4.8" */
export const trim1 = (n: number): string => String(Math.round(n * 10) / 10);

export const coffeeGrams = (b: Pick<Brew, "inputs">): number => b.inputs.reduce((x, i) => x + i.grams, 0);

export function ratioOf(b: Pick<Brew, "inputs" | "waterGrams">): number | null {
  const c = coffeeGrams(b);
  return c > 0 && b.waterGrams > 0 ? b.waterGrams / c : null;
}

export const ratioLabel = (b: Pick<Brew, "inputs" | "waterGrams">): string => {
  const r = ratioOf(b);
  return r == null ? "—" : "1:" + trim1(r);
};

export const isSteeping = (b: Brew): boolean => b.steepStartAt != null && b.steepEndAt == null;

/** Hours it really steeped once finished, the plan until then. */
export function steepHoursOf(b: Brew): number | null {
  if (b.steepStartAt != null && b.steepEndAt != null) return (b.steepEndAt - b.steepStartAt) / HOUR;
  return b.steepHours ?? null;
}

export const readyAt = (b: Brew): number | null =>
  b.steepStartAt != null && b.steepHours ? b.steepStartAt + b.steepHours * HOUR : null;

/** 5h 12m, or 12m under an hour. Rounds up, so "0m" only ever means now. */
export function hm(ms: number): string {
  const m = Math.ceil(Math.max(0, ms) / 60_000);
  return m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + "m";
}

/** "8:10 AM" today, "tomorrow 8:10 AM", or "Thu 8:10 AM" beyond that. */
export function clockLabel(at: number, now: number): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const midnight = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(at) - midnight(now)) / DAY);
  if (days === 0) return time;
  if (days === 1) return "tomorrow " + time;
  if (days === -1) return "yesterday " + time;
  const day = Math.abs(days) < 7 ? { weekday: "short" as const } : { month: "short" as const, day: "numeric" as const };
  return d.toLocaleDateString(undefined, day) + " " + time;
}

/** "Ready at 8:10 AM" today, "Ready tomorrow 8:10 AM" after that. */
export function readyLabel(at: number, now: number): string {
  const label = clockLabel(at, now);
  return (/^\d/.test(label) ? "Ready at " : "Ready ") + label;
}

/** What a steeping brew says about itself, on Home, in the list and on its page. */
export function steepStatus(b: Brew, now: number): { title: string; sub: string; ready: boolean } {
  const at = readyAt(b);
  if (at == null) return { title: "Steeping", sub: hm(now - b.steepStartAt!) + " so far", ready: false };
  if (now >= at) return { title: "Ready since " + clockLabel(at, now), sub: hm(now - at) + " past the plan", ready: true };
  return { title: readyLabel(at, now), sub: hm(at - now) + " to go", ready: false };
}

export const roastName = (r: Roast | undefined): string =>
  r ? "B" + (r.batch || 1) + " " + r.beanName : "Roast deleted";

export const brewTitle = (b: Brew, roasts: Roast[]): string =>
  b.inputs.map((i) => roastName(roasts.find((r) => r.id === i.roastId))).join(" + ") || "Brew";

export const brewsOf = (brews: Brew[], roastId: string): Brew[] =>
  brews.filter((b) => b.inputs.some((i) => i.roastId === roastId));

/**
 * Days between the roast and the cup. A post-roast blend goes by its largest
 * part. Undefined when that roast has been deleted: there's no date to count from.
 */
export function restDays(b: Brew, roasts: Roast[], at: number): number | undefined {
  const main = [...b.inputs].sort((x, y) => y.grams - x.grams)[0];
  const r = main && roasts.find((x) => x.id === main.roastId);
  if (!r) return undefined;
  return Math.max(0, Math.floor((at - (r.finishedAt || r.createdAt)) / DAY));
}

/**
 * The cup's rating and flavours are whatever the latest tasting that gave them
 * said, so a cold brew that improves by day three is scored as it ended up.
 */
export function withTastings(b: Brew, tastings: TastingNote[]): Brew {
  const last = <T>(pick: (t: TastingNote) => T | undefined) =>
    [...tastings].sort((x, y) => y.createdAt - x.createdAt).map(pick).find((v) => v !== undefined);
  return {
    ...b,
    tastings,
    rating: last((t) => t.rating || undefined),
    flavors: last((t) => (t.flavors && Object.keys(t.flavors).length ? t.flavors : undefined)),
  };
}

/** A blank brew. An empty id marks it as not saved yet. */
export function newBrew(roasts: Roast[], brews: Brew[], roastId?: string): Brew {
  return {
    id: "",
    createdAt: 0,
    method: "cold-immersion",
    inputs: [{ roastId: roastId || roasts[0]?.id || "", grams: 0 }],
    waterGrams: 0,
    // The grinder is equipment, not recipe: it's the same one as last time.
    grinder: brews.find((b) => b.grinder)?.grinder,
    steepTemp: "fridge",
    steepHours: DEFAULT_STEEP_HOURS,
  };
}

/** The same recipe again: everything you'd set out, nothing about how that one went. */
export function brewAgain(b: Brew, roasts: Roast[]): Brew {
  const kept = b.inputs.filter((i) => roasts.some((r) => r.id === i.roastId));
  return {
    id: "",
    createdAt: 0,
    method: b.method,
    inputs: kept.length ? kept : [{ roastId: roasts[0]?.id || "", grams: coffeeGrams(b) }],
    grinder: b.grinder,
    grind: b.grind,
    waterGrams: b.waterGrams,
    water: b.water,
    steepHours: b.steepHours,
    steepTemp: b.steepTemp,
    filter: b.filter,
    serve: b.serve,
  };
}

// ---- what makes a good cup ----

export interface CupBucket {
  label: string;
  n: number;
  rating: number;
}

function bucketed(points: { x: number; rating: number }[], edges: [number, string][]): CupBucket[] {
  return edges.flatMap(([from, label], i) => {
    const to = edges[i + 1]?.[0] ?? Infinity;
    const hit = points.filter((p) => p.x >= from && p.x < to).map((p) => p.rating);
    return hit.length ? [{ label, n: hit.length, rating: avg(hit)! }] : [];
  });
}

export function cupBySteep(brews: Brew[]): CupBucket[] {
  const pts = brews.flatMap((b) => {
    const h = b.steepStartAt != null && !isSteeping(b) ? steepHoursOf(b) : null;
    return b.rating && h != null ? [{ x: h, rating: b.rating }] : [];
  });
  return bucketed(pts, [
    [0, "Under 12h"],
    [12, "12–16h"],
    [16, "16–20h"],
    [20, "20–24h"],
    [24, "24h+"],
  ]);
}

/** One row per whole-number ratio, strongest first. */
export function cupByRatio(brews: Brew[]): CupBucket[] {
  const by = new Map<number, number[]>();
  for (const b of brews) {
    const r = ratioOf(b);
    if (!b.rating || r == null) continue;
    const k = Math.max(1, Math.round(r));
    by.set(k, [...(by.get(k) || []), b.rating]);
  }
  return [...by].sort((a, b) => a[0] - b[0]).map(([k, v]) => ({ label: "1:" + k, n: v.length, rating: avg(v)! }));
}

/** Per tasting, not per brew: one batch can be tasted on several days. */
export function cupByRest(brews: Brew[]): CupBucket[] {
  const pts = brews.flatMap((b) =>
    (b.tastings || []).flatMap((t) => (t.rating && t.restDays != null ? [{ x: t.restDays, rating: t.rating }] : [])),
  );
  return bucketed(pts, [
    [0, "Day 0–2"],
    [3, "Day 3–6"],
    [7, "Day 7–13"],
    [14, "Day 14+"],
  ]);
}
