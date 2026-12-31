import { useMemo, useState } from "react";
import { BestRoasts } from "../components/BestRoasts";
import { InsightDeck } from "../components/InsightDeck";
import { JotsMark } from "../components/JotsMark";
import { NextUp } from "../components/NextUp";
import { Avatar } from "../components/PlaceHead";
import { Stamp } from "../components/Stamp";
import { useNow } from "../components/brew";
import { Chip, S } from "../components/ui";
import { originStamps, stampify } from "../lib/calc";
import { C, MONO } from "../lib/constants";
import { beanScores } from "../lib/findings";
import { buildInsights, dealInsights } from "../lib/insights";
import { waiting } from "../lib/nav";
import { useStore } from "../store";

const WEEK = 7 * 24 * 3600 * 1000;

/** Which cards answer which question. "Lately" is the hand the app deals itself. */
const QUESTIONS: { q: string; ids: string[] | null }[] = [
  { q: "Lately", ids: null },
  { q: "Am I getting steadier?", ids: ["curve", "phases", "loss", "evenness"] },
  { q: "What do I like?", ids: ["ratings", "palate", "levels", "aromas"] },
  { q: "What have I been up to?", ids: ["roasts", "cadence", "green", "countries"] },
];

/** The front page: what to do next, and what the journal has worked out. */
export function Learn() {
  const store = useStore();
  const { st, set } = store;
  const now = useNow();
  const [i, setI] = useState(0);
  const pool = useMemo(() => buildInsights(st.roasts, st.beans), [st.roasts, st.beans]);
  // Re-deals itself every second roast, so what's on top keeps turning up
  // something you haven't been staring at.
  const dealt = useMemo(() => dealInsights(pool, st.roasts.length), [pool, st.roasts.length]);
  const cardsFor = (ids: string[] | null) => (ids ? pool.filter((c) => ids.includes(c.id)) : dealt);
  // Several cards wait for a few roasts before they say anything.
  const asked = QUESTIONS.filter((x) => cardsFor(x.ids).length);
  const deck = cardsFor((asked[i] || QUESTIONS[0]).ids);
  const next = waiting(st.roasts, st.brews, now)[0];
  const scores = beanScores(st.roasts);

  const stamps = originStamps(st.roasts);
  const teaserStamps = stamps.length
    ? // Overlap only slightly: the inked rings collide into mush past about -8.
      stamps.slice(0, 3).map((s, k) => stampify(s, k, 50, false, 0, k ? -8 : 0))
    : [stampify({ origin: "Ethiopia" }, 0, 54, true, 0, 0)];

  // weekly backup nudge: roasted in the last week, but no export for 7+ days
  const last = st.roasts[0];
  const needsBackup =
    !!last &&
    now - (last.finishedAt || last.createdAt) < WEEK &&
    (st.settings.lastExportAt == null || now - st.settings.lastExportAt > WEEK);

  return (
    <div>
      <div style={{ marginBottom: 16, display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <JotsMark size={34} tile drop />
            {/* The product is always Jots at the top; a roastery name is a
                subtitle, never a replacement for the name. */}
            <h1 style={{ margin: 0, fontSize: 32, lineHeight: 1.1, fontWeight: 700, letterSpacing: "-0.03em" }}>Jots</h1>
          </div>
          <div style={{ fontSize: 13.5, color: C.muted, marginTop: 5 }}>
            {st.settings.profile.roastery || "What your roasts are telling you"}
          </div>
        </div>
        <Avatar />
      </div>

      {next ? <NextUp w={next} /> : null}

      <BestRoasts />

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
            style={{ ...S.secondaryBtn, width: "100%", margin: "6px 0 14px" }}
          >
            See every chart
          </button>
        </>
      ) : (
        <div style={{ ...S.card, fontSize: 13.5, color: C.muted, lineHeight: 1.5, marginBottom: 14 }}>
          Your roasts start telling you things here once you've logged one. Turn the dial to Roast to begin.
        </div>
      )}

      {scores.length > 1 ? (
        <section style={{ ...S.card, marginBottom: 14 }}>
          <h2 style={{ margin: "0 0 4px", fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em" }}>Your beans, best first</h2>
          {scores.slice(0, 6).map((b) => {
            const id = st.beans.find((x) => x.name === b.name)?.id;
            return (
              <button
                key={b.name}
                onClick={() => set({ screen: "bags", shelf: "beans", beanOpen: id || null })}
                className="press"
                style={{
                  display: "block",
                  width: "100%",
                  border: "none",
                  background: "none",
                  padding: "9px 0 0",
                  font: "inherit",
                  color: C.ink,
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <span style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13.5 }}>
                  <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.name}</span>
                  <span style={{ flexShrink: 0, fontFamily: MONO, fontSize: 12.5 }}>
                    {b.rating.toFixed(1)}★ <span style={{ color: C.muted }}>×{b.n}</span>
                  </span>
                </span>
                <span style={{ display: "block", height: 8, borderRadius: 4, background: C.field, marginTop: 5, overflow: "hidden" }}>
                  <span
                    style={{
                      display: "block",
                      height: "100%",
                      width: `${(b.rating / 5) * 100}%`,
                      borderRadius: 4,
                      background: C.rust,
                      // One roast is a first impression, not a score.
                      opacity: b.n < 3 ? 0.45 : 1,
                    }}
                  />
                </span>
              </button>
            );
          })}
          {scores.slice(0, 6).some((b) => b.n < 3) ? (
            <div style={{ fontSize: 12.5, color: C.muted, marginTop: 11 }}>Pale bars are beans you've roasted only once or twice.</div>
          ) : null}
        </section>
      ) : null}

      <div
        onClick={() => set({ screen: "passport" })}
        className="press"
        style={{
          ...S.card,
          padding: "14px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          cursor: "pointer",
          animation: "cjIn 400ms cubic-bezier(0.22, 0.61, 0.36, 1)",
          animationDelay: "280ms",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex" }}>
            {teaserStamps.map((s, i) => (
              <div key={i} style={{ marginLeft: s.ml }}>
                <Stamp s={s} />
              </div>
            ))}
          </div>
          <div>
            <div style={S.sectionLabel}>Passport</div>
            <div style={{ fontWeight: 700, fontSize: 16, marginTop: 1 }}>
              {stamps.length + (stamps.length === 1 ? " country" : " countries")}
            </div>
            <div style={{ fontSize: 12, color: C.muted }}>a stamp per bean origin</div>
          </div>
        </div>
        <span style={{ fontSize: 17, color: C.muted }}>→</span>
      </div>

      {needsBackup ? (
        <div
          style={{
            ...S.card,
            border: `1.5px solid ${C.rust}`,
            padding: "12px 14px",
            marginTop: 14,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Back up this week's roasts?</div>
            <div style={{ fontSize: 12.5, color: C.muted, marginTop: 2 }}>You haven't exported in over a week.</div>
          </div>
          <button
            onClick={store.exportJournal}
            className="pressY"
            style={{
              flexShrink: 0,
              border: "none",
              background: C.rust,
              color: C.cream,
              borderRadius: 11,
              padding: "12px 13px",
              fontFamily: "inherit",
              fontSize: 13.5,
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
