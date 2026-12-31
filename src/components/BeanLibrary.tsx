import { wheelGeom } from "../lib/calc";
import { C, FAMILIES, MONO } from "../lib/constants";
import { NO_FILTER, bagOf, beanCard, organise, tastesOf } from "../lib/shelf";
import type { BeanCard, BeanSort } from "../lib/shelf";
import { useStore } from "../store";
import type { Bean } from "../types";
import { MiniBag } from "./MiniBag";
import { BeanBag, Mug, levelColor } from "./objects";
import { useNow } from "./brew";
import { Chip, S } from "./ui";

export const NEW_BEAN: Bean = { id: "", name: "", origin: "", region: "", process: "", desc: "", flavors: {} };

const SORTS: { key: BeanSort; label: string }[] = [
  { key: "recent", label: "Latest roast" },
  { key: "most", label: "Most roasted" },
  { key: "best", label: "Best rated" },
  { key: "az", label: "A to Z" },
];

const row = {
  display: "flex",
  gap: 7,
  overflowX: "auto",
  margin: "0 -16px",
  padding: "0 16px",
} as const;
const chip = { flexShrink: 0, padding: "10px 14px", whiteSpace: "nowrap" } as const;

/** Every bean you've bought, sortable and filterable, each with its own bags inside. */
export function BeanLibrary() {
  const { st, set } = useStore();
  const f = st.beanFilter;
  const patch = (p: Partial<typeof f>) => set({ beanFilter: { ...f, ...p } });

  const cards = st.beans.map((b) => beanCard(b, st.roasts));
  const shown = organise(cards, f);
  const origins = [...new Set(st.beans.map((b) => (b.origin || "").trim()).filter(Boolean))].sort();
  const flavors = FAMILIES.filter((x) => st.beans.some((b) => tastesOf(b, x.name)));
  const filtering = !!(f.q || f.origin || f.flavor);

  return (
    <div>
      {st.beans.length > 2 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 9, marginBottom: 14 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              value={f.q}
              onChange={(e) => patch({ q: e.target.value })}
              placeholder="Search beans"
              aria-label="Search beans"
              style={{ ...S.input, fontSize: 16, flex: 1, minWidth: 0 }}
            />
            <select
              value={f.sort}
              onChange={(e) => patch({ sort: e.target.value as BeanSort })}
              aria-label="Sort beans"
              style={{ ...S.input, fontSize: 16, width: 142, flexShrink: 0 }}
            >
              {SORTS.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
            </select>
          </div>
          {origins.length > 1 ? (
            <div className="noScrollbar" style={row} role="group" aria-label="Origin">
              {origins.map((o) => (
                <Chip key={o} label={o} on={f.origin === o} onClick={() => patch({ origin: f.origin === o ? null : o })} style={chip} />
              ))}
            </div>
          ) : null}
          {flavors.length > 1 ? (
            <div className="noScrollbar" style={row} role="group" aria-label="Tastes">
              {flavors.map((x) => {
                const on = f.flavor === x.name;
                return (
                  <Chip
                    key={x.name}
                    on={on}
                    onClick={() => patch({ flavor: on ? null : x.name })}
                    style={{ ...chip, display: "flex", alignItems: "center", gap: 7 }}
                    label={
                      <>
                        <span style={{ width: 10, height: 10, borderRadius: "50%", background: x.c, boxShadow: on ? `0 0 0 1.5px ${C.cream}` : undefined }} />
                        {x.name}
                      </>
                    }
                  />
                );
              })}
            </div>
          ) : null}
          {filtering ? (
            <div style={{ fontSize: 13, color: C.muted }}>
              {shown.length} of {cards.length} beans{" "}
              <button
                onClick={() => set({ beanFilter: { ...NO_FILTER, sort: f.sort } })}
                style={{ border: "none", background: "none", padding: "8px 6px", font: "inherit", fontWeight: 600, color: C.rust, textDecoration: "underline", cursor: "pointer" }}
              >
                show all
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {shown.map((c) => (
          <Bean1 key={c.bean.id} c={c} open={st.beanOpen === c.bean.id} />
        ))}
        {st.beans.length === 0 ? (
          <div style={{ ...S.card, display: "flex", alignItems: "center", gap: 16 }}>
            <Mug size={72} />
            <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
              No beans yet. Add one here, or when you start a roast.
            </div>
          </div>
        ) : null}
      </div>

      <button
        onClick={() => set({ screen: "bean", beanDraft: { ...NEW_BEAN, flavors: {} } })}
        className="pressY"
        style={{ ...S.secondaryBtn, width: "100%", marginTop: 10, borderStyle: "dashed", borderColor: "#A79E8C", color: C.olive }}
      >
        + &nbsp;New bean
      </button>
    </div>
  );
}

function Bean1({ c, open }: { c: BeanCard; open: boolean }) {
  const { st, set, startRoast } = useStore();
  const now = useNow();
  const { bean: b } = c;
  const chips = wheelGeom(b.flavors || {}).chips;
  return (
    <div style={{ ...S.card, padding: 0 }}>
      <button
        onClick={() => set({ beanOpen: open ? null : b.id })}
        aria-expanded={open}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 13,
          width: "100%",
          padding: "11px 14px",
          border: "none",
          background: "none",
          font: "inherit",
          color: C.ink,
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        <BeanBag size={50} color={levelColor(c.level)} label={b.name} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontWeight: 700, fontSize: 15.5, lineHeight: 1.25, letterSpacing: "-0.01em" }}>{b.name}</span>
          <span style={{ display: "block", fontSize: 13, color: C.muted, marginTop: 3 }}>
            {c.roasts.length ? `${c.roasts.length} roast${c.roasts.length === 1 ? "" : "s"}` : "not roasted yet"}
            {c.best ? `, best B${c.best.batch || 1} ` : ""}
            {c.best ? <span style={{ color: C.rust, letterSpacing: 1 }}>{"★".repeat(c.best.rating!)}</span> : null}
          </span>
        </span>
        <span aria-hidden="true" style={{ color: C.muted, transform: open ? "rotate(180deg)" : "none", transition: "transform 200ms" }}>
          ▾
        </span>
      </button>

      {open ? (
        <div style={{ padding: "0 14px 14px" }}>
          <div style={{ fontFamily: MONO, fontSize: 12, color: C.muted }}>
            {[b.origin, b.region, b.process].filter(Boolean).join(" · ") || "no origin set"}
          </div>
          {b.desc ? <div style={{ fontSize: 13.5, lineHeight: 1.5, marginTop: 6, whiteSpace: "pre-line" }}>{b.desc}</div> : null}
          {chips.length ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
              {chips.map((x) => (
                <span
                  key={x.name}
                  style={{ padding: "4px 9px", borderRadius: 999, border: `1px solid ${x.c}`, color: x.c, fontSize: 12, fontWeight: 600 }}
                >
                  {x.name} <span style={{ fontFamily: MONO, letterSpacing: 1 }}>{x.dots}</span>
                </span>
              ))}
            </div>
          ) : null}
          {c.roasts.length ? (
            <div className="noScrollbar" style={{ display: "flex", gap: 12, overflowX: "auto", margin: "12px -14px 0", padding: "6px 14px 0" }}>
              {c.roasts.map((r) => {
                const bag = bagOf(r, st.brews, now);
                return (
                  <button
                    key={r.id}
                    onClick={() => set({ screen: "detail", detailId: r.id, compareId: null })}
                    className="pressS"
                    aria-label={`Batch ${r.batch || 1}${r.rating ? `, ${r.rating} stars` : ""}`}
                    style={{ flex: "none", border: "none", background: "none", padding: 0, cursor: "pointer", color: C.ink }}
                  >
                    <MiniBag r={r} w={46} mark={bag.brews.length ? "brewed" : r.gone?.how === "gifted" ? "gifted" : undefined} />
                    <span style={{ display: "block", fontSize: 11, color: C.rust, marginTop: 5, height: 14 }}>
                      {r.rating ? "★".repeat(r.rating) : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button
              onClick={() => startRoast({ roast: c.best || c.roasts[0], beanId: b.id })}
              className="pressY"
              style={{ ...S.primaryBtn, flex: 1, width: "auto", padding: 12, fontSize: 14.5 }}
            >
              Roast it
            </button>
            <button
              onClick={() => set({ screen: "bean", beanDraft: { ...b, flavors: { ...(b.flavors || {}) } } })}
              className="pressY"
              style={{ ...S.secondaryBtn, flex: 1, padding: 12, fontSize: 14.5 }}
            >
              Edit
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
