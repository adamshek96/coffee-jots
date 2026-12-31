import { BrewRow, useNow } from "../components/brew";
import { Jar } from "../components/MiniBag";
import { PlaceHead } from "../components/PlaceHead";
import { S } from "../components/ui";
import { brewTitle, isSteeping, newBrew, readyAt, steepStatus } from "../lib/brew";
import { C, MONO } from "../lib/constants";
import { useStore } from "../store";

/** What's steeping, then every cup so far, newest first. */
export function Brews() {
  const { st, set } = useStore();
  const now = useNow();
  const canBrew = st.roasts.length > 0;
  // Soonest ready first; ones with no planned end sit last.
  const steeping = st.brews
    .filter(isSteeping)
    .sort((x, y) => (readyAt(x) ?? Infinity) - (readyAt(y) ?? Infinity) || 0);
  const past = st.brews.filter((b) => !isSteeping(b));

  return (
    <div>
      <PlaceHead title="Brew" sub={steeping.length ? "Steeping, then in the cup" : "From the bag to the cup"} />

      {steeping.map((b) => {
        const s = steepStatus(b, now);
        const at = readyAt(b);
        const frac = at ? (now - b.steepStartAt!) / (at - b.steepStartAt!) : 0.5;
        return (
          <button
            key={b.id}
            onClick={() => set({ screen: "brew", brewId: b.id })}
            className="press"
            style={{
              ...S.card,
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: 18,
              marginBottom: 12,
              cursor: "pointer",
              textAlign: "left",
              fontFamily: "inherit",
              color: C.ink,
              border: `1px solid ${s.ready ? C.rust : C.hair}`,
            }}
          >
            <span style={{ flexShrink: 0 }}>
              <Jar frac={frac} w={82} />
            </span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 700, fontSize: 17, letterSpacing: "-0.01em" }}>{s.title}</span>
              <span
                style={{
                  display: "block",
                  fontFamily: MONO,
                  fontSize: 14,
                  fontWeight: 700,
                  color: s.ready ? C.rust : C.ink,
                  marginTop: 4,
                }}
              >
                {s.sub}
              </span>
              <span style={{ display: "block", fontSize: 12.5, color: C.muted, marginTop: 6 }}>
                {brewTitle(b, st.roasts)}
              </span>
            </span>
          </button>
        );
      })}

      <button
        onClick={() => set({ screen: "brewEdit", brewDraft: newBrew(st.roasts, st.brews), brewId: null })}
        disabled={!canBrew}
        className="pressY"
        style={{ ...S.secondaryBtn, width: "100%", opacity: canBrew ? 1 : 0.4, marginBottom: 18 }}
      >
        + &nbsp;New brew
      </button>

      {past.length ? <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Past cups</div> : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {past.map((b) => (
          <BrewRow key={b.id} b={b} now={now} onClick={() => set({ screen: "brew", brewId: b.id })} />
        ))}
        {st.brews.length === 0 ? (
          <div style={{ ...S.card, fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
            {canBrew
              ? "No brews yet. Log one and its cup rating shows up under the roast it came from."
              : "A brew starts from a roast. Log your first roast, then come back here."}
          </div>
        ) : null}
      </div>
    </div>
  );
}
