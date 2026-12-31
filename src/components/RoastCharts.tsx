import { dirArrow, fmt, fmtSigned, type CurveChartGeom, type DevWindow, type PhaseSeg, type Reading } from "../lib/calc";
import { C, MONO, PHASE } from "../lib/constants";
import { S } from "./ui";

/**
 * The detailed watts curve: milestones tagged on the line, the bean-colour
 * strip, the phase tint behind the curve, and the heat dial's own staircase
 * underneath. This is the one chart in the app with real analytical weight —
 * everywhere else summarises a roast in a sentence or a number, this is
 * where you can actually see the shape of what the dial did.
 *
 * Takes a `CurveChartGeom` rather than a roast — `curveChartGeom()` in
 * calc.ts is the one place that geometry gets computed, so the roast detail
 * screen and the finish-roast screen draw off the exact same math instead of
 * two copies that could quietly drift apart.
 */
export function CurveChart({
  geom,
  axisLabel = "watts",
  dialMax,
}: {
  geom: CurveChartGeom;
  axisLabel?: string;
  dialMax: number;
}) {
  if (!geom.curvePath) {
    return <div style={{ fontSize: 13, color: C.muted }}>Not enough milestones logged to draw a curve.</div>;
  }
  return (
    <>
      <div style={{ display: "flex", gap: 6 }}>
        <div style={{ width: 28, position: "relative", flexShrink: 0 }}>
          {geom.yTicks.map((yt, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                right: 0,
                top: yt.topPct + "%",
                transform: "translateY(-50%)",
                fontFamily: MONO,
                fontSize: 9,
                color: C.faint,
              }}
            >
              {yt.label}
            </div>
          ))}
        </div>
        <div
          style={{
            flex: 1,
            position: "relative",
            height: 188,
            border: `1px solid ${C.hair}`,
            backgroundColor: C.paperLight,
            backgroundImage:
              "repeating-linear-gradient(0deg, rgba(183,175,159,0.55) 0px, rgba(183,175,159,0.55) 0.5px, transparent 0.5px, transparent 15px)," +
              "repeating-linear-gradient(90deg, rgba(183,175,159,0.55) 0px, rgba(183,175,159,0.55) 0.5px, transparent 0.5px, transparent 15px)",
          }}
        >
          {geom.phaseRects.map((pr, i) => (
            <div
              key={i}
              style={{ position: "absolute", top: 0, bottom: 0, left: pr.left + "%", width: pr.w + "%", background: pr.fill }}
            />
          ))}
          {/* the reveal lives on a wrapper so the stroke itself is untouched */}
          <div className="cjReveal" style={{ position: "absolute", inset: 0 }}>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}
            >
              {geom.comparePath ? (
                <path
                  d={geom.comparePath}
                  style={{
                    fill: "none",
                    stroke: C.compare,
                    strokeWidth: 2,
                    strokeDasharray: "5 4",
                    strokeLinejoin: "round",
                    vectorEffect: "non-scaling-stroke",
                  }}
                />
              ) : null}
              <path
                d={geom.curvePath}
                style={{
                  fill: "none",
                  stroke: "#C0472B",
                  strokeWidth: 2.5,
                  strokeLinejoin: "round",
                  strokeLinecap: "round",
                  vectorEffect: "non-scaling-stroke",
                }}
              />
            </svg>
          </div>
          {geom.curveDots.map((d, i) => {
            // each dot lands as the drawing line reaches it
            const at = (Number(d.x) / 100) * 1100;
            return (
              <span key={i}>
                <span style={{ position: "absolute", left: d.x + "%", top: d.y + "%", transform: "translate(-50%,-50%)" }}>
                  <span
                    className="cjDot"
                    style={{
                      display: "block",
                      width: d.mark ? 6 : 10,
                      height: d.mark ? 6 : 10,
                      borderRadius: "50%",
                      background: d.mark ? "#C0472B" : C.paperLight,
                      border: d.mark ? "none" : "2px solid #C0472B",
                      animationDelay: `${at}ms`,
                    }}
                  />
                </span>
                <span style={{ position: "absolute", left: d.x + "%", top: d.y + "%", transform: `translate(-50%,${d.tagShift})` }}>
                  <span
                    className="cjIn"
                    style={{ display: "block", fontFamily: MONO, fontSize: 8, fontWeight: 700, color: C.rust, animationDelay: `${at + 60}ms` }}
                  >
                    {d.tag}
                  </span>
                </span>
              </span>
            );
          })}
        </div>
      </div>
      <div style={{ position: "relative", height: 14, marginLeft: 34, marginTop: 4 }}>
        {geom.curveDots.map((d, i) =>
          d.tl ? (
            <div key={i} style={{ position: "absolute", left: d.x + "%", transform: "translateX(-50%)", fontFamily: MONO, fontSize: 9, color: C.faint }}>
              {d.tl}
            </div>
          ) : null,
        )}
      </div>
      {geom.dialPath ? (
        <div style={{ marginLeft: 34, marginTop: 8 }}>
          <div style={{ position: "relative", height: 28, border: `1px solid ${C.hair}`, borderRadius: 4, backgroundColor: C.paperLight }}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
              <path
                d={geom.dialPath}
                style={{ fill: "none", stroke: C.olive, strokeWidth: 2.5, strokeLinejoin: "round", vectorEffect: "non-scaling-stroke" }}
              />
            </svg>
            <span style={{ position: "absolute", left: 4, top: 2, fontFamily: MONO, fontSize: 8, color: C.faint }}>{dialMax}</span>
            <span style={{ position: "absolute", left: 4, bottom: 2, fontFamily: MONO, fontSize: 8, color: C.faint }}>1</span>
          </div>
          <div style={{ ...S.mono9, marginTop: 4 }}>heat dial, the shape of it</div>
        </div>
      ) : null}
      {geom.shadeSegs.length > 0 ? (
        <div style={{ marginLeft: 34, marginTop: 8 }}>
          <div style={{ display: "flex", height: 14, borderRadius: 4, overflow: "hidden", border: `1px solid ${C.hair}` }}>
            {geom.shadeSegs.map((s, i) => (
              <div key={i} style={{ width: s.w + "%", background: s.c }} />
            ))}
          </div>
          <div style={{ ...S.mono9, marginTop: 4 }}>bean color, as you saw it</div>
        </div>
      ) : null}
      <div style={{ ...S.mono9, marginTop: 6 }}>{axisLabel + " · time →"}</div>
    </>
  );
}

