import { BrewRow, useNow } from "../components/brew";
import { S, ScreenHeader } from "../components/ui";
import { newBrew } from "../lib/brew";
import { C } from "../lib/constants";
import { useStore } from "../store";

/** Every brew, newest first. */
export function Brews() {
  const { st, set } = useStore();
  const now = useNow();
  const canBrew = st.roasts.length > 0;

  return (
    <div>
      <ScreenHeader title="Brews" onBack={() => set({ screen: "home" })} />

      <button
        onClick={() => set({ screen: "brewEdit", brewDraft: newBrew(st.roasts, st.brews), brewId: null, brewBack: "brews" })}
        disabled={!canBrew}
        className="pressY"
        style={{ ...S.primaryBtn, opacity: canBrew ? 1 : 0.4, marginBottom: 14 }}
      >
        + &nbsp;New brew
      </button>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {st.brews.map((b) => (
          <BrewRow key={b.id} b={b} now={now} onClick={() => set({ screen: "brew", brewId: b.id, brewBack: "brews" })} />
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
