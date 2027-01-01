import { useStore } from "../store";
import { planFor } from "./plan";
import { useTry } from "./state";
import "./concepts.css";

/** The one change, still in sight once the beans are in. */
export function ThisTime() {
  const { st } = useStore();
  const t = useTry();
  const p = t.mode === "new" || !st.active ? null : planFor(st.roasts, st.active.beanName);
  return p ? <div className="cThis">{p.doThis}</div> : null;
}
