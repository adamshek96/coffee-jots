import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import { DetentSwitch, felt, haptic, needsRealSwitch } from "../lib/haptics";
import { LANDS, passes, spotOf } from "../lib/feel";
import { aimAt, nearest, stopAngles, stopPos, turnBetween } from "../lib/knob";
import { useStore } from "../store";

/** Turning past this many degrees is a turn; anything less was a press. */
const PRESS_SLOP = 5;

/**
 * An invisible iOS switch laid over a control, so a tap on it is felt. Goes
 * beside the button inside a positioned box; the button stays underneath for
 * everyone else, and for VoiceOver and keyboards here too.
 */
export function TickLayer({ onTap }: { onTap: () => void }) {
  if (!needsRealSwitch()) return null;
  return (
    <span className="tickLayer">
      <input
        type="checkbox"
        // React has no type for WebKit's switch attribute yet.
        {...{ switch: "" }}
        aria-hidden="true"
        tabIndex={-1}
        className="feltSwitch"
        onClick={(e) => {
          e.stopPropagation();
          felt();
          onTap();
        }}
      />
    </span>
  );
}

/**
 * The popper's heat knob, full size for a live roast. Turn it to a stop, press
 * it for the next milestone. The stops are buttons too, so nothing depends on
 * being able to turn. `PlaceDial` is the small one that moves around the app.
 */
