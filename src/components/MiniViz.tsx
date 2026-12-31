import { useState } from "react";
import { wheelGeom } from "../lib/calc";
import { C, FAMILIES, MONO } from "../lib/constants";
import type { Mini } from "../lib/insights";

/**
 * The chart at the foot of an insight card.
 *
 * Each variant is a miniature of something the Analytics screen already draws,
 * down to the same geometry — the palate radar comes straight out of
 * wheelGeom(), the curve out of curveBands() — so the deck previews that
 * screen instead of inventing a second visual language for the same numbers.
 *
 * Drawn at card size rather than glyph size: rings and spokes on the radar,
 * counts on the bars, a legend under the ribbons. There's room on a card for
 * the chart to be a chart.
 *
 * `live` drives the entrance motion. The deck remounts this on the card it has
 * flipped to, which replays the animation; the cards either side render the
 * same shape standing still, so only the one you're looking at moves.
 *
 * Parts are tappable: a bar, a band, a dot or a spoke names itself and its
 * number. Those taps stop propagating, since the card they sit on opens
 * Analytics — reading a value off the chart shouldn't navigate away from it.
 */
export function MiniViz({
  mini,
  live,
  h = 50,
  detail,
}: {
  mini: Mini;
  live: boolean;
  /**
   * Roughly how tall this will be drawn. It no longer *sets* the height —
   * every chart fills whatever window it's given, which is what stops a
   * radar rendering at 90px in the middle of a 170px box — it only decides
   * how much detail is worth drawing at that size.
   */
  h?: number;
  /**
   * Force the detailed treatment on or off. Height is only a proxy for "is
   * there room", and it's a poor one for the labelled roast strip, whose
   * extras are one row of tiny tags rather than the in-chart counts and
   * legends the taller variants carry.
   */
  detail?: boolean;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  // Every root claims the full width explicitly. Several of these size their
  // contents in percentages, and as a flex item with auto width that resolves
  // against nothing and collapses the whole chart to a sliver.
  const fill = { width: "100%", minWidth: 0, position: "relative" } as const;
  const detailed = detail ?? h >= 80;

  /** Select a part without opening the card underneath. */
  const pick = (e: { stopPropagation: () => void }, text: string) => {
    e.stopPropagation();
    setPicked((p) => (p === text ? null : text));
  };

  const readout = picked ? (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: -3,
        textAlign: "center",
        fontFamily: MONO,
        fontSize: 10,
        fontWeight: 700,
        color: C.cream,
        pointerEvents: "none",
        zIndex: 3,
      }}
    >
      <span style={{ background: C.ink, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>{picked}</span>
    </div>
  ) : null;

  if (mini.kind === "bars") {
    const max = Math.max(1, ...mini.bars.map((b) => b.n));
    const barColor = mini.c === "rust" ? C.rust : mini.c === "clay" ? C.clayBrew : C.olive;
    return (
      <div style={{ ...fill, display: "flex", alignItems: "flex-end", gap: 3, height: "100%" }}>
        {readout}
        {/* the floor the bars stand on */}
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 11, height: 1, background: C.hair, opacity: 0.7 }} />
        {mini.bars.map((b, i) => {
          const dim = picked != null && !picked.startsWith(b.label);
          return (
            <button
              key={b.label + i}
              onClick={(e) => pick(e, `${b.label} · ${Math.round(b.n)} ${mini.unit}`)}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                height: "100%",
                justifyContent: "flex-end",
                gap: 2,
                border: "none",
                background: "none",
                padding: 0,
                cursor: "pointer",
                minWidth: 0,
              }}
            >
              {detailed ? (
                <span
                  style={{
                    fontFamily: MONO,
                    fontSize: 8.5,
                    fontWeight: 700,
                    color: b.n ? C.ink : "transparent",
                    lineHeight: 1,
                    opacity: dim ? 0.35 : 1,
                  }}
                >
                  {b.n ? Math.round(b.n) : "0"}
                </span>
              ) : null}
              <div
                className={live ? "cjBar" : undefined}
                style={{
                  width: "100%",
                  height: (10 + (b.n / max) * (detailed ? 78 : 90)).toFixed(1) + "%",
                  borderRadius: "3px 3px 1px 1px",
                  background: barColor,
                  opacity: b.n ? (dim ? 0.35 : 1) : 0.22,
                  transition: "opacity 160ms",
                  animationDelay: `${i * 55}ms`,
                }}
              />
              <span style={{ fontSize: 7.5, letterSpacing: "0.04em", color: C.faint, lineHeight: 1 }}>{b.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (mini.kind === "segs") {
    // The ribbon grows into the window it's given rather than sitting at a
    // fixed 30px in the middle of it, but only so far: past this it stops
    // reading as a proportion bar and starts reading as a block of colour.
    const ribbonH = detailed ? Math.min(118, Math.max(30, h - 42)) : Math.max(16, Math.round(h * 0.3));
    // Only the bands with room for it carry their number inside.
    const legend = mini.segs.filter((s) => s.n > 0).slice(0, 4);
    return (
      <div style={{ ...fill, height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", gap: 9 }}>
        {readout}
        <div style={{ display: "flex", height: ribbonH, flexShrink: 0, borderRadius: 7, overflow: "hidden" }}>
          {mini.segs.map((s, i) => (
            <button
              key={s.label + i}
              onClick={(e) => pick(e, `${s.label} · ${s.n}`)}
              className={live ? "cjSeg" : undefined}
              style={{
                width: (s.v * 100).toFixed(2) + "%",
                background: s.c,
                border: "none",
                padding: 0,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: MONO,
                fontSize: 9.5,
                fontWeight: 700,
                color: s.light ? C.ink : C.cream,
                opacity: picked && !picked.startsWith(s.label) ? 0.4 : 1,
                transition: "opacity 160ms",
                animationDelay: `${i * 90}ms`,
                overflow: "hidden",
              }}
            >
              {detailed && s.v >= 0.13 ? s.n : ""}
            </button>
          ))}
        </div>
        {detailed ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "3px 10px" }}>
            {legend.map((s) => (
              <span
                key={s.label}
                style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 8.5, color: C.muted, minWidth: 0 }}
              >
                <span style={{ width: 7, height: 7, borderRadius: 2, background: s.c, flexShrink: 0 }} />
                <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.label}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  if (mini.kind === "dots") {
    const span = mini.hi - mini.lo || 1;
    const x = (i: number) => (mini.dots.length > 1 ? (i / (mini.dots.length - 1)) * 100 : 50);
    const y = (v: number) => 86 - ((v - mini.lo) / span) * 72;
    return (
      <div style={{ ...fill, height: "100%" }}>
        {readout}
        {/* the run the dots trace, drawn behind them */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        >
          <line x1="0" y1="50" x2="100" y2="50" stroke={C.hair} strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <polyline
            className={live ? "cjDraw" : undefined}
            pathLength={100}
            points={mini.dots.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
            fill="none"
            stroke={C.olive}
            strokeWidth="1.5"
            strokeLinejoin="round"
            opacity={0.5}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {detailed ? (
          <>
            <span style={{ position: "absolute", right: 0, top: 4, fontFamily: MONO, fontSize: 8, color: C.faint }}>
              {mini.hi.toFixed(1)}
              {mini.unit}
            </span>
            <span style={{ position: "absolute", right: 0, bottom: 2, fontFamily: MONO, fontSize: 8, color: C.faint }}>
              {mini.lo.toFixed(1)}
              {mini.unit}
            </span>
          </>
        ) : null}
        {mini.dots.map((v, i) => (
          <button
            key={i}
            onClick={(e) => pick(e, `${v.toFixed(1)}${mini.unit}`)}
            className={live ? "cjDot" : undefined}
            style={{
              position: "absolute",
              left: `calc(${x(i).toFixed(2)}% - 7px)`,
              top: `calc(${y(v).toFixed(2)}% - 7px)`,
              width: 14,
              height: 14,
              borderRadius: "50%",
              border: "none",
              padding: 0,
              cursor: "pointer",
              // the hit area is the button; the dot itself stays small
              background: "none",
              animationDelay: `${i * 40}ms`,
            }}
          >
            <span
              style={{
                display: "block",
                width: 6,
                height: 6,
                margin: "4px auto",
                borderRadius: "50%",
                background: i === mini.dots.length - 1 ? C.rust : C.olive,
              }}
            />
          </button>
        ))}
      </div>
    );
  }

  if (mini.kind === "spark") {
    return (
      <div style={{ ...fill, height: "100%" }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ display: "block", width: "100%", height: "100%" }}>
          {/* The colour the beans actually went through, behind everything
              else — the same bands the full detail chart lays down, so a
              glance here and the real thing read as one drawing. */}
          {(mini.shades || []).map((s, i) => (
            <rect
              key={i}
              x={s.left}
              y="0"
              width={s.w}
              height="100"
              fill={s.c}
              // Light enough that the curve and the first-crack mark still
              // read over the dark end of the progression — the bands are the
              // ground here, not the subject.
              opacity={0.28}
              className={live ? "cjIn" : undefined}
              style={live ? { animationDelay: `${i * 70}ms` } : undefined}
            />
          ))}
          {/* a couple of guide lines so the curve has something to sit against */}
          {[25, 50, 75].map((gy) => (
            <line
              key={gy}
              x1="0"
              y1={gy}
              x2="100"
              y2={gy}
              stroke={C.hair}
              strokeWidth="1"
              opacity={0.45}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {mini.fcX ? (
            <line
              x1={mini.fcX}
              y1="2"
              x2={mini.fcX}
              y2="98"
              stroke={C.muted}
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity={0.75}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          <path
            className={live ? "cjDraw" : undefined}
            d={mini.path}
            pathLength={100}
            fill="none"
            stroke={C.rust}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Milestones, placed as HTML rather than drawn into the chart. The
            svg above is stretched to fit (preserveAspectRatio="none"), which
            would squash a circle into an ellipse and a label along with it;
            percentage positions land on exactly the same spot without
            inheriting the distortion. */}
        {(mini.marks || []).map((m, i) => (
          <span key={m.k + i}>
            <span
              style={{
                position: "absolute",
                left: `${m.x}%`,
                top: `${m.y}%`,
                width: 5,
                height: 5,
                marginLeft: -2.5,
                marginTop: -2.5,
                borderRadius: "50%",
                background: m.k === "FC" ? C.rust : C.card,
                border: `1.5px solid ${m.k === "FC" ? C.card : C.rust}`,
                boxSizing: "border-box",
              }}
            />
            {detailed && m.tag ? (
              <span
                style={{
                  position: "absolute",
                  left: `${m.x}%`,
                  top: 1,
                  marginLeft: 2,
                  fontFamily: MONO,
                  fontSize: 7.5,
                  fontWeight: 700,
                  color: m.k === "FC" ? C.ink : C.muted,
                  whiteSpace: "nowrap",
                }}
              >
                {m.k}
              </span>
            ) : null}
          </span>
        ))}

        {/* A spark of many roasts has no milestones of its own, so it still
            gets the one dashed line it always had. */}
        {detailed && mini.fcX && !(mini.marks || []).length ? (
          <span
            style={{
              position: "absolute",
              left: `calc(${mini.fcX}% + 3px)`,
              top: 1,
              fontFamily: MONO,
              fontSize: 8,
              fontWeight: 700,
              color: C.muted,
            }}
          >
            FC
          </span>
        ) : null}

        {/* What the vertical axis runs to, so the line is a measurement and
            not just a shape. */}
        {detailed && mini.peak ? (
          <span style={{ position: "absolute", left: 2, bottom: 1, fontFamily: MONO, fontSize: 7.5, color: C.faint }}>
            {mini.peak}
          </span>
        ) : null}
      </div>
    );
  }

  const w = wheelGeom(mini.flavors);
  return (
    <div style={{ ...fill, height: "100%", display: "flex", justifyContent: "center" }}>
      {readout}
      <svg
        className={live ? "cjScaleIn" : undefined}
        viewBox="0 0 200 200"
        // Square, but sized off the window rather than a fixed number, so
        // the web is as big as the card can afford.
        style={{ display: "block", height: "100%", width: "auto", aspectRatio: "1 / 1" }}
      >
        {/* the full web, not just an outline — every ring and every spoke */}
        {w.rings.map((r, i) => (
          <polygon
            key={i}
            points={r.pts}
            fill="none"
            stroke={C.hair}
            strokeWidth={i === w.rings.length - 1 ? 1.8 : 1}
            opacity={i === w.rings.length - 1 ? 0.9 : 0.45}
          />
        ))}
        {w.spokes.map((s, i) => (
          <line key={i} x1="100" y1="100" x2={s.x} y2={s.y} stroke={C.hair} strokeWidth={1} opacity={0.45} />
        ))}
        <polygon points={w.poly} fill={C.rust} fillOpacity={0.24} stroke={C.rust} strokeWidth={2.6} />
        {detailed
          ? w.tips.map((t, i) => (
              <text
                key={i}
                x={t.x}
                y={t.y}
                textAnchor="middle"
                fontSize={15}
                fontWeight={700}
                fontFamily={MONO}
                fill={t.c}
                opacity={t.op}
              >
                {t.t}
              </text>
            ))
          : null}
        {w.vertexDots.map((d, i) => (
          <circle
            key={"hit" + i}
            cx={d.x}
            cy={d.y}
            r={11}
            fill="transparent"
            style={{ cursor: "pointer" }}
            onClick={(e) => pick(e, `${FAMILIES[i].name} · ${(mini.flavors[FAMILIES[i].name] || 0).toFixed(1)}`)}
          />
        ))}
        {w.vertexDots.map((d, i) => (
          <circle key={"v" + i} cx={d.x} cy={d.y} r={d.r} fill={d.c} pointerEvents="none" />
        ))}
      </svg>
    </div>
  );
}
