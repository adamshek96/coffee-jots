import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { CoffeeBag } from "../components/CoffeeBag";
import { SingleBean } from "../components/objects";
import { bagArtFor } from "../lib/bagArt";
import type { PageName } from "../lib/book";
import { haptic } from "../lib/haptics";
import { callName, deal, findings, many, said, tag } from "../lib/progress";
import { useStore } from "../store";
import "../components/book/book.css";
import { Big, ChangeArt, FirstArt, openBook, Stars, Top } from "./parts";
import { useCta, useMoment } from "./useMoment";

interface Ch { h: string; p: string; art: ReactNode; detail?: [string, PageName, object?] }

/** C. Your progress leads: the passport told in four plain pages, each with its charts behind it. */
export function Story() {
  const m = useMoment();
  const { st, set } = useStore();
  const [at, setAt] = useState(0);
  const [drag, setDrag] = useState(0);
  const from = useRef<number | null>(null);
  const all = m.roasts;
  const p = m.plan;
  const rated = all.filter((r) => r.rating);
  const good = rated.filter((r) => r.rating! >= 4);
  const best = [...rated].sort((a, b) => b.rating! - a.rating! || b.createdAt - a.createdAt)[0];
  useEffect(() => setAt(0), [m.kind === "new"]);

  const ch: Ch[] = [];
  if (!all.length)
    ch.push(
      { h: "This is the story of your coffee.", p: "It's blank for now. Every roast you log adds to it, and it tells you how to make the next one better.", art: <div className="cBeans">{Array.from({ length: 24 }, (_, i) => <i key={i} />)}</div> },
      { h: "A roast is four taps.", p: "Tap when each thing happens. Jots keeps the time and the heat.", art: <FirstArt /> },
      { h: "Then it gets personal.", p: "Taste it, give it stars, and the next page is what to change. You only need one roast to start.", art: <div className="cGold">★★★★★</div> },
    );
  else {
    ch.push({
      h: `${good.length} of your ${rated.length} roasts were really good.`,
      p: "Every bean is a roast, oldest first. The bright ones got 4★ or more.",
      art: <div className="cBeans" role="img" aria-label={`${good.length} of ${rated.length} at 4 stars or better`}>{all.slice(-48).map((r, i) => <span key={r.id} className="cPop" style={{ animationDelay: i * 18 + "ms", opacity: (r.rating || 0) >= 4 ? 1 : 0.34 }}><SingleBean size={38} color={(r.rating || 0) >= 5 ? "#D9A32E" : (r.rating || 0) >= 4 ? "#B4532A" : "#7d7060"} /></span>)}</div>,
      detail: ["See every score", "Scores"],
    });
    if (best && best.id !== m.last!.id)
      ch.push({
        h: `You haven't topped ${tag(best)} yet.`,
        p: `${callName(best)}, ${best.rating}★, ${many(all.length - 1 - all.indexOf(best), "roast")} ago.${said(best) ? ` You wrote: “${said(best)}”` : ""}`,
        art: <div style={{ height: 210 }}>{at === 1 ? <CoffeeBag art={bagArtFor(st.settings.profile, best)} height={210} reach={1.3} face="back" label={`The bag for ${tag(best)}`} /> : null}</div>,
        detail: ["Lay its curve over your latest", "Curves", { mode: "roasts", bean: null, picked: [best.id, m.last!.id] }],
      });
    const f = deal(findings(all, Date.now()), all.length).find((x) => x.key.startsWith("tag"));
    if (f?.ticks)
      ch.push({ h: `${f.key.slice(3)} keeps getting in the way.`, p: `It came up on ${f.ticks.filter((t) => t.on).length} of your last ${f.ticks.length} roasts.`, art: <div className="cTen">{f.ticks.map((t, i) => <i key={i} data-on={t.on} style={{ animationDelay: i * 50 + "ms" }} className="cPop" />)}</div>, detail: ["See all your tags", "Scores"] });
    if (m.kind === "taste") ch.push({ h: `How was ${tag(m.last!)}?`, p: "Your answer writes the last page.", art: <div style={{ paddingTop: 40 }}><Stars r={m.last!} /></div> });
    else if (p) ch.push({ h: `So next time, ${p.short}.`, p: p.doThis.replace("Start gentler. ", "") + " " + p.why, art: <ChangeArt plan={p} h={160} />, detail: ["See the full curve", "Curves", { mode: "roasts", bean: p.last.beanName, picked: [p.last.id] }] });
  }
  const i = Math.min(at, ch.length - 1);
  const turn = (k: number) => {
    if (k < 0 || k >= ch.length || k === i) return;
    haptic("detent");
    setAt(k);
  };
  const lastPage = i === ch.length - 1;
  const go = m.roast;
  useCta(lastPage ? (m.kind === "live" ? "Resume" : m.kind === "taste" ? "Rate" : "Roast") : "Flip", () => (lastPage ? (m.kind === "taste" ? document.querySelector<HTMLElement>(".cStars button")?.focus() : go()) : turn(i + 1)));
  const end = () => {
    if (Math.abs(drag) > 0.16) turn(i + (drag < 0 ? 1 : -1));
    from.current = null;
    setDrag(0);
  };
  return (
    <>
      <Top />
      <div className="book cBook" onPointerDown={(e) => { if (!(e.target as Element).closest("canvas,.cStars")) from.current = e.clientX; }} onPointerMove={(e) => { if (from.current != null && Math.abs(e.clientX - from.current) > 9) setDrag((e.clientX - from.current) / e.currentTarget.clientWidth); }} onPointerUp={end} onPointerLeave={end} onPointerCancel={() => { from.current = null; setDrag(0); }} onClickCapture={(e) => { if (Math.abs(drag) > 0.03) e.stopPropagation(); }}>
        {ch.map((c, k) => {
          const pull = k === i && drag < 0 && !lastPage ? drag : k === i - 1 && drag > 0 ? drag - 1 : null;
          return (
            <div key={k} className="leaf" data-live={k === i ? "" : undefined} {...{ inert: k === i ? undefined : "" }} style={{ zIndex: ch.length - k, transform: `rotateY(${pull != null ? pull * 150 : k < i ? -150 : 0}deg)`, visibility: Math.abs(k - i) <= 1 ? "visible" : "hidden", transition: pull != null ? "none" : "transform 540ms cubic-bezier(.4,.1,.2,1), visibility 540ms" }}>
              <div className="cPage">
                <h1 className="cH">{c.h}</h1>
                <p className="cP">{c.p}</p>
                <div className="art">{c.art}</div>
                {c.detail ? <button className="cText" onClick={() => { set({ page: c.detail![1], ...(c.detail![2] ? { curves: c.detail![2] as never } : {}) }); openBook(); }}>{c.detail[0]}</button> : null}
              </div>
            </div>
          );
        })}
      </div>
      <div className="cDots">
        {ch.map((_, k) => <button key={k} aria-label={`Page ${k + 1}`} aria-current={k === i} onClick={() => turn(k)}><i /></button>)}
      </div>
      {m.kind === "taste" && p ? <p className="cQuiet">Rate {tag(m.last!)} on the last page to set up {p.next}.</p> : <Big go={go}>{m.kind === "live" ? "Back to your roast" : p ? `Roast ${p.next}: ${p.short}` : "Log your first roast"}</Big>}
    </>
  );
}
