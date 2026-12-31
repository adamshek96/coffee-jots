import { AROMAS, FAMILIES, KEYS, PHASE, SHADES, SOUNDS } from "./constants";
import type { Device, EventMap, HeatMark, MilestoneKey, Observation, Roast } from "../types";

/** 65 -> "1:05" */
export function fmt(s: number): string {
  s = Math.max(0, Math.floor(s));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

/** Like fmt, but keeps the sign — preheat times are negative (before charge). */
export function fmtSigned(s: number): string {
  return (s < 0 ? "−" : "") + fmt(Math.abs(s));
}

/** Heat-dial color ramp, straw yellow -> deep red. */
export function ramp(n: number): string[] {
  const A = [231, 193, 92];
  const B = [172, 59, 36];
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 1 : i / (n - 1);
    return (
      "#" +
      A.map((v, j) =>
        Math.round(v + (B[j] - v) * t)
          .toString(16)
          .padStart(2, "0"),
      ).join("")
    );
  });
}

export interface StampSource {
  origin: string;
  count?: number;
  date?: string;
  firstTs?: number;
}

/** Group roasts by origin into passport stamps, oldest first. */
export function originStamps(roasts: Roast[]): StampSource[] {
  const m: Record<string, { origin: string; count: number; firstTs: number }> = {};
  roasts.forEach((r) => {
    const o = (r.origin || "").trim();
    if (!o) return;
    const k = o.toLowerCase();
    if (!m[k]) m[k] = { origin: o, count: 0, firstTs: r.createdAt };
    m[k].count++;
    if (r.createdAt < m[k].firstTs) m[k].firstTs = r.createdAt;
  });
  return Object.values(m)
    .sort((a, b) => a.firstTs - b.firstTs)
    .map((s) => ({
      ...s,
      date: new Date(s.firstTs)
        .toLocaleDateString(undefined, { month: "short", year: "2-digit" })
        .replace(" ", " '"),
    }));
}

export interface StampSpec {
  c: string;
  size: number;
  dy: number;
  ml: number;
  rot: number;
  bs: "solid" | "dashed";
  bg: string;
  op: number;
  top: string;
  origin: string;
  fsTop: string;
  fsName: string;
  mid: string;
  fsMid: string;
  date: string;
  fsDate: string;
}

/**
 * One ink per origin, assigned by chronological position — the same index
 * `originStamps` hands out, so the Nth stamp here is always the Nth country
 * you roasted. Exported so the countries insight card can colour its ribbon
 * to match the passport rather than drawing from the flavour palette, which
 * made the same country show up two different colours on two screens.
 */
export const STAMP_COLORS = ["#A9613A", "#575618", "#3B4A6B", "#7A5230", "#4A6B3B"];

/** Turn an origin into a tilted circular ink stamp spec. */
export function stampify(s: StampSource, i: number, size: number, locked: boolean, dy = 0, ml = 0): StampSpec {
  const c = locked ? "#8F8776" : STAMP_COLORS[i % STAMP_COLORS.length];
  return {
    c,
    size,
    dy,
    ml,
    rot: (i % 2 === 0 ? -1 : 1) * (3 + (i % 3) * 3),
    bs: locked ? "dashed" : "solid",
    bg: locked ? "transparent" : c + "14",
    op: locked ? 0.55 : 1,
    top: locked ? "TO ROAST" : "ROASTED",
    origin: s.origin,
    fsTop: (size * 0.085).toFixed(1),
    fsName: (s.origin.length > 9 ? size * 0.115 : size * 0.15).toFixed(1),
    mid: locked ? "?" : "×" + (s.count || 1),
    fsMid: (size * (locked ? 0.15 : 0.11)).toFixed(1),
    date: locked ? "" : s.date || "",
    fsDate: (size * 0.08).toFixed(1),
  };
}

/** The two-letter tags the curve's milestones are marked with. */
export const CURVE_TAGS: Record<string, string> = {
  preheat: "PH",
  charge: "CH",
  yellowing: "YE",
  browning: "BR",
  fc: "FC",
  fcEnds: "FE",
  sc: "SC",
  cooling: "CO",
  drop: "DR",
};

export interface CurveGeom {
  path: string;
  dots: { x: string; y: string }[];
  shadeSegs: { left: string; w: string; c: string }[];
  /**
   * The milestones, sitting on the curve where they happened. `tag` is false
   * where the one before it is too close to label without the two colliding —
   * the dot still goes down, just without its name.
   */
  marks: { k: string; x: string; y: string; tag: boolean }[];
  /** Where first crack falls along the path, 0-100, or null if unmarked. */
  fcX: string | null;
  /** What the vertical axis tops out at — the label for a chart that has one. */
  hiW: number;
  dropT: number;
}

/** Compact curve used by the share card. */
export function curveFor(r: Roast): CurveGeom | null {
  const ev: EventMap = r.events || {};
  const pts = readings(r);
  if (pts.length < 2) return null;
  const dropT = ev.drop ? ev.drop.t : r.durationSec || pts[pts.length - 1].t;
  const ws = pts.map((p) => p.watts);
  let lo = Math.min(...ws);
  let hi = Math.max(...ws);
  const span = Math.max(40, hi - lo);
  // Neither watts nor a probe reading goes below zero, so the axis doesn't.
  lo = Math.max(0, Math.floor((lo - span * 0.18) / 10) * 10);
  hi = Math.ceil((hi + span * 0.18) / 10) * 10;
  // Preheat sits at negative time, so the domain starts at min(0, t).
  const minT = Math.min(0, ...pts.map((p) => p.t));
  const spanT = (dropT || 1) - minT || 1;
  const X = (t: number) => 3 + ((t - minT) / spanT) * 94;
  const Y = (w: number) => 8 + (1 - (w - lo) / (hi - lo)) * 84;
  const shadeSegs: CurveGeom["shadeSegs"] = [];
  // Same precedence as the detail view: observation timeline first, then the
  // per-milestone shades that pre-observation roasts carry.
  const shadeObs = (r.observations || []).filter((o) => o.shade != null).sort((x, y) => x.t - y.t);
  if (shadeObs.length) {
    shadeObs.forEach((o, i) => {
      const t1 = shadeObs[i + 1] ? shadeObs[i + 1].t : dropT;
      shadeSegs.push({ left: X(o.t).toFixed(2), w: (X(t1) - X(o.t)).toFixed(2), c: SHADES[o.shade!].c });
    });
  } else {
    const kk = KEYS.filter((k) => ev[k]).sort((a, b) => ev[a]!.t - ev[b]!.t);
    kk.forEach((k, i) => {
      const e = ev[k]!;
      const n = kk[i + 1] ? ev[kk[i + 1]]! : null;
      if (e.shade == null) return;
      shadeSegs.push({
        left: X(e.t).toFixed(2),
        w: (X(n ? n.t : dropT) - X(e.t)).toFixed(2),
        c: SHADES[e.shade].c,
      });
    });
  }
  // The milestones sit on the line, so they need the watts the roast was
  // actually running at that moment — read off the same polyline the curve
  // draws, rather than pinned to the top of the chart.
  const wattsAt = (t: number): number => {
    if (t <= pts[0].t) return pts[0].watts;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].t >= t) {
        const a = pts[i - 1];
        const b = pts[i];
        const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
        return a.watts + (b.watts - a.watts) * f;
      }
    }
    return pts[pts.length - 1].watts;
  };
  let labelled = -99;
  const marks = KEYS.filter((k) => ev[k])
    .sort((a, b) => ev[a]!.t - ev[b]!.t)
    .map((k) => {
      const x = X(ev[k]!.t);
      const tag = x - labelled >= 11;
      if (tag) labelled = x;
      return { k: CURVE_TAGS[k] || k.slice(0, 2).toUpperCase(), x: x.toFixed(2), y: Y(wattsAt(ev[k]!.t)).toFixed(2), tag };
    });

  return {
    path: pts.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(2) + "," + Y(p.watts).toFixed(2)).join(" "),
    dots: pts.map((p) => ({ x: X(p.t).toFixed(2), y: Y(p.watts).toFixed(2) })),
    shadeSegs,
    marks,
    fcX: ev.fc ? X(ev.fc.t).toFixed(2) : null,
    hiW: hi,
    dropT,
  };
}

