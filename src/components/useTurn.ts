import { useEffect, useRef, useState } from "react";
import type { PointerEvent, RefObject } from "react";
import { LANDS, passes } from "../lib/feel";
import type { Feel } from "../lib/feel";
import { DetentSwitch, haptic, needsRealSwitch } from "../lib/haptics";

/** Sliding further than this is a turn; anything less was a tap. */
const SLOP = 7;

/**
 * Turning by sliding a finger sideways, with taps under it on the way.
 * A knob too small to go round with a thumb still turns this way.
 */
export function useTurn({
  box,
  count,
  at,
  step,
  feel,
  onTurn,
  onTap,
}: {
  box: RefObject<HTMLElement>;
  count: number;
  at: number;
  /** How far the finger goes per stop, in px. */
  step: number;
  feel: Feel;
  onTurn: (i: number) => void;
  onTap: (x: number, y: number) => void;
}) {
  const felted = useRef<DetentSwitch | null>(null);
  const drag = useRef<{ x: number; y: number; from: number; p: number; at: number; turned: boolean } | null>(null);
  const [p, setP] = useState<number | null>(null);
  const [held, setHeld] = useState(false);

  /** Set on release, so a tap acts once, whichever event gets there first. */
  const tap = useRef<{ t: ReturnType<typeof setTimeout>; x: number; y: number }>();
  const now = useRef({ onTap });
  now.current = { onTap };
  const fire = () => {
    const w = tap.current;
    if (!w) return;
    clearTimeout(w.t);
    tap.current = undefined;
    now.current.onTap(w.x, w.y);
  };

  const real = needsRealSwitch();
  useEffect(() => {
    if (!real || !box.current) return;
    // fire only touches refs, so the first one is as good as any.
    felted.current = new DetentSwitch(box.current, fire);
    return () => {
      felted.current?.destroy();
      felted.current = null;
    };
  }, [real]);
  useEffect(() => () => clearTimeout(tap.current?.t), []);

  const end = () => {
    const d = drag.current;
    drag.current = null;
    setP(null);
    setHeld(false);
    return d;
  };

  return {
    /** Where the turn has got to, in stops. Null at rest. */
    p,
    held,
    on: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.button || !e.isPrimary) return;
        // A touch is captured already, and taking it off the switch would silence it.
        if (e.pointerType !== "touch") e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, from: at, p: at, at, turned: false };
        setHeld(true);
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        if (!d.turned) {
          if (Math.abs(dx) <= SLOP) return;
          d.turned = true;
          setHeld(false);
          // Start from here, so the slop isn't jumped in one go.
          d.x = e.clientX;
          return;
        }
        const was = d.p;
        d.p = Math.max(-0.3, Math.min(count - 0.7, d.from + dx / step));
        setP(d.p);
        const i = Math.max(0, Math.min(count - 1, Math.round(d.p)));
        if (i !== d.at) {
          d.at = i;
          felted.current?.tick(LANDS[feel]);
          haptic(LANDS[feel] > 1 ? "land" : "detent");
          onTurn(i);
        } else if (passes(feel, was, d.p)) {
          felted.current?.tick();
          haptic("grain");
        }
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        const d = end();
        if (!d || d.turned) return;
        // On iPhone the tick comes with the click that follows. Acting now could
        // take the bar off screen before it lands, so the click gets first refusal.
        tap.current = { x: d.x, y: d.y, t: setTimeout(fire, felted.current && e.pointerType === "touch" ? 120 : 0) };
      },
      onPointerCancel: () => void end(),
    },
  };
}
