import type { Roast } from "../types";
import { avg, devPct, fmt, lossPct, originStamps } from "./calc";
import { twinOf } from "./curves";
import { roastMetrics } from "./metrics";

/** How the roasting is going: month by month, batch by batch, and what's next to reach. */

const DAY = 86400000;
export const oldestFirst = (roasts: Roast[]) => [...roasts].sort((a, b) => a.createdAt - b.createdAt);
export const tag = (r: Roast) => "B" + (r.batch || 1);
export const onDay = (t: number) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
export const many = (n: number, one: string, more = one + "s") => `${n} ${n === 1 ? one : more}`;
const nums = (v: (number | null | undefined)[]) => v.filter((x): x is number => x != null && x !== 0);
export const meanRating = (roasts: Roast[]) => avg(nums(roasts.map((r) => r.rating)));
export const kilos = (g: number) => (g >= 1000 ? (g / 1000).toFixed(2) + " kg" : Math.round(g) + " g");
export const greenOf = (roasts: Roast[]) => roasts.reduce((a, r) => a + (r.greenWeight || 0), 0);

const WORDS = 3;
/** "Costa Rica Tarrazú El Mango" is a label; "Tarrazú El Mango" is what you'd call it. */
export function callName(r: { beanName: string; origin?: string }): string {
  const o = (r.origin || "").trim();
  const n = o && r.beanName.toLowerCase().startsWith(o.toLowerCase()) ? r.beanName.slice(o.length).trim() : r.beanName;
  const words = n.split(/\s+/);
  if (words.length <= WORDS) return n || r.beanName;
  words.length = WORDS;
  // Never stop on a word that leads into the next one.
  while (words.length > 1 && /^(la|el|los|las|de|del|do|da|don|the|of|and)$/i.test(words[words.length - 1])) words.pop();
  return words.join(" ");
}

/** The first thing written about a roast. */
export function said(r: Roast, max = 96): string {
  const first = (r.notes || "").split(/\n/)[0].trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  const stop = cut.search(/[.!?](?=[^.!?]*$)/);
  return stop > 14 ? cut.slice(0, stop + 1) : cut.slice(0, cut.lastIndexOf(" ")) + "…";
}

export interface Month {
  key: number;
  short: string;
  long: string;
  roasts: Roast[];
}

/** The last `n` months up to now, empty ones included. */
export function months(roasts: Roast[], now: number, n = 6): Month[] {
  const d = new Date(now);
  return Array.from({ length: n }, (_, i) => {
    const m = new Date(d.getFullYear(), d.getMonth() - (n - 1 - i), 1);
    const next = new Date(m.getFullYear(), m.getMonth() + 1, 1).getTime();
    return {
      key: m.getTime(),
      short: m.toLocaleDateString(undefined, { month: "short" }),
      long: m.toLocaleDateString(undefined, { month: "long" }),
      roasts: roasts.filter((r) => r.createdAt >= m.getTime() && r.createdAt < next),
    };
  });
}

export interface Trail {
  key: "rating" | "fc" | "dev" | "loss";
  label: string;
  pts: { r: Roast; v: number }[];
  /** Mean of each roast and the four before it. */
  run: number[];
  show: (n: number) => string;
}

/** Each number batch by batch, oldest first. */
export function trails(roasts: Roast[]): Trail[] {
  const time = (n: number) => fmt(Math.round(n));
  const rows: [Trail["key"], string, (r: Roast) => number | null | undefined, (n: number) => string][] = [
    ["rating", "Rating", (r) => r.rating || null, (n) => n.toFixed(1) + "★"],
    ["fc", "First crack", (r) => r.events?.fc?.t, time],
    ["dev", "Development", (r) => roastMetrics(r).devSec, time],
    ["loss", "Weight loss", lossPct, (n) => n.toFixed(1) + "%"],
  ];
  const all = oldestFirst(roasts);
  return rows.flatMap(([key, label, of, show]) => {
    const pts = all.flatMap((r) => {
      const v = of(r);
      return v == null ? [] : [{ r, v }];
    });
    if (pts.length < 3) return [];
    const run = pts.map((_, i) => avg(pts.slice(Math.max(0, i - 4), i + 1).map((p) => p.v))!);
    return [{ key, label, pts, run, show }];
  });
}

