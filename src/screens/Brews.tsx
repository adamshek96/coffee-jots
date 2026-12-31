import { useState } from "react";
import { BrewRow, useNow } from "../components/brew";
import { Jar } from "../components/MiniBag";
import { PlaceHead } from "../components/PlaceHead";
import { BrewerPic } from "../components/Brewer";
import { Chip, S } from "../components/ui";
import {
  BREW_METHODS,
  brewStats,
  brewTitle,
  isSteeping,
  methodOf,
  newBrew,
  readyAt,
  steepStatus,
  waterLabel,
} from "../lib/brew";
import type { BrewStats } from "../lib/brew";
import { C, MONO } from "../lib/constants";
import { counter } from "../lib/shelf";
import { useStore } from "../store";
import type { BrewMethod } from "../types";

/** What's steeping, the brewers to start another, and what you've made so far. */
export function Brews() {
  const { st, set } = useStore();
  const now = useNow();
  const canBrew = st.roasts.length > 0;
  // Soonest ready first; ones with no planned end sit last.
  const steeping = st.brews
    .filter(isSteeping)
    .sort((x, y) => (readyAt(x) ?? Infinity) - (readyAt(y) ?? Infinity) || 0);
  const stats = brewStats(st.brews, st.roasts, now);
  const [only, setOnly] = useState<BrewMethod | null>(null);
  const done = st.brews.filter((b) => !isSteeping(b));
  const past = only ? done.filter((b) => methodOf(b.method).key === only) : done;
  const kinds = stats.methods.filter((x) => done.some((b) => methodOf(b.method).key === x.method.key));

  return (
    <div>
      <PlaceHead title="Brew" sub={canBrew ? "Pick a brewer to start" : "A brew starts from a roast"} />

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

      <div className="shelfGrid" role="group" aria-label="Start a brew">
        {BREW_METHODS.map((m) => {
          const n = stats.methods.find((x) => x.method.key === m.key)?.n;
          return (
            <button
              key={m.key}
              disabled={!canBrew}
              onClick={() =>
                set({
                  screen: "brewEdit",
                  brewDraft: newBrew(st.roasts, st.brews, counter(st.roasts, st.brews, now)[0]?.r.id, m.key),
                  brewId: null,
                })
              }
              className="pressS"
            >
              <BrewerPic method={m.key} w={84} />
              <b>{m.label}</b>
              <small>{n ? `made ${n}` : "\u00a0"}</small>
            </button>
          );
        })}
      </div>

      {stats.total ? <Stats s={stats} /> : null}

      {done.length ? <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Past cups</div> : null}
      {kinds.length > 1 ? (
        <div className="noScrollbar" style={{ display: "flex", gap: 7, overflowX: "auto", margin: "0 -16px 10px", padding: "0 16px" }}>
          {kinds.map(({ method: m }) => (
            <Chip
              key={m.key}
              label={m.label}
              on={only === m.key}
              onClick={() => setOnly(only === m.key ? null : m.key)}
              style={{ flexShrink: 0, padding: "10px 14px", whiteSpace: "nowrap" }}
            />
          ))}
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {past.map((b) => (
          <BrewRow key={b.id} b={b} now={now} onClick={() => set({ screen: "brew", brewId: b.id })} />
        ))}
        {st.brews.length === 0 ? (
          <div style={{ ...S.card, fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
            {canBrew
              ? "No brews yet. Once you log one, your counts, favourite brewer and best cups build up here."
              : "A brew starts from a roast. Log your first roast, then come back here."}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** How much you've brewed, and how each way of doing it has scored. */
function Stats({ s }: { s: BrewStats }) {
  const { st } = useStore();
  const most = Math.max(...s.methods.map((m) => m.n));
  const tiles = [
    { k: s.total === 1 ? "brew" : "brews", v: String(s.total) },
    { k: "this month", v: String(s.thisMonth) },
    { k: "poured", v: waterLabel(s.waterMl, st.settings.waterUnit || "cups") },
  ];
  return (
    <section style={{ ...S.card, marginBottom: 20 }}>
      <div style={{ display: "flex", gap: 14 }}>
        {tiles.map((t) => (
          <div key={t.k} style={{ flex: t.k === "poured" ? 1.5 : 1, minWidth: 0 }}>
            <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>{t.v}</div>
            <div style={{ fontSize: 13, color: C.muted }}>{t.k}</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 10 }}>
        {s.methods.map((m) => (
          <div key={m.method.key} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
            <BrewerPic method={m.method.key} w={38} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5 }}>
                <span style={{ fontWeight: 600 }}>{m.method.label}</span>
                <span style={{ fontFamily: MONO, fontSize: 12.5, color: C.muted }}>
                  {m.n}
                  {m.rating ? <span style={{ color: C.rust }}> {m.rating.toFixed(1)}★</span> : null}
                </span>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: C.field, marginTop: 4, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${(m.n / most) * 100}%`, borderRadius: 4, background: C.clayBrew }} />
              </div>
            </div>
          </div>
        ))}
      </div>
      {s.bean && s.total > 1 ? (
        <div style={{ fontSize: 13.5, color: C.muted, marginTop: 12 }}>
          Most brewed: <b style={{ color: C.ink }}>{s.bean.name}</b>, {s.bean.n} time{s.bean.n === 1 ? "" : "s"}.
        </div>
      ) : null}
    </section>
  );
}
