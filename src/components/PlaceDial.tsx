import { brewsOf, isSteeping, newBrew, steepStatus } from "../lib/brew";
import { nextPage } from "../lib/book";
import { PLACES, placeOf, waiting } from "../lib/nav";
import type { Waiting } from "../lib/nav";
import { counter } from "../lib/shelf";
import { useStore } from "../store";
import { useNow } from "./brew";
import { Dial } from "./Dial";
import { useHopper } from "./Hopper";

/** Opens the screen where a waiting thing gets done. */
export function useWaiting(): (w: Waiting) => void {
  const { st, set } = useStore();
  return (w) =>
    w.brewId
      ? set({ screen: "brew", brewId: w.brewId, brewOpen: "finish" })
      : set({ screen: "brewEdit", brewDraft: newBrew(st.roasts, st.brews, w.roastId), brewId: null });
}

/** The way around the app. Press does whatever the place in front of you is for. */
export function PlaceDial() {
  const { st, set, startRoast } = useStore();
  const now = useNow();
  const go = useWaiting();
  const hopper = useHopper();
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

  if (i < 0) return null;
  return (
    <Dial
      name="Places"
      stops={PLACES.map((p) => p.name)}
      at={i}
      onTurn={(k) => set({ screen: PLACES[k].screen })}
      dots={PLACES.map((p) => waits.some((w) => w.place === p.screen))}
      cap={cap}
      onPress={onPress}
    />
  );
}
