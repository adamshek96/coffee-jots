import { useEffect, useMemo, useRef } from "react";
import { useNow } from "../components/brew";
import { useHopper } from "../components/Hopper";
import { newBrew } from "../lib/brew";
import { waiting } from "../lib/nav";
import { oldestFirst } from "../lib/progress";
import { counter, restNeeded } from "../lib/shelf";
import { useStore } from "../store";
import type { Roast } from "../types";
import { planFor } from "./plan";
import { put, useTry } from "./state";

export type Kind = "new" | "live" | "rest" | "brew" | "taste" | "roast";

/** Where you are between one roast and the next, and what you'd do about it. */
export function useMoment() {
  const { st, set, startRoast } = useStore();
  const t = useTry();
  const now = useNow();
  const hopper = useHopper();
  const roasts = useMemo(() => (t.mode === "new" ? [] : oldestFirst(st.roasts)), [st.roasts, t.mode]);
  const last = roasts[roasts.length - 1] as Roast | undefined;
  const due = waiting(st.roasts, st.brews, now)[0];

  let kind: Kind = "roast";
  let about: Roast | undefined = last;
  if (st.active) kind = "live";
  else if (!last) kind = "new";
  else if (t.mode === "taste") kind = t.stars[last.id] ? "roast" : "taste";
  else if (t.mode !== "today") kind = t.mode as Kind;
  else if (due) {
    kind = "brew";
    about = roasts.find((r) => r.id === due.roastId) || last;
  } else {
    const b = counter(st.roasts, st.brews, now)[0];
    if (b?.state === "resting") (kind = "rest"), (about = b.r);
  }

  const bean = t.mode === "taste" ? last?.beanName : hopper.card?.bean.name;
  const plan = useMemo(() => (last ? planFor(roasts, roasts.some((r) => r.beanName === bean) ? bean! : last.beanName) : null), [roasts, bean, last]);
  const roast = () => (st.active ? set({ screen: "live" }) : t.mode === "new" ? startRoast() : hopper.go());
  const brew = (r: Roast) => set({ screen: "brewEdit", brewDraft: newBrew(st.roasts, st.brews, r.id), brewId: null });
  const day = about ? (t.mode === "rest" ? 1 : t.mode === "brew" ? restNeeded(about) + 1 : Math.max(0, Math.floor((now - (about.finishedAt || about.createdAt)) / 86400000))) : 0;
  const wait = about ? Math.max(1, restNeeded(about) - day) : 0;
  return { kind, about, plan, roasts, last, roast, brew, day, wait, hopper };
}
export type Moment = ReturnType<typeof useMoment>;

/** The button on the page and the knob under your thumb are the same button. */
export function useCta(label: string, go: () => void) {
  const fn = useRef(go);
  fn.current = go;
  useEffect(() => put({ cta: { label, go: () => fn.current() } }), [label]);
  useEffect(() => () => put({ cta: null }), []);
}