export interface WheelGeom {
  rings: { pts: string; tickY: string; tick: string }[];
  spokes: { x: string; y: string }[];
  poly: string;
  labels: { name: string; val: string; left: string; top: string; bg: string; fg: string; bd: string }[];
  tips: { x: string; y: string; t: string; c: string; op: number }[];
  vertexDots: { x: string; y: string; c: string; r: number }[];
  chips: { name: string; c: string; dots: string }[];
}

const ABBR: Record<string, string> = {
  Fruity: "FR",
  Sweet: "SW",
  "Nutty/Cocoa": "NU",
  Spicy: "SP",
  Floral: "FL",
  Herbal: "HE",
  Roasted: "RO",
  Earthy: "EA",
};

/** Radar-wheel geometry for a flavors map (family -> 0-5). */
export function wheelGeom(flavors: Record<string, number>): WheelGeom {
  const R = 62;
  const CTR = 100;
  const n = FAMILIES.length;
  const pt = (i: number, r: number): [number, number] => {
    const a = ((-90 + i * (360 / n)) * Math.PI) / 180;
    return [CTR + Math.cos(a) * r, CTR + Math.sin(a) * r];
  };
  const rings = [1, 2, 3, 4, 5].map((k) => ({
    pts: FAMILIES.map((_, i) =>
      pt(i, (R * k) / 5)
        .map((v) => v.toFixed(1))
        .join(","),
    ).join(" "),
    tickY: (CTR - (R * k) / 5 + 3).toFixed(1),
    tick: String(k),
  }));
  const spokes = FAMILIES.map((_, i) => {
    const p = pt(i, R);
    return { x: p[0].toFixed(1), y: p[1].toFixed(1) };
  });
  const poly = FAMILIES.map((f, i) =>
    pt(i, R * ((flavors[f.name] || 0) / 5))
      .map((v) => v.toFixed(1))
      .join(","),
  ).join(" ");
  const labels = FAMILIES.map((f, i) => {
    const a = ((-90 + i * (360 / n)) * Math.PI) / 180;
    const v = flavors[f.name] || 0;
    return {
      name: f.name,
      val: String(v),
      left: (50 + Math.cos(a) * 43).toFixed(1),
      top: (50 + Math.sin(a) * 43).toFixed(1),
      bg: v ? f.c : "#EFEBE2",
      fg: v ? (f.name === "Floral" ? "#241D16" : "#F4F1E9") : "#6B6154",
      bd: v ? f.c : "#B7AF9F",
    };
  });
  const tips = FAMILIES.map((f, i) => {
    const p = pt(i, R + 16);
    const v = flavors[f.name] || 0;
    return { x: p[0].toFixed(1), y: (p[1] + 3.5).toFixed(1), t: ABBR[f.name], c: v ? f.c : "#A39B8B", op: v ? 1 : 0.55 };
  });
  const vertexDots = FAMILIES.map((f, i) => {
    const v = flavors[f.name] || 0;
    const p = pt(i, R * (v / 5));
    return { x: p[0].toFixed(1), y: p[1].toFixed(1), c: v ? f.c : "#B7AF9F", r: v ? 4.6 : 2.2 };
  });
  const chips = FAMILIES.filter((f) => flavors[f.name])
    .sort((x, y) => flavors[y.name] - flavors[x.name])
    .map((f) => ({ name: f.name, c: f.c, dots: "●".repeat(Math.round(flavors[f.name])) }));
  return { rings, spokes, poly, labels, chips, tips, vertexDots };
}

export const avg = (a: number[]): number | null => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export const lossPct = (r: { greenWeight?: number; roastedWeight?: number | null }): number | null =>
  typeof r.roastedWeight === "number" && r.greenWeight
    ? ((r.greenWeight - r.roastedWeight) / r.greenWeight) * 100
    : null;

interface RoastLike {
  events?: EventMap;
  heatMarks?: HeatMark[];
  durationSec?: number;
}

export interface Reading {
  t: number;
  dial?: number;
  fan?: string | null;
  watts: number;
  shade?: number;
  /** The milestone this reading belongs to, or null for a free-standing mark. */
  key: MilestoneKey | null;
  /** Against the reading before it: -1 down, 1 up, 0 level. Null for the first. */
  dir: -1 | 0 | 1 | null;
}

/**
 * Every moment the heat was on record, milestones and free-standing marks
 * alike, in the order they happened.
 *
 * One timeline feeds the curve, the log sheet and the detail table, so a mark
 * can't show up in one and be missing from another. Direction is computed here
 * rather than stored, because "up" only means anything relative to whatever
 * reading came before it — which changes as marks are added between them.
 */
export function readings(r: RoastLike): Reading[] {
  const ev = r.events || {};
  const pts: Omit<Reading, "dir">[] = KEYS.filter((k) => ev[k]).map((k) => ({ ...ev[k]!, key: k }));
  // Roasts logged while heat changes were a milestone keep theirs in `events`.
  if (ev.extend) pts.push({ ...ev.extend, key: null });
  for (const m of r.heatMarks || []) pts.push({ ...m, key: null });
  pts.sort((a, b) => a.t - b.t);

  return pts.map((p, i) => {
    const prev = pts[i - 1];
    let dir: -1 | 0 | 1 | null = null;
    if (prev) {
      // The dial leads where the machine has one; the meter only follows it.
      if (prev.dial != null && p.dial != null && p.dial !== prev.dial) dir = p.dial > prev.dial ? 1 : -1;
      else if (p.watts !== prev.watts) dir = p.watts > prev.watts ? 1 : -1;
      else dir = 0;
    }
    return { ...p, dir };
  });
}

/** The free-standing heat marks only, in order, with direction resolved. */
export const heatMarksOf = (r: RoastLike): Reading[] => readings(r).filter((x) => x.key === null);

