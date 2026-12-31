import { useMemo, useState } from "react";
import { avg, fmt, lossPct } from "../../lib/calc";
import { C } from "../../lib/constants";
import { roastMetrics } from "../../lib/metrics";
import { callName, many, meanRating, oldestFirst, tag } from "../../lib/progress";
import { useStore } from "../../store";
import type { Roast } from "../../types";
import { Head } from "./charts";

type Sort = "n" | "loss" | "rating";
const mean = (v: (number | null | undefined)[]) => avg(v.filter((x): x is number => x != null));

/** Bean by bean, with what each one's best roast did. */
export function BeanTable() {
  const { st, set } = useStore();
  const [sort, setSort] = useState<Sort>("n");
  const [open, setOpen] = useState<string | null>(null);
  const rows = useMemo(() => {
    const m = new Map<string, Roast[]>();
    oldestFirst(st.roasts).forEach((r) => m.set(r.beanName, [...(m.get(r.beanName) || []), r]));
    return [...m].map(([name, rs]) => ({ name, rs, n: rs.length, loss: mean(rs.map(lossPct)), rating: meanRating(rs) }));
  }, [st.roasts]);
  if (!rows.length) return <Head h="Every bean gets a row here" />;
  const list = [...rows].sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1) || b.n - a.n);
  const top = [...rows].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).find((x) => x.n >= 3 && x.rating);
  const th = (k: Sort, label: string) => (
    <th aria-sort={sort === k ? "descending" : undefined} style={{ width: 54 }}>
      <button onClick={() => setSort(k)}>{label}</button>
    </th>
  );

  return (
    <>
      <Head h={top && rows.length > 1 ? `${callName(top.rs[0])} is scoring best for you` : "Bean by bean"}>
        {top && rows.length > 1 ? `${top.rating!.toFixed(1)}★ over ${many(top.n, "roast")}, among beans you've roasted three times or more. ` : ""}Tap a bean for more.
      </Head>
      <table className="bkTable">
        <thead>
          <tr>
            <th>Bean</th>
            {th("n", "Roasts")}
            {th("loss", "Loss")}
            {th("rating", "Avg")}
          </tr>
        </thead>
        <tbody>
          {list.map((b) => {
            const best = [...b.rs].filter((r) => r.rating).sort((x, y) => y.rating! - x.rating! || y.createdAt - x.createdAt)[0];
            const dev = mean(b.rs.map((r) => roastMetrics(r).devSec));
            const fc = mean(b.rs.map((r) => r.events?.fc?.t));
            return [
              <tr key={b.name}>
                <td>
                  <button aria-expanded={open === b.name} onClick={() => setOpen(open === b.name ? null : b.name)} style={{ border: "none", background: "none", padding: "5px 0", font: "600 14px 'Space Grotesk', system-ui, sans-serif", color: C.ink, textAlign: "left", cursor: "pointer", width: "100%" }}>
                    {callName(b.rs[0])}
                    <small style={{ display: "block", fontWeight: 400, fontSize: 13, color: "#5f564a" }}>{b.rs[0].origin}</small>
                  </button>
                </td>
                <td>{b.n}</td>
                <td>{b.loss == null ? "–" : b.loss.toFixed(1) + "%"}</td>
                <td>{b.rating == null ? "–" : b.rating.toFixed(1) + "★"}</td>
              </tr>,
              open === b.name ? (
                <tr key={b.name + "+"}>
                  <td colSpan={4} style={{ borderTop: "none", paddingTop: 0 }}>
                    <div aria-label={`Scores in order: ${b.rs.map((r) => r.rating || "none").join(", ")}`} style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 42 }}>
                      {b.rs.slice(-40).map((r) => (
                        <i key={r.id} className="cjBar" style={{ flex: 1, maxWidth: 16, height: `${(r.rating || 0.4) * 20}%`, borderRadius: 2, background: (r.rating || 0) >= 4 ? C.rust : "#b9a994" }} />
                      ))}
                    </div>
                    <div className="bkSub">
                      Every score in order, 4★ and up in rust.
                      {fc ? ` First crack at ${fmt(Math.round(fc))}` : ""}
                      {fc && dev ? ` and ${fmt(Math.round(dev))} of development, on average.` : fc ? ", on average." : ""}
                      {best ? ` Best is ${tag(best)}, ${best.rating}★.` : ""}
                    </div>
                    <div style={{ display: "flex", gap: 20 }}>
                      <button className="bkLink" onClick={() => set({ page: "Curves", curves: { mode: b.n >= 3 ? "typical" : "every", bean: b.name, picked: [] } })}>
                        See its curves
                      </button>
                      <button className="bkLink" onClick={() => set({ screen: "bags", shelf: "beans", beanOpen: st.beans.find((x) => x.name === b.name)?.id || null })}>
                        Open the bean
                      </button>
                    </div>
                  </td>
                </tr>
              ) : null,
            ];
          })}
        </tbody>
      </table>
    </>
  );
}