const width = (v: number[]) => Math.max(...v) - Math.min(...v);

/** How far apart the first ten and the latest ten landed. Null until they don't overlap. */
export function steadier(t: Trail, n = 10): { first: number; last: number } | null {
  if (t.pts.length < n * 2) return null;
  const v = t.pts.map((p) => p.v);
  return { first: width(v.slice(0, n)), last: width(v.slice(-n)) };
}

export interface Reached {
  at: number;
  title: string;
  r?: Roast;
}
export interface Ahead {
  title: string;
  have: number;
  need: number;
  left: string;
}

const COUNTS = [1, 10, 25, 50, 75, 100, 150, 200, 300, 400, 500, 750, 1000];
const KILOS = [1, 2.5, 5, 10, 15, 25, 50, 100];
const PLACES = [3, 5, 8, 10, 12, 15];

/** The longest run of 4★ or better, and the one still going. */
export function streaks(roasts: Roast[]): { best: Roast[]; now: Roast[] } {
  let best: Roast[] = [];
  let now: Roast[] = [];
  oldestFirst(roasts)
    .filter((r) => r.rating)
    .forEach((r) => {
      now = r.rating! >= 4 ? [...now, r] : [];
      if (now.length > best.length) best = now;
    });
  return { best, now };
}

export function milestones(roasts: Roast[]): { reached: Reached[]; ahead: Ahead[] } {
  const all = oldestFirst(roasts);
  const reached: Reached[] = [];
  const ahead: Ahead[] = [];
  if (!all.length) return { reached, ahead };

  COUNTS.forEach((n) => all[n - 1] && reached.push({ at: all[n - 1].createdAt, title: n === 1 ? "First roast" : `Roast number ${n}`, r: all[n - 1] }));
  const next = COUNTS.find((n) => n > all.length);
  if (next) ahead.push({ title: `Roast number ${next}`, have: all.length, need: next, left: `${next - all.length} to go` });

  let g = 0;
  all.forEach((r) => {
    const was = g;
    g += r.greenWeight || 0;
    KILOS.forEach((k) => was < k * 1000 && g >= k * 1000 && reached.push({ at: r.createdAt, title: `${k} kg of green roasted`, r }));
  });
  const kg = KILOS.find((k) => k * 1000 > g);
  if (g && kg) ahead.push({ title: `${kg} kg of green`, have: g / 1000, need: kg, left: `${kilos(kg * 1000 - g)} to go` });

  const st = originStamps(roasts);
  PLACES.forEach((n) => st[n - 1] && reached.push({ at: st[n - 1].firstTs!, title: `${n} countries stamped` }));
  const pl = PLACES.find((n) => n > st.length);
  if (st.length && pl) ahead.push({ title: `${pl} countries stamped`, have: st.length, need: pl, left: `${pl - st.length} to go` });

  [4, 5].forEach((n) => {
    const r = all.find((x) => x.rating === n);
    if (r) reached.push({ at: r.createdAt, title: `First ${n}★`, r });
  });
  const run = streaks(roasts);
  if (run.best.length >= 3) {
    const r = run.best[run.best.length - 1];
    reached.push({ at: r.createdAt, title: `${run.best.length} roasts in a row at 4★ or better`, r });
  }
  return {
    reached: reached.sort((a, b) => b.at - a.at),
    ahead: ahead.sort((a, b) => b.have / b.need - a.have / a.need),
  };
}

// ---- fresh findings ----

export interface Finding {
  key: string;
  title: string;
  /** What it rests on, so it can be weighed. */
  why: string;
  bars?: { label: string; v: number; show: string; on?: boolean }[];
  /** Two roasts worth laying over each other. */
  pair?: [Roast, Roast];
  /** Every rated roast in order, the ones in question filled in. */
  ticks?: { on: boolean }[];
}

