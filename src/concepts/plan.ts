import { avg, fmt, heatOffAt } from "../lib/calc";
import { roastMetrics } from "../lib/metrics";
import { callName, oldestFirst, tag } from "../lib/progress";
import type { Roast } from "../types";

/** The one thing to change next time, worked out from the last roast of a bean. */
export interface Plan {
  last: Roast;
  next: string;
  /** As an instruction you could follow with your hands full. */
  doThis: string;
  /** Three words for a small space. */
  short: string;
  why: string;
  /** What to mark on the curve. */
  mark: { kind: "lower" | "higher"; to: number; by: number } | { kind: "longer" | "shorter"; by: number } | { kind: "same" };
}

const mean = (v: (number | null | undefined)[]) => avg(v.filter((x): x is number => x != null));
const r10 = (n: number) => Math.round(n / 10) * 10;
const r5 = (n: number) => Math.round(n / 5) * 5;
const secs = (n: number) => (n >= 60 ? fmt(n) : n + " seconds");

export function planFor(roasts: Roast[], beanName: string): Plan | null {
  const all = oldestFirst(roasts);
  const mine = all.filter((r) => r.beanName === beanName);
  const last = mine[mine.length - 1];
  if (!last) return null;
  const next = "B" + (Math.max(...all.map((r) => r.batch || 0)) + 1);
  const m = roastMetrics(last);
  const unit = last.unit || "W";
  const good = mine.filter((r) => (r.rating || 0) >= 4 && r.events?.fc && r.id !== last.id);
  const yellow = last.events?.yellowing?.t || 150;

  // Enough good ones of this bean to aim at: close the widest gap to them.
  if (good.length >= 3) {
    const gm = good.map(roastMetrics);
    const dev = mean(gm.map((x) => x.devSec));
    const dry = mean(gm.map((x) => x.watts.drying));
    const gaps = [
      dev && m.devSec ? { k: "dev", d: dev - m.devSec, n: Math.abs(dev - m.devSec) / 15 } : null,
      dry && m.watts.drying ? { k: "dry", d: dry - m.watts.drying, n: Math.abs(dry - m.watts.drying) / 25 } : null,
    ].flatMap((x) => x ?? []).sort((a, b) => b.n - a.n);
    const g = gaps[0];
    const from = `Your ${good.length} good roasts of ${callName(last)}`;
    if (g && g.n >= 1 && g.k === "dev") {
      const by = r5(Math.abs(g.d));
      return g.d > 0
        ? { last, next, doThis: `Keep the heat on ${secs(by)} longer after first crack.`, short: `${by}s longer after crack`, why: `${from} averaged ${fmt(Math.round(dev!))} there. ${tag(last)} got ${fmt(Math.round(m.devSec!))}.`, mark: { kind: "longer", by } }
        : { last, next, doThis: `Take the heat off ${secs(by)} sooner after first crack.`, short: `${by}s shorter after crack`, why: `${from} averaged ${fmt(Math.round(dev!))} there. ${tag(last)} got ${fmt(Math.round(m.devSec!))}.`, mark: { kind: "shorter", by } };
    }
    if (g && g.n >= 1)
      return { last, next, doThis: `Keep it near ${r10(dry!)}${unit} until it turns yellow.`, short: g.d < 0 ? "start gentler" : "start hotter", why: `${from} averaged that. ${tag(last)} ran at ${r10(m.watts.drying!)}${unit}.`, mark: { kind: g.d < 0 ? "lower" : "higher", to: yellow, by: Math.abs(g.d) } };
    if ((last.rating || 0) >= 4)
      return { last, next, doThis: `Change nothing. Do ${tag(last)} again.`, short: `repeat ${tag(last)}`, why: "It ran just like your other good ones. Two in a row is how you know it wasn't luck.", mark: { kind: "same" } };
  }

  const burnt = mine.filter((r) => r.tags?.some((t) => t === "Scorched" || t === "Hot spot"));
  if (burnt.includes(last) && m.watts.drying) {
    const to = r10(m.watts.drying - 30);
    return {
      last, next,
      doThis: `Start gentler. Keep it near ${to}${unit} until it turns yellow.`,
      short: "start gentler",
      why: `${burnt.length > 1 ? burnt.map(tag).join(" and ") + " both" : tag(last)} came out scorched, which usually means too much heat early. ${tag(last)} ran at ${r10(m.watts.drying)}${unit} there.`,
      mark: { kind: "lower", to: yellow, by: 30 },
    };
  }
  if (last.tags?.includes("Patchy"))
    return { last, next, doThis: "Put in 10 g less, so the beans tumble freely.", short: "10 g less", why: `${tag(last)} came out patchy, which often means they couldn't move enough.`, mark: { kind: "same" } };
  return { last, next, doThis: `Follow ${tag(last)}, and change one thing you didn't like.`, short: `follow ${tag(last)}`, why: "One change at a time is how you find out what did it.", mark: { kind: "same" } };
}

export const endOf = (r: Roast) => heatOffAt(r);
