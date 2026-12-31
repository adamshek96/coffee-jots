/**
 * Haptics, written as rhythm.
 *
 * Two engines, because the platforms are nowhere near equal:
 *
 *  - `navigator.vibrate` (Chrome and Firefox on Android) takes a real pattern,
 *    with a duration per buzz.
 *  - WebKit has no vibrate API at all — and on iPhone that means every browser,
 *    Safari and Chrome alike, since iOS puts them all on WebKit. The only lever
 *    is a side effect: Safari 17.4+ plays a system haptic whenever an
 *    `<input type="checkbox" switch>` toggles. Until iOS 26.5 a script could
 *    keep one off-screen and click it. Since 26.5 only a real finger on a real
 *    switch counts, so anything that has to be felt puts an invisible switch
 *    under the finger: `TickLayer` for a tap, `DetentSwitch` for a turn. The
 *    off-screen one stays for older iPhones and for beats nobody touched
 *    (`ghost`, `done`), which newer ones play silently.
 *
 * That second engine has exactly one tap at one fixed strength. So the
 * vocabulary below is spelled in counts and gaps rather than intensities —
 * the one dimension both engines can speak. Android also varies duration
 * because it can, but no meaning rests on being able to feel that.
 *
 * The scarcity is the reason this file is a closed vocabulary rather than a
 * `buzz(ms)` anyone can call: with a single tap to spend on iPhone, every
 * extra place that spends it makes the milestone tap mean less.
 */

/** Cumulative offsets in ms (`at`) and an Android vibrate pattern (`buzz`). */
const PATTERNS = {
  /** The dial passing a stop. Lighter than anything else here, so a turn never
      feels like something was logged. On iPhone the switch under the knob
      makes this one, so there's nothing to play. */
  detent: { at: [], buzz: [8] },
  /** The same, landing with two taps close enough to read as one thunk. */
  land: { at: [], buzz: [14, 24, 22] },
  /** Between stops. */
  grain: { at: [], buzz: [4] },
  /** An observation noted. Android-only: during first crack you tap "rolling
      crackle" over and over, and on iPhone those would be indistinguishable
      from milestone confirmations at the moment you most need to trust one. */
  tick: { at: [], buzz: [12] },
  /** A milestone logged. The workhorse, and deliberately unvarying — sameness
      is what lets it become muscle memory. */
  mark: { at: [0], buzz: [28] },
  /** Beans in. Everything downstream is measured from this instant, so it
      lands heavier than a plain confirmation. */
  charge: { at: [0, 70], buzz: [22, 60, 34] },
  /** First crack: two tight taps, shaped like the sound. */
  crack: { at: [0, 45], buzz: [16, 38, 16] },
  /** Drop. Three, slowing — the heaviest thing here, because it can't be
      taken back. */
  drop: { at: [0, 60, 150], buzz: [42, 55, 30, 70, 20] },
  /** The batch you're chasing reached this marker. Spaced wide so it reads as
      someone else's roast rather than a confirmation of your own. */
  ghost: { at: [0, 190], buzz: [18, 190, 18] },
  /** A new country in the passport, timed to the stamp landing. */
  stamp: { at: [0, 30, 60], buzz: [55] },
  /** Cooling finished while you were off grinding. */
  done: { at: [0, 70, 180], buzz: [18, 70, 28, 105, 44] },
} as const;

export type Haptic = keyof typeof PATTERNS;

let enabled = true;
let node: HTMLLabelElement | null = null;
let timers: ReturnType<typeof setTimeout>[] = [];

/** Does this browser have the switch control whose toggle WebKit taps on? */
const hasSwitch = (): boolean =>
  typeof document !== "undefined" && "switch" in document.createElement("input");

const hasVibrate = (): boolean =>
  typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

/**
 * The off-screen switch. It has to stay in the layout tree — `display: none`
 * removes it and the toggle stops producing anything — so it hides by being a
 * transparent, untouchable pixel instead.
 */
function switchNode(): HTMLLabelElement | null {
  if (node || typeof document === "undefined") return node;
  const id = "cj-haptic-switch";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.id = id;
  input.tabIndex = -1;
  const label = document.createElement("label");
  label.htmlFor = id;
  const hide = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;";
  input.style.cssText = hide;
  label.style.cssText = hide;
  input.setAttribute("aria-hidden", "true");
  label.setAttribute("aria-hidden", "true");
  document.body.append(input, label);
  node = label;
  return node;
}

/** When a real switch last ticked under a finger, so nothing taps twice. */
let feltAt = -Infinity;
export const felt = (): void => void (feltAt = performance.now());

const tapOnce = (): void => void switchNode()?.click();

