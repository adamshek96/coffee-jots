import { useMemo, useState } from "react";
import { InsightDeck } from "../components/InsightDeck";
import { PlaceHead } from "../components/PlaceHead";
import { Chip, S } from "../components/ui";
import { C } from "../lib/constants";
import { buildInsights, dealInsights } from "../lib/insights";
import { useStore } from "../store";

/** Which cards answer which question. "Lately" is the hand the app deals itself. */
const QUESTIONS: { q: string; ids: string[] | null }[] = [
  { q: "Lately", ids: null },
  { q: "Am I getting steadier?", ids: ["curve", "phases", "loss", "evenness"] },
  { q: "What do I like?", ids: ["ratings", "palate", "levels", "aromas"] },
  { q: "What have I been up to?", ids: ["roasts", "cadence", "green", "countries"] },
];

/** The journal read back, by question. Every chart is still behind the button. */
export function Learn() {
  const { st, set } = useStore();
  const [i, setI] = useState(0);
  const pool = useMemo(() => buildInsights(st.roasts, st.beans), [st.roasts, st.beans]);
  // Re-deals itself every second roast, so what's on top keeps turning up
  // something you haven't been staring at.
  const dealt = useMemo(() => dealInsights(pool, st.roasts.length), [pool, st.roasts.length]);
  const cardsFor = (ids: string[] | null) => (ids ? pool.filter((c) => ids.includes(c.id)) : dealt);
  // Several cards wait for a few roasts before they say anything.
  const asked = QUESTIONS.filter((x) => cardsFor(x.ids).length);
  const deck = cardsFor((asked[i] || QUESTIONS[0]).ids);

  return (
    <div>
      <PlaceHead title="Learn" sub="Your journal, by question" />
      {deck.length ? (
        <>
          <div
            className="noScrollbar"
            style={{ display: "flex", gap: 7, overflowX: "auto", margin: "0 -16px 4px", padding: "0 16px" }}
          >
            {asked.map((x, k) => (
              <Chip
                key={x.q}
                label={x.q}
                on={k === i}
                onClick={() => setI(k)}
                style={{ flexShrink: 0, padding: "11px 16px", fontWeight: 600, whiteSpace: "nowrap" }}
              />
            ))}
          </div>
          {/* A new question deals a new hand, starting from its first card. */}
          <InsightDeck key={i} deck={deck} />
          <button
            onClick={() => set({ screen: "analytics" })}
            className="pressY"
            style={{ ...S.secondaryBtn, width: "100%", marginTop: 8 }}
          >
            See every chart
          </button>
        </>
      ) : (
        <div style={{ ...S.card, fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
          Your roasts start telling you things here once you've logged one.
        </div>
      )}
    </div>
  );
}