/** "↓" / "↑" / "·" — which way the heat went, at a glance. */
export const dirArrow = (dir: -1 | 0 | 1 | null): string => (dir == null ? "" : dir < 0 ? "\u2193" : dir > 0 ? "\u2191" : "\u00b7");

/**
 * When the heat came off: Cooling if it was tapped, otherwise the Drop.
 *
 * Everything after this point is the beans coasting in a cold machine, which
 * is why it — not the Drop — is what the phases are measured against. Measured
 * this way drying, maillard and development account for the whole roast.
 */
export function heatOffAt(r: RoastLike): number {
  const ev = r.events || {};
  const total = ev.drop ? ev.drop.t : r.durationSec || 0;
  return ev.cooling ? ev.cooling.t : total;
}

export interface DevWindow {
  /** First crack. */
  start: number;
  /** Heat off — see heatOffAt. */
  end: number;
  seconds: number;
  /** Share of the heated roast spent developing, 0–1. */
  ratio: number;
}

/**
 * Development: first crack until the heat comes off.
 *
 * Moving the heat part-way through doesn't end it. You back off to stop the
 * beans running away, or push to drive them on, and they go on developing
 * either side — so heat marks fall inside this window rather than dividing it.
 *
 * This is the single definition; every development figure in the app reads it,
 * so the number on a share card can't drift from the one on the curve.
 */
export function devWindow(r: RoastLike): DevWindow | null {
  const ev = r.events || {};
  if (!ev.fc) return null;
  const end = heatOffAt(r);
  if (!end || end <= ev.fc.t) return null;
  return { start: ev.fc.t, end, seconds: end - ev.fc.t, ratio: (end - ev.fc.t) / end };
}

/** Development as a whole-number percent, the figure shown on cards. */
export const devPct = (r: RoastLike): number | null => {
  const d = devWindow(r);
  return d ? Math.round(d.ratio * 100) : null;
};

/**
 * How long first crack itself ran — FC Ends minus FC. Nothing else in the app
 * reads this; it's FC Ends' one honest job now that it no longer bounds
 * development. Tap it or don't — the roast is complete either way — but if
 * you do, this is what you get for it: a real number, not a formality.
 */
export const crackDuration = (r: RoastLike): number | null => {
  const ev = r.events || {};
  if (!ev.fc || !ev.fcEnds) return null;
  const d = ev.fcEnds.t - ev.fc.t;
  return d > 0 ? d : null;
};

export interface PhaseSeg {
  key: string;
  label: string;
  /** Seconds this phase ran. */
  d: number;
}

/**
 * Drying / Maillard / Development, as the seconds each actually ran — the
 * phase breakdown a roast's own milestones support. Returns whichever
 * phases that roast has the marks for; a roast with no yellowing tap, say,
 * just has no Drying segment rather than a zero-width one.
 *
 * Split out from the chart geometry below because a card can want the
 * phase breakdown without the curve, or the curve without it — the finish
 * screen and the detail screen each ask for a different mix.
 */
export function phaseBreakdown(r: RoastLike): { phases: PhaseSeg[]; total: number } {
  const ev = r.events || {};
  const dw = devWindow(r);
  const phases: PhaseSeg[] = [];
  if (ev.yellowing) phases.push({ key: "drying", label: "Drying", d: ev.yellowing.t });
  if (ev.yellowing && ev.fc) phases.push({ key: "maillard", label: "Maillard", d: ev.fc.t - ev.yellowing.t });
  if (dw) phases.push({ key: "development", label: "Development", d: dw.seconds });
  return { phases, total: phases.reduce((x, p) => x + p.d, 0) || 1 };
}

export interface CurveChartDot {
  x: string;
  y: string;
  tag: string;
  /** A free-standing heat mark rather than a named milestone — drawn smaller. */
  mark: boolean;
  /** The time label under this point, or "" where it would collide with the last one shown. */
  tl: string;
  tagShift: string;
}

export interface CurveChartGeom {
  curvePath: string;
  curveDots: CurveChartDot[];
  /** A second roast's curve, overlaid for comparison — null when there isn't one. */
  comparePath: string | null;
  shadeSegs: { left: string; w: string; c: string }[];
  yTicks: { topPct: string; label: string }[];
  phaseRects: { left: string; w: string; fill: string }[];
  /** The heat dial's own shape, as a staircase — "" when the device has no dial. */
  dialPath: string;
}

const EMPTY_CURVE_GEOM: CurveChartGeom = {
  curvePath: "",
  curveDots: [],
  comparePath: null,
  shadeSegs: [],
  yTicks: [],
  phaseRects: [],
  dialPath: "",
};

/**
 * Everything the detailed watts-curve card draws, as one geometry object —
 * the curve itself, a milestone dot and tag on every point, the bean-colour
 * strip, the phase-tint bands behind the line, the axis ticks, and the heat
 * dial's own staircase. One function because every piece of it shares the
 * same X(t)/Y(watts) mapping; computing them separately would mean passing
 * that mapping across a function boundary or risking two pieces drawn to
 * two subtly different scales.
 *
 * `dialMax` is the device's own — pass the live snapshot's `heatMax` for a
 * roast still in progress, or look it up by device name for a saved one, the
 * way the two callers of this each already know how to.
 *
 * `cmpR` overlays a second roast's curve on the same axes, clamped to this
 * roast's own domain so a longer comparison roast doesn't stretch the chart.
 */
