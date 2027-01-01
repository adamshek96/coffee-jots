import { Avatar } from "../components/PlaceHead";
import { JotsMark } from "../components/JotsMark";
import { heatAt, lineOf } from "../lib/curves";
import { useStore } from "../store";
import type { Roast } from "../types";
import { callName, tag } from "../lib/progress";
import type { Plan } from "./plan";
import { put, useTry } from "./state";

export function Top() {
  const { st } = useStore();
  return (
    <div className="cTop">
      <JotsMark size={30} tile drop />
      <b>{st.settings.profile.roastery || "Jots"}</b>
      <Avatar />
    </div>
  );
}

const W = 358;

/** The last roast as one thick line, with the change drawn on it. No axes: it's a picture of an instruction. */
export function ChangeArt({ plan, h = 176 }: { plan: Plan; h?: number }) {
  const l = lineOf(plan.last);
  if (!l) return null;
  const pts = l.pts.filter((p) => p.t >= 0);
  const end = pts[pts.length - 1].t;
  const m = plan.mark;
  const extra = m.kind === "longer" ? Math.max(40, m.by) : 20;
  const ws = pts.map((p) => p.w);
  const lo = Math.min(...ws) - 55;
  const hi = Math.max(...ws) + 30;
  const X = (t: number) => 10 + (t / (end + extra)) * (W - 20);
  const Y = (w: number) => 22 + (1 - (w - lo) / (hi - lo)) * (h - 50);
  const d = (q: { t: number; w: number }[]) => q.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(1) + " " + Y(p.w).toFixed(1)).join("");
  const moved = m.kind === "lower" || m.kind === "higher";
  const early = moved ? [...pts.filter((p) => p.t < m.to), { t: m.to, w: heatAt(pts, m.to) || pts[0].w }] : [];
  const shift = moved ? (m.kind === "lower" ? -1 : 1) * Math.max(32, m.by) : 0;
  const lastW = pts[pts.length - 1].w;
  const dots = [
    { t: 0, name: "Beans in" },
    { t: plan.last.events?.yellowing?.t, name: "Yellow" },
    { t: l.fc, name: "First crack" },
  ].filter((x): x is { t: number; name: string } => x.t != null);
  return (
    <svg viewBox={`0 0 ${W} ${h}`} className="cArt" role="img" aria-label={`Heat through ${tag(plan.last)}, with the change marked: ${plan.doThis}`}>
      {moved ? <rect x={X(0) - 8} y={8} width={X(m.to) - X(0) + 8} height={h - 32} rx="10" fill="#B4532A" opacity="0.13" /> : null}
      {m.kind === "longer" ? <rect x={X(end - 4)} y={8} width={X(end + m.by) - X(end) + 8} height={h - 32} rx="8" fill="#B4532A" opacity="0.16" /> : null}
      <path d={d(pts)} fill="none" stroke="#241d16" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity={moved ? 0.9 : 1} />
      {moved ? <path className="cDraw" pathLength={1} d={d(early.map((p) => ({ t: p.t, w: p.w + shift })))} fill="none" stroke="#B4532A" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /> : null}
      {m.kind === "longer" ? <path className="cDraw" pathLength={1} d={`M${X(end)} ${Y(lastW)}H${X(end + m.by)}`} stroke="#B4532A" strokeWidth="7" strokeLinecap="round" /> : null}
      {m.kind === "shorter" ? <path className="cDraw" pathLength={1} d={`M${X(end - m.by)} ${Y(lastW) - 16}v32`} stroke="#B4532A" strokeWidth="6" strokeLinecap="round" /> : null}
      {dots.map((x, i) => (
        <g key={x.name}>
          <circle cx={X(x.t)} cy={Y(heatAt(pts, x.t) ?? pts[0].w)} r="6" fill="#efebe1" stroke="#241d16" strokeWidth="3" />
          <text x={i ? X(x.t) : 2} y={h - 5} textAnchor={i ? "middle" : "start"} className="cLab">{x.name}</text>
        </g>
      ))}
    </svg>
  );
}

/** What a roast is, for someone who has never logged one. */
export function FirstArt({ h = 190 }: { h?: number }) {
  const p = [[26, 66], [118, 112], [222, 52], [318, 82]];
  const names = [["Beans", "go in"], ["They turn", "yellow"], ["You hear", "a crack"], ["Heat", "off"]];
  return (
    <svg viewBox={`0 0 ${W} ${h}`} className="cArt" role="img" aria-label="A roast in four taps: beans go in, they turn yellow, you hear a crack, heat off">
      <path className="cDraw" pathLength={1} d="M26 66C60 66 70 112 118 112S170 52 222 52 280 82 318 82" fill="none" stroke="#241d16" strokeWidth="5" strokeLinecap="round" />
      {p.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="15" fill="#B4532A" />
          <text x={x} y={y + 5.5} textAnchor="middle" fill="#fff8ee" style={{ font: "700 16px 'Space Grotesk'" }}>{i + 1}</text>
          {names[i].map((n, k) => (
            <text key={n} x={x < 40 ? 4 : x} y={h - 28 + k * 17} textAnchor={x < 40 ? "start" : "middle"} className="cLab">{n}</text>
          ))}
        </g>
      ))}
    </svg>
  );
}

export function Big({ children, go }: { children: string; go: () => void }) {
  return <button className="cBig pressY" onClick={go}>{children}</button>;
}

/** Closing the loop: the one thing only you can tell it. */
export function Stars({ r }: { r: Roast }) {
  const t = useTry();
  return (
    <div className="cStars" role="group" aria-label={`Rate ${tag(r)}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} aria-label={`${n} stars`} onClick={() => put({ stars: { ...t.stars, [r.id]: n } })}>★</button>
      ))}
    </div>
  );
}

export const named = (r: Roast) => `${tag(r)} ${callName(r)}`;
export const openBook = () => {
  put({ book: true });
  window.scrollTo(0, 0);
};
