/** The pages of the passport, in the order they turn. */
export const PAGES = [
  { name: "Now", c: "#A9613A" },
  { name: "Curves", c: "#1F4E80" },
  { name: "Progress", c: "#575618" },
  { name: "Places", c: "#7A5230" },
  { name: "Phases", c: "#94512F" },
  { name: "Scores", c: "#3B4A6B" },
  { name: "Beans", c: "#4A6B3B" },
  { name: "Tray", c: "#4E4639" },
] as const;

export type PageName = (typeof PAGES)[number]["name"];

export const pageAt = (p: PageName) => PAGES.findIndex((x) => x.name === p);
/** Off the last page and back to the first, so the knob always has somewhere to go. */
export const nextPage = (p: PageName): PageName => PAGES[(pageAt(p) + 1) % PAGES.length].name;

export interface CurveView {
  mode: "typical" | "every" | "roasts" | "beans";
  /** Only this bean's roasts, or all of them. */
  bean: string | null;
  /** Roast ids or bean names being compared, in color order. */
  picked: string[];
}

/** As many lines as can still be told apart. */
export const MAX_PICKED = 4;
