import { ThisTime } from "../concepts/ThisTime";
import { useEffect, useReducer, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { FLIP, FlipReadout } from "../components/FlipReadout";
import { MilestoneSheet } from "../components/MilestoneSheet";
import { Dial, TickLayer } from "../components/Dial";
import { DangerAction, S } from "../components/ui";
import { dialWatts, dirArrow, fmt, fmtSigned, heatMarksOf, ramp } from "../lib/calc";
import { AROMAS, C, MONO, MS, PHASE, SHADES, SOUNDS } from "../lib/constants";
import { haptic } from "../lib/haptics";
import { keepAwake } from "../lib/wakeLock";
import { useStore } from "../store";
import type { MilestoneKey } from "../types";

/**
 * Soft clay, not machined metal. The panel used to carry bolt heads in its
 * corners and a brushed-steel gradient, which made the one screen you use
 * with wet hands look like a different product from the journal around it —
 * and from the clay roaster sitting on the home screen. Matte surfaces, deep
 * radii, diffuse shadows: the same material as the rest of the app.
 */
const clayBtn: CSSProperties = {
  borderRadius: 15,
  border: "none",
  background: "#E7E1D2",
  fontFamily: MONO,
  fontWeight: 700,
  cursor: "pointer",
  color: "#3A342B",
  boxShadow: "0 2px 5px rgba(36,29,22,0.11), inset 0 1px 0 rgba(255,255,255,0.6)",
};

/** How far you drag for one step on the meter. */
const PX_PER_STEP = 7;

export function LiveRoast() {
  const store = useStore();
  const { st, set, tap, patchA, addObservation, undoObservation, addHeatMark, undoHeatMark, turnHeat, undoTap, discardActive, back } = store;
  const a = st.active!;
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const [typingWatts, setTypingWatts] = useState(false);
  const [wattDraft, setWattDraft] = useState("");
  const [logOpen, setLogOpen] = useState(false);
  /** In-flight meter drag. A ref, so scrubbing doesn't re-render per pixel. */
  const dragRef = useRef<{ x: number; w: number; moved: boolean } | null>(null);

  /**
   * Which milestone just landed, so only that tile plays the confirmation.
   * Animating every recorded tile would make them all pop together whenever
   * this screen remounts mid-roast.
   */
  const [justLogged, setJustLogged] = useState<MilestoneKey | null>(null);
  const loggedTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(loggedTimer.current), []);

  /** What the knob just logged, and the chance to take it back. */
  const [landed, setLanded] = useState<string | null>(null);
  const landedTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(landedTimer.current), []);

  const handleTap = (k: MilestoneKey) => {
    if (ev[k] || isLocked(k)) return;
    tap(k);
    setLanded(MS.find((m) => m.key === k)!.label);
    clearTimeout(landedTimer.current);
    landedTimer.current = setTimeout(() => setLanded(null), 6000);
    setJustLogged(k);
    clearTimeout(loggedTimer.current);
    loggedTimer.current = setTimeout(() => setJustLogged(null), 400);
  };

  const running = a.status === "preheating" || a.status === "roasting" || a.status === "cooling";

  useEffect(() => {
    const iv = setInterval(() => {
      if (running) tick();
    }, 250);
    return () => clearInterval(iv);
  }, [running]);

  useEffect(() => keepAwake(), []);

  const now = Date.now();
  const ev = a.events;
  const D = a.device;
  const dropped = a.status === "done";
  const endAt = a.droppedAt || now;

  // Roast time is charge-relative (what FC and development % mean).
  const roastT = a.startedAt ? (endAt - a.startedAt) / 1000 : 0;
  // The clock on screen runs continuously from the moment the machine went on.
  const anchor = a.preheatAt || a.startedAt;
  const totalT = anchor ? (endAt - anchor) / 1000 : 0;

  const cooling = a.status === "cooling";
  const coolLeft = cooling && a.coolStartedAt ? Math.max(0, a.coolDuration - (now - a.coolStartedAt) / 1000) : 0;

  let phase: string | null = null;
  if (a.startedAt && !dropped) {
    // A heat change doesn't end development — it's a course correction inside
    // it, and the beans carry on developing either side.
    phase = ev.fc ? "development" : ev.yellowing ? "maillard" : "drying";
  }

  const G = st.ghostOn && a.ghost ? a.ghost : null;
  const delta = (s: number) => (s >= 0 ? "+" : "−") + fmt(Math.abs(s));
  let paceText = "";
  let paceColor = "#5C5346";
  /** The reference's settings at the milestone you're heading for. */
  let refNext: { label: string; t: number; dial?: number; watts: number } | null = null;
  if (G && !dropped) {
    const nk = MS.find((m) => m.key !== "preheat" && !ev[m.key] && G.events[m.key]);
    if (!a.startedAt) paceText = "Pacing against batch " + G.batch + (G.rating ? " · " + "★".repeat(G.rating) : "");
    else if (nk) {
      const target = G.events[nk.key]!.t;
      const d = roastT - target;
      paceText =
        nk.label.toUpperCase() +
        " @" +
        fmt(target) +
        " · " +
        (Math.abs(d) < 10 ? "on pace" : d > 0 ? delta(d) + " late" : delta(d) + " early");
      paceColor = Math.abs(d) < 10 ? C.oliveDeep : d > 0 ? C.rust : C.olive;
    } else paceText = "Past batch " + G.batch + "'s last marker";

    // Times alone don't tell you what to change — carry the heat across too.
    const src = nk ? G.events[nk.key] : null;
    if (nk && src) refNext = { label: nk.label, t: src.t, dial: src.dial, watts: src.watts };
  }

  /**
   * The bean's own standing target, read live rather than copied onto this
   * roast at the start — a recipe you tweak mid-week should show up the next
   * time you roast, not only the time after that. Shown only when you aren't
   * already chasing a specific batch: following one already carries its own
   * settings, and two "match this" boxes stacked on top of each other would
   * just be noise.
   */
  const bean = st.beans.find((b) => b.id === a.beanId);
  const recipe = bean?.recipe || [];
  let recipeNext: { label: string; dial: number } | null = null;
  if (!G && !dropped && recipe.length && D.heatMax > 0) {
    // Recipe only ever targets charge/yellowing/browning/fc (see RECIPE_KEYS),
    // never preheat — so "available" here just means charge, or the roast has
    // actually started. isLocked() isn't declared yet at this point in the
    // component; this is that same rule for the keys that matter here.
    const step = MS.find(
      (m) => recipe.some((s) => s.key === m.key) && !ev[m.key] && (m.key === "charge" || !!a.startedAt),
    );
    const r = step ? recipe.find((s) => s.key === step.key) : null;
    if (step && r) recipeNext = { label: step.label, dial: r.dial };
  }

  /**
   * The reading to offer for the dial you're on. The batch you're chasing wins
   * when it sat at this same dial — that's the specific answer to "what did I
   * do last time" — and the journal's own median for this machine stands in
   * otherwise. Hidden once you're already on it, so the chip only ever appears
   * when there's something to change.
   */
  const usualAt = (dial: number) => {
    const ghostW = refNext && refNext.dial === dial ? refNext.watts : null;
    const learned = ghostW == null && D.axis === "watts" ? dialWatts(st.roasts, dial, a.deviceName) : null;
    return { ghostW, learned, watts: ghostW ?? learned?.watts ?? null };
  };
  const { ghostW, learned, watts: usual } = usualAt(a.dial);
  const suggestW = dropped ? null : usual;
  const suggestLabel =
    ghostW != null ? `B${a.ghost?.batch} ran dial ${a.dial}` : learned ? `dial ${a.dial} usually reads` : "";

  const isLocked = (k: MilestoneKey): boolean => {
    if (dropped) return true;
    if (k === "preheat") return !!a.startedAt;
    if (k === "charge") return false;
    return !a.startedAt;
  };
  const nextKey = MS.find((m) => !ev[m.key] && !isLocked(m.key))?.key;

  /**
   * What a press of the knob logs: the next milestone after the furthest one
   * so far. The two that plenty of roasts never reach stay on the rail only,
   * so pressing through a normal roast can't claim a second crack.
   */
  const furthest = MS.reduce((n, m, i) => (ev[m.key] ? i : n), -1);
  const pressMs = MS.slice(furthest + 1).find(
    (m) => m.key !== "fcEnds" && m.key !== "sc" && !ev[m.key] && !isLocked(m.key),
  );

  /** The dial while it's being turned, before you let go and it's logged. */
  const [turning, setTurning] = useState<number | null>(null);
  const settle = useRef<number | null>(null);

  /**
   * The batch you're chasing, felt instead of read. When the clock reaches the
   * time B# hit a marker you haven't logged yet, the phone taps you — your ear
   * sharpens at the moment it matters, rather than after you've looked down.
   *
   * The first pass only seeds the set: reopening the app mid-roast would
   * otherwise fire every marker already behind you at once.
   */
  const ghostSeen = useRef<Set<MilestoneKey> | null>(null);
  useEffect(() => {
    if (!G || !a.startedAt || dropped) return;
    const seeding = ghostSeen.current === null;
    if (!ghostSeen.current) ghostSeen.current = new Set();
    const seen = ghostSeen.current;
    for (const m of MS) {
      // Charge is zero for both and preheat runs on its own clock.
      if (m.key === "preheat" || m.key === "charge") continue;
      const g = G.events[m.key];
      if (!g || seen.has(m.key) || roastT < g.t) continue;
      seen.add(m.key);
      // If you got there first there's nothing to point out.
      if (!seeding && !ev[m.key]) haptic("ghost");
    }
  });

  /** Cooling ran out while you were off grinding. */
  const cooled = useRef(false);
  useEffect(() => {
    if (!cooling) {
      cooled.current = false;
      return;
    }
    if (coolLeft <= 0 && !cooled.current) {
      cooled.current = true;
      haptic("done");
    }
  });

  const RAMP = ramp(D.heatMax || 1);
  const SP = D.steps || [10, 5];
  const obs = a.observations || [];
  const lastObs = obs[obs.length - 1];
  // Through `readings` so each mark knows which way it moved from the one before.
  const marks = heatMarksOf({ events: ev, heatMarks: a.heatMarks, durationSec: roastT });

  const commitWatts = () => {
    const v = parseInt(wattDraft.replace(/[^0-9]/g, ""), 10);
    if (!isNaN(v)) patchA({ watts: Math.max(0, v) });
    setTypingWatts(false);
  };

  const readout = C.readout;
  const glow = readout + "80";
  const clockLabel = dropped ? "Done" : cooling ? "Cooling" : a.status === "preheating" ? "Preheat" : a.startedAt ? "Total" : "Ready";

  return (
    <div className={dropped ? undefined : "liveFill"} style={{ paddingBottom: 214 }}>
      {dropped ? null : <ThisTime />}
      {/* header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <button onClick={() => back()} aria-label="Leave the roast running" style={{ ...S.backBtn, fontSize: 16 }}>
          ✕
        </button>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 7, minWidth: 0 }}>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 9,
                letterSpacing: "0.1em",
                color: C.cream,
                background: C.olive,
                borderRadius: 4,
                padding: "2px 5px",
                flexShrink: 0,
              }}
            >
              BATCH {a.batch || 1}
            </span>
            <span
              style={{
                fontSize: 17,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {a.beanName}
            </span>
          </div>
          <div style={{ fontSize: 11, color: C.muted, fontFamily: MONO, marginTop: 1 }}>
            {(a.deviceName || "Popper") +
              " · " +
              a.greenWeight +
              " g green" +
              (a.process ? " · " + a.process.toLowerCase() : "")}
          </div>
        </div>
      </div>

      {/* Once the roast is done the panel has no controls left, so it stops
          stretching — an empty faceplate the height of the rail reads as broken. */}
      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: dropped ? "flex-start" : "stretch",
          flex: dropped ? undefined : 1,
          minHeight: 0,
        }}
      >
        {/* machine panel */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            position: "relative",
            display: "flex",
            flexDirection: "column",
            background: "#CDC6B6",
            border: "none",
            borderRadius: 26,
            padding: 13,
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.5), 0 14px 30px rgba(36,29,22,0.13)",
          }}
        >
          <div
            style={{
              background: FLIP.bezel,
              borderRadius: 18,
              boxShadow: "inset 0 2px 10px rgba(0,0,0,0.45)",
              padding: "12px 10px 10px",
              display: "flex",
              alignItems: "stretch",
            }}
          >
            <div
              style={{
                flex: 1.4,
                minWidth: 0,
                textAlign: "center",
                borderRight: "1px solid rgba(235,211,168,0.18)",
                paddingRight: 8,
              }}
            >
              <FlipReadout value={fmt(totalT)} size={26} />
              <div
                style={{
                  fontSize: 9,
                  letterSpacing: "0.18em",
                  color: FLIP.label,
                  textTransform: "uppercase",
                  marginTop: 8,
                  whiteSpace: "nowrap",
                  animation: a.status === "preheating" || cooling ? "cjBlink 1.4s infinite" : "none",
                }}
              >
                {clockLabel}
              </div>
            </div>
            {/* watts — tap the number to type an exact reading */}
            <div style={{ flex: 1, minWidth: 0, textAlign: "center", paddingLeft: 8 }}>
              {typingWatts ? (
                <input
                  autoFocus
                  value={wattDraft}
                  onChange={(e) => setWattDraft(e.target.value.replace(/[^0-9]/g, "").slice(0, 5))}
                  onBlur={commitWatts}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitWatts();
                    if (e.key === "Escape") setTypingWatts(false);
                  }}
                  inputMode="numeric"
                  style={{
                    width: "100%",
                    background: FLIP.cardTop,
                    border: `1px solid ${FLIP.cardBot}`,
                    borderRadius: 8,
                    fontFamily: MONO,
                    fontWeight: 700,
                    fontSize: 30,
                    lineHeight: 1,
                    textAlign: "center",
                    color: FLIP.ink,
                    padding: "4px 0",
                    outline: "none",
                  }}
                />
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onPointerDown={(e) => {
                    // Capture is a nicety — it keeps the drag alive if your
                    // thumb slides off the readout. If the browser refuses it,
                    // carry on regardless: losing it costs a little tracking,
                    // but bailing here would take tap-to-type down with it.
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      /* no capture, still draggable */
                    }
                    dragRef.current = { x: e.clientX, w: a.watts, moved: false };
                  }}
                  onPointerMove={(e) => {
                    const d = dragRef.current;
                    if (!d) return;
                    const dx = e.clientX - d.x;
                    // a few pixels of slop so a tap with a shaky thumb is still a tap
                    if (!d.moved && Math.abs(dx) < 6) return;
                    d.moved = true;
                    const next = Math.max(0, d.w + Math.round(dx / PX_PER_STEP) * SP[1]);
                    if (next !== a.watts) {
                      patchA({ watts: next });
                      haptic("tick");
                    }
                  }}
                  onPointerUp={() => {
                    const d = dragRef.current;
                    dragRef.current = null;
                    // never moved, so it was a tap: fall through to typing
                    if (d && !d.moved) {
                      setWattDraft(String(a.watts));
                      setTypingWatts(true);
                    }
                  }}
                  onPointerCancel={() => {
                    dragRef.current = null;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp" || e.key === "ArrowRight") patchA({ watts: a.watts + SP[1] });
                    if (e.key === "ArrowDown" || e.key === "ArrowLeft") patchA({ watts: Math.max(0, a.watts - SP[1]) });
                    if (e.key === "Enter" || e.key === " ") {
                      setWattDraft(String(a.watts));
                      setTypingWatts(true);
                    }
                  }}
                  style={{ cursor: "ew-resize", width: "100%", touchAction: "none", userSelect: "none" }}
                  aria-label={`${D.label} ${a.watts} ${D.unit}. Drag sideways to adjust, tap to type.`}
                >
                  <FlipReadout value={String(a.watts)} size={24} />
                </div>
              )}
              <div
                style={{
                  fontSize: 9,
                  letterSpacing: "0.08em",
                  color: FLIP.label,
                  textTransform: "uppercase",
                  marginTop: 8,
                  whiteSpace: "nowrap",
                }}
              >
                {typingWatts ? "enter" : D.unit + " · drag/tap"}
              </div>
            </div>
          </div>

          {/* roast time (charge-relative) — what FC and development % refer to */}
          {a.startedAt ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                margin: "8px 2px 0",
                fontFamily: MONO,
                fontSize: 10,
                letterSpacing: "0.06em",
                color: "#5C5346",
              }}
            >
              <span>ROAST {fmt(roastT)}</span>
              {a.preheatSec ? <span>PREHEAT {fmt(a.preheatSec)}</span> : null}
            </div>
          ) : null}

          {paceText ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                margin: "8px 2px 0",
                padding: "7px 9px",
                borderRadius: 9,
                background: "rgba(239,235,226,0.55)",
                border: `1px solid ${C.hair}`,
              }}
            >
              <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.06em", color: paceColor, fontWeight: 700 }}>
                {paceText}
              </span>
              <button
                onClick={() => set({ ghostOn: !st.ghostOn })}
                style={{
                  flexShrink: 0,
                  fontFamily: MONO,
                  fontSize: 9,
                  letterSpacing: "0.1em",
                  border: "1px solid #A79E8C",
                  borderRadius: 999,
                  padding: "3px 7px",
                  background: G ? C.olive : "transparent",
                  color: G ? C.cream : C.muted,
                  cursor: "pointer",
                }}
              >
                {a.ghost ? "FOLLOW B" + a.ghost.batch : ""}
              </button>
            </div>
          ) : null}

          {/* what the batch you're following was set to at that point */}
          {refNext ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                margin: "6px 2px 0",
                padding: "6px 9px",
                borderRadius: 9,
                background: "rgba(239,235,226,0.4)",
                border: `1px dashed ${C.hair}`,
                fontFamily: MONO,
                fontSize: 10,
                letterSpacing: "0.05em",
                color: "#5C5346",
              }}
            >
              {/* rust means "you're not matching this" — your own dial and
                  reading are already on screen, so no need to repeat them */}
              <span style={{ opacity: 0.7, flexShrink: 0 }}>B{a.ghost?.batch} ran</span>
              {refNext.dial != null && D.heatMax > 0 ? (
                <span style={{ fontWeight: 700, color: refNext.dial !== a.dial ? C.rust : "#5C5346" }}>
                  dial {refNext.dial}
                </span>
              ) : null}
              <span style={{ fontWeight: 700, color: Math.abs(refNext.watts - a.watts) > 25 ? C.rust : "#5C5346" }}>
                {refNext.watts}
                {D.unit}
              </span>
            </div>
          ) : recipeNext ? (
            // the bean's own standing target — only shown when you aren't
            // already chasing a specific batch (that box covers this ground)
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                margin: "6px 2px 0",
                padding: "6px 9px",
                borderRadius: 9,
                background: "rgba(239,235,226,0.4)",
                border: `1px dashed ${C.hair}`,
                fontFamily: MONO,
                fontSize: 10,
                letterSpacing: "0.05em",
                color: "#5C5346",
              }}
            >
              <span style={{ opacity: 0.7, flexShrink: 0 }}>recipe wants</span>
              <span style={{ fontWeight: 700, color: recipeNext.dial !== a.dial ? C.rust : "#5C5346" }}>
                dial {recipeNext.dial}
              </span>
              <span style={{ opacity: 0.7, flexShrink: 0 }}>at {recipeNext.label.toLowerCase()}</span>
            </div>
          ) : null}

          <div style={{ display: "flex", alignItems: "center", gap: 5, margin: "12px 2px 0" }}>
            {(["drying", "maillard", "development"] as const).map((p) => (
              <div
                key={p}
                style={{ flex: 1, height: 5, borderRadius: 3, background: PHASE[p], opacity: phase === p ? 1 : 0.22 }}
              />
            ))}
            <div
              style={{
                fontFamily: MONO,
                fontSize: 9,
                letterSpacing: "0.12em",
                color: "#5C5346",
                marginLeft: 5,
                whiteSpace: "nowrap",
              }}
            >
              {dropped
                ? "DONE"
                : cooling
                  ? "COOLING"
                  : a.status === "preheating"
                    ? "PREHEAT"
                    : phase
                      ? phase.toUpperCase()
                      : "STANDBY"}
            </div>
          </div>

          {!dropped ? (
            /* Spare height is shared out between the control groups rather than
               left as dead panel at the bottom. */
            <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-evenly", minHeight: 0 }}>
              {D.heatMax > 0 ? (
                <>
                  <div
                    style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "16px 2px 7px" }}
                  >
                    <span
                      style={{
                        fontSize: 10,
                        textTransform: "uppercase",
                        letterSpacing: "0.16em",
                        color: "#5C5346",
                        fontWeight: 700,
                      }}
                    >
                      Heat dial
                    </span>
                    <span style={{ fontFamily: MONO, fontSize: 12, fontWeight: 700, color: "#3A342B" }}>
                      {turning ?? a.dial} / {D.heatMax}
                    </span>
                  </div>
                  {/* Set with the knob below; this is the reading. */}
                  <div style={{ display: "flex", gap: 4 }}>
                    {RAMP.map((c, i) => (
                      <div
                        key={i}
                        style={{
                          flex: 1,
                          height: 18,
                          borderRadius: 5,
                          border: "1px solid #A79E8C",
                          background: i < (turning ?? a.dial) ? c : "#DED7C8",
                        }}
                      />
                    ))}
                  </div>
                </>
              ) : null}

              {D.fanOpts ? (
                <>
                  <div
                    style={{
                      fontSize: 10,
                      textTransform: "uppercase",
                      letterSpacing: "0.16em",
                      color: "#5C5346",
                      fontWeight: 700,
                      margin: "16px 2px 7px",
                    }}
                  >
                    Fan
                  </div>
                  <div style={{ display: "flex", gap: 7 }}>
                    {D.fanOpts.map((f) => (
                      <button
                        key={f}
                        onClick={() => patchA({ fan: f })}
                        className="pressS"
                        style={{
                          ...clayBtn,
                          flex: 1,
                          height: 48,
                          fontSize: 12,
                          letterSpacing: "0.1em",
                          boxShadow: "0 2px 0 rgba(122,113,95,0.45)",
                          ...(a.fan === f ? { background: C.olive, color: C.cream, border: "1px solid #41400F" } : {}),
                        }}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              <div
                style={{
                  fontSize: 10,
                  textTransform: "uppercase",
                  letterSpacing: "0.16em",
                  color: "#5C5346",
                  fontWeight: 700,
                  margin: "16px 2px 7px",
                }}
              >
                {D.axis === "watts" ? "Watt meter" : "Bean probe · " + D.unit}
              </div>
              {/* One tap for the reading this dial almost always lands on.
                  A dial position isn't a power setting — the watts that follow
                  it are a property of the machine, and they repeat. Chasing
                  them with +10 eleven times was the worst part of this screen. */}
              {suggestW != null ? (
                <button
                  onClick={() => patchA({ watts: suggestW })}
                  disabled={suggestW === a.watts}
                  className="pressS"
                  style={{
                    ...clayBtn,
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "6px 11px",
                    marginBottom: 7,
                    fontSize: 10,
                    letterSpacing: "0.02em",
                    // Already on it: say so rather than vanishing. A chip that
                    // disappears on tap shunts every button under it upward,
                    // which is the last thing you want mid-roast.
                    ...(suggestW === a.watts
                      ? { background: "#DCD5C4", color: "#6B6154", cursor: "default", boxShadow: "none" }
                      : { background: C.olive, color: C.cream }),
                  }}
                >
                  {/* one line, always — this sits between you and the beans */}
                  <span
                    style={{
                      textAlign: "left",
                      minWidth: 0,
                      fontWeight: 400,
                      opacity: 0.9,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {suggestW === a.watts ? "matched" : suggestLabel}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 700, flexShrink: 0 }}>
                    {suggestW}
                    {D.unit}
                  </span>
                </button>
              ) : null}
              <div style={{ display: "flex", gap: 7 }}>
                {[-SP[0], -SP[1], SP[1], SP[0]].map((d) => (
                  <button
                    key={d}
                    onClick={() => patchA({ watts: Math.max(0, a.watts + d) })}
                    className="pressS"
                    style={{ ...clayBtn, flex: 1, height: 48, fontSize: 13 }}
                  >
                    {(d > 0 ? "+" : "−") + Math.abs(d)}
                  </button>
                ))}
              </div>

              {/* cooling countdown appears only once Cooling has been tapped */}
              {cooling ? (
                <>
                  <div
                    style={{
                      fontSize: 10,
                      textTransform: "uppercase",
                      letterSpacing: "0.16em",
                      color: "#5C5346",
                      fontWeight: 700,
                      margin: "16px 2px 7px",
                    }}
                  >
                    Cooling timer · {fmt(coolLeft)} left
                  </div>
                  <div style={{ display: "flex", gap: 7, alignItems: "center" }}>
                    <button
                      onClick={() => patchA({ coolDuration: Math.max(30, a.coolDuration - 30) })}
                      className="pressS"
                      style={{ ...clayBtn, flex: 1, height: 48, fontSize: 13 }}
                    >
                      −30s
                    </button>
                    <div style={{ flex: 1.2, textAlign: "center", fontFamily: MONO, fontWeight: 700, fontSize: 20, color: "#3A342B" }}>
                      {fmt(a.coolDuration)}
                    </div>
                    <button
                      onClick={() => patchA({ coolDuration: a.coolDuration + 30 })}
                      className="pressS"
                      style={{ ...clayBtn, flex: 1, height: 48, fontSize: 13 }}
                    >
                      +30s
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* milestone rail */}
        <div style={{ width: 118, flexShrink: 0, display: "flex", flexDirection: "column", gap: 7 }}>
          {MS.map((m) => {
            const e = ev[m.key];
            const locked = isLocked(m.key);
            const isNext = m.key === nextKey;
            const gt = G && G.events[m.key] ? G.events[m.key]!.t : null;
            let sub = "";
            if (e && gt != null && m.key !== "charge" && m.key !== "preheat") sub = delta(e.t - gt);
            else if (!e && gt != null && m.key !== "charge" && m.key !== "preheat") sub = "@" + fmt(gt);
            return (
              <div key={m.key} style={{ flex: 1, display: "flex", position: "relative" }}>
                <button
                  onClick={() => handleTap(m.key)}
                  disabled={locked || !!e}
                  className="pressS"
                  style={{
                    flex: 1,
                    width: "100%",
                    minHeight: 52,
                    textAlign: "left",
                    borderRadius: 12,
                    border: `1.5px solid ${e ? "#B7C08C" : isNext ? C.rust : C.hair}`,
                    background: e ? "#E3E7D0" : C.field,
                    padding: "7px 9px",
                    cursor: locked || e ? "default" : "pointer",
                    fontFamily: "inherit",
                    opacity: locked ? 0.4 : 1,
                    animation: isNext
                      ? "cjPulse 1.8s infinite"
                      : justLogged === m.key
                        ? "cjLogged 240ms cubic-bezier(0.34, 1.4, 0.5, 1)"
                        : "none",
                    display: "block",
                  }}
                >
                  <span
                    style={{
                      display: "block",
                      fontSize: 9.5,
                      textTransform: "uppercase",
                      letterSpacing: "0.11em",
                      color: C.muted,
                      fontWeight: 700,
                    }}
                  >
                    {m.label}
                  </span>
                  <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 4, marginTop: 2 }}>
                    <span
                      style={{
                        fontFamily: MONO,
                        fontWeight: 700,
                        fontSize: 15,
                        color: e ? C.oliveDeep : isNext ? C.rust : C.muted,
                      }}
                    >
                      {e ? fmtSigned(e.t) : isNext ? "TAP" : "—"}
                    </span>
                    {sub ? (
                      <span
                        style={{
                          fontFamily: MONO,
                          fontSize: 9,
                          color: e && gt != null ? (e.t - gt > 10 ? C.rust : C.olive) : C.muted,
                        }}
                      >
                        {sub}
                      </span>
                    ) : null}
                  </span>
                </button>
                {locked || e ? null : <TickLayer onTap={() => handleTap(m.key)} />}
              </div>
            );
          })}
        </div>
      </div>

      {/* the heat, logged as often as you move it — every mark is a curve point */}
      {(a.startedAt || a.status === "preheating") && !dropped ? (
        <div style={{ ...S.card, padding: 14, marginTop: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 11,
                letterSpacing: "0.08em",
                color: C.muted,
                fontWeight: 700,
                textTransform: "uppercase",
              }}
            >
              Heat log
            </span>
            <span style={{ fontFamily: MONO, fontSize: 10, color: C.muted }}>
              {marks.length ? marks.length + " marked" : "turning the dial marks it for you"}
            </span>
          </div>

          <div style={{ position: "relative", marginTop: 9 }}>
            <button
              onClick={addHeatMark}
              className="pressY"
              style={{
                width: "100%",
                height: 52,
                borderRadius: 12,
                border: `1.5px solid ${C.olive}`,
                background: C.olive,
                color: C.cream,
                fontFamily: MONO,
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: "0.06em",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
              }}
            >
              <span style={{ opacity: 0.7, fontSize: 11 }}>MARK</span>
              {D.heatMax > 0 ? <span>DIAL {a.dial}</span> : null}
              <span>
                {a.watts}
                {D.unit}
              </span>
            </button>
            <TickLayer onTap={addHeatMark} />
          </div>

          {marks.length ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 9 }}>
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 10,
                  color: C.muted,
                  minWidth: 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {marks
                  .slice(-3)
                  .map(
                    (m) =>
                      fmtSigned(m.t) +
                      " " +
                      dirArrow(m.dir) +
                      (D.heatMax > 0 && m.dial != null ? "d" + m.dial + " " : "") +
                      m.watts +
                      D.unit,
                  )
                  .join("  ·  ")}
              </span>
              <button
                onClick={undoHeatMark}
                style={{
                  flexShrink: 0,
                  border: "none",
                  background: "none",
                  color: C.muted,
                  fontSize: 11,
                  textDecoration: "underline",
                  cursor: "pointer",
                  fontFamily: "inherit",
                  padding: 2,
                }}
              >
                undo
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* always-on observations — log colour and sound whenever you see/hear it */}
      {a.startedAt && !dropped ? (
        <div style={{ ...S.card, border: `1.5px solid ${C.rust}`, padding: 14, marginTop: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 11,
                letterSpacing: "0.08em",
                color: C.rust,
                fontWeight: 700,
                textTransform: "uppercase",
              }}
            >
              What you see, hear &amp; smell
            </span>
            <span style={{ fontFamily: MONO, fontSize: 10, color: C.muted }}>
              {obs.length ? obs.length + " logged" : "tap any time"}
            </span>
          </div>

          <div style={{ display: "flex", gap: 7, marginTop: 9 }}>
            {SHADES.map((s, i) => {
              const on = lastObs?.shade === i;
              return (
                <button
                  key={s.name}
                  onClick={() => addObservation({ shade: i })}
                  className="pressS"
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 5,
                    border: "none",
                    background: "none",
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  <span
                    style={{
                      width: "100%",
                      height: 34,
                      borderRadius: 9,
                      background: s.c,
                      boxShadow: `inset 0 0 0 ${on ? 3 : 1}px ${on ? C.ink : "rgba(36,29,22,0.2)"}`,
                    }}
                  />
                  <span style={{ fontFamily: MONO, fontSize: 8, letterSpacing: "0.06em", color: C.muted, textTransform: "uppercase" }}>
                    {s.name}
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 10 }}>
            {SOUNDS.map((snd) => {
              const on = lastObs?.sound === snd;
              return (
                <button
                  key={snd}
                  onClick={() => addObservation({ sound: snd })}
                  className="pressS"
                  style={{
                    padding: "8px 13px",
                    borderRadius: 999,
                    border: `1px solid ${on ? C.olive : C.hair}`,
                    background: on ? C.olive : C.field,
                    color: on ? C.cream : C.ink,
                    fontSize: 13,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {snd}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 7 }}>
            {AROMAS.map((sm) => {
              const on = lastObs?.smell === sm;
              return (
                <button
                  key={sm}
                  onClick={() => addObservation({ smell: sm })}
                  className="pressS"
                  style={{
                    padding: "8px 13px",
                    borderRadius: 999,
                    border: `1px solid ${on ? C.rust : C.hair}`,
                    background: on ? C.rust : C.field,
                    color: on ? C.cream : C.ink,
                    fontSize: 13,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {sm}
                </button>
              );
            })}
          </div>

          {obs.length ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 10 }}>
              <span style={{ fontFamily: MONO, fontSize: 10, color: C.muted, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {obs
                  .slice(-3)
                  .map(
                    (o) =>
                      fmtSigned(o.t) +
                      " " +
                      [o.shade != null ? SHADES[o.shade].name : null, o.sound, o.smell].filter(Boolean).join("/"),
                  )
                  .join("  ·  ")}
              </span>
              <button
                onClick={undoObservation}
                style={{
                  flexShrink: 0,
                  border: "none",
                  background: "none",
                  color: C.muted,
                  fontSize: 11,
                  textDecoration: "underline",
                  cursor: "pointer",
                  fontFamily: "inherit",
                  padding: 2,
                }}
              >
                undo
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <button onClick={() => setLogOpen(true)} className="pressY" style={{ ...S.secondaryBtn, width: "100%", padding: 13, marginTop: 12 }}>
        Milestone log{G ? " · B" + G.batch : ""}
      </button>

      <div style={{ marginTop: 18 }}>
        <DangerAction
          label="Discard this roast"
          message="Discard this roast? Nothing will be saved to the journal."
          confirmLabel="Discard"
          onConfirm={discardActive}
        />
      </div>

      {/* The same knob that got you here, now on the machine: turn it for heat,
          press it for the next milestone. */}
      <Dial
        name="Heat"
        numbers
        stops={dropped ? [] : RAMP.slice(0, D.heatMax).map((_, i) => String(i + 1))}
        at={(turning ?? a.dial) - 1}
        onTurn={(i) => {
          settle.current = i + 1;
          setTurning(i + 1);
        }}
        onSettle={() => {
          const d = settle.current;
          settle.current = null;
          setTurning(null);
          // Turned out and back again: nothing changed on the machine.
          if (d != null && d !== a.dial) turnHeat(d, usualAt(d).watts);
        }}
        cap={dropped ? "Record" : pressMs ? pressMs.label : "Done"}
        sub={dropped ? undefined : a.startedAt ? fmt(roastT) : a.preheatAt ? fmt(totalT) : "press"}
        onPress={() => {
          if (dropped)
            set({ screen: "post", postWeight: "", postLevel: "", postEven: 0, postNotes: "", postRating: 0, postTags: [] });
          else if (pressMs) handleTap(pressMs.key);
        }}
        above={
          <span className="dialNote">
            {landed ? (
              <>
                {landed} logged ·{" "}
                <button
                  onClick={() => {
                    undoTap();
                    setLanded(null);
                  }}
                >
                  undo
                </button>
              </>
            ) : dropped ? (
              "Weigh it, rate it, bag it"
            ) : pressMs ? (
              `Press for ${pressMs.label}: ${pressMs.hint}`
            ) : null}
          </span>
        }
      />

      {logOpen ? (
        <MilestoneSheet
          ev={ev}
          marks={marks}
          ghost={G}
          unit={D.unit}
          heatMax={D.heatMax}
          roastT={roastT}
          totalT={totalT}
          started={!!a.startedAt}
          nextKey={nextKey}
          onClose={() => setLogOpen(false)}
        />
      ) : null}
    </div>
  );
}
