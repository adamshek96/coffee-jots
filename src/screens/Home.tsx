import { ClayObject } from "../components/ClayObject";
import { JotsMark } from "../components/JotsMark";
import { MiniBag } from "../components/MiniBag";
import { Avatar } from "../components/PlaceHead";
import { useNow } from "../components/brew";
import { S } from "../components/ui";
import { fmt } from "../lib/calc";
import { C, MONO } from "../lib/constants";
import { buildPopper } from "../lib/models/popper";
import { useWaiting } from "../components/PlaceDial";
import { waiting } from "../lib/nav";
import type { Waiting } from "../lib/nav";
import { useStore } from "../store";
import type { Roast } from "../types";

const WEEK = 7 * 24 * 3600 * 1000;

/** The Roast place, and where the app opens: the machine, and a way to start it. */
export function Home() {
  const store = useStore();
  const { st, set, startRoast } = store;
  const now = useNow();
  const roasts = st.roasts;
  const a = st.active;
  const next = waiting(roasts, st.brews, now)[0];

  const last = roasts[0] as Roast | undefined;
  const best = [...roasts].sort((x, y) => (y.rating || 0) - (x.rating || 0) || y.createdAt - x.createdAt)[0] as
    | Roast
    | undefined;

  // weekly backup nudge: roasted in the last week, but no export for 7+ days
  const lastRoast = last?.finishedAt || last?.createdAt || 0;
  const needsBackup =
    roasts.length > 0 &&
    Date.now() - lastRoast < WEEK &&
    (st.settings.lastExportAt == null || Date.now() - st.settings.lastExportAt > WEEK);

  const goDevices = () => set({ screen: "devices" });

  return (
    <div>
      <div style={{ marginBottom: 18, display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, animation: "cjSlideDown 500ms cubic-bezier(0.22, 0.61, 0.36, 1)" }}>
          <JotsMark size={34} tile drop />
          {/* The product is always Jots at the top; a roastery name is a
              subtitle, never a replacement for the name. */}
          <h1 style={{ margin: 0, fontSize: 32, fontWeight: 700, letterSpacing: "-0.03em", minWidth: 0 }}>Jots</h1>
        </div>
        <button
          onClick={goDevices}
          className="press"
          style={{
            marginTop: 5,
            display: "flex",
            alignItems: "center",
            gap: 6,
            background: "none",
            border: "none",
            padding: 0,
            cursor: "pointer",
            fontFamily: MONO,
            fontSize: 11,
            color: C.muted,
          }}
        >
          <span>{st.settings.profile.roastery || "personal roasting journal"} ·</span>
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              border: `1px solid ${C.hair}`,
              borderRadius: 999,
              padding: "2px 8px",
              color: C.ink,
              background: C.card,
            }}
          >
            {store.dev().name}
            <span style={{ fontSize: 9, opacity: 0.6 }}>▾</span>
          </span>
        </button>
        </div>
        <Avatar />
      </div>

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
            animation: "cjSlideUp 500ms cubic-bezier(0.22, 0.61, 0.36, 1)",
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

      {next ? <NextUp w={next} /> : null}

      {/* The machine, sitting on the page above the knob that starts it. No
          caption — it's the object itself doing the work. */}
      <ClayObject
        build={buildPopper}
        reach={1.5}
        lift={0.74}
        height={210}
        shadow={[1.5, 1.3]}
        inline
        label="Your roaster — drag to turn it"
      />

      <div style={{ ...S.sectionLabel, margin: "6px 0 8px" }}>Start from</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {last ? (
          <StartRow
            icon={<MiniBag r={last} w={36} />}
            title={last.beanName + " again"}
            sub={`last roast, B${last.batch || 1}${last.durationSec ? " · " + fmt(last.durationSec) : ""}`}
            onClick={() => startRoast({ roast: last })}
          />
        ) : null}
        {best && best.id !== last?.id && best.rating ? (
          <StartRow
            icon={<MiniBag r={best} w={36} />}
            title="Chase your best"
            sub={`B${best.batch || 1} ${best.beanName} · ${"★".repeat(best.rating)}`}
            onClick={() => startRoast({ roast: best })}
          />
        ) : null}
        <StartRow
          icon={<span style={{ fontSize: 26, color: C.olive, lineHeight: 1 }}>+</span>}
          title={last ? "Another bean" : "Start your first roast"}
          sub={last ? "pick from your shelf, or add one" : "pick a bean, weigh it, go"}
          onClick={() => startRoast()}
        />
      </div>

      {needsBackup ? (
        <div
          style={{
            ...S.card,
            border: `1.5px solid ${C.rust}`,
            padding: "12px 14px",
            marginTop: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            animation: "cjScaleIn 400ms cubic-bezier(0.34, 1.4, 0.5, 1)",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Back up this week's roasts?</div>
            <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
              You've roasted recently and haven't exported in a while.
            </div>
          </div>
          <button
            onClick={store.exportJournal}
            className="pressY"
            style={{
              flexShrink: 0,
              border: `1px solid ${C.rust}`,
              background: C.rust,
              color: C.cream,
              borderRadius: 11,
              padding: "10px 13px",
              fontFamily: "inherit",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Export now
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The one thing worth doing next, if there is one. */
function NextUp({ w }: { w: Waiting }) {
  const go = useWaiting();
  return (
    <button
      onClick={() => go(w)}
      className="press"
      style={{
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: C.ink,
        color: C.cream,
        border: "none",
        borderRadius: 16,
        padding: "12px 12px 12px 15px",
        marginBottom: 12,
        cursor: "pointer",
        textAlign: "left",
        fontFamily: "inherit",
      }}
    >
      <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#DE8A3B", flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontWeight: 700, fontSize: 15 }}>{w.title}</span>
        <span style={{ display: "block", fontSize: 12.5, opacity: 0.8, marginTop: 1 }}>{w.sub}</span>
      </span>
      <span
        style={{
          flexShrink: 0,
          background: C.cream,
          color: C.ink,
          borderRadius: 11,
          padding: "10px 14px",
          fontWeight: 700,
          fontSize: 14,
        }}
      >
        {w.cta}
      </span>
    </button>
  );
}

function StartRow({
  icon,
  title,
  sub,
  onClick,
}: {
  icon: JSX.Element;
  title: string;
  sub: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="press"
      style={{
        ...S.card,
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 13,
        padding: "9px 15px",
        minHeight: 66,
        cursor: "pointer",
        textAlign: "left",
        fontFamily: "inherit",
        color: C.ink,
      }}
    >
      <span style={{ width: 36, flexShrink: 0, textAlign: "center" }}>{icon}</span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontWeight: 600, fontSize: 15 }}>{title}</span>
        <span style={{ display: "block", fontFamily: MONO, fontSize: 11.5, color: C.muted, marginTop: 2 }}>{sub}</span>
      </span>
    </button>
  );
}
