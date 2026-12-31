import type { Bean, Roast } from "../types";
import { avg, curveBands, curveFor, devPct, devWindow, fmt, lossPct, originStamps, STAMP_COLORS } from "./calc";
import { AROMA_COLORS, AROMAS, FAMILIES, LEVELS, PHASE } from "./constants";

/**
 * The little visual that rides along at the bottom of an insight card — a
 * shrunk-down cousin of one of the real Analytics charts, not a new kind of
 * drawing. Every variant is a shape the full screen already uses, so the deck
 * reads as a preview of what's in there rather than a separate dialect.
 */
export type Mini =
  | { kind: "bars"; bars: { label: string; n: number }[]; c: string; unit: string }
  | { kind: "segs"; segs: { label: string; v: number; n: number; c: string; light?: boolean }[] }
  | { kind: "dots"; dots: number[]; lo: number; hi: number; unit: string }
  /**
   * Everything past `fcX` is only for a spark of one real roast: the colour
   * it went through, the milestones where they fell, and what its watts axis
   * tops out at. The typical-roast spark is an average of many, with no
   * single progression and no one set of milestones to show, so it leaves
   * them off and stays the plain line it was.
   */
  | {
      kind: "spark";
      path: string;
      fcX: string | null;
      shades?: { left: string; w: string; c: string }[];
      marks?: { k: string; x: string; y: string; tag: boolean }[];
      peak?: string;
    }
  | { kind: "radar"; flavors: Record<string, number> };

export interface Insight {
  id: string;
  label: string;
  /** The headline stat, sitting on top of the visual. */
  value: string;
  mono: boolean;
  /** One line saying what's actually interesting about it. */
  note: string;
  /** The stat line, the way a card carries one. Two or three, no more. */
  stats: { k: string; v: string }[];
  mini: Mini;
  /**
   * Kept in the hand every deal rather than shuffled with the rest. Only for
   * cards you'd go looking for — the count, and the roast you just did.
   */
  pinned?: true;
  /**
   * The one roast this card is about, if it's about one. The card it draws
   * gets your bag standing next to it with that batch on the sticker, and
   * opens the batch rather than the Analytics screen.
   */
  roastId?: string;
}

const MS_DAY = 86400000;

