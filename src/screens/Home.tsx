import { ClayObject } from "../components/ClayObject";
import { useHopper } from "../components/Hopper";
import { PlaceHead } from "../components/PlaceHead";
import { BeanBag, levelColor } from "../components/objects";
import { S } from "../components/ui";
import { fmt, heatOffAt, ramp } from "../lib/calc";
import { C, MONO, MS } from "../lib/constants";
import { buildPopper } from "../lib/models/popper";
import { useStore } from "../store";
import type { MilestoneKey, Roast } from "../types";

/** The Roast place: put a bean in the machine and go. */
export function Home() {
  const store = useStore();
  const { st, set, startRoast } = store;
  const h = useHopper();
  const a = st.active;

  return (
    <div>
      <PlaceHead
        title="Roast"
        sub={
          <button
            onClick={() => set({ screen: "devices" })}
            className="press"
            style={{ border: "none", background: "none", padding: "8px 0", margin: "-8px 0", font: "inherit", color: "inherit", cursor: "pointer" }}
          >
            on the <b style={{ color: C.ink }}>{store.dev().name}</b> ▾
          </button>
        }
      />

      {a ? (
        <button
          onClick={() => set({ screen: "live" })}
          className="press"
          style={{
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: C.olive,
            color: C.cream,
            border: "none",
            borderRadius: 16,
            padding: "15px 16px",
            marginBottom: 12,
            cursor: "pointer",
            textAlign: "left",
            fontFamily: "inherit",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: "50%",
                background: "#E7C15C",
                animation: "cjBlink 1.2s infinite",
                flexShrink: 0,
              }}
            />
            <span>
              <span style={{ display: "block", fontWeight: 700, fontSize: 15 }}>Roast in progress</span>
              <span style={{ display: "block", fontSize: 12, opacity: 0.8, marginTop: 1 }}>
                {a.beanName +
                  " · " +
                  (a.status === "cooling" ? "cooling" : a.status === "idle" ? "ready to charge" : "roasting")}
              </span>
            </span>
          </span>
          <span style={{ fontSize: 18 }}>→</span>
        </button>
      ) : null}

      <ClayObject
        build={buildPopper}
        reach={1.5}
        lift={0.74}
        height={200}
        shadow={[1.5, 1.3]}
        inline
        label={a ? "Your roaster. Tap it to go back to the roast" : "Your roaster. Tap it to start roasting"}
        onPartTap={() => (a ? set({ screen: "live" }) : h.go())}
      />
      <div style={{ textAlign: "center", fontSize: 13, color: C.muted, margin: "2px 0 14px" }}>
        {a ? "Tap the popper to go back to it" : h.ready ? "Tap the popper, or press the knob, to go" : "Pick a bean to start your first roast"}
      </div>

      <div style={{ ...S.sectionLabel, marginBottom: 8 }}>In the hopper</div>
      <div
        className="noScrollbar"
        style={{ display: "flex", gap: 9, overflowX: "auto", margin: "0 -16px 10px", padding: "2px 16px" }}
      >
        {h.cards.map((c) => {
          const on = c.bean.id === h.card?.bean.id;
          return (
            <button
              key={c.bean.id}
              onClick={() => set({ hopperBean: c.bean.id, hopperGreen: null, hopperFollow: null })}
              aria-pressed={on}
              className="pressS"
              style={{
                ...S.card,
                flex: "0 0 104px",
                padding: "8px 8px 10px",
                border: on ? `2px solid ${C.olive}` : `1px solid ${C.hair}`,
                margin: on ? 0 : 1,
                background: on ? C.field : C.card,
                cursor: "pointer",
                fontFamily: "inherit",
                color: C.ink,
              }}
            >
              <span style={{ display: "flex", justifyContent: "center" }}>
                <BeanBag size={58} color={levelColor(c.level)} label={c.bean.name} />
              </span>
              <span
                style={{
                  fontSize: 12.5,
                  lineHeight: 1.25,
                  fontWeight: 600,
                  marginTop: 4,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {c.bean.name}
              </span>
            </button>
          );
        })}
        <button
          onClick={() => {
            startRoast();
            set({ setupMode: "new" });
          }}
          className="pressS"
          style={{
            flex: "0 0 104px",
            margin: 1,
            borderRadius: 16,
            border: "1px dashed #A79E8C",
            background: "transparent",
            fontFamily: "inherit",
            fontSize: 14,
            fontWeight: 600,
            color: C.olive,
            cursor: "pointer",
            minHeight: 116,
          }}
        >
          + New bean
        </button>
      </div>

      {h.card ? <Plan /> : null}
    </div>
  );
}

/** How the last good one of this bean went, which is what the roast will follow. */
function Plan() {
  const { st, set, startRoast } = useStore();
  const { card, follow, green } = useHopper();
  if (!card) return null;
  const { best } = card;
  const last = card.roasts.find((r) => r.events?.drop) || null;
  const choices = [best?.events?.drop ? best : null, last].filter(
    (r, i, all): r is Roast => !!r && all.findIndex((x) => x?.id === r.id) === i,
  );

  return (
    <div style={S.card}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 17, letterSpacing: "-0.01em" }}>{card.bean.name}</div>
          <div style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>
            {card.roasts.length ? `Roasted ${card.roasts.length} time${card.roasts.length === 1 ? "" : "s"}` : "Never roasted"}
          </div>
        </div>
        <label style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: C.muted }}>
          <input
            value={green}
            onChange={(e) => set({ hopperGreen: e.target.value.replace(",", ".").replace(/[^0-9.]/g, "") })}
            inputMode="decimal"
            placeholder="90"
            aria-label="Grams of green coffee"
            style={{ ...S.input, width: 78, fontFamily: MONO, fontSize: 16, padding: "10px 9px", textAlign: "right" }}
          />
          g
        </label>
      </div>

      {follow ? (
        <>
          {choices.length > 1 ? (
            <div style={{ display: "flex", gap: 7, marginTop: 14 }}>
              {choices.map((r) => {
                const on = r.id === follow.id;
                return (
                  <button
                    key={r.id}
                    onClick={() => set({ hopperFollow: r.id })}
                    aria-pressed={on}
                    className="pressS"
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 12,
                      border: `1px solid ${on ? C.olive : C.hair}`,
                      background: on ? C.olive : C.field,
                      color: on ? C.cream : C.ink,
                      fontFamily: "inherit",
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {r.id === best?.id ? `Best, B${r.batch || 1} ${r.rating}★` : `Last, B${r.batch || 1}${r.rating ? ` ${r.rating}★` : ""}`}
                  </button>
                );
              })}
            </div>
          ) : (
            <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 14 }}>Follows B{follow.batch || 1}</div>
          )}
          <HeatSteps r={follow} />
          {follow.notes?.trim() ? (
            <div style={{ fontSize: 13.5, lineHeight: 1.5, marginTop: 12 }}>
              <span style={{ color: C.muted }}>You wrote: </span>
              {follow.notes.trim()}
            </div>
          ) : null}
        </>
      ) : (
        <div style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.5, marginTop: 12 }}>
          {card.bean.desc || "No past roast of this one to follow yet, so this batch sets the pace."}
        </div>
      )}

      <button
        onClick={() => {
          startRoast({ roast: follow || undefined, beanId: card.bean.id });
          set({ setupGreen: green });
        }}
        className="pressY"
        style={{
          border: "none",
          background: "none",
          padding: "12px 0 0",
          fontFamily: "inherit",
          fontSize: 13.5,
          fontWeight: 600,
          color: C.olive,
          textDecoration: "underline",
          cursor: "pointer",
        }}
      >
        {st.roasts.length ? "Name this batch, or follow a different one" : "More options"}
      </button>
    </div>
  );
}