export function curveChartGeom(
  r: RoastLike & { observations?: Observation[] },
  dialMax: number,
  cmpR?: { events?: EventMap } | null,
): CurveChartGeom {
  const ev = r.events || {};
  const pts = readings(r);
  if (pts.length < 2) return EMPTY_CURVE_GEOM;

  const dropT = ev.drop ? ev.drop.t : r.durationSec || pts[pts.length - 1].t;
  const maxT = dropT || pts[pts.length - 1].t || 1;
  // A preheat tap sits at negative time, so the x-domain starts at min(0, t).
  const minT = Math.min(0, ...pts.map((p) => p.t));
  const spanT = maxT - minT || 1;
  const ws = pts.map((p) => p.watts);
  let lo = Math.min(...ws);
  let hi = Math.max(...ws);
  const span = Math.max(40, hi - lo);
  // Neither watts nor a probe reading goes below zero, so the axis doesn't.
  lo = Math.max(0, Math.floor((lo - span * 0.18) / 10) * 10);
  hi = Math.ceil((hi + span * 0.18) / 10) * 10;
  const X = (t: number) => 4 + ((t - minT) / spanT) * 92;
  const Y = (w: number) => 8 + (1 - (w - lo) / (hi - lo)) * 84;

  const curvePath = pts.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(2) + "," + Y(p.watts).toFixed(2)).join(" ");

  let lastLabel = -99;
  let lastTag = -99;
  let tagAlt = false;
  const curveDots: CurveChartDot[] = pts.map((p) => {
    const xp = X(p.t);
    const showTl = xp - lastLabel >= 9;
    if (showTl) lastLabel = xp;
    if (xp - lastTag < 8) tagAlt = !tagAlt;
    else tagAlt = false;
    lastTag = xp;
    return {
      x: xp.toFixed(2),
      y: Y(p.watts).toFixed(2),
      tag: p.key ? CURVE_TAGS[p.key] || "" : "",
      mark: p.key === null,
      tl: showTl ? fmtSigned(p.t) : "",
      tagShift: tagAlt ? "-320%" : "-190%",
    };
  });

  let comparePath: string | null = null;
  if (cmpR) {
    const cev = cmpR.events || {};
    const cpts = (KEYS.map((k) => cev[k] || null).filter(Boolean) as { t: number; watts: number }[]).sort(
      (a, b) => a.t - b.t,
    );
    comparePath = cpts
      .map(
        (p, i) =>
          (i ? "L" : "M") + X(Math.min(p.t, maxT)).toFixed(2) + "," + Y(Math.max(lo, Math.min(hi, p.watts))).toFixed(2),
      )
      .join(" ");
  }

  // Prefer the free-running observation timeline; fall back to the per-event
  // shades that roasts logged before observations existed still carry.
  const shadeSegs: { left: string; w: string; c: string }[] = [];
  const shadeObs = (r.observations || []).filter((o) => o.shade != null).sort((x, y) => x.t - y.t);
  if (shadeObs.length) {
    shadeObs.forEach((o, i) => {
      const t1 = shadeObs[i + 1] ? shadeObs[i + 1].t : dropT;
      shadeSegs.push({ left: X(o.t).toFixed(2), w: (X(t1) - X(o.t)).toFixed(2), c: SHADES[o.shade!].c });
    });
  } else {
    const kk = KEYS.filter((k) => ev[k]).sort((a, b) => ev[a]!.t - ev[b]!.t);
    kk.forEach((k, i) => {
      const e = ev[k]!;
      const nxt = kk[i + 1] ? ev[kk[i + 1]]! : null;
      if (e.shade == null) return;
      // Share the curve's x-mapping so the strip lines up when a preheat
      // point pushes the domain negative.
      shadeSegs.push({ left: X(e.t).toFixed(2), w: (X(nxt ? nxt.t : dropT) - X(e.t)).toFixed(2), c: SHADES[e.shade].c });
    });
  }

  const mid = Math.round((lo + hi) / 2 / 10) * 10;
  const yTicks = [hi, mid, lo].map((w) => ({ topPct: Y(w).toFixed(2), label: String(w) }));

  const dw = devWindow(r);
  const rects: { left: number; w: number; fill: string }[] = [];
  if (ev.yellowing) rects.push({ left: X(0), w: X(ev.yellowing.t) - X(0), fill: PHASE.drying + "2E" });
  if (ev.yellowing && ev.fc)
    rects.push({ left: X(ev.yellowing.t), w: X(ev.fc.t) - X(ev.yellowing.t), fill: PHASE.maillard + "2E" });
  if (dw) rects.push({ left: X(dw.start), w: X(dw.end) - X(dw.start), fill: PHASE.development + "2E" });
  const phaseRects = rects.map((x) => ({ left: x.left.toFixed(2), w: x.w.toFixed(2), fill: x.fill }));

  // The dial's own shape, as a staircase — the recipe you actually ran, the
  // same thing "preheat on 4, drop to 3, up to 5 at browning" was describing
  // in prose before there was anywhere to draw it. Shares the curve's own
  // X-mapping so the two lines stay lined up.
  let dialPath = "";
  if (dialMax > 1) {
    const dialPts = pts.filter((p): p is typeof p & { dial: number } => p.dial != null);
    if (dialPts.length >= 2) {
      const Yd = (d: number) => (1 - (d - 1) / (dialMax - 1)) * 100;
      const segs: string[] = [`M${X(dialPts[0].t).toFixed(2)},${Yd(dialPts[0].dial).toFixed(2)}`];
      for (let i = 1; i < dialPts.length; i++) {
        const prevD = dialPts[i - 1].dial;
        segs.push(`L${X(dialPts[i].t).toFixed(2)},${Yd(prevD).toFixed(2)}`);
        segs.push(`L${X(dialPts[i].t).toFixed(2)},${Yd(dialPts[i].dial).toFixed(2)}`);
      }
      // hold the last reading out to where the curve ends
      segs.push(`L${X(maxT).toFixed(2)},${Yd(dialPts[dialPts.length - 1].dial).toFixed(2)}`);
      dialPath = segs.join(" ");
    }
  }

  return { curvePath, curveDots, comparePath, shadeSegs, yTicks, phaseRects, dialPath };
}

export interface DialHint {
  dial: number;
  /** What this dial typically reads, to the nearest 5. */
  watts: number;
  /** How many past readings stand behind it. */
  n: number;
  /** Half the p25–p75 spread, rounded — how tightly it actually clusters. */
  spread: number;
}

/** Below this the "usually reads" claim is a guess, not a pattern. */
const DIAL_HINT_MIN = 8;

/**
 * What this machine reads at a given dial position, learned from the journal.
 *
 * A dial is a position, not a power setting — the watts it lands on are a
 * property of the machine and the mains, and this journal shows them landing
 * in a very tight band: 196 readings at dial 3 sit between 905 and 915.
 * Knowing that turns "move the dial, then tap +10 eleven times" into one tap.
 *
 * Scoped to one roaster, since a different machine is a different answer.
 */
export function dialWatts(roasts: Roast[], dial: number, deviceName?: string): DialHint | null {
  const vals: number[] = [];
  for (const r of roasts) {
    if (deviceName && r.deviceName && r.deviceName !== deviceName) continue;
    for (const p of readings(r)) if (p.dial === dial && p.watts) vals.push(p.watts);
  }
  if (vals.length < DIAL_HINT_MIN) return null;
  vals.sort((a, b) => a - b);
  return {
    dial,
    watts: Math.round(percentile(vals, 0.5) / 5) * 5,
    n: vals.length,
    spread: Math.round((percentile(vals, 0.75) - percentile(vals, 0.25)) / 2),
  };
}

export interface DriftStretch {
  roastId: string;
  batch: number;
  dial: number | null;
  startT: number;
  endT: number;
  startW: number;
  endW: number;
  /** watts, end minus start */
  delta: number;
  perMin: number;
  phase: "before" | "development";
  /**
   * Flat: inside the noise band, nothing worth explaining. Settling: the
   * change landed within SETTLE_WINDOW of the hold's own start — which is
   * always the moment right after a dial move — so it reads as the element
   * still catching up to what you just did, not something separate from it.
   * Drift: the change showed up later in the hold, with nothing touched in
   * between — the part that's actually unexplained. Unresolved: looks like
   * drift, but the next mark after the hold started didn't land until past
   * SETTLE_WINDOW — there's no reading inside the window to actually confirm
   * it wasn't just settling that you happened not to catch. Called out rather
   * than folded into "drift", since that would be claiming more precision
   * than two marks a few minutes apart can honestly give.
   */
  mechanism: "flat" | "settling" | "drift" | "unresolved";
}

