import { useState } from "react";
import { BeanLibrary } from "../components/BeanLibrary";
import { Counter } from "../components/Counter";
import { PlaceHead } from "../components/PlaceHead";
import { S } from "../components/ui";
import { brewsOf } from "../lib/brew";
import { fmt, lossPct } from "../lib/calc";
import { C, LEVELS, MONO } from "../lib/constants";
import { useStore } from "../store";

/** The bags you have now, then everything you've roasted, by bean or in order. */
export function Bags() {
  const { st, set } = useStore();
  const roasts = st.roasts;

  return (
    <div>
      <PlaceHead title="Bags" sub={roasts.length === 1 ? "1 roast" : `${roasts.length} roasts of ${st.beans.length} beans`} />

      {roasts.length ? <Counter /> : null}

      <div
        role="group"
        aria-label="Arrange by"
        style={{ display: "flex", gap: 4, padding: 4, borderRadius: 14, background: C.card, border: `1px solid ${C.hair}`, marginBottom: 14 }}
      >
        {(
          [
            ["beans", "By bean"],
            ["log", "Every roast"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => set({ shelf: k })}
            aria-pressed={st.shelf === k}
            style={{
              flex: 1,
              minHeight: 42,
              border: "none",
              borderRadius: 11,
              background: st.shelf === k ? C.olive : "transparent",
              color: st.shelf === k ? C.cream : C.ink,
              fontFamily: "inherit",
              fontSize: 14.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {st.shelf === "beans" ? <BeanLibrary /> : <Log />}
    </div>
  );
}

/** The whole log, newest first, with its search and filters. */
function Log() {
  const { st, set } = useStore();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const setBean = (logBean: string | null) => set({ logBean });
  const setRating = (logRating: number) => set({ logRating });
  const setLevel = (logLevel: string | null) => set({ logLevel });
  const roasts = st.roasts;
  const bc: Record<string, number> = {};
  roasts.forEach((r) => {
    if (r.beanName) bc[r.beanName] = (bc[r.beanName] || 0) + 1;
  });

  const q = st.q.trim().toLowerCase();
  const filtered = roasts.filter((r) => {
    if (st.logBean && r.beanName !== st.logBean) return false;
    if (st.logRating && (r.rating || 0) < st.logRating) return false;
    if (st.logLevel && r.roastLevel !== st.logLevel) return false;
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
  const activeFilterCount = (st.logBean ? 1 : 0) + (st.logRating ? 1 : 0) + (st.logLevel ? 1 : 0);
  const beanOptions = Object.keys(bc).sort((x, y) => bc[y] - bc[x]);
  const levelOptions = LEVELS.filter((L) => roasts.some((r) => r.roastLevel === L.name));

  return (
    <div>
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
                onClick={() => setBean(null)}
                style={{
                  flexShrink: 0,
                  padding: "6px 11px",
                  borderRadius: 999,
                  border: `1px solid ${!st.logBean ? C.olive : C.hair}`,
                  background: !st.logBean ? C.olive : C.field,
                  color: !st.logBean ? C.cream : C.ink,
                  fontSize: 12,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
              >
                Any
              </button>
              {beanOptions.map((name) => {
                const on = st.logBean === name;
                return (
                  <button
                    key={name}
                    onClick={() => setBean(on ? null : name)}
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
                const on = st.logRating === n;
                return (
                  <button
                    key={n}
                    onClick={() => setRating(n)}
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

          {levelOptions.length > 1 ? (
            <div>
              <div style={{ ...S.mono9, marginBottom: 7 }}>ROAST LEVEL</div>
              <div className="noScrollbar" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
                <button
                  onClick={() => setLevel(null)}
                  style={{
                    flexShrink: 0,
                    padding: "6px 11px",
                    borderRadius: 999,
                    border: `1px solid ${!st.logLevel ? C.olive : C.hair}`,
                    background: !st.logLevel ? C.olive : C.field,
                    color: !st.logLevel ? C.cream : C.ink,
                    fontSize: 12,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  Any
                </button>
                {levelOptions.map((L) => {
                  const on = st.logLevel === L.name;
                  return (
                    <button
                      key={L.name}
                      onClick={() => setLevel(on ? null : L.name)}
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
              onClick={() => set({ logBean: null, logRating: 0, logLevel: null })}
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
            ? "No roasts yet. Turn the dial to Roast and press it to log your first one."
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
                      (loss != null ? " · −" + loss.toFixed(1) + "%" : "") +
                      (brewsOf(st.brews, r.id).length ? " · brewed" : "") +
                      (r.gone?.how === "gifted" ? " · gifted" : "")}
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
