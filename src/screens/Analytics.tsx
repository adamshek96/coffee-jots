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
  fmt,
  fmtSigned,
  lossPct,
  stackedCurves,
} from "../lib/calc";
import { C, FAMILIES, LEVELS, MONO, PHASE, ROAST_TAGS, SHADES } from "../lib/constants";
import { useStore } from "../store";
import type { Roast } from "../types";

/** How a curve is drawn depends on how the cup turned out. */
const BANDS = [
  { c: C.rust, w: 2.2, op: 1, label: "4★ and up" },
  { c: C.olive, w: 1.6, op: 0.8, label: "Rated lower" },
  { c: C.faint, w: 1.2, op: 0.5, label: "Not rated" },
] as const;

/** Band colours line up with the rating bands above: rust, olive, faint. */
const BAND_C = [C.rust, C.olive, C.faint] as const;

/** Bean-vs-bean colours match RoastDetail's "this"/"other" compare — rust,
 * compare-blue — so the same colour always means the same thing across the app. */
const COMPARE_C = [C.rust, C.compare] as const;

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
  const [cmpA, setCmpA] = useState<string | null>(null);
  const [cmpB, setCmpB] = useState<string | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);

  const Rf = beanFilter ? R.filter((r) => r.beanName === beanFilter) : R;
  const stack = stackedCurves(Rf, alignFc);
  const bands = curveBands(Rf, alignFc);
  const annos = curveAnnotations(Rf, alignFc);

  // bean vs. bean — needs at least 3 roasts of each side to call anything
  // "typical", same floor the single-bean band uses.
  const byBeanRoasts: Record<string, Roast[]> = {};
  R.forEach((r) => (byBeanRoasts[r.beanName] ||= []).push(r));
  const eligibleBeans = Object.entries(byBeanRoasts)
    .filter(([, rs]) => rs.length >= 3)
    .map(([name, rs]) => ({ name, n: rs.length }))
    .sort((a, b) => b.n - a.n);
  const effA = cmpA && eligibleBeans.some((b) => b.name === cmpA) ? cmpA : eligibleBeans[0]?.name ?? null;
  const effB =
    cmpB && eligibleBeans.some((b) => b.name === cmpB) && cmpB !== effA
      ? cmpB
      : eligibleBeans.find((b) => b.name !== effA)?.name ?? null;
  const compareGeom =
    effA && effB ? compareBeanBands(effA, byBeanRoasts[effA], effB, byBeanRoasts[effB], alignFc) : null;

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

          {/* bean filter — isolate one bean, or see them all */}
          {mode !== "compare" && Object.keys(byBean).length > 1 ? (
            <div className="noScrollbar" style={{ display: "flex", gap: 6, marginTop: 10, overflowX: "auto", paddingBottom: 2 }}>
              {[{ name: null as string | null, n: R.length }, ...Object.values(byBean).sort((a, b) => b.n - a.n)].map((b) => {
                const on = beanFilter === b.name;
                return (
                  <button
                    key={b.name || "all"}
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
                    {b.name ? b.name : "All beans"} <span style={{ opacity: 0.6 }}>×{b.n}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* two bean pickers — this bean's typical shape against that one's */}
          {mode === "compare" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
              {([
                { label: "A", c: C.rust, eff: effA, set: setCmpA },
                { label: "B", c: C.compare, eff: effB, set: setCmpB },
              ] as const).map((row) => (
                <div key={row.label} className="noScrollbar" style={{ display: "flex", alignItems: "center", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
                  <span
                    style={{
                      flexShrink: 0,
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      background: row.c,
                      color: C.cream,
                      fontFamily: MONO,
                      fontSize: 10,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {row.label}
                  </span>
                  {eligibleBeans.map((b) => {
                    const on = row.eff === b.name;
                    return (
                      <button
                        key={b.name}
                        onClick={() => row.set(b.name)}
                        style={{
                          flexShrink: 0,
                          padding: "5px 10px",
                          borderRadius: 999,
                          border: `1px solid ${on ? row.c : C.hair}`,
                          background: on ? row.c : C.field,
                          color: on ? C.cream : C.ink,
                          fontSize: 11.5,
                          cursor: "pointer",
                          fontFamily: "inherit",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {b.name} <span style={{ opacity: 0.65 }}>×{b.n}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
              {eligibleBeans.length < 2 ? (
                <div style={{ fontSize: 11.5, color: C.muted }}>Needs two beans with 3+ roasts each to compare.</div>
              ) : null}
            </div>
          ) : null}

          <div style={{ fontSize: 12, color: C.muted, margin: "10px 0 12px", lineHeight: 1.5 }}>
            {mode === "compare" ? (
              <>Each bean's own typical shape, on one shared axis — rust is A, blue is B.</>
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
                  ? ([compareGeom.a, compareGeom.b].filter(Boolean) as NonNullable<typeof compareGeom.a>[]).map((s) => (
                      <g key={s.which}>
                        <path d={s.ribbonPath} style={{ fill: COMPARE_C[s.which], fillOpacity: 0.15, stroke: "none" }} />
                        <path
                          d={s.medPath}
                          style={{
                            fill: "none",
                            stroke: COMPARE_C[s.which],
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
                ? ([compareGeom.a, compareGeom.b].filter(Boolean) as NonNullable<typeof compareGeom.a>[]).map((s) =>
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
                          background: COMPARE_C[s.which],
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
              {([compareGeom.a, compareGeom.b].filter(Boolean) as NonNullable<typeof compareGeom.a>[]).map((s) => (
                <span key={s.which} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: C.ink }}>
                  <span style={{ width: 14, height: 0, borderTop: `2.5px solid ${COMPARE_C[s.which]}` }} />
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
              ? (compareGeom.a?.n ?? 0) + " for A · " + (compareGeom.b?.n ?? 0) + " for B · in " + compareGeom.unit
              : mode === "band" && bands
                ? bands.fallback
                  ? bands.series[0].n + " roasts in " + bands.unit
                  : bands.goodN + " rated 4★+ · " + bands.restN + " lower · in " + bands.unit
                : stack!.curves.length + " roasts in " + stack!.unit}
            {"skipped" in axis && axis.skipped ? " · " + axis.skipped + " left out (different unit, or too little logged)" : ""}
          </div>
        </div>
      ) : null}

      {/* what you saw & heard, typically — its own card rather than crammed
          under the curve, where the sound labels had nowhere to go and
          started overlapping each other */}
      {annos && (annos.sounds.length || annos.shades.length > 1) ? (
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
            <span style={S.sectionLabel}>What you saw &amp; heard, typically</span>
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
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 12, lineHeight: 1.5 }}>
            Every stretch where the dial sat still for 45s or more — the only windows where a watts change is the
            machine, not your hand.
          </div>
          {([
            { label: "Before first crack", list: beforeFc, sum: sumBefore },
            { label: "During development", list: inDev, sum: sumDev },
          ] as const).map(({ label, list, sum }) =>
            sum.n ? (
              <div key={label} style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
                  <span style={{ fontFamily: MONO, fontSize: 11, color: C.muted }}>
                    {sum.n} held stretch{sum.n === 1 ? "" : "es"} · median {sum.medianDelta >= 0 ? "+" : ""}
                    {sum.medianDelta}W
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  {list
                    .slice()
                    .sort((a, b) => a.batch - b.batch)
                    .map((s, i) => {
                      const w = (Math.abs(s.delta) / driftMax) * 50;
                      const fell = s.delta < -5;
                      const rose = s.delta > 5;
                      return (
                        <div key={i} style={{ display: "flex", alignItems: "center", gap: 6 }}>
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
                                background: fell ? C.rust : rose ? C.compare : C.hair,
                                left: s.delta < 0 ? `calc(50% - ${w}%)` : "50%",
                                width: w + "%",
                              }}
                            />
                          </div>
                          <span
                            style={{
                              width: 38,
                              flexShrink: 0,
                              fontFamily: MONO,
                              fontSize: 9.5,
                              textAlign: "right",
                              color: fell ? C.rust : rose ? C.compare : C.muted,
                            }}
                          >
                            {s.delta >= 0 ? "+" : ""}
                            {s.delta}W
                          </span>
                        </div>
                      );
                    })}
                </div>
                <div style={{ ...S.mono9, marginTop: 6 }}>
                  fell {sum.fell} · flat {sum.flat} · rose {sum.rose}
                </div>
              </div>
            ) : null,
          )}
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
