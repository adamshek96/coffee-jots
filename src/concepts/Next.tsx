import { useState } from "react";
import { MiniBag } from "../components/MiniBag";
import { callName, many, tag } from "../lib/progress";
import { originStamps } from "../lib/calc";
import { useStore } from "../store";
import { Big, ChangeArt, FirstArt, named, openBook, Stars, Top } from "./parts";
import { useTry } from "./state";
import { useCta, useMoment } from "./useMoment";

/** A. The goal leads: one roast to make, one thing to change. */
export function Next() {
  const m = useMoment();
  const { st, set } = useStore();
  const t = useTry();
  const [pick, setPick] = useState(false);
  const live = m.kind === "live";
  const label = live ? "Resume" : "Roast";
  useCta(m.kind === "taste" ? "Rate" : label, () => (m.kind === "taste" ? document.querySelector<HTMLElement>(".cStars button")?.focus() : m.roast()));

  if (m.kind === "new" || !m.plan || !m.last)
    return (
      <>
        <Top />
        <h1 className="cH">Make every roast better than the last.</h1>
        <p className="cP">Jots remembers what you did, then gives you one thing to change next time. Logging a roast takes four taps.</p>
        <FirstArt />
        <Big go={m.roast}>{live ? "Back to your roast" : "Log your first roast"}</Big>
        <p className="cQuiet">Already roasted some? Bring them in from a backup behind your photo.</p>
      </>
    );

  if (m.kind === "taste")
    return (
      <>
        <Top />
        <h1 className="cH">How was {tag(m.last)} in the cup?</h1>
        <p className="cP">{callName(m.last)}. Your answer decides what to change in {m.plan.next}.</p>
        <div style={{ display: "grid", placeItems: "center", margin: "26px 0 18px" }}><MiniBag r={m.last} w={118} /></div>
        <Stars r={m.last} />
        <Peek />
      </>
    );

  const p = m.plan;
  const gave = t.stars[p.last.id] || p.last.rating;
  const side =
    m.kind === "brew" ? { text: `${named(m.about!)} is ready to brew`, go: () => m.brew(m.about!), cta: "Brew" } : m.kind === "rest" ? { text: `${tag(m.about!)} rests ${many(m.wait, "more day")}`, go: () => set({ screen: "bags" }), cta: "Bags" } : null;
  return (
    <>
      <Top />
      <h1 className="cH">Make {p.next} better than {tag(p.last)}.</h1>
      <button className="cBean" aria-expanded={pick} onClick={() => setPick(!pick)}>
        {callName(p.last)}{gave ? `, ${gave}★ last time` : ""} <span>{pick ? "Close" : "Change"}</span>
      </button>
      {pick ? (
        <div className="cRow noScrollbar">
          {m.hopper.cards.filter((c) => c.roasts.length).map((c) => (
            <button key={c.bean.id} aria-pressed={c.bean.name === p.last.beanName} onClick={() => { set({ hopperBean: c.bean.id, hopperFollow: null }); setPick(false); }}>
              {callName({ beanName: c.bean.name, origin: c.bean.origin })}
            </button>
          ))}
        </div>
      ) : null}
      <ChangeArt plan={p} key={p.last.id} />
      <h2 className="cDo">{p.doThis}</h2>
      <p className="cP" style={{ marginTop: 6 }}>{p.why}</p>
      <Big go={m.roast}>{live ? "Back to your roast" : `Roast ${p.next}`}</Big>
      {side ? (
        <button className="cSide" onClick={side.go}>{side.text}<b>{side.cta}</b></button>
      ) : null}
      <Peek />
    </>
  );

  function Peek() {
    return (
      <button className="cPeek" onClick={openBook}>
        <span className="tabs">{["#a9613a", "#1f4f82", "#575618", "#7a4e2e", "#4a4338"].map((c) => <i key={c} style={{ background: c }} />)}</span>
        <span className="cover">
          <b>Your passport</b>
          <span>{many(st.roasts.length, "roast")}, {many(originStamps(st.roasts).length, "country", "countries")}, every chart</span>
        </span>
      </button>
    );
  }
}