/**
 * How long after landing on a dial a watts change still counts as "catching
 * up" rather than "drifting on its own." Generous on purpose: a resistive
 * element doesn't snap to a new setting instantly, and every mark here also
 * carries however long it took to actually turn the dial, read the meter and
 * press the button on the phone — a human couple of seconds at the fastest,
 * not a mysterious couple of seconds against the machine's account.
 */
const SETTLE_WINDOW = 30;

/**
 * Every stretch of a roast where the dial sat still for at least 45 seconds —
 * the only windows where a watts change is the machine, not your hand on the
 * knob. "Power drops during development" shows up three separate times across
 * a real 30-roast journal's notes; this is how you find out whether that's
 * really the Popper sagging under load or just a few roasts that felt that way.
 *
 * Needs two readings at the same dial, not necessarily adjacent in the array —
 * `readings()` is already sorted and already merges milestones with marks, so
 * a run is just the longest span of consecutive entries that share a dial.
 *
 * Preheat is excluded. A dial held through preheat climbs on purpose — the
 * element is coming up to temperature — and that warm-up swing swamped
 * everything else the first time this ran against a real journal: a +110W
 * preheat stretch next to development-phase stretches in the ±20W range. The
 * question worth answering is whether the heat sags once the machine is
 * already hot and working, which only starts at charge.
 */
export function driftStretches(roasts: Roast[]): DriftStretch[] {
  const out: DriftStretch[] = [];
  for (const r of roasts) {
    const dw = devWindow(r);
    const fcT = r.events?.fc?.t ?? null;
    const pts = readings(r).filter((p) => p.dial != null && p.t >= 0);
    let i = 0;
    while (i < pts.length) {
      let j = i;
      while (j + 1 < pts.length && pts[j + 1].dial === pts[i].dial) j++;
      // A reading taken within 5s of the next, different-dial one is the
      // moment of the change itself — the watts already answering a dial the
      // app hasn't been told about yet — not a settled hold. The same
      // near-instant double-tap shows up throughout this journal's own marks
      // whenever a dial bump and a watts bump get logged a beat apart. Measure
      // the hold up to the point before it instead.
      let end = j;
      if (end > i && end + 1 < pts.length && pts[end + 1].t - pts[end].t < 5) end--;
      const span = pts[end].t - pts[i].t;
      if (end > i && span >= 45) {
        const phase: DriftStretch["phase"] | null = dw && pts[i].t >= dw.start && pts[i].t < dw.end
          ? "development"
          : fcT != null && pts[end].t <= fcT
            ? "before"
            : null;
        if (phase) {
          const delta = pts[end].watts - pts[i].watts;
          // Where the split between "settling" and "drift" falls: the last
          // reading still inside the settle window, or the start itself if
          // even the very next reading has already moved past it — in which
          // case there's no mark inside the window at all, and the split is
          // unresolved rather than a real measurement.
          let k = i;
          while (k + 1 <= end && pts[k + 1].t - pts[i].t <= SETTLE_WINDOW) k++;
          const settleDelta = pts[k].watts - pts[i].watts;
          const driftDelta = pts[end].watts - pts[k].watts;
          const mechanism: DriftStretch["mechanism"] =
            Math.abs(delta) <= FLAT_BAND
              ? "flat"
              : k === i
                ? "unresolved"
                : Math.abs(driftDelta) > Math.abs(settleDelta)
                  ? "drift"
                  : "settling";
          out.push({
            roastId: r.id,
            batch: r.batch || 1,
            dial: pts[i].dial ?? null,
            startT: pts[i].t,
            endT: pts[end].t,
            startW: pts[i].watts,
            endW: pts[end].watts,
            delta,
            perMin: (delta / span) * 60,
            phase,
            mechanism,
          });
        }
      }
      i = j + 1;
    }
  }
  return out;
}

export interface DriftSummary {
  n: number;
  medianDelta: number;
  fell: number;
  flat: number;
  rose: number;
}

/** A watts change inside ±5W over a held stretch reads as noise, not drift. */
const FLAT_BAND = 5;

export interface DriftTrend {
  /** The stretches actually worth worrying about, oldest batch first. */
  events: DriftStretch[];
  /** Batch range of every held stretch — the journal that could have drifted. */
  minBatch: number;
  maxBatch: number;
  rose: number;
  fell: number;
  recent: number;
  older: number;
  /** Held stretches in each half — the chances drift had to happen at all. */
  recentHeld: number;
  olderHeld: number;
  /** Largest absolute move among the events, for scaling an axis. */
  peak: number;
  /**
   * Whether the drift bunches up anywhere in the journal. Under four events
   * there's no shape to read, and saying otherwise from three dots would be
   * inventing a pattern — hence "tooFew" rather than a hedged direction.
   */
  shape: "tooFew" | "scattered" | "recent" | "early";
}

/**
 * Is the drift going anywhere, or is it just scattered?
 *
 * The question behind the question: a machine that's losing its grip should
 * drift more as the journal goes on, while a flaky mains supply should scatter
 * at random. Deliberately crude — a two-way split of the batch range and a
 * 2:1 threshold — because six events can support "they're bunched late" and
 * cannot support a slope.
 */
export function driftTrend(all: DriftStretch[]): DriftTrend | null {
  const batches = all.map((s) => s.batch);
  if (!batches.length) return null;
  const events = all
    .filter((s) => s.mechanism === "drift" || s.mechanism === "unresolved")
    .sort((a, b) => a.batch - b.batch);
  const minBatch = Math.min(...batches);
  const maxBatch = Math.max(...batches);
  const mid = (minBatch + maxBatch) / 2;
  const recent = events.filter((e) => e.batch > mid).length;
  const older = events.length - recent;
  // Against how many chances each half actually had. Raw counts would call a
  // half "calmer" purely for holding the dial less often in it, which says
  // nothing about the machine.
  const recentHeld = all.filter((s) => s.batch > mid).length;
  const olderHeld = all.length - recentHeld;
  const rRecent = recentHeld ? recent / recentHeld : 0;
  const rOlder = olderHeld ? older / olderHeld : 0;
  const shape: DriftTrend["shape"] =
    events.length < 4 || recentHeld < 3 || olderHeld < 3
      ? "tooFew"
      : rRecent >= rOlder * 2
        ? "recent"
        : rOlder >= rRecent * 2
          ? "early"
          : "scattered";
  return {
    events,
    minBatch,
    maxBatch,
    rose: events.filter((e) => e.delta > FLAT_BAND).length,
    fell: events.filter((e) => e.delta < -FLAT_BAND).length,
    recent,
    older,
    recentHeld,
    olderHeld,
    peak: Math.max(10, ...events.map((e) => Math.abs(e.delta))),
    shape,
  };
}

