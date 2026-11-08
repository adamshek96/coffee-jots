import { useState } from "react";
import { wheelGeom } from "../lib/calc";
import { C, FAMILIES, MONO } from "../lib/constants";
import type { Mini } from "../lib/insights";

/**
 * The chart at the foot of an insight card, shrunk to a glyph.
 *
 * Each variant is a miniature of something the Analytics screen already draws,
 * down to the same geometry — the palate radar comes straight out of
 * wheelGeom(), the curve out of curveBands() — so the deck previews that
 * screen instead of inventing a second visual language for the same numbers.
 *
 * `live` drives the entrance motion. The deck remounts this on the card it has
 * flipped to, which replays the animation; the cards either side render the
 * same shape standing still, so only the one you're looking at moves.
 *
 * Parts are tappable: a bar, a band, a dot or a spoke names itself and its
 * number. Those taps stop propagating, since the card they sit on opens
 * Analytics — reading a value off the chart shouldn't navigate away from it.
 */
export function MiniViz({ mini, live, h = 50 }: { mini: Mini; live: boolean; h?: number }) {
  const H = h;
  const [picked, setPicked] = useState<string | null>(null);
  // Every root claims the full width explicitly. Several of these size their
  // contents in percentages, and as a flex item with auto width that resolves
  // against nothing and collapses the whole chart to a sliver.
  const fill = { width: "100%", minWidth: 0, position: "relative" } as const;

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
        top: -2,
        textAlign: "center",
        fontFamily: MONO,
        fontSize: 10,
        fontWeight: 700,
        color: C.cream,
        pointerEvents: "none",
        zIndex: 2,
      }}
    >
      <span style={{ background: C.ink, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>{picked}</span>
    </div>
  ) : null;

  if (mini.kind === "bars") {
    const max = Math.max(1, ...mini.bars.map((b) => b.n));
    const barColor = mini.c === "rust" ? C.rust : mini.c === "clay" ? C.clayBrew : C.olive;
    return (
      <div style={{ ...fill, display: "flex", alignItems: "flex-end", gap: 3, height: H }}>
        {readout}
        {mini.bars.map((b, i) => (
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
              gap: 3,
              border: "none",
              background: "none",
              padding: 0,
              cursor: "pointer",
              minWidth: 0,
            }}
          >
            <div
              className={live ? "cjBar" : undefined}
              style={{
                width: "100%",
                height: (10 + (b.n / max) * 90).toFixed(1) + "%",
                borderRadius: "3px 3px 1px 1px",
                background: barColor,
                opacity: b.n ? (picked && !picked.startsWith(b.label) ? 0.35 : 1) : 0.22,
                transition: "opacity 160ms",
                animationDelay: `${i * 55}ms`,
              }}
            />
            <span style={{ fontSize: 7.5, letterSpacing: "0.04em", color: C.faint, lineHeight: 1 }}>{b.label}</span>
          </button>
        ))}
      </div>
    );
  }

  if (mini.kind === "segs") {
    return (
      <div style={{ ...fill, height: H, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        {readout}
        {/* thickens with the space it's given, so it doesn't float as a hairline
            in a card-sized art window */}
        <div style={{ display: "flex", height: Math.max(16, Math.round(H * 0.3)), borderRadius: 7, overflow: "hidden" }}>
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
                opacity: picked && !picked.startsWith(s.label) ? 0.4 : 1,
                transition: "opacity 160ms",
                animationDelay: `${i * 90}ms`,
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (mini.kind === "dots") {
    const span = mini.hi - mini.lo || 1;
    return (
      <div style={{ ...fill, height: H }}>
        {readout}
        <div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 1, background: C.hair, opacity: 0.6 }} />
        {mini.dots.map((v, i) => (
          <button
            key={i}
            onClick={(e) => pick(e, `${v.toFixed(1)}${mini.unit}`)}
            className={live ? "cjDot" : undefined}
            style={{
              position: "absolute",
              left: mini.dots.length > 1 ? `calc(${((i / (mini.dots.length - 1)) * 100).toFixed(2)}% - 7px)` : "calc(50% - 7px)",
              top: `calc(${(88 - ((v - mini.lo) / span) * 76).toFixed(2)}% - 7px)`,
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
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ ...fill, display: "block", height: H }}>
        {mini.fcX ? <rect x={Number(mini.fcX) - 0.3} y="4" width="0.6" height="92" fill={C.muted} opacity={0.45} /> : null}
        <path
          className={live ? "cjDraw" : undefined}
          d={mini.path}
          pathLength={100}
          fill="none"
          stroke={C.rust}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }

  const w = wheelGeom(mini.flavors);
  return (
    <div style={{ ...fill, height: H, display: "flex", justifyContent: "center" }}>
      {readout}
      <svg
        className={live ? "cjScaleIn" : undefined}
        viewBox="20 20 160 160"
        style={{ display: "block", height: H, width: H }}
      >
        {[w.rings[2], w.rings[4]].map((r, i) => (
          <polygon key={i} points={r.pts} fill="none" stroke={C.hair} strokeWidth={1.6} opacity={0.75} />
        ))}
        <polygon points={w.poly} fill={C.rust} fillOpacity={0.22} stroke={C.rust} strokeWidth={2.4} />
        {w.vertexDots.map((d, i) => (
          <circle
            key={i}
            cx={d.x}
            cy={d.y}
            r={9}
            fill="transparent"
            style={{ cursor: "pointer" }}
            onClick={(e) => pick(e, `${FAMILIES[i].name} · ${(mini.flavors[FAMILIES[i].name] || 0).toFixed(1)}`)}
          />
        ))}
        {w.vertexDots.map((d, i) => (
          <circle key={"v" + i} cx={d.x} cy={d.y} r={d.r * 0.9} fill={d.c} pointerEvents="none" />
        ))}
      </svg>
    </div>
  );
}
