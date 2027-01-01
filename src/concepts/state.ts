import { useSyncExternalStore } from "react";

/** Try-out controls and what the knob does on the front page. Not for merge. */
export type Which = "A" | "B" | "C";
export type Mode = "today" | "new" | "rest" | "brew" | "taste";
interface S {
  which: Which;
  mode: Mode;
  /** The full passport is open. */
  book: boolean;
  /** Stars given in the try-out, by roast id. Never saved. */
  stars: Record<string, number>;
  cta: { label: string; go: () => void } | null;
}
let s: S = { which: "A", mode: "today", book: false, stars: {}, cta: null };
const subs = new Set<() => void>();
export const put = (p: Partial<S>) => {
  s = { ...s, ...p };
  subs.forEach((f) => f());
};
export const useTry = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => s);
