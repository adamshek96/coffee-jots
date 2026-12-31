import { useMemo, useState } from "react";
import { C } from "../../lib/constants";
import { callName, greenOf, kilos, many, meanRating, milestones, months, onDay, steadier, tag, trails } from "../../lib/progress";
import type { Trail } from "../../lib/progress";
import { useStore } from "../../store";
import { useNow } from "../brew";
import { Bars, Head, Part, Pick, TrailPlot } from "./charts";

const COUNT = [["n", "Roasts"], ["g", "Green"], ["r", "Rating"]] as const;

/** Whether the latest five sit above or below the first five, in words. */
function drift(t: Trail): string {
  const a = t.run[Math.min(4, t.run.length - 1)];
  const b = t.run[t.run.length - 1];
  return t.show(a) === t.show(b) ? `Averaging ${t.show(b)}, same as your first five.` : `Averaging ${t.show(b)} over your last five, from ${t.show(a)} over your first five.`;
}

export function Progress() {
  const { st, set } = useStore();
  const now = useNow();
  const [by, setBy] = useState<"n" | "g" | "r">("n");
  const mo = useMemo(() => months(st.roasts, now), [st.roasts, now]);
  const [pick, setPick] = useState<number | null>(null);
  const tr = useMemo(() => trails(st.roasts), [st.roasts]);
  const [key, setKey] = useState<Trail["key"]>("rating");
  const [at, setAt] = useState<number | null>(null);
  const ms = useMemo(() => milestones(st.roasts), [st.roasts]);
  const [more, setMore] = useState(false);
  if (!st.roasts.length) return <Head h="Your progress starts at one">Months, milestones and trends show up here as you roast.</Head>;

  const m = mo.find((x) => x.key === pick) || [...mo].reverse().find((x) => x.roasts.length) || mo[mo.length - 1];
  const beans: Record<string, number> = {};
  m.roasts.forEach((r) => (beans[callName(r)] = (beans[callName(r)] || 0) + 1));
  const top = Object.entries(beans).sort((a, b) => b[1] - a[1])[0];
  const mr = meanRating(m.roasts);
  const t = tr.find((x) => x.key === key) || tr[0];
  const i = t ? Math.min(at ?? t.pts.length - 1, t.pts.length - 1) : 0;
  const s = t && steadier(t);
  const p = t?.pts[i];

  return (
    <>
      <Head h={`${many(st.roasts.length, "roast")}, ${kilos(greenOf(st.roasts))} of green`}>Here's how it's been going, month by month and batch by batch.</Head>

      <div style={{ marginTop: 13 }}>
        <Pick label="What to count" of={COUNT} at={by} on={setBy} />
      </div>
      <Bars
        c={by === "n" ? C.olive : by === "g" ? C.clayBrew : C.rust}
        at={m.key}
        on={(k) => setPick(k as number)}
        bars={mo.map((x) => {
          const v = by === "n" ? x.roasts.length : by === "g" ? greenOf(x.roasts) : meanRating(x.roasts) || 0;
          return { key: x.key, label: x.short, v, show: by === "n" ? String(v) : by === "g" ? Math.round(v) + "g" : v.toFixed(1) + "★" };
        })}
      />
      <div className="bkSub" aria-live="polite">
        <b style={{ color: C.ink }}>{m.long}:</b>{" "}
        {m.roasts.length ? `${many(m.roasts.length, "roast")}, ${kilos(greenOf(m.roasts))}${mr ? `, ${mr.toFixed(1)}★ on average` : ""}. ${top && Object.keys(beans).length > 1 ? `Mostly ${top[0]}.` : top ? `All ${top[0]}.` : ""}` : "no roasts."}
      </div>

      {t && p ? (
        <Part h="Batch by batch" sub={drift(t)}>
          <div style={{ marginTop: 10 }}>
            <Pick label="Which number" of={tr.map((x) => [x.key, x.key === "loss" ? "Loss" : x.key === "dev" ? "Develop" : x.label] as const)} at={t.key} on={setKey} />
          </div>
          <div className="bkRead" style={{ justifyContent: "space-between" }}>
            <button className="bkLink" onClick={() => set({ screen: "detail", detailId: p.r.id, compareId: null })} style={{ minHeight: 34 }}>
              {tag(p.r)}, {onDay(p.r.createdAt)}
            </button>
            <b>{key === "rating" ? p.v + "★" : t.show(p.v)}</b>
          </div>
          <TrailPlot key={t.key} v={t.pts.map((x) => x.v)} run={t.run} at={i} on={setAt} c={C.rust} label={`${t.label} across ${t.pts.length} roasts. ${drift(t)}`} />
          <div className="bkSub">
            The line averages each roast with the four before it.
            {s && t.key !== "rating" && t.key !== "loss" ? ` Your last 10 landed within ${t.show(s.last)} of each other. Your first 10 were ${t.show(s.first)} apart.` : ""}
            {s && t.key === "loss" ? ` Your last 10 landed within ${s.last.toFixed(1)} points of each other. Your first 10 were ${s.first.toFixed(1)} apart.` : ""}
          </div>
        </Part>
      ) : null}

      {ms.ahead.length ? (
        <Part h="Coming up">
          {ms.ahead.map((a) => (
            <div key={a.title} className="bkAhead">
              <div>
                {a.title}
                <span>{a.left}</span>
              </div>
              <i>
                <u className="wide" style={{ width: `${(a.have / a.need) * 100}%` }} />
              </i>
            </div>
          ))}
        </Part>
      ) : null}
      {ms.reached.length ? (
        <Part h="Behind you">
          <ul className="bkDone">
            {ms.reached.slice(0, more ? undefined : 4).map((x) => (
              <li key={x.title}>
                <b style={{ fontWeight: 600 }}>{x.title}</b>
                <small>
                  {onDay(x.at)}
                  {x.r ? `, ${tag(x.r)} ${callName(x.r)}` : ""}
                </small>
              </li>
            ))}
          </ul>
          {ms.reached.length > 4 && !more ? (
            <button className="bkLink" onClick={() => setMore(true)}>
              Show all {ms.reached.length}
            </button>
          ) : null}
        </Part>
      ) : null}
    </>
  );
}
