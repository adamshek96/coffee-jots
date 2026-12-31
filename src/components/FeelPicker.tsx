import { useRef, useState } from "react";
import { C } from "../lib/constants";
import { FEELS } from "../lib/feel";
import { useStore } from "../store";
import { TickLayer } from "./Dial";
import { useTurn } from "./useTurn";

const STOPS = 5;

/** What the dial feels like when it turns, with a bit of it here to turn. */
export function FeelPicker() {
  const { st, setFeel } = useStore();
  const feel = st.settings.feel || "crack";
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(2);
  const turn = useTurn({ box, count: STOPS, at, step: 50, feel, onTurn: setAt, onTap: () => {} });
  const p = turn.p ?? at;
  return (
    <div style={{ marginTop: 14 }}>
      <div role="radiogroup" aria-label="How the dial feels">
        {FEELS.map((f) => (
          <div key={f.key} style={{ position: "relative", borderTop: `1px solid ${C.hair}` }}>
            <button
              role="radio"
              aria-checked={f.key === feel}
              onClick={() => setFeel(f.key)}
              style={{ display: "flex", alignItems: "center", gap: 11, width: "100%", minHeight: 54, border: "none", background: "none", padding: "7px 0", textAlign: "left", fontFamily: "inherit", color: C.ink, cursor: "pointer" }}
            >
              <span style={{ width: 20, height: 20, borderRadius: "50%", flexShrink: 0, border: f.key === feel ? `6px solid ${C.olive}` : `1.5px solid ${C.hair}`, background: C.paperLight }} />
              <span>
                <b style={{ fontSize: 14.5, fontWeight: 600 }}>{f.name}</b>
                <span style={{ display: "block", fontSize: 13, color: C.muted, lineHeight: 1.35 }}>{f.about}</span>
              </span>
            </button>
            <TickLayer onTap={() => setFeel(f.key)} />
          </div>
        ))}
      </div>
      <div className="feelPad" ref={box} {...turn.on} role="img" aria-label="A strip of the dial to try the feel on">
        <div style={{ transform: `translateX(${(p - 2) * 42}px)` }} />
        <b style={{ left: `${10 + p * 20}%`, transition: turn.p == null ? "left 200ms" : "none" }} />
      </div>
      <div style={{ fontSize: 13, color: C.muted, marginTop: 7, lineHeight: 1.45 }}>
        Slide along the strip to try it. The dial in a live roast uses the same one.
      </div>
    </div>
  );
}