export function driftSummary(stretches: DriftStretch[]): DriftSummary {
  const ds = stretches.map((s) => s.delta).sort((a, b) => a - b);
  const mid = ds.length ? (ds.length % 2 ? ds[(ds.length - 1) / 2] : (ds[ds.length / 2 - 1] + ds[ds.length / 2]) / 2) : 0;
  return {
    n: ds.length,
    medianDelta: Math.round(mid),
    fell: ds.filter((d) => d < -FLAT_BAND).length,
    flat: ds.filter((d) => Math.abs(d) <= FLAT_BAND).length,
    rose: ds.filter((d) => d > FLAT_BAND).length,
  };
}

export interface StackedCurve {
  id: string;
  label: string;
  path: string;
  fc: { x: string; y: string } | null;
  /** 0 = four stars or better, 1 = rated below that, 2 = never rated. */
  band: 0 | 1 | 2;
  /** 0 = oldest in the set, 1 = newest — for colouring by recency. */
  age: number;
}

export interface StackedGeom {
  curves: StackedCurve[];
  unit: string;
  yTicks: { topPct: string; label: string }[];
  xTicks: { leftPct: string; label: string }[];
  /** Where t=0 falls — first crack when aligned, otherwise charge. */
  originPct: string;
  /** Roasts left out: too few points, wrong unit, or no first crack to align on. */
  skipped: number;
}

/** Roughly four to six gridlines, on a step that reads as a round time. */
const niceStep = (span: number): number => [30, 60, 120, 180, 300, 600, 900].find((s) => span / s <= 6) || 1800;

interface PreppedCurve {
  r: Roast;
  pts: { t: number; w: number }[];
  fcT: number | null;
}

interface CurveFrame {
  prepped: PreppedCurve[];
  unit: string;
  minT: number;
  maxT: number;
  X: (t: number) => number;
  Y: (w: number) => number;
  yTicks: { topPct: string; label: string }[];
  xTicks: { leftPct: string; label: string }[];
  originPct: string;
  skipped: number;
}

/**
 * The shared stage for every curve view — one unit, one time domain, one pair
 * of scales — so the spaghetti and the band read off exactly the same axes and
 * a mode switch never silently rescales under you.
 *
 * `alignFc` slides each curve so first crack sits at zero. Left as logged the
 * curves fan out by however long each roast took to get going, which buries the
 * thing worth comparing; aligned, the development tails stack against each
 * other and the shape of a good roast is actually visible.
 */
function curveFrame(roasts: Roast[], alignFc: boolean): CurveFrame | null {
  // Watts and °F on one axis would be meaningless, so the stage speaks whichever
  // unit most of the journal is in and reports how many roasts that left out.
  const tally: Record<string, number> = {};
  roasts.forEach((r) => {
    const u = r.unit || "W";
    tally[u] = (tally[u] || 0) + 1;
  });
  const unit = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0];
  if (!unit) return null;

  const prepped: PreppedCurve[] = [];
  let skipped = 0;
  roasts.forEach((r) => {
    const ev = r.events || {};
    // Stop just short of heat-off. Cooling and the drop carry the machine's
    // cooled-down reading rather than anything you roasted with, and letting
    // them into the range squashes every curve into the top of the chart to
    // make room for a cliff that says nothing about the trajectory.
    const stop = heatOffAt(r);
    const pts = readings(r)
      .filter((x) => x.t < stop)
      .map((x) => ({ t: x.t, w: x.watts }));
    const fcT = ev.fc ? ev.fc.t : null;
    if ((r.unit || "W") !== unit || pts.length < 2 || (alignFc && fcT == null)) {
      skipped++;
      return;
    }
    const off = alignFc ? fcT! : 0;
    prepped.push({ r, pts: pts.map((p) => ({ t: p.t - off, w: p.w })), fcT: fcT == null ? null : fcT - off });
  });
  if (!prepped.length) return null;

  const allT = prepped.flatMap((p) => p.pts.map((x) => x.t));
  const allW = prepped.flatMap((p) => p.pts.map((x) => x.w));
  const minT = Math.min(...allT);
  const maxT = Math.max(...allT);
  const spanT = maxT - minT || 1;
  let lo = Math.min(...allW);
  let hi = Math.max(...allW);
  const span = Math.max(40, hi - lo);
  // Neither watts nor a bean-probe reading can go below zero, so the axis doesn't.
  lo = Math.max(0, Math.floor((lo - span * 0.1) / 10) * 10);
  hi = Math.ceil((hi + span * 0.1) / 10) * 10;
  const X = (t: number) => 4 + ((t - minT) / spanT) * 92;
  const Y = (w: number) => 8 + (1 - (w - lo) / (hi - lo)) * 84;

  const mid = Math.round((lo + hi) / 2 / 10) * 10;
  const step = niceStep(spanT);
  const xTicks: CurveFrame["xTicks"] = [];
  for (let t = Math.ceil(minT / step) * step; t <= maxT; t += step) {
    xTicks.push({ leftPct: X(t).toFixed(2), label: fmtSigned(t) });
  }

  return {
    prepped,
    unit,
    minT,
    maxT,
    X,
    Y,
    yTicks: [hi, mid, lo].map((w) => ({ topPct: Y(w).toFixed(2), label: String(w) })),
    xTicks,
    originPct: X(0).toFixed(2),
    skipped,
  };
}

/** Every roast's curve on one pair of axes — the raw spaghetti. */
export function stackedCurves(roasts: Roast[], alignFc: boolean): StackedGeom | null {
  const f = curveFrame(roasts, alignFc);
  if (!f) return null;
  // Age rank within this (possibly bean-filtered) set, oldest 0 to newest 1, so
  // the recency lens shows whether a profile is converging on exactly the runs
  // in view rather than the whole journal.
  const byTime = [...f.prepped].sort((a, b) => a.r.createdAt - b.r.createdAt);
  const ageOf = new Map<string, number>();
  byTime.forEach((p, i) => ageOf.set(p.r.id, byTime.length < 2 ? 1 : i / (byTime.length - 1)));

  const curves: StackedCurve[] = f.prepped.map(({ r, pts, fcT }) => ({
    id: r.id,
    label: r.beanName + " #" + (r.batch || 1),
    path: pts.map((p, i) => (i ? "L" : "M") + f.X(p.t).toFixed(2) + "," + f.Y(p.w).toFixed(2)).join(" "),
    fc: fcT == null ? null : { x: f.X(fcT).toFixed(2), y: f.Y(r.events!.fc!.watts).toFixed(2) },
    band: !r.rating ? 2 : r.rating >= 4 ? 0 : 1,
    age: ageOf.get(r.id)!,
  }));
  // Best-rated last so they land on top of the pile rather than under it.
  curves.sort((a, b) => b.band - a.band);
  return {
    curves,
    unit: f.unit,
    yTicks: f.yTicks,
    xTicks: f.xTicks,
    originPct: f.originPct,
    skipped: f.skipped,
  };
}

// ---- the band: a typical curve and the spread around it ----