const MIN = 5;
const clock = (n: number) => (Math.abs(n) >= 60 ? fmt(Math.round(Math.abs(n))) : Math.round(Math.abs(n)) + "s");

/** Everything the journal can currently say. `deal` picks the hand. */
export function findings(roasts: Roast[], now: number): { latest: Finding[]; pool: Finding[] } {
  const all = oldestFirst(roasts);
  const latest: Finding[] = [];
  const pool: Finding[] = [];
  const last = all[all.length - 1];
  if (!last) return { latest, pool };

  // ---- about the roast you just did
  // The closest of one or two isn't a finding, so a new bean leaves this to the roast before it.
  const known = all.slice(-4).reverse().find((r) => all.filter((x) => x.beanName === r.beanName && x.createdAt < r.createdAt).length >= 3);
  const twin = known && twinOf(known, all);
  if (known && twin)
    latest.push({
      key: "twin",
      title: `${tag(known)} ran most like ${tag(twin.r)}`,
      why: `Same bean, about ${Math.round(twin.watts)}${known.unit || "W"} apart on average.${twin.r.rating && known.rating ? ` That one got ${twin.r.rating}★, this one ${known.rating}★.` : ""}`,
      pair: [known, twin.r],
    });

  // ---- two halves of the day's work
  const days = new Map<string, Roast[]>();
  all.forEach((r) => {
    const k = new Date(r.createdAt).toDateString();
    days.set(k, [...(days.get(k) || []), r]);
  });
  const twice = [...days.values()].filter((d) => d.length > 1 && d[0].rating && d[1].rating);
  if (twice.length >= MIN) {
    const a = avg(twice.map((d) => d[0].rating!))!;
    const b = avg(twice.map((d) => d[1].rating!))!;
    if (Math.abs(a - b) >= 0.3)
      pool.push({
        key: "second",
        title: a > b ? "Your first roast of the day is usually the better one" : "Your second roast of the day is usually the better one",
        why: `On the ${twice.length} days you roasted twice or more.`,
        bars: [
          { label: "First", v: a, show: a.toFixed(1) + "★", on: a > b },
          { label: "Second", v: b, show: b.toFixed(1) + "★", on: b > a },
        ],
      });
  }

  // ---- your most roasted bean, then and now
  const by: Record<string, Roast[]> = {};
  all.forEach((r) => (by[r.beanName] ||= []).push(r));
  const fav = Object.values(by).sort((a, b) => b.length - a.length)[0];
  if (fav.length >= MIN * 2) {
    const dev = fav.flatMap((r) => roastMetrics(r).devSec ?? []);
    const a = avg(dev.slice(0, MIN));
    const b = avg(dev.slice(-MIN));
    if (dev.length >= MIN * 2 && a && b && Math.abs(a - b) >= 8)
      pool.push({
        key: "devthen",
        title: `You're developing ${callName(fav[0])} ${clock(b - a)} ${b > a ? "longer" : "shorter"} than you used to`,
        why: `Your first ${MIN} roasts of it against your latest ${MIN}.`,
        bars: [
          { label: "First " + MIN, v: a, show: fmt(Math.round(a)) },
          { label: "Latest " + MIN, v: b, show: fmt(Math.round(b)), on: true },
        ],
      });
    const good = fav.filter((r) => r.rating && r.rating >= 4 && r.events?.fc && roastMetrics(r).devSec);
    if (good.length >= MIN) {
      const fc = avg(good.map((r) => r.events.fc!.t))!;
      const dv = avg(good.map((r) => roastMetrics(r).devSec!))!;
      pool.push({
        key: "aim",
        title: `For ${callName(fav[0])}, aim for first crack near ${fmt(Math.round(fc))}, then ${fmt(Math.round(dv))} more`,
        why: `The average of your ${good.length} roasts of it at 4★ or better.`,
        pair: good.length > 1 ? [good[good.length - 1], good[good.length - 2]] : undefined,
      });
    }
  }

  // ---- time away
  const gaps = all.slice(1).map((r, i) => ({ r, d: (r.createdAt - all[i].createdAt) / DAY }));
  const cold = gaps.filter((x) => x.d >= 4 && x.r.rating);
  const warm = gaps.filter((x) => x.d < 4 && x.r.rating);
  if (cold.length >= MIN && warm.length >= MIN) {
    const a = avg(cold.map((x) => x.r.rating!))!;
    const b = avg(warm.map((x) => x.r.rating!))!;
    if (Math.abs(a - b) >= 0.25)
      pool.push({
        key: "gap",
        title: b > a ? "You roast better when you keep at it" : "A few days off does your roasting good",
        why: `${warm.length} roasts within 4 days of the one before, ${cold.length} after a longer break.`,
        bars: [
          { label: "Within 4 days", v: b, show: b.toFixed(1) + "★", on: b > a },
          { label: "After a break", v: a, show: a.toFixed(1) + "★", on: a > b },
        ],
      });
  }

  // ---- tags: what's fading, what's new
  const tagged: Record<string, number[]> = {};
  all.forEach((r, i) => (r.tags || []).forEach((t) => (tagged[t] ||= []).push(i)));
  const recent = all.slice(-10);
  const firstTagged = all.find((r) => r.tags?.length);
  Object.entries(tagged).forEach(([t, at]) => {
    const n = recent.filter((r) => r.tags?.includes(t)).length;
    if (t === "Uniform" || n < 4) return;
    pool.push({
      key: "tag" + t,
      title: `${t} came up on ${n} of your last 10`,
      why: at.length > n ? `${at.length} times in the whole journal.` : `You started tagging roasts at ${tag(firstTagged!)}.`,
      ticks: recent.map((r) => ({ on: !!r.tags?.includes(t) })),
    });
  });

  // ---- development share, the last ten
  const share = recent.flatMap((r) => devPct(r) ?? []);
  if (share.length >= 8) {
    const lo = Math.min(...share);
    const hi = Math.max(...share);
    pool.push({
      key: "share",
      title: `Development has run between ${lo}% and ${hi}% lately`,
      why: `Share of the roast after first crack, last ${share.length} roasts that logged one.`,
      bars: share.map((v, i) => ({ label: i === 0 ? "oldest" : i === share.length - 1 ? "latest" : "", v, show: i === 0 || i === share.length - 1 ? v + "%" : "", on: i === share.length - 1 })),
    });
  }

  // ---- the run you're on
  const run = streaks(all);
  if (run.now.length >= 2 || run.best.length >= 3) {
    const going = run.now.length >= 2;
    const s = going ? run.now : run.best;
    pool.push({
      key: "run",
      title: going ? `${s.length} in a row at 4★ or better, and counting` : `Your best run is ${s.length} in a row at 4★ or better`,
      why: going ? `Your longest is ${run.best.length}.` : `${tag(s[0])} to ${tag(s[s.length - 1])}, ending ${onDay(s[s.length - 1].createdAt)}.`,
      ticks: all.filter((r) => r.rating).map((r) => ({ on: s.includes(r) })),
    });
  }

  // ---- this month against the last full one
  const [prev, cur] = months(all, now, 2);
  const a = meanRating(prev.roasts);
  const b = meanRating(cur.roasts);
  if (a && b && cur.roasts.length >= 3 && prev.roasts.length >= 3)
    pool.push({
      key: "month",
      title: `${cur.long} is averaging ${b.toFixed(1)}★, ${Math.abs(a - b) < 0.05 ? "level with" : b > a ? "up on" : "down on"} ${prev.long}`,
      why: `${many(prev.roasts.length, "roast")} then, ${cur.roasts.length} now.`,
      bars: [
        { label: prev.short, v: a, show: a.toFixed(1) + "★" },
        { label: cur.short, v: b, show: b.toFixed(1) + "★", on: true },
      ],
    });
  return { latest, pool };
}

/** The newest findings first, then the pool from a different place after every roast. */
export function deal(f: { latest: Finding[]; pool: Finding[] }, roastCount: number): Finding[] {
  const k = f.pool.length ? roastCount % f.pool.length : 0;
  return [...f.latest, ...f.pool.slice(k), ...f.pool.slice(0, k)];
}
