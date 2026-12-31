import { useState } from "react";
import { StaticWheel } from "../components/FlavorWheel";
import { S, ScreenHeader } from "../components/ui";
import {
  avg,
  compareBeanBands,
  curveAnnotations,
  curveBands,
  devPct,
  devWindow,
  driftStretches,
  driftSummary,
  driftTrend,
  fmt,
  fmtSigned,
  lossPct,
  MAX_COMPARE,
  stackedCurves,
} from "../lib/calc";
import type { DriftStretch } from "../lib/calc";
import { cupByRatio, cupByRest, cupBySteep } from "../lib/brew";
import { AROMA_COLORS, C, FAMILIES, LEVELS, MONO, PHASE, ROAST_TAGS, SHADES } from "../lib/constants";
import { useStore } from "../store";
import type { Roast } from "../types";

type DriftMechanism = DriftStretch["mechanism"];
/** Rust for real drift — the thing actually worth asking about. Settling
 * reads as expected and quiet; unresolved is explicitly uncertain, not a
 * third kind of verdict. */
const MECH_C: Record<DriftMechanism, string> = { drift: C.rust, unresolved: C.muted, settling: C.olive, flat: C.hair };

/**
 * Unresolved is drawn hatched rather than as a fourth flat colour. Two greys
 * sitting next to each other in the same bar — "steady" and "unclear" — read
 * as the same thing at a glance, and they are close to opposites. Hatching
 * also just looks like what it means: not solid knowledge.
 */
const mechFill = (m: DriftMechanism): string =>
  m === "unresolved"
    ? `repeating-linear-gradient(135deg, rgba(107,97,84,0.6) 0 3px, rgba(107,97,84,0.14) 3px 6px)`
    : MECH_C[m];

/** How a curve is drawn depends on how the cup turned out. */
const BANDS = [
  { c: C.rust, w: 2.2, op: 1, label: "4★ and up" },
  { c: C.olive, w: 1.6, op: 0.8, label: "Rated lower" },
  { c: C.faint, w: 1.2, op: 0.5, label: "Not rated" },
] as const;

/** Band colours line up with the rating bands above: rust, olive, faint. */
const BAND_C = [C.rust, C.olive, C.faint] as const;

/**
 * Bean-vs-bean colours, up to MAX_COMPARE of them — the flavour wheel's own
 * eight hues, already built as a categorical palette, reused rather than
 * inventing a second one.
 */
const COMPARE_PALETTE = FAMILIES.map((f) => f.c);

/** Lerp between two #rrggbb colours. */
function lerpHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return (
    "#" +
    pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("")
  );
}

/**
 * A run's age as colour + weight: oldest fades to faint tan, newest lands in a
 * deep brown and draws thicker. A profile that's converging shows its recent
 * (dark, heavy) lines bunched tight while the old (pale) ones scatter.
 */
const AGE_OLD = C.hair;
const AGE_NEW = "#3A2116";
function ageStroke(age: number): { c: string; w: number; op: number } {
  return { c: lerpHex(AGE_OLD, AGE_NEW, age), w: 1.1 + age * 1.3, op: 0.35 + age * 0.6 };
}

