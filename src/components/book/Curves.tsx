import { useMemo, useState } from "react";
import { avg, curveAnnotations, fmt, lossPct } from "../../lib/calc";
import { MAX_PICKED } from "../../lib/book";
import type { CurveView } from "../../lib/book";
import { C, SHADES } from "../../lib/constants";
import { linesOf, twinOf, typical, unitOf } from "../../lib/curves";
import { roastMetrics } from "../../lib/metrics";
import { callName, many, meanRating, oldestFirst, onDay, tag } from "../../lib/progress";
import { useStore } from "../../store";
import type { Roast } from "../../types";
import { CurvePlot, Head, INKS, Part, Pick } from "./charts";
import type { Trace } from "./charts";

const mean = (v: (number | null | undefined)[]) => avg(v.filter((x): x is number => x != null));
const time = (n: number | null) => (n == null ? "–" : fmt(Math.round(n)));

/** Old roasts fade to tan, new ones come forward dark. */
const aged = (k: number) => {
  const a = [183, 160, 130];
  const b = [58, 33, 22];
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * k)).join(",")})`;
};

/** Rows of numbers under a comparison, one column a line. */
function Numbers({ cols }: { cols: { id: string; name: string; c: string; roasts: Roast[]; on?: () => void }[] }) {
  const rows: [string, (r: Roast[]) => string][] = [
    ["First crack", (rs) => time(mean(rs.map((r) => r.events?.fc?.t)))],
    ["Development", (rs) => time(mean(rs.map((r) => roastMetrics(r).devSec)))],
    ["Heat off", (rs) => time(mean(rs.map((r) => roastMetrics(r).endT)))],
    ["Browning heat", (rs) => { const v = mean(rs.map((r) => roastMetrics(r).watts.maillard)); return v == null ? "–" : Math.round(v) + "W"; }],
    ["Weight loss", (rs) => { const v = mean(rs.map(lossPct)); return v == null ? "–" : v.toFixed(1) + "%"; }],
    ["Rating", (rs) => { const v = meanRating(rs); return v == null ? "–" : rs.length > 1 ? v.toFixed(1) + "★" : v + "★"; }],
  ];
  return (
    <table className="bkTable">
      <thead>
        <tr>
          <th />
          {cols.map((c) => (
            <th key={c.id}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: C.ink, fontWeight: 700, lineHeight: 1.15 }}>
                <i style={{ width: 10, height: 10, borderRadius: "50%", background: c.c, flexShrink: 0 }} />
                {c.on ? (
                  <button onClick={c.on} style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>
                    {c.name}
                  </button>
                ) : (
                  c.name
                )}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([k, of]) => (
          <tr key={k}>
            <td>{k}</td>
            {cols.map((c) => (
              <td key={c.id}>{of(c.roasts)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Curves() {
  const { st, set } = useStore();
  const v = st.curves;
  const to = (p: Partial<CurveView>) => set({ curves: { ...v, ...p } });
  const [atFc, setAtFc] = useState(false);
  const [by, setBy] = useState<"rating" | "age">("age");
  const [layers, setLayers] = useState({ phases: true, shades: false });

  const all = useMemo(() => oldestFirst(st.roasts), [st.roasts]);
  const beans = useMemo(() => {
    const m = new Map<string, Roast[]>();
    all.forEach((r) => m.set(r.beanName, [...(m.get(r.beanName) || []), r]));
    return [...m].sort((a, b) => b[1].length - a[1].length);
  }, [all]);
  const set0 = v.bean ? all.filter((r) => r.beanName === v.bean) : all;
  const comparing = v.mode === "roasts" || v.mode === "beans";
  const open = (r: Roast) => () => set({ screen: "detail", detailId: r.id, compareId: null });

  // Something worth looking at before anything's been picked.
  const picked = useMemo(() => {
    if (v.mode === "beans") {
      const ok = beans.filter(([, rs]) => rs.length >= 3).map(([n]) => n);
      const p = v.picked.filter((n) => ok.includes(n));
      return p.length ? p : ok.slice(0, 2);
    }
    const p = v.picked.filter((id) => all.some((r) => r.id === id));
    if (p.length) return p;
    const last = set0[set0.length - 1];
    const other = last && (twinOf(last, all)?.r || set0[set0.length - 2]);
    return [last?.id, other?.id].filter((x): x is string => !!x);
  }, [v.mode, v.picked, beans, all, set0]);
  const flip = (k: string) => {
    const next = picked.includes(k) ? picked.filter((x) => x !== k) : [...picked, k];
    if (next.length && next.length <= MAX_PICKED) to({ picked: next });
  };

  const { traces, notes, phases, unit, n } = useMemo(() => {
    const u = unitOf(v.mode === "beans" ? all : set0);
    if (v.mode === "roasts") {
      const rs = picked.flatMap((id) => all.find((r) => r.id === id) ?? []);
      const ls = linesOf(rs, atFc);
      return { unit: u, n: ls.length, notes: null, phases: undefined, traces: ls.map((l): Trace => ({ id: l.r.id, name: tag(l.r), c: INKS[picked.indexOf(l.r.id)], pts: l.pts, fc: l.fc })) };
    }
    if (v.mode === "beans") {
      const ts = picked.flatMap((name, i): Trace[] => {
        const ls = linesOf(all.filter((r) => r.beanName === name && (r.unit || "W") === u), atFc);
        const y = typical(ls);
        return y ? [{ id: name, name: callName(ls[0].r), c: INKS[i], pts: y.med, fc: y.fc, band: { lo: y.lo, hi: y.hi } }] : [];
      });
      return { unit: u, n: ts.length, notes: null, phases: undefined, traces: ts };
    }
    const ls = linesOf(set0, atFc);
    const a = curveAnnotations(set0, atFc);
    const m = (f: (r: Roast) => number | null) => mean(ls.map((l) => f(l.r)));
    const fc = m((r) => r.events?.fc?.t ?? null);
    const ye = m((r) => r.events?.yellowing?.t ?? null);
    const end = m((r) => roastMetrics(r).endT);
    const off = atFc ? fc || 0 : 0;
    const ph = fc && ye && end ? [
      { key: "drying", from: -off, to: ye - off },
      { key: "maillard", from: ye - off, to: fc - off },
      { key: "development", from: fc - off, to: end - off },
    ] : undefined;
    if (v.mode === "every") {
      const ts = ls.map((l, i): Trace => {
        const good = (l.r.rating || 0) >= 4;
        const k = ls.length > 1 ? i / (ls.length - 1) : 1;
        return { id: l.r.id, name: tag(l.r), pts: l.pts, fc: l.fc, c: by === "age" ? aged(k) : good ? INKS[0] : C.faint, w: by === "age" ? 1.1 + k * 1.1 : good ? 1.8 : 1.2, op: by === "age" ? 0.4 + k * 0.55 : good ? 0.85 : 0.6 };
      });
      if (by === "rating") ts.sort((x, y) => (x.c === INKS[0] ? 1 : 0) - (y.c === INKS[0] ? 1 : 0));
      return { unit: u, n: ls.length, notes: a, phases: ph, traces: ts };
    }
    const groups: [string, string, typeof ls][] = [
      ["4★ and up", INKS[0], ls.filter((l) => (l.r.rating || 0) >= 4)],
      ["The rest", INKS[2], ls.filter((l) => l.r.rating && l.r.rating < 4)],
    ];
    let ts = groups.flatMap(([name, c, g]): Trace[] => {
      const y = typical(g);
      return y ? [{ id: name, name: `${name}, ${g.length}`, c, pts: y.med, fc: y.fc, band: { lo: y.lo, hi: y.hi } }] : [];
    });
    const one = !ts.length && typical(ls);
    if (one) ts = [{ id: "all", name: many(ls.length, "roast"), c: INKS[0], pts: one.med, fc: one.fc, band: { lo: one.lo, hi: one.hi } }];
    return { unit: u, n: ls.length, notes: a, phases: ph, traces: ts };
  }, [v.mode, picked, all, set0, atFc, by]);

  if (!all.length) return <Head h="Your curves draw themselves here">Log a roast and it's the first line on this page.</Head>;

  const names = traces.map((t) => t.name);
  const h =
    v.mode === "roasts" ? (names.length > 1 ? `${names.slice(0, -1).join(", ")} against ${names[names.length - 1]}` : `${names[0] || "Pick a roast"} on its own`)
    : v.mode === "beans" ? "How your beans run"
    : v.mode === "every" ? `Every run, ${n} of them`
    : "Your typical roast";
  const sub =
    v.mode === "roasts" ? "Tap up to four roasts below."
    : v.mode === "beans" ? "Each bean's middle run, with the middle half shaded. Needs three roasts."
    : v.mode === "every" ? (by === "age" ? "Pale is older, dark is newer. Dark lines bunched together means you're dialing in." : "Rust lines are 4★ and up, gray is the rest.")
    : "The line is your middle run. The shade around it holds the middle half.";

  return (
    <>
      <Head h={h}>{sub}</Head>
      <div style={{ marginTop: 12 }}>
        <Pick label="What to draw" at={v.mode} on={(mode) => to({ mode, picked: [] })} of={[["typical", "Typical"], ["every", "Every"], ["roasts", "Roasts"], ["beans", "Beans"]] as const} />
      </div>

      {v.mode === "beans" ? (
        <div className="bkRow">
          {beans.map(([name, rs]) => {
            const i = picked.indexOf(name);
            return (
              <button key={name} aria-pressed={i >= 0} disabled={rs.length < 3 || (i < 0 && picked.length >= MAX_PICKED)} onClick={() => flip(name)} style={{ "--c": INKS[i] } as React.CSSProperties}>
                {i >= 0 ? <i style={{ background: INKS[i] }} /> : null}
                {callName(rs[0])} <small>{rs.length}</small>
              </button>
            );
          })}
        </div>
      ) : beans.length > 1 ? (
        <div className="bkRow">
          <button aria-pressed={!v.bean} onClick={() => to({ bean: null })}>
            All <small>{all.length}</small>
          </button>
          {beans.map(([name, rs]) => (
            <button key={name} aria-pressed={v.bean === name} onClick={() => to({ bean: name })}>
              {callName(rs[0])} <small>{rs.length}</small>
            </button>
          ))}
        </div>
      ) : null}
      {v.mode === "roasts" ? (
        <div className="bkRow">
          {[...set0].reverse().map((r) => {
            const i = picked.indexOf(r.id);
            return (
              <button key={r.id} aria-pressed={i >= 0} aria-label={`${tag(r)}, ${callName(r)}, ${onDay(r.createdAt)}`} disabled={i < 0 && picked.length >= MAX_PICKED} onClick={() => flip(r.id)} style={{ "--c": INKS[i] } as React.CSSProperties}>
                {i >= 0 ? <i style={{ background: INKS[i] }} /> : null}
                <small style={{ color: C.ink }}>{tag(r)}</small>
                {r.rating ? <small>{r.rating}★</small> : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {traces.length ? (
        <div style={{ marginTop: 6 }}>
          <CurvePlot
            key={v.mode + picked.join() + v.bean + atFc}
            traces={traces}
            unit={unit}
            atFc={atFc}
            quiet={v.mode === "every"}
            phases={layers.phases && !comparing ? phases : undefined}
            shades={layers.shades && !comparing ? notes?.shades.map((s) => ({ from: s.t, c: SHADES[s.idx].c })) : undefined}
          />
        </div>
      ) : (
        <div className="bkSub" style={{ padding: "26px 0" }}>
          {atFc ? "None of these logged first crack, so there's nothing to line up on." : v.mode === "typical" ? "Three roasts make a typical one. See every run until then." : "Too little heat was logged on these to draw a line."}
        </div>
      )}
      {v.mode === "typical" ? (
        <div className="bkKey">
          {traces.map((t) => (
            <span key={t.id}>
              <i style={{ background: t.c }} />
              {t.name}
            </span>
          ))}
          <span style={{ color: C.muted }}>Dot: first crack</span>
        </div>
      ) : null}
      <div className="bkRow">
        <button aria-pressed={atFc} onClick={() => setAtFc(!atFc)}>
          Line up first crack
        </button>
        {v.mode === "every" ? (
          <button aria-pressed={by === "rating"} onClick={() => setBy(by === "age" ? "rating" : "age")}>
            Show the 4★s
          </button>
        ) : null}
        {comparing ? null : (
          <>
            <button aria-pressed={layers.phases} onClick={() => setLayers({ ...layers, phases: !layers.phases })}>
              Phases
            </button>
            <button aria-pressed={layers.shades} disabled={!notes || notes.shades.length < 2} onClick={() => setLayers({ ...layers, shades: !layers.shades })}>
              Bean color
            </button>
          </>
        )}
      </div>

      {comparing && traces.length ? (
        <Part h="Side by side">
          <Numbers
            cols={traces.map((t) => {
              const rs = v.mode === "beans" ? all.filter((r) => r.beanName === t.id) : all.filter((r) => r.id === t.id);
              return { id: t.id, name: t.name, c: t.c, roasts: rs, on: v.mode === "roasts" ? open(rs[0]) : undefined };
            })}
          />
        </Part>
      ) : null}
    </>
  );
}
