import { useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useNow } from "../components/brew";
import { levelColor, SingleBean } from "../components/objects";
import { useWaiting } from "../components/PlaceDial";
import { Stamp } from "../components/Stamp";
import { avg, curveFor, fmt, originStamps, stampify } from "../lib/calc";
import { C } from "../lib/constants";
import { haptic } from "../lib/haptics";
import { waiting } from "../lib/nav";
import { useStore } from "../store";
import type { Roast } from "../types";
import { callName, chapters, day, many, no, said } from "./data";
import type { Chapter } from "./data";

const LOOK: Record<Chapter["k"], [string, string]> = {
  first: ["#575618", "#F4F1E9"],
  travel: ["#EFEBE1", "#241D16"],
  found: ["#94512F", "#F4F1E9"],
  best: ["#241D16", "#F4F1E9"],
  quiet: ["#C4BCAC", "#241D16"],
  since: ["#3B4A6B", "#F4F1E9"],
  next: ["#EFEBE1", "#241D16"],
};

let left = 0;

/** Direction three: the journal told as a story, one chapter at a time, in your own words. */
export function Story() {
  const { st } = useStore();
  const all = useMemo(() => chapters(st.roasts), [st.roasts]);
  const [i, setI] = useState(Math.min(left, all.length - 1));
  const x0 = useRef(0);
  // A swipe that ends where it began on a button still clicks it.
  const swiped = useRef(false);
  const tap = (n: number) => () => void (swiped.current || go(n));
  const go = (n: number) => {
    const k = Math.max(0, Math.min(all.length - 1, n));
    if (k !== i) haptic("detent");
    left = k;
    setI(k);
  };
  const c = all[i];
  if (!c) return <div className="cxSub">Your story starts with your first roast.</div>;
  const [bg, fg] = LOOK[c.k];
  const last = i === all.length - 1;
  return (
    <div
      className="story"
      style={{ "--bg": bg, "--fg": fg } as CSSProperties}
      onPointerDown={(e) => {
        x0.current = e.clientX;
        swiped.current = false;
      }}
      onPointerUp={(e) => {
        const d = e.clientX - x0.current;
        if (Math.abs(d) < 45) return;
        swiped.current = true;
        go(i + (d < 0 ? 1 : -1));
      }}
    >
      <div className="storyBars">
        {all.map((_, k) => (
          <i key={k} data-on={k <= i} />
        ))}
      </div>
      {i ? <button className="storyTap" aria-label="Chapter before" style={{ left: 0, width: "30%" }} onClick={tap(i - 1)} /> : null}
      {last ? null : <button className="storyTap" aria-label="Next chapter" style={{ right: 0, width: i ? "70%" : "100%" }} onClick={tap(i + 1)} />}
      <div key={i} className="scene cjIn">
        <Scene c={c} restart={() => go(0)} />
      </div>
    </div>
  );
}

function Words({ r, max = 100 }: { r: Roast; max?: number }) {
  const s = said(r, max);
  return s ? (
    <p style={{ fontSize: 17, fontWeight: 500 }}>
      “{s}”<span style={{ display: "block", fontSize: 14, fontWeight: 400, opacity: 0.85, marginTop: 5 }}>Your note on {no(r)}</span>
    </p>
  ) : null;
}

function Page({ when, h, art, children }: { when: string; h: string; art?: ReactNode; children?: ReactNode }) {
  return (
    <>
      <div className="when">{when}</div>
      <h2>{h}</h2>
      <div className="art">{art}</div>
      {children}
    </>
  );
}