const STEPS: MilestoneKey[] = ["charge", "yellowing", "browning", "fc", "cooling"];

/** The dial at each stage of that roast, and when each one came. */
function HeatSteps({ r }: { r: Roast }) {
  const { st } = useStore();
  const max = st.devices.find((d) => d.name === r.deviceName)?.heatMax || 7;
  const heat = ramp(max);
  const steps = STEPS.filter((k) => r.events[k]);
  const end = heatOffAt(r);
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 14 }}>
      {steps.map((k) => {
        const e = r.events[k]!;
        const off = k === "cooling" || (end > 0 && e.t >= end);
        const name = k === "fc" ? "Crack" : k === "cooling" ? "Heat off" : MS.find((m) => m.key === k)?.label || k;
        return (
          <div key={k} style={{ flex: 1, minWidth: 0, textAlign: "center" }}>
            <div
              style={{
                height: 40,
                borderRadius: 10,
                display: "grid",
                placeContent: "center",
                fontFamily: MONO,
                fontWeight: 700,
                fontSize: 18,
                background: off ? "transparent" : e.dial ? heat[Math.min(max, e.dial) - 1] : C.field,
                border: `1px solid ${off ? C.hair : "transparent"}`,
                color: !off && e.dial && e.dial > max / 2 ? C.cream : C.ink,
              }}
            >
              {off ? "–" : e.dial || Math.round(e.watts)}
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, marginTop: 5, whiteSpace: "nowrap" }}>{name}</div>
            <div style={{ fontFamily: MONO, fontSize: 11.5, color: C.muted }}>{fmt(e.t)}</div>
          </div>
        );
      })}
    </div>
  );
}
