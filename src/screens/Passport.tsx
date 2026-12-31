import { useState } from "react";
import { Stamp } from "../components/Stamp";
import { S, ScreenHeader } from "../components/ui";
import { avg, devPct, fmt, lossPct, originStamps, stampify } from "../lib/calc";
import { C, FAMILIES, GHOST_ORIGINS, MONO } from "../lib/constants";
import { COFFEE_BELT_REGIONS, ORIGIN_LORE } from "../lib/originLore";
import { useStore } from "../store";

const DYS = [-4, 10, -10, 6, -2, 12];

export function Passport() {
  const { st, set, toggleWishlist } = useStore();
  const stamps = originStamps(st.roasts);
  const earned = new Set(stamps.map((s) => s.origin.toLowerCase()));
  const ghosts = GHOST_ORIGINS.filter((o) => !earned.has(o.toLowerCase())).slice(0, 6);

  // Which stamp you've tapped open. A stamp used to just sit there once
  // earned — everything the journal actually knows about that origin was
  // still locked up in Analytics. Tapping it is where that data belongs.
  const [openOrigin, setOpenOrigin] = useState<string | null>(null);
  // last-tapped stop on the coffee-belt diagram below, named back to you
  const [beltLabel, setBeltLabel] = useState<string | null>(null);
  const originRoasts = openOrigin
    ? st.roasts.filter((r) => (r.origin || "").trim().toLowerCase() === openOrigin.toLowerCase())
    : [];
  const beanNames = [...new Set(originRoasts.map((r) => r.beanName))];
  const ratings = originRoasts.map((r) => r.rating).filter((x): x is number => !!x);
  const losses = originRoasts.map(lossPct).filter((x): x is number => x != null);
  const devs = originRoasts.map(devPct).filter((x): x is number => x != null);
  const durations = originRoasts.map((r) => r.durationSec).filter((x): x is number => !!x);
  const dates = originRoasts.map((r) => r.createdAt).sort((a, b) => a - b);
  // the two flavour families this origin leans on hardest, averaged across its
  // beans — the same aggregation Analytics runs for the whole journal, just
  // narrowed to one origin
  const flavorAgg: Record<string, number[]> = {};
  originRoasts.forEach((r) => {
    const bean = st.beans.find((b) => b.id === r.beanId || b.name === r.beanName);
    const fl = bean?.flavors && Object.keys(bean.flavors).length ? bean.flavors : r.flavors;
    if (!fl) return;
    Object.entries(fl).forEach(([k, v]) => {
      if (v) (flavorAgg[k] ||= []).push(v);
    });
  });
  const topFlavors = FAMILIES.map((f) => ({ f, a: avg(flavorAgg[f.name] || []) }))
    .filter((x): x is { f: (typeof FAMILIES)[number]; a: number } => x.a != null)
    .sort((x, y) => y.a - x.a)
    .slice(0, 2);

  const lore = openOrigin ? ORIGIN_LORE[openOrigin.toLowerCase()] : undefined;

  // where you've actually been, placed on the real belt coffee grows in. Any
  // origin in your journal that isn't on the curated route still shows up —
  // just grouped on its own rather than silently dropped.
  const curatedLower = new Set(COFFEE_BELT_REGIONS.flatMap((r) => r.origins.map((o) => o.toLowerCase())));
  const elsewhere = stamps.map((s) => s.origin).filter((o) => !curatedLower.has(o.toLowerCase()));
  const beltRegions = elsewhere.length ? [...COFFEE_BELT_REGIONS, { label: "ELSEWHERE", origins: elsewhere }] : COFFEE_BELT_REGIONS;

  // small, honest superlatives pulled from your own stamps — only the ones
  // the data actually supports, nothing padded in to fill space
  const originStats = stamps.map((s) => {
    const rs = st.roasts.filter((r) => (r.origin || "").trim().toLowerCase() === s.origin.toLowerCase());
    const rr = rs.map((r) => r.rating).filter((x): x is number => !!x);
    return {
      origin: s.origin,
      count: rs.length,
      avgRating: avg(rr),
      ratingSpread: rr.length > 1 ? Math.max(...rr) - Math.min(...rr) : null,
      ratingN: rr.length,
      avgDuration: avg(rs.map((r) => r.durationSec).filter((x): x is number => !!x)),
    };
  });
  const discoveries: string[] = [];
  if (stamps.length >= 2) {
    const rated = originStats.filter((o) => o.avgRating != null).sort((a, b) => b.avgRating! - a.avgRating!);
    if (rated.length >= 2 && rated[0].avgRating! > rated[1].avgRating!) {
      discoveries.push(`Highest-rated stop: ${rated[0].origin}, averaging ${rated[0].avgRating!.toFixed(1)}★ across ${rated[0].ratingN} roast${rated[0].ratingN === 1 ? "" : "s"}.`);
    }
    const mostVisited = [...originStats].sort((a, b) => b.count - a.count);
    if (mostVisited.length >= 2 && mostVisited[0].count > mostVisited[1].count) {
      discoveries.push(`Most visited: ${mostVisited[0].origin}, ${mostVisited[0].count} roasts and counting.`);
    }
    const consistent = originStats.filter((o) => o.ratingN >= 3 && o.ratingSpread != null).sort((a, b) => a.ratingSpread! - b.ratingSpread!);
    if (consistent.length && consistent[0].ratingSpread! <= 1) {
      discoveries.push(`Most consistent: ${consistent[0].origin} never strayed more than ${consistent[0].ratingSpread}★ across ${consistent[0].ratingN} rated roasts.`);
    }
    const longest = originStats.filter((o) => o.avgDuration != null).sort((a, b) => b.avgDuration! - a.avgDuration!);
    if (longest.length >= 2 && longest[0].avgDuration! > longest[1].avgDuration! + 60) {
      discoveries.push(`Slowest stop: ${longest[0].origin} runs ${fmt(longest[0].avgDuration!)} on average.`);
    }
  }

  return (
    <div>
      <ScreenHeader
        title="Passport"
        onBack={() => set({ screen: "home" })}
        right={
          <button
            onClick={() => set({ screen: "share", shareKind: "passport", shareId: null })}
            className="pressS"
            style={{
              height: 40,
              padding: "0 14px",
              borderRadius: 12,
              border: `1px solid ${C.olive}`,
              background: C.olive,
              color: C.cream,
              fontFamily: MONO,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.06em",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            SHARE
          </button>
        }
      />

      <div style={{ ...S.card, padding: "18px 16px", textAlign: "center", animation: "cjSlideUp 400ms cubic-bezier(0.22, 0.61, 0.36, 1)" }}>
        <div style={S.sectionLabel}>Countries collected</div>
        <div style={{ fontFamily: MONO, fontSize: 46, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15 }}>
          {stamps.length}
        </div>
        <div style={{ fontSize: 12, color: C.muted }}>A stamp for every bean origin you've roasted.</div>
      </div>

      {/* coffee belt — the real equatorial band coffee grows in, your stops
          placed along it in true west-to-east order. Not a map you pan and
          zoom; a diagram, in the same ink as everything else here. */}
      <div style={{ ...S.card, marginTop: 12, animation: "cjSlideUp 400ms cubic-bezier(0.22, 0.61, 0.36, 1)", animationDelay: "60ms" }}>
        <div style={{ ...S.sectionLabel, textAlign: "center" }}>The coffee belt</div>
        <div style={{ fontSize: 11.5, color: C.muted, textAlign: "center", marginTop: 3 }}>
          Roughly true to the globe — Americas, then Africa, then Asia. Tap a stop.
        </div>
        <div style={{ fontFamily: MONO, fontSize: 12.5, fontWeight: 700, textAlign: "center", color: C.ink, margin: "10px 0 2px", minHeight: 16 }}>
          {beltLabel || " "}
        </div>
        <div style={{ overflowX: "auto", paddingBottom: 2, marginTop: 6 }}>
          <div style={{ display: "flex", alignItems: "flex-end", minWidth: "min-content", padding: "0 6px 4px" }}>
            {beltRegions.map((region, ri) => (
              <div key={region.label} style={{ display: "flex", alignItems: "flex-end" }}>
                {ri > 0 ? <div style={{ width: 1, height: 22, background: C.hair, margin: "0 10px" }} /> : null}
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <div style={{ fontFamily: MONO, fontSize: 8, letterSpacing: "0.1em", color: C.faint, marginBottom: 8, whiteSpace: "nowrap" }}>
                    {region.label}
                  </div>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    {region.origins.map((name, i) => {
                      const isEarned = earned.has(name.toLowerCase());
                      const wanted = st.settings.wishlist.indexOf(name) >= 0;
                      return (
                        <div key={name} style={{ display: "flex", alignItems: "center" }}>
                          {i > 0 ? <div style={{ width: 14, height: 1, background: C.hair, flexShrink: 0 }} /> : null}
                          <button
                            onClick={() => {
                              // toggleWishlist flips it, so the caption has to describe
                              // where it's headed, not the state the click just left
                              setBeltLabel(name + (isEarned ? "" : !wanted ? " — on your list" : " — not roasted yet"));
                              if (isEarned) setOpenOrigin(openOrigin?.toLowerCase() === name.toLowerCase() ? null : name);
                              else toggleWishlist(name);
                            }}
                            className="press"
                            style={{
                              width: isEarned ? 14 : 10,
                              height: isEarned ? 14 : 10,
                              borderRadius: "50%",
                              border: `2px solid ${isEarned ? C.olive : wanted ? C.rust : C.hair}`,
                              background: isEarned ? C.olive : wanted ? C.rust + "33" : "transparent",
                              padding: 0,
                              cursor: "pointer",
                              flexShrink: 0,
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* discoveries — small, honest superlatives pulled from your own stamps.
          Only shows up once there's enough data to actually say something. */}
      {discoveries.length ? (
        <div style={{ ...S.card, marginTop: 12, animation: "cjSlideUp 400ms cubic-bezier(0.22, 0.61, 0.36, 1)", animationDelay: "120ms" }}>
          <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Discoveries</div>
          {discoveries.map((d, i) => (
            <div key={i} style={{ display: "flex", gap: 8, fontSize: 12.5, color: C.ink, lineHeight: 1.45, marginTop: i ? 8 : 0 }}>
              <span style={{ color: C.rust, flexShrink: 0 }}>✦</span>
              <span>{d}</span>
            </div>
          ))}
        </div>
      ) : null}

      {/* stamp page */}
      <div
        style={{
          position: "relative",
          marginTop: 12,
          border: `1px solid ${C.hair}`,
          borderRadius: 16,
          padding: "26px 14px",
          backgroundColor: C.paperLight,
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(183,175,159,0.4) 0px, rgba(183,175,159,0.4) 0.5px, transparent 0.5px, transparent 17px)," +
            "repeating-linear-gradient(90deg, rgba(183,175,159,0.4) 0px, rgba(183,175,159,0.4) 0.5px, transparent 0.5px, transparent 17px)",
          boxShadow: "inset 0 0 22px rgba(122,113,95,0.16)",
        }}
      >
        <div style={{ position: "absolute", top: 0, bottom: 0, left: 26, width: 1, background: "rgba(169,97,58,0.35)" }} />
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: "0.2em", color: C.faint, textAlign: "center", marginBottom: 16 }}>
          — ENTRIES —
        </div>
        {stamps.length === 0 ? (
          <div style={{ fontSize: 13, color: C.muted, textAlign: "center", padding: "10px 0 16px" }}>
            Roast a bean with an origin set and its stamp lands here.
          </div>
        ) : null}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "16px 18px", justifyContent: "center" }}>
          {stamps.map((s, i) => {
            const spec = stampify(s, i, 104, false, DYS[i % 6], 0);
            const open = openOrigin?.toLowerCase() === s.origin.toLowerCase();
            return (
              // positioning stays on the outer node so the landing animation,
              // which owns transform, doesn't fight the vertical offset
              <div key={s.origin} style={{ transform: `translateY(${spec.dy}px)` }}>
                <div
                  onClick={() => setOpenOrigin(open ? null : s.origin)}
                  className="cjStamp press"
                  style={{
                    animationDelay: `${i * 85}ms`,
                    cursor: "pointer",
                    borderRadius: "50%",
                    boxShadow: open ? `0 0 0 3px ${C.olive}` : "none",
                  }}
                >
                  <Stamp s={spec} showDate />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* what the journal actually knows about this origin — a stamp used to
          just sit there once earned; tapping it is where this lives now */}
      {openOrigin && originRoasts.length ? (
        <div style={{ ...S.card, marginTop: 12, animation: "cjSlideUp 320ms cubic-bezier(0.22, 0.61, 0.36, 1)" }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
            <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em" }}>{openOrigin}</div>
            <button
              onClick={() => setOpenOrigin(null)}
              style={{ border: "none", background: "none", color: C.muted, fontSize: 18, cursor: "pointer", padding: 2, lineHeight: 1 }}
            >
              ✕
            </button>
          </div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
            {beanNames.join(", ")} · {dates.length} roast{dates.length === 1 ? "" : "s"}
            {dates.length > 1
              ? " from " +
                new Date(dates[0]).toLocaleDateString(undefined, { month: "short", year: "2-digit" }) +
                " to " +
                new Date(dates[dates.length - 1]).toLocaleDateString(undefined, { month: "short", year: "2-digit" })
              : ""}
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            {[
              { l: "Avg rating", v: ratings.length ? avg(ratings)!.toFixed(1) + "★" : "—" },
              { l: "Avg loss", v: losses.length ? avg(losses)!.toFixed(1) + "%" : "—" },
              { l: "Avg dev", v: devs.length ? Math.round(avg(devs)!) + "%" : "—" },
              { l: "Avg time", v: durations.length ? fmt(avg(durations)!) : "—" },
            ].map((t) => (
              <div key={t.l} style={{ flex: 1, background: C.field, border: `1px solid ${C.hair}`, borderRadius: 11, padding: "9px 8px", textAlign: "center" }}>
                <div style={{ fontFamily: MONO, fontSize: 15, fontWeight: 700 }}>{t.v}</div>
                <div style={{ fontSize: 9.5, color: C.muted, marginTop: 2, textTransform: "uppercase", letterSpacing: "0.05em" }}>{t.l}</div>
              </div>
            ))}
          </div>

          {topFlavors.length ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
              {topFlavors.map(({ f, a }) => (
                <span
                  key={f.name}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontFamily: MONO,
                    fontSize: 11,
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: f.c + "22",
                    color: C.ink,
                    fontWeight: 600,
                  }}
                >
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: f.c }} />
                  {f.name} {a.toFixed(1)}
                </span>
              ))}
            </div>
          ) : null}

          {/* what the journal knows about this place, beyond your own roasts
              there — curated and bundled, not fetched; see originLore.ts */}
          {lore ? (
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.hair}` }}>
              <div style={{ ...S.sectionLabel, marginBottom: 6 }}>Field notes</div>
              <div style={{ fontSize: 13, lineHeight: 1.45, color: C.ink, fontWeight: 600 }}>{lore.hook}</div>
              <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
                {lore.notes.map((n, i) => (
                  <li key={i} style={{ display: "flex", gap: 7, fontSize: 12, color: C.muted, lineHeight: 1.4, marginTop: i ? 6 : 0 }}>
                    <span style={{ color: C.rust, flexShrink: 0 }}>·</span>
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ghost stamps */}
      {ghosts.length > 0 ? (
        <div style={{ ...S.card, padding: "18px 14px", marginTop: 12, animation: "cjSlideUp 400ms cubic-bezier(0.22, 0.61, 0.36, 1)", animationDelay: "200ms" }}>
          <div style={{ ...S.sectionLabel, marginBottom: 6, textAlign: "center" }}>Still to collect</div>
          <div style={{ fontSize: 12, color: C.muted, textAlign: "center", marginBottom: 14 }}>
            {st.settings.wishlist.length
              ? st.settings.wishlist.length + " on your buy list — tap a stamp to drop it"
              : "Tap a ghost stamp to add that origin to your buy list."}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "14px 16px", justifyContent: "center" }}>
            {ghosts.map((o, i) => {
              const wanted = st.settings.wishlist.indexOf(o) >= 0;
              const s = stampify({ origin: o }, i, 86, true, DYS[(i + 3) % 6], 0);
              const spec = {
                ...s,
                c: wanted ? C.rust : s.c,
                op: wanted ? 0.9 : s.op,
                top: wanted ? "ON THE LIST" : "TO ROAST",
                fsTop: wanted ? (86 * 0.07).toFixed(1) : s.fsTop,
              };
              return (
                <div
                  key={o}
                  onClick={() => toggleWishlist(o)}
                  className="press"
                  style={{ transform: `translateY(${spec.dy}px)`, cursor: "pointer" }}
                >
                  <Stamp s={spec} />
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
