import { useRef } from "react";
import { brewsOf, isSteeping, newBrew, steepStatus } from "../lib/brew";
import { nextPage } from "../lib/book";
import { between } from "../lib/feel";
import { haptic } from "../lib/haptics";
import { PLACES, placeOf, waiting } from "../lib/nav";
import type { Waiting } from "../lib/nav";
import { counter } from "../lib/shelf";
import { useTry } from "../concepts/state";
import { useStore } from "../store";
import { useNow } from "./brew";
import { useHopper } from "./Hopper";
import { PlaceIcon } from "./PlaceIcon";
import { useTurn } from "./useTurn";

/** Opens the screen where a waiting thing gets done. */
export function useWaiting(): (w: Waiting) => void {
  const { st, set } = useStore();
  return (w) =>
    w.brewId
      ? set({ screen: "brew", brewId: w.brewId, brewOpen: "finish" })
      : set({ screen: "brewEdit", brewDraft: newBrew(st.roasts, st.brews, w.roastId), brewId: null });
}

/** Where the pointer aims for each place, and the middle of each place's column. */
const AIMS = [-72, -30, 30, 72];
const KNOB = 80;
const MIDS = [0.125, 0.375, 0.625, 0.875];
const PAST = [0, 0, KNOB, KNOB];
/** Finger travel per place, in px. */
const STEP = 50;

/**
 * The way around the app: the popper's knob set into a bar. Slide along any of
 * it to turn, tap a place to go straight there, press the knob to do whatever
 * the place in front of you is for.
 */
export function PlaceDial() {
  const { st, set, startRoast } = useStore();
  const now = useNow();
  const go = useWaiting();
  const hopper = useHopper();
  const t = useTry();
  const place = placeOf(st.screen);
  const waits = waiting(st.roasts, st.brews, now);
  const i = PLACES.findIndex((p) => p.screen === place);

  const brew = (roastId?: string): [string, () => void] =>
    st.roasts.length
      ? ["Brew", () => set({ screen: "brewEdit", brewDraft: newBrew(st.roasts, st.brews, roastId), brewId: null })]
      : roast;
  const roast: [string, () => void] = ["Roast", () => startRoast()];

  const act = (): [string, () => void] => {
    // Beans in the machine outrank everything else on the page.
    if (st.screen === "learn" && t.cta) return [t.cta.label, t.cta.go];
    if (st.active) return ["Resume", () => set({ screen: "live" })];
    if (st.screen === "detail") {
      const b = brewsOf(st.brews, st.detailId || "")[0];
      if (b && isSteeping(b) && steepStatus(b, now).ready)
        return ["Finish", () => set({ screen: "brew", brewId: b.id, brewOpen: "finish" })];
      if (b && !isSteeping(b) && !b.tastings?.length)
        return ["Taste", () => set({ screen: "brew", brewId: b.id, brewOpen: "taste" })];
      return brew(st.detailId || undefined);
    }
    if (st.screen === "home") return ["Go", hopper.go];
    // The bag you've picked up, not whichever one is due.
    const out = counter(st.roasts, st.brews, now);
    if (st.screen === "bags") return brew((out.find((b) => b.r.id === st.bagId) || out[0])?.r.id);
    const w = waits.find((x) => x.place === place);
    if (w) return [w.cta, () => go(w)];
    if (st.screen === "learn" && st.roasts.length) return ["Flip", () => set({ page: nextPage(st.page) })];
    if (st.screen === "brews") return brew(out[0]?.r.id);
    return roast;
  };
  const [cap, onPress] = act();

  const box = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const visit = (k: number) => {
    // From a page inside a place, its own name leads back out to it.
    if (PLACES[k] && PLACES[k].screen !== st.screen) set({ screen: PLACES[k].screen });
  };
  const turn = useTurn({
    box,
    count: PLACES.length,
    at: Math.max(0, i),
    step: STEP,
    feel: st.settings.feel || "crack",
    onTurn: (k) => set({ screen: PLACES[k].screen }),
    onTap: (x, y) => {
      const r = knob.current!.getBoundingClientRect();
      if (Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) <= r.width / 2 + 3) return onPress();
      haptic("detent");
      const b = box.current!.getBoundingClientRect();
      const col = (b.width - KNOB) / 4;
      const at = x - b.left;
      visit(at < b.width / 2 ? Math.min(1, Math.floor(at / col)) : Math.max(2, Math.floor((at - KNOB) / col)));
    },
  });

  if (i < 0) return null;
  const p = turn.p ?? i;
  const mid = between(MIDS, p);
  return (
    <nav className="bar" aria-label="Places">
      <div className="barBox" ref={box} {...turn.on} data-turning={turn.p != null || undefined}>
        <i className="barMark" style={{ left: `calc((100% - ${KNOB}px) * ${mid} + ${between(PAST, p)}px)` }} />
        {PLACES.map((pl, k) => {
          const due = waits.some((w) => w.place === pl.screen);
          return (
            <button
              key={pl.screen}
              className="barStop"
              style={{ order: k < 2 ? 0 : 2 }}
              aria-current={k === i ? "page" : undefined}
              aria-label={due ? pl.name + ", something is waiting" : undefined}
              // Fingers and mice are read by the bar, so this is for keyboards.
              onClick={(e) => e.detail === 0 && visit(k)}
            >
              <PlaceIcon place={pl.screen} on={k === i} />
              <span>{k === 0 && t.which !== "C" ? "Today" : pl.name}</span>
              {due ? <i /> : null}
            </button>
          );
        })}
        <div
          ref={knob}
          className="barKnob"
          data-held={turn.held || undefined}
          role="slider"
          tabIndex={0}
          aria-label={`Places. Press for ${cap}`}
          aria-valuemin={1}
          aria-valuemax={PLACES.length}
          aria-valuenow={i + 1}
          aria-valuetext={PLACES[i].name}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowDown") visit(i - 1);
            else if (e.key === "ArrowRight" || e.key === "ArrowUp") visit(i + 1);
            else if (e.key === "Enter" || e.key === " ") onPress();
            else return;
            e.preventDefault();
          }}
        >
          <div className="barGrip" style={{ transform: `rotate(${between(AIMS, p)}deg)` }}>
            <i />
          </div>
          <div className="barCap">{cap}</div>
        </div>
      </div>
    </nav>
  );
}
