import { useState } from "react";
import { roastName } from "../lib/brew";
import { C, MONO } from "../lib/constants";
import { bagLine, bagOf, counter } from "../lib/shelf";
import type { Bag } from "../lib/shelf";
import { useStore } from "../store";
import { newBrew, trim1 } from "../lib/brew";
import { BrewRow, useNow } from "./brew";
import { MiniBag } from "./MiniBag";
import { Chip, S } from "./ui";

/** The bags you have, lined up in the order to brew them. Tap one to pick it up. */
export function Counter() {
  const { st, set } = useStore();
  const now = useNow();
  const all = st.roasts.map((r) => bagOf(r, st.brews, now));
  const groups = {
    out: counter(st.roasts, st.brews, now),
    brewed: all.filter((b) => b.brews.length),
    gifted: all.filter((b) => b.state === "gifted"),
  };
  const line = groups[st.counter];
  const picked = line.find((b) => b.r.id === st.bagId) || line[0];
  const none = {
    out: "Nothing on the counter. Bags sit here for three weeks after you roast them.",
    brewed: "Bags you've brewed gather here, with every cup you made from them.",
    gifted: "Pick up a bag on the counter and mark it as a gift, and it lands here.",
  }[st.counter];

  return (
    <section style={{ marginBottom: 22 }}>
      <div style={{ display: "flex", gap: 7, marginBottom: 10 }}>
        {(
          [
            ["out", "On the counter"],
            ["brewed", "Brewed"],
            ["gifted", "Gifted"],
          ] as const
        ).map(([k, label]) => (
          <Chip
            key={k}
            label={`${label} ${groups[k].length}`}
            on={st.counter === k}
            onClick={() => set({ counter: k, bagId: null })}
            style={{ padding: "11px 13px", fontWeight: 600, whiteSpace: "nowrap" }}
          />
        ))}
      </div>

      {picked ? (
        <>
          <div className="noScrollbar" style={{ display: "flex", gap: 4, overflowX: "auto", margin: "0 -16px", padding: "6px 12px 0" }}>
            {line.map((b, i) => {
              const on = b.r.id === picked.r.id;
              const says = st.counter === "out" ? bagLine(b, i === 0) : st.counter === "gifted" ? b.r.gone?.to || "gifted" : `${b.brews.length} brew${b.brews.length === 1 ? "" : "s"}`;
              return (
                <button
                  key={b.r.id}
                  onClick={() => set({ bagId: b.r.id })}
                  aria-pressed={on}
                  aria-label={`Batch ${b.r.batch || 1}, ${b.r.beanName}, ${says}`}
                  className="pressS"
                  style={{
                    flex: "0 0 92px",
                    border: "none",
                    background: "none",
                    padding: "4px 0 0",
                    cursor: "pointer",
                    color: C.ink,
                    fontFamily: "inherit",
                  }}
                >
                  <span
                    style={{
                      display: "flex",
                      justifyContent: "center",
                      transform: on ? "translateY(-4px) scale(1.06)" : "none",
                      transition: "transform 180ms cubic-bezier(0.34, 1.4, 0.5, 1)",
                      opacity: b.state === "resting" ? 0.62 : 1,
                    }}
                  >
                    <MiniBag r={b.r} w={62} mark={b.state === "gifted" ? "gifted" : b.brews.length ? "brewed" : undefined} />
                  </span>
                  <span
                    style={{
                      display: "block",
                      fontSize: 12.5,
                      fontWeight: on ? 700 : 500,
                      color: says === "brew first" ? C.rust : on ? C.ink : C.muted,
                      margin: "6px 0 9px",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {says}
                  </span>
                  <span style={{ display: "block", height: 4, borderRadius: 2, margin: "0 20px", background: on ? C.olive : "transparent" }} />
                </button>
              );
            })}
          </div>
          <Held key={picked.r.id} b={picked} />
        </>
      ) : (
        <div style={{ ...S.card, fontSize: 13.5, color: C.muted, lineHeight: 1.5 }}>{none}</div>
      )}
    </section>
  );
}

function standing(b: Bag): string {
  const day = b.day === 0 ? "Roasted today" : `Day ${b.day}`;
  switch (b.state) {
    case "resting":
      return `${day}. Let it rest ${b.wait === 1 ? "one more day" : b.wait + " more days"}.`;
    case "ready":
      return `${day}. Rested and good to brew.`;
    case "fading":
      return `${day}. Past its best soon, so use it or gift it.`;
    case "past":
      return `Roasted ${b.day} days ago.`;
    case "gifted":
      return `Given ${b.r.gone?.to ? "to " + b.r.gone.to : "away"} ${new Date(b.r.gone!.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}.`;
    case "finished":
      return "All used up.";
    default:
      return `${day}. Brewed, bag empty.`;
  }
}

/** The bag in your hand: how it's doing, what came of it, and what to do with it. */
function Held({ b }: { b: Bag }) {
  const { st, set, setGone } = useStore();
  const now = useNow();
  const [gifting, setGifting] = useState(false);
  const [to, setTo] = useState("");
  const { r } = b;
  const act = { ...S.secondaryBtn, flex: 1, padding: "12px 6px", fontSize: 14, background: C.field } as const;

  return (
    <div style={{ ...S.card, padding: 14 }}>
      <button
        onClick={() => set({ screen: "detail", detailId: r.id, compareId: null })}
        className="press"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          width: "100%",
          border: "none",
          background: "none",
          padding: 0,
          font: "inherit",
          color: C.ink,
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontWeight: 700, fontSize: 16, lineHeight: 1.25 }}>{roastName(r)}</span>
          <span style={{ display: "block", fontSize: 13.5, color: C.muted, marginTop: 3 }}>
            {standing(b)}
            {b.left != null && !r.gone && b.left > 0 ? (
              <>
                {" "}
                <span style={{ fontFamily: MONO, fontSize: 12.5 }}>{trim1(b.left)}g</span> left.
              </>
            ) : null}
          </span>
        </span>
        <span style={{ fontSize: 17, color: C.muted }}>→</span>
      </button>

      {b.brews.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
          {b.brews.map((x) => (
            <BrewRow key={x.id} b={x} now={now} onClick={() => set({ screen: "brew", brewId: x.id })} />
          ))}
        </div>
      ) : null}

      {r.gone ? (
        <button onClick={() => setGone(r.id, null)} className="pressY" style={{ ...act, width: "100%", marginTop: 12 }}>
          Put it back on the counter
        </button>
      ) : gifting ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setGone(r.id, { at: Date.now(), how: "gifted", to: to.trim() || undefined });
          }}
          style={{ display: "flex", gap: 8, marginTop: 12 }}
        >
          <input
            autoFocus
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="Who for? (optional)"
            aria-label="Who the bag is for"
            style={{ ...S.input, fontSize: 16, flex: 1, minWidth: 0 }}
          />
          <button type="submit" className="pressY" style={{ ...S.primaryBtn, width: "auto", padding: "12px 18px", fontSize: 14.5 }}>
            Gift it
          </button>
        </form>
      ) : (
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          {b.state !== "brewed" ? (
            <button
              onClick={() => set({ screen: "brewEdit", brewDraft: newBrew(st.roasts, st.brews, r.id), brewId: null })}
              className="pressY"
              style={{ ...act, border: "none", background: C.olive, color: C.cream }}
            >
              Brew
            </button>
          ) : null}
          <button onClick={() => setGifting(true)} className="pressY" style={act}>
            Gift
          </button>
          <button onClick={() => setGone(r.id, { at: Date.now(), how: "finished" })} className="pressY" style={act}>
            All gone
          </button>
        </div>
      )}
    </div>
  );
}