/** Linear-interpolated percentile of an already-sorted array. */
function percentile(sorted: number[], p: number): number {
  if (sorted.length === 1) return sorted[0];
  const idx = p * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/** A curve's watts at time `t`, interpolated; null outside the curve's own span. */
function sampleAt(pts: { t: number; w: number }[], t: number): number | null {
  if (t < pts[0].t || t > pts[pts.length - 1].t) return null;
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i].t) {
      const a = pts[i - 1];
      const b = pts[i];
      const fr = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
      return a.w + (b.w - a.w) * fr;
    }
  }
  return pts[pts.length - 1].w;
}

interface RawBand {
  n: number;
  /** p50 line. */
  medPath: string;
  /** p25–p75 ribbon, a closed polygon. */
  ribbonPath: string;
  /** Where this group's first crack typically lands — null when aligned on FC. */
  fcDot: { x: string; y: string } | null;
}

export interface BandSeries extends RawBand {
  /** 0 = 4★+, 1 = rated lower, 2 = a single all-in band when neither group qualifies. */
  band: 0 | 1 | 2;
}

export interface BandGeom {
  series: BandSeries[];
  unit: string;
  yTicks: { topPct: string; label: string }[];
  xTicks: { leftPct: string; label: string }[];
  originPct: string;
  skipped: number;
  /** True when the split collapsed to one neutral band for want of ratings. */
  fallback: boolean;
  goodN: number;
  restN: number;
}

/** How many points across the time domain the band is sampled at. */
const BAND_STEPS = 56;

function bandFor(group: PreppedCurve[], f: CurveFrame, alignFc: boolean): RawBand | null {
  // Under three runs there is no "typical" to speak of, only a couple of lines.
  if (group.length < 3) return null;
  // A grid point needs enough curves still covering it to mean anything — this
  // keeps the ribbon from flaring into a fake shape out in the tail where only
  // a straggler or two remains.
  const thr = Math.max(2, Math.round(group.length * 0.4));
  const med: [number, number][] = [];
  const p25: [number, number][] = [];
  const p75: [number, number][] = [];
  for (let i = 0; i <= BAND_STEPS; i++) {
    const t = f.minT + ((f.maxT - f.minT) * i) / BAND_STEPS;
    const vals = group
      .map((g) => sampleAt(g.pts, t))
      .filter((v): v is number => v != null)
      .sort((a, b) => a - b);
    if (vals.length < thr) continue;
    const x = f.X(t);
    med.push([x, f.Y(percentile(vals, 0.5))]);
    p25.push([x, f.Y(percentile(vals, 0.25))]);
    p75.push([x, f.Y(percentile(vals, 0.75))]);
  }
  if (med.length < 2) return null;

  const medPath = med.map((p, i) => (i ? "L" : "M") + p[0].toFixed(2) + "," + p[1].toFixed(2)).join(" ");
  const ribbonPath =
    p75.map((p, i) => (i ? "L" : "M") + p[0].toFixed(2) + "," + p[1].toFixed(2)).join(" ") +
    " " +
    [...p25].reverse().map((p) => "L" + p[0].toFixed(2) + "," + p[1].toFixed(2)).join(" ") +
    " Z";

  // The dot marks where this group typically cracks. On an FC-aligned chart
  // that's the origin line already, so it's only drawn in the from-charge view.
  let fcDot: BandSeries["fcDot"] = null;
  if (!alignFc) {
    const fcs = group.map((g) => g.fcT).filter((v): v is number => v != null).sort((a, b) => a - b);
    if (fcs.length) {
      const fx = f.X(percentile(fcs, 0.5));
      // ride the dot up onto the median line at that x
      for (let i = 1; i < med.length; i++) {
        if (fx <= med[i][0]) {
          const a = med[i - 1];
          const b = med[i];
          const fr = b[0] === a[0] ? 0 : (fx - a[0]) / (b[0] - a[0]);
          fcDot = { x: fx.toFixed(2), y: (a[1] + (b[1] - a[1]) * fr).toFixed(2) };
          break;
        }
      }
    }
  }
  return { n: group.length, medPath, ribbonPath, fcDot };
}

/**
 * The typical roast, and the spread around it — the answer to a chart with too
 * many lines in it. Splits into a 4★+ band and a rated-lower band so the shape
 * your good roasts share, and the point where the rest peel away from it, both
 * show at a glance. When neither group has enough to be a "typical", it falls
 * back to a single band over everything so the view is never empty.
 */
export function curveBands(roasts: Roast[], alignFc: boolean): BandGeom | null {
  const f = curveFrame(roasts, alignFc);
  if (!f) return null;
  const good = f.prepped.filter((p) => (p.r.rating || 0) >= 4);
  const rest = f.prepped.filter((p) => p.r.rating != null && p.r.rating > 0 && p.r.rating < 4);

  const series: BandSeries[] = [];
  const g = bandFor(good, f, alignFc);
  if (g) series.push({ ...g, band: 0 });
  const rs = bandFor(rest, f, alignFc);
  if (rs) series.push({ ...rs, band: 1 });

  let fallback = false;
  if (!series.length) {
    const all = bandFor(f.prepped, f, alignFc);
    if (all) {
      series.push({ ...all, band: 2 });
      fallback = true;
    }
  }
  if (!series.length) return null;

  return {
    series,
    unit: f.unit,
    yTicks: f.yTicks,
    xTicks: f.xTicks,
    originPct: f.originPct,
    skipped: f.skipped,
    fallback,
    goodN: good.length,
    restN: rest.length,
  };
}

// ---- bean vs. bean: two typical shapes on one shared axis ----

export interface CompareBandSeries extends RawBand {
  /** Index into whatever palette the caller is colouring by — not a rating. */
  which: number;
  name: string;
}

export interface CompareBandGeom {
  series: CompareBandSeries[];
  unit: string;
  yTicks: { topPct: string; label: string }[];
  xTicks: { leftPct: string; label: string }[];
  originPct: string;
  /** Beans asked for that didn't have enough roasts to band — not silently dropped. */
  tooFew: string[];
}

/** However many beans the chart can still read as distinct lines at once. */
export const MAX_COMPARE = 8;

/**
 * Several beans' typical shapes on one shared axis — not two single roasts
 * (RoastDetail already overlays a batch against a sibling) but the whole
 * profile of one bean against the whole profile of another, or a third, or a
 * fourth: "is this bean just harder to run even" has an actual answer instead
 * of a guess from memory, and it scales past a pair once a journal has enough
 * beans worth asking that about.
 */
export function compareBeanBands(entries: { name: string; roasts: Roast[] }[], alignFc: boolean): CompareBandGeom | null {
  const picked = entries.slice(0, MAX_COMPARE);
  // One frame built over every bean asked for, so the axes are shared and
  // the shapes are honestly comparable rather than each scaled to its own
  // range.
  const f = curveFrame(picked.flatMap((e) => e.roasts), alignFc);
  if (!f) return null;

  const series: CompareBandSeries[] = [];
  const tooFew: string[] = [];
  picked.forEach((e, i) => {
    const ids = new Set(e.roasts.map((r) => r.id));
    const group = f.prepped.filter((p) => ids.has(p.r.id));
    const s = bandFor(group, f, alignFc);
    if (s) series.push({ ...s, which: i, name: e.name });
    else tooFew.push(e.name);
  });
  if (!series.length) return null;

  return { series, unit: f.unit, yTicks: f.yTicks, xTicks: f.xTicks, originPct: f.originPct, tooFew };
}

