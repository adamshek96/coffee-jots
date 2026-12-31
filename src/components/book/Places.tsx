import { useMemo, useState } from "react";
import { originStamps, stampify, STAMP_COLORS } from "../../lib/calc";
import { C, GHOST_ORIGINS } from "../../lib/constants";
import { ORIGIN_LORE } from "../../lib/originLore";
import { callName, many, meanRating, oldestFirst, onDay } from "../../lib/progress";
import { useStore } from "../../store";
import { Stamp } from "../Stamp";
import { Head } from "./charts";

const TILT = [3, -4, 2, -3, 5, -2, 4, -5, 1];
/** Three across, on whatever phone this is. */
const INK = Math.min(104, Math.floor((Math.min(window.innerWidth, 430) - 74) / 3));

export function Places() {
  const { st, set, toggleWishlist } = useStore();
  const stamps = useMemo(() => originStamps(st.roasts), [st.roasts]);
  const [open, setOpen] = useState<string | null>(null);
  const have = new Set(stamps.map((s) => s.origin.toLowerCase()));
  const ghosts = GHOST_ORIGINS.filter((o) => !have.has(o.toLowerCase())).slice(0, Math.max(3, 9 - stamps.length));
  const newest = stamps[stamps.length - 1];
  const rs = open ? oldestFirst(st.roasts).filter((r) => (r.origin || "").trim().toLowerCase() === open.toLowerCase()) : [];
  const wants = st.settings.wishlist.filter((o) => !have.has(o.toLowerCase()));
  const i = stamps.findIndex((s) => s.origin === open);

  return (
    <>
      <Head h={stamps.length ? `${many(stamps.length, "country", "countries")} in your cup so far` : "Your first stamp is waiting"}>
        {newest ? `Newest is ${newest.origin}, ${onDay(newest.firstTs!)}. Tap a stamp to open it.` : "Roast a bean with an origin set and it lands here."}
      </Head>
      <div className="stampGrid">
        {stamps.map((s, k) => (
          <button key={s.origin} aria-pressed={open === s.origin} aria-label={`${s.origin}, ${many(s.count || 0, "roast")}`} onClick={() => setOpen(open === s.origin ? null : s.origin)}>
            <div className="cjStamp" style={{ animationDelay: `${k * 90}ms`, translate: `0 ${TILT[k % 9]}px` }}>
              <Stamp s={stampify(s, k, INK, false)} showDate />
            </div>
          </button>
        ))}
        {open ? null : ghosts.map((o, k) => {
          const on = st.settings.wishlist.includes(o);
          return (
            <button key={o} aria-label={`${o}, not roasted yet`} onClick={() => toggleWishlist(o)}>
              <Stamp s={{ ...stampify({ origin: o }, k, INK, true), c: on ? C.rust : "#6F6757", top: on ? "ON THE LIST" : "TO ROAST", mid: on ? "✓" : "?" }} />
            </button>
          );
        })}
      </div>
      {open && rs.length ? (
        <div className="bkCard cjSlideUp" key={open} style={{ borderTop: `3px solid ${STAMP_COLORS[i % STAMP_COLORS.length]}` }}>
          <h3>{open}</h3>
          <div className="bkSub">
            {[...new Set(rs.map(callName))].join(", ")}. {many(rs.length, "roast")}
            {meanRating(rs) ? `, ${meanRating(rs)!.toFixed(1)}★ on average` : ""}.
          </div>
          {ORIGIN_LORE[open.toLowerCase()] ? (
            <div style={{ fontSize: 14, lineHeight: 1.45, marginTop: 9 }}>
              {ORIGIN_LORE[open.toLowerCase()].hook}
              {ORIGIN_LORE[open.toLowerCase()].notes.slice(0, 1).map((n) => (
                <div key={n} style={{ marginTop: 7, color: "#5f564a" }}>{n}</div>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="bkSub" style={{ marginTop: 10 }}>{wants.length ? `On your buy list: ${wants.join(", ")}.` : "Tap a dashed one to put it on your buy list."}</div>
      )}
      <button className="bkLink" onClick={() => set({ screen: "passport" })}>
        See the coffee belt, or share your stamps
      </button>
    </>
  );
}
