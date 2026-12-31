import type { Screen } from "../store";
import type { Brew, Roast } from "../types";
import { isSteeping, readyAt, steepStatus } from "./brew";
import { counter } from "./shelf";

/** The places on the dial: what the journal says, then roast it, rest it, brew it. */
export const PLACES = [
  { screen: "learn", name: "Insights" },
  { screen: "home", name: "Roast" },
  { screen: "bags", name: "Bags" },
  { screen: "brews", name: "Brew" },
] as const satisfies { screen: Screen; name: string }[];

export type Place = (typeof PLACES)[number]["screen"];

export const isPlace = (s: Screen): s is Place => PLACES.some((p) => p.screen === s);

/** Pages that keep the dial on screen, and the place each belongs to. */
const INSIDE: Partial<Record<Screen, Place>> = {
  detail: "bags",
  beans: "bags",
  passport: "learn",
  analytics: "learn",
};

/** Null for forms and anything else that has its own button to finish with. */
export const placeOf = (s: Screen): Place | null => (isPlace(s) ? s : (INSIDE[s] ?? null));

// ---- the way back ----

/** Enough to put a screen back the way you left it, scroll and all. */
export interface Crumb {
  screen: Screen;
  y: number;
  detailId: string | null;
  compareId: string | null;
  brewId: string | null;
  shareKind: "roast" | "passport" | null;
  shareId: string | null;
}

export interface NavState extends Omit<Crumb, "y"> {
  /** Screens under this one, oldest first. Empty on a place. */
  trail: Crumb[];
  /** Where the current screen should be scrolled to when it appears. */
  openAt: number;
}

const crumb = (s: NavState, y: number): Crumb => ({
  screen: s.screen,
  y,
  detailId: s.detailId,
  compareId: s.compareId,
  brewId: s.brewId,
  shareKind: s.shareKind,
  shareId: s.shareId,
});

/** What `trail` and `openAt` become when `next` opens on top of `s`. */
export function pushed(s: NavState, next: Screen, y: number): Pick<NavState, "trail" | "openAt"> {
  // From a form, a place opens on top: the form is still half filled in.
  if (isPlace(next) && placeOf(s.screen)) return { trail: [], openAt: 0 };
  // Setup is the front door, not somewhere Back should lead.
  if (s.screen === "onboard") return { trail: [], openAt: 0 };
  return { trail: [...s.trail, crumb(s, y)], openAt: 0 };
}

/** Step back `n` screens. From a place there's nowhere to go, so it stays. */
export function popped(s: NavState, n = 1): Partial<NavState> {
  const to = s.trail[Math.max(0, s.trail.length - n)];
  if (!to) return isPlace(s.screen) ? {} : { screen: "home", trail: [], openAt: 0 };
  const { y, ...rest } = to;
  return { ...rest, trail: s.trail.slice(0, Math.max(0, s.trail.length - n)), openAt: y };
}

// ---- what's waiting ----

export interface Waiting {
  place: Place;
  title: string;
  sub: string;
  cta: string;
  roastId?: string;
  brewId?: string;
}

/** What the journal would point you at, most pressing first. */
export function waiting(roasts: Roast[], brews: Brew[], now: number): Waiting[] {
  const out: Waiting[] = brews
    .filter((b) => isSteeping(b) && steepStatus(b, now).ready)
    .sort((a, b) => readyAt(a)! - readyAt(b)!)
    .map((b) => {
      const r = roasts.find((x) => x.id === b.inputs[0]?.roastId);
      return {
        place: "brews" as const,
        title: r ? `B${r.batch || 1} brew is ready` : "Your brew is ready",
        sub: steepStatus(b, now).sub,
        cta: "Finish",
        brewId: b.id,
        roastId: r?.id,
      };
    });
  // One bag at most: a shelf of unbrewed coffee is not a to-do list.
  const bag = counter(roasts, brews, now).find((x) => x.state === "ready" && !x.brews.length);
  if (bag)
    out.push({
      place: "bags",
      title: `Brew B${bag.r.batch || 1} next`,
      sub: `${bag.r.beanName}, rested ${bag.day} days`,
      cta: "Brew",
      roastId: bag.r.id,
    });
  return out;
}