function Scene({ c, restart }: { c: Chapter; restart: () => void }) {
  switch (c.k) {
    case "first":
      return (
        <Page
          when={day(c.r.createdAt)}
          h={`It started with ${callName(c.r)}`}
          art={
            <div className="cjDrop" style={{ alignSelf: "center" }}>
              <SingleBean size={190} color={levelColor(c.r.roastLevel)} />
            </div>
          }
        >
          <Words r={c.r} />
        </Page>
      );
    case "travel":
      return (
        <Page
          when={`${day(c.stamps[0].firstTs!)} to ${day(c.stamps[c.stamps.length - 1].firstTs!)}`}
          h={`Then you went traveling: ${many(c.stamps.length, "country", "countries")} in ${many(c.days, "day")}`}
          art={
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "2px 6px" }}>
              {c.stamps.slice(0, 6).map((s, k) => (
                <div key={s.origin} className="cjStamp" style={{ animationDelay: `${250 + k * 260}ms`, translate: `0 ${(k % 2) * 8}px` }}>
                  <Stamp s={stampify(s, k, Math.min(98, Math.floor((Math.min(window.innerWidth, 430) - 90) / 3)), false)} showDate />
                </div>
              ))}
            </div>
          }
        >
          <p>A new stamp every {many(Math.max(1, Math.round(c.days / (c.stamps.length - 1))), "day")}, give or take.</p>
        </Page>
      );
    case "found": {
      const n = c.of.length;
      const size = Math.min(34, 330 / Math.ceil(Math.sqrt(n * 1.7)));
      return (
        <Page
          when={`From ${day(c.r.createdAt)}`}
          h={`And then you met ${callName(c.r)}`}
          art={
            <div style={{ display: "flex", flexWrap: "wrap", gap: "7px 0" }}>
              {c.of.map((r, k) => (
                <i
                  key={r.id}
                  className="cjDot"
                  style={{ width: size, display: "grid", placeItems: "center", animationDelay: `${k * 28}ms` }}
                >
                  <i style={{ width: size - 9, height: size - 13, borderRadius: "50%", background: r.beanName === c.r.beanName ? "#F4F1E9" : "none", border: "2px solid #F4F1E9", opacity: r.beanName === c.r.beanName ? 1 : 0.5, rotate: "-18deg" }} />
                </i>
              ))}
            </div>
          }
        >
          <p>
            Every roast in order, with that one filled in. It's {c.n} of your {n}.
          </p>
        </Page>
      );
    }
    case "best": {
      const g = curveFor(c.r);
      return (
        <Page
          when={`${day(c.r.createdAt)}, batch ${c.r.batch || 1}`}
          h={c.only ? `Your only ${c.r.rating}★ so far` : `Your latest ${c.r.rating}★`}
          art={
            g ? (
              <div style={{ position: "relative", height: 150 }}>
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="cjReveal" style={{ width: "100%", height: "100%", display: "block", animationDuration: "1900ms" }} aria-hidden="true">
                  <path d={g.path} fill="none" stroke="#E7C15C" strokeWidth={3.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
                </svg>
                {c.r.events?.fc && g.fcX ? (
                  <div style={{ position: "absolute", top: 0, bottom: 0, left: g.fcX + "%", borderLeft: "1.5px dashed rgba(244,241,233,.6)" }}>
                    <span style={{ position: "absolute", bottom: 0, left: 7, fontSize: 13.5, whiteSpace: "nowrap" }}>First crack {fmt(c.r.events.fc.t)}</span>
                  </div>
                ) : null}
              </div>
            ) : null
          }
        >
          <Words r={c.r} />
        </Page>
      );
    }
    case "quiet":
      return (
        <Page
          when={`${day(c.from.createdAt)} to ${day(c.back.createdAt)}`}
          h={`Then it went quiet for ${many(c.days, "day")}`}
          art={
            <div style={{ display: "grid", gridTemplateColumns: "repeat(9, 1fr)", gap: 11, justifyItems: "center", alignItems: "center" }}>
              {Array.from({ length: Math.min(c.days - 1, 44) }, (_, k) => (
                <i key={k} className="cjDot" style={{ width: 9, height: 9, borderRadius: "50%", border: "1.6px solid #6B6154", animationDelay: `${k * 45}ms` }} />
              ))}
              <span className="cjDrop" style={{ animationDelay: `${Math.min(c.days, 45) * 45}ms` }}>
                <SingleBean size={38} color={levelColor(c.back.roastLevel)} />
              </span>
            </div>
          }
        >
          <Words r={c.back} max={60} />
        </Page>
      );
    case "since": {
      const beans = [...new Set(c.roasts.map(callName))];
      const good = c.roasts.filter((r) => (r.rating || 0) >= 4).length;
      return (
        <Page
          when={`Since ${day(c.roasts[0].createdAt)}`}
          h={`You came back curious: ${many(beans.length, "bean")} in ${many(c.roasts.length, "roast")}`}
          art={
            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              {beans.slice(0, 5).map((b, k) => {
                const rs = c.roasts.filter((r) => callName(r) === b);
                return (
                  <div key={b} className="cjIn" style={{ display: "flex", alignItems: "center", gap: 10, animationDelay: `${k * 110}ms` }}>
                    <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>{b}</span>
                    {rs.map((r) => (
                      <span key={r.id} style={{ width: 23, height: 17, borderRadius: "50%", rotate: "-18deg", border: "2px solid #F4F1E9", background: (r.rating || 0) >= 4 ? "#F4F1E9" : "none" }} />
                    ))}
                  </div>
                );
              })}
            </div>
          }
        >
          <p>{good ? `The filled ones made 4★. That's ${good} of ${c.roasts.length}, averaging ${avg(c.roasts.map((r) => r.rating).filter((x): x is number => !!x))?.toFixed(1)}★ overall.` : "None at 4★ yet."}</p>
        </Page>
      );
    }
    default:
      return <Next restart={restart} />;
  }
}

/** The story hands over: from here on you're the one asking. */
function Next({ restart }: { restart: () => void }) {
  const { st, set } = useStore();
  const go = useWaiting();
  const w = waiting(st.roasts, st.brews, useNow())[0];
  const stamps = originStamps(st.roasts);
  return (
    <>
      <div className="when">Today</div>
      <h2>What happens next is up to you</h2>
      <div className="up" style={{ marginTop: "auto" }}>
        {w ? (
          <button className="goRow" onClick={() => go(w)}>
            <span>
              {w.title}
              <small>{w.sub}</small>
            </span>
            →
          </button>
        ) : null}
        <button className="goRow" onClick={() => set({ screen: "passport" })}>
          <span>
            Open your passport
            <small>{many(stamps.length, "stamp")} so far</small>
          </span>
          →
        </button>
        <button className="goRow" onClick={() => set({ screen: "analytics" })}>
          <span>
            See every chart
            <small>Curves, phases, taste and heat</small>
          </span>
          →
        </button>
        <button className="goRow" onClick={restart}>
          Tell it again <span>↺</span>
        </button>
      </div>
    </>
  );
}
