import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { avg, fmt } from "../lib/calc";
import { shiftHex } from "../lib/color";
import { C, LEVELS } from "../lib/constants";
import { levelColor, SingleBean } from "../components/objects";
import { haptic } from "../lib/haptics";
import { useStore } from "../store";
import type { Roast } from "../types";
import { callName, day, many, no, oldestFirst, said } from "./data";

interface Row {
  name: string;
  roasts: Roast[];
}
interface Ask {
  q: string;
  /** What the rows say, in a sentence. */
  say: (rows: Row[], n: number) => string;
  rows?: (all: Roast[]) => Row[];
  /** Laid along a line instead of into rows. */
  line?: (r: Roast) => number | null;
}

const group = (all: Roast[], of: (r: Roast) => string | undefined): Row[] => {
  const m = new Map<string, Roast[]>();
  all.forEach((r) => {
    const k = of(r);
    if (k) m.set(k, [...(m.get(k) || []), r]);
  });
  return [...m].map(([name, roasts]) => ({ name, roasts }));
};
const bySize = (a: Row, b: Row) => b.roasts.length - a.roasts.length;
/** The five you roast most, and the rest together. */
const topRows = (rows: Row[]): Row[] =>
  rows.length <= 6 ? rows : [...rows.slice(0, 5), { name: `${rows.length - 5} others`, roasts: rows.slice(5).flatMap((x) => x.roasts) }];
const biggest = (rows: Row[]) => [...rows].sort(bySize)[0];

const ASKS: Ask[] = [
  {
    q: "Where from?",
    rows: (all) => group(all, (r) => (r.origin || "").trim()).sort(bySize),
    say: (rows, n) => `${rows[0].name}, ${rows[0].roasts.length} times out of ${n}`,
  },
  {
    q: "How good?",
    rows: (all) => [5, 4, 3, 2, 1].map((k) => ({ name: k + "★", roasts: all.filter((r) => r.rating === k) })).filter((x) => x.roasts.length),
    say: (rows) => {
      const good = rows.filter((x) => +x.name[0] >= 4).reduce((a, x) => a + x.roasts.length, 0);
      const n = rows.reduce((a, x) => a + x.roasts.length, 0);
      return `${good} of ${n} made it to 4★ or better`;
    },
  },
  {
    q: "When?",
    rows: (all) => group(all, (r) => new Date(r.createdAt).toLocaleDateString(undefined, { month: "long" })).slice(-7),
    say: (rows) => `${biggest(rows).name} was the big one: ${many(biggest(rows).roasts.length, "roast")}`,
  },
  {
    q: "Which bean?",
    rows: (all) => topRows(group(all, callName).sort(bySize)),
    say: (rows) => `You keep coming back to ${rows[0].name}`,
  },
  {
    q: "How dark?",
    rows: (all) => LEVELS.map((L) => ({ name: L.name, roasts: all.filter((r) => r.roastLevel === L.name) })).filter((x) => x.roasts.length),
    say: (rows) => `${biggest(rows).name} is home`,
  },
  {
    q: "When does it crack?",
    line: (r) => r.events?.fc?.t ?? null,
    say: () => "",
  },
];

