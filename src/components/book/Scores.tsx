import { useMemo, useState } from "react";
import { StaticWheel } from "../FlavorWheel";
import { avg } from "../../lib/calc";
import { C, FAMILIES, MONO } from "../../lib/constants";
import { callName, many, meanRating, oldestFirst, onDay, said, tag } from "../../lib/progress";
import { useStore } from "../../store";
import { Head, Part, Rank } from "./charts";

export function Scores() {
  const { st, set } = useStore();
  const all = useMemo(() => oldestFirst(st.roasts), [st.roasts]);
  const [star, setStar] = useState<number | null>(null);
  const [tagged, setTagged] = useState<string | null>(null);
  const rated = all.filter((r) => r.rating);
  const palate = useMemo(() => {
    const src = all.flatMap((r) => {
      const b = st.beans.find((x) => x.id === r.beanId || x.name === r.beanName);
      const f = b?.flavors && Object.keys(b.flavors).length ? b.flavors : r.flavors;
      return f ? [f] : [];
    });
    return Object.fromEntries(FAMILIES.flatMap((f) => { const a = avg(src.flatMap((x) => x[f.name] || [])); return a == null ? [] : [[f.name, a]]; }));
  }, [all, st.beans]);
  if (!rated.length) return <Head h="Rate a roast and it lands here">Your scores, your tags and what you taste most.</Head>;

  const tags = new Map<string, typeof all>();
  all.forEach((r) => (r.tags || []).forEach((t) => tags.set(t, [...(tags.get(t) || []), r])));
  const good = rated.filter((r) => r.rating! >= 4).length;
  const list = (rs: typeof all) => (
    <div className="bkRow" style={{ marginBottom: 8 }}>
      {[...rs].reverse().map((r) => (
        <button key={r.id} aria-label={`${tag(r)}, ${callName(r)}`} onClick={() => set({ screen: "detail", detailId: r.id, compareId: null })}>
          <small style={{ color: C.ink }}>{tag(r)}</small> {callName(r)}
        </button>
      ))}
    </div>
  );
  const best = [...rated].sort((a, b) => b.rating! - a.rating! || b.createdAt - a.createdAt)[0];

  return (
    <>
      <Head h={`${good} of ${rated.length} made it to 4★ or better`}>You average {meanRating(rated)!.toFixed(1)}★. Tap a row to see which ones.</Head>
      {[5, 4, 3, 2, 1].map((n) => {
        const rs = rated.filter((r) => r.rating === n);
        const top = Math.max(...[1, 2, 3, 4, 5].map((k) => rated.filter((r) => r.rating === k).length));
        return (
          <div key={n}>
            <button className="bkRank" disabled={!rs.length} aria-expanded={star === n} onClick={() => setStar(star === n ? null : n)}>
              <span className="n" style={{ width: 78, color: "#8a4a27", letterSpacing: 1 }}>{"★".repeat(n)}</span>
              <span className="t">
                <i className="wide" style={{ width: `${(rs.length / top) * 100}%`, background: C.rust }} />
              </span>
              <b>{rs.length}</b>
            </button>
            {star === n ? list(rs) : null}
          </div>
        );
      })}

      <Part h={`Your best so far is ${tag(best)}`} sub={`${callName(best)}, ${best.rating}★, ${onDay(best.createdAt)}`}>
        {said(best) ? <p style={{ margin: "8px 0 0", fontSize: 15, lineHeight: 1.4 }}>“{said(best)}”</p> : null}
        <button className="bkLink" onClick={() => set({ page: "Curves", curves: { mode: "roasts", bean: best.beanName, picked: [...new Set([best.id, [...all].reverse().find((r) => r.beanName === best.beanName)!.id])] } })}>
          Lay its curve over your latest
        </button>
      </Part>

      {tags.size ? (
        <Part h="What keeps coming up" sub={`Tags from ${many(all.filter((r) => r.tags?.length).length, "roast")}, with the last batch each one showed up on.`}>
          <Rank
            rows={[...tags].sort((a, b) => b[1].length - a[1].length).map(([t, rs]) => ({
              key: t,
              name: (
                <>
                  {t}
                  <small>last on {tag(rs[rs.length - 1])}</small>
                </>
              ),
              v: rs.length,
              show: String(rs.length),
              c: t === "Uniform" ? C.olive : C.rust,
              open: tagged === t,
              on: () => setTagged(tagged === t ? null : t),
            }))}
          />
          {tagged && tags.get(tagged) ? list(tags.get(tagged)!) : null}
        </Part>
      ) : null}

      {Object.keys(palate).length > 2 ? (
        <Part h="Your palate" sub="How strong each flavor is, on average, in the beans that have it.">
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 8 }}>
            <StaticWheel flavors={palate} dotStroke={C.paperLight} />
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              {Object.entries(palate).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => (
                <div key={k} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 14 }}>
                  <i style={{ width: 10, height: 10, borderRadius: "50%", background: FAMILIES.find((f) => f.name === k)!.c }} />
                  <span style={{ flex: 1 }}>{k}</span>
                  <b style={{ fontFamily: MONO, fontSize: 13 }}>{v.toFixed(1)}</b>
                </div>
              ))}
            </div>
          </div>
        </Part>
      ) : null}
    </>
  );
}
