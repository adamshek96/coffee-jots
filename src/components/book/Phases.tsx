import { useMemo, useState } from "react";
import { avg, curveAnnotations, driftStretches, fmt, phaseBreakdown } from "../../lib/calc";
import { AROMA_COLORS, C, LEVELS, PHASE, SHADES } from "../../lib/constants";
import { many, oldestFirst, tag } from "../../lib/progress";
import { useStore } from "../../store";
import { Head, Part, Split } from "./charts";

const NAMES: Record<string, string> = { drying: "Drying", maillard: "Browning", development: "Development" };
const KEYS = ["drying", "maillard", "development"];

export function Phases() {
  const { st, set } = useStore();
  const all = useMemo(() => oldestFirst(st.roasts), [st.roasts]);
  const rows = useMemo(() => all.map((r) => ({ r, b: phaseBreakdown(r) })).filter((x) => x.b.phases.length === 3), [all]);
  const notes = useMemo(() => curveAnnotations(all, false), [all]);
  const held = useMemo(() => driftStretches(all), [all]);
  const [at, setAt] = useState<number | null>(null);
  if (!rows.length) return <Head h="How each roast splits up">Mark yellowing and first crack on a roast and it shows up here.</Head>;

  const share = KEYS.map((_, k) => avg(rows.map((x) => x.b.phases[k].d / x.b.total))!);
  const long = KEYS.map((_, k) => avg(rows.map((x) => x.b.phases[k].d))!);
  const shown = rows.slice(-60);
  const i = Math.min(at ?? shown.length - 1, shown.length - 1);
  const max = Math.max(...shown.map((x) => x.b.total));
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(shown.length - 1, Math.floor(((e.clientX - b.left) / b.width) * shown.length))));
  };

  const lv = LEVELS.map((L) => ({ L, n: all.filter((r) => r.roastLevel === L.name).length })).filter((x) => x.n);
  const drifted = held.filter((x) => x.mechanism === "drift").length;
  const marks = notes ? [...notes.sounds.map((s) => ({ ...s, c: C.clayBrew })), ...notes.smells.map((s) => ({ ...s, c: AROMA_COLORS[s.idx] }))].sort((a, b) => a.t - b.t) : [];
  const end = Math.max(...marks.map((m) => m.t), ...(notes?.shades.map((s) => s.t) || []), 60) * 1.12;
  const X = (t: number) => Math.max(0, Math.min(100, (t / end) * 100));

  return (
    <>
      <Head h={`Your roasts spend ${fmt(Math.round(long[2]))} developing, on average`}>Across {many(rows.length, "roast")} with yellowing and first crack marked.</Head>
      <Split parts={KEYS.map((k, n) => ({ key: k, name: `${NAMES[k]} ${fmt(Math.round(long[n]))}`, v: share[n], show: Math.round(share[n] * 100) + "%", c: PHASE[k], dark: k === "development" }))} />

      <Part h="Every roast, split up" sub={rows.length > shown.length ? `The last ${shown.length}. Drag across them.` : "Oldest on the left. Drag across them."}>
        <div
          className="bkCols"
          data-own
          role="img"
          aria-label={`${shown.length} roasts as columns of drying, browning and development time`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pick(e);
          }}
          onPointerMove={(e) => e.buttons && pick(e)}
        >
          {shown.map((x, k) => (
            <i key={x.r.id} className="grow" data-on={k === i} style={{ height: `${(x.b.total / max) * 100}%`, animationDelay: `${k * 12}ms` }}>
              {x.b.phases.map((p) => (
                <u key={p.key} style={{ flex: p.d, background: PHASE[p.key] }} />
              ))}
            </i>
          ))}
        </div>
        <button className="bkLink" style={{ width: "100%", fontWeight: 600, color: C.ink }} onClick={() => set({ screen: "detail", detailId: shown[i].r.id, compareId: null })}>
          {tag(shown[i].r)}: {shown[i].b.phases.map((p) => `${NAMES[p.key].toLowerCase()} ${fmt(Math.round(p.d))}`).join(", ")}
        </button>
      </Part>

      {notes && (marks.length || notes.shades.length > 1) ? (
        <Part h="What you see, hear and smell" sub="When each one usually first shows up, from charge.">
          {notes.shades.length > 1 ? (
            <>
              <div style={{ position: "relative", height: 18, borderRadius: 5, overflow: "hidden", marginTop: 11 }}>
                {notes.shades.map((s, k) => {
                  const a = k ? X(s.t) : 0;
                  return <i key={s.label} style={{ position: "absolute", top: 0, bottom: 0, left: a + "%", right: 0, background: SHADES[s.idx].c }} />;
                })}
              </div>
              <div className="bkKey" style={{ marginBottom: 11 }}>
                {notes.shades.map((s) => (
                  <span key={s.label}>
                    <i style={{ background: SHADES[s.idx].c }} />
                    {s.label} {fmt(Math.round(s.t))}
                  </span>
                ))}
              </div>
            </>
          ) : null}
          <div className="bkSense">
            {marks.map((m) => (
              <div key={m.label} className="r">
                <i style={{ left: X(m.t) + "%", background: m.c }} />
                <span style={X(m.t) > 45 ? { right: `calc(${100 - X(m.t)}% + 14px)` } : { left: `calc(${X(m.t)}% + 14px)` }}>
                  {m.label} <b style={{ fontFamily: "'Space Mono', monospace", fontSize: 13 }}>{fmt(Math.round(m.t))}</b>
                </span>
              </div>
            ))}
          </div>
          {notes.snapVsFc != null ? (
            <div className="bkSub">
              You mark first crack {Math.abs(notes.snapVsFc)}s {notes.snapVsFc >= 0 ? "before" : "after"} the snapping really sets in.
            </div>
          ) : null}
        </Part>
      ) : null}

      {lv.length ? (
        <Part h="How dark you go">
          <Split parts={lv.map(({ L, n }) => ({ key: L.name, name: L.name, v: n, show: String(n), c: L.c, dark: !L.light }))} />
        </Part>
      ) : null}

      {held.length >= 3 ? (
        <Part h="Does the heat hold?" sub={drifted ? `The heat moved by itself on ${drifted} of the ${held.length} times you left the dial alone for 45 seconds or more.` : `It held all ${held.length} times you left the dial alone for 45 seconds or more.`}>
          <button className="bkLink" onClick={() => set({ screen: "analytics" })}>
            See each one in the full charts
          </button>
        </Part>
      ) : null}
    </>
  );
}