export function Analytics() {
  const { st, set } = useStore();
  const R = st.roasts;
  const [alignFc, setAlignFc] = useState(false);
  // Spaghetti is unreadable past a handful of runs, so a journal with real
  // history opens on the band — the typical curve — and drops to every-run only
  // when asked. A thin journal opens on every-run, where each line still reads.
  const curveCount = R.filter((r) => r.events?.drop).length;
  const [shape, setShape] = useState<"all" | "band" | "compare">(curveCount > 8 ? "band" : "all");
  // Only meaningful in EVERY RUN — the band is already split by rating.
  const [colorBy, setColorBy] = useState<"rating" | "recency">("rating");
  const [beanFilter, setBeanFilter] = useState<string | null>(null);
  // Phases and colour are both off by default — real, but not something you
  // want staring back every time; a toggle each rather than always-on.
  const [showPhases, setShowPhases] = useState(false);
  const [showColour, setShowColour] = useState(false);
  // Selection order doubles as colour order, so re-picking the same bean in a
  // different slot would reshuffle its colour — tracked as an ordered list,
  // not a set.
  const [cmpSel, setCmpSel] = useState<string[]>([]);
  const [soundOpen, setSoundOpen] = useState(false);
  // the per-stretch working behind "does the heat hold" — the answer and the
  // trend carry the card, so the rows start folded away
  const [heatOpen, setHeatOpen] = useState(false);
  // Shared by the single bean-filter row and the compare picker — a journal
  // with more than a handful of beans needs a way to find one by typing
  // rather than scanning a shelf of chips.
  const [beanSearch, setBeanSearch] = useState("");
  const [beanSort, setBeanSort] = useState<"top" | "az">("top");

  const Rf = beanFilter ? R.filter((r) => r.beanName === beanFilter) : R;
  const stack = stackedCurves(Rf, alignFc);
  const bands = curveBands(Rf, alignFc);
  const annos = curveAnnotations(Rf, alignFc);

  // bean vs. bean — needs at least 3 roasts of a bean to call anything
  // "typical", same floor the single-bean band uses.
  const byBeanRoasts: Record<string, Roast[]> = {};
  R.forEach((r) => (byBeanRoasts[r.beanName] ||= []).push(r));
  const eligibleBeans = Object.entries(byBeanRoasts)
    .filter(([, rs]) => rs.length >= 3)
    .map(([name, rs]) => ({ name, n: rs.length }))
    .sort((a, b) => b.n - a.n);
  // search + sort, applied wherever a bean is being picked from
  const q = beanSearch.trim().toLowerCase();
  const pickFrom = (list: { name: string; n: number }[]) =>
    [...(q ? list.filter((b) => b.name.toLowerCase().includes(q)) : list)].sort((a, b) =>
      beanSort === "az" ? a.name.localeCompare(b.name) : b.n - a.n,
    );

  // Defaults to the top two once there's something to default to, but never
  // fights a selection you've already made — including trimming one down to
  // zero on purpose.
  const effSel =
    cmpSel.length || !eligibleBeans.length
      ? cmpSel.filter((n) => eligibleBeans.some((b) => b.name === n)).slice(0, MAX_COMPARE)
      : eligibleBeans.slice(0, 2).map((b) => b.name);
  const compareGeom =
    effSel.length >= 2
      ? compareBeanBands(
          effSel.map((name) => ({ name, roasts: byBeanRoasts[name] })),
          alignFc,
        )
      : null;

  // Whatever was asked for, never show an empty frame: fall back to the mode
  // that actually has something to draw.
  const mode: "all" | "band" | "compare" =
    shape === "compare" && compareGeom ? "compare" : shape === "band" && bands ? "band" : "all";
  // Shared axis source — every mode reads the same ticks, origin and unit.
  const axis = mode === "compare" ? compareGeom : mode === "band" ? bands : stack;
  // EVERY RUN draw order: by recency, oldest first so the newest sit on top;
  // otherwise the rating order calc already set (best-rated on top).
  const everyRun = stack ? (colorBy === "recency" ? [...stack.curves].sort((a, b) => a.age - b.age) : stack.curves) : [];

  // roasts per month, last 6
  const mo: { y: number; m: number; label: string; n: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    mo.push({
      y: d.getFullYear(),
      m: d.getMonth(),
      label: d.toLocaleDateString(undefined, { month: "short" }).toUpperCase(),
      n: 0,
    });
  }
  R.forEach((r) => {
    const d = new Date(r.createdAt);
    const slot = mo.find((x) => x.y === d.getFullYear() && x.m === d.getMonth());
    if (slot) slot.n++;
  });
  const moMax = Math.max(1, ...mo.map((x) => x.n));

  // bean by bean
  const byBean: Record<string, { name: string; n: number; loss: number[]; rating: number[] }> = {};
  R.forEach((r) => {
    const k = r.beanName;
    if (!byBean[k]) byBean[k] = { name: k, n: 0, loss: [], rating: [] };
    const b = byBean[k];
    b.n++;
    const l = lossPct(r);
    if (l != null) b.loss.push(l);
    if (r.rating) b.rating.push(r.rating);
  });

  // level spread
  const lv: Record<string, number> = {};
  R.forEach((r) => {
    if (r.roastLevel) lv[r.roastLevel] = (lv[r.roastLevel] || 0) + 1;
  });
  const lvTotal = Object.values(lv).reduce((x, y) => x + y, 0) || 1;

  // rating distribution
  const rc = [0, 0, 0, 0, 0];
  R.forEach((r) => {
    if (r.rating) rc[r.rating - 1]++;
  });
  const rcMax = Math.max(1, ...rc);

  // phase balance — measured against the heated roast, so the three account
  // for all of it rather than leaving the cooling coast unaccounted for.
  const fr: Record<string, number[]> = { drying: [], maillard: [], development: [] };
  R.forEach((r) => {
    const e = r.events || {};
    const dw = devWindow(r);
    if (!e.yellowing || !dw) return;
    fr.drying.push(e.yellowing.t / dw.end);
    fr.maillard.push((e.fc!.t - e.yellowing.t) / dw.end);
    fr.development.push(dw.ratio);
  });

  // averaged flavor wheel
  // Flavour lives on the bean now — weight each bean by how often it's roasted,
  // falling back to any per-roast flavours logged before the move.
  const agg: Record<string, number> = {};
  const flavorSources = R.map((r) => {
    const bean = st.beans.find((b) => b.id === r.beanId || b.name === r.beanName);
    return bean?.flavors && Object.keys(bean.flavors).length ? bean.flavors : r.flavors;
  }).filter(Boolean) as Record<string, number>[];
  FAMILIES.forEach((f) => {
    const vs = flavorSources.filter((fl) => fl[f.name]).map((fl) => fl[f.name]);
    const a = avg(vs);
    if (a != null) agg[f.name] = a;
  });
  const aggChips = FAMILIES.filter((f) => agg[f.name])
    .sort((x, y) => agg[y.name] - agg[x.name])
    .slice(0, 4);

  // insights
  const top = R.filter((r) => (r.rating || 0) >= 4);
  const rest = R.filter((r) => r.rating && r.rating < 4);
  const meanDev = (arr: typeof R) => avg(arr.map(devPct).filter((x): x is number => x != null));
  const insights: { k: string; v: string }[] = [];
  if (top.length && rest.length) {
    const a1 = meanDev(top);
    const a2 = meanDev(rest);
    if (a1 != null && a2 != null)
      insights.push({
        k: "Development window",
        v: "Your 4★+ roasts develop " + Math.round(a1) + "% of the roast, vs " + Math.round(a2) + "% on the rest.",
      });
  }
  if (top.length) {
    const t = avg(top.map((r) => r.durationSec || 0).filter(Boolean));
    if (t) insights.push({ k: "Sweet-spot length", v: "Best-rated roasts run about " + fmt(t) + " end to end." });
  }
  const tight = Object.values(byBean)
    .filter((b) => b.loss.length)
    .sort((x, y) => avg(x.loss)! - avg(y.loss)!)[0];
  if (tight)
    insights.push({
      k: "Lowest loss",
      v: tight.name + " gives up the least weight — " + avg(tight.loss)!.toFixed(1) + "% average.",
    });

  const wheelHasData = Object.keys(agg).length > 0;

  // does the heat hold, or does it sag under sustained load? — only stretches
  // where the dial sat still for 45s+ say anything about the machine rather
  // than your hand on the knob.
  const stretches = driftStretches(R);
  const beforeFc = stretches.filter((s) => s.phase === "before");
  const inDev = stretches.filter((s) => s.phase === "development");
  const sumBefore = driftSummary(beforeFc);
  const sumDev = driftSummary(inDev);
  const driftMax = Math.max(10, ...stretches.map((s) => Math.abs(s.delta)));
  const heldN = stretches.length;
  const driftN = stretches.filter((s) => s.mechanism === "drift").length;
  const unclearN = stretches.filter((s) => s.mechanism === "unresolved").length;
  const settlingN = stretches.filter((s) => s.mechanism === "settling").length;
  // The headline answer. Thresholds are coarse on purpose — the point is to
  // land somewhere on "fine / mostly fine / not fine" before any of the
  // working, not to grade the machine to a decimal.
  const driftRatio = heldN ? driftN / heldN : 0;
  const heatVerdict = driftN === 0 ? "It holds." : driftRatio < 0.15 ? "Mostly." : driftRatio < 0.35 ? "Usually." : "Not reliably.";
  const trend = driftTrend(stretches);
  const trendLine = !trend
    ? ""
    : trend.shape === "recent"
      ? `${trend.recent} of ${trend.events.length} came in your last ${trend.recentHeld} held stretches — picking up, worth watching.`
      : trend.shape === "early"
        ? `${trend.older} of ${trend.events.length} were early on, and it's eased off since.`
        : trend.shape === "scattered"
          ? `Scattered evenly across the journal, no clear direction — ${trend.rose} up, ${trend.fell} down.`
          : `Too few to call a direction yet — ${trend.rose} up, ${trend.fell} down.`;

  const cups = [
    { title: "By steep time", rows: cupBySteep(st.brews) },
    { title: "By ratio, coffee to water", rows: cupByRatio(st.brews) },
    { title: "By days since roasting", rows: cupByRest(st.brews) },
  ].filter((g) => g.rows.length);

  // how often each tag gets reached for
  const tagCount: Record<string, number> = {};
  R.forEach((r) => (r.tags || []).forEach((t) => (tagCount[t] = (tagCount[t] || 0) + 1)));
  const tagged = ROAST_TAGS.filter((t) => tagCount[t]).sort((a, b) => tagCount[b] - tagCount[a]);
  const tagMax = Math.max(1, ...Object.values(tagCount));

  return (
    <div>
      <ScreenHeader title="Your journal, read back" onBack={() => set({ screen: "home" })} />

      {/* totals */}
      <div style={{ display: "flex", gap: 8 }}>
        {[
          { l: "Roasts", v: String(R.length) },
          { l: "Green roasted", v: (R.reduce((x, r) => x + (r.greenWeight || 0), 0) / 1000).toFixed(2) + " kg" },
          { l: "Beans", v: String(Object.keys(byBean).length) },
        ].map((t) => (
          <div key={t.l} style={{ flex: 1, background: C.card, border: `1px solid ${C.hair}`, borderRadius: 14, padding: 12 }}>
            <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: C.muted, fontWeight: 600 }}>
              {t.l}
            </div>
            <div style={{ fontFamily: MONO, fontSize: 19, fontWeight: 700, marginTop: 4, whiteSpace: "nowrap" }}>{t.v}</div>
          </div>
        ))}
      </div>

      {/* roasts per month */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={S.sectionLabel}>Roasts per month</div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 120, marginTop: 14 }}>
          {mo.map((b) => (
            <div
              key={b.label + b.y}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "flex-end",
                height: "100%",
                gap: 5,
              }}
            >
              <span style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: C.ink }}>{b.n ? b.n : ""}</span>
              <div
                style={{
                  width: "100%",
                  height: (12 + (b.n / moMax) * 88).toFixed(1) + "%",
                  borderRadius: "5px 5px 2px 2px",
                  background: C.olive,
                  opacity: b.n ? 1 : 0.25,
                }}
              />
              <span style={{ fontFamily: MONO, fontSize: 9, color: C.muted, letterSpacing: "0.06em" }}>{b.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* curves explorer — a typical-shape band, or every run, filterable by bean */}
      {axis ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
            <div style={S.sectionLabel}>Curves</div>
            <div style={{ display: "flex", flexShrink: 0, borderRadius: 999, border: `1px solid ${C.hair}`, overflow: "hidden" }}>
              {([false, true] as const).map((v) => (
                <button
                  key={String(v)}
                  onClick={() => setAlignFc(v)}
                  style={{
                    border: "none",
                    padding: "6px 11px",
                    fontFamily: MONO,
                    fontSize: 9.5,
                    letterSpacing: "0.08em",
                    fontWeight: 700,
                    cursor: "pointer",
                    background: alignFc === v ? C.olive : "transparent",
                    color: alignFc === v ? C.cream : C.muted,
                  }}
                >
                  {v ? "AT FC" : "FROM CHARGE"}
                </button>
              ))}
            </div>
          </div>

          {/* typical band, every run, or bean vs bean */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            <div style={{ display: "flex", borderRadius: 999, border: `1px solid ${C.hair}`, overflow: "hidden", width: "fit-content" }}>
              {(["band", "all", "compare"] as const).map((v) => {
                const label = v === "band" ? "TYPICAL" : v === "all" ? "EVERY RUN" : "COMPARE";
                const disabled = (v === "band" && !bands) || (v === "compare" && !compareGeom);
                return (
                  <button
                    key={v}
                    onClick={() => !disabled && setShape(v)}
                    disabled={disabled}
                    style={{
                      border: "none",
                      padding: "6px 13px",
                      fontFamily: MONO,
                      fontSize: 9.5,
                      letterSpacing: "0.08em",
                      fontWeight: 700,
                      cursor: disabled ? "default" : "pointer",
                      background: mode === v ? C.olive : "transparent",
                      color: mode === v ? C.cream : disabled ? C.hair : C.muted,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* colour the runs by rating, or by when you roasted them — only
                meaningful in EVERY RUN; the band is split by rating already */}
            {mode === "all" ? (
              <div style={{ display: "flex", borderRadius: 999, border: `1px solid ${C.hair}`, overflow: "hidden", width: "fit-content" }}>
                {(["rating", "recency"] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setColorBy(v)}
                    style={{
                      border: "none",
                      padding: "6px 13px",
                      fontFamily: MONO,
                      fontSize: 9.5,
                      letterSpacing: "0.08em",
                      fontWeight: 700,
                      cursor: "pointer",
                      background: colorBy === v ? C.olive : "transparent",
                      color: colorBy === v ? C.cream : C.muted,
                    }}
                  >
                    {v === "rating" ? "BY RATING" : "BY RECENCY"}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* layers — phases and bean colour are both real, but not things you
              want staring back by default; each is its own toggle, and neither
              applies to a bean-vs-bean comparison */}
          {mode !== "compare" ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 8 }}>
              <button
                onClick={() => setShowPhases((v) => !v)}
                style={{
                  padding: "5px 11px",
                  borderRadius: 999,
                  border: `1px solid ${showPhases ? C.olive : C.hair}`,
                  background: showPhases ? "#DDE3CC" : C.field,
                  color: showPhases ? C.oliveDeep : C.muted,
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {showPhases ? "✓ " : ""}Phases
              </button>
              <button
                onClick={() => setShowColour((v) => !v)}
                disabled={!annos || annos.shades.length < 2}
                style={{
                  padding: "5px 11px",
                  borderRadius: 999,
                  border: `1px solid ${showColour ? C.olive : C.hair}`,
                  background: showColour ? "#DDE3CC" : C.field,
                  color: !annos || annos.shades.length < 2 ? C.hair : showColour ? C.oliveDeep : C.muted,
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: !annos || annos.shades.length < 2 ? "default" : "pointer",
                  fontFamily: "inherit",
                }}
              >
                {showColour ? "✓ " : ""}Bean colour
              </button>
            </div>
          ) : null}

          {/* search + sort — shared by whichever bean picker is showing below;
              only worth the space once there's a shelf of beans to dig through */}
          {Object.keys(byBean).length > 3 ? (
            <div style={{ display: "flex", gap: 7, marginTop: 10 }}>
              <input
                value={beanSearch}
                onChange={(e) => setBeanSearch(e.target.value)}
                placeholder="Search beans…"
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: "7px 11px",
                  borderRadius: 10,
                  border: `1px solid ${C.hair}`,
                  background: C.field,
                  color: C.ink,
                  fontSize: 12.5,
                  fontFamily: "inherit",
                }}
              />
              <div style={{ display: "flex", flexShrink: 0, borderRadius: 999, border: `1px solid ${C.hair}`, overflow: "hidden" }}>
                {(["top", "az"] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setBeanSort(v)}
                    style={{
                      border: "none",
                      padding: "0 11px",
                      fontFamily: MONO,
                      fontSize: 9.5,
                      letterSpacing: "0.06em",
                      fontWeight: 700,
                      cursor: "pointer",
                      background: beanSort === v ? C.olive : "transparent",
                      color: beanSort === v ? C.cream : C.muted,
                    }}
                  >
                    {v === "top" ? "TOP" : "A–Z"}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* bean filter — isolate one bean, or see them all */}
          {mode !== "compare" && Object.keys(byBean).length > 1 ? (
            <div className="noScrollbar" style={{ display: "flex", gap: 6, marginTop: 10, overflowX: "auto", paddingBottom: 2 }}>
              <button
                onClick={() => setBeanFilter(null)}
                style={{
                  flexShrink: 0,
                  padding: "6px 11px",
                  borderRadius: 999,
                  border: `1px solid ${!beanFilter ? C.olive : C.hair}`,
                  background: !beanFilter ? C.olive : C.field,
                  color: !beanFilter ? C.cream : C.ink,
                  fontSize: 12,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
              >
                All beans <span style={{ opacity: 0.6 }}>×{R.length}</span>
              </button>
              {pickFrom(Object.values(byBean)).map((b) => {
                const on = beanFilter === b.name;
                return (
                  <button
                    key={b.name}
                    onClick={() => setBeanFilter(b.name)}
                    style={{
                      flexShrink: 0,
                      padding: "6px 11px",
                      borderRadius: 999,
                      border: `1px solid ${on ? C.olive : C.hair}`,
                      background: on ? C.olive : C.field,
                      color: on ? C.cream : C.ink,
                      fontSize: 12,
                      cursor: "pointer",
                      fontFamily: "inherit",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {b.name} <span style={{ opacity: 0.6 }}>×{b.n}</span>
                  </button>
                );
              })}
              {q && !pickFrom(Object.values(byBean)).length ? (
                <span style={{ fontSize: 12, color: C.muted, alignSelf: "center" }}>no match</span>
              ) : null}
            </div>
          ) : null}

          {/* bean picker — toggle as many as you like, up to MAX_COMPARE, or
              jump straight to a preset */}
          {mode === "compare" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
              <div style={{ display: "flex", gap: 7 }}>
                <button
                  onClick={() => setCmpSel(eligibleBeans.slice(0, 4).map((b) => b.name))}
                  style={{
                    padding: "5px 11px",
                    borderRadius: 999,
                    border: `1px solid ${C.hair}`,
                    background: C.field,
                    color: C.olive,
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  Top 4
                </button>
                <button
                  onClick={() => setCmpSel(eligibleBeans.slice(0, MAX_COMPARE).map((b) => b.name))}
                  style={{
                    padding: "5px 11px",
                    borderRadius: 999,
                    border: `1px solid ${C.hair}`,
                    background: C.field,
                    color: C.olive,
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  All{eligibleBeans.length > MAX_COMPARE ? ` (top ${MAX_COMPARE})` : ""}
                </button>
                {effSel.length ? (
                  <button
                    onClick={() => setCmpSel([])}
                    style={{
                      padding: "5px 11px",
                      borderRadius: 999,
                      border: "none",
                      background: "none",
                      color: C.muted,
                      fontSize: 11.5,
                      textDecoration: "underline",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    clear
                  </button>
                ) : null}
              </div>
              <div className="noScrollbar" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {pickFrom(eligibleBeans).map((b) => {
                  const idx = effSel.indexOf(b.name);
                  const on = idx >= 0;
                  const atCap = !on && effSel.length >= MAX_COMPARE;
                  const c = on ? COMPARE_PALETTE[idx % COMPARE_PALETTE.length] : C.hair;
                  return (
                    <button
                      key={b.name}
                      disabled={atCap}
                      onClick={() => setCmpSel(on ? effSel.filter((n) => n !== b.name) : [...effSel, b.name])}
                      style={{
                        flexShrink: 0,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "5px 11px 5px 7px",
                        borderRadius: 999,
                        border: `1px solid ${on ? c : C.hair}`,
                        background: on ? c + "22" : C.field,
                        color: atCap ? C.hair : C.ink,
                        fontSize: 11.5,
                        cursor: atCap ? "default" : "pointer",
                        fontFamily: "inherit",
                        whiteSpace: "nowrap",
                        opacity: atCap ? 0.6 : 1,
                      }}
                    >
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: on ? c : "transparent", border: `1px solid ${on ? c : C.hair}`, flexShrink: 0 }} />
                      {b.name} <span style={{ opacity: 0.65 }}>×{b.n}</span>
                    </button>
                  );
                })}
                {q && !pickFrom(eligibleBeans).length ? (
                  <span style={{ fontSize: 12, color: C.muted, alignSelf: "center" }}>no match</span>
                ) : null}
              </div>
              {eligibleBeans.length < 2 ? (
                <div style={{ fontSize: 11.5, color: C.muted }}>Needs at least two beans with 3+ roasts each to compare.</div>
              ) : effSel.length === 1 ? (
                <div style={{ fontSize: 11.5, color: C.muted }}>Pick at least one more to compare against.</div>
              ) : null}
            </div>
          ) : null}

          <div style={{ fontSize: 12, color: C.muted, margin: "10px 0 12px", lineHeight: 1.5 }}>
            {mode === "compare" ? (
              <>Each bean's own typical shape, on one shared axis — pick as many as you want to see at once.</>
            ) : mode === "band" ? (
              <>
                The bold line is your typical roast, the shaded band the middle half of them.{" "}
                {bands!.fallback
                  ? "Rate some roasts to split good from the rest."
                  : "Rust is 4★+, olive the rest — where they part ways is the lesson."}
              </>
            ) : colorBy === "recency" ? (
              <>
                Shaded by when you roasted it — faint is older, dark is recent. Recent lines bunched tight means you're
                dialling in; still scattered means you're not there yet.
              </>
            ) : (
              <>
                {alignFc
                  ? "Lined up at first crack, so the development tails sit against each other."
                  : "As logged, from the moment the beans went in."}{" "}
                Each run ends where the heat came off.
              </>
            )}
          </div>

          <div style={{ display: "flex", gap: 6 }}>
            <div style={{ width: 28, position: "relative", flexShrink: 0 }}>
              {axis.yTicks.map((t) => (
                <div
                  key={t.label}
                  style={{
                    position: "absolute",
                    top: t.topPct + "%",
                    right: 0,
                    transform: "translateY(-50%)",
                    fontFamily: MONO,
                    fontSize: 9,
                    color: C.faint,
                  }}
                >
                  {t.label}
                </div>
              ))}
            </div>
            <div
              style={{
                flex: 1,
                position: "relative",
                height: 200,
                border: `1px solid ${C.hair}`,
                borderRadius: 6,
                backgroundColor: C.paperLight,
                overflow: "hidden",
              }}
            >
              {/* typical phases, shaded behind everything — where drying,
                  maillard and development usually fall on this axis */}
              {showPhases && mode !== "compare" && annos?.phases.map((p) => (
                <div
                  key={p.key}
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: p.leftPct + "%",
                    width: p.widthPct + "%",
                    background: PHASE[p.key] + "24",
                  }}
                />
              ))}
              {axis.xTicks.map((t) => (
                <div
                  key={t.label}
                  style={{ position: "absolute", top: 0, bottom: 0, left: t.leftPct + "%", borderLeft: `1px solid rgba(183,175,159,0.45)` }}
                />
              ))}
              {/* first crack when aligned, charge otherwise — the line every
                  curve is being read against */}
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: axis.originPct + "%",
                  borderLeft: `1.5px ${alignFc ? "solid" : "dashed"} ${alignFc ? C.rust : C.hair}`,
                  opacity: alignFc ? 0.65 : 1,
                }}
              />
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}
              >
                {mode === "compare" && compareGeom
                  ? compareGeom.series.map((s) => (
                      <g key={s.which}>
                        <path
                          d={s.ribbonPath}
                          style={{ fill: COMPARE_PALETTE[s.which % COMPARE_PALETTE.length], fillOpacity: 0.15, stroke: "none" }}
                        />
                        <path
                          d={s.medPath}
                          style={{
                            fill: "none",
                            stroke: COMPARE_PALETTE[s.which % COMPARE_PALETTE.length],
                            strokeWidth: 2.6,
                            strokeLinejoin: "round",
                            strokeLinecap: "round",
                            vectorEffect: "non-scaling-stroke",
                          }}
                        />
                      </g>
                    ))
                  : mode === "band" && bands
                  ? bands.series.map((s) => (
                      <g key={s.band}>
                        <path d={s.ribbonPath} style={{ fill: BAND_C[s.band], fillOpacity: 0.15, stroke: "none" }} />
                        <path
                          d={s.medPath}
                          style={{
                            fill: "none",
                            stroke: BAND_C[s.band],
                            strokeWidth: 2.6,
                            strokeLinejoin: "round",
                            strokeLinecap: "round",
                            vectorEffect: "non-scaling-stroke",
                          }}
                        />
                      </g>
                    ))
                  : everyRun.map((c) => {
                      const s = colorBy === "recency" ? ageStroke(c.age) : { c: BANDS[c.band].c, w: BANDS[c.band].w, op: BANDS[c.band].op };
                      return (
                        <path
                          key={c.id}
                          d={c.path}
                          style={{
                            fill: "none",
                            stroke: s.c,
                            strokeWidth: s.w,
                            strokeOpacity: s.op,
                            strokeLinejoin: "round",
                            strokeLinecap: "round",
                            vectorEffect: "non-scaling-stroke",
                          }}
                        />
                      );
                    })}
              </svg>
              {/* first-crack dots: one per group's typical FC (band/compare) or one per run */}
              {mode === "compare" && compareGeom
                ? compareGeom.series.map((s) =>
                    s.fcDot ? (
                      <span
                        key={s.which}
                        style={{
                          position: "absolute",
                          left: s.fcDot.x + "%",
                          top: s.fcDot.y + "%",
                          transform: "translate(-50%,-50%)",
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          background: COMPARE_PALETTE[s.which % COMPARE_PALETTE.length],
                          boxShadow: `0 0 0 2px ${C.paperLight}`,
                        }}
                      />
                    ) : null,
                  )
                : mode === "band" && bands
                ? bands.series.map((s) =>
                    s.fcDot ? (
                      <span
                        key={s.band}
                        style={{
                          position: "absolute",
                          left: s.fcDot.x + "%",
                          top: s.fcDot.y + "%",
                          transform: "translate(-50%,-50%)",
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          background: BAND_C[s.band],
                          boxShadow: `0 0 0 2px ${C.paperLight}`,
                        }}
                      />
                    ) : null,
                  )
                : everyRun.map((c) => {
                    if (!c.fc) return null;
                    const s = colorBy === "recency" ? ageStroke(c.age) : { c: BANDS[c.band].c, op: BANDS[c.band].op };
                    return (
                      <span
                        key={c.id}
                        title={c.label}
                        style={{
                          position: "absolute",
                          left: c.fc.x + "%",
                          top: c.fc.y + "%",
                          transform: "translate(-50%,-50%)",
                          width: 5,
                          height: 5,
                          borderRadius: "50%",
                          background: s.c,
                          opacity: s.op,
                        }}
                      />
                    );
                  })}
            </div>
          </div>

          <div style={{ position: "relative", height: 13, marginLeft: 34, marginTop: 4 }}>
            {axis.xTicks.map((t) => (
              <div
                key={t.label}
                style={{
                  position: "absolute",
                  left: t.leftPct + "%",
                  transform: "translateX(-50%)",
                  fontFamily: MONO,
                  fontSize: 9,
                  color: C.faint,
                }}
              >
                {t.label}
              </div>
            ))}
          </div>

          {/* typical bean colour across the same axis — where the beans were
              each shade, aggregated */}
          {showColour && mode !== "compare" && annos && annos.shades.length > 1 ? (
            <div style={{ marginLeft: 34, marginTop: 10 }}>
              <div
                style={{
                  position: "relative",
                  height: 12,
                  borderRadius: 4,
                  overflow: "hidden",
                  border: `1px solid ${C.hair}`,
                  background: SHADES[annos.shades[0].idx].c,
                }}
              >
                {annos.shades.map((s, i) => {
                  const next = annos.shades[i + 1];
                  const left = Number(s.leftPct);
                  const right = next ? Number(next.leftPct) : 100;
                  return (
                    <div
                      key={s.label}
                      title={`${s.label} · ${s.n} roasts`}
                      style={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        left: left + "%",
                        width: Math.max(0, right - left) + "%",
                        background: SHADES[s.idx].c,
                      }}
                    />
                  );
                })}
              </div>
              <div style={{ ...S.mono9, marginTop: 4 }}>typical bean colour</div>
            </div>
          ) : null}


          {/* legend adapts to the mode */}
          {mode === "compare" && compareGeom ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 10 }}>
              {compareGeom.series.map((s) => (
                <span key={s.which} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.ink }}>
                  <span style={{ width: 14, height: 0, borderTop: `2.5px solid ${COMPARE_PALETTE[s.which % COMPARE_PALETTE.length]}` }} />
                  {s.name}
                </span>
              ))}
              <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.muted }}>
                <span style={{ width: 14, height: 9, borderRadius: 2, background: C.faint, opacity: 0.25 }} />
                middle half
              </span>
            </div>
          ) : mode === "band" && bands ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 10 }}>
              {bands.series.map((s) => (
                <span key={s.band} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.ink }}>
                  <span style={{ width: 14, height: 0, borderTop: `2.5px solid ${BAND_C[s.band]}` }} />
                  {s.band === 0 ? "4★+ typical" : s.band === 1 ? "rest" : "typical"}
                </span>
              ))}
              <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.muted }}>
                <span style={{ width: 14, height: 9, borderRadius: 2, background: C.faint, opacity: 0.25 }} />
                middle half
              </span>
              {!alignFc && bands.series.some((s) => s.fcDot) ? (
                <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.muted }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: C.muted }} />
                  typical first crack
                </span>
              ) : null}
            </div>
          ) : colorBy === "recency" ? (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 14px", marginTop: 10 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.muted }}>
                older
                <span
                  style={{
                    width: 64,
                    height: 5,
                    borderRadius: 3,
                    background: `linear-gradient(90deg, ${AGE_OLD}, ${AGE_NEW})`,
                  }}
                />
                newer
              </span>
            </div>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 10 }}>
              {BANDS.map((b) => (
                <span key={b.label} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.ink }}>
                  <span style={{ width: 14, height: 0, borderTop: `2px solid ${b.c}`, opacity: b.op }} />
                  {b.label}
                </span>
              ))}
              <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.muted }}>
                <span style={{ width: 5, height: 5, borderRadius: "50%", background: C.muted }} />
                first crack
              </span>
            </div>
          )}

          <div style={{ ...S.mono9, marginTop: 8 }}>
            {mode === "compare" && compareGeom
              ? compareGeom.series.map((s) => s.name + " ×" + s.n).join(" · ") + " · in " + compareGeom.unit
              : mode === "band" && bands
                ? bands.fallback
                  ? bands.series[0].n + " roasts in " + bands.unit
                  : bands.goodN + " rated 4★+ · " + bands.restN + " lower · in " + bands.unit
                : stack!.curves.length + " roasts in " + stack!.unit}
            {"skipped" in axis && axis.skipped ? " · " + axis.skipped + " left out (different unit, or too little logged)" : ""}
            {mode === "compare" && compareGeom && compareGeom.tooFew.length
              ? " · " + compareGeom.tooFew.join(", ") + " left out (not enough roasts logged yet)"
              : ""}
          </div>
        </div>
      ) : null}

      {/* what you saw & heard, typically — its own card rather than crammed
          under the curve, where the sound labels had nowhere to go and
          started overlapping each other */}
      {annos && (annos.sounds.length || annos.shades.length > 1 || annos.smells.length) ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <button
            onClick={() => setSoundOpen((v) => !v)}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              border: "none",
              background: "none",
              padding: 0,
              cursor: "pointer",
              fontFamily: "inherit",
              textAlign: "left",
            }}
          >
            <span style={S.sectionLabel}>What you saw, heard &amp; smelled, typically</span>
            <span style={{ fontFamily: MONO, fontSize: 11, color: C.olive, fontWeight: 700, flexShrink: 0 }}>
              {soundOpen ? "HIDE" : "SHOW"}
            </span>
          </button>

          {soundOpen ? (
            <div style={{ marginTop: 12 }}>
              {(annos.snapVsFc != null || annos.brownVsFc != null) && mode !== "compare" ? (
                <div
                  style={{
                    marginBottom: 14,
                    paddingLeft: 12,
                    borderLeft: `2px solid ${C.clayBrew}`,
                    fontSize: 12.5,
                    lineHeight: 1.5,
                    color: C.ink,
                  }}
                >
                  {annos.snapVsFc != null ? (
                    <div>
                      You tap first crack{" "}
                      <strong>
                        {Math.abs(annos.snapVsFc)}s {annos.snapVsFc >= 0 ? "before" : "after"}
                      </strong>{" "}
                      the snapping really sets in.
                    </div>
                  ) : null}
                  {annos.brownVsFc != null ? (
                    <div style={{ color: C.muted, marginTop: 2 }}>
                      Beans read brown about {Math.abs(annos.brownVsFc)}s {annos.brownVsFc >= 0 ? "after" : "before"}{" "}
                      first crack.
                    </div>
                  ) : null}
                </div>
              ) : null}

              {annos.shades.length > 1 ? (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 11, color: C.muted, marginBottom: 6 }}>Bean colour, in order</div>
                  <div
                    style={{
                      position: "relative",
                      height: 14,
                      borderRadius: 4,
                      overflow: "hidden",
                      border: `1px solid ${C.hair}`,
                      background: SHADES[annos.shades[0].idx].c,
                    }}
                  >
                    {annos.shades.map((s, i) => {
                      const next = annos.shades[i + 1];
                      const left = Number(s.leftPct);
                      const right = next ? Number(next.leftPct) : 100;
                      return (
                        <div
                          key={s.label}
                          title={`${s.label} · ${s.n} roasts`}
                          style={{
                            position: "absolute",
                            top: 0,
                            bottom: 0,
                            left: left + "%",
                            width: Math.max(0, right - left) + "%",
                            background: SHADES[s.idx].c,
                          }}
                        />
                      );
                    })}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", marginTop: 6 }}>
                    {annos.shades.map((s) => (
                      <span key={s.label} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: C.muted }}>
                        <span style={{ width: 8, height: 8, borderRadius: "50%", background: SHADES[s.idx].c }} />
                        {s.label} <span style={{ fontFamily: MONO }}>{fmtSigned(s.t)}</span>
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {annos.sounds.length ? (
                <div>
                  <div style={{ fontSize: 11, color: C.muted, marginBottom: 6 }}>
                    Typically first heard, {alignFc ? "from first crack" : "from charge"}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    {annos.sounds.map((s) => (
                      <div
                        key={s.label}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                          padding: "6px 0",
                          borderBottom: "1px solid rgba(183,175,159,0.35)",
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                          <span style={{ width: 7, height: 7, borderRadius: "50%", background: C.clayBrew, flexShrink: 0 }} />
                          {s.label}
                        </span>
                        <span style={{ fontFamily: MONO, fontSize: 12, color: C.muted, flexShrink: 0 }}>
                          {fmtSigned(s.t)} <span style={{ opacity: 0.6 }}>· {s.n}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {annos.smells.length ? (
                <div style={{ marginTop: annos.sounds.length ? 14 : 0 }}>
                  <div style={{ fontSize: 11, color: C.muted, marginBottom: 6 }}>
                    Typically first smelled, {alignFc ? "from first crack" : "from charge"}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    {annos.smells.map((s) => (
                      <div
                        key={s.label}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                          padding: "6px 0",
                          borderBottom: "1px solid rgba(183,175,159,0.35)",
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                          <span
                            style={{ width: 7, height: 7, borderRadius: "50%", background: AROMA_COLORS[s.idx], flexShrink: 0 }}
                          />
                          {s.label}
                        </span>
                        <span style={{ fontFamily: MONO, fontSize: 12, color: C.muted, flexShrink: 0 }}>
                          {fmtSigned(s.t)} <span style={{ opacity: 0.6 }}>· {s.n}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* average phase balance */}
      {fr.drying.length > 0 ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 4 }}>Average phase balance</div>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 10 }}>Across every roast with milestones logged.</div>
          <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", height: 30 }}>
            {(["drying", "maillard", "development"] as const).map((k) => (
              <div
                key={k}
                style={{
                  width: ((avg(fr[k]) || 0) * 100).toFixed(1) + "%",
                  background: PHASE[k],
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#3A2F1A",
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: MONO,
                }}
              >
                {Math.round((avg(fr[k]) || 0) * 100) + "%"}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 14, marginTop: 10, flexWrap: "wrap" }}>
            {(["drying", "maillard", "development"] as const).map((k) => (
              <span key={k} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.ink }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: PHASE[k] }} />
                {k.charAt(0).toUpperCase() + k.slice(1)}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {/* does the heat hold under sustained load? */}
      {sumDev.n + sumBefore.n >= 3 ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 4 }}>Does the heat hold?</div>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 4, lineHeight: 1.5 }}>
            Across every stretch where you left the dial alone for 45s or more.
          </div>
          <div style={{ ...S.mono9, marginBottom: 14, lineHeight: 1.5 }}>
            Settling = still catching up to a change you made · Unclear = marks too far apart to tell
          </div>

          {/* the answer, before any of the working */}
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.1 }}>{heatVerdict}</div>
            <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.45, flex: 1, minWidth: 180 }}>
              {driftN === 0 ? (
                <>
                  Nothing moved on its own across {heldN} held stretch{heldN === 1 ? "" : "es"}.
                </>
              ) : (
                <>
                  <strong style={{ color: C.rust }}>{driftN}</strong> of {heldN} moved with nothing touched nearby
                  {unclearN ? `, and ${unclearN} ${unclearN === 1 ? "was" : "were"} logged too far apart to tell` : ""}.
                </>
              )}
            </div>
          </div>

          {/* where that sits against everything that held — one bar per phase */}
          <div style={{ marginTop: 16 }}>
            {([
              { label: "Before first crack", list: beforeFc },
              { label: "During development", list: inDev },
            ] as const).map(({ label, list }) => {
              if (!list.length) return null;
              const counts: { m: DriftMechanism; n: number; name: string }[] = [
                { m: "flat", n: list.filter((s) => s.mechanism === "flat").length, name: "steady" },
                { m: "settling", n: list.filter((s) => s.mechanism === "settling").length, name: "settling" },
                { m: "unresolved", n: list.filter((s) => s.mechanism === "unresolved").length, name: "unclear" },
                { m: "drift", n: list.filter((s) => s.mechanism === "drift").length, name: "drifted" },
              ];
              return (
                <div key={label} style={{ marginBottom: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
                    <span style={{ fontFamily: MONO, fontSize: 10, color: C.faint }}>{list.length} stretches</span>
                  </div>
                  <div style={{ display: "flex", height: 16, borderRadius: 5, overflow: "hidden", background: C.field }}>
                    {counts.map(({ m, n }) =>
                      n ? (
                        <div
                          key={m}
                          className="cjSeg"
                          style={{ width: ((n / list.length) * 100).toFixed(2) + "%", background: mechFill(m) }}
                        />
                      ) : null,
                    )}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", marginTop: 7 }}>
                    {counts.map(({ m, n, name }) =>
                      n ? (
                        <span key={m} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: C.muted }}>
                          <span style={{ width: 9, height: 9, borderRadius: 2, background: mechFill(m) }} />
                          {n} {name}
                        </span>
                      ) : null,
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* is it going anywhere? the drift, laid out along the journal */}
          {trend && trend.events.length ? (
            <div style={{ marginTop: 4, paddingTop: 14, borderTop: `1px solid ${C.hair}` }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>Is it getting worse?</div>
              <div style={{ fontSize: 12, color: C.muted, marginBottom: 12, lineHeight: 1.45 }}>
                {trendLine} Tap a dot to open that batch.
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <div
                  style={{
                    width: 30,
                    flexShrink: 0,
                    position: "relative",
                    height: 104,
                    fontFamily: MONO,
                    fontSize: 9,
                    color: C.faint,
                  }}
                >
                  <span style={{ position: "absolute", top: 0, right: 0 }}>+{trend.peak}</span>
                  <span style={{ position: "absolute", top: "50%", right: 0, transform: "translateY(-50%)" }}>0</span>
                  <span style={{ position: "absolute", bottom: 0, right: 0 }}>−{trend.peak}</span>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ position: "relative", height: 104, background: C.field, borderRadius: 8 }}>
                    <div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 1, background: C.hair }} />
                    {trend.events.map((e, i) => {
                      const span = trend.maxBatch - trend.minBatch || 1;
                      const x = ((e.batch - trend.minBatch) / span) * 100;
                      const y = 50 - (e.delta / trend.peak) * 42;
                      const real = e.mechanism === "drift";
                      return (
                        <button
                          key={i}
                          onClick={() => set({ detailId: e.roastId, compareId: null, screen: "detail" })}
                          className="pressS cjDot"
                          title={`B${e.batch} · ${e.delta >= 0 ? "+" : ""}${e.delta}W`}
                          style={{
                            position: "absolute",
                            left: `calc(${x.toFixed(2)}% - 6px)`,
                            top: `calc(${y.toFixed(2)}% - 6px)`,
                            width: 12,
                            height: 12,
                            borderRadius: "50%",
                            padding: 0,
                            cursor: "pointer",
                            background: real ? C.rust : "transparent",
                            border: real ? "none" : `2px solid ${C.muted}`,
                            opacity: real ? 1 : 0.6,
                            animationDelay: `${i * 60}ms`,
                          }}
                        />
                      );
                    })}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, fontFamily: MONO, fontSize: 9, color: C.faint }}>
                    <span>B{trend.minBatch}</span>
                    <span>B{trend.maxBatch}</span>
                  </div>
                  <div style={{ display: "flex", gap: 14, marginTop: 7 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: C.muted }}>
                      <span style={{ width: 9, height: 9, borderRadius: "50%", background: C.rust }} />
                      drifted on its own
                    </span>
                    <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: C.muted }}>
                      <span style={{ width: 9, height: 9, borderRadius: "50%", border: `2px solid ${C.muted}`, opacity: 0.6 }} />
                      unclear
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* the working, for when you want it */}
          {driftN + unclearN + settlingN > 0 ? (
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.hair}` }}>
              <button
                onClick={() => setHeatOpen(!heatOpen)}
                className="pressS"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  border: "none",
                  background: "none",
                  padding: 0,
                  cursor: "pointer",
                  fontFamily: MONO,
                  fontSize: 10,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: C.olive,
                }}
              >
                {heatOpen ? "Hide" : "Show"} every stretch that moved · {driftN + unclearN + settlingN}
                <span style={{ fontSize: 9 }}>{heatOpen ? "▲" : "▼"}</span>
              </button>
              {heatOpen ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 10 }}>
                  {stretches
                    .filter((s) => s.mechanism !== "flat")
                    .slice()
                    .sort((a, b) => a.batch - b.batch || a.startT - b.startT)
                    .map((s, i) => {
                      const w = (Math.abs(s.delta) / driftMax) * 50;
                      return (
                        <button
                          key={i}
                          onClick={() => set({ detailId: s.roastId, compareId: null, screen: "detail" })}
                          className="pressS"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            border: "none",
                            background: "none",
                            padding: 0,
                            cursor: "pointer",
                            width: "100%",
                            fontFamily: "inherit",
                            textAlign: "left",
                          }}
                        >
                          <span style={{ width: 28, flexShrink: 0, fontFamily: MONO, fontSize: 9.5, color: C.faint, textAlign: "right" }}>
                            B{s.batch}
                          </span>
                          <div style={{ flex: 1, position: "relative", height: 10 }}>
                            <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 1, background: C.hair }} />
                            <div
                              style={{
                                position: "absolute",
                                top: 1,
                                height: 8,
                                borderRadius: 2,
                                background: mechFill(s.mechanism),
                                left: s.delta < 0 ? `calc(50% - ${w}%)` : "50%",
                                width: w + "%",
                              }}
                            />
                          </div>
                          <span style={{ width: 38, flexShrink: 0, fontFamily: MONO, fontSize: 9.5, textAlign: "right", color: MECH_C[s.mechanism] }}>
                            {s.delta >= 0 ? "+" : ""}
                            {s.delta}W
                          </span>
                        </button>
                      );
                    })}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* roast level spread */}
      {Object.keys(lv).length > 0 ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 12 }}>Roast level spread</div>
          <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", height: 34 }}>
            {LEVELS.filter((L) => lv[L.name]).map((L) => (
              <div
                key={L.name}
                style={{
                  width: ((lv[L.name] / lvTotal) * 100).toFixed(1) + "%",
                  background: L.c,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: L.light ? C.ink : C.cream,
                  fontFamily: MONO,
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                {lv[L.name]}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 14px", marginTop: 12 }}>
            {LEVELS.filter((L) => lv[L.name]).map((L) => (
              <span key={L.name} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12 }}>
                <span style={{ width: 11, height: 11, borderRadius: "50%", background: L.c }} />
                {L.name}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {/* rating distribution */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 12 }}>How they scored</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {[5, 4, 3, 2, 1].map((n) => (
            <div key={n} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ width: 66, fontSize: 12, color: C.rust, letterSpacing: 1, flexShrink: 0 }}>
                {"★".repeat(n)}
              </span>
              <div style={{ flex: 1, height: 12, background: C.field, borderRadius: 6, overflow: "hidden" }}>
                <div
                  style={{
                    width: ((rc[n - 1] / rcMax) * 100).toFixed(1) + "%",
                    height: "100%",
                    background: C.rust,
                    opacity: rc[n - 1] ? 1 : 0.2,
                    borderRadius: 6,
                  }}
                />
              </div>
              <span style={{ fontFamily: MONO, fontSize: 12, color: C.muted, width: 18, textAlign: "right" }}>
                {rc[n - 1]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* what keeps coming up */}
      {tagged.length > 0 ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 4 }}>What keeps coming up</div>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 12 }}>
            Tags from Finish roast, across every roast that used one.
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {tagged.map((t) => (
              <div key={t} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 92, fontSize: 12, color: C.ink, flexShrink: 0 }}>{t}</span>
                <div style={{ flex: 1, height: 12, background: C.field, borderRadius: 6, overflow: "hidden" }}>
                  <div
                    style={{
                      width: ((tagCount[t] / tagMax) * 100).toFixed(1) + "%",
                      height: "100%",
                      background: t === "Uniform" ? C.olive : C.rust,
                      borderRadius: 6,
                    }}
                  />
                </div>
                <span style={{ fontFamily: MONO, fontSize: 12, color: C.muted, width: 18, textAlign: "right" }}>
                  {tagCount[t]}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* averaged palate */}
      {wheelHasData ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 4 }}>Your palate, averaged</div>
          <div style={{ fontSize: 12, color: C.muted }}>Mean intensity per family across all tasted roasts.</div>
          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 10 }}>
            <StaticWheel flavors={agg} />
            <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
              {aggChips.map((f) => (
                <div
                  key={f.name}
                  style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, fontSize: 13 }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{ width: 9, height: 9, borderRadius: "50%", background: f.c, flexShrink: 0 }} />
                    {f.name}
                  </span>
                  <span style={{ fontFamily: MONO, fontSize: 12, color: f.c }}>{agg[f.name].toFixed(1)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* bean by bean */}
      {Object.keys(byBean).length > 0 ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Bean by bean</div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 34px 50px 44px",
              paddingBottom: 6,
              borderBottom: `1px solid ${C.hair}`,
              fontSize: 11,
              color: C.muted,
            }}
          >
            <span>Bean</span>
            <span style={{ textAlign: "right" }}>n</span>
            <span style={{ textAlign: "right" }}>loss</span>
            <span style={{ textAlign: "right" }}>avg★</span>
          </div>
          {Object.values(byBean)
            .sort((x, y) => y.n - x.n)
            .map((b) => (
              <div
                key={b.name}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 34px 50px 44px",
                  padding: "8px 0",
                  borderBottom: "1px solid rgba(183,175,159,0.4)",
                  alignItems: "baseline",
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 600, paddingRight: 6 }}>{b.name}</span>
                <span style={{ fontFamily: MONO, fontSize: 12, textAlign: "right", color: C.muted }}>×{b.n}</span>
                <span style={{ fontFamily: MONO, fontSize: 12, textAlign: "right" }}>
                  {avg(b.loss) != null ? avg(b.loss)!.toFixed(1) + "%" : "—"}
                </span>
                <span style={{ fontFamily: MONO, fontSize: 12, textAlign: "right", color: C.rust }}>
                  {avg(b.rating) != null ? avg(b.rating)!.toFixed(1) + "★" : "—"}
                </span>
              </div>
            ))}
        </div>
      ) : null}

      {/* the cup, against how it was brewed */}
      {cups.length > 0 ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 4 }}>What makes a good cup</div>
          <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.5 }}>
            Average cup rating out of 5, with how many ratings are behind it.
          </div>
          {cups.map((g) => (
            <div key={g.title} style={{ marginTop: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{g.title}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {g.rows.map((c) => (
                  <div key={c.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ width: 72, fontSize: 12, flexShrink: 0 }}>{c.label}</span>
                    <div style={{ flex: 1, height: 12, background: C.field, borderRadius: 6, overflow: "hidden" }}>
                      <div style={{ width: (c.rating / 5) * 100 + "%", height: "100%", background: C.rust, borderRadius: 6 }} />
                    </div>
                    <span style={{ fontFamily: MONO, fontSize: 12, width: 62, textAlign: "right", whiteSpace: "nowrap" }}>
                      {c.rating.toFixed(1)} <span style={{ color: C.muted }}>×{c.n}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* insights */}
      {insights.length > 0 ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 10 }}>What the log tells you</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {insights.map((i) => (
              <div key={i.k} style={{ paddingLeft: 12, borderLeft: `2px solid ${C.rust}` }}>
                <div
                  style={{
                    fontFamily: MONO,
                    fontSize: 10,
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    color: C.rust,
                    fontWeight: 700,
                  }}
                >
                  {i.k}
                </div>
                <div style={{ fontSize: 14, lineHeight: 1.45, marginTop: 3 }}>{i.v}</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
