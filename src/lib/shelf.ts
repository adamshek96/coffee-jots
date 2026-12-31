import type { Bean, Brew, Roast } from "../types";
import { brewsOf, gramsLeft } from "./brew";
import { LEVELS } from "./constants";

/** Where every bag stands: resting, ready, fading, or gone. */

const DAY = 86_400_000;

/** Past this many days a bag is worth using up; past the second it's off the counter. */
const PEAK_DAYS = 14;
const COUNTER_DAYS = 21;

/** Less than this in a bag isn't a brew any more. */
const EMPTY_G = 8;

/** Whole days since the roast came off. */
export const daysOff = (r: Roast, now: number): number =>
  Math.max(0, Math.floor((now - (r.finishedAt || r.createdAt)) / DAY));

/**
 * Days to leave a bag before brewing. The bean's own description wins when it
 * says so ("Best with 72+ hours rest"). Otherwise a rule of thumb: darker
 * roasts let their gas go sooner.
 */
export function restNeeded(r: Roast): number {
  const said = /(\d+)\s*\+?\s*(hour|hr|day)s?\s+(?:of\s+)?rest/i.exec(r.beanDesc || "");
  if (said) return Math.ceil(Number(said[1]) / (/^h/i.test(said[2]) ? 24 : 1));
  const i = LEVELS.findIndex((L) => L.name === r.roastLevel);
  if (i < 0) return 3;
  return i <= 3 ? 4 : i <= 4 ? 3 : 2;
}

export type BagState = "resting" | "ready" | "fading" | "past" | "brewed" | "gifted" | "finished";

export interface Bag {
  r: Roast;
  state: BagState;
  day: number;
  /** Days still to rest, 0 once it has. */
  wait: number;
  left: number | null;
  brews: Brew[];
}

export function bagOf(r: Roast, brews: Brew[], now: number): Bag {
  const mine = brewsOf(brews, r.id);
  const left = gramsLeft(r, brews);
  const day = daysOff(r, now);
  const wait = Math.max(0, restNeeded(r) - day);
  const used = mine.length > 0 && (left == null || left < EMPTY_G);
  const state: BagState = r.gone
    ? r.gone.how
    : used
      ? "brewed"
      : day > COUNTER_DAYS
        ? "past"
        : wait
          ? "resting"
          : day > PEAK_DAYS
            ? "fading"
            : "ready";
  return { r, state, day, wait, left, brews: mine };
}

const TURN: Partial<Record<BagState, number>> = { ready: 0, fading: 1, resting: 2 };

/** What's out on the counter, in the order to brew it: oldest that's still good, first. */
export const counter = (roasts: Roast[], brews: Brew[], now: number): Bag[] =>
  roasts
    .map((r) => bagOf(r, brews, now))
    .filter((b) => b.state in TURN)
    .sort((a, b) => TURN[a.state]! - TURN[b.state]! || (a.state === "resting" ? a.wait - b.wait : b.day - a.day));

/** What to say under a bag. `first` is the one at the head of the line. */
export function bagLine(b: Bag, first = false): string {
  switch (b.state) {
    case "resting":
      return b.wait === 1 ? "ready tomorrow" : `ready in ${b.wait} days`;
    case "ready":
      return first ? "brew first" : "ready";
    case "fading":
      return "use it up";
    case "past":
      return `day ${b.day}`;
    default:
      return b.state;
  }
}

// ---- the bean library ----

export interface BeanCard {
  bean: Bean;
  /** Newest first. */
  roasts: Roast[];
  best: Roast | null;
  rating: number | null;
  /** The level it's usually taken to. */
  level?: string;
  last: number;
}

export function beanCard(bean: Bean, roasts: Roast[]): BeanCard {
  const mine = roasts
    .filter((r) => (r.beanId ? r.beanId === bean.id : r.beanName === bean.name))
    .sort((a, b) => b.createdAt - a.createdAt);
  const rated = mine.filter((r) => r.rating);
  const tally: Record<string, number> = {};
  mine.forEach((r) => {
    if (r.roastLevel) tally[r.roastLevel] = (tally[r.roastLevel] || 0) + 1;
  });
  return {
    bean,
    roasts: mine,
    // mine is newest first and the sort is stable, so a tie goes to the later one.
    best: [...rated].sort((a, b) => b.rating! - a.rating!)[0] || null,
    rating: rated.length ? rated.reduce((x, r) => x + r.rating!, 0) / rated.length : null,
    level: Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0],
    last: mine[0]?.createdAt || 0,
  };
}

export type BeanSort = "recent" | "most" | "best" | "az";

export interface BeanFilter {
  q: string;
  sort: BeanSort;
  origin: string | null;
  flavor: string | null;
}

export const NO_FILTER: BeanFilter = { q: "", sort: "recent", origin: null, flavor: null };

/** Barely-there flavours don't make a bean "a fruity one". */
export const tastesOf = (b: Bean, flavor: string): boolean => (b.flavors?.[flavor] || 0) >= 2;

export function organise(cards: BeanCard[], f: BeanFilter): BeanCard[] {
  const q = f.q.trim().toLowerCase();
  const order: Record<BeanSort, (a: BeanCard, b: BeanCard) => number> = {
    recent: (a, b) => b.last - a.last,
    most: (a, b) => b.roasts.length - a.roasts.length,
    best: (a, b) => (b.rating || 0) - (a.rating || 0),
    az: (a, b) => a.bean.name.localeCompare(b.bean.name),
  };
  return cards
    .filter(({ bean: b }) => {
      if (f.origin && (b.origin || "").trim() !== f.origin) return false;
      if (f.flavor && !tastesOf(b, f.flavor)) return false;
      return !q || [b.name, b.origin, b.region, b.process, b.desc].join(" ").toLowerCase().includes(q);
    })
    .sort((a, b) => order[f.sort](a, b) || b.last - a.last);
}
