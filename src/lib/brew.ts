import type { Brew, BrewMethod, Roast, TastingNote, WaterUnit } from "../types";
import { avg } from "./calc";

/** Everything worked out from a brew, kept apart from the screens that show it. */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface Method {
  key: BrewMethod;
  label: string;
  /** Grams of water per gram of coffee, used to fill water in for you. */
  ratio: number;
  /** Usual grams of coffee. Absent means the whole bag goes in. */
  dose?: number;
}

/** The brewers on the shelf, cold ones first. Ratios and doses are common starting points. */
export const BREW_METHODS: Method[] = [
  { key: "cold-immersion", label: "Cold brew", ratio: 5 },
  { key: "cold-drip", label: "Cold drip", ratio: 8, dose: 50 },
  { key: "french-press", label: "French press", ratio: 15, dose: 30 },
  { key: "pour-over", label: "Pour over", ratio: 16, dose: 20 },
  { key: "aeropress", label: "AeroPress", ratio: 14, dose: 15 },
  { key: "moka", label: "Moka pot", ratio: 10, dose: 18 },
  { key: "espresso", label: "Espresso", ratio: 2, dose: 18 },
  { key: "other", label: "Other", ratio: 16, dose: 15 },
];

const HOT: Method = { key: "hot", label: "Hot", ratio: 16, dose: 15 };

export const methodOf = (key: BrewMethod): Method =>
  key === "hot" ? HOT : BREW_METHODS.find((m) => m.key === key) || BREW_METHODS[BREW_METHODS.length - 1];

export const isCold = (m: BrewMethod): boolean => m === "cold-immersion" || m === "cold-drip";

// ---- water, in what you pour it with ----

/** A US nutrition-label cup. Water is a gram per millilitre, which is how it's stored. */
export const CUP_ML = 240;

export const toUnit = (ml: number, u: WaterUnit): number => (u === "cups" ? ml / CUP_ML : ml);
export const fromUnit = (n: number, u: WaterUnit): number => (u === "cups" ? n * CUP_ML : n);

/** To the nearest quarter cup or 5 ml, never down to nothing. */
export function pourable(ml: number, u: WaterUnit): number {
  const step = u === "cups" ? CUP_ML / 4 : 5;
  return ml > 0 ? Math.max(step, Math.round(ml / step) * step) : 0;
}

/** 1.75, not 1.8: quarter cups are what a measuring cup has. */
export const trim2 = (n: number): string => String(Math.round(n * 100) / 100);

export function waterLabel(ml: number, u: WaterUnit): string {
  if (u === "ml") return Math.round(ml) + " ml";
  const n = trim2(ml / CUP_ML);
  return n + (n === "1" ? " cup" : " cups");
}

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

/**
 * Roasted grams not yet brewed. Null when the bag was never weighed. Can't go
 * below zero, however generous the last scoop was.
 */
export function gramsLeft(r: Roast, brews: Brew[]): number | null {
  if (!r.roastedWeight) return null;
  const used = brews.reduce(
    (x, b) => x + b.inputs.reduce((y, i) => y + (i.roastId === r.id ? i.grams : 0), 0),
    0,
  );
  return Math.max(0, Math.round((r.roastedWeight - used) * 10) / 10);
}

/** What to put in: the method's usual dose, or all of it if that's less. */
export function doseFor(m: BrewMethod, r: Roast | undefined, brews: Brew[]): number {
  const left = (r && gramsLeft(r, brews)) || 0;
  const dose = methodOf(m).dose;
  return dose ? (left ? Math.min(dose, left) : dose) : left;
}

/** A brew set out and ready to start. An empty id marks it as not saved yet. */
export function newBrew(roasts: Roast[], brews: Brew[], roastId?: string, method: BrewMethod = "cold-immersion"): Brew {
  const r = roasts.find((x) => x.id === roastId) || roasts[0];
  return {
    id: "",
    createdAt: 0,
    method,
    inputs: [{ roastId: r?.id || "", grams: doseFor(method, r, brews) }],
    waterGrams: 0,
    // You settle on a steep: start from the last one rather than a rule of thumb.
    steepHours: isCold(method)
      ? (brews.find((b) => b.method === method && b.steepHours)?.steepHours ?? DEFAULT_STEEP_HOURS)
      : undefined,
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

// ---- what you've made ----

export interface MethodStat {
  method: Method;
  n: number;
  rating: number | null;
}

export interface BrewStats {
  total: number;
  thisMonth: number;
  coffee: number;
  waterMl: number;
  /** Most made first. */
  methods: MethodStat[];
  /** The bean that ends up in the cup most often. */
  bean: { name: string; n: number } | null;
}

export function brewStats(brews: Brew[], roasts: Roast[], now: number): BrewStats {
  const by = new Map<BrewMethod, Brew[]>();
  const beans: Record<string, number> = {};
  const month = new Date(now);
  let thisMonth = 0;
  for (const b of brews) {
    const k = methodOf(b.method).key;
    by.set(k, [...(by.get(k) || []), b]);
    const d = new Date(b.createdAt);
    if (d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth()) thisMonth++;
    // Once per brew, however many batches of the same bean went in.
    new Set(b.inputs.map((i) => roasts.find((r) => r.id === i.roastId)?.beanName)).forEach((name) => {
      if (name) beans[name] = (beans[name] || 0) + 1;
    });
  }
  const top = Object.entries(beans).sort((a, b) => b[1] - a[1])[0];
  return {
    total: brews.length,
    thisMonth,
    coffee: brews.reduce((x, b) => x + coffeeGrams(b), 0),
    waterMl: brews.reduce((x, b) => x + b.waterGrams, 0),
    methods: [...by]
      .map(([k, v]) => ({
        method: methodOf(k),
        n: v.length,
        rating: avg(v.flatMap((b) => (b.rating ? [b.rating] : []))),
      }))
      .sort((a, b) => b.n - a.n),
    bean: top ? { name: top[0], n: top[1] } : null,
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
