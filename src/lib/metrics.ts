import type { Roast } from "../types";
import { devWindow, heatOffAt, lossPct, readings } from "./calc";
import type { Reading } from "./calc";

/**
 * One row of numbers per roast, the same ones jots_analyze.py prints. Times are
 * seconds from charge; the roast ends when the heat goes off (Cooling), not at
 * Drop. A number the roast wasn't logged well enough to support is null.
 */
export interface RoastMetrics {
  roastId: string;
  batch: number | null;
  /** What to group history by: the blend recipe if there is one, else the bean. */
  groupId: string;
  preheatSec: number | null;
  yellowingT: number | null;
  browningT: number | null;
  fcT: number | null;
  endT: number | null;
  dryingPct: number | null;
  /** Yellowing to first crack. */
  maillardSec: number | null;
  /** First crack to heat off. */
  devSec: number | null;
  /** Development as a share of the heated roast, 0-100. */
  dtrPct: number | null;
  lossPct: number | null;
  /** Mean watts in each phase. Null throughout for machines read in degrees. */
  watts: { drying: number | null; maillard: number | null; development: number | null };
  /** Widest watts spread while the dial sat still. Above 50 suggests line sag. */
  wattSag: number | null;
}

/** Blends first, so a mix never counts toward its main bean's numbers. */
export const groupIdOf = (r: Roast): string => r.blendId || r.beanId || r.beanName;

/** The meter lags the dial, so the first moments after a change don't count as sag. */
const SAG_SETTLE = 5;

/** Time-weighted mean over [from, to), each reading holding until the next one. */
function meanWatts(pts: Reading[], from: number | null, to: number | null): number | null {
  if (from == null || to == null || to <= from) return null;
  const inside = pts.filter((p) => p.t > from && p.t < to);
  const before = pts.filter((p) => p.t <= from);
  const first = before.length ? before[before.length - 1] : inside[0];
  if (!first) return null;
  let sum = 0;
  let t = from;
  let w = first.watts;
  for (const p of inside) {
    sum += w * (p.t - t);
    t = p.t;
    w = p.watts;
  }
  return (sum + w * (to - t)) / (to - from);
}

function widestSag(pts: Reading[], end: number | null): number | null {
  if (end == null) return null;
  const run = pts.filter((p) => p.dial != null && p.t >= 0 && p.t <= end);
  let best: number | null = null;
  for (let i = 0; i < run.length; ) {
    let j = i;
    while (j + 1 < run.length && run[j + 1].dial === run[i].dial) j++;
    const w = run.slice(i, j + 1).filter((p) => p.t - run[i].t >= SAG_SETTLE).map((p) => p.watts);
    if (w.length > 1) best = Math.max(best ?? 0, Math.max(...w) - Math.min(...w));
    i = j + 1;
  }
  return best;
}

export function roastMetrics(r: Roast): RoastMetrics {
  const ev = r.events || {};
  const pts = readings(r); // sorted by time; heatMarks are not
  const yellowingT = ev.yellowing?.t ?? null;
  const fcT = ev.fc?.t ?? null;
  const endT = heatOffAt(r) || null;
  const dev = devWindow(r);
  const inWatts = !r.axis || r.axis === "watts";
  const mean = (from: number | null, to: number | null) => (inWatts ? meanWatts(pts, from, to) : null);
  return {
    roastId: r.id,
    batch: r.batch ?? null,
    groupId: groupIdOf(r),
    preheatSec: r.preheatSec ?? null,
    yellowingT,
    browningT: ev.browning?.t ?? null,
    fcT,
    endT,
    dryingPct: yellowingT != null && endT ? (yellowingT / endT) * 100 : null,
    maillardSec: yellowingT != null && fcT != null && fcT > yellowingT ? fcT - yellowingT : null,
    devSec: dev?.seconds ?? null,
    dtrPct: dev ? dev.ratio * 100 : null,
    lossPct: lossPct(r),
    watts: {
      drying: mean(0, yellowingT),
      maillard: mean(yellowingT, fcT),
      development: dev ? mean(dev.start, dev.end) : null,
    },
    wattSag: inWatts ? widestSag(pts, endT) : null,
  };
}
