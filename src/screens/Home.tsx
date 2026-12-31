import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNow } from "../components/brew";
import { ClayObject } from "../components/ClayObject";
import { CoffeeBag } from "../components/CoffeeBag";
import { JotsMark } from "../components/JotsMark";
import { MiniViz } from "../components/MiniViz";
import { Stamp } from "../components/Stamp";
import { S } from "../components/ui";
import { brewTitle, isSteeping, readyAt, steepStatus } from "../lib/brew";
import { fmt, lossPct, originStamps, stampify } from "../lib/calc";
import { C, GROT, LEVELS, MONO } from "../lib/constants";
import { bagArtFor } from "../lib/bagArt";
import { buildInsights, dealInsights } from "../lib/insights";
import { buildPopper } from "../lib/models/popper";
import { storageEstimate } from "../db";
import { useStore } from "../store";

const WEEK = 7 * 24 * 3600 * 1000;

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

export function Home() {
  const store = useStore();
  const { st, set, exportJournal, importJournal, savedAt } = store;
  const [dbSize, setDbSize] = useState("—");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterBean, setFilterBean] = useState<string | null>(null);
  // minimum stars, 0 = any
  const [filterRating, setFilterRating] = useState(0);
  const [filterLevel, setFilterLevel] = useState<string | null>(null);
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

  useEffect(() => {
    void storageEstimate().then(setDbSize);
  }, [st.roasts.length, savedAt]);

  const now = useNow();
  // Soonest ready first; ones with no planned end sit last.
  const steeping = st.brews.filter(isSteeping).sort((x, y) => (readyAt(x) ?? Infinity) - (readyAt(y) ?? Infinity) || 0);

  const roasts = st.roasts;
  const a = st.active;
  const stamps = originStamps(roasts);
  const total = roasts.length;
  const bc: Record<string, number> = {};
  roasts.forEach((r) => {
    if (r.beanName) bc[r.beanName] = (bc[r.beanName] || 0) + 1;
  });

  // The deck: every snapshot the data supports, then the hand dealt from it.
  // Re-deals itself every second roast, so what's on the front page keeps
  // turning up something you haven't been staring at.
  const pool = useMemo(() => buildInsights(roasts, st.beans), [roasts, st.beans]);
  const deck = useMemo(() => dealInsights(pool, total), [pool, total]);

  /** The printed bag for a card that's about one roast, if it is. */
  const bagFor = (id?: string) => {
    if (!id) return null;
    const r = roasts.find((x) => x.id === id);
    return r ? bagArtFor(st.settings.profile, r) : null;
  };

  const teaserStamps = stamps.length
    // Overlap only slightly — the inked rings collide into mush past about -8.
    ? stamps.slice(0, 3).map((s, i) => stampify(s, i, 50, false, 0, i ? -8 : 0))
    : [stampify({ origin: "Ethiopia" }, 0, 54, true, 0, 0)];

  const q = st.q.trim().toLowerCase();
  const filtered = roasts.filter((r) => {
    if (filterBean && r.beanName !== filterBean) return false;
    if (filterRating && (r.rating || 0) < filterRating) return false;
    if (filterLevel && r.roastLevel !== filterLevel) return false;
    if (!q) return true;
    // "14" or "b14" finds batch 14 — the thing you're actually searching for
    // half the time, which plain bean/origin/level text never used to catch.
    const hay = (
      r.beanName +
      " " +
      (r.origin || "") +
      " " +
      (r.roastLevel || "") +
      " " +
      (r.label || "") +
      " b" +
      (r.batch || 1)
    ).toLowerCase();
    return hay.includes(q);
  });
  const activeFilterCount = (filterBean ? 1 : 0) + (filterRating ? 1 : 0) + (filterLevel ? 1 : 0);
  const filterBeanOptions = Object.keys(bc).sort((x, y) => bc[y] - bc[x]);
  const filterLevelOptions = LEVELS.filter((L) => roasts.some((r) => r.roastLevel === L.name));

  // weekly backup nudge: roasted in the last week, but no export for 7+ days
  const lastRoast = roasts[0]?.finishedAt || roasts[0]?.createdAt || 0;
  const needsBackup =
    total > 0 &&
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
        <button
          onClick={() => set({ screen: "profile" })}
          className="press"
          aria-label="Your profile"
          style={{
            flexShrink: 0,
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: `1px solid ${C.hair}`,
            background: C.card,
            padding: 0,
            cursor: "pointer",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {st.settings.profile.avatar ? (
            <img
              src={st.settings.profile.avatar}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          ) : (
            <span style={{ fontFamily: MONO, fontSize: 13, fontWeight: 700, color: C.muted }}>
              {(st.settings.profile.displayName.trim()[0] || "·").toUpperCase()}
            </span>
          )}
        </button>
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

      {steeping.map((b) => {
        const s = steepStatus(b, now);
        return (
          <button
            key={b.id}
            onClick={() => set({ screen: "brew", brewId: b.id, brewBack: "home" })}
            className="press"
            style={{
              ...S.card,
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              padding: "14px 16px",
              marginBottom: 12,
              cursor: "pointer",
              textAlign: "left",
              fontFamily: "inherit",
              color: C.ink,
              border: `1px solid ${s.ready ? C.rust : C.hair}`,
            }}
          >
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 700, fontSize: 15 }}>{s.title}</span>
              <span style={{ display: "block", fontSize: 12, color: C.muted, marginTop: 1 }}>
                {brewTitle(b, roasts)}
              </span>
            </span>
            <span
              style={{ fontFamily: MONO, fontSize: 12, fontWeight: 700, color: s.ready ? C.rust : C.ink, flexShrink: 0 }}
            >
              {s.sub}
            </span>
          </button>
        );
      })}

      {/* The machine, sitting on the page above the button that starts it. No
          caption — on the home screen it's the object itself doing the work. */}
      <ClayObject
        build={buildPopper}
        reach={1.5}
        lift={0.74}
        height={210}
        shadow={[1.5, 1.3]}
        inline
        label="Your roaster — drag to turn it"
      />

      <button
        onClick={() =>
          set({
            screen: "setup",
            setupMode: st.beans.length ? "pick" : "new",
            setupBeanId: null,
            setupName: "",
            setupOrigin: "",
            setupProcess: "",
            setupDesc: "",
            setupFlavors: {},
            setupGreen: "",
            setupBatch: null,
            setupLabel: "",
          })
        }
        className="pressY"
        style={{ ...S.primaryBtn, letterSpacing: "0.01em" }}
      >
        + &nbsp;Start new roast
      </button>

      {st.pendingImport ? (
        <div style={{ ...S.card, border: `1.5px solid ${C.rust}`, padding: "14px 16px", marginTop: 12, animation: "cjScaleIn 400ms cubic-bezier(0.34, 1.4, 0.5, 1)" }}>
          <div style={{ ...S.sectionLabel, color: C.rust }}>Restore backup?</div>
          <div style={{ fontSize: 13, color: C.ink, marginTop: 6, lineHeight: 1.5 }}>
            This replaces the {roasts.length} roast{roasts.length === 1 ? "" : "s"}
            {st.brews.length ? ` and ${st.brews.length} brew${st.brews.length === 1 ? "" : "s"}` : ""} on this device with the{" "}
            {st.pendingImport.roasts.length}
            {st.brews.length || st.pendingImport.brews.length
              ? ` roasts and ${st.pendingImport.brews.length || "no"} brews`
              : ""}{" "}
            in the file. Your current journal can't be recovered afterwards unless
            you've exported it.
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button
              onClick={store.confirmImport}
              className="pressY"
              style={{
                flex: 1,
                border: `1px solid ${C.rust}`,
                background: C.rust,
                color: C.cream,
                borderRadius: 11,
                padding: 12,
                fontFamily: "inherit",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Replace journal
            </button>
            <button
              onClick={store.cancelImport}
              className="pressY"
              style={{
                flex: 1,
                border: `1px solid ${C.hair}`,
                background: "transparent",
                color: C.ink,
                borderRadius: 11,
                padding: 12,
                fontFamily: "inherit",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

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
            onClick={exportJournal}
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

      {/* brews */}
      <button
        onClick={() => set({ screen: "brews" })}
        className="press"
        style={{
          ...S.card,
          width: "100%",
          padding: "14px 16px",
          marginTop: 14,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "pointer",
          textAlign: "left",
          fontFamily: "inherit",
          color: C.ink,
        }}
      >
        <span>
          <span style={{ ...S.sectionLabel, display: "block" }}>Brews</span>
          <span style={{ display: "block", fontWeight: 700, fontSize: 16, marginTop: 1 }}>
            {st.brews.length ? st.brews.length + (st.brews.length === 1 ? " brew" : " brews") : "Log a cold brew"}
          </span>
        </span>
        <span style={{ fontSize: 17, color: C.muted }}>→</span>
      </button>

      {/* analytics strip */}
      <button
        onClick={() => set({ screen: "analytics" })}
        className="press"
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "none",
          border: "none",
          padding: 0,
          margin: "22px 0 8px",
          cursor: "pointer",
        }}
      >
        <span style={{ ...S.sectionLabel, fontFamily: "inherit" }}>Analytics</span>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            fontFamily: MONO,
            fontSize: 11,
            color: C.olive,
            border: `1px solid ${C.hair}`,
            borderRadius: 999,
            padding: "3px 9px",
            background: C.card,
          }}
        >
          see all →
        </span>
      </button>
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

      {/* passport teaser */}
      <div
        onClick={() => set({ screen: "passport" })}
        className="press"
        style={{
          ...S.card,
          padding: "14px 16px",
          marginTop: 14,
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

      {/* journal data */}
      <div style={{ ...S.card, padding: "14px 16px", marginTop: 12, animation: "cjIn 400ms cubic-bezier(0.22, 0.61, 0.36, 1)", animationDelay: "320ms" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={S.sectionLabel}>Journal data</div>
            <div style={{ fontFamily: MONO, fontSize: 11, color: C.ink, marginTop: 3 }}>
              {roasts.length} roasts · {st.brews.length} brews · {st.beans.length} beans · {st.devices.length} devices
            </div>
            <div style={{ fontFamily: MONO, fontSize: 10, color: C.faint, marginTop: 2 }}>
              {dbSize} on this device ·{" "}
              {savedAt
                ? "saved " + new Date(savedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
                : "saved on this device"}
            </div>
          </div>
          <span style={{ width: 9, height: 9, borderRadius: "50%", background: C.olive, flexShrink: 0 }} />
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button
            onClick={exportJournal}
            className="pressY"
            style={{
              flex: 1,
              border: `1px solid ${C.olive}`,
              background: C.olive,
              color: C.cream,
              borderRadius: 11,
              padding: 11,
              fontFamily: "inherit",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Export backup
          </button>
          <label
            style={{
              flex: 1,
              border: `1px solid ${C.hair}`,
              borderRadius: 11,
              padding: 11,
              fontFamily: "inherit",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              color: C.ink,
              textAlign: "center",
            }}
          >
            Restore
            <input
              type="file"
              accept="application/json"
              onChange={(e) => {
                const f = e.target.files && e.target.files[0];
                if (f) importJournal(f);
                e.target.value = "";
              }}
              style={{ display: "none" }}
            />
          </label>
        </div>
      </div>
      <div style={{ textAlign: "center", marginTop: 10 }}>
        <button
          onClick={() => set({ screen: "onboard", obStep: 0, obScan: {} })}
          style={{
            border: "none",
            background: "none",
            color: C.muted,
            fontFamily: MONO,
            fontSize: 11,
            textDecoration: "underline",
            cursor: "pointer",
            padding: 6,
          }}
        >
          replay first-run setup
        </button>
      </div>

      {/* roast log */}
      <div style={{ ...S.sectionLabel, margin: "22px 0 10px" }}>Roast log</div>
      <div style={{ display: "flex", gap: 8, marginBottom: filtersOpen ? 10 : 12 }}>
        <input
          value={st.q}
          onChange={(e) => set({ q: e.target.value })}
          placeholder="Search your roasts, or a batch number…"
          style={{ ...S.input, flex: 1, minWidth: 0 }}
        />
        {roasts.length > 3 ? (
          <button
            onClick={() => setFiltersOpen((v) => !v)}
            className="pressS"
            style={{
              flexShrink: 0,
              padding: "0 14px",
              borderRadius: 11,
              border: `1px solid ${activeFilterCount || filtersOpen ? C.olive : C.hair}`,
              background: activeFilterCount ? C.olive : filtersOpen ? "#DDE3CC" : C.field,
              color: activeFilterCount ? C.cream : C.ink,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "inherit",
              whiteSpace: "nowrap",
            }}
          >
            Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}
          </button>
        ) : null}
      </div>

      {filtersOpen ? (
        <div style={{ ...S.card, marginBottom: 12, display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <div style={{ ...S.mono9, marginBottom: 7 }}>BEAN</div>
            <div className="noScrollbar" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
              <button
                onClick={() => setFilterBean(null)}
                style={{
                  flexShrink: 0,
                  padding: "6px 11px",
                  borderRadius: 999,
                  border: `1px solid ${!filterBean ? C.olive : C.hair}`,
                  background: !filterBean ? C.olive : C.field,
                  color: !filterBean ? C.cream : C.ink,
                  fontSize: 12,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
              >
                Any
              </button>
              {filterBeanOptions.map((name) => {
                const on = filterBean === name;
                return (
                  <button
                    key={name}
                    onClick={() => setFilterBean(on ? null : name)}
                    style={{
                      flexShrink: 0,
                      padding: "6px 11px",
                      borderRadius: 999,
                      border: `1px solid ${on ? C.olive : C.hair}`,
                      background: on ? C.olive : C.field,
                      color: on ? C.cream : C.ink,
                      fontSize: 12,
                      cursor: "pointer",
                      fontFamily: "inherit",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {name} <span style={{ opacity: 0.6 }}>×{bc[name]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div style={{ ...S.mono9, marginBottom: 7 }}>RATING, AT LEAST</div>
            <div style={{ display: "flex", gap: 6 }}>
              {[0, 3, 4, 5].map((n) => {
                const on = filterRating === n;
                return (
                  <button
                    key={n}
                    onClick={() => setFilterRating(n)}
                    style={{
                      flex: 1,
                      padding: "7px 4px",
                      borderRadius: 999,
                      border: `1px solid ${on ? C.olive : C.hair}`,
                      background: on ? C.olive : C.field,
                      color: on ? C.cream : C.ink,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    {n === 0 ? "Any" : n + "★+"}
                  </button>
                );
              })}
            </div>
          </div>

          {filterLevelOptions.length > 1 ? (
            <div>
              <div style={{ ...S.mono9, marginBottom: 7 }}>ROAST LEVEL</div>
              <div className="noScrollbar" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
                <button
                  onClick={() => setFilterLevel(null)}
                  style={{
                    flexShrink: 0,
                    padding: "6px 11px",
                    borderRadius: 999,
                    border: `1px solid ${!filterLevel ? C.olive : C.hair}`,
                    background: !filterLevel ? C.olive : C.field,
                    color: !filterLevel ? C.cream : C.ink,
                    fontSize: 12,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  Any
                </button>
                {filterLevelOptions.map((L) => {
                  const on = filterLevel === L.name;
                  return (
                    <button
                      key={L.name}
                      onClick={() => setFilterLevel(on ? null : L.name)}
                      style={{
                        flexShrink: 0,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "6px 11px",
                        borderRadius: 999,
                        border: `1px solid ${on ? L.c : C.hair}`,
                        background: on ? L.c : C.field,
                        color: on ? (L.light ? C.ink : C.cream) : C.ink,
                        fontSize: 12,
                        cursor: "pointer",
                        fontFamily: "inherit",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {L.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {activeFilterCount ? (
            <button
              onClick={() => {
                setFilterBean(null);
                setFilterRating(0);
                setFilterLevel(null);
              }}
              style={{
                alignSelf: "flex-start",
                border: "none",
                background: "none",
                color: C.rust,
                fontSize: 12,
                fontWeight: 600,
                textDecoration: "underline",
                cursor: "pointer",
                fontFamily: "inherit",
                padding: 2,
              }}
            >
              clear filters
            </button>
          ) : null}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div style={{ ...S.card, fontSize: 13, color: C.muted }}>
          {roasts.length === 0
            ? "No roasts yet. Tap Start new roast to log your first one."
            : activeFilterCount && !q
              ? "No roasts match these filters."
              : `No roasts match “${st.q}”.`}
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {filtered.map((r, i) => {
          const loss = lossPct(r);
          const LV = LEVELS.find((x) => x.name === r.roastLevel);
          return (
            <div
              key={r.id}
              onClick={() => set({ detailId: r.id, compareId: null, screen: "detail" })}
              className="press cjIn"
              style={{
                // capped so a long journal doesn't leave the last rows waiting
                animationDelay: `${Math.min(i, 7) * 40}ms`,
                ...S.card,
                padding: "14px 16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                <span
                  style={{
                    fontFamily: MONO,
                    fontSize: 12,
                    fontWeight: 700,
                    color: C.muted,
                    border: `1px solid ${C.hair}`,
                    borderRadius: 8,
                    padding: "5px 6px",
                    flexShrink: 0,
                  }}
                >
                  B{r.batch || 1}
                </span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 600, fontSize: 15 }}>
                    {r.beanName}
                    {r.label ? (
                      <span
                        style={{
                          display: "inline-block",
                          marginLeft: 7,
                          verticalAlign: "middle",
                          fontFamily: MONO,
                          fontSize: 10,
                          fontWeight: 700,
                          letterSpacing: "0.03em",
                          color: C.rust,
                          background: C.rust + "1F",
                          borderRadius: 999,
                          padding: "2px 8px",
                        }}
                      >
                        {r.label}
                      </span>
                    ) : null}
                  </span>
                  <span style={{ display: "block", fontSize: 12, color: C.muted, fontFamily: MONO, marginTop: 2 }}>
                    {new Date(r.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
                      (r.durationSec ? " · " + fmt(r.durationSec) : "") +
                      (loss != null ? " · −" + loss.toFixed(1) + "%" : "")}
                  </span>
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, flexShrink: 0 }}>
                {r.roastLevel ? (
                  <span
                    style={{
                      fontSize: 11,
                      padding: "4px 10px",
                      borderRadius: 999,
                      background: LV?.c || "#E2E7D4",
                      color: LV?.light ? C.ink : C.cream,
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {r.roastLevel}
                  </span>
                ) : null}
                <span style={{ fontSize: 10, color: C.rust, letterSpacing: 1 }}>
                  {r.rating ? "★".repeat(r.rating) : ""}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
