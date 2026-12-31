import { useLayoutEffect, useRef, useState } from "react";
import { bagArtFor } from "../lib/bagArt";
import { C, GROT, MONO } from "../lib/constants";
import type { Insight } from "../lib/insights";
import { useStore } from "../store";
import { CoffeeBag } from "./CoffeeBag";
import { MiniViz } from "./MiniViz";

// Trading-card proportions — 2.5 × 3.5 inches is 1:1.4, and the deck only
// reads as something you're holding if it keeps that shape. Fixed in px so
// the snap maths has something concrete to round against.
const CARD_W = 268;
const CARD_H = 375;
// Roughly how tall the chart in a card's art window comes out. Only a hint
// to MiniViz about how much detail is worth drawing — the window itself is
// what sets the size, so these don't need to be exact.
const ART_H = 150;
/** The chart on the roast card, which gives most of its height to the bag. */
const ROAST_ART_H = 62;
const CARD_GAP = 14;
const CARD_STEP = CARD_W + CARD_GAP;

/** The hand of cards: flick through it, tap one to open what it's about. */
export function InsightDeck({ deck }: { deck: Insight[] }) {
  const { st, set } = useStore();
  // which card in the analytics flip-strip is currently centered
  const [activeCard, setActiveCard] = useState(0);
  const stripRef = useRef<HTMLDivElement>(null);
  // side padding that centers the first/last card — measured off the strip's
  // own rendered width rather than a CSS percentage, since percentage padding
  // resolves against the containing block, not this element's own (negative-
  // margin-expanded) box, and the two aren't the same width here
  const [stripPad, setStripPad] = useState(16);
  const stripHomed = useRef(false);
  // Before paint, not after: mandatory snapping acts on whatever padding is in
  // place at first layout, and with the default 16 the first card's centred
  // position sits at a negative scroll it can't reach — so the strip snaps to
  // the second card and stays there. Measure, then park it on the first card
  // once, leaving later resizes to keep whatever card you were reading.
  useLayoutEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const measure = () => {
      setStripPad(Math.max(16, (el.clientWidth - CARD_W) / 2));
      if (!stripHomed.current) {
        stripHomed.current = true;
        el.scrollLeft = 0;
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** The printed bag for a card that's about one roast, if it is. */
  const bagFor = (id?: string) => {
    const r = id && st.roasts.find((x) => x.id === id);
    return r ? bagArtFor(st.settings.profile, r) : null;
  };

  return (
    <>
      <div
        ref={stripRef}
        className="noScrollbar"
        onScroll={() => {
          const el = stripRef.current;
          if (!el) return;
          const idx = Math.round(el.scrollLeft / CARD_STEP);
          setActiveCard(Math.max(0, Math.min(deck.length - 1, idx)));
        }}
        style={{
          display: "flex",
          gap: CARD_GAP,
          overflowX: "auto",
          scrollSnapType: "x mandatory",
          paddingTop: 12,
          paddingBottom: 14,
          margin: "0 -16px",
          paddingLeft: stripPad,
          paddingRight: stripPad,
          // the cards turn in real space rather than just scaling — what makes
          // the one in front read as held rather than drawn
          perspective: 900,
        }}
      >
        {deck.map((c, i) => {
          const active = i === activeCard;
          const side = i < activeCard ? 1 : -1;
          const bag = bagFor(c.roastId);
          return (
            <div
              key={c.id}
              onClick={() =>
                c.roastId
                  ? set({ detailId: c.roastId, compareId: null, screen: "detail" })
                  : set({ screen: "analytics" })
              }
              className="press cjIn"
              style={{
                animationDelay: `${Math.min(i, 6) * 45}ms`,
                flex: "0 0 auto",
                width: CARD_W,
                scrollSnapAlign: "center",
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  background: "#DAD3C3",
                  borderRadius: 18,
                  padding: 9,
                  height: CARD_H,
                  display: "flex",
                  flexDirection: "column",
                  transform: active ? "rotateY(0deg) scale(1)" : `rotateY(${side * 13}deg) scale(0.93)`,
                  opacity: active ? 1 : 0.72,
                  // a contact shadow under the card, not a glow around it
                  boxShadow: active
                    ? "0 1px 0 rgba(255,255,255,0.65) inset, 0 10px 20px -6px rgba(36,29,22,0.3), 0 2px 5px rgba(36,29,22,0.16)"
                    : "0 4px 10px -4px rgba(36,29,22,0.2)",
                  transition:
                    "transform 260ms cubic-bezier(0.22, 0.61, 0.36, 1), opacity 260ms, box-shadow 260ms",
                }}
              >
                {/* the printed face, inset from the card edge like a real one */}
                <div
                  style={{
                    flex: 1,
                    minHeight: 0,
                    display: "flex",
                    flexDirection: "column",
                    background: C.paperLight,
                    border: `1px solid ${C.hair}`,
                    borderRadius: 11,
                    padding: "11px 12px 12px",
                  }}
                >
                  <div
                    style={{
                      fontSize: 9.5,
                      textTransform: "uppercase",
                      letterSpacing: "0.12em",
                      color: C.muted,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {c.label}
                  </div>
                  <div
                    style={{
                      fontSize: c.mono ? 30 : 17,
                      fontWeight: 700,
                      letterSpacing: "-0.02em",
                      fontFamily: c.mono ? MONO : GROT,
                      lineHeight: 1.1,
                      marginTop: 3,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {c.value}
                  </div>

                  {/* On the card about one roast, the bag is the picture — it
                      takes the room the chart takes everywhere else, standing
                      on the card face rather than boxed in a window, with
                      that batch on its sticker.

                      A drag turns it instead of flicking the deck along: the
                      strip can't steal the gesture, which is the point of it
                      being here rather than being a picture of a bag. */}
                  {bag ? (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{ flex: 1, minHeight: 80, marginTop: 4 }}
                    >
                      <CoffeeBag
                        art={bag}
                        height="100%"
                        reach={1.2}
                        face="back"
                        label="Your coffee bag with this batch on the label — drag to turn it over"
                        onTap={() => set({ detailId: c.roastId!, compareId: null, screen: "detail" })}
                      />
                    </div>
                  ) : null}

                  {/* art window — the main picture on most cards, a strip
                      under the bag on the one that has one */}
                  <div
                    style={{
                      marginTop: bag ? 8 : 10,
                      // The chart inside measures itself against this window,
                      // so the window has to have a height of its own to
                      // measure. On most cards flex:1 supplies one; on the
                      // roast card, where the bag takes the slack instead,
                      // it has to be stated — leave it to the content and
                      // the two size off each other into nothing.
                      flex: bag ? `0 0 ${ROAST_ART_H + 22}px` : 1,
                      minHeight: 0,
                      flexShrink: 0,
                      display: "flex",
                      // Stretch, not centre: the chart inside sizes itself to
                      // this window, so centring it would hand it a height of
                      // nothing to measure against.
                      alignItems: "stretch",
                      background: C.field,
                      border: `1px solid ${C.hair}`,
                      borderRadius: 8,
                      padding: "10px 9px",
                    }}
                  >
                    {/* remounting on the active card replays its entrance motion */}
                    <MiniViz
                      key={c.id + (active ? "-live" : "")}
                      mini={c.mini}
                      live={active}
                      h={bag ? ROAST_ART_H : ART_H}
                      detail={bag ? true : undefined}
                    />
                  </div>

                  {/* the stat line */}
                  {c.stats.length ? (
                    <div
                      style={{
                        display: "flex",
                        gap: 6,
                        marginTop: 9,
                        paddingTop: 8,
                        borderTop: `1px solid ${C.hair}`,
                        flexShrink: 0,
                      }}
                    >
                      {c.stats.map((s) => (
                        <div key={s.k} style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 8,
                              textTransform: "uppercase",
                              letterSpacing: "0.07em",
                              color: C.faint,
                              fontWeight: 700,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {s.k}
                          </div>
                          <div
                            style={{
                              fontFamily: MONO,
                              fontSize: 12,
                              fontWeight: 700,
                              marginTop: 1,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {s.v}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {/* flavour text, the way a card carries it */}
                  <div
                    style={{
                      fontSize: 11,
                      color: C.muted,
                      marginTop: 9,
                      lineHeight: 1.35,
                      // Never squeezed: the bag above takes the slack, and a
                      // clamped line losing its descenders reads as a bug.
                      flexShrink: 0,
                      display: "-webkit-box",
                      // Two on the roast card: the bag above it has taken the
                      // room a third line would need, and its sentence is a
                      // bean name and a date rather than a finding.
                      WebkitLineClamp: bag ? 2 : 3,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {c.note}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 5, marginBottom: 6 }}>
        {deck.map((c, i) => (
          <div
            key={c.id}
            style={{
              width: i === activeCard ? 14 : 5,
              height: 5,
              borderRadius: 3,
              background: i === activeCard ? C.olive : C.hair,
              transition: "all 220ms cubic-bezier(0.22, 0.61, 0.36, 1)",
            }}
          />
        ))}
      </div>
    </>
  );
}
