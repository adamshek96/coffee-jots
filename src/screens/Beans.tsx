import { BeanBag, levelColor } from "../components/objects";
import { Mug } from "../components/objects";
import { PlaceHead } from "../components/PlaceHead";
import { Stamp } from "../components/Stamp";
import { S } from "../components/ui";
import { originStamps, stampify, wheelGeom } from "../lib/calc";
import { C, MONO } from "../lib/constants";
import { useStore } from "../store";
import type { Bean, Roast } from "../types";

export const NEW_BEAN: Bean = { id: "", name: "", origin: "", region: "", process: "", desc: "", flavors: {} };

export function Beans() {
  const { st, set } = useStore();
  const stamps = originStamps(st.roasts);
  const teaserStamps = stamps.length
    // Overlap only slightly — the inked rings collide into mush past about -8.
    ? stamps.slice(0, 3).map((s, i) => stampify(s, i, 50, false, 0, i ? -8 : 0))
    : [stampify({ origin: "Ethiopia" }, 0, 54, true, 0, 0)];

  /** The roast level this bean is usually taken to — colours its bag label. */
  const commonLevel = (b: Bean): string | undefined => {
    const mine: Roast[] = st.roasts.filter((r) => r.beanId === b.id || r.beanName === b.name);
    const tally: Record<string, number> = {};
    mine.forEach((r) => {
      if (r.roastLevel) tally[r.roastLevel] = (tally[r.roastLevel] || 0) + 1;
    });
    return Object.entries(tally).sort((x, y) => y[1] - x[1])[0]?.[0];
  };

  return (
    <div>
      <PlaceHead title="Beans" sub="Edit a bean here and every roast of it follows." />

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {st.beans.map((b) => {
          const count = st.roasts.filter((r) => r.beanId === b.id || r.beanName === b.name).length;
          const chips = wheelGeom(b.flavors || {}).chips;
          return (
            <div
              key={b.id}
              onClick={() => set({ screen: "bean", beanDraft: { ...b, flavors: { ...(b.flavors || {}) } } })}
              className="press"
              style={{ ...S.card, cursor: "pointer" }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
                <BeanBag size={62} color={levelColor(commonLevel(b))} label={b.name} />
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, flex: 1, minWidth: 0 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em" }}>{b.name}</div>
                    <div style={{ fontFamily: MONO, fontSize: 11, color: C.muted, marginTop: 3 }}>
                      {[b.origin, b.region, b.process].filter(Boolean).join(" · ") || "no origin set"}
                    </div>
                  </div>
                  <span style={{ fontFamily: MONO, fontSize: 11, color: C.muted, flexShrink: 0 }}>
                    {count ? "×" + count : "unroasted"}
                  </span>
                </div>
              </div>
              {b.desc ? (
                <div
                  style={{
                    fontSize: 13,
                    color: C.ink,
                    lineHeight: 1.5,
                    marginTop: 8,
                    paddingLeft: 10,
                    borderLeft: `2px solid ${C.hair}`,
                  }}
                >
                  {b.desc}
                </div>
              ) : null}
              {chips.length ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                  {chips.map((f) => (
                    <span
                      key={f.name}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "4px 9px",
                        borderRadius: 999,
                        border: `1px solid ${f.c}`,
                        color: f.c,
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    >
                      {f.name}
                      <span style={{ fontFamily: MONO, letterSpacing: 1 }}>{f.dots}</span>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
        {st.beans.length === 0 ? (
          <div style={{ ...S.card, display: "flex", alignItems: "center", gap: 16 }}>
            <Mug size={72} />
            <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
              No bean profiles yet. Add one here, or create it when you start a roast.
            </div>
          </div>
        ) : null}
      </div>

      <button
        onClick={() => set({ screen: "bean", beanDraft: { ...NEW_BEAN, flavors: {} } })}
        className="pressY"
        style={{
          width: "100%",
          border: "1px dashed #A79E8C",
          background: "transparent",
          borderRadius: 14,
          padding: 16,
          marginTop: 12,
          fontFamily: "inherit",
          fontSize: 15,
          fontWeight: 600,
          color: C.olive,
          cursor: "pointer",
        }}
      >
        + &nbsp;New bean profile
      </button>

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
    </div>
  );
}
