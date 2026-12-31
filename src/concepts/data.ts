import type { Bean, Roast } from "../types";
import { avg, fmt, lossPct, originStamps } from "../lib/calc";
import { FAMILIES } from "../lib/constants";
import { roastMetrics } from "../lib/metrics";

/** What the three Insights directions draw from. Everything here is worked out from the journal. */

export const DAY = 86400000;
export const oldestFirst = (roasts: Roast[]) => [...roasts].sort((a, b) => a.createdAt - b.createdAt);
export const no = (r: Roast) => "B" + (r.batch || 1);
export const day = (t: number) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
export const many = (n: number, one: string, more = one + "s") => `${n} ${n === 1 ? one : more}`;

const WORDS = 3;
/** "Costa Rica Tarrazú El Mango" is a label; "Tarrazú El Mango" is what you'd call it. */
export function callName(r: { beanName: string; origin?: string }): string {
  const o = (r.origin || "").trim();
  const n = o && r.beanName.toLowerCase().startsWith(o.toLowerCase()) ? r.beanName.slice(o.length).trim() : r.beanName;
  const words = n.split(/\s+/);
  if (words.length <= WORDS) return n || r.beanName;
  words.length = WORDS;
  // "Yellow Honey La" stops mid-name.
  while (words.length > 1 && /^(la|el|los|las|de|del|do|da|don|the|of|and)$/i.test(words[words.length - 1])) words.pop();
  return words.join(" ");
}

/** The first thing you wrote about a roast, in your words. */
export function said(r: Roast, max = 96): string {
  const first = (r.notes || "").split(/\n/)[0].trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  const stop = cut.search(/[.!?](?=[^.!?]*$)/);
  return stop > 14 ? cut.slice(0, stop + 1) : cut.slice(0, cut.lastIndexOf(" ")) + "…";
}

export function palate(roasts: Roast[], beans: Bean[]): Record<string, number> {
  const src = roasts
    .map((r) => {
      const b = beans.find((x) => x.id === r.beanId || x.name === r.beanName);
      return b?.flavors && Object.keys(b.flavors).length ? b.flavors : r.flavors;
    })
    .filter((x): x is Record<string, number> => !!x);
  const out: Record<string, number> = {};
  // Averaged over every roast, so a flavour in one bean can't outrank one you taste weekly.
  FAMILIES.forEach((f) => {
    const a = src.length ? avg(src.map((x) => x[f.name] || 0))! : 0;
    if (a >= 0.05) out[f.name] = a;
  });
  return out;
}

export interface Trail {
  label: string;
  pts: { r: Roast; v: number }[];
  show: (n: number) => string;
  /** How wide the first and the latest ten spread, lowest to highest. */
  first: number;
  last: number;
  gap: (n: number) => string;
}

const range = (v: number[]) => Math.max(...v) - Math.min(...v);
const secs = (n: number) => (n < 60 ? Math.round(n) + "s" : fmt(Math.round(n)));

export function trails(roasts: Roast[], n = 10): Trail[] {
  const rows: [string, (r: Roast) => number | null, (n: number) => string, (n: number) => string][] = [
    ["First crack", (r) => roastMetrics(r).fcT, (v) => fmt(Math.round(v)), secs],
    ["Development", (r) => roastMetrics(r).devSec, (v) => fmt(Math.round(v)), secs],
    ["Weight loss", lossPct, (v) => v.toFixed(1) + "%", (v) => v.toFixed(1) + " pts"],
  ];
  return rows.flatMap(([label, of, show, gap]) => {
    const pts = oldestFirst(roasts).flatMap((r) => {
      const v = of(r);
      return v == null ? [] : [{ r, v }];
    });
    if (pts.length < n * 2) return [];
    const v = pts.map((p) => p.v);
    return [{ label, pts, show, gap, first: range(v.slice(0, n)), last: range(v.slice(-n)) }];
  });
}

/** Best first; between equals, the latest. */
export const topRoasts = (roasts: Roast[]) =>
  roasts.filter((r) => r.rating).sort((a, b) => b.rating! - a.rating! || b.createdAt - a.createdAt);

// ---- the story ----

export type Chapter =
  | { k: "first"; r: Roast }
  | { k: "travel"; stamps: ReturnType<typeof originStamps>; days: number }
  | { k: "found"; r: Roast; n: number; of: Roast[] }
  | { k: "best"; r: Roast; only: boolean }
  | { k: "quiet"; days: number; from: Roast; back: Roast }
  | { k: "since"; roasts: Roast[] }
  | { k: "next" };

/** Only the chapters that happened. A new journal gets a short story. */
export function chapters(roasts: Roast[]): Chapter[] {
  const all = oldestFirst(roasts);
  if (!all.length) return [];
  const out: { at: number; c: Chapter }[] = [{ at: 0, c: { k: "first", r: all[0] } }];

  // The first run of new countries, for as long as they kept coming within a month of each other.
  const st = originStamps(roasts);
  let n = 1;
  while (n < st.length && st[n].firstTs! - st[n - 1].firstTs! < 30 * DAY) n++;
  if (n >= 3) out.push({ at: 1, c: { k: "travel", stamps: st.slice(0, n), days: Math.max(1, Math.round((st[n - 1].firstTs! - st[0].firstTs!) / DAY)) } });

  const by: Record<string, Roast[]> = {};
  all.forEach((r) => (by[r.beanName] ||= []).push(r));
  const fav = Object.values(by).sort((a, b) => b.length - a.length)[0];
  if (fav.length >= 5) out.push({ at: fav[0].createdAt, c: { k: "found", r: fav[0], n: fav.length, of: all } });

  const best = topRoasts(roasts);
  if (best.length >= 3) {
    const r = best[0];
    out.push({ at: Math.max(r.createdAt, 2), c: { k: "best", r, only: best.filter((x) => x.rating === r.rating).length === 1 } });
  }

  let q = 1;
  for (let i = 1; i < all.length; i++)
    if (all[i].createdAt - all[i - 1].createdAt > all[q]?.createdAt - all[q - 1]?.createdAt) q = i;
  const gap = all.length > 5 ? Math.round((all[q].createdAt - all[q - 1].createdAt) / DAY) : 0;
  if (gap >= 14) {
    out.push({ at: all[q].createdAt, c: { k: "quiet", days: gap, from: all[q - 1], back: all[q] } });
    if (all.length - q >= 3) out.push({ at: all[q].createdAt + 1, c: { k: "since", roasts: all.slice(q) } });
  }
  return [...out.sort((a, b) => a.at - b.at).map((x) => x.c), { k: "next" }];
}