const median = (a: number[]): number => {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Every snapshot the journal currently has the data to support. This is the
 * pool, not the hand — `dealInsights` picks which ones actually show.
 *
 * Each one needs enough behind it to be worth a card: a single rated roast is
 * a fact, not an insight, so the thresholds here are deliberately above one.
 */
export function buildInsights(roasts: Roast[], beans: Bean[]): Insight[] {
  const out: Insight[] = [];
  const total = roasts.length;
  if (!total) return out;
  const chron = [...roasts].sort((a, b) => a.createdAt - b.createdAt);

  // ---- the one you just did (the anchor card — always dealt first, because
  // it's the thing you opened the app to look at)
  const last = chron[chron.length - 1];
  const lastCurve = curveFor(last);
  if (lastCurve) {
    const loss = lossPct(last);
    const dev = devPct(last);
    // Calendar days, not elapsed hours divided out: a roast at eleven last
    // night is "yesterday" at nine this morning, however few hours ago it was.
    const midnight = (t: number) => {
      const d = new Date(t);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    };
    const when = Math.round((midnight(Date.now()) - midnight(last.createdAt)) / MS_DAY);
    const ago = when <= 0 ? "today" : when === 1 ? "yesterday" : `${when} days ago`;
    const lastStats: { k: string; v: string }[] = [
      { k: "Batch", v: String(last.batch || total) },
      { k: "First crack", v: last.events?.fc ? fmt(last.events.fc.t) : "—" },
    ];
    // Whichever of these the roast actually recorded — a dash in a three-stat
    // line on the one card that's about a single roast reads as a gap in the
    // app rather than a gap in the notes.
    if (loss != null) lastStats.push({ k: "Weight loss", v: loss.toFixed(1) + "%" });
    else if (dev != null) lastStats.push({ k: "Development", v: Math.round(dev) + "%" });
    else if (last.roastLevel) lastStats.push({ k: "Level", v: last.roastLevel });
    out.push({
      id: "last",
      // The time leads, the way it does on the typical-roast card, so the two
      // can be read against each other. The batch is in the stat line, and on
      // the bag's own sticker.
      label: "Last roast",
      value: last.durationSec ? fmt(last.durationSec) : "—",
      mono: true,
      // The stats below carry the numbers, so this names the coffee and puts
      // it in time — the two things they don't say.
      note: `${last.beanName}${last.roastLevel && loss != null ? ` · ${last.roastLevel}` : ""}, roasted ${ago}.`,
      stats: lastStats,
      mini: {
        kind: "spark",
        path: lastCurve.path,
        fcX: lastCurve.fcX,
        shades: lastCurve.shadeSegs,
        marks: lastCurve.marks,
        // The vertical axis only. There's no horizontal one to label: the
        // card's headline is already the roast's length, and a second copy
        // of it sat right on top of the drop marker.
        peak: lastCurve.hiW + "W",
      },
      pinned: true,
      roastId: last.id,
    });
  }

  // ---- roasts per month
  const mo: { y: number; m: number; label: string; full: string; n: number; g: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    mo.push({
      y: d.getFullYear(),
      m: d.getMonth(),
      label: d.toLocaleDateString(undefined, { month: "short" }).toUpperCase(),
      full: d.toLocaleDateString(undefined, { month: "long" }),
      n: 0,
      g: 0,
    });
  }
  roasts.forEach((r) => {
    const d = new Date(r.createdAt);
    const slot = mo.find((x) => x.y === d.getFullYear() && x.m === d.getMonth());
    if (slot) {
      slot.n++;
      slot.g += r.greenWeight || 0;
    }
  });
  const busiest = [...mo].sort((a, b) => b.n - a.n)[0];
  const monthsSeen = mo.filter((m) => m.n).length;
  out.push({
    id: "roasts",
    label: "Roasts",
    value: String(total),
    mono: true,
    // The stat line already carries the busiest month; this says when it all
    // started instead. Every note on every card works this way — if the
    // numbers below it already say a thing, the sentence says a different one.
    note: `Spread over ${monthsSeen} month${monthsSeen === 1 ? "" : "s"}, back to ${new Date(chron[0].createdAt).toLocaleDateString(undefined, { month: "long" })}.`,
    stats: [
      { k: "This month", v: String(mo[mo.length - 1].n) },
      { k: "Busiest", v: busiest.n ? `${busiest.label} ${busiest.n}` : "—" },
      { k: "Per month", v: monthsSeen ? (total / monthsSeen).toFixed(1) : "—" },
    ],
    mini: { kind: "bars", bars: mo.map((m) => ({ label: m.label, n: m.n })), c: "olive", unit: "roasts" },
    pinned: true,
  });

  // ---- the shape your roasts share
  const bands = curveBands(roasts, false);
  if (bands && bands.series.length) {
    const s = bands.series[0];
    const durs = roasts.map((r) => r.durationSec).filter((x): x is number => !!x);
    const fcs = roasts.map((r) => r.events?.fc?.t).filter((x): x is number => x != null);
    const devs = roasts.map(devPct).filter((x): x is number => x != null);
    out.push({
      id: "curve",
      label: "Typical roast",
      value: durs.length ? fmt(Math.round(avg(durs)!)) : "—",
      mono: true,
      note: devs.length
        ? `About ${Math.round(avg(devs)!)}% of the run happens after first crack.`
        : `The line ${s.n} of your roasts hold to.`,
      stats: [
        { k: "First crack", v: fcs.length ? fmt(Math.round(avg(fcs)!)) : "—" },
        { k: "Shortest", v: durs.length ? fmt(Math.min(...durs)) : "—" },
        { k: "Longest", v: durs.length ? fmt(Math.max(...durs)) : "—" },
      ],
      mini: { kind: "spark", path: s.medPath, fcX: s.fcDot ? s.fcDot.x : null },
    });
  }

  // ---- phase balance, measured against the heated roast
  const fr: Record<"drying" | "maillard" | "development", number[]> = { drying: [], maillard: [], development: [] };
  roasts.forEach((r) => {
    const e = r.events || {};
    const dw = devWindow(r);
    if (!e.yellowing || !e.fc || !dw) return;
    fr.drying.push(e.yellowing.t / dw.end);
    fr.maillard.push((e.fc.t - e.yellowing.t) / dw.end);
    fr.development.push(dw.ratio);
  });
  if (fr.drying.length >= 3) {
    const d = avg(fr.drying)!;
    const m = avg(fr.maillard)!;
    const v = avg(fr.development)!;
    out.push({
      id: "phases",
      label: "Development",
      value: Math.round(v * 100) + "%",
      mono: true,
      note: `Of the average roast, measured against the heated run rather than the clock.`,
      stats: [
        { k: "Drying", v: Math.round(d * 100) + "%" },
        { k: "Maillard", v: Math.round(m * 100) + "%" },
        { k: "Roasts", v: String(fr.drying.length) },
      ],
      mini: {
        kind: "segs",
        segs: [
          { label: "Drying", v: d, n: Math.round(d * 100), c: PHASE.drying, light: true },
          { label: "Maillard", v: m, n: Math.round(m * 100), c: PHASE.maillard, light: true },
          { label: "Development", v, n: Math.round(v * 100), c: PHASE.development },
        ],
      },
    });
  }

  // ---- where you land on the level scale
  const lv: Record<string, number> = {};
  roasts.forEach((r) => {
    if (r.roastLevel) lv[r.roastLevel] = (lv[r.roastLevel] || 0) + 1;
  });
  const lvTotal = Object.values(lv).reduce((x, y) => x + y, 0);
  if (lvTotal >= 3) {
    const top = Object.entries(lv).sort((a, b) => b[1] - a[1])[0];
    out.push({
      id: "levels",
      label: "Roast level",
      value: top[0],
      mono: false,
      note: (() => {
        const used = LEVELS.filter((L) => lv[L.name]);
        const lightest = used[0].name;
        const darkest = used[used.length - 1].name;
        return used.length === 1
          ? `Every levelled roast came out ${lightest}.`
          : `Your whole journal sits between ${lightest} and ${darkest} — nothing lighter.`;
      })(),
      stats: Object.entries(lv)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, n]) => ({ k: name, v: String(n) })),
      mini: {
        kind: "segs",
        segs: LEVELS.filter((L) => lv[L.name]).map((L) => ({
          label: L.name,
          v: lv[L.name] / lvTotal,
          n: lv[L.name],
          c: L.c,
          light: L.light,
        })),
      },
    });
  }

  // ---- what the roasts have smelled like
  const sm: Record<string, number> = {};
  roasts.forEach((r) => (r.observations || []).forEach((o) => o.smell && (sm[o.smell] = (sm[o.smell] || 0) + 1)));
  const smTotal = Object.values(sm).reduce((x, y) => x + y, 0);
  // Below this it's one or two taps on one roast, not a pattern worth a card.
  if (smTotal >= 5) {
    const top = Object.entries(sm).sort((a, b) => b[1] - a[1])[0];
    const warn = (sm["Smoky"] || 0) + (sm["Acrid"] || 0);
    out.push({
      id: "aromas",
      label: "Aromas",
      value: top[0],
      mono: false,
      note:
        warn > 0
          ? `Smoky or acrid came up ${warn} time${warn === 1 ? "" : "s"} — worth a glance at which roasts.`
          : `Never smoky or acrid — nothing pushed that far yet.`,
      stats: Object.entries(sm)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, n]) => ({ k: name, v: String(n) })),
      mini: {
        kind: "segs",
        segs: AROMAS.filter((a) => sm[a]).map((a) => ({
          label: a,
          v: sm[a] / smTotal,
          n: sm[a],
          c: AROMA_COLORS[AROMAS.indexOf(a)],
          light: AROMAS.indexOf(a) <= 1,
        })),
      },
    });
  }

  // ---- how they scored
  const rc = [0, 0, 0, 0, 0];
  roasts.forEach((r) => {
    if (r.rating) rc[r.rating - 1]++;
  });
  const ratedN = rc.reduce((x, y) => x + y, 0);
  if (ratedN >= 3) {
    const mean = roasts.filter((r) => r.rating).reduce((x, r) => x + r.rating!, 0) / ratedN;
    const topStar = rc.indexOf(Math.max(...rc)) + 1;
    out.push({
      id: "ratings",
      label: "Avg rating",
      value: mean.toFixed(1) + "★",
      mono: true,
      note:
        total > ratedN
          ? `${total - ratedN} roast${total - ratedN === 1 ? "" : "s"} still waiting on a rating.`
          : `Every roast in the journal has been tasted and scored.`,
      stats: [
        { k: "Rated", v: String(ratedN) },
        { k: "4★ and up", v: String(rc[3] + rc[4]) },
        { k: "Best", v: "★".repeat(Math.max(...rc.map((n, i) => (n ? i + 1 : 0)))) },
      ],
      mini: {
        kind: "bars",
        bars: [1, 2, 3, 4, 5].map((n) => ({ label: String(n), n: rc[n - 1] })),
        c: "rust",
        unit: "roasts",
      },
    });
  }

  // ---- weight loss, as a trail rather than a single number
  const lossChron = chron.map(lossPct).filter((x): x is number => x != null);
  if (lossChron.length >= 4) {
    const recent = lossChron.slice(-14);
    const lo = Math.min(...recent);
    const hi = Math.max(...recent);
    out.push({
      id: "loss",
      label: "Avg loss",
      value: avg(lossChron)!.toFixed(1) + "%",
      mono: true,
      note: `Lately you're holding a ${(hi - lo).toFixed(1)}% spread, against ${(Math.max(...lossChron) - Math.min(...lossChron)).toFixed(1)}% across the whole journal.`,
      stats: [
        { k: "Lowest", v: Math.min(...lossChron).toFixed(1) + "%" },
        { k: "Highest", v: Math.max(...lossChron).toFixed(1) + "%" },
        { k: "Latest", v: lossChron[lossChron.length - 1].toFixed(1) + "%" },
      ],
      mini: { kind: "dots", dots: recent, lo, hi, unit: "%" },
    });
  }

  // ---- what the beans taste like, averaged
  const agg: Record<string, number> = {};
  const sources = roasts
    .map((r) => {
      const bean = beans.find((b) => b.id === r.beanId || b.name === r.beanName);
      return bean?.flavors && Object.keys(bean.flavors).length ? bean.flavors : r.flavors;
    })
    .filter(Boolean) as Record<string, number>[];
  FAMILIES.forEach((f) => {
    const a = avg(sources.filter((fl) => fl[f.name]).map((fl) => fl[f.name]));
    if (a != null) agg[f.name] = a;
  });
  if (Object.keys(agg).length >= 3) {
    const top = Object.entries(agg).sort((a, b) => b[1] - a[1])[0];
    out.push({
      id: "palate",
      label: "Your palate",
      // The family, not its score. "3.7" on its own says nothing — 3.7 of
      // what, out of what? — and the number it was quietly reporting is the
      // first thing in the stat line underneath anyway. Naming the leader
      // and quantifying it below is how the roast-level card already reads.
      value: top[0],
      mono: false,
      // The stat line gives the three loudest, so this names the quiet end.
      note: (() => {
        const absent = FAMILIES.filter((f) => !agg[f.name]).map((f) => f.name);
        if (absent.length >= 2) return `${absent.slice(0, 2).join(" and ")} never show up at all.`;
        const low = Object.entries(agg).sort((a, b) => a[1] - b[1])[0];
        return `${low[0]} is the quietest thing in your cup, at ${low[1].toFixed(1)}.`;
      })(),
      stats: Object.entries(agg)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, v]) => ({ k: name, v: v.toFixed(1) })),
      mini: { kind: "radar", flavors: agg },
    });
  }

  // ---- where the beans came from
  const stamps = originStamps(roasts);
  if (stamps.length >= 2) {
    const top = [...stamps].sort((a, b) => (b.count || 0) - (a.count || 0))[0];
    out.push({
      id: "countries",
      label: "Countries",
      value: String(stamps.length),
      mono: true,
      note: (() => {
        const newest = [...stamps].sort((a, b) => (b.firstTs || 0) - (a.firstTs || 0))[0];
        return `Newest stamp is ${newest.origin}, first roasted ${new Date(newest.firstTs || Date.now()).toLocaleDateString(undefined, { month: "long" })}.`;
      })(),
      stats: [...stamps]
        .sort((a, b) => (b.count || 0) - (a.count || 0))
        .slice(0, 3)
        .map((s) => ({ k: s.origin, v: String(s.count || 0) })),
      mini: {
        kind: "segs",
        // The same ink the passport stamps this country, indexed the same
        // way `originStamps` orders both — this ribbon and that wall of
        // stamps are two views of the same five rows, so they should read
        // as the same five colours rather than coincidentally lining up.
        segs: stamps.map((s, i) => ({
          label: s.origin,
          v: (s.count || 0) / total,
          n: s.count || 0,
          c: STAMP_COLORS[i % STAMP_COLORS.length],
        })),
      },
    });
  }

  // ---- how much green has gone through the machine
  const grams = roasts.reduce((x, r) => x + (r.greenWeight || 0), 0);
  if (grams > 0) {
    out.push({
      id: "green",
      label: "Green roasted",
      value: grams >= 1000 ? (grams / 1000).toFixed(2) + " kg" : Math.round(grams) + " g",
      mono: true,
      note: `Near enough ${Math.max(1, Math.round(grams / 250))} bags of 250 g through the machine.`,
      stats: [
        { k: "Per roast", v: Math.round(grams / total) + " g" },
        { k: "This month", v: Math.round(mo[mo.length - 1].g) + " g" },
        { k: "Best month", v: Math.round(Math.max(...mo.map((m) => m.g))) + " g" },
      ],
      mini: { kind: "bars", bars: mo.map((m) => ({ label: m.label, n: m.g })), c: "clay", unit: "g" },
    });
  }

  // ---- how evenly it comes out
  const evens = roasts.filter((r) => r.evenness).map((r) => r.evenness!);
  if (evens.length >= 3) {
    const dist = [0, 0, 0, 0, 0];
    evens.forEach((e) => dist[e - 1]++);
    out.push({
      id: "evenness",
      label: "Evenness",
      value: avg(evens)!.toFixed(1),
      mono: true,
      note:
        total > evens.length
          ? `You looked this closely at ${evens.length} of ${total} — the rest went unexamined.`
          : `You've checked the bean bed on every single roast.`,
      stats: [
        { k: "Scored", v: String(evens.length) },
        { k: "4 and up", v: String(dist[3] + dist[4]) },
        { k: "Best", v: String(Math.max(...evens)) },
      ],
      mini: {
        kind: "bars",
        bars: [1, 2, 3, 4, 5].map((n) => ({ label: String(n), n: dist[n - 1] })),
        c: "olive",
        unit: "roasts",
      },
    });
  }

  // ---- the rhythm of the journal itself
  if (chron.length >= 5) {
    const gaps: number[] = [];
    for (let i = 1; i < chron.length; i++) gaps.push((chron[i].createdAt - chron[i - 1].createdAt) / MS_DAY);
    const recent = gaps.slice(-14);
    const med = median(gaps);
    const span = Math.max(1, Math.round((chron[chron.length - 1].createdAt - chron[0].createdAt) / MS_DAY));
    out.push({
      id: "cadence",
      label: "Cadence",
      value: med < 1 ? "Same day" : med.toFixed(1) + " days",
      mono: true,
      note: (() => {
        const since = Math.floor((Date.now() - chron[chron.length - 1].createdAt) / MS_DAY);
        if (since >= 2) return `It's been ${since} days since your last one.`;
        return med < 1
          ? `At least half of them follow the roast before within a day.`
          : `You rarely let more than ${Math.round(Math.max(...gaps))} days go by.`;
      })(),
      stats: [
        { k: "Longest gap", v: Math.round(Math.max(...gaps)) + " d" },
        { k: "Journal", v: span + " d" },
        { k: "Roasts", v: String(chron.length) },
      ],
      mini: { kind: "dots", dots: recent, lo: Math.min(...recent), hi: Math.max(...recent), unit: " d" },
    });
  }

  return out;
}

/** Deterministic PRNG, so a given seed always deals the same hand. */
function mulberry(seed: number): () => number {
  let s = (seed + 0x6d2b79f5) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Which snapshots make it into the deck this time.
 *
 * The roast count is the seed, halved — so the hand holds steady while you're
 * roasting and re-deals itself every second roast. That's the whole point:
 * come back after a couple of sessions and the deck has found something else
 * in your data to show you, rather than the same eight tiles forever.
 *
 * The pinned ones lead and never shuffle out: the count and the roast you
 * just did are the two you come to the front page looking for, and finding
 * them somewhere different each time would make the deck feel unreliable
 * rather than surprising.
 */
export function dealInsights(all: Insight[], roastCount: number, n = 6): Insight[] {
  if (all.length <= n) return all;
  const lead = all.filter((i) => i.pinned);
  const rest = all.filter((i) => !i.pinned);
  const rnd = mulberry(Math.floor(roastCount / 2));
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [...lead, ...rest].slice(0, Math.max(n, lead.length));
}