export function Dial({
  name,
  stops,
  at,
  onTurn,
  onSettle,
  cap,
  sub,
  onPress,
  numbers,
  above,
}: {
  name: string;
  stops: string[];
  at: number;
  onTurn: (i: number) => void;
  /** Let go after a turn, or picked a stop outright. */
  onSettle?: () => void;
  cap: string;
  sub?: string;
  onPress: () => void;
  numbers?: boolean;
  /** A line floating just over the stops. */
  above?: ReactNode;
}) {
  const feel = useStore().st.settings.feel || "crack";
  const angles = useMemo(() => stopAngles(stops.length), [stops.length]);
  const aims = useMemo(() => angles.map(aimAt), [angles]);
  const knob = useRef<HTMLDivElement>(null);
  const felted = useRef<DetentSwitch | null>(null);
  /** The turn under way: last angle, where the knob is, how far it's gone. */
  const drag = useRef<{ a: number; rot: number; moved: number; turned: boolean } | null>(null);
  const [rot, setRot] = useState<number | null>(null);

  const now = useRef({ at, onTurn, onSettle, onPress });
  now.current = { at, onTurn, onSettle, onPress };

  /** Set on release so a press fires once, whichever event gets there first. */
  const press = useRef<ReturnType<typeof setTimeout>>();
  const firePress = () => {
    if (press.current === undefined) return;
    clearTimeout(press.current);
    press.current = undefined;
    now.current.onPress();
  };

  const real = needsRealSwitch();
  useEffect(() => {
    if (!real || !knob.current) return;
    felted.current = new DetentSwitch(knob.current, firePress);
    return () => {
      felted.current?.destroy();
      felted.current = null;
    };
    // firePress only touches refs, so the first one is as good as any.
  }, [real]);
  useEffect(() => () => clearTimeout(press.current), []);

  const turnTo = (i: number) => {
    const next = Math.max(0, Math.min(stops.length - 1, i));
    if (!stops.length || next === now.current.at) return false;
    now.current.at = next;
    now.current.onTurn(next);
    return true;
  };
  const jump = (i: number) => {
    if (!turnTo(i)) return;
    haptic("detent");
    now.current.onSettle?.();
  };

  /** The knob's middle, read once per turn: the page changes under it meanwhile. */
  const mid = useRef({ x: 0, y: 0 });
  const angleOf = (e: PointerEvent) => {
    const dx = e.clientX - mid.current.x;
    const dy = e.clientY - mid.current.y;
    return (Math.atan2(dx, -dy) * 180) / Math.PI;
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button) return;
    // A touch is captured already, and taking it off the switch would silence it.
    if (e.pointerType !== "touch") e.currentTarget.setPointerCapture(e.pointerId);
    const r = knob.current!.getBoundingClientRect();
    mid.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    drag.current = { a: angleOf(e), rot: aims[at] ?? 0, moved: 0, turned: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !stops.length) return;
    const a = angleOf(e);
    const by = turnBetween(d.a, a);
    d.a = a;
    d.moved += Math.abs(by);
    const was = d.rot;
    d.rot = Math.max(aims[0] - 8, Math.min(aims[aims.length - 1] + 8, d.rot + by));
    if (d.moved <= PRESS_SLOP) return;
    setRot(d.rot);
    if (turnTo(nearest(aims, d.rot))) {
      d.turned = true;
      felted.current?.tick(LANDS[feel]);
      haptic(LANDS[feel] > 1 ? "land" : "detent");
    } else if (passes(feel, spotOf(aims, was), spotOf(aims, d.rot))) {
      felted.current?.tick();
      haptic("grain");
    }
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    setRot(null);
    if (!d) return;
    if (d.turned) now.current.onSettle?.();
    if (d.moved > PRESS_SLOP) return;
    // On iPhone the tick comes with the click that follows. Pressing now could
    // take the knob off screen before it lands, so give the click first refusal.
    press.current = setTimeout(firePress, felted.current ? 120 : 0);
  };

  return (
    <nav className="dial" aria-label={name}>
      <div className={"dialFade" + (above ? " tall" : "")} />
      <div className="dialAt">
        {above ? <div className="dialAbove">{above}</div> : null}
        <svg className="dialArc" viewBox="-195 -128 390 170" aria-hidden="true">
          {aims.map((a, i) => {
            const r = (a * Math.PI) / 180;
            return (
              <line
                key={i}
                x1={Math.sin(r) * 66}
                y1={-Math.cos(r) * 66}
                x2={Math.sin(r) * 74}
                y2={-Math.cos(r) * 74}
                stroke={i === at ? "#A9613A" : "#8A8073"}
                strokeWidth={i === at ? 4 : 2}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
        {stops.map((s, i) => {
          const p = stopPos(angles[i]);
          return (
            <span
              key={s}
              className={"dialStop" + (numbers ? " num" : "")}
              style={{ transform: `translate(calc(-50% + ${p.x}px), calc(-50% - ${p.y}px))` }}
            >
              <button
                aria-current={i === at ? (numbers ? "true" : "page") : undefined}
                onClick={() => jump(i)}
              >
                {s}
              </button>
              <TickLayer onTap={() => jump(i)} />
            </span>
          );
        })}
        <div
          ref={knob}
          className="dialKnob"
          role={stops.length ? "slider" : "button"}
          tabIndex={0}
          aria-label={stops.length ? `${name}. Press for ${cap}` : cap}
          {...(stops.length
            ? { "aria-valuemin": 1, "aria-valuemax": stops.length, "aria-valuenow": at + 1, "aria-valuetext": stops[at] }
            : {})}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowDown") jump(at - 1);
            else if (e.key === "ArrowRight" || e.key === "ArrowUp") jump(at + 1);
            else if (e.key === "Enter" || e.key === " ") onPress();
            else return;
            e.preventDefault();
          }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => {
            const d = drag.current;
            drag.current = null;
            setRot(null);
            if (d?.turned) now.current.onSettle?.();
          }}
        >
          <div
            className="dialGrip"
            style={{
              transform: `rotate(${rot ?? aims[at] ?? 0}deg)`,
              transition: rot == null ? "transform 280ms cubic-bezier(0.34, 1.4, 0.5, 1)" : "none",
            }}
          >
            <i />
          </div>
          <div className="dialCap">
            <b>{cap}</b>
            {sub ? <small>{sub}</small> : null}
          </div>
        </div>
      </div>
    </nav>
  );
}