/** One roast. Drawn once each: forty filters is a lot to ask of a phone mid-flight. */
const Bean = memo(function Bean({ c, turn, five }: { c: string; turn: number; five: boolean }) {
  return (
    <svg viewBox="0 0 40 30" style={{ rotate: `${turn}deg` }} aria-hidden="true">
      <ellipse cx="20" cy="15" rx="18" ry="13" fill={shiftHex(c, 14)} stroke={five ? "#E7C15C" : shiftHex(c, -34)} strokeWidth={five ? 3 : 1} />
      <ellipse cx="15" cy="9.5" rx="9" ry="4" fill="#fff" opacity=".16" />
      <path d="M4 16 q8 -7 16 -1 t16 0" fill="none" stroke={shiftHex(c, -46)} strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
});

const H = 326;
interface Spot {
  x: number;
  y: number;
}
interface Plan {
  size: number;
  spots: Record<string, Spot>;
  labels: { x: number; y: number; name: string; n?: number }[];
  axis?: { y: number };
}

function pile(all: Roast[], w: number): Plan {
  const R = Math.min(w, H) / 2 - 24;
  const size = Math.min(44, (R * 1.75) / Math.sqrt(all.length));
  const spots: Plan["spots"] = {};
  all.forEach((r, i) => {
    const a = i * 2.39996;
    const d = Math.sqrt((i + 0.4) / all.length) * (R - size * 0.35);
    spots[r.id] = { x: w / 2 + Math.cos(a) * d - size / 2, y: H / 2 + Math.sin(a) * d - (size * 0.75) / 2 };
  });
  return { size, spots, labels: [] };
}

function inRows(rows: Row[], w: number): Plan {
  const L = 140;
  const room = w - L - 18;
  let size = 32;
  let per = 1;
  let gap = 5;
  const height = () => rows.reduce((a, r) => a + Math.max(36, Math.ceil(r.roasts.length / per) * size * 0.82), 0) + gap * (rows.length - 1);
  // As big as the beans can be with every row still in the tray.
  for (; size > 8; size--) {
    per = Math.floor(room / (size * 0.92));
    if (height() <= H - 40) break;
  }
  gap = Math.min(26, gap + (H - 40 - height()) / Math.max(1, rows.length));
  let y = (H - height()) / 2;
  const spots: Plan["spots"] = {};
  const labels: Plan["labels"] = [];
  rows.forEach((r) => {
    const h = Math.max(36, Math.ceil(r.roasts.length / per) * size * 0.82);
    labels.push({ x: 13, y: y + h / 2, name: r.name, n: r.roasts.length });
    const top = y + (h - Math.ceil(r.roasts.length / per) * size * 0.82) / 2;
    r.roasts.forEach((x, i) => {
      spots[x.id] = { x: L + (i % per) * size * 0.92, y: top + Math.floor(i / per) * size * 0.82 };
    });
    y += h + gap;
  });
  return { size, spots, labels };
}

function onLine(all: Roast[], of: (r: Roast) => number | null, w: number): Plan {
  const pts = all.flatMap((r) => (of(r) == null ? [] : [{ r, v: of(r)! }])).sort((a, b) => a.v - b.v);
  const lo = Math.floor(Math.min(...pts.map((p) => p.v)) / 60) * 60;
  const hi = Math.ceil(Math.max(...pts.map((p) => p.v)) / 60) * 60;
  const X = (v: number) => 30 + ((v - lo) / (hi - lo || 1)) * (w - 60);
  const base = H - 62;
  let size = 32;
  let taken: Spot[] = [];
  // The tallest stack has to stay under the rim.
  do {
    size--;
    taken = [];
    pts.forEach((p) => {
      const x = X(p.v);
      let k = 0;
      while (taken.some((t) => Math.abs(t.x - x) < size * 0.86 && t.y === k)) k++;
      taken.push({ x, y: k });
    });
  } while (size > 7 && Math.max(...taken.map((t) => t.y + 1)) * size * 0.78 > base - 24);
  const spots: Plan["spots"] = {};
  pts.forEach((p, i) => (spots[p.r.id] = { x: taken[i].x - size / 2, y: base - size * 0.8 - taken[i].y * size * 0.78 }));
  const labels = Array.from({ length: Math.round((hi - lo) / 60) + 1 }, (_, i) => ({ x: X(lo + i * 60) - 12, y: base + 18, name: fmt(lo + i * 60) }));
  return { size, spots, labels, axis: { y: base } };
}

/** Direction two: every roast is a bean in the tray. Ask, and they sort themselves. */
export function BeanTray() {
  const { st, set } = useStore();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(358);
  const [ask, setAsk] = useState<number | null>(null);
  const [id, setId] = useState<string | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const all = useMemo(() => oldestFirst(st.roasts), [st.roasts]);
  const A = ask == null ? null : ASKS[ask];
  const { plan, say } = useMemo(() => {
    const gold = all.filter((r) => r.rating === 5).length;
    const cracks = all.map((r) => r.events?.fc?.t).filter((x): x is number => x != null);
    if (A?.line) return { plan: onLine(all, A.line, w), say: `First crack comes at ${fmt(Math.round(avg(cracks)!))}, on average` };
    if (A?.rows) {
      const rows = A.rows(all);
      return { plan: inRows(rows, w), say: A.say(rows, all.length) };
    }
    return { plan: pile(all, w), say: `${many(all.length, "roast")} in the tray. ${gold ? (gold === 1 ? "The gold one is your 5★." : "Gold ones are your 5★s.") : "Ask them something."}` };
  }, [all, A, w]);

  if (!all.length) return <div className="cxSub">Your roasts land in this tray as you log them.</div>;
  const asks = ASKS.filter((a) => (a.line ? all.filter((r) => a.line!(r) != null).length >= 5 : a.rows!(all).length));
  const held = all.find((r) => r.id === id) || all[all.length - 1];

  return (
    <div>
      <h2 className="cxH" aria-live="polite" style={{ minHeight: 53, display: "flex", alignItems: "flex-end", marginBottom: 12 }}>
        {say}
      </h2>
      <div ref={box}>
        <div className="tray" style={{ height: H, width: ask == null ? Math.min(w, H) : w, borderRadius: ask == null ? H / 2 : 26 }}>
          {plan.axis ? <div style={{ position: "absolute", left: 22, right: 22, top: plan.axis.y + 4, height: 2, background: "rgba(36,29,22,.55)" }} /> : null}
          {plan.labels.map((l) => (
            <div key={(ask ?? "x") + l.name} className="lab" style={{ left: l.x, top: l.y, width: l.n != null ? 126 : undefined, transform: l.n != null ? "translateY(-50%)" : undefined }}>
              <span>{l.name}</span>
              {l.n != null ? <b>{l.n}</b> : null}
            </div>
          ))}
          {all.map((r, i) => {
            const s = plan.spots[r.id];
            const me = r === held;
            const shift = ask == null ? (w - Math.min(w, H)) / 2 : 0;
            return (
              <button
                key={r.id}
                className="bean"
                aria-label={`Batch ${r.batch || 1}, ${callName(r)}`}
                aria-pressed={me}
                tabIndex={s ? 0 : -1}
                onClick={() => {
                  haptic("detent");
                  setId(r.id);
                }}
                style={{
                  width: 44,
                  height: 33,
                  transformOrigin: "0 0",
                  // A roast this question can't place drops out of the tray.
                  transform: s ? `translate(${s.x - shift}px, ${s.y}px) scale(${plan.size / 44})` : `translate(${w / 2}px, ${H + 30}px) scale(.5)`,
                  transitionDelay: `${(i % 12) * 14}ms`,
                  zIndex: me ? 2 : 1,
                }}
              >
                {me ? <span style={{ position: "absolute", inset: "-5px -3px", borderRadius: "50%", border: "3px solid #241D16" }} /> : null}
                <Bean c={levelColor(r.roastLevel)} turn={ask == null ? (i * 47) % 180 : -14} five={r.rating === 5} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="asks noScrollbar">
        {asks.map((a) => {
          const k = ASKS.indexOf(a);
          return (
            <button
              key={a.q}
              aria-pressed={k === ask}
              onClick={() => {
                haptic("tick");
                setAsk(k === ask ? null : k);
              }}
            >
              {a.q}
            </button>
          );
        })}
      </div>
      <button className="heldBean" onClick={() => set({ screen: "detail", detailId: held.id, compareId: null })}>
        <SingleBean size={46} color={levelColor(held.roastLevel)} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ fontSize: 15 }}>
            {no(held)} {callName(held)} {held.rating ? held.rating + "★" : ""}
          </b>
          <span style={{ display: "block", fontSize: 13.5, color: C.muted, lineHeight: 1.35, marginTop: 2 }}>
            {day(held.createdAt)}. {said(held, 48) || held.roastLevel}
          </span>
        </span>
        <span style={{ color: C.muted }}>→</span>
      </button>
    </div>
  );
}