/** Play one of the named patterns. Silent where the platform can't. */
export function haptic(name: Haptic): void {
  if (!enabled) return;
  for (const t of timers) clearTimeout(t);
  timers = [];
  const p = PATTERNS[name];

  if (hasVibrate()) {
    try {
      navigator.vibrate([...p.buzz]);
    } catch {
      /* refused — nothing to fall back to */
    }
    return;
  }

  if (!hasSwitch() || p.at.length === 0) return;
  // A switch under the finger has just played the first tap itself.
  // Otherwise it goes out synchronously: WebKit is far more willing to
  // produce one inside the gesture that asked for it than off a timer.
  if (performance.now() - feltAt > 80) tapOnce();
  for (let i = 1; i < p.at.length; i++) timers.push(setTimeout(tapOnce, p.at[i]));
}

export function setHapticsEnabled(on: boolean): void {
  enabled = on;
  // Build the node while we're likely still inside a user gesture.
  if (on) switchNode();
}

/** Whether this browser can produce anything at all. */
export const hapticsAvailable = (): boolean => hasVibrate() || hasSwitch();

/** iPhone and iPad: touch, the switch control, and no vibrate to use instead. */
export const needsRealSwitch = (): boolean =>
  enabled && !hasVibrate() && hasSwitch() && navigator.maxTouchPoints > 0;

const realSwitch = (): HTMLInputElement => {
  const el = document.createElement("input");
  el.type = "checkbox";
  el.setAttribute("switch", "");
  el.setAttribute("aria-hidden", "true");
  el.tabIndex = -1;
  el.className = "feltSwitch";
  return el;
};

/** WebKit starts following a finger on a switch once it has rested this long. */
const HELD_MS = 200;
/** Closer than this and two taps blur, or the second is dropped. */
const GAP_MS = 34;
/** A tap that couldn't play this soon after its moment is better not played. */
const STALE_MS = 140;
/** Far enough either side that only a deliberate move crosses the middle. */
const SIDE = 700;

/**
 * A switch that ticks on demand while a finger drags.
 *
 * WebKit plays the system tap each time a dragging finger crosses the middle
 * of a switch, and iOS 26.5 left that path alone. So the switch sits under the knob, and for every tap it jumps to the
 * finger's other side: the finger has crossed it, and the phone taps. The tap
 * is always the same one, but there can be as many as the finger has moves.
 *
 * Two quirks of WebKit's CheckboxSwitch shape this. It only follows the finger
 * after a 200ms hold, so a stop passed sooner ticks as soon as that's up. And
 * it remembers the first touch it ever saw, so each touch gets a new switch.
 */
export class DetentSwitch {
  private el: HTMLInputElement | null = null;
  /** Clips the switch, so jumping sideways can't widen the page under it. */
  private box = document.createElement("span");
  private startX = 0;
  private startAt = 0;
  private flips = 0;
  private owed = 0;
  private owedAt = 0;
  private lastAt = 0;

  constructor(
    private host: HTMLElement,
    /** A tap that never turned. The phone has already ticked for it. */
    private onTap: () => void,
  ) {
    this.box.className = "tickLayer";
    host.append(this.box);
    this.fresh();
  }

  private fresh() {
    this.el?.remove();
    const el = realSwitch();
    this.flips = 0;
    this.owed = 0;
    el.addEventListener("touchstart", (e) => {
      const t = e.targetTouches[0];
      this.startX = t.clientX - el.getBoundingClientRect().left;
      this.startAt = performance.now();
    }, { passive: true });
    el.addEventListener("touchmove", (e) => this.follow(e.targetTouches[0]), { passive: true });
    // After WebKit's own handling of the release, which is what ticks on a tap.
    const done = () => setTimeout(() => this.el === el && this.fresh(), 0);
    el.addEventListener("touchend", done);
    el.addEventListener("touchcancel", done);
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      felt();
      this.onTap();
    });
    this.box.append(el);
    this.el = el;
  }

  private follow(t: Touch | undefined) {
    const el = this.el;
    if (!el || !t || performance.now() - this.startAt < HELD_MS + 30) return;
    const now = performance.now();
    // The first one waits out the hold; after that, late is worse than never.
    if (this.flips && now - this.owedAt > STALE_MS) this.owed = 0;
    if (this.owed && now - this.lastAt >= GAP_MS) {
      this.owed--;
      this.lastAt = now;
      this.flips++;
      felt();
    }
    const at = this.flips === 0 ? this.startX : this.flips % 2 ? SIDE : -SIDE;
    el.style.left = t.clientX - at - this.host.getBoundingClientRect().left + "px";
    // WebKit reads the switch's position from the last layout, so force one.
    el.getBoundingClientRect();
  }

  /** Tick on the finger's next move, or its next `n` moves. */
  tick(n = 1) {
    // A tooth passed mid-thunk doesn't cut the thunk short.
    this.owed = Math.max(this.owed, n);
    this.owedAt = performance.now();
  }

  destroy() {
    this.box.remove();
    this.el = null;
  }
}
