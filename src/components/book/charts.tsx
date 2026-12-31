import { useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { fmtSigned } from "../../lib/calc";
import { C, PHASE } from "../../lib/constants";
import { heatAt } from "../../lib/curves";
import type { Pt } from "../../lib/curves";

/** The charts the passport is made of. Each draws itself on when its page is turned to. */

export function Head({ h, children }: { h: string; children?: ReactNode }) {
  return (
    <>
      <h2 className="bkH">{h}</h2>
      {children ? <div className="bkSub">{children}</div> : null}
    </>
  );
}

export function Part({ h, sub, right, children }: { h: string; sub?: ReactNode; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="bkPart">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <h3>{h}</h3>
        {right}
      </div>
      {sub ? <div className="bkSub">{sub}</div> : null}
      {children}
    </section>
  );
}

export function Pick<T extends string>({ of, at, on, label }: { of: readonly (readonly [T, string])[]; at: T; on: (k: T) => void; label: string }) {
  return (
    <div className="bkPick" role="group" aria-label={label}>
      {of.map(([k, name]) => (
        <button key={k} aria-pressed={k === at} onClick={() => on(k)}>
          {name}
        </button>
      ))}
    </div>
  );
}

export interface BarOf {
  key: string | number;
  label: string;
  v: number;
  show: string;
}

export function Bars({ bars, c, at, on, h = 150 }: { bars: BarOf[]; c: string; at?: string | number; on?: (k: string | number) => void; h?: number }) {
  const max = Math.max(...bars.map((b) => b.v), 0.0001);
  return (
    <div className="bkBars" style={{ height: h }}>
      {bars.map((b, i) => (
        <button key={b.key} disabled={!on} aria-pressed={on ? at === b.key : undefined} aria-label={`${b.label}, ${b.show || "none"}`} onClick={() => on?.(b.key)}>
          <b>{b.v ? b.show : ""}</b>
          <i className="grow" style={{ height: `${b.v ? Math.max(4, (b.v / max) * 74) : 1.5}%`, background: b.v ? c : C.hair, opacity: on && at !== b.key && b.v ? 0.55 : 1, animationDelay: `${i * 60}ms` }} />
          <span>{b.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Name, bar, number. */
export function Rank({ rows }: { rows: { key: string; name: ReactNode; v: number; show: string; c: string; on?: () => void; open?: boolean }[] }) {
  const max = Math.max(...rows.map((r) => r.v), 0.0001);
  return (
    <div style={{ marginTop: 8 }}>
      {rows.map((r, i) => (
        <button key={r.key} className="bkRank" disabled={!r.on} aria-expanded={r.on ? !!r.open : undefined} onClick={r.on}>
          <span className="n">{r.name}</span>
          <span className="t">
            <i className="wide" style={{ width: `${(r.v / max) * 100}%`, background: r.c, animationDelay: `${i * 50}ms` }} />
          </span>
          <b>{r.show}</b>
        </button>
      ))}
    </div>
  );
}

export function Split({ parts }: { parts: { key: string; name: string; v: number; show: string; c: string; dark?: boolean }[] }) {
  return (
    <>
      <div className="bkSplit">
        {parts.map((p) => (
          <i key={p.key} className="wide" style={{ flexGrow: p.v, background: p.c, color: p.dark ? C.cream : C.ink }}>
            {p.show}
          </i>
        ))}
      </div>
      <div className="bkKey">
        {parts.map((p) => (
          <span key={p.key}>
            <i style={{ background: p.c }} />
            {p.name}
          </span>
        ))}
      </div>
    </>
  );
}

// ---- roast curves ----

/** Checked against each other on this paper for color-blind readers. Order is fixed. */
export const INKS = ["#B4532A", "#1F62A8", "#6F7D1E", "#8A4F9E"];

export interface Trace {
  id: string;
  name: string;
  c: string;
  pts: Pt[];
  fc?: number | null;
  band?: { lo: Pt[]; hi: Pt[] };
  w?: number;
  op?: number;
}

const W = 328;
const L = 38;
const R = 6;
const T = 8;
const B = 24;
const step = (span: number) => [60, 120, 180, 300, 600].find((s) => span / s <= 6) || 900;

/** Heat over time. Drag along it to read every line at that moment. */
export function CurvePlot({
  traces,
  unit,
  phases,
  shades,
  atFc,
  h = 224,
  quiet,
}: {
  traces: Trace[];
  unit: string;
  /** Typical ends of drying, browning and development. */
  phases?: { key: string; from: number; to: number }[];
  /** Bean color along the bottom, each from when it's usually first seen. */
  shades?: { from: number; c: string }[];
  atFc?: boolean;
  h?: number;
  /** Too many lines to name: read back the range instead. */
  quiet?: boolean;
}) {
  const [t, setT] = useState<number | null>(null);
  const box = useRef<SVGSVGElement>(null);
  const clip = useId().replace(/:/g, "");
  const g = useMemo(() => {
    const pts = traces.flatMap((x) => [...x.pts, ...(x.band ? [...x.band.lo, ...x.band.hi] : [])]);
    const t0 = Math.min(...pts.map((p) => p.t));
    const t1 = Math.max(...pts.map((p) => p.t));
    const ws = pts.map((p) => p.w);
    const pad = Math.max(15, (Math.max(...ws) - Math.min(...ws)) * 0.08);
    const lo = Math.max(0, Math.floor((Math.min(...ws) - pad) / 10) * 10);
    const hi = Math.ceil((Math.max(...ws) + pad) / 10) * 10;
    const X = (n: number) => L + ((n - t0) / (t1 - t0 || 1)) * (W - L - R);
    const Y = (n: number) => T + (1 - (n - lo) / (hi - lo || 1)) * (h - T - B);
    const s = step(t1 - t0);
    const xs: number[] = [];
    for (let n = Math.ceil(t0 / s) * s; n <= t1; n += s) xs.push(n);
    return { t0, t1, X, Y, xs, ys: [lo, Math.round((lo + hi) / 20) * 10, hi] };
  }, [traces, h]);
  if (!traces.length) return null;

  const d = (p: Pt[]) => p.map((q, i) => (i ? "L" : "M") + g.X(q.t).toFixed(1) + " " + g.Y(q.w).toFixed(1)).join("");
  const read = (e: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * W;
    setT(Math.max(g.t0, Math.min(g.t1, g.t0 + ((x - L) / (W - L - R)) * (g.t1 - g.t0))));
  };
  const now = t == null ? [] : traces.flatMap((x) => {
    const w = heatAt(x.pts, t);
    return w == null ? [] : [{ x, w }];
  });

  return (
    <div data-own>
      <div className="bkRead" aria-live="polite">
        {t == null ? (
          <span style={{ color: C.muted }}>Drag along the chart to read it</span>
        ) : (
          <>
            <b>{fmtSigned(Math.round(t))}</b>
            {quiet ? (
              <span>{now.length ? `${now.length} roasts, ${Math.round(Math.min(...now.map((n) => n.w)))} to ${Math.round(Math.max(...now.map((n) => n.w)))}${unit}` : "nothing logged"}</span>
            ) : (
              now.map(({ x, w }) => (
                <span key={x.id}>
                  <i style={{ background: x.c }} />
                  {Math.round(w)}
                  {unit}
                </span>
              ))
            )}
          </>
        )}
      </div>
      <svg
        ref={box}
        viewBox={`0 0 ${W} ${h}`}
        style={{ width: "100%", display: "block", touchAction: "pan-y", cursor: "crosshair" }}
        role="img"
        aria-label={`Heat in ${unit} over time, ${traces.length} ${traces.length === 1 ? "line" : "lines"}${quiet ? "" : ": " + traces.map((x) => x.name).join(", ")}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          read(e);
        }}
        onPointerMove={(e) => (e.buttons || e.pointerType === "mouse") && read(e)}
      >
        <clipPath id={clip}>
          <rect className="reveal" x={L} y={0} width={W - L} height={h - B + 1} />
        </clipPath>
        {phases?.map((p) => (
          <rect key={p.key} x={g.X(p.from)} y={T} width={Math.max(0, g.X(p.to) - g.X(p.from))} height={h - T - B} fill={PHASE[p.key]} opacity={0.2} />
        ))}
        {g.ys.map((y) => (
          <g key={y}>
            <line x1={L} x2={W - R} y1={g.Y(y)} y2={g.Y(y)} stroke={C.hair} strokeWidth={0.7} />
            <text x={L - 5} y={g.Y(y) + 4} textAnchor="end" className="tick">
              {y}
            </text>
          </g>
        ))}
        {g.xs.map((x) => (
          <text key={x} x={g.X(x)} y={h - 5} textAnchor={g.X(x) > W - 20 ? "end" : "middle"} className="tick">
            {fmtSigned(x)}
          </text>
        ))}
        <line x1={g.X(0)} x2={g.X(0)} y1={T} y2={h - B} stroke={atFc ? INKS[0] : C.faint} strokeDasharray={atFc ? undefined : "3 3"} />
        {shades?.map((s, i) => {
          const a = g.X(Math.max(g.t0, s.from));
          return <rect key={i} x={a} y={h - B - 7} width={Math.max(0, g.X(shades[i + 1]?.from ?? g.t1) - a)} height={7} fill={s.c} />;
        })}
        <g clipPath={`url(#${clip})`}>
          {traces.map((x) => (x.band ? <path key={x.id} d={d(x.band.hi) + d([...x.band.lo].reverse()).replace("M", "L") + "Z"} fill={x.c} opacity={0.16} /> : null))}
          {traces.map((x) => (
            <path key={x.id} d={d(x.pts)} fill="none" stroke={x.c} strokeWidth={x.w ?? 2.4} opacity={x.op ?? 1} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {atFc
            ? null
            : traces.map((x) => {
                const w = x.fc == null ? null : heatAt(x.pts, x.fc);
                return w == null ? null : <circle key={x.id} cx={g.X(x.fc!)} cy={g.Y(w)} r={quiet ? 2.4 : 5} fill={x.c} stroke={C.paperLight} strokeWidth={quiet ? 0 : 2} opacity={x.op ?? 1} />;
              })}
        </g>
        {t == null ? null : (
          <g pointerEvents="none">
            <line x1={g.X(t)} x2={g.X(t)} y1={T} y2={h - B} stroke={C.ink} strokeWidth={1.2} />
            {quiet ? null : now.map(({ x, w }) => <circle key={x.id} cx={g.X(t)} cy={g.Y(w)} r={4.5} fill={x.c} stroke={C.paperLight} strokeWidth={2} />)}
          </g>
        )}
      </svg>
    </div>
  );
}

/** One number across the journal: each roast a dot, the last five as a line. */
export function TrailPlot({ v, run, at, on, c, label, h = 92 }: { v: number[]; run: number[]; at: number; on: (i: number) => void; c: string; label: string; h?: number }) {
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const X = (i: number) => 8 + (i / Math.max(1, v.length - 1)) * (W - 16);
  const Y = (n: number) => 9 + (1 - (n - lo) / (hi - lo || 1)) * (h - 18);
  const touch = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * W;
    on(Math.max(0, Math.min(v.length - 1, Math.round(((x - 8) / (W - 16)) * (v.length - 1)))));
  };
  return (
    <svg
      data-own
      viewBox={`0 0 ${W} ${h}`}
      style={{ width: "100%", display: "block", touchAction: "pan-y", cursor: "crosshair" }}
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        touch(e);
      }}
      onPointerMove={(e) => e.buttons && touch(e)}
    >
      <line x1={X(at)} x2={X(at)} y1={0} y2={h} stroke={C.hair} />
      {v.map((n, i) => (
        <circle key={i} cx={X(i)} cy={Y(n)} r={i === at ? 6 : 3} fill={i === at ? c : C.faint} opacity={i === at ? 1 : 0.6} />
      ))}
      <path className="draw" pathLength={100} d={run.map((n, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(n).toFixed(1)).join("")} fill="none" stroke={c} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
