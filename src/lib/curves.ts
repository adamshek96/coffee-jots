import type { Roast } from "../types";
import { heatOffAt, readings } from "./calc";

/**
 * Curves as numbers rather than drawn paths, so a chart can be read back with a
 * finger and two roasts can be measured against each other.
 */
export interface Pt {
  t: number;
  w: number;
}

export interface Line {
  r: Roast;
  pts: Pt[];
  /** First crack on this line's own clock. */
  fc: number | null;
}

const middle = (v: number[], p: number): number => {
  const s = [...v].sort((a, b) => a - b);
  const i = p * (s.length - 1);
  const k = Math.floor(i);
  return s[k] + ((s[k + 1] ?? s[k]) - s[k]) * (i - k);
};

/** The unit most of these are in. Watts and degrees can't share an axis. */
export function unitOf(roasts: Roast[]): string {
  const n: Record<string, number> = {};
  roasts.forEach((r) => (n[r.unit || "W"] = (n[r.unit || "W"] || 0) + 1));
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || "W";
}

/** Null when there's too little logged to draw, or no first crack to line up on. */
export function lineOf(r: Roast, atFc = false): Line | null {
  const end = heatOffAt(r);
  const fc = r.events?.fc?.t ?? null;
  const pts = readings(r).filter((p) => p.t < end);
  if (pts.length < 2 || (atFc && fc == null)) return null;
  const off = atFc ? fc! : 0;
  // The last reading held until the heat came off.
  const last = pts[pts.length - 1];
  return {
    r,
    pts: [...pts.map((p) => ({ t: p.t - off, w: p.watts })), { t: end - off, w: last.watts }],
    fc: fc == null ? null : fc - off,
  };
}

export const linesOf = (roasts: Roast[], atFc = false): Line[] => {
  const u = unitOf(roasts);
  return roasts.filter((r) => (r.unit || "W") === u).flatMap((r) => lineOf(r, atFc) ?? []);
};

/** Null outside the line's own span. */
export function heatAt(pts: Pt[], t: number): number | null {
  if (!pts.length || t < pts[0].t || t > pts[pts.length - 1].t) return null;
  for (let i = 1; i < pts.length; i++) {
    if (t > pts[i].t) continue;
    const a = pts[i - 1];
    const b = pts[i];
    return b.t === a.t ? b.w : a.w + ((b.w - a.w) * (t - a.t)) / (b.t - a.t);
  }
  return pts[pts.length - 1].w;
}

export interface Typical {
  n: number;
  med: Pt[];
  lo: Pt[];
  hi: Pt[];
  fc: number | null;
}

const STEP = 10;

/** The middle run and the middle half around it. Under three runs there is no typical. */
export function typical(lines: Line[]): Typical | null {
  if (lines.length < 3) return null;
  const from = Math.min(...lines.map((l) => l.pts[0].t));
  const to = Math.max(...lines.map((l) => l.pts[l.pts.length - 1].t));
  // Out in the tails a straggler or two would bend the line all by itself.
  const enough = Math.max(2, Math.round(lines.length * 0.4));
  const out: Typical = { n: lines.length, med: [], lo: [], hi: [], fc: null };
  for (let t = Math.ceil(from / STEP) * STEP; t <= to; t += STEP) {
    const v = lines.flatMap((l) => heatAt(l.pts, t) ?? []);
    if (v.length < enough) continue;
    out.med.push({ t, w: middle(v, 0.5) });
    out.lo.push({ t, w: middle(v, 0.25) });
    out.hi.push({ t, w: middle(v, 0.75) });
  }
  const fc = lines.flatMap((l) => l.fc ?? []);
  if (fc.length >= 3) out.fc = middle(fc, 0.5);
  return out.med.length > 1 ? out : null;
}

/** How far apart two roasts ran, in watts, from charge until the shorter one ends. */
export function apart(a: Line, b: Line): number | null {
  const end = Math.min(a.pts[a.pts.length - 1].t, b.pts[b.pts.length - 1].t);
  let sum = 0;
  let n = 0;
  for (let t = 0; t <= end; t += STEP) {
    const x = heatAt(a.pts, t);
    const y = heatAt(b.pts, t);
    if (x == null || y == null) continue;
    sum += (x - y) ** 2;
    n++;
  }
  return n >= 18 ? Math.sqrt(sum / n) : null;
}

/** The earlier roast of the same bean whose heat ran closest to this one's. */
export function twinOf(r: Roast, roasts: Roast[]): { r: Roast; watts: number } | null {
  const me = lineOf(r);
  if (!me) return null;
  return (
    roasts
      .filter((x) => x.id !== r.id && x.beanName === r.beanName && x.createdAt < r.createdAt && (x.unit || "W") === (r.unit || "W"))
      .flatMap((x) => {
        const l = lineOf(x);
        const d = l && apart(me, l);
        return d == null ? [] : [{ r: x, watts: d }];
      })
      .sort((a, b) => a.watts - b.watts)[0] || null
  );
}
