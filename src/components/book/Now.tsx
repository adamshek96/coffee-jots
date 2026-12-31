import { useMemo, useState } from "react";
import { bagArtFor } from "../../lib/bagArt";
import { avg, curveAnnotations, fmt, lossPct } from "../../lib/calc";
import { SHADES } from "../../lib/constants";
import { linesOf, typical } from "../../lib/curves";
import { roastMetrics } from "../../lib/metrics";
import { callName, deal, findings, many, oldestFirst, onDay, said, tag } from "../../lib/progress";
import type { Finding } from "../../lib/progress";
import { useStore } from "../../store";
import type { Roast } from "../../types";
import { useNow } from "../brew";
import { CoffeeBag } from "../CoffeeBag";
import { Bars, CurvePlot, Head, INKS, Part } from "./charts";
import type { Trace } from "./charts";

const signed = (n: number, show: (n: number) => string) => (n > 0 ? "+" : "−") + show(Math.abs(n));
const secs = (n: number) => (n >= 60 ? fmt(Math.round(n)) : Math.round(n) + "s");

/** The roast you just did against the way you usually run that bean. */
export function Now({ on }: { on: boolean }) {
  const { st, set } = useStore();
  const all = useMemo(() => oldestFirst(st.roasts), [st.roasts]);
  const r = all[all.length - 1];
  const before = useMemo(() => (r ? all.filter((x) => x.beanName === r.beanName && x.id !== r.id) : []), [all, r]);
  const art = useMemo(() => (r ? bagArtFor(st.settings.profile, r) : null), [r, st.settings.profile]);
  if (!r || !art) return <Head h="Your passport starts with your first roast">Turn the dial to Roast to begin. Every page in here fills itself in as you go.</Head>;

  const [me] = linesOf([r]);
  const last = before[before.length - 1];
  const [prior] = last && (last.unit || "W") === (r.unit || "W") ? linesOf([last]) : [];
  const usual = typical(linesOf(before.filter((x) => (x.unit || "W") === (r.unit || "W"))));
  const traces: Trace[] = [
    ...(usual ? [{ id: "usual", name: "Your usual", c: "#8A8073", pts: usual.med, fc: usual.fc, band: { lo: usual.lo, hi: usual.hi }, w: 2 }] : prior ? [{ id: "prior", name: tag(last), c: "#8A8073", pts: prior.pts, fc: prior.fc, w: 2 }] : []),
    ...(me ? [{ id: r.id, name: tag(r), c: INKS[0], pts: me.pts, fc: me.fc }] : []),
  ];
  const notes = curveAnnotations([r], false);
  const seen = (r.observations || []).filter((o) => o.shade != null).sort((a, b) => a.t - b.t);
  const m = roastMetrics(r);
  const usually = (f: (x: Roast) => number | null | undefined) => {
    const v = before.flatMap((x) => f(x) ?? []);
    return v.length >= 2 ? avg(v) : null;
  };
  const facts: [string, number | null | undefined, number | null, (n: number) => string, (n: number) => string][] = [
    ["first crack", m.fcT, usually((x) => x.events?.fc?.t), (n) => fmt(Math.round(n)), secs],
    ["developed", m.devSec, usually((x) => roastMetrics(x).devSec), (n) => fmt(Math.round(n)), secs],
    ["weight loss", lossPct(r), usually(lossPct), (n) => n.toFixed(1) + "%", (n) => n.toFixed(1)],
    ["rating", r.rating || null, usually((x) => x.rating || null), (n) => n + "★", (n) => n.toFixed(1)],
  ];

  return (
    <>
      <div style={{ display: "flex", gap: 6 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Head h={`${tag(r)} ${callName(r)}`}>
            Your latest roast, {onDay(r.createdAt)}
            {r.roastLevel ? `, ${r.roastLevel}` : ""}
          </Head>
          {said(r, 80) ? <p style={{ margin: "9px 0 0", fontSize: 14.5, lineHeight: 1.38 }}>“{said(r, 80)}”</p> : null}
        </div>
        <div style={{ width: 104, height: 128, flexShrink: 0, marginTop: -6 }}>
          {on ? <CoffeeBag art={art} height={128} reach={1.22} face="back" label={`The bag for batch ${r.batch || 1}`} onTap={() => set({ screen: "detail", detailId: r.id, compareId: null })} /> : null}
        </div>
      </div>
      <div className="bkFacts">
        {facts.map(([k, v, u, show, gap]) => (
          <div key={k}>
            <b>{v == null ? "–" : show(v)}</b>
            <span>
              {k}
              {v != null && u != null ? <span style={{ color: "#8a4a27" }}>{gap(Math.abs(v - u)).match(/^0(\.0|s)?$/) ? "as usual" : signed(v - u, gap)}</span> : null}
            </span>
          </div>
        ))}
      </div>
      {before.length >= 2 ? <div className="bkSub">Small numbers are against your average for this bean.</div> : null}
      {traces.length ? (
        <div style={{ marginTop: 8 }}>
          <CurvePlot
            traces={traces}
            unit={r.unit || "W"}
            h={190}
            shades={seen.length > 1 && notes ? seen.map((o) => ({ from: o.t, c: SHADES[o.shade!].c })) : undefined}
          />
          <div className="bkKey">
            {traces.map((t) => (
              <span key={t.id}>
                <i style={{ background: t.c }} />
                {t.id === "usual" ? `Your usual, ${many(before.length, "roast")}` : t.id === "prior" ? `${t.name}, the last time you roasted this` : t.name}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      <Fresh />
    </>
  );
}

/** One thing the journal has worked out, and always another behind it. */
function Fresh() {
  const { st, set } = useStore();
  const now = useNow();
  const hand = useMemo(() => deal(findings(st.roasts, now), st.roasts.length), [st.roasts, now]);
  const [i, setI] = useState(0);
  if (!hand.length) return null;
  const f = hand[i % hand.length];
  return (
    <Part h="Worked out from your log" right={<span style={{ fontSize: 13, color: "#5f564a" }}>{(i % hand.length) + 1} of {hand.length}</span>}>
      <div className="bkCard cjIn" key={f.key} aria-live="polite">
        <h3>{f.title}</h3>
        <div className="bkSub">{f.why}</div>
        <Shown f={f} />
        {f.pair ? (
          <button className="bkLink" style={{ marginBottom: -10 }} onClick={() => set({ page: "Curves", curves: { mode: "roasts", bean: f.pair![0].beanName, picked: f.pair!.map((r) => r.id) } })}>
            Compare {tag(f.pair[0])} and {tag(f.pair[1])}
          </button>
        ) : null}
      </div>
      {hand.length > 1 ? (
        <button className="bkLink" onClick={() => setI(i + 1)}>
          Show me another
        </button>
      ) : null}
    </Part>
  );
}

function Shown({ f }: { f: Finding }) {
  if (f.bars) return <Bars h={112} c={INKS[0]} bars={f.bars.map((b, k) => ({ key: k, label: b.label, v: b.v, show: b.show }))} />;
  if (f.ticks)
    return (
      <div className="bkTicks" aria-hidden="true">
        {f.ticks.map((t, k) => (
          <i key={k} data-on={t.on} />
        ))}
      </div>
    );
  if (f.pair) return <CurvePlot h={130} unit={f.pair[0].unit || "W"} traces={linesOf(f.pair).map((l, k) => ({ id: l.r.id, name: tag(l.r), c: INKS[k], pts: l.pts, fc: l.fc }))} />;
  return null;
}