// ---- annotations: phases, colour and sound, read onto the same time axis ----

export interface PhaseBand {
  key: "drying" | "maillard" | "development";
  leftPct: string;
  widthPct: string;
}

export interface TimeMark {
  /** shade index, or sound name */
  label: string;
  idx: number;
  leftPct: string;
  /** the median time itself, same domain as the chart (fmtSigned-able). */
  t: number;
  /** how many roasts logged it — a mark off one roast isn't "typical". */
  n: number;
}

export interface CurveAnnotations {
  phases: PhaseBand[];
  /** Typical first-seen point of each bean colour, in time order. */
  shades: TimeMark[];
  /** Typical first-heard point of each sound. */
  sounds: TimeMark[];
  /** Typical first-noticed point of each aroma. */
  smells: TimeMark[];
  /** Median seconds between tapping first crack and the snapping setting in. */
  snapVsFc: number | null;
  /** Median seconds between first crack and the beans reading Brown. */
  brownVsFc: number | null;
}

/** First time each distinct value appears in a roast's observation stream. */
function firstSeen<T>(obs: { t: number }[], pick: (o: { t: number }) => T | null | undefined) {
  const out = new Map<T, number>();
  for (const o of obs) {
    const v = pick(o);
    if (v == null) continue;
    if (!out.has(v)) out.set(v, o.t);
  }
  return out;
}

const median = (xs: number[]): number | null =>
  xs.length ? percentile([...xs].sort((a, b) => a - b), 0.5) : null;

/**
 * Phases, colour and sound laid onto the curve's own time axis — the same
 * alignment and domain the lines use, so a shade dot sits under the part of the
 * curve where the beans were actually that colour. Everything is a median
 * across the roasts in view, drawn only where enough of them logged it to be
 * worth calling typical.
 */
export function curveAnnotations(roasts: Roast[], alignFc: boolean): CurveAnnotations | null {
  const f = curveFrame(roasts, alignFc);
  if (!f) return null;
  const offOf = (r: Roast) => (alignFc ? r.events.fc?.t ?? 0 : 0);
  const MIN = 3; // a "typical" mark needs at least this many roasts behind it

  // phase boundaries, each a median across the roasts that reached it
  const chargeTs: number[] = [];
  const yeTs: number[] = [];
  const fcTs: number[] = [];
  const offTs: number[] = [];
  f.prepped.forEach(({ r }) => {
    const o = offOf(r);
    chargeTs.push(0 - o);
    if (r.events.yellowing) yeTs.push(r.events.yellowing.t - o);
    if (r.events.fc) fcTs.push(r.events.fc.t - o);
    offTs.push(heatOffAt(r) - o);
  });
  const chargeB = median(chargeTs);
  const yeB = median(yeTs);
  const fcB = median(fcTs);
  const offB = median(offTs);
  const phases: PhaseBand[] = [];
  const rect = (key: PhaseBand["key"], a: number | null, b: number | null) => {
    if (a == null || b == null || b <= a) return;
    phases.push({ key, leftPct: f.X(a).toFixed(2), widthPct: (f.X(b) - f.X(a)).toFixed(2) });
  };
  rect("drying", chargeB, yeB);
  rect("maillard", yeB, fcB);
  rect("development", fcB, offB);

  // colour: median first-seen of each shade, across roasts that logged it
  const shadeTs: number[][] = SHADES.map(() => []);
  const soundTs: Record<string, number[]> = {};
  const smellTs: Record<string, number[]> = {};
  const snapGap: number[] = [];
  const brownGap: number[] = [];
  f.prepped.forEach(({ r }) => {
    const o = offOf(r);
    const obs = r.observations || [];
    const shadeFirst = firstSeen(obs, (x) => (x as { shade?: number }).shade);
    shadeFirst.forEach((t, idx) => shadeTs[idx]?.push(t - o));
    const soundFirst = firstSeen(obs, (x) => (x as { sound?: string }).sound);
    soundFirst.forEach((t, name) => (soundTs[name] ||= []).push(t - o));
    const smellFirst = firstSeen(obs, (x) => (x as { smell?: string }).smell);
    smellFirst.forEach((t, name) => (smellTs[name] ||= []).push(t - o));
    // intelligence: these two read against the FC tap, not the aligned axis
    const fc = r.events.fc?.t;
    if (fc != null) {
      const snap = soundFirst.get("Snapping");
      if (snap != null) snapGap.push(snap - fc);
      const brown = shadeFirst.get(3);
      if (brown != null) brownGap.push(brown - fc);
    }
  });

  const shades: TimeMark[] = [];
  shadeTs.forEach((ts, idx) => {
    const m = median(ts);
    if (m != null && ts.length >= MIN) shades.push({ label: SHADES[idx].name, idx, leftPct: f.X(m).toFixed(2), t: m, n: ts.length });
  });
  shades.sort((a, b) => Number(a.leftPct) - Number(b.leftPct));

  const sounds: TimeMark[] = [];
  SOUNDS.forEach((name, idx) => {
    const ts = soundTs[name];
    const m = ts ? median(ts) : null;
    if (m != null && ts.length >= MIN) sounds.push({ label: name, idx, leftPct: f.X(m).toFixed(2), t: m, n: ts.length });
  });
  sounds.sort((a, b) => Number(a.leftPct) - Number(b.leftPct));

  const smells: TimeMark[] = [];
  AROMAS.forEach((name, idx) => {
    const ts = smellTs[name];
    const m = ts ? median(ts) : null;
    if (m != null && ts.length >= MIN) smells.push({ label: name, idx, leftPct: f.X(m).toFixed(2), t: m, n: ts.length });
  });
  smells.sort((a, b) => Number(a.leftPct) - Number(b.leftPct));

  const snap = snapGap.length >= MIN ? median(snapGap) : null;
  const brown = brownGap.length >= MIN ? median(brownGap) : null;

  return {
    phases,
    shades,
    sounds,
    smells,
    snapVsFc: snap == null ? null : Math.round(snap),
    brownVsFc: brown == null ? null : Math.round(brown),
  };
}

export interface DialReading {
  at: number;
  /** 0–1 across the device's dial. */
  frac: number;
  when: "FIRST CRACK" | "CHARGE";
}

/** Where the heat sat at the moment that decided the roast; null if no dial was logged. */
export function dialReading(r: Roast, devices: Device[]): DialReading | null {
  const ev = r.events || {};
  const at = ev.fc?.dial ?? ev.charge?.dial ?? null;
  if (at == null) return null;
  const max = devices.find((d) => d.name === r.deviceName)?.heatMax || 7;
  return { at, frac: at / Math.max(1, max), when: ev.fc?.dial != null ? "FIRST CRACK" : "CHARGE" };
}