/**
 * Drying / Maillard / Development as a segmented bar, plus every free-
 * standing heat mark as a pill — "how the heat moved" underneath "how long
 * each stage took". Pulls `dw` (the development window) only to say how
 * many of the marks fell inside it; pass it through from `devWindow(r)`.
 */
export function PhaseBreakdown({
  phases,
  total,
  marks,
  dw,
  unit,
}: {
  phases: PhaseSeg[];
  total: number;
  marks: Reading[];
  /** The development window, if there is one — `devWindow(r)`. Only used to
   * say how many of the marks landed inside it. */
  dw?: DevWindow | null;
  unit?: string;
}) {
  if (!phases.length) return null;
  return (
    <>
      <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", height: 30 }}>
        {phases.map((p, i) => (
          <div
            key={p.key}
            className="cjSeg"
            style={{
              animationDelay: `${i * 90}ms`,
              width: ((p.d / total) * 100).toFixed(1) + "%",
              background: PHASE[p.key],
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#3A2F1A",
              fontSize: 11,
              fontWeight: 700,
              fontFamily: MONO,
            }}
          >
            {Math.round((p.d / total) * 100) + "%"}
          </div>
        ))}
      </div>
      <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 2 }}>
        {phases.map((p) => (
          <div key={p.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3px 0", fontSize: 13 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: PHASE[p.key] }} />
              {p.label}
            </span>
            <span style={{ fontFamily: MONO }}>{fmt(p.d)}</span>
          </div>
        ))}
      </div>
      {marks.length ? (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.hair}` }}>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 7 }}>
            {marks.length} heat {marks.length === 1 ? "mark" : "marks"} through the roast
            {dw ? ", " + marks.filter((m) => m.t >= dw.start && m.t <= dw.end).length + " of them in development" : ""}.
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {marks.map((m, i) => (
              <span
                key={i}
                style={{
                  fontFamily: MONO,
                  fontSize: 10.5,
                  padding: "4px 8px",
                  borderRadius: 999,
                  border: `1px solid ${C.hair}`,
                  background: C.field,
                  color: C.ink,
                  whiteSpace: "nowrap",
                }}
              >
                <span style={{ color: m.dir ? C.rust : C.muted }}>{dirArrow(m.dir) || "·"}</span> {fmtSigned(m.t)}{" "}
                <span style={{ color: C.muted }}>{[m.dial != null ? "d" + m.dial : null, m.watts + (unit || "W")].filter(Boolean).join(" ")}</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
